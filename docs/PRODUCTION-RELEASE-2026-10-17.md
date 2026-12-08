# One-hour expiry production release — 17 October 2026

The owner approved production deployment with “deploy it” after reviewing the replacement of the ten-minute rule with a 59:59 countdown.

## Release

- READY, promoted to production: `dpl_9ne8i5v14nb6JocmbHXcRtofhbY2`.
- Build URL: https://frontend-900vva4o2-shashankshankarmadiwal-3838s-projects.vercel.app
- Live: https://printwithqr.in and https://printwithqr.com, including both www hosts.
- Project `prj_mZaRLWj6Mfygy0aGJyxe8ZFgtlc2`, team `team_H5KjyxVDLeLhX0BcCoTMCuvg`.
- Vite/React, Node.js 24 on Vercel; remote build-to-ready duration approximately 23 seconds.
- Source: Git base `ea93d43` plus the previously deployed lifetime billing overlay and this local one-hour expiry overlay. No new Git commit or push was made.
- Previous deployment/rollback reference: `dpl_GrvxEeUHJrtAPGUAMsChBaePuNiY`.

## Behavior

Every submitted file has one deadline, `created_at + 60 minutes`, shown initially as 59:59. Printing, downloading, retries, Done and Cancel never extend it. Expired Pending/Printing jobs leave the active queue and appear as yellow Unmarked entries in Saved History. Explicit Completed/Cancelled labels remain intact. Stored files for all statuses expire at their original submission deadline; short-lived document access also obeys it.

The existing minutely cleanup worker removes expired files through the Storage API and retries failures. It retains order metadata for history. Physical removal follows the next successful sweep, so timeouts/provider errors/backlogs can delay deletion. Already-downloaded copies and printouts are outside this timer.

## Isolation

The 86 current-production source files were verified against their deployment SHA-1 hashes. The isolated release in `tmp/one-hour-release-20261017/` changes 12 existing files and adds only `OrderHistoryStatus.jsx`; 74 other production files remain unchanged. `tmp/one-hour-release-manifest.json` records the file hashes.

The working tree's paused WhatsApp routes, UI, worker, migration and configuration were excluded. All 20 dedicated draft files in the recorded hash inventory remained unchanged. Public marketing text that already mentions WhatsApp as an alternative communication channel is not the paused integration.

No Supabase schema, policy, bucket setting, scheduler or environment-variable changes were required. The existing active `printwithqr-storage-cleanup` job calls https://www.printwithqr.in/api/cleanup every minute.

## Verification

- Exact isolated release: 27 backend/expiry/security/billing tests, upload/queue/history component rendering, checkout UI verification and production build passed.
- The upload inventory matched the 87 intended source files. Credential files, dependencies, test files and the paused integration were excluded.
- Staged production used `--prod --skip-domain`; 18 deployed HTTP checks and 13 generated-file checks passed before promotion. The staged fixture mode uses Printing rows to avoid racing the old production ten-minute waiting rule.
- After promotion, both apex domains passed 18 HTTP checks each: current dashboard bundle and yellow theme styling, private-page noindex, updated retention copy, lifetime pricing/catalog, anonymous access rejection, payment input validation, cleanup authentication and absence of the paused worker route.
- All four domain hosts returned HTTP 200 and the same application entry `/assets/index-BhpxU6Fn.js`, without a cross-domain redirect.
- Production then passed all 13 generated-file checks with normal Pending and Printing fixtures. These verified expired PNG/PDF/ZIP access denial, Unmarked private receipts, remaining signed-link lifetime, Done preserving the deadline, conditional retirement, actual Storage API deletion and retained metadata. All generated orders, files, shop and test account were removed. No customer documents were opened or downloaded, browser opened, real payment made, or whole-site cleanup manually invoked.
- The first staged fixture run correctly encountered HTTP 410 after its near-expiry fixture elapsed during the test itself; moving the Done assertion next to the lifetime measurement fixed the test timing. The complete staged and production runs then passed without changing the application deadline.
- Initial post-promotion HTTP 5xx log scan: zero records. The remote install reported the same existing development-dependency advisory as the previous release; package files and runtime dependencies were unchanged.
- The scheduled cleanup response at **19:04 IST** (13:34 UTC) returned HTTP 200, `retentionMinutes: 60` and `failures: 0`. The preceding request timed out on the caller side; the next scheduled run recovered without changing the scheduler or manually running global cleanup.

Reports: `docs/ONE-HOUR-TIMER-DEPLOYMENT-VERIFICATION-STAGED.json`, `docs/ONE-HOUR-TIMER-DEPLOYMENT-VERIFICATION.json`, `tmp/one-hour-verification-*.json`, `tmp/one-hour-domain-verification.json`, `tmp/one-hour-production-server-errors.jsonl`.

## Future releases

Do not deploy the whole working tree while WhatsApp remains paused. Start from this isolated production source and overlay only authorized changes. The main `api/` and `frontend/api/` mirrors contain the same core expiry edits, but their platform handler also retains the unpublished WhatsApp draft.
