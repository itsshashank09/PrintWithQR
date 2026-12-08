const formatCount = new Intl.NumberFormat('en-IN');

export default function AdminPrintsToday({ count, available }) {
  const known = available && Number.isSafeInteger(count) && count >= 0;
  return <td style={{ padding: '15px 10px', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }} title={known ? 'Each order marked Done today counts as one completed job, regardless of its page count.' : 'Daily print counts are unavailable. Refresh the list to retry.'}>
    <strong style={{ color: 'var(--accent-color)', fontSize: '1.05rem' }}>{known ? formatCount.format(count) : '—'}</strong>
  </td>;
}
