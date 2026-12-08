# Admin daily completed print jobs — 20 October 2026

Status: subsequently deployed with the owner's approval; see `ADMIN-DAILY-PRINTS-PRODUCTION-2026-10-20.md`. The notes below describe the implementation review before release. The owner clarified that a completed ten-page PDF is **one print job**, not ten prints/pages.

## Behavior

- Adds **Prints today — Completed jobs · IST** after Plan Details in the existing admin table. Existing Active/Inactive/Expired filters remain unchanged; the column is available for all listed shops, including the Active filter.
- Each individual order marked Done (`status = Completed`) counts once on its `completed_at` date in India. A job submitted yesterday and completed today counts today. Multiple-image submissions still have one underlying order per image; each completed file order counts once. A ZIP marked Done counts as one handled/completed order, regardless of the unknown number of files inside it.
- Pending, Printing, Cancelled, auto-expired Unmarked and orders without a completion timestamp do not count. This reports recorded completion, not hardware-confirmed printer output.
- Counts reset at midnight Asia/Kolkata (UTC+05:30). The visible admin page refreshes in the background each minute and when the tab becomes visible. An overnight tab clears the previous day's totals and refreshes at its day boundary using server time. Existing manual Refresh still works.
- Shops without completed jobs show **0**. Failed or unavailable counts show **—** with a retry explanation, never a false zero. Background refresh does not replace the table with a loading screen.
- Document removal after one hour does not reduce the count: completion metadata is retained separately from file storage.

## Implementation and permissions

The existing authenticated `GET /api/platform?action=admin` still checks the live `platform_admins` membership before reading shops or usage. The server adds `prints_today` to each shop and returns the India-day bounds and calculation time in `printStats`. The endpoint remains private/no-store and noindex.

The counter reads only order IDs and shop IDs, filtered by Completed status and the day's completion timestamps. It uses ID keyset pagination and continues through short server-capped pages, so totals do not silently stop at the Data API's default row limit. Shops and totals are fetched concurrently; there is no separate query per shop. Individual order IDs are not returned in the admin statistics response.

No new credentials, grants, schema migration, RLS policy, storage policy or scheduled job is required. There are no new public API routes. No customer document contents or filenames are fetched for the counter.

Core changes: mirrored `api/_lib/print-usage.js`, the mirrored platform handler's existing admin response, `Admin.jsx` and the small `AdminPrintsToday.jsx` table cell. `npm run test:admin` is included in `npm test`.

## Verification

- Six regression tests passed: India midnight bounds; per-order rather than per-page semantics; completion time rather than submission time; deleted files retaining counts; exclusion of incomplete/cancelled/Unmarked orders; more than 1,000 jobs; short capped pages; interrupted pagination; administrator-only access; idle shops; and private responses.
- Offline component checks passed for zero, formatted totals, unavailable/stale counts and the real Admin module. No browser was opened.
- `npm run check` passed with the existing lint warnings. Final targeted lint and build cover the last server-time rollover adjustment.
- A read-only check against the current Supabase project's metadata confirmed the helper's combined total matched the database's exact count for the same day and cutoff. The report is `tmp/admin-print-counts-readonly-20261020.json`; it contains no filenames, document links, account identifiers or credentials.
- No production data was inserted, updated or deleted. No deployment or Search Console change was performed. The paused WhatsApp integration was not resumed or edited.

## Release boundary

The last verified production release is documented in `PRODUCTION-RELEASE-2026-10-17.md` (`dpl_9ne8i5v14nb6JocmbHXcRtofhbY2`). Recheck the deployment before releasing. Do not deploy the full working tree while WhatsApp remains paused. For the next authorized release, use the verified production source, copy the new usage helper, Admin page and cell, then overlay only the new import and existing admin action block into its production platform handler. Preserve all other production files. No database prerequisite is needed.
