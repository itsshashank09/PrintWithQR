# PrintWithQR production release — 1 October 2026

Production: https://www.printwithqr.in/ . Final deployment: `dpl_AekvPooKFUjAVSwqNXPQvCDC57h6`, READY and promoted. Both .in and .com domain families serve the same application on their own hostname. Search canonicals consolidate to https://www.printwithqr.in.

The owner's latest whole-project instruction explicitly authorized implementation, safe database migrations and production deployment, superseding the earlier review-only gate. The existing sole platform administrator was preserved. Completed/cancelled document retention is ten minutes; pending/printing documents are preserved. No real customer document was downloaded for testing.

## 1. What we discovered

PrintWithQR is a React/Vite application with Vercel APIs and Supabase Auth, PostgreSQL, Realtime and private Storage. Customers use a business QR; authenticated staff manage the queue and open a browser printer dialog. No functioning automatic desktop printer agent was found in this repository. Existing public table and Storage policies defeated isolation despite RLS being enabled. Browser-editable admin/billing values and arbitrary file paths compounded the risk.

The old database cleanup used direct Storage metadata deletion and had 102,519 recorded failures at the audit snapshot. A separate daily cleanup could remove active jobs/order history. Static marketing rendering already existed and was preserved. Google was reporting both `/home` and `/` separately.

## 2. What changed

Shared server authorization and order-validation modules were added in `api/_lib/security.js` and `api/_lib/orders.js`, with `api/platform.js` for public shop projection, upload intents, customer status, verified membership, administrative operations, file authorization and status transitions. Both root and frontend API copies match (14 source files, 12 deployed endpoints).

Customer upload/status, Dashboard, Login, Profile and Admin now use the appropriate trusted API or membership-restricted reads. Registration/payment provisioning establishes memberships. Update/delete APIs require verified shop ownership or protected platform administration. Pricing, quotas, ownership and billing no longer depend on writable browser values. Frontend Supabase configuration fails closed instead of falling back to a production credential.

Changes also cover `api/cleanup.js`, database migrations, frontend SEO build/data, routing, `llms.txt`, browser print guidance, lazy fingerprinting, dependency lockfiles and regression checks. Existing neumorphic styling and blue Rectangle Print/Reprint buttons remain. The old three-minute reprint restriction and its one-second dashboard rerender were removed.

## 3. Security fixes

### Verified findings and current permissions

| Finding | Original finding confirmed? | Original severity | Current evidence/result |
| --- | --- | --- | --- |
| Broad `public.shops` CRUD | Yes | Critical | RLS enabled; authenticated SELECT only with active matching membership; no anonymous table grants or browser writes. |
| Broad `public.orders` CRUD | Yes | Critical | RLS enabled; authenticated SELECT only for member's shop; anonymous and cross-shop synthetic reads denied; mutations require server authorization. |
| Private `print-jobs` public SELECT/INSERT/DELETE | Yes | Critical | Bucket remains private, 50 MiB limit; no `storage.objects` policies remain. Anonymous listing/deletion and anonymous/authenticated direct download signing denied. Exact-key server-authorized signed upload succeeds. |
| Public `delete_old_print_jobs()` execution | Yes, callable permission; original deletion blocked by Storage protection | Medium permission issue; high cleanup failure impact | Still SECURITY DEFINER, fixed empty search_path; EXECUTE revoked from PUBLIC/anon/authenticated, service_role only; removed from scheduling. |
| Anonymous signing for a private object | Original permission defect confirmed; earlier audit did not reproduce an existing-object URL | High | New synthetic existing-object signing denied to anon and ordinary authenticated client. Authorized owning-shop API signing succeeds; other shop denied. |
| Mutable browser admin/ownership/pricing | Yes | Critical/High | Protected administrator/membership records and server validation now determine authorization; forged prices/page counts/paths and privilege escalation denied. |

Catalogs confirm RLS enabled (not FORCE) for shops, orders, shop_members, platform_admins, print_upload_intents and print_request_limits. `shops_member_read` and `orders_member_read` require active matching shop_members rows for auth.uid(); `members_read_self` permits only the caller's active memberships. Only these three SELECT policies exist for these tables. The remaining new tables default-deny browser access. Service_role has server access and bypasses RLS; it must stay secret and every API must authorize before using it.

`commit_print_orders` and `print_rate_limit` are SECURITY INVOKER with fixed empty search_path, EXECUTE service_role only. `configure_print_cleanup` is SECURITY DEFINER, fixed empty search_path, EXECUTE service_role only. Neither anon nor authenticated can execute any of these privileged functions. Vault stores the scheduler credential; Vercel stores the corresponding secret server variable.

### Current secure data flow

```text
Business QR -> public shop API (safe fields)
            -> rate-limited upload intent (shop + exact random path + secret hash)
            -> native signed upload to private Storage
            -> order API verifies intent, uploaded format/size and real PDF page count
            -> atomic server-only RPC calculates price, applies quotas, consumes intent
            -> customer capability permits only that customer's order-status response

Shop Supabase Auth -> verified membership
                  -> RLS shop-only order SELECT / Realtime queue
                  -> API authorizes order + shop -> signed file URL <=120 seconds
                  -> staff confirms print options in browser printer dialog
                  -> API transition Pending -> Printing -> Completed (or Cancelled)
                  -> ten minutes later file access denied; minute worker removes object
                  -> order metadata/history retained
```

The browser uses Supabase directly for Auth, RLS-protected shop reads/Realtime and exact-key signed uploads. Vercel endpoints perform public projections, capability validation, sensitive mutations, signed downloads, provisioning, payments and cleanup. Edge Functions are unnecessary for the current architecture. A signed download URL is a bearer capability until its short expiry; local staff downloads cannot be remotely erased.

Native signed upload capabilities last two hours. Abandoned intents are removed after their expiry plus ten minutes to avoid deleting an object while its upload URL is still valid. Terminal file URL expiry is capped at the remaining retention interval. A minute schedule normally removes eligible objects at the next run; outages/retries mean physical deletion cannot be promised at the exact second. API access is denied once the terminal deadline is reached. Active files have no automatic expiry in this release, matching the owner's instruction.

### Migration and recovery

Applied migrations: `supabase/migrations/20261001120117_secure_print_workflow.sql` (additive schema, protected roles, intents, RPCs, scheduler), then `20261001120617_restrict_print_access.sql` (permission cutover and terminal timestamps). All 49 existing shops mapped to owners, zero unmapped; one existing admin preserved. Existing terminal jobs received a cutover timestamp rather than being deleted immediately. Membership is no longer inferred from localStorage.

Compatible APIs/frontend were deployed before restrictive policies. Local code snapshots and versioned migrations were retained; no full customer-data export was created. Baseline old deployment `dpl_2TCNddjpd1V2RFceoVjz2F7botgD` expects insecure policies and must not be blindly restored. Prefer fixing forward or reverting to a compatible secured release while retaining the secure schema.

## 4. SEO fixes

Public pages have generated HTML, titles/descriptions, headings, canonical URLs, Open Graph, descriptive internal links and factual JSON-LD. `/home` permanently redirects to `/`. The sitemap contains only 12 approved public canonical URLs. Shop/customer/dashboard/admin/order/upload/checkout/payment/API and unrecognized dynamic routes return noindex controls. Draft policy pages remain noindex pending missing legal details. Private information is protected by authorization, independent of robots directives.

Robots.txt permits Google to crawl HTML and observe noindex; it references the canonical sitemap. Both domain families remain usable, while search canonicals avoid splitting organic signals across duplicate hosts. No Google URL Inspection or sitemap submission tools are exposed to this agent; no sitemap submission or indexing request was performed.

## 5. GEO fixes

Added factual `/llms.txt` with public business workflow, features, pricing, retention, support and useful public links. Organization contact information and actual Instagram/YouTube profiles are represented; FAQ schema corresponds to visible FAQ content. No fabricated reviews, ratings, locations, statistics or customers were added.

The current GEO Optimizer documentation was inspected; pinned CLI 4.18.3 produced before/after reports (50 to 63). This is a tool readiness score, not proof of an AI citation or ranking. Its generic recommendations were filtered against actual product capability. OpenSEO's current repository was inspected; its DataForSEO-backed research requires provider credentials/paid data. Those are not configured, so keyword volumes, difficulty and backlink metrics were not invented.

## 6. Content changes and business intent

Improved existing homepage, features, for-print-shops, FAQ, pricing, online-printing and setup guidance, with supporting workflow copy and draft privacy retention corrections. The focus is businesses running staffed printing counters: print/Xerox shops, offices, schools, hotels, hospitals and clinics. It explains QR document submission, shop queues, pricing and staff printing. Unsupported copies/full-POS/automatic printer claims were removed or corrected. No thin city/industry pages were generated.

Primary competitor pages establish relevant intent: [PrintKosh](https://printkosh.com/) emphasizes print-shop software, QR file transfer and revenue tracking; [QRPress](https://www.qrpress.in/) emphasizes direct QR uploads and copy-shop queues; [Princh](https://princh.com/industries/libraries/) addresses institutional printing and staff release controls. Inference: QR document upload and staffed print-shop workflow are closer-fit targets than generic PDF tutorials or QR label printer searches. These pages establish product intent, not keyword volume or a personalized Google rank order.

Prioritize natural phrases such as QR print shop software, Xerox-shop document upload, QR document submission and business printing workflow. Broad print-shop software can imply POS/inventory; hospital/clinic content must not imply medical-record integration or compliance certification. Existing business page plus practical setup guidance are more useful now than separate thin industry pages.

Legitimate authority opportunities: a factual software-directory profile where eligible; a practical QR-counter setup guide; consenting customer case studies with measured outcomes; print-industry/community demonstrations; links from real partner/customer resource pages where appropriate. No listings, outreach, purchases or automated backlink activity were performed.

## 7. GSC findings

Property: `sc-domain:printwithqr.in`; authenticated access reverified. Latest finalized available comparison retrieved on 1 October:

| Metric | Sep 1–28 | Aug 4–31 |
| --- | ---: | ---: |
| Clicks | 78 | 54 |
| Impressions | 435 | 224 |
| CTR | 17.93% | 24.11% |
| Average position (weighted from daily rows, approximate) | 5.06 | 9.91 |

Clicks increased 44.4%, impressions 94.2%, CTR declined 6.18 percentage points. These periods precede deployment and cannot measure this release. Totals aggregate daily property rows; page rows have different aggregation and should not be summed as property totals. Raw evidence is in `GSC-BASELINE-2026-10-01.json`.

| Top page (www.in unless shown) | Clicks | Impressions | CTR | Position |
| --- | ---: | ---: | ---: | ---: |
| /home | 41 | 219 | 18.72% | 5.6 |
| / | 36 | 220 | 16.36% | 4.5 |
| /qr-printing | 2 | 11 | 18.18% | 3.8 |
| /how-it-works | 1 | 7 | 14.29% | 3.6 |
| /for-print-shops | 0 | 9 | 0% | 4.2 |
| /features | 0 | 6 | 0% | 2.2 |
| /contact | 0 | 5 | 0% | 3.2 |
| /pricing | 0 | 5 | 0% | 3.4 |
| /setup-guide | 0 | 1 | 0% | 4.0 |
| non-www .in / | 0 | 1 | 0% | 2.0 |

Both homepage variants gained clicks, while /home remains the largest historical page; its permanent redirect and root canonical/internal-link alignment are the strongest immediate consolidation opportunity. The other public pages newly appear with tiny samples. There is no defensible page-loser diagnosis or high-impression low-CTR B2B query from these data.

Only 12 visible query rows were returned (16 impressions, one click), fewer than the requested top 20:

| Query | Clicks | Impressions | Position |
| --- | ---: | ---: | ---: |
| qr code xerox printer | 1 | 1 | 1 |
| qrcode printer | 0 | 3 | 49.3 |
| auto print qr code | 0 | 2 | 6.5 |
| canon 2770 | 0 | 1 | 2 |
| hindi me btao | 0 | 1 | 1 |
| how can i setup | 0 | 1 | 3 |
| is this already existing | 0 | 1 | 2 |
| koi charge lagega | 0 | 1 | 2 |
| point 2 | 0 | 1 | 3 |
| print with | 0 | 1 | 4 |
| qr print | 0 | 1 | 79 |
| who created it? | 0 | 1 | 1 |

The only current query approximately 5–20 is auto print qr code (two impressions). Print with is at position 4, ambiguous branded intent. QR code xerox printer is potentially relevant to shop printing but one impression cannot establish demand or qualified leads. No reliable branded/non-branded segment or high-impression CTR test exists. Emerging query rows and apparent disappearance of prior qrprint (nine impressions) are too small/privacy-filtered to treat as trends.

## 8. Deployment and verification

Final production build succeeded locally and on Vercel; frontend npm audit reported zero vulnerabilities. API-copy checks, lint (warnings remain), offline legacy regression tests, six secure-workflow tests and six indexing tests passed. Initial sandbox build spawn was blocked; approved build-helper execution succeeded.

Synthetic live integration tests passed 35 checks including signed customer upload, order creation, actual PDF pages/pricing, retry idempotency, cross-customer/cross-shop denial, RLS dashboard visibility, rejected admin escalation, file access/expiration, valid transitions and actual cron deletion. The worker deleted the synthetic completed document, retained its order row and preserved a pending control file. Seven additional live registration/account checks passed (registration, phone/password Auth, membership, profile update including a zero rate, rejected billing/admin mass assignment, account deletion and revoked access). All synthetic resources were cleaned up.

After the final dashboard adjustment, production route verification again passed 29 checks plus sitemap, robots.txt and llms.txt. The final artifact's security/workflow checks were repeated. The scheduled worker's latest three runs observed at 13:02–13:04 UTC returned 200 with no errors or timeout. `LIVE-VERIFICATION-2026-10-01.json` stores public route results.

No browser was opened for testing, per the owner's request. Responsive HTML/CSS and route metadata were checked, but visual mobile behavior, physical printer output, real Razorpay payment transactions, browser Realtime delivery and measured Core Web Vitals are not verified. No one-second/0.01-second loading promise is made. Lazy fingerprinting reduced the initial application bundle from about 461 KB to 415 KB (about 118 KB gzip); marketing content is static HTML.

## 9. What Google needs time to do

Google must recrawl /home's redirect, consolidate duplicate canonical hosts/paths and refresh titles, descriptions and structured data. Published crawlable HTML/sitemap/robots are verified live; actual indexing selection, rankings and AI citations are external outcomes. Nothing guarantees first position or a two-day organic ranking change. The current read-only MCP exposes analytics/property tools, not URL inspection, sitemap management or indexing requests. GSC authentication was preserved; it was not reconfigured.

## 10. Next priorities and remaining limits

1. Owner tests the mobile QR journey, dashboard print dialog and physical printing; use test-mode payment checks before claiming payment regression coverage. Add an isolated test backend when justified; no new paid infrastructure was created here.
2. Compare another finalized 28-day GSC period after recrawl; watch /home/root consolidation and qualified business registrations. Gather sufficient impressions before CTR experiments or additional sector pages.
3. Complete legal business details and review policy drafts before making them indexable. Confirm eligibility/settings for Supabase leaked-password protection (currently disabled) rather than changing subscription settings blindly.
4. Improve account-deletion lifecycle separately: the existing authorized delete-shop API removes DB/Auth records but does not guarantee physical Storage purge; cascading upload-intent deletion can orphan private files. Ordinary terminal cleanup is verified. Existing orphan/legacy objects must not be mass-deleted without a safe linkage/retention audit. This remains a retention/completeness limitation, not public access to those files under the new policies.
5. Root CLI development dependencies still have transitive npm advisories; they are not deployed in the frontend/server package. Avoid an unrelated forced major Vercel downgrade. Gradually maintain tooling and eliminate lint warnings. Current edge middleware deprecation warning is also a maintenance item.

Source, migrations and reports are saved locally. This release was deployed from the working tree; no Git commit/push was created because pre-existing uncommitted work is mixed into the checkout. Preserve this checkout and commit a reviewed release snapshot rather than blindly staging credentials or unrelated work. No secret values are included in this report.
