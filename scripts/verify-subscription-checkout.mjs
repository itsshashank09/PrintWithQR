import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import React from '../frontend/node_modules/react/index.js';
import { renderToStaticMarkup } from '../frontend/node_modules/react-dom/server.node.js';
import { createServer } from '../frontend/node_modules/vite/dist/node/index.js';
import { SUBSCRIPTION_PLANS } from '../api/_lib/subscription-plans.js';

// Load the real UI with an offline auth adapter. No browser, credentials or payments.
let signedIn = true;
globalThis.__subscriptionTestAuth = { auth: { getSession: async () => ({ data: { session: signedIn ? { access_token: 'offline-session' } : null } }) } };
const server = await createServer({
  root: fileURLToPath(new URL('../frontend', import.meta.url)), envFile: false,
  server: { middlewareMode: true }, appType: 'custom', logLevel: 'error',
  plugins: [{ name: 'offline-billing-auth', enforce: 'pre', load(id) { if (id.replaceAll('\\', '/').endsWith('/src/supabaseClient.js')) return 'export const supabase = globalThis.__subscriptionTestAuth;'; } }]
});
try {
  const { default: Picker } = await server.ssrLoadModule('/src/components/SubscriptionPlanPicker.jsx');
  const { default: Payment } = await server.ssrLoadModule('/src/pages/Payment.jsx');
  const { MemoryRouter, Routes, Route } = createRequire(new URL('../frontend/package.json', import.meta.url))('react-router-dom');
  for (const plan of Object.values(SUBSCRIPTION_PLANS)) {
    const picker = renderToStaticMarkup(React.createElement(Picker, { value: plan.id, onChange: () => {} }));
    assert.equal((picker.match(/type="radio"/g) || []).length, 3);
    assert.match(picker, new RegExp(`checked=""[^>]*value="${plan.id}"`));
    assert.match(picker, /₹1,999/); assert.match(picker, /No renewal fee/);
    const page = renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [`/payment/shop-a?plan=${plan.id}`] }, React.createElement(Routes, null, React.createElement(Route, { path: '/payment/:shopId', element: React.createElement(Payment) }))));
    assert.ok(page.includes(`Pay ${plan.price}${plan.id === 'lifetime' ? ' once' : ''} via Razorpay`));
    if (plan.id === 'lifetime') assert.match(page, /Lifetime platform access with no expiry or renewal fee/);
  }
  const disabled = renderToStaticMarkup(React.createElement(Picker, { value: 'lifetime', onChange: () => {}, disabled: true }));
  assert.match(disabled, /<fieldset disabled=""/);

  const { processSubscriptionPayment } = await server.ssrLoadModule('/src/utils/payment.js');
  const instances = [];
  globalThis.window = { Razorpay: class {
    constructor(options) { this.options = options; this.events = {}; instances.push(this); }
    on(event, callback) { this.events[event] = callback; }
    open() { this.opened = true; }
  } };
  globalThis.localStorage = { getItem: () => '' };
  let requests = [], checkoutStatus = 200;
  globalThis.fetch = async (input, options) => {
    const body = JSON.parse(options.body); requests.push({ url: String(input), options, body });
    assert.equal(options.headers.Authorization, 'Bearer offline-session');
    if (String(input).endsWith('/create-order')) {
      const selected = SUBSCRIPTION_PLANS[body.plan];
      return new Response(JSON.stringify(checkoutStatus === 200 ? { order_id: 'order_offline', amount: selected.amount, currency: 'INR', key: 'rzp_test_offline' } : { error: 'This business already has a lifetime plan.' }), { status: checkoutStatus, headers: { 'Content-Type': 'application/json' } });
    }
    assert.ok(String(input).endsWith('/verify-payment'));
    return new Response(JSON.stringify({ success: true, plan: body.plan, expiresAt: body.plan === 'lifetime' ? null : '2030-01-01T00:00:00Z' }), { headers: { 'Content-Type': 'application/json' } });
  };
  for (const plan of Object.values(SUBSCRIPTION_PLANS)) {
    const loading = [], success = [], errors = [];
    await processSubscriptionPayment({ plan: plan.id, shopId: 'shop-a', setLoading: value => loading.push(value), onSuccess: (...args) => success.push(args), onError: value => errors.push(value) });
    const modal = instances.at(-1);
    assert.equal(modal.options.amount, plan.amount); assert.equal(modal.options.description, plan.description); assert.equal(modal.opened, true);
    assert.equal(loading.at(-1), true, 'checkout remains disabled while the modal is open');
    assert.deepEqual(requests.at(-1).body, { plan: plan.id, shopId: 'shop-a' });
    await modal.options.handler({ razorpay_order_id: 'order_offline', razorpay_payment_id: 'pay_offline', razorpay_signature: 'offline-proof' });
    assert.equal(success.length, 1); assert.equal(success[0][1].plan, plan.id); assert.equal(loading.at(-1), false); assert.equal(errors.length, 0);
    if (plan.id === 'lifetime') assert.equal(success[0][0], null, 'null expiry reaches profile state rather than retaining its old expiry');
    modal.options.modal.ondismiss(); assert.equal(loading.at(-1), false);
    modal.events['payment.failed']({ error: { description: 'Synthetic decline' } }); assert.equal(errors.at(-1), 'Synthetic decline');
  }
  const before = instances.length, errors = [];
  checkoutStatus = 409;
  await processSubscriptionPayment({ plan: 'lifetime', shopId: 'shop-a', onError: value => errors.push(value) });
  assert.equal(instances.length, before, 'existing lifetime accounts never open a duplicate checkout'); assert.match(errors[0], /already has a lifetime plan/);
  signedIn = false; requests = [];
  await processSubscriptionPayment({ plan: 'lifetime', shopId: 'shop-a', onError: value => errors.push(value) });
  assert.equal(requests.length, 0, 'expired sign-ins cannot create payment orders');
  console.log('PASS: three accessible plan choices, lifetime deep link, disabled checkout, authenticated Razorpay amounts/descriptions, lifetime activation, dismiss/failure handling and duplicate-purchase guard. No browser or real payment used.');
} finally {
  await server.close();
  delete globalThis.__subscriptionTestAuth;
}
