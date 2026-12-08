# Upload speed and limits — 27 October 2026

**Released 28 October 2026:** the owner authorized the database update and production deployment with “deploy it.” The 25-file test passed, the reviewed build was promoted to both domains and the limits are active. See `UPLOAD-SPEED-PRODUCTION-2026-10-28.md`. The review-stage notes below describe the state before activation.

## Requested behavior

The owner clarified: **25 files maximum and 50 MB total per submission**, not 25 MB per file. MB follows the existing binary byte convention (50 × 1,048,576 = 52,428,800 bytes). Exact boundary allowed. Keep original print quality, existing per-file pricing, ZIP download-only behavior and the absolute one-hour document lifetime. WhatsApp remains paused.

## Review build

- Staged review URL: https://frontend-du5y2xqjp-shashankshankarmadiwal-3838s-projects.vercel.app
- Deployment `dpl_9V4RYeeHFKWBpRjB5vvnVF7yEh3P`, READY, API execution region `hnd1` near Supabase Tokyo (`ap-northeast-1`).
- Source: `tmp/upload-speed-release-20261027/`, copied from verified production `dpl_3Ck3WgyzpFQ58AWRDA5oUc5a4m7U` with only this feature's overlays. Never deploy the whole main frontend while WhatsApp stays paused.
- Deployed with `--prod --skip-domain` to use the existing secure server environment. It is NOT promoted to the .in/.com domains. The project's default Vercel alias points to the review build.
- Ordinary preview `dpl_5JUzfjHBsNtC7hPdv7uQ2W3k8yHw` / `frontend-768b7kipj...` has no preview environment variables and cannot process uploads. Use the staged review URL above.
- Live .in and .com still serve `/assets/index-BK7JDDCq.js`, verified after staging.

## Implementation

- Reuse MIT-licensed [tus/tus-js-client](https://github.com/tus/tus-js-client), pinned npm version 4.3.1. No template replacement or arbitrary copied application.
- Up to two file transfers concurrently. Server checks up to two files concurrently. Bound memory/network use and retain original batch ordering.
- Large files (>6 MiB) use signed TUS at the direct storage hostname, `/storage/v1/upload/resumable/sign`, with 6 MiB chunks, no overwrite and bounded automatic retry. Small files keep the original multipart transfer, using the direct storage host.
- Pause/retry retains the large file's intent and resumable URL only in that tab's memory. No upload URLs, signatures or file fingerprints in browser storage. A different shop/expired authorization starts a new upload. Confirmed files are not reuploaded. Library errors are sanitized so credential-bearing URLs do not enter UI errors.
- Weighted progress combines both streams; confirmed file count is independent of bytes sent. Order confirmation remains separate. Wait for cancelled sibling work before allowing a retry.
- Client selection and server order validation enforce 25 files / 50 MiB combined. Server trusts its stored intent byte sizes, checks uploaded bytes and independently counts PDF pages. Original image/PDF/ZIP bytes are preserved.
- Receipts, customer status queries and image batch authorization/download preparation support 25 files. Existing status capabilities, shop authorization, signed URL lifetime, cleanup and pricing stay in force.

## Database activation — NOT applied

Production `commit_print_orders(text,jsonb,text)` still caps a batch at 10 files. The preview's UI supports selecting 25, but submissions of 11–25 cannot finish until the database update is approved. Do not present the 25-file end-to-end flow as live yet.

Migration: `supabase/migrations/20261028050129_upload_batch_25_files_50mb.sql` (renamed to match the applied remote migration version). It is based on the independently retrieved current function definition, raises the count limit to 25 and adds a combined-byte check inside the same transaction. Existing completed submissions remain idempotently replayable, including older submissions above the new byte ceiling. No table, bucket, policies, grants, data deletion or cleanup change.

Current function is SECURITY INVOKER; anon/authenticated have no EXECUTE; service_role does. CREATE OR REPLACE retains those permissions. Local SQL tests verify that they remain restricted.

After owner approval: apply ONLY this migration (never push all migrations: a paused WhatsApp migration is present), verify the exact function/grants, run the generated 25-file preview test, and promote the tested staged deployment if production deployment was authorized. The new combined ceiling affects new submissions against the shared backend; release the matching UI in the same approved rollout. Keep the old function definition as a rollback reference, but rolling back should preserve new 25-file receipts and limits unless explicitly agreed.

## Verification

- 59 tests pass against isolated release source, including actual backend modules, upload concurrency, ordering, pause/retry, privacy, boundaries and existing billing/queue/access regressions.
- Separate PGlite/Postgres test executes the actual proposed SQL: 25-file atomic commit, 26-file rejection, exactly 50 MiB acceptance, excess-byte rejection without partial records/trial consumption, ZIP null pricing, retry and capability restrictions.
- UI component rendering checks pass; no browser opened. Build and lint pass with pre-existing lint warnings.
- Live Storage test: generated 7 MiB PDF, pause after the first accepted 6 MiB chunk, resume, SHA-256 equality and anonymous download rejection. Generated object removed. 10.68 seconds for the entire workstation test including pause/resume and download verification; this is NOT a customer upload-speed guarantee or a before/after benchmark.
- Staged HTTP test: generated PDF/image/ZIP intents, direct transfers, correct orders and PDF pricing, idempotent resubmission, complete private receipt, authorized print initiation, anonymous denial. Only generated resources were accessed; all test users, shops, orders, intents and files removed afterward.
- All 94 staged source files match the tested local release by SHA-1. The generated three-file order confirmation returned in 2.03 seconds; file-transfer time is additional and depends on connection speed. This is a single synthetic sample, not a speed guarantee.
- Dependency lock comparison confirms no existing package versions changed. Audit reports pre-existing vulnerabilities in the Vercel helper/Zod and Razorpay/follow-redirects dependency chains (5 production advisories, 7 including development); none are in the new TUS dependency tree. No unrelated dependency changes were bundled.
- No existing documents accessed, production function/policy edits, custom-domain promotion, browser testing, Git commit or push.

## Evidence and commands

`tmp/upload-speed-release-manifest.json`, `tmp/upload-preview-remote-inventory-20261027.json`, `tmp/upload-isolated-tests-20261027.log`, `tmp/upload-database-20261027.log`, `tmp/upload-preview-build-20261027.log`, `tmp/upload-components-20261027.log`, `tmp/resumable-storage-verification-20261027.json`, `tmp/upload-preview-verification-20261027.json`, `tmp/upload-production-unchanged-20261027.json`.

- Local regression: `npm run test:uploads`.
- After database approval: `node scripts/verify-upload-preview.mjs --base=https://frontend-du5y2xqjp-shashankshankarmadiwal-3838s-projects.vercel.app --25-files`.
- The verification script creates/removes only its own generated fixtures. It never invokes whole-site cleanup.
- Release `node_modules` is a junction to frontend dependencies. Do not recursively remove or move through it.
