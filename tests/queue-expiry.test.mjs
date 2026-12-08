import test from 'node:test';
import assert from 'node:assert/strict';
import { DOCUMENT_LIFETIME_MS, QUEUE_WAIT_MS, documentDeadline, waitingDeadline, waitingExpired, documentSeconds, customerQueueStatus, orderStatusLabel, countdownSeconds } from '../api/_lib/queue-clock.js';
import { expireWaitingOrder, deleteOrderFiles } from '../api/_lib/queue-cleanup.js';
const now = Date.parse('2026-10-03T10:00:00Z');
const order = { id: 'synthetic', shop_id: 'synthetic-shop', status: 'Pending', created_at: new Date(now - QUEUE_WAIT_MS).toISOString(), file_path: 'synthetic-shop/generated.pdf', print_options: { documentPages: 3 } };

test('one hour from submission: 59:59 display, reload stability and no extension by Print, Done or Cancel', () => {
  assert.equal(DOCUMENT_LIFETIME_MS, 3600000);
  const fresh = { ...order, created_at: new Date(now).toISOString() };
  assert.equal(countdownSeconds(fresh, now), 3599);
  assert.equal(countdownSeconds(fresh, now + 600000), 3000);
  for (const status of ['Pending', 'Printing', 'Completed', 'Cancelled']) {
    const row = { ...fresh, status, completed_at: new Date(now + 3500000).toISOString() };
    assert.equal(documentDeadline(row), now + DOCUMENT_LIFETIME_MS);
    assert.equal(countdownSeconds(row, now + DOCUMENT_LIFETIME_MS), 0);
    assert.equal(documentSeconds(row, now + DOCUMENT_LIFETIME_MS), 0);
    assert.equal(documentSeconds(row, now + DOCUMENT_LIFETIME_MS - 30000), 30);
  }
  assert.equal(waitingDeadline(order), now);
  assert.equal(waitingExpired(order, now - 1), false);
  assert.equal(waitingExpired(order, now), true);
  assert.equal(waitingDeadline(JSON.parse(JSON.stringify(order))), now);
  const printing = { ...order, status: 'Printing' };
  assert.equal(waitingDeadline(printing), now);
  assert.equal(waitingExpired(printing, now), true);
  assert.equal(documentSeconds(printing, now), 0);
  assert.equal(documentSeconds(order, now), 0);
  assert.equal(documentSeconds({ ...order, created_at: new Date(now - QUEUE_WAIT_MS + 30000).toISOString() }, now), 30);
  assert.equal(customerQueueStatus(order, now - 1).status, 'Pending');
  const receipt = customerQueueStatus(order, now);
  assert.equal(receipt.status, 'Cancelled');
  assert.equal(receipt.print_options.documentPages, 3);
  assert.equal(receipt.print_options.queueExpiredAt, new Date(now).toISOString());
  assert.equal(receipt.print_options.completionUnmarked, true);
  assert.equal(documentSeconds({ ...receipt, completed_at: new Date(now).toISOString() }, now), 0);
  assert.equal(orderStatusLabel(printing, now - 1), 'Printing');
  assert.equal(orderStatusLabel(printing, now), 'Unmarked');
  assert.equal(orderStatusLabel(order, now), 'Unmarked');
  assert.equal(orderStatusLabel({ ...order, status: 'Completed' }, now), 'Completed');
  assert.equal(orderStatusLabel({ ...order, status: 'Cancelled' }, now), 'Cancelled');
  assert.equal(documentSeconds({ ...order, created_at: 'invalid' }, now), 0);
});

function fake({ raced = false, removalFails = false } = {}) {
  const state = { row: { ...order, print_options: { ...order.print_options } }, removed: [], marks: 0 };
  const client = {
    from(table) {
      assert.equal(table, 'orders');
      let update, matches = true;
      const q = {
        update(value) { update = value; return q; },
        eq(key, value) { matches &&= state.row[key] === value; return q; },
        lte(key, value) { matches &&= state.row[key] <= value; return q; },
        is(key, value) { matches &&= (state.row[key] ?? null) === value; return q; },
        in(key, values) { matches &&= values.includes(state.row[key]); return q; },
        async select() {
          if (raced) { state.row.status = 'Completed'; return { data: [] }; }
          if (!matches) return { data: [] };
          Object.assign(state.row, update); return { data: [{ id: state.row.id }] };
        },
        // Supabase builders are intentionally thenable; this mock mirrors them.
        // oxlint-disable-next-line unicorn/no-thenable
        then(resolve) {
          if (matches) { Object.assign(state.row, update); state.marks++; }
          return Promise.resolve({ error: null }).then(resolve);
        }
      }; return q;
    },
    storage: { from(bucket) {
      assert.equal(bucket, 'print-jobs');
      return { async remove(keys) { if (removalFails) return { error: new Error('offline') }; state.removed.push(...keys); return { error: null }; } };
    } }
  };
  return { client, state };
}

test('expiry retires both waiting and Printing jobs, preserves metadata/history, and uses Storage removal', async () => {
  for (const status of ['Pending', 'Printing']) {
    const { client, state } = fake();
    state.row.status = status;
    assert.equal(await expireWaitingOrder(client, { ...order, status }, now), true);
    assert.equal(state.row.status, 'Cancelled');
    assert.equal(orderStatusLabel(state.row, now), 'Unmarked');
    assert.equal(state.row.print_options.documentPages, 3);
    assert.ok(state.row.print_options.queueExpiredAt);
    assert.equal(await deleteOrderFiles(client, state.row, now), 1);
    assert.deepEqual(state.removed, ['synthetic-shop/generated.pdf']);
    assert.equal(state.row.file_deleted_at, new Date(now).toISOString());
    assert.equal(state.row.id, order.id);
  }
});

test('Done wins a race with expiry; neither completed nor not-yet-expired jobs are relabelled', async () => {
  const { client, state } = fake({ raced: true });
  assert.equal(await expireWaitingOrder(client, order, now), false);
  assert.equal(state.row.status, 'Completed');
  assert.deepEqual(state.removed, []);
  assert.equal(await expireWaitingOrder(client, order, now - 1), false);
  assert.equal(await expireWaitingOrder(client, { ...order, status: 'Completed' }, now), false);
  assert.equal(await expireWaitingOrder(client, { ...order, status: 'Cancelled' }, now), false);
  assert.equal(orderStatusLabel(state.row, now), 'Completed');
  await deleteOrderFiles(client, state.row, now);
  assert.equal(state.row.status, 'Completed');
  assert.equal(state.removed.length, 1);
});

test('deletion cannot run early or against an active/unknown document', async () => {
  const { client, state } = fake();
  for (const row of [order, { ...order, status: 'Printing' }, { ...order, status: 'Completed', created_at: 'invalid' }, { ...order, status: 'Cancelled', created_at: new Date(now).toISOString() }]) {
    await assert.rejects(deleteOrderFiles(client, row, now), { status: 409 });
  }
  assert.deepEqual(state.removed, []);
  state.row.status = 'Cancelled';
  await deleteOrderFiles(client, state.row, now);
  assert.equal(state.row.print_options.completionUnmarked, undefined, 'manual cancellation keeps its label');
});

test('failed deletion stays cancelled and inaccessible; later retry deletes without another retention wait', async () => {
  const failed = fake({ removalFails: true });
  await expireWaitingOrder(failed.client, order, now);
  await assert.rejects(deleteOrderFiles(failed.client, failed.state.row, now), { status: 503 });
  assert.equal(failed.state.row.file_deleted_at, undefined);
  assert.equal(documentSeconds(failed.state.row, now), 0);
  assert.equal(failed.state.marks, 0);
  const retry = fake(); retry.state.row = failed.state.row;
  await deleteOrderFiles(retry.client, retry.state.row, now + 60000);
  assert.equal(retry.state.removed.length, 1);
  assert.ok(retry.state.row.file_deleted_at);
});
