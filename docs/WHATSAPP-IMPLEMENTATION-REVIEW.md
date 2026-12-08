# WhatsApp implementation review — 11 October 2026

Implementation is local and OFF by default. Production is unchanged. There is no
working WhatsApp preview, Meta app/API number, running converter or live migration
yet. The user's manual account steps and real-device testing remain mandatory.

## What was built

- Existing shop QR route retained; a shop setting conditionally shows Website/
  WhatsApp choice. Existing neumorphic cards, rectangle buttons and tactile toggle.
- Owner/admin-authorized setting endpoint; print agents and other shops denied.
- Random 256-bit connection capability, hashed at rest, valid for 15 minutes,
  single-sender binding. Explicit customer send of the prefilled message required.
- One central Meta phone/WABA; exact raw-body HMAC signature and account/phone
  checks; encrypted durable messages, per-sender work leases, deduplication and retries.
- Batched file staging, signed named-shop confirmation buttons bound to revision
  and sender, shop-switch cancellation, atomic commit via existing order RPC.
- Server-side Office-to-PDF adapter and a private Docker deployment template;
  real LibreOffice conversion is NOT yet tested. Original Office files are not
  placed in PrintWithQR's bucket; the converted PDF is the dashboard document.
- Shared PDF/image/ZIP validation with the website, actual PDF pages, authoritative
  shop pricing and quota, rate-change refusal, per-file totals, shared receipt
  tracking, existing grouped image print/download controls and WhatsApp source badge.
- Unconfirmed staging deletion on expiry/cancellation/switch; retries preserve
  failed removals. Confirmed orders keep existing queue/Printing/terminal retention.
- Separate minutely worker/Vault SQL template, not executed; no new public table
  or Storage access. All eight new tables have RLS and explicit service-only grants.
  All eight new RPCs are SECURITY INVOKER and deny anon/authenticated EXECUTE.
- Webhook and worker reuse `/api/platform` actions, preserving the current 12
  deployable API functions. API mirrors match. No marketing route was added.

## Evidence collected locally

| Check | Result | Scope |
|---|---|---|
| `npm run check` | Passed | API sync, lint, existing security/workflow tests, WhatsApp tests, indexing tests, build |
| `npm run test:whatsapp` | 24 passed | 13 protocol/security/media tests; 7 real SQL tests in PGlite; 4 worker integration tests |
| `node scripts/verify-upload-components.mjs` | Passed | Server-rendered chooser, disabled setup toggle, source badge, existing PDF/image/ZIP controls; no browser |
| New module lint | Passed without warnings | New WhatsApp modules, components and readiness script |
| Runtime dependency audit | Zero reported vulnerabilities | `npm audit --omit=dev`; existing development-tool vulnerabilities remain outside this feature |
| `vercel env ls preview` | No configured variables | A functional preview needs development env configuration |
| Live Meta and Office checks | Not run | No app/API number/token or converter supplied |
| Production rollout | Not performed | No remote schema/policy/data changes, Vault/cron setup, deployment or Git push |

SQL tests actually executed the prepared migration and unchanged existing
`commit_print_orders` function inside an isolated PostgreSQL instance using a
narrow synthetic base-schema fixture. They verify role grants, RLS, leases,
idempotency, two-sender/shop isolation, switching, revision guards, disabled/expired
connections and atomic prices/orders. They are not a live Supabase migration test.

Worker tests exercise actual worker/service/media code against that local SQL and
an in-memory Storage adapter, with synthetic PDFs/images and mocked Meta/converter
HTTP responses. They cover staging before confirmation, batch page/price totals,
one image print group, receipt compatibility, duplicate approvals, cancelled and
expired file deletion, deletion retries and recovery after a DB interruption
without re-converting an already stored PDF. They are not a real WhatsApp or
LibreOffice end-to-end test and make no timing guarantee for those services.

## Next steps that need the user

1. Follow the first Meta registration/app step in `WHATSAPP-SETUP.md`. Report only
   the setup status. OTPs, passwords and secret tokens remain in official interfaces.
2. Choose/approve converter hosting cost before any purchase. Suggested initial
   capacity: 2 GiB/1 vCPU, US$12/month before taxes; validate actual load/formatting.
3. Prepare an isolated development Supabase/backend environment; configure secrets
   in ignored local files or protected server env fields, not chat/source/frontend.
4. Connect Meta's test number, verified webhook and exact app/WABA subscription.
5. Run the real converter/readiness checks, cron fallback and complete synthetic
   real-device workflow checklist, including dashboard printing and Storage removal.
6. Review privacy disclosure and verified preview, then request production approval.

Rollback is default-off: global intake disabled and each shop toggle disabled.
Schema additions are additive; rollback does not require removing existing orders,
changing current RLS or deleting existing customer documents.
