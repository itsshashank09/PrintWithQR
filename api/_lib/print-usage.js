import { fail } from './security.js';

const INDIA_OFFSET_MS = 330 * 60 * 1000;

export function indiaPrintDay(now = Date.now()) {
  const date = new Date(now + INDIA_OFFSET_MS).toISOString().slice(0, 10);
  const start = Date.parse(date + 'T00:00:00+05:30');
  return { date, timeZone: 'Asia/Kolkata', startsAt: new Date(start).toISOString(), endsAt: new Date(start + 86400000).toISOString(), asOf: new Date(now).toISOString() };
}

// Called only after the platform-admin check. Read minimal order metadata;
// file cleanup does not affect these retained completion records.
export async function completedPrintsToday(client, now = Date.now()) {
  const period = indiaPrintDay(now), counts = new Map();
  let cursor;
  for (;;) {
    let query = client.from('orders').select('id,shop_id').eq('status', 'Completed')
      .gte('completed_at', period.startsAt).lt('completed_at', period.endsAt).lte('completed_at', period.asOf)
      .order('id', { ascending: true }).limit(1000);
    if (cursor) query = query.gt('id', cursor);
    const { data, error } = await query;
    if (error || !Array.isArray(data)) throw fail(503, 'Unable to load today’s completed print counts. Please refresh.');
    if (!data.length) break;
    const next = data.at(-1).id;
    if (typeof next !== 'string' || !next || next === cursor) throw fail(503, 'Unable to load today’s completed print counts. Please refresh.');
    for (const row of data) counts.set(row.shop_id, (counts.get(row.shop_id) || 0) + 1);
    cursor = next;
    // Continue even after a short page: the Data API can cap responses below
    // our requested size. Keyset pagination avoids offset duplication.
  }
  return { counts, period };
}
