# Upload speed production release — 28 October 2026

The owner authorized the prepared database update and production deployment with **“deploy it”** after reviewing the proposed 25-file / 50 MB total release.

## Deployment and limits

- Promoted deployment: `dpl_9V4RYeeHFKWBpRjB5vvnVF7yEh3P`, READY.
- Build: https://frontend-du5y2xqjp-shashankshankarmadiwal-3838s-projects.vercel.app
- Live: https://printwithqr.in and https://printwithqr.com, including both www hosts.
- Project `prj_mZaRLWj6Mfygy0aGJyxe8ZFgtlc2`, team `team_H5KjyxVDLeLhX0BcCoTMCuvg`.
- API executes in Tokyo `hnd1`, near Supabase `ap-northeast-1`; the website's static assets still use the CDN.
- Current app entry: `/assets/index-DN597z9f.js`; upload module `Upload-SUV8vo-o.js`.
- **25 files maximum, 50 MB combined per submission**, using the existing 52,428,800-byte convention. Original file bytes and print quality are preserved.
- Two uploads and two server document checks at a time. Large uploads use pinned `tus-js-client` 4.3.1, exact-path signed TUS, 6 MiB chunks, pause/resume in the same browser tab and bounded retry. Small uploads keep multipart transfer. Both use the direct Supabase storage hostname.

## Database

Applied only `upload_batch_25_files_50mb` to `lvtmbhxjkuocohcdwclu`. Remote migration version `20261028050129` matches local `supabase/migrations/20261028050129_upload_batch_25_files_50mb.sql`.

The existing `commit_print_orders(text,jsonb,text)` definition was compared with the captured review baseline before replacement. Only the batch-count and combined-byte validation were extended. No other migration was applied. This is still SECURITY INVOKER: anon and authenticated cannot EXECUTE, service_role can. Existing policies, bucket configuration, retention, administrator access and data were preserved. Existing committed submissions can be retried without duplicate orders or trial charges.

The function's new byte ceiling applies to new submissions against the shared backend. The matching UI and API are now deployed. No production document was accessed or deleted; generated verification resources were removed explicitly.

## Verification

- Review source had 59 passing backend/security/billing/upload/queue tests and successful lint/build/component checks. No browser was opened.
- Actual SQL fixture tests verify 25 files, 26-file rejection, exactly 50 MiB acceptance, excess-byte rollback, idempotent retry, ZIP pricing and restricted grants. The SQL test passed again after aligning the migration filename with the remote version.
- All 94 staged source files match the tested isolated release by SHA-1. Promotion reused that build without rebuilding it.
- Full staged HTTP test after migration: 25 generated files (one 7 MiB two-page PDF, 23 PNGs, one ZIP) reached their generated shop. PDF pages and pricing were counted on the server; ZIP pricing stayed pending. The private receipt included all 25 files, retry returned the same IDs, owner printing worked, anonymous signing was rejected, all 23 images authorized together, and a 26-file request was rejected. All generated files, users, shops, orders and intents were removed afterward.
- After promotion, all four custom-domain hosts returned the new app entry and private noindex headers. Live anonymous admin access returned 401; a live 26-file request returned 400; lifetime pricing remained ₹1,999; deployed upload code includes the signed resumable endpoint.
- Security advisors remain unchanged: four INFO entries for deliberately server-only RLS tables without client policies and the existing leaked-password-protection warning. No new advisory was introduced. References: [RLS advisory](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

Network speed and file size still determine transfer time; no fixed upload-time guarantee was made. Browser testing remains with the owner.

## Release source and future work

Use **`tmp/upload-speed-release-20261027/`** as the newest verified production source, checking for intervening deployments first. Its `node_modules` is a junction: do not recursively delete/move through it. The main checkout includes paused WhatsApp work, so **do not deploy the entire main frontend** or push all Supabase migrations. No WhatsApp code, migration or setup was activated in this release.

Git base remains `ea93d43` on `codex/project-setup`, with previously approved overlays and this upload feature. No commit or push was made. Previous website deployment / rollback reference: `dpl_3Ck3WgyzpFQ58AWRDA5oUc5a4m7U`. A rollback should preserve 25-file tracking and access; old frontend code contains 10-/20-file assumptions. Original function reference: `tmp/upload-original-commit-function-20261027.sql`.

Evidence: `tmp/upload-speed-release-manifest.json`, `tmp/upload-staged-remote-inventory-20261027.json`, `tmp/upload-25-file-verification-20261028.json`, `tmp/upload-25-file-live-20261028.log`, `tmp/upload-database-20261028.log`, `tmp/upload-promotion-20261028.log`, `tmp/upload-production-verification-20261028.json`, `tmp/upload-production-errors-20261028.jsonl`.
