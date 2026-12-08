# One-hour document expiry — 17 October 2026

Status: subsequently deployed with the owner's approval. See `PRODUCTION-RELEASE-2026-10-17.md` for the production release and verification. The local-review notes below describe the implementation before that release.

## Requested behavior

The owner explicitly replaced the previous ten-minute waiting limit with **59:59**, including jobs that have entered Printing. There is one absolute deadline: `orders.created_at + 60 minutes`. Printing, retrying, downloading, Done and Cancel do not reset it.

- Pending and Printing orders disappear from the active queue at the deadline. Both the display and server authorization check expiry independently of the cleanup worker.
- Unfinished expired orders use the existing database status `Cancelled`, with `print_options.completionUnmarked = true` and `queueExpiredAt` recording the original deadline. Saved History and the private customer receipt display **Unmarked**. The shop history badge uses yellow styling in both existing themes.
- Orders explicitly marked Done retain Completed history. Explicit Cancel retains Cancelled history. Their files still expire at the original submission deadline.
- The cleanup endpoint expires both Pending and Printing, then removes eligible files through the Supabase Storage API. It preserves order metadata for history. Failed removals remain inaccessible and eligible for retry.
- Short-lived file URLs are capped by the remaining submission lifetime. Expired files cannot receive new single or batch signed URLs; late Print/Done/Cancel writes cannot rescue expired jobs.

This changes existing old Printing jobs too: when this release is deployed, those older than one hour will disappear and become eligible for deletion. Already-deleted files cannot be recovered by the longer deadline.

## Supabase checks and limits

Read-only configuration checks confirmed the existing active `printwithqr-storage-cleanup` cron job runs every minute and calls `/api/cleanup`; it does not call the legacy SQL cleanup function. The current status constraint already supports the states used here, so no database migration or policy change is required.

The countdown/access cutoff is one hour. Physical Storage deletion follows on the next successful worker sweep, normally within the next minute; provider failures or a cleanup backlog can delay physical removal. The worker processes bounded batches and retries rather than claiming deletion succeeded. Previously downloaded files, already-open print views, printouts and provider backups cannot be erased by this timer.

## Verification

- `npm run check` passed: API mirror consistency, lint, security/customer/upload/image/ZIP/queue/billing regressions, existing offline integration regressions, indexing checks and production build. Existing lint warnings remain.
- The component verification script passed without opening a browser: fresh 59:59 timer, Printing countdown continuing beyond ten minutes, expired Pending/Printing hidden, mixed image groups, yellow status class, retained Done/Cancel labels and private saved history without document paths, filenames or access hashes.
- Focused backend tests passed for exact expiry boundary, reload stability, all statuses sharing creation time, signed URL limits, late status-update rejection, Done racing expiry, storage deletion failures/retry and retained order metadata.
- Final targeted lint, component verification and build passed after the history badge styling adjustment.
- Only synthetic in-memory data/mocked provider responses were used. No customer documents were downloaded or test orders inserted into the production project. The optional deployment integration scripts were updated for one-hour fixtures but were **not run** against a deployed release.

Logs: `tmp/one-hour-check.log`, `tmp/one-hour-lint.log`, `tmp/one-hour-build.log`.

## Release boundary

The WhatsApp/Meta work remains paused. Its dedicated files were not edited or configured. Old ten-minute wording in that unpublished draft is deliberately untouched and must be reconciled only when the owner resumes that integration.

Do not deploy the full working tree: it includes the paused integration. Prepare the next release from the production source documented in `PRODUCTION-RELEASE-2026-10-15.md`, then overlay only this task's core expiry, history, receipt and retention-copy changes. In particular, keep the production platform handler and Upload/PrintQueue free of paused WhatsApp routes and UI. Apply mirrored API changes together with frontend changes. A production approval and post-deployment synthetic verification are still needed before claiming this policy is live.
