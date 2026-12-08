# PrintWithQR SEO and indexing audit

Updated 26 September 2026. Status: frontend SEO, design, and dual-domain changes deployed to production after owner approval. This is not a completed privacy or application-flow audit.

Dual-domain update deployed 26 September 2026: preview `dpl_D4qDUefDjK5dgQq8rFfb9zBHBcqC`, production `dpl_AnbXwRkguXoDC1qsvrJKCzF7zfHv`. All four production hostnames (`printwithqr.in`, `www.printwithqr.in`, `printwithqr.com`, `www.printwithqr.com`) now route to the same public and private pages without a hostname redirect. The remaining Vercel project-domain redirect from bare `.in` to `www` was removed after production deployment. Marketing links and QR URLs retain the current host; downloaded dashboard startup instructions now do too. The seven CORS-enabled API copies accept both domains. SEO metadata and sitemap still prefer `https://www.printwithqr.in` as the canonical source. All project checks passed; preview and live probes verified direct 200 responses and private-route noindex headers. Evidence: `.tools/indexing-dual-domain-preview.json`, `.tools/indexing-dual-domain-com-live.json`, `.tools/indexing-dual-domain-in-live.json`, and `.tools/indexing-dual-domain-apex-in-live.json`. Vercel domain inspection confirms both domain families belong to the same `frontend` project. Browser sign-in storage remains domain-specific.

Auth navigation performance update deployed to production after explicit post-preview approval: `dpl_C9afxsn4i4QXaEw6kUuVYr3PLJ6B`. The verified preview was `dpl_35ZfNFjpSde5zNYA3b32mZWHJzmm`. Login and registration are included in the first app bundle, marketing pages prefetch that bundle, and PDF.js loads only when a customer selects a PDF. Browser checks showed both forms without the previous intermediate loading screen on preview and production. `npm run check` passed before release. No 0.01-second load guarantee is possible across networks and devices.

Previous production deployment: `dpl_DkragVCPCZKmq8hHGLgdB755Voqw` on `https://www.printwithqr.in/`. The public marketing pages include a dark/light switch that shares the private app's `theme` browser preference. The homepage now leads with the business-owner message "One QR code. Every print request in one queue." and its primary action is "Start your business trial." The navigation says Register Business and Business Login. Full project checks passed before release; the business-owner preview was checked on desktop and mobile. Earlier production verification confirmed the theme switch and noindex headers on JavaScript and CSS assets.

Post-release HTTP audit on the canonical production host checked 54 URLs with no request errors or missing robots headers. The 12 intended public URLs appear in the new sitemap; private routes return noindex, unknown paths return noindex 404s, and the homepage has a canonical link and indexable response header. All three configured alias domains return 308 to `https://www.printwithqr.in/`. Evidence: `.tools/indexing-live-after.json`. One GET probe to `/api/verify` returned 500; this audit does not establish payment flow health. Search Console was not updated, and Google may continue to display the previous page until it recrawls.

After the business-owner copy release, seven targeted production probes (home, business page, registration overview and form, dashboard, sitemap, robots) returned 200 without request errors. The three public marketing routes were indexable and self-canonical; registration form and dashboard returned `noindex, nofollow, nosnippet, noimageindex` without canonicals. The sitemap still contains 12 public URLs and excludes private routes. The live homepage browser showed the new title, business-owner headline, trial CTA and navigation. Evidence: `.tools/indexing-b2b-live.json`.

Final pre-release preview: https://frontend-3jmqmhwt3-shashankshankarmadiwal-3838s-projects.vercel.app

Neumorphic design review preview: https://frontend-5b4oqpowr-shashankshankarmadiwal-3838s-projects.vercel.app — same SEO work, with the app's Outfit typography, `#E0E5EC` surface, raised/inset cards and ThreeUI Floating Dots primary links. The new preview built successfully and its homepage and pricing page were checked visually on desktop. The five SEO suites still pass. The previous 390px verification predates these CSS changes; the current browser viewport control did not apply a mobile size, so responsive behavior on this final preview remains to be visually checked.

Seven authenticated HTTP probes on the design preview (home, pricing, register, contact, dashboard, sitemap and robots) returned 200 with preview noindex headers; the generated sitemap still contains 12 canonical URLs. Evidence: `.tools/indexing-neumorphic-preview.json`. This was a targeted regression check after a visual-only change, not a repeat of the earlier 54-route audit.

## 1. Files changed for SEO

- `frontend/seo/site.mjs`: canonical origin, explicit route allowlist, social profiles, policy approval gate.
- `frontend/seo/content.mjs`: distinct content for 12 public pages and three policy drafts, confirmed pricing and contacts.
- `frontend/seo/render.mjs`, `frontend/public/marketing.css`: complete crawlable HTML, metadata, schema, navigation and responsive layout.
- `frontend/scripts/build-marketing.mjs`, `frontend/package.json`: generate HTML, sitemap and robots at build time; replace stale public sitemap/robots files.
- `frontend/seo/routing.mjs`, `frontend/middleware.js`, root `middleware.js`, both `vercel.json` files: route-specific indexing headers, redirects, private application rewrites and real unknown-page 404s.
- `frontend/index.html`, `frontend/public/print.html`, `frontend/vite.config.js`: private HTML metadata and equivalent local preview behavior.
- `frontend/src/App.jsx`, `pages/Landing.jsx`, `Login.jsx`, `Register.jsx`, `Admin.jsx`, `Dashboard.jsx`, `utils/payment.js`: public/private route separation, lazy private pages, session validation, brand consistency and safer document-link handling.
- `tests/indexing.test.mjs`, `scripts/audit-indexing.mjs`, root `package.json`: SEO regression checks and deployed URL audit.
- `scripts/vercel.mjs`, `frontend/.vercelignore`, `.github/workflows/deploy.yml`: explicit frontend configuration, safe packaging, preview-first deployment and SEO checks.

Earlier project/tool setup changes are separate and have been preserved. Changes are uncommitted and not pushed.

## 2. Routes added or changed

Added static public pages listed in section 7. `/register` now explains signup; the private form is `/register/start`. `/home` and public `index.html`/trailing-slash variants redirect to the canonical path. Unknown paths return 404 instead of a homepage-shaped 200. Three policy pages are review drafts.

## 3. SEO changes and evidence

The owner clarified that PrintWithQR markets to businesses with staffed print counters, including print shops, cyber cafés and hospital print desks. The homepage title, description and visible copy now address those owners directly in production.

Public pages have distinct titles/descriptions, one H1, normal links, breadcrumbs, canonical metadata and complete build-rendered content. Marketing pages load no application, payment or PDF JavaScript. False five-minute deletion and automatic-printing promises were removed. Branding and owner-confirmed pricing/social/contact details are consistent.

Local verification: all 11 duplicated API files match; 14 offline security scenarios and five SEO suites pass; lint has existing warnings but no errors; production build generates 15 public/draft pages. SEO suites were rerun successfully after contact/refund edits. Generated XML contains exactly 12 unique public URLs.

Authenticated HTTP audit of the initial SEO preview (`frontend-lhxfjmqin-shashankshankarmadiwal-3838s-projects.vercel.app`): all 54 responses carried noindex headers, including private pages, query variants, APIs, redirects and missing-file paths. Four aliases returned 308; eight missing paths returned 404; private application HTML had no public canonical. Sitemap and robots matched the intended allowlist and canonical origin. Eight API GET probes returned 405 and three returned 500 (`cleanup`, `create-print-order`, `verify`), still with noindex. Missing preview configuration is confirmed for cleanup; the other errors require separate application diagnosis. This is an indexing pass, not a backend functionality pass. Evidence: `.tools/indexing-preview-verified.json`.

Browser verification on the first preview: homepage and pricing at 390px mobile viewport have no horizontal overflow; registration form loads with noindex; logged-out dashboard redirects to login; inspected console errors were empty. Desktop homepage and policy draft were also reviewed. This is not an authenticated upload/payment/printing end-to-end test.

Final contact/refund update: the current preview above built successfully and its contact and refund pages were verified in the browser. Ten targeted HTTP checks (home, contact, all three policies, dashboard, shop, unknown page, sitemap and robots) returned the expected statuses and noindex headers with no request errors. Evidence: `.tools/indexing-preview-final.json`. The route implementation is unchanged from the full 54-URL audit. Browser viewport overrides were reset after mobile testing.

Search Console observations for `sc-domain:printwithqr.in`:

- Page indexing, last update 21 September: 1 indexed, 6 not indexed (3 redirects, 1 duplicate without a selected canonical, 2 discovered but not indexed).
- Duplicate example: `https://www.printwithqr.in/home`, last crawled 19 September. Existing validation shows a 24 September start; this audit did not initiate it.
- Submitted sitemap status Success, last read 15 September, 4 discovered URLs: the old production sitemap.
- HTTPS report, last update 17 September: 2 HTTPS URLs, 0 non-HTTPS, no critical issues.
- Core Web Vitals: insufficient usage data for both mobile and desktop; no field-performance pass can be claimed.

Search Console reports lag behind live changes. No sitemap resubmission, removal request or indexing request was submitted. Sitelinks and rankings are controlled by Google and are not guaranteed.

## 4. Sitemap

Intended production URL: https://www.printwithqr.in/sitemap.xml

Generated from the approved public allowlist. Excludes login, forms, private/transactional URLs, files, drafts, aliases and query variants. Uses only the canonical www.in origin and no invented modification dates. Production now serves the new 12-URL sitemap. Search Console still needs to read the updated version.

## 5. Robots

Intended production URL: https://www.printwithqr.in/robots.txt

Allows crawling so Google can read page/response noindex directives, and declares the canonical sitemap. Private indexing protection is delivered through `X-Robots-Tag` and HTML metadata, not a robots-only block. Unknown paths return 404. See [Google's noindex guidance](https://developers.google.com/search/docs/crawling-indexing/block-indexing).

## 6. Canonical strategy

Only `https://www.printwithqr.in` is the public canonical origin. Configured apex .in and .com/www.com aliases redirect there. Known public path aliases redirect to clean paths. Each approved public page has its own canonical; private pages have no homepage canonical. Query variants and all preview hosts receive noindex response headers. Production-host behavior was checked against 54 live URLs and the three alias domains.

## 7. Indexable public routes

`/`, `/features`, `/how-it-works`, `/pricing`, `/for-print-shops`, `/online-printing`, `/online-xerox`, `/qr-printing`, `/faq`, `/setup-guide`, `/register`, `/contact`.

These are indexable only on the canonical production host without query parameters. All preview pages remain noindex.

## 8. Private and transactional routes

Noindex: `/login`, `/register/start`, `/dashboard` and descendants, `/profile`, `/admin`, `/shop/:shopId`, `/order/:orderId`, `/payment/:shopId`, `/api/*`, `/print.html`, `/app.html`. Private HTML also uses noindex/nofollow/nosnippet/noimageindex; response headers add no-store and no-referrer.

Nonexistent customer, checkout, queue, uploaded-file and arbitrary dynamic paths return noindex 404s instead of exposing the homepage. Policy drafts, parameterized public URLs and previews receive noindex. Existing app routes are preserved where they actually exist.

Uploaded documents on Supabase are a separate origin. A sampled stored image returned 400 through unauthenticated public/authenticated URLs; a signed URL returned 200 with `X-Robots-Tag: none` (noindex/nofollow). However, the publishable project key could create that signed URL because storage SELECT policy is too broad. This is a confirmed access-control issue; it is not resolved by the file's indexing header. The sample does not establish behavior for every historical file or external copy. No document content was downloaded for this check.

## 9. Structured data

Organization, WebSite and WebPage on approved public pages; SoftwareApplication on the homepage; BreadcrumbList on public subpages. Official Instagram and YouTube appear in sameAs. No fabricated ratings/reviews, physical locations or unsupported delivery claims. Draft policies have no schema. JSON syntax, references and page consistency are tested; Google rich-result eligibility is not promised.

## 10. Remaining problems and release requirements

**Unresolved privacy issue after frontend release:** production shops/orders policies allow public CRUD and storage policies allow broad read/upload/delete. A publishable-key caller can bypass intended application checks. Repair requires coordinated guest order capabilities, scoped shop metadata and owner/admin policies, tested together. A separate test Supabase environment has been requested; production policies were not changed.

The privileged cleanup function and inaccurate private-bucket/public-URL assumptions also need remediation. The daily cleanup job is not a guarantee of deletion within five minutes. Dashboard link hardening in this preview is only a partial improvement.

Policy operator identity, postal address, effective date and operational details remain pending; see POLICY-REVIEW.md. Drafts are not effective terms. The preview build reports four dependency advisories (three moderate, one high) and a deprecated middleware runtime warning; these have not been represented as resolved.

No real customer registration, upload, subscription payment, printing or deletion was performed. Preview configuration still needs a safe test backend for those flows. Do not represent production privacy or end-to-end readiness as verified.

The owner approved and completed the production release. Production indexing and alias behavior were re-audited. The new sitemap still needs to be submitted or re-read in Search Console, followed by appropriate Google recrawl requests. Existing indexed private URLs may need Search Console removal after access controls and noindex are verified; no removal request has been made.

## 11. Exact production URL tested

**https://www.printwithqr.in/** — the pre-release production baseline is recorded in `.tools/indexing-live-before.json`; the post-release 54-URL audit is in `.tools/indexing-live-after.json`. The old homepage-style responses for private/unknown pages were replaced with noindex or 404 handling.

Preview audit evidence is kept separately from production evidence. The frontend production deployment was completed; no database migration was performed.
