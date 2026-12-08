# PrintWithQR browser tools production release — 29 October 2026

The owner authorized production publication, then explicitly selected **browser-only tools first**, with the remaining tools marked Coming soon. The owner reports an existing commercial licence; its coverage has not been verified. No native/Artifex engine was published in this release, and no additional hosting service was provisioned.

## Published release

- Deployment: `dpl_62TzCmUsTGNwm5FfDMk9EEwCZTnq`, READY and promoted without rebuilding.
- Immutable deployment: https://frontend-ggy2l6wtt-shashankshankarmadiwal-3838s-projects.vercel.app
- Live: https://printwithqr.in/tools and https://printwithqr.com/tools, including both www hosts.
- Application entry: `/assets/index-W0ixekpi.js`.
- Toolkit entry: `/toolkit/assets/index-BFVDum2D.js`.
- Same project/team as production: `prj_mZaRLWj6Mfygy0aGJyxe8ZFgtlc2` / `team_H5KjyxVDLeLhX0BcCoTMCuvg`.
- Prior production / rollback reference: `dpl_9V4RYeeHFKWBpRjB5vvnVF7yEh3P`.

The dashboard's Tools action appears immediately before Settings and wraps on narrow screens. The protected `/tools` route hosts the toolkit in a same-origin frame to keep its styling isolated. Settings, dashboard navigation and sign-out use a source/origin-checked message bridge. Sign-out errors are acknowledged rather than reporting a successful sign-out prematurely. The parent theme switch is hidden while the toolkit's existing theme switch is active.

## Enabled tools and processing

Twelve tools are enabled: Merge, Split, lossless structure optimization, PDF to Image, Image to PDF, PDF to Text, Rotate, Crop, Watermark, Add Page Numbers, Bates Numbering, and Text to PDF. Other tools, including Flatten and Organize / Reorder, show Coming soon without upload controls. This is the owner's approved browser-first alternative to the requested native engines; it does not claim those native repositories are running on Vercel.

Processing uses PDF.js 6.4.299 and pdf-lib 1.17.1 on the user's device. Most editing runs in a cancellable Web Worker. PDF rendering/extraction uses PDF.js. Documents are not sent to a processing API, Supabase or another conversion service. Fonts, workers and rendering resources are served from the same website. Outputs live only in tab memory for up to one hour, with immediate deletion controls; leaving/refreshing the workspace clears them. Do not describe this as durable cloud history.

The 25-file / 50 MiB original-input limit is retained. Browser work is bounded to 300 pages, 40-megapixel images, 250 MiB result data and a worker timeout. Text-to-PDF currently supports Latin text with a 1 MiB text-input cap. Crop is a viewbox change, not redaction. Advanced forms/bookmarks and signed PDFs can require review after editing. Optimization returns the original bytes if repacking would increase the size. Larger or complicated documents may need a stronger device or fewer pages.

The latest visual Split/Crop/Watermark/Page Numbers editors, A4 image layout, per-result downloads, non-dismissive backdrop/Escape behavior and explicit X closure remain. The static Secure Processing 100% label was expressly requested by the owner; it is not a measured security score.

## Privacy, compatibility and scope

`/tools` and `/toolkit/*` return private/no-store and noindex headers. Toolkit assets have a same-origin frame policy and restrict connections to the same origin. Neither route was added to the sitemap. The existing public marketing/SEO pages remain indexable.

All **23 production API source files are byte-identical** to the prior verified release. Payments, the ₹1,999 lifetime plan, 59:59 queue expiry, printing, customer uploads and their 25-file/50-MiB limit were preserved. No Supabase policy, schema, bucket or customer data was changed. The paused WhatsApp code remains excluded. No Git commit/push was made.

Browser runtime notices are published under `/toolkit/licenses/`, with PDF.js resource notices under `/toolkit/pdfjs/` and font notices under `/toolkit/fonts/`. The browser inventory covers MIT, Apache-2.0, ISC, 0BSD and MIT/Zlib packages. No unlicensed watermark vendor source or AGPL native library is included in the toolkit assets.

## Verification

- 17 browser-processing scenarios passed, including actual worker processing, all three split modes, cancellation, one-hour expiry, and real PDF.js rendering/text extraction. Document network access was forbidden by the test harness.
- 16 independent MuPDF checks validated appearance, rotated/nonzero-origin crop geometry, watermark/number placement, page scope, text, split order and A4 dimensions. Generated pages were visually inspected.
- All 21 DOM interaction checks passed, including the four visual editors, explicit-only dismissal, availability badges and individual downloads.
- 28 existing SEO/payment/queue/upload-limit regression tests passed. The first invocation used an unrelated security-test preload with a required pricing assertion; rerunning these self-contained tests with their correct harness passed.
- Actual dashboard/frame components were rendered without a browser to verify action order, protected route, same-origin bridge, download permissions and private routing. Lint passed with existing warnings; builds passed.
- 13 authenticated staged HTTP checks matched the tested toolkit assets, verified routes and checked the unsigned API rejection. Promotion reused the verified production build.
- 22 live HTTP checks passed across all four custom-domain hosts: new entries served, toolkit workers/fonts matched, noindex/CSP present, unsigned API calls rejected, lifetime pricing preserved, and private tools absent from the sitemap.
- No browser was opened, no customer document was inspected, and no real payment/order was created.

## Sources and repeatable packaging

Use `tmp/toolkit-browser-release-20261029/` as the newest verified production source, checking for intervening releases first. Its `node_modules` is a junction; never recursively delete/move through it. The main checkout still contains paused WhatsApp work, so do not deploy the whole main frontend or push all Supabase migrations.

Canonical toolkit sources remain under `prototypes/dashboard-toolkit/`. From there, generate notices with `node scripts/browser-notices.mjs`, copy PDF resources with `node scripts/sync-pdf-assets.mjs`, then run `node node_modules/vite/bin/vite.js build --mode browser --base /toolkit/ --outDir dist/browser`. Copy that browser build to the release's `public/toolkit/` before deploying. The working `frontend/public/toolkit/` contains the same tested snapshot. Keep local/native mode separate from browser mode.

Evidence: `tmp/toolkit-browser-release-manifest.json`, `tmp/toolkit-browser-engine-tests.log`, `tmp/toolkit-browser-ui-tests.log`, `tmp/toolkit-existing-regression.log`, `tmp/toolkit-integration-tests.log`, `tmp/toolkit-final-verification.json`, `tmp/toolkit-production-promotion.log`, and `tmp/toolkit-production-verification.json`.
