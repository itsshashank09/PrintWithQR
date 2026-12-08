import { orderStatusLabel } from '../../api/_lib/queue-clock.js';

export default function OrderHistoryStatus({ order, now }) {
  const label = orderStatusLabel(order, now);
  return <span className={`neo-badge status-${label.toLowerCase()}`} title={label === 'Unmarked' ? 'The one-hour timer ended before this job was marked Done or Cancelled.' : undefined}>{label}</span>;
}
