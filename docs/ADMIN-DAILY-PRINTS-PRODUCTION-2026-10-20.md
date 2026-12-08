# Admin daily print counts production release — 20 October 2026

The owner authorized production deployment with “deploy it” after confirming that a completed ten-page PDF counts as one job.

## Deployment

- READY and promoted: `dpl_3Ck3WgyzpFQ58AWRDA5oUc5a4m7U`.
- Build URL: https://frontend-5ixwyqpom-shashankshankarmadiwal-3838s-projects.vercel.app
- Live admin: https://printwithqr.in/admin and https://printwithqr.com/admin, including www hosts.
- Project `prj_mZaRLWj6Mfygy0aGJyxe8ZFgtlc2`; team `team_H5KjyxVDLeLhX0BcCoTMCuvg`.
- Vite/React, Node.js 24, iad1. Build-to-ready duration approximately 25 seconds.
- Source: Git base `ea93d43` plus prior deployed overlays and the local daily-jobs overlay. No new Git commit or push was made.
- Previous production / rollback: `dpl_9ne8i5v14nb6JocmbHXcRtofhbY2`.

## Behavior

The admin table shows **Prints today — Completed jobs · IST** for each listed shop. Each order marked Done counts once on its completion date. Counts use midnight-to-midnight India time and refresh each minute while the page is visible. Pending, Printing, Cancelled and Unmarked jobs do not count. Deleted files retain their completion count. Unavailable counts display a dash instead of a false zero. See `ADMIN-DAILY-PRINTS-REVIEW-2026-10-20.md` for the detailed semantics, including image groups and ZIP orders.

## Release isolation

Current production's 87 source files were verified against deployment SHA-1 hashes. The isolated source is `tmp/admin-prints-release-20261020/`. It changes only `api/platform.js` and `src/pages/Admin.jsx`, and adds `api/_lib/print-usage.js` and `src/components/AdminPrintsToday.jsx`. The remaining 85 production files are unchanged. All 89 uploaded source files were verified again against the staged deployment's hashes before promotion.

The production platform handler was used as the base: only the new import and existing admin action block were overlaid. No paused WhatsApp components, routes, workers, migrations or configuration were included. The one-hour cleanup and lifetime billing code remain unchanged. No database migration, policy, permission, scheduler or environment-variable change was required. The sole existing platform administrator was preserved.

## Verification

- Exact isolated source passed 22 backend/security/usage/billing tests, the admin UI component checks and its production build.
- The staged deployment passed seven HTTP checks before promotion: private admin shell, anonymous statistics rejection, absent paused-worker route, existing lifetime pricing, private shop dashboard, current app entry and the admin module containing the new column and count integration.
- After promotion, both apex domains passed the same seven HTTP checks. All four domain hosts served HTTP 200 and the same app entry `/assets/index-BK7JDDCq.js`. The admin module is `Admin--HP3Tigu.js`.
- Post-deployment HTTP 5xx log scan returned zero records.
- The feature's read-only live-metadata check matched the database exact count for the same India day/cutoff. No document contents, filenames or private links were requested by the counter.
- No browser, real payment, production test account, new administrator or synthetic production order was used. Existing administrator login was not assumed or impersonated. Authorized successful admin-response behavior was tested offline; live deployed access rejection, source identity and read-only counting were verified separately.

Reports: `tmp/admin-prints-release-manifest.json`, `tmp/admin-prints-release-tests-20261020.log`, `tmp/admin-prints-release-components-20261020.log`, `tmp/admin-prints-release-build-20261020.log`, `tmp/admin-prints-verification-*.json`, `tmp/admin-prints-domain-verification-20261020.json`, `tmp/admin-prints-production-server-errors-20261020.jsonl`.

## Future releases

Use this isolated release as the latest verified production source, checking for intervening deployments first. Do not deploy the full main working tree while WhatsApp remains paused. The main API mirrors include the new counter, but also retain the unpublished integration in their platform handler.
