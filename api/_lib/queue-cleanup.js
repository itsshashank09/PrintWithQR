import { BUCKET, fileKeys, fail } from './security.js';
import { QUEUE_WAIT_MS, waitingExpired, documentDeadline } from './queue-clock.js';

// Automatic expiry uses the existing Cancelled database state plus an Unmarked
// history flag. Explicit Done/Cancel wins the race and keeps its original label.
export async function expireWaitingOrder(client, order, now = Date.now()) {
  if (!waitingExpired(order, now)) return false;
  const { data, error } = await client.from('orders').update({
    status: 'Cancelled', completed_at: new Date(now).toISOString(),
    print_options: { ...order.print_options, queueExpiredAt: new Date(documentDeadline(order)).toISOString(), completionUnmarked: true }
  }).eq('id', order.id).eq('shop_id', order.shop_id).in('status', ['Pending', 'Printing'])
    .lte('created_at', new Date(now - QUEUE_WAIT_MS).toISOString()).select('id');
  if (error) throw fail(503, 'Unable to expire order.');
  return data?.length === 1;
}

export async function deleteOrderFiles(client, order, now = Date.now()) {
  if (!['Completed', 'Cancelled'].includes(order.status) || !Number.isFinite(Date.parse(order.created_at)) || documentDeadline(order) > now) throw fail(409, 'This document has not reached its one-hour deletion deadline.');
  const keys = fileKeys(order);
  const { error } = await client.storage.from(BUCKET).remove(keys);
  if (error) throw fail(503, 'Document deletion will be retried.');
  const { error: markError } = await client.from('orders').update({ file_deleted_at: new Date(now).toISOString() }).eq('id', order.id).eq('shop_id', order.shop_id).in('status', ['Completed', 'Cancelled']);
  if (markError) throw fail(503, 'Document deletion confirmation will be retried.');
  return keys.length;
}
