import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { completedPrintsToday, indiaPrintDay } from '../api/_lib/print-usage.js';
import platform from '../api/platform.js';

const now = Date.parse('2026-10-20T09:30:00Z');
const completion = (id, extra = {}) => ({ id, shop_id: 'shop-a', status: 'Completed', completed_at: new Date(now - 1000).toISOString(), ...extra });

function fixture(rows, { cap = 1000, failPage = 0, admin = true, repeat = false } = {}) {
  const queries = []; let pages = 0;
  const fetch = async input => {
    const url = new URL(String(input)); queries.push(url);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: 'test-owner' });
    if (url.pathname === '/rest/v1/platform_admins') return Response.json(admin ? { user_id: 'test-owner' } : null);
    if (url.pathname === '/rest/v1/shops') return Response.json([{ id: 'shop-a', subscription_status: 'active', is_paid: 1 }, { id: 'shop-b', subscription_status: 'active', is_paid: 1 }]);
    assert.equal(url.pathname, '/rest/v1/orders');
    assert.equal(url.searchParams.get('select'), 'id,shop_id');
    assert.equal(url.searchParams.get('status'), 'eq.Completed');
    assert.equal(url.searchParams.get('order'), 'id.asc');
    assert.ok(!url.searchParams.has('file_deleted_at'), 'deleted files still count');
    if (++pages >= failPage && failPage) return Response.json({ message: 'Synthetic outage' }, { status: 503 });
    const filters = url.searchParams.getAll('completed_at');
    assert.equal(filters.length, 3);
    const start = filters.find(value => value.startsWith('gte.')).slice(4);
    const end = filters.find(value => value.startsWith('lt.')).slice(3);
    const asOf = filters.find(value => value.startsWith('lte.')).slice(4);
    const cursor = repeat ? '' : (url.searchParams.get('id') || '').replace(/^gt\./, '');
    return Response.json(rows.filter(row => row.status === 'Completed' && row.completed_at && row.completed_at >= start && row.completed_at < end && row.completed_at <= asOf && row.id > cursor)
      .sort((a, b) => a.id.localeCompare(b.id)).slice(0, Math.min(cap, Number(url.searchParams.get('limit')))).map(({ id, shop_id }) => ({ id, shop_id })));
  };
  const client = createClient('https://print-usage-test.invalid', 'offline-only', { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false } });
  return { client, fetch, queries };
}

test('India midnight boundaries are independent of the browser or server timezone', () => {
  const before = indiaPrintDay(Date.parse('2026-10-20T18:29:59.999Z'));
  assert.equal(before.date, '2026-10-20');
  assert.equal(before.startsAt, '2026-10-19T18:30:00.000Z');
  assert.equal(before.endsAt, '2026-10-20T18:30:00.000Z');
  const after = indiaPrintDay(Date.parse(before.endsAt));
  assert.equal(after.date, '2026-10-21');
  assert.equal(after.startsAt, before.endsAt);
  assert.equal(after.timeZone, 'Asia/Kolkata');
});

test('one completed order is one job regardless of pages, grouping, ZIP handling or deleted document', async () => {
  const { client } = fixture([
    completion('a', { pages_to_print: 10, created_at: '2026-10-19T17:00:00Z', file_deleted_at: new Date(now).toISOString() }),
    completion('b', { pages_to_print: 1 }),
    completion('c', { shop_id: 'shop-b', pages_to_print: null, print_options: { fileKind: 'zip' } }),
    completion('d', { status: 'Pending' }), completion('e', { status: 'Printing' }),
    completion('f', { status: 'Cancelled', print_options: { completionUnmarked: true } }),
    completion('g', { completed_at: null }), completion('h', { completed_at: '2026-10-19T18:29:59.999Z' }),
    completion('i', { completed_at: '2026-10-20T18:30:00.000Z' }),
    completion('j', { completed_at: new Date(now + 1).toISOString() }),
  ]);
  const { counts, period } = await completedPrintsToday(client, now);
  assert.deepEqual([...counts], [['shop-a', 2], ['shop-b', 1]]);
  assert.equal(period.date, '2026-10-20');
});

test('pagination counts more than 1,000 jobs without truncation or duplicates', async () => {
  const { client, queries } = fixture(Array.from({ length: 2105 }, (_, i) => completion('order-' + String(i).padStart(5, '0'))));
  const { counts } = await completedPrintsToday(client, now);
  assert.equal(counts.get('shop-a'), 2105);
  assert.equal(queries.length, 4); // Includes the final empty page.
});

test('short server-capped pages continue until exhaustion; failures never become a false zero', async () => {
  const rows = Array.from({ length: 5 }, (_, i) => completion('order-' + i));
  let state = fixture(rows, { cap: 2 });
  assert.equal((await completedPrintsToday(state.client, now)).counts.get('shop-a'), 5);
  assert.equal(state.queries.length, 4);
  state = fixture(rows, { cap: 2, failPage: 2 });
  await assert.rejects(completedPrintsToday(state.client, now), { status: 503 });
  state = fixture(rows, { cap: 2, repeat: true });
  await assert.rejects(completedPrintsToday(state.client, now), { status: 503 });
});

const response = () => ({ statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; }, end() { return this; } });
const request = { method: 'GET', headers: { authorization: 'Bearer offline-admin' }, query: { action: 'admin' } };

test('only platform administrators can obtain per-shop totals, including a real zero for idle shops', async () => {
  process.env.SUPABASE_URL = 'https://print-usage-test.invalid'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'offline-only';
  let state = fixture([completion('today', { completed_at: new Date().toISOString() })]);
  globalThis.fetch = state.fetch;
  let res = response(); await platform(request, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.shops.map(shop => shop.prints_today), [1, 0]);
  assert.equal(res.body.printStats.timeZone, 'Asia/Kolkata');
  assert.doesNotMatch(JSON.stringify(res.body), /file_name|file_path|pages_to_print|customer_access_hash/);
  assert.equal(res.headers['Cache-Control'], 'private, no-store');
  assert.match(res.headers['X-Robots-Tag'], /noindex/);
  state = fixture([], { admin: false }); globalThis.fetch = state.fetch;
  res = response(); await platform(request, res); assert.equal(res.statusCode, 403);
  assert.ok(!state.queries.some(url => /\/(orders|shops)$/.test(url.pathname)));
  res = response(); await platform({ ...request, headers: {} }, res); assert.equal(res.statusCode, 401);
});

test('admin totals failing midway return an error instead of incomplete counts', async () => {
  const state = fixture([completion('a', { completed_at: new Date().toISOString() })], { cap: 1, failPage: 2 }); globalThis.fetch = state.fetch;
  const res = response(); await platform(request, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.shops, undefined);
});
