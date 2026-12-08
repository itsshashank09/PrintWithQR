# PrintWithQR security revalidation and staging gate

> Historical pre-migration audit. The owner's subsequent whole-project instruction authorized implementation and production deployment. Current secured configuration, migrations, verification and remaining limitations are recorded in [the production release report](PRODUCTION-RELEASE-2026-10-01.md). The stop gate and findings below describe the earlier snapshot, not the current deployed state.

Review date: 1 October 2026, Asia/Calcutta. Supabase cron snapshot: 16:50 IST.

## Executive decision

The live public table and Storage permissions still present critical cross-shop risks. The current application cannot safely be secured by removing those permissions before compatible customer, dashboard, profile, and administrative paths exist.

**Stop at the staging infrastructure gate.** No isolated staging backend is available in the connected account. Phase 4 of the owner's instructions requires determining the requirements and stopping before creating or changing infrastructure. This review does not authorize production migration.

No production policies, schema, rows, files, functions, cron jobs, credentials, infrastructure, website code, or deployments were changed. The only file created for this task is this local review record. Existing uncommitted project changes were preserved. No real customer rows, document contents, or real Storage object names were requested. No destructive function was invoked.

## Evidence and limits

Live evidence came from Supabase project/branch inventories, PostgreSQL catalogs, policies, grants, bucket configuration, function and trigger definitions, Realtime publication metadata, aggregate cron execution metadata, and Supabase's security advisor. Vercel project, deployment, cron, and environment-variable metadata were inspected through read-only API requests using the existing local login. Secret values were suppressed.

Four safe anonymous API probes used the application's publishable key without printing it: SELECT requests limited to zero rows, a Storage list request for a randomly generated nonexistent prefix, and a signing request for a randomly generated nonexistent object. None requested an existing customer object.

The current working tree was reviewed. Production deployment metadata was identified, but its Git SHA alone does not prove that all uploaded source files equal the dirty local checkout. Exact backend artifact parity and physical printer output remain unverified. No signed URL was generated for an existing object, and no authenticated customer-data query or live write exploit was performed.

Current Supabase documentation and relevant changelog entries were checked. The GSC, GEO Optimizer, and OpenSEO repository documentation was inspected for capability planning only. No SEO analysis, content generation, or tool installation was performed during this gate.

## Current environments and tool capabilities

| Area | Verified current state | Implication |
| --- | --- | --- |
| Supabase | One accessible project: QRPrintPlatform, ref lvtmbhxjkuocohcdwclu; healthy; ap-northeast-1; PostgreSQL 17.6.1.147 | This is the existing production backend, not staging. |
| Supabase branches | Empty list | No managed staging branch exists in this project. |
| Supabase Edge Functions | Empty list | Current trusted application logic is in Vercel API handlers. |
| Migration history | supabase_migrations.schema_migrations does not exist | A branch created solely from migration history would not reproduce the current application schema; a reviewed schema baseline is required. |
| Vercel | Project frontend, prj_mZaRLWj6Mfygy0aGJyxe8ZFgtlc2; Vite; Node 24; no configured rootDirectory | The repository's scripts deploy from frontend; both API copies must stay synchronized. |
| Production deployment | dpl_2TCNddjpd1V2RFceoVjz2F7botgD, READY; Git metadata ea93d43019d7622ece067aac76353e65b2e6b732, codex/project-setup | Both .in and .com, including www variants, are aliases of this production deployment. Vercel's Git production branch is main. |
| Vercel environments | Every listed project variable targets production only; no preview/development target or branch override was listed | Existing preview URLs do not establish test-backend isolation. |
| Local environments | Root .env and frontend/.env.local point to the production Supabase host; cached preview env has no Supabase configuration; no local Supabase config or Docker on PATH found | Do not run integration tests or test uploads using these local configurations. |
| Frontend fallback | supabaseClient.js contains the production host and publishable-key fallback | A preview missing its own configuration can still connect its browser directly to production. Target configuration must fail closed. |
| GSC | Five tools exposed to this agent; get_capabilities reports authenticated | Preserved without reconfiguration. The capability response advertises additional server tools that are not currently exposed to this agent. Baseline analytics are deferred. |
| GEO/OpenSEO | No corresponding MCP tools exposed to this agent | Repository availability is not an authenticated tool connection. Any later installation, provider credentials, and costs need separate inspection. |

The reviewed env files are gitignored and not tracked. No service-role key, CRON secret, Razorpay secret, or secret-key reference was found in the reviewed frontend source/public/SEO trees. This is a scoped source check, not proof that no secret has ever appeared in historical commits or deployed artifacts.

## Security findings

| ID | Finding | Confirmation | Severity | Evidence |
| --- | --- | --- | --- | --- |
| S1 | public.shops permits broad public CRUD | Confirmed | Critical | All four permissive policies apply to PUBLIC with unconditional conditions; anon/authenticated have CRUD grants. Anonymous zero-row REST probe returned 200 and an empty array. |
| S2 | public.orders permits broad public CRUD | Confirmed | Critical | Same grant/policy combination; anonymous zero-row REST probe returned 200 and an empty array. |
| S3 | Private print-jobs bucket has public SELECT/INSERT/DELETE | Confirmed | Critical | public=false, but storage.objects policies check only bucket_id. Anonymous nonexistent-prefix list returned 200 and an empty array. |
| S4 | delete_old_print_jobs() is a public SECURITY DEFINER function | Callable permission confirmed; current direct-deletion impact blocked | Medium currently | EXECUTE granted to PUBLIC/anon/authenticated/service_role; owner postgres; no fixed search_path. An enabled statement trigger blocks its direct DELETE unless the special Storage deletion setting is enabled. Function was not called. |
| S5 | Browser uses localStorage shop IDs for authorization-sensitive queries | Confirmed in current code | Critical in combination with S1/S2 | Dashboard selects by localStorage shopId; status updates use only order ID. RLS does not enforce membership. |
| S6 | Customer/order/file authorization insufficient; admin state client-writable | Confirmed from code plus live policies | Critical | Public order-status query joins shops(*); browser signs arbitrary stored paths; authenticated admin APIs trust shops.is_admin, which public writes can change. |
| S7 | Minute cleanup has only failed recorded executions | Confirmed, count increased | High operational/privacy risk | 102,519 recorded runs were failed at the snapshot; every failure message matched the Storage direct-deletion protection error. |
| S8 | Cleanup does not establish a reliable five-minute retention guarantee | Confirmed design/configuration problem; actual daily execution outcome unverified | High | Live minute job directly deletes Storage metadata and fails. Live Vercel cron is daily at 0 0 * * *; API selects files older than five minutes when invoked, and removes older order rows. |
| S9 | Order creation trusts browser-supplied file references | Confirmed in current code | High; public table bypass is Critical | Server converts item.file_path to a string but does not validate its bucket, object existence, size/type, shop binding, or upload session before inserting. |
| S10 | Anonymous signed-URL authorization for an existing object | Permission flaw confirmed; existing-object issuance not reproduced | High | Current SELECT policy has no owner/shop/operation check. Missing-object signing returned HTTP 400, not_found, and no URL. This neither demonstrates successful signing nor establishes denial for an existing object. |

### S1: shops, roles, attack path, and dependencies

RLS is enabled and not forced. PUBLIC includes anon and authenticated. Both roles have schema usage and table SELECT, INSERT, UPDATE, and DELETE grants. service_role has the same table grants and bypasses RLS.

| Policy name | Operation | Condition | Roles |
| --- | --- | --- | --- |
| Shops public select policy | SELECT | USING true | PUBLIC |
| Shops insert policy | INSERT | WITH CHECK true | PUBLIC |
| Shops update policy | UPDATE | USING true; WITH CHECK true | PUBLIC |
| Shops delete policy | DELETE | USING true | PUBLIC |

A caller can bypass safe API field filters and alter shop rates, ownership convention, subscription/quota fields, and is_admin through the Data API. The table has a text primary key and no Auth-user foreign key; the application normally uses the Auth user ID as the shop ID by convention.

The critical escalation chain is inferred directly from the verified policy and API code: write is_admin=true to the caller's shop row; use the caller's valid Auth session; call update-shop or delete-shop for another shop. Those endpoints read the mutable is_admin field to approve service-role operations. update-shop can also change the target Auth account's password. No step in this attack chain was executed.

Public shop reads currently support the customer QR page and price/subscription checks. Authenticated shop reads/writes support login recovery, profile edits, and admin screens. Profile's missing-row fallback sets is_paid=1 and an active subscription; its phone fallback can change a shop ID. Replacement owner/profile/provisioning/admin paths are required before restricting these policies. Billing, quotas, ownership, and admin permissions must become server-controlled.

### S2: orders, roles, attack path, and dependencies

RLS is enabled and not forced. anon and authenticated have schema usage and table CRUD grants; service_role bypasses RLS.

| Policy name | Operation | Condition | Roles |
| --- | --- | --- | --- |
| Orders select policy | SELECT | USING true | PUBLIC |
| Orders public insert policy | INSERT | WITH CHECK true | PUBLIC |
| Orders update policy | UPDATE | USING true; no explicit WITH CHECK | PUBLIC |
| Orders delete policy | DELETE | USING true | PUBLIC |

The UPDATE policy does not impose row isolation; its effective new-row constraint remains unconditional. Database constraints enforce the primary key, the shops foreign key with ON DELETE CASCADE, and allowed status values, but these are not shop authorization. shop_id is nullable.

A caller can read file references/order details, create orders without endpoint pricing/quota checks, change another shop's status or fields, or delete orders. These conclusions follow from grants plus policies; no real rows were read or changed.

Customer status currently depends on anonymous SELECT and Realtime. The dashboard depends on authenticated SELECT/UPDATE and Realtime. Official order creation is already service-role/server-side, so denying direct public INSERT need not break that server insert, but it does not fix the endpoint's file-validation flaw. Replace public customer status before revoking SELECT. Preserve authenticated member SELECT for dashboard Realtime or replace it with an authorized server subscription.

### S3/S10: Storage and signed URLs

print-jobs is private. storage.objects has RLS enabled and not forced. Bucket-level file_size_limit and allowed_mime_types are both null. Browser UI allows PDF/PNG/JPG/JPEG up to 100 MB, but browser checks do not enforce the bucket's admission rules.

| Policy name | Operation | Condition | Roles |
| --- | --- | --- | --- |
| Allow signed url access | SELECT | bucket_id = print-jobs | PUBLIC |
| Allow public uploads | INSERT | bucket_id = print-jobs | PUBLIC |
| Allow public deletes | DELETE | bucket_id = print-jobs | PUBLIC |

anon and authenticated have table CRUD grants. Effective object permissions are SELECT/INSERT/DELETE for all print-jobs objects. No UPDATE policy was found, so the table UPDATE grant does not itself authorize object replacement. service_role bypasses RLS. storage.buckets itself has RLS enabled with no policy observed; its grants alone do not establish public bucket administration.

Attack paths include bucket listing, signing/reading known paths, uploading outside the selected shop's folder, resource abuse, and deleting another customer's object through the Storage API. The direct-SQL protective trigger does not remove these Storage API permission risks.

Guest uploads depend on INSERT today. Dashboard print/download depends on browser createSignedUrl and SELECT. No current browser deletion dependency was found; server cleanup uses service_role. Replace upload and signing paths before removing the broad policies. getPublicUrl merely constructs a URL; it does not turn this private bucket into a public bucket.

### S4/S7/S8: corrected cleanup conclusion

public.delete_old_print_jobs() is owned by postgres, SECURITY DEFINER, has proconfig=null, and grants EXECUTE to PUBLIC, postgres, anon, authenticated, and service_role. Its body directly deletes storage.objects rows for print-jobs older than five minutes. Supabase's advisor confirms public and authenticated executability and flags the mutable search path.

New evidence qualifies the earlier review: storage.objects has an enabled protect_objects_delete BEFORE DELETE FOR EACH STATEMENT trigger. storage.protect_delete() raises SQLSTATE 42501 unless storage.allow_delete_query is true. Its error text is: "Direct deletion from storage tables is not allowed. Use the Storage API instead." The function has no code or fixed configuration to enable that setting. Normal execution is therefore expected to fail at this trigger; successful destructive RPC behavior was not tested or established. Public EXECUTE is still unnecessary privileged exposure, but this review does not claim that an anonymous invocation currently deletes files.

Live job cleanup-print-jobs-5min, job ID 2, active=true, runs every minute as postgres. Its command directly deletes Storage rows older than five minutes. It calls neither the public function nor /api/cleanup. All 102,519 recorded failures match the protection error. No code reference or other public routine reference to delete_old_print_jobs was found; absence of unknown external callers cannot be proved from the repository.

The live Vercel cron separately calls /api/cleanup daily. Its handler requires a timing-safe CRON_SECRET comparison and uses service_role. It lists folders/files, removes objects through the Storage API, then deletes orders before server-local midnight. Listing is not paginated, and some list failures can result in a success response with no deletion. Pending/Printing orders are not exempt from the age-only deletion. Runtime success, full traversal, and actual document retention are unverified. Do not invoke this production handler to investigate it.

Revoke unnecessary function EXECUTE during the approved migration, retain Supabase's protective trigger, and replace the failing cron through a reviewed cutover. Never enable the special setting to make this SQL DELETE work. Storage deletion must use the Storage API; bypassing it can orphan physical files.

## Current data flow and application inventory

Customer QR -> /shop/:shopId -> direct shops lookup -> GET /api/create-print-order issues a 15-minute HMAC shop-bound capability -> browser uploads directly to print-jobs -> browser sends stored URL and print options -> server validates capability/shop/subscription, computes amount and updates quota -> service-role order INSERT -> /order/:orderId directly reads order plus shops and subscribes to updates.

The capability establishes shop/time/action binding, not customer ownership of an uploaded object. The server uses in-memory rate limits and idempotency. Quota mutation and order INSERT are separate operations. File keys use timestamp plus Math.random and original sanitized filename. Order IDs also use Math.random. No upload-intent, membership, or order-file authorization tables were found.

Shop owner -> direct Supabase password authentication using phone-derived email -> browser stores session/shop metadata -> ProtectedRoute checks session -> dashboard filters direct queries by localStorage shop ID -> receives Realtime updates -> browser signs stored paths for 300 seconds -> browser downloads/displays/prints -> browser directly updates status. UI route protection and query filters do not protect database access.

Registration uses a service-role API to create an Auth user and a free-trial shop. Login/profile have direct recovery writes. update-shop restricts ordinary profile fields and verifies a user token, but its cross-shop admin check trusts the currently client-writable is_admin field. Admin screens mix direct writes with server account deletion.

Subscription payment orders derive prices server-side (99 rupees monthly; 599 yearly). Verification checks HMAC and retrieves Razorpay order data; renewal uses Auth/owner-or-admin checks. Their protection can be bypassed through broad table writes. Full payment capture/binding/replay behavior was not exercised and requires test-mode review in staging.

The downloadable Python print-agent generator references SOCKET_URL without a declaration found in the dashboard module and expects a Socket.IO backend not present in this repository or the listed Supabase functions. Browser printing is the implemented path reviewed here; standalone agent authentication and physical printing are not verified. The secure target must give an agent its own authenticated, revocable shop membership rather than trusting a shop ID embedded in a script.

Public marketing HTML is generated by frontend/seo and build-marketing.mjs. Application routes, including shop, order, payment, dashboard, profile, admin, login, and register/start, receive private noindex/no-store handling in the current routing code. The public /register page is marketing; /register/start is the account form. API responses have noindex/no-store configuration. robots.txt and sitemap.xml are generated, not missing merely because their old public files are deleted locally. SEO headers are not access control. Detailed live canonical, /home, indexing, GSC, GEO, and content audits remain deferred until the security sequence permits them.

### Source anchors

- [Upload.jsx](<C:/Users/shashank/Downloads/New folder (2)/frontend/src/pages/Upload.jsx:128>): shop reads, capability, direct upload, file-path submission.
- [create-print-order.js](<C:/Users/shashank/Downloads/New folder (2)/api/create-print-order.js:296>): unvalidated file_path; pricing/quota/order writes.
- [Dashboard.jsx](<C:/Users/shashank/Downloads/New folder (2)/frontend/src/pages/Dashboard.jsx:152>): localStorage filtering, status update, signing, printing, agent generator.
- [OrderStatus.jsx](<C:/Users/shashank/Downloads/New folder (2)/frontend/src/pages/OrderStatus.jsx:19>): direct public order/shop join and subscription.
- [Profile.jsx](<C:/Users/shashank/Downloads/New folder (2)/frontend/src/pages/Profile.jsx:65>): phone recovery and paid-state fallback.
- [update-shop.js](<C:/Users/shashank/Downloads/New folder (2)/api/update-shop.js:76>) and [delete-shop.js](<C:/Users/shashank/Downloads/New folder (2)/api/delete-shop.js:76>): mutable admin-field dependency.
- [cleanup.js](<C:/Users/shashank/Downloads/New folder (2)/api/cleanup.js:39>): age-only file/order cleanup and non-paginated traversal.
- [frontend/vercel.json](<C:/Users/shashank/Downloads/New folder (2)/frontend/vercel.json:8>): daily cleanup schedule.

## Proposed architecture — not implemented

Use Supabase Auth and membership-scoped RLS for shop reads/Realtime, private Storage, and trusted Vercel API handlers for authorization and privileged writes. Edge Functions are an alternative implementation location for specific gateways/workers, not a reason to duplicate the same authorization in two backends. Service-role clients must verify the caller and resource relationship before each privileged operation because RLS does not constrain them.

~~~mermaid
flowchart TD
  QR[Customer scans shop QR] --> INFO[Public shop API: safe fields only]
  INFO --> INTENT[Server creates expiring upload intent and random exact object key]
  INTENT --> UPLOAD[Temporary authorization uploads into private Storage]
  UPLOAD --> COMMIT[Server verifies object and consumes intent atomically]
  COMMIT --> ORDER[Create order, reserve quota, issue minimal status capability]
  OWNER[Owner or agent signs in with Supabase Auth] --> MEMBER[Server and RLS verify shop membership]
  MEMBER --> QUEUE[Shop-scoped orders and Realtime]
  QUEUE --> SIGN[Server verifies order and file relationship]
  SIGN --> FILE[Short-lived signed file URL for printing]
  FILE --> COMPLETE[Authorized order transition]
  COMPLETE --> RETAIN[Monitored retention worker uses Storage API]
~~~

### Authorization model and proposed schema

- shop_members: Auth user UUID, shop ID, owner/agent role, active state; maintained only by trusted provisioning/admin operations. A user may belong to multiple shops; shop ID is selection, never proof of permission.
- upload_intents: unpredictable ID, shop ID, opaque customer-session token hash, exact random object key, expected MIME/maximum size, expiry, state, consumed order ID. No direct client access.
- order_files: order/shop relationship, canonical bucket/key, verified metadata, upload intent, retention/deletion state. Store object keys, not signed or arbitrary external URLs. No anonymous access.
- customer status authorization: high-entropy revocable token hash bound to the order/session. Return status and safe print summary only; exclude file paths, internal shop data, and billing/admin state. Use a secure cookie or dedicated capability header and avoid tokens in logs/referrers.
- server-owned entitlements/admin role: move to protected tables or enforce server-only writes. Do not use user-editable metadata or public shop flags as the authority.

A reviewed schema baseline is needed first. Verify legacy Auth/shop mapping from metadata before backfill; do not infer ownership from a matching phone number. Reject or flag inconsistent legacy order/path relationships without downloading files or silently approving arbitrary URLs. Exact DDL and migrations are pending staging approval and schema validation, not ready to apply to production.

### Proposed API contracts

| Endpoint | Authorization and responsibility |
| --- | --- |
| GET public shop details | Return only customer-needed name, public address/contact where intended, rates/options, and whether the shop accepts orders. |
| POST upload intent | Validate active shop, customer session, quotas/abuse limits, allowed size/type; generate cryptographically random exact key. |
| Upload authorization/gateway | Permit only the issued key; enforce admission rules and no replacement. |
| POST print order | Accept intent IDs, not file URLs; verify metadata/session/shop/expiry/state; enforce pricing/options/quota/subscription; transactionally consume intent and create order with durable idempotency. |
| GET customer order status | Validate order-bound status capability and return a minimal response. No direct anonymous orders SELECT. |
| GET member shop/orders | Verify Auth and active membership; direct RLS reads remain possible for the dashboard. |
| POST order status | Verify member/order shop relationship, permitted role and transition; never allow shop/file/price reassignment. |
| POST order file access | Verify Auth membership, order/file association and retention state; return a short-lived download URL. Arbitrary paths are never accepted. |
| Profile/provisioning/admin/payment | Verified server authority, allowed-field validation, protected entitlements/admin membership, and provider binding. |
| Cleanup worker | Scheduler-only authorization; paginated jobs, bounded retries, idempotent Storage API removal, metadata-only monitoring. |

### Required RLS/grants and Storage policies

| Resource | Target client access |
| --- | --- |
| shops | No anon base-table CRUD. Authenticated SELECT only for active members; safe profile changes through the server. |
| orders | No anon CRUD. Authenticated SELECT only when shop_members contains the caller for orders.shop_id. Mutations through authorized server logic. |
| shop_members | Authenticated read of the caller's permitted membership information only; no self-assignment or client role writes. |
| upload_intents / token hashes / entitlements | Server-only, default-deny client RLS/grants; no secret capability fields exposed to Realtime. |
| order_files | Server-only or tightly scoped member metadata access; no anonymous access. |
| registration_attempts | Keep client default-deny; no client policy currently exists despite table grants. |
| storage.objects / print-jobs | No broad PUBLIC or client SELECT/INSERT/DELETE policies. Server-issued upload/download capability path; service-role operations authorized in server code. Retain bucket privacy. |
| public privileged functions | No PUBLIC/anon/authenticated EXECUTE unless a function's explicit validated contract requires it; fixed safe search_path and minimal privileges if a definer function is retained. |

Shop membership is the row predicate, not merely TO authenticated. Any allowed direct UPDATE needs ownership checks for both existing and resulting rows plus restricted editable columns; the preferred design routes changes through narrow endpoints. RLS must also protect Postgres Changes delivery; client Realtime filters are not authorization.

### Upload expiry, file size, and single-use caveat

Supabase's current native signed upload URLs are valid for two hours. Expiring a 15-minute application intent does not revoke that Storage upload token. A default signed upload design must keep keys non-replaceable, atomically reject expired/reused intent commits, and avoid deleting/reusing the upload key while the native token can still recreate it. Orphan cleanup must account for the token's full lifetime.

If a raw upload must stop immediately when the shorter intent expires or is revoked, use an authorization-checking upload gateway or another documented revocable mechanism. Gateway limits must be validated before implementation: the existing UI advertises 100 MB files, so routing file bodies through a generic Vercel API endpoint without checking its payload limits would break uploads. This is a staging design/test decision, not permission to quietly lower the product's file limit.

At order commit, verify object metadata and actual supported file type, not filename/Content-Type alone; use staged validation for PDF/image structure and quarantine unsupported content. No real customer documents are needed to test this. PDF page-count/range validation and safe rendering must be checked with synthetic files.

### Cleanup design

Create one scheduler and an idempotent worker with separate rules for abandoned intents, expired committed files, and retained order metadata. Files must remain available for the agreed printing window; an unconditional five-minute cutoff can invalidate a pending job. The retention duration and maximum pending-job lifetime require a product decision before activation.

Delete via the Storage API, paginate all eligible metadata, retry errors, record success/failure without file contents or signed URLs, and mark completion only after removal succeeds. Do not delete order records merely to refresh a dashboard; use date filters and a separately approved metadata retention policy. Retain the Storage protection trigger. Investigate existing orphaned objects through metadata/provider-supported tools after approval; do not delete any existing production data during this migration.

## Test results at this gate

| Check | Result | What it does not establish |
| --- | --- | --- |
| Live policies/grants/functions/triggers/cron metadata | Verified | No live attack or destructive function execution performed. |
| Anonymous shops/orders REST with limit=0 | HTTP 200, empty arrays | No real customer rows read; existing-row visibility follows from the verified unrestricted policies. |
| Anonymous Storage list with nonexistent prefix | HTTP 200, empty array | No real object names exposed. |
| Sign nonexistent object | HTTP 400, not_found, no signed URL | Existing-object signing remains untested. |
| API-copy consistency | All 11 files match | Does not prove deployed backend artifact equality. |
| Existing offline security regression suite | Passed with dummy credentials and mocked fetch | Does not test live RLS, Storage, cross-shop isolation, successful file validation, payment capture, or real cleanup. |
| Env protection checks | Reviewed env files ignored and untracked; frontend secret-reference scan found none | Not a historical/deployed-bundle secret audit. |
| Requested 20 staging security cases | Not run: no isolated staging backend exists | No claim that all unauthorized actions now fail. They are not expected to fail under current broad production policies. |

### Required synthetic staging tests

Create two synthetic shops, two owner users, an assigned agent, an unassigned authenticated user, two customer sessions, and benign PDF/image test files. Tests must exercise both legitimate and denied operations, including direct Supabase requests rather than UI alone.

| # | Scenario | Expected target result |
| --- | --- | --- |
| 1 | Customer upload using its valid intent | Exact object upload and verified order commit succeed. |
| 2 | Direct arbitrary bucket/key upload | Denied without an issued exact-key capability. |
| 3 | Anonymous or unrelated-member listing | Denied; no other object metadata returned. |
| 4 | Anonymous/unrelated bucket deletion | Denied; synthetic file remains. |
| 5 | Expired intent | Order commit/gateway rejects; native upload-token lifetime is tested separately and documented. |
| 6 | Consumed intent replay | No second order or quota charge; durable retry returns the original permitted result. |
| 7 | Forged external or unknown file path | Rejected before any order/quota mutation. |
| 8 | Another shop/session's file or intent | Rejected even when the caller knows valid IDs. |
| 9 | Unauthenticated direct order insertion or unauthorized session | Denied; legitimate guest session can commit only its validated upload. |
| 10 | Customer requests another order's status | Denied without its capability; response contains no private fields. |
| 11 | Owner/agent shop isolation | Only assigned-shop orders visible through API, direct query, and Realtime. |
| 12 | Manipulate localStorage shop ID | No additional rows, files, or update permissions become available. |
| 13 | Unauthorized order UPDATE or shop reassignment | Denied; valid member can make only allowed status transitions. |
| 14 | Anonymous or other-shop file signing | Denied; arbitrary key input is rejected. |
| 15 | Assigned member signing validated order file | Short-lived URL returned; synthetic file prints/displays correctly. |
| 16 | Signed download URL expiry | Access fails after expiry; new issuance requires current authorization. |
| 17 | Eligible cleanup and active jobs | Only synthetic files satisfying the agreed lifecycle expire; scheduled execution records success. |
| 18 | Authorized deletion | Exact synthetic object removed through Storage API; unrelated object preserved; no metadata-only orphan. |
| 19 | Repeated/partially failed cleanup | Idempotent, bounded retry, accurate success/error counts, complete pagination. |
| 20 | Expired/deleted file request | New signing denied; status reports expiry safely; unexpired upload tokens cannot recreate deleted committed keys. |

Additional critical tests: caller cannot set is_admin/is_paid/subscription fields; self-assigned membership fails; attacker cannot trigger another user's password reset or deletion; agent revocation stops new file signing; concurrent quota/intent commits do not overspend or duplicate; both domains use the same isolated staging backend; payment tests use Razorpay test mode; oversized/mislabeled/corrupt synthetic files fail server validation.

## Required staging setup — not created

1. Select an organization and obtain an explicit current cost quote for an isolated Supabase project or branch. A separate staging project is recommended because the live project lacks migration history; no free-plan eligibility or price is assumed.
2. Build a reviewed schema-only baseline and target migrations in staging. Do not clone customer rows, Auth users, or files. Seed synthetic accounts/data only.
3. Configure Vercel preview/development with staging-specific frontend public configuration, staging-only server credentials, independent signing/cron secrets, and Razorpay test credentials. Supply/store private values through provider settings or local ignored files, never chat.
4. Remove production fallbacks and add environment identity checks in the staging implementation so a missing preview configuration fails closed. Protect preview access and keep it noindex.
5. Verify that preview browser and API both target the staging ref before any upload/order/migration test. Start cleanup only for synthetic staging resources.
6. Complete implementation and the test matrix, then present the Phase 6 security review package. Production approval remains a later, separate gate.

## Proposed production migration and rollback — pending approval

First reconcile artifact parity, establish schema/policy configuration backups, map legacy ownership and file references using metadata, and retain an additive database design compatible with the existing application. Do not automatically turn phone matches or malformed historical paths into trusted membership/file grants.

After staging tests pass and the owner approves the security migration: deploy compatible guest/shop/admin/file-access paths first; verify marked synthetic production flows; then tighten grants/RLS/Storage policies together with the client cutover. Revoke unnecessary function execution, replace the failing cleanup job without enabling direct SQL Storage deletion, and monitor denials/errors/printing/retention. Do not delete customer rows or files during migration.

Keep a verified compatible application deployment and narrowly authorized server paths for rollback. Roll back code/features while preserving tenant isolation and additive schema; do not restore unconditional PUBLIC policies or drop new authorization data as a default rollback. If no safe compatible rollback exists, postpone the cutover. Old signed URLs are bearer credentials and may remain valid until expiry; policy or Auth-key changes do not reliably revoke them. Review provider-supported emergency revocation separately if needed.

## Change classification and review-package status

| Classification | Action |
| --- | --- |
| Safe now; completed | Read-only investigation, offline baseline tests, and this local review record. |
| Requires owner decision/approval | Staging organization, current cost and infrastructure creation; retention behavior; eventual tested production security migration; later SEO/GEO changes. |
| Do not implement | Production test writes, customer-file downloads, broad public policy restoration, direct storage.objects deletion, enabling the Storage deletion bypass, premature policy restriction, speculative SEO pages or invented metrics. |

Changed files: this document only. Database migrations: none created/applied. RLS/Storage policies: proposed only. API endpoints: proposed only. Cleanup: investigated, unchanged. Staging test results: pending. Phase 6 production review gate: not reached; implementation cannot start safely until staging is available.

The next decision is whether to obtain a cost quote for a separate staging project in the same Supabase organization as QRPrintPlatform, or use another owner-identified staging organization/project. Stop here before infrastructure changes.

## Documentation references

- [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- [Private bucket access model](https://supabase.com/docs/guides/storage/buckets/fundamentals)
- [Delete objects through the Storage API](https://supabase.com/docs/guides/storage/management/delete-objects)
- [Signed upload URL: current two-hour lifetime](https://supabase.com/docs/reference/javascript/file-buckets-createsigneduploadurl)
- [Signed download URLs and revocation behavior](https://supabase.com/docs/guides/storage/serving/downloads)
- [Public SECURITY DEFINER remediation](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)
- [Mutable function search path remediation](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable)
- [Disabled leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection): additional live advisor warning; unchanged.
- [Data API exposure/grant change](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically): account for explicit grants in staging; do not rely on defaults.
- [PostgreSQL minor-upgrade advisory](https://supabase.com/changelog/postgres-15-19-17-11-breaking-changes): inspect relevant extension/operator use before any future upgrade; no upgrade performed.
- [Vercel environment scoping](https://vercel.com/docs/environment-variables)
- [mcp-gsc repository](https://github.com/AminForou/mcp-gsc): current documentation inspected, connection preserved.
- [GEO Optimizer repository](https://github.com/Auriti-Labs/geo-optimizer-skill): diagnostic CLI/MCP and optional provider-based citation checks; deferred.
- [OpenSEO repository](https://github.com/every-app/open-seo): keyword/SERP/backlink/AI-visibility workflows require connected data/provider access; self-hosting documentation requires DataForSEO credentials; deferred.
