// One deadline from submission. Printing, Done, Cancel and retries never reset it.
export const DOCUMENT_LIFETIME_MS = 60 * 60 * 1000;
export const QUEUE_WAIT_MS = DOCUMENT_LIFETIME_MS;
export function documentDeadline(order) {
  const created = Date.parse(order.created_at);
  return Number.isFinite(created) ? created + DOCUMENT_LIFETIME_MS : 0;
}
export function waitingDeadline(order) {
  return ['Pending', 'Printing'].includes(order.status) ? documentDeadline(order) : null;
}
export function waitingExpired(order, now = Date.now()) {
  const deadline = waitingDeadline(order);
  return deadline !== null && now >= deadline;
}
export function documentSeconds(order, now = Date.now()) {
  if (order.file_deleted_at || (order.status === 'Cancelled' && order.print_options?.queueExpiredAt)) return 0;
  return Math.max(0, Math.min(120, Math.floor((documentDeadline(order) - now) / 1000)));
}
export function customerQueueStatus(order, now = Date.now()) {
  return waitingExpired(order, now) ? { ...order, status: 'Cancelled', print_options: { ...order.print_options, queueExpiredAt: new Date(documentDeadline(order)).toISOString(), completionUnmarked: true } } : order;
}
export function orderStatusLabel(order, now = Date.now()) {
  const effective = customerQueueStatus(order, now);
  return effective.status === 'Cancelled' && effective.print_options?.completionUnmarked === true ? 'Unmarked' : effective.status || 'Pending';
}
export function countdownSeconds(order, now = Date.now()) {
  return Math.max(0, Math.min(3599, Math.floor((documentDeadline(order) - now) / 1000)));
}
