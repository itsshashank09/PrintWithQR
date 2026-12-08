# Lifetime plan production release — 15 October 2026

User authorized production deployment with “deploy it” after confirming ₹1,999 paid once for lifetime platform access, without renewal fees.

## Deployment

- Status: READY, promoted successfully.
- Deployment: `dpl_GrvxEeUHJrtAPGUAMsChBaePuNiY`.
- Build URL: https://frontend-9bfjfoy4a-shashankshankarmadiwal-3838s-projects.vercel.app
- Project: `prj_mZaRLWj6Mfygy0aGJyxe8ZFgtlc2`, team `team_H5KjyxVDLeLhX0BcCoTMCuvg`.
- Production: https://printwithqr.in and https://printwithqr.com, including both `www` hosts.
- Framework: Vite/React, Node.js 24 on Vercel. Remote build-to-ready duration about 22 seconds.
- Source: base Git commit `ea93d43` plus the local billing overlay; no new Git commit or push was made.
- Previous production / rollback reference: `dpl_AYXzwYrXnjUg9iJ3AeEsKrr5eicq`.

## Release isolation

The full working tree includes the paused WhatsApp draft and was not deployed directly. Production's 84 source files were inventoried. Unchanged files were matched by SHA-1; affected non-billing files were restored from the previous deployment and their content hashes verified.

The isolated release is in `tmp/lifetime-release-20261015/`. Its manifest is `tmp/lifetime-release-manifest.json`. It changes 11 existing billing/UI/pricing files and adds the shared plan catalog and plan picker. The administrative billing guard was overlaid onto the production platform handler. The QR upload page, print queue, print-order service, customer styles and deployment configuration remain at the previous production version.

No WhatsApp components, routes, worker or configuration were included. All 21 dedicated WhatsApp draft files in the original workspace still match their pre-billing SHA-256 hashes. No WhatsApp migration, Supabase schema/policy/data change, environment-variable change, phone setup or Meta operation was performed.

Do not deploy the full working tree in future unrelated releases while that draft remains paused. Resume it only when the owner explicitly asks.

## Verification

- Full working-tree `npm run check` passed before release, with existing lint warnings.
- Re-ran the nine billing regressions and offline checkout UI integration against the exact isolated release; passed.
- Isolated local build and remote production build passed.
- Deployment was staged with `--prod --skip-domain`, checked through authenticated HTTP requests, then promoted.
- Staged URL and both apex domains passed 11 HTTP checks each: public pricing and existing plan prices; private payment shell with noindex; deployed app and shared lifetime catalog; invalid create-order requests rejected; authenticated-only lifetime checkout denied to anonymous callers; missing verification parameters rejected through both route aliases; private account access rejected; WhatsApp worker route absent (404).
- Both `www` pricing URLs returned 200 with the new lifetime price. Both domain families serve the same app entry bundle without cross-domain redirects.
- Post-deployment log query returned zero HTTP 5xx records for this deployment in the preceding 15-minute window at verification time.
- Runtime-only dependency audit reported zero known vulnerabilities. The remote full dependency install reported one high-severity development dependency advisory; dependencies were not changed by this release.

Reports are saved in `tmp/lifetime-verification-*.json`, with dependency and server-error audit summaries in `tmp/lifetime-runtime-audit.json` and `tmp/lifetime-postdeploy-server-errors.jsonl`.

No browser was opened, customer documents or account data read, actual payment made, or test order added to production. A real Razorpay test-mode transaction has not been completed; this release's captured-payment behavior was verified using synthetic provider responses.
