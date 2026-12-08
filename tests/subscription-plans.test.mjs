import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { SUBSCRIPTION_PLANS, getSubscriptionPlan, subscriptionExpiry, verifiedOrderPlan } from '../api/_lib/subscription-plans.js';
import { renderPage, llmsTxt } from '../frontend/seo/render.mjs';

Object.assign(process.env, { SUPABASE_URL: 'https://billing-test.invalid', SUPABASE_SERVICE_ROLE_KEY: 'offline-service-role', RAZORPAY_KEY_ID: 'rzp_test_offline', RAZORPAY_KEY_SECRET: 'offline-billing-secret' });
const { default: createOrder } = await import('../api/create-order.js');
const { default: verifyPayment } = await import('../api/verify-payment.js');
const { default: createAlias } = await import('../api/create-subscription-order.js');
const { default: verifyAlias } = await import('../api/verify-subscription-payment.js');
const { default: platform } = await import('../api/platform.js');
const response = () => ({ statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.statusCode = n; return this; }, json(value) { this.body = value; return this; }, end() { return this; } });
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });

function fixture(overrides = {}) {
  const state = { plan: 'lifetime', currentPlan: 'free', caller: 'shop-a', isAdmin: false, role: 'owner', notes: {}, payment: {}, order: {}, writes: [], gatewayOrders: [], replay: false, lookupFailure: false, updateLost: false, ...overrides };
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(String(input)), method = options.method || 'GET';
    const selected = SUBSCRIPTION_PLANS[state.plan];
    if (url.origin === 'https://api.razorpay.com') {
      if (url.pathname === '/v1/orders' && method === 'POST') {
        const body = JSON.parse(options.body); state.gatewayOrders.push(body);
        return json({ id: 'order_offline', amount: body.amount, currency: body.currency });
      }
      if (url.pathname === '/v1/orders/order_offline') return json({ id: 'order_offline', amount: selected.amount, currency: 'INR', notes: { plan: state.plan, ...state.notes }, ...state.order });
      if (url.pathname === '/v1/payments/pay_offline') return json({ id: 'pay_offline', order_id: 'order_offline', amount: selected.amount, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0, ...state.payment });
    }
    if (url.origin === 'https://billing-test.invalid') {
      if (url.pathname === '/auth/v1/user') return json({ id: state.caller });
      if (url.pathname === '/auth/v1/admin/users' && method === 'POST') { state.writes.push({ table: 'auth', body: JSON.parse(options.body) }); return json({ id: 'new-shop' }); }
      if (url.pathname === '/rest/v1/platform_admins') return json(state.isAdmin ? { user_id: state.caller } : null);
      if (url.pathname === '/rest/v1/shop_members' && method === 'GET') return json(state.role ? { role: state.role } : null);
      if (url.pathname === '/rest/v1/shop_members' && method === 'POST') { state.writes.push({ table: 'shop_members', body: JSON.parse(options.body) }); return json([]); }
      if (url.pathname === '/rest/v1/shops') {
        if (method === 'GET') {
          if (url.searchParams.has('phone')) return json(null);
          if (url.searchParams.has('razorpay_payment_id')) {
            if (state.lookupFailure) return json({ message: 'Unavailable' }, 503);
            return json(state.replay ? { id: 'shop-a', subscription_expires_at: null } : null);
          }
          return json({ id: 'shop-a', name: 'Synthetic Business', subscription_plan: state.currentPlan });
        }
        if (method === 'PATCH' || method === 'POST') {
          const body = JSON.parse(options.body); state.writes.push({ table: 'shops', body, url });
          if (method === 'PATCH') return json(state.updateLost ? null : { id: 'shop-a' });
          return json([]);
        }
      }
    }
    throw new Error(`Unexpected offline request: ${method} ${url.origin}${url.pathname}`);
  };
  return state;
}
function verificationRequest(extra = {}) {
  return { method: 'POST', headers: { authorization: 'Bearer offline-access-token' }, body: { razorpay_order_id: 'order_offline', razorpay_payment_id: 'pay_offline', razorpay_signature: crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update('order_offline|pay_offline').digest('hex'), shopId: 'shop-a', ...extra } };
}

test('all three prices, access periods and invalid plan identifiers', () => {
  assert.equal(SUBSCRIPTION_PLANS.lifetime.amount, 199900);
  assert.equal(subscriptionExpiry(SUBSCRIPTION_PLANS.lifetime), null);
  for (const [id, days] of [['monthly', 30], ['yearly', 365]]) assert.equal(subscriptionExpiry(SUBSCRIPTION_PLANS[id], 0), new Date(days * 86400000).toISOString());
  for (const id of ['free', '__proto__', 'constructor', null, {}, 1999]) assert.equal(getSubscriptionPlan(id), null);
  assert.equal(verifiedOrderPlan({ amount: 199900, currency: 'INR', notes: { plan: 'lifetime' } }).id, 'lifetime');
  assert.equal(verifiedOrderPlan({ amount: 9900, currency: 'INR', notes: { plan: 'lifetime' } }), null);
});

test('checkout derives each amount server-side, including aliases and unknown plans', async () => {
  for (const [id, selected] of Object.entries(SUBSCRIPTION_PLANS)) {
    const state = fixture(), res = response();
    await createOrder({ method: 'POST', headers: {}, body: { plan: id, amount: 1 } }, res);
    assert.equal(res.statusCode, 200); assert.equal(res.body.amount, selected.amount);
    assert.equal(state.gatewayOrders[0].notes.plan, id); assert.equal(state.gatewayOrders[0].currency, 'INR');
  }
  const state = fixture(), bad = response();
  await createOrder({ method: 'POST', headers: {}, body: { plan: 'unsupported' } }, bad);
  assert.equal(bad.statusCode, 400); assert.equal(state.gatewayOrders.length, 0);
  const res = response(); await createAlias({ method: 'POST', headers: {}, body: { plan: 'lifetime' } }, res); assert.equal(res.body.amount, 199900);
});

test('signed-in checkout binds the order to its shop and blocks lifetime renewal before charging', async () => {
  let state = fixture(), res = response();
  const req = { method: 'POST', headers: { authorization: 'Bearer offline' }, body: { shopId: 'shop-a', plan: 'lifetime' } };
  await createOrder(req, res); assert.equal(res.statusCode, 200); assert.equal(state.gatewayOrders[0].notes.shop_id, 'shop-a');
  for (const role of ['agent', null]) {
    state = fixture({ role }); res = response(); await createOrder(req, res); assert.equal(res.statusCode, 403); assert.equal(state.gatewayOrders.length, 0);
  }
  state = fixture({ currentPlan: 'lifetime' }); res = response(); await createOrder(req, res); assert.equal(res.statusCode, 409); assert.equal(state.gatewayOrders.length, 0);
});

test('captured payments activate monthly, annual and lifetime plans with the correct expiry', async () => {
  for (const id of Object.keys(SUBSCRIPTION_PLANS)) {
    const state = fixture({ plan: id }), res = response(), started = Date.now();
    await verifyPayment(verificationRequest({ plan: 'lifetime', amount: 1 }), res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const update = state.writes.find(write => write.table === 'shops');
    assert.equal(update.body.subscription_plan, id); assert.equal(update.body.is_paid, 1); assert.equal(update.body.subscription_status, 'active');
    assert.match(update.url.searchParams.get('or'), /subscription_plan\.neq\.lifetime/);
    if (id === 'lifetime') { assert.equal(update.body.subscription_expires_at, null); assert.equal(res.body.expiresAt, null); }
    else assert.ok(Math.abs(Date.parse(update.body.subscription_expires_at) - started - SUBSCRIPTION_PLANS[id].days * 86400000) < 2000);
  }
  fixture(); const res = response(); await verifyAlias(verificationRequest(), res); assert.equal(res.body.plan, 'lifetime');
});

test('paid registration can activate lifetime without creating an expiry date', async () => {
  const state = fixture(), res = response();
  await verifyPayment(verificationRequest({ pendingRegistration: { phone: '9999999999', password: 'synthetic-password', name: 'Synthetic Business' } }), res);
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(state.writes.find(write => write.table === 'shops').body.subscription_expires_at, null);
  assert.equal(state.writes.find(write => write.table === 'shops').body.subscription_plan, 'lifetime');
  assert.equal(state.writes.find(write => write.table === 'shop_members').body.role, 'owner');
});

test('forged signatures, incomplete, refunded and mismatched payments never activate access', async () => {
  const variants = [{ payment: { captured: false, status: 'authorized' } }, { payment: { status: 'failed' } }, { payment: { amount: 9900 } }, { payment: { currency: 'USD' } }, { payment: { order_id: 'order_other' } }, { payment: { amount_refunded: 1 } }, { order: { amount: 9900 } }, { order: { currency: 'USD' } }, { notes: { plan: 'yearly' } }];
  for (const variant of variants) {
    const state = fixture(variant), res = response(); await verifyPayment(verificationRequest(), res);
    assert.ok([400, 409].includes(res.statusCode), JSON.stringify(variant)); assert.equal(state.writes.length, 0);
  }
  const state = fixture(), res = response(); await verifyPayment(verificationRequest({ razorpay_signature: 'forged' }), res); assert.equal(res.statusCode, 400); assert.equal(state.writes.length, 0);
});

test('authorization, replay and concurrent lifetime upgrades cannot overwrite access', async () => {
  for (const [variant, expected] of [[{ caller: 'other-owner' }, 403], [{ notes: { shop_id: 'other-shop' } }, 403], [{ replay: true }, 409], [{ lookupFailure: true }, 503], [{ currentPlan: 'lifetime', plan: 'monthly' }, 409], [{ updateLost: true }, 409]]) {
    const state = fixture(variant), res = response(); await verifyPayment(verificationRequest(), res); assert.equal(res.statusCode, expected, JSON.stringify(res.body));
    if (!variant.updateLost) assert.equal(state.writes.length, 0);
  }
});

test('admin can suspend/reactivate lifetime but cannot turn it into an expiring plan', async () => {
  const request = expiry => ({ method: 'POST', headers: { authorization: 'Bearer offline' }, query: { action: 'admin_update' }, body: { shopId: 'shop-a', fields: { subscription_status: 'active', is_paid: 1, subscription_expires_at: expiry } } });
  let state = fixture({ isAdmin: true, currentPlan: 'lifetime' }), res = response();
  await platform(request('2030-01-01T00:00:00Z'), res); assert.equal(res.statusCode, 400); assert.equal(state.writes.length, 0);
  state = fixture({ isAdmin: true, currentPlan: 'lifetime' }); res = response(); await platform(request(null), res);
  assert.equal(res.statusCode, 200, JSON.stringify(res.body)); assert.equal(state.writes[0].body.subscription_expires_at, null);
});

test('public pricing and product facts advertise the same one-time lifetime offer', () => {
  for (const path of ['/pricing', '/faq', '/register', '/terms']) {
    const html = renderPage(path); assert.match(html, /₹1,999/); assert.match(html, /lifetime/i); assert.match(html, /no (expiry or )?renewal fee/i);
  }
  assert.match(llmsTxt, /₹1,999 once for lifetime access/);
});
