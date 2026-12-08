# PrintWithQR development and operations

> 1 October 2026 update: the owner expressly authorized the security/SEO production release. See [the release report](PRODUCTION-RELEASE-2026-10-01.md) for current configuration and verified workflows. The September setup observations below are historical; do not use its credential/access or cleanup snapshot as current evidence.

Verified on 2026-09-23. This is an operational map and setup report, not a claim
that every application flow has passed an end-to-end test.

## Deployment policy

The owner requires **preview first, explicit approval before production**.
Work on a `codex/` branch. Do not push directly to `main` or merge without the
owner's production approval. Vercel's Git integration treats `main` as the
production branch, so both `vercel.json` files set `git.deploymentEnabled.main`
to `false`. With that setting, a push or merge to `main` does not start an
automatic production deployment. Keep it in both files: editing GitHub Actions
does not disable the integration. No cloud settings, data, or production deployments were changed
during setup. The setup changes are uncommitted on `codex/project-setup`.

## Verified services and tools

| Service | Status / target |
| --- | --- |
| Git | 2.50.1, existing identity and Windows credential manager configured |
| GitHub | `itsshashank09/PrintWithQR`; default branch `main`; CLI and plugin confirm admin/push access |
| Node / npm | Installed Node 22.17.0 and npm 10.9.2; `.nvmrc` and CI select Node 24, matching Vercel |
| Vercel CLI | 59.25.4, pinned local development dependency; authenticated through the existing roaming AppData configuration |
| Vercel | Project `frontend`, ID `prj_mZaRLWj6Mfygy0aGJyxe8ZFgtlc2`, team `team_H5KjyxVDLeLhX0BcCoTMCuvg`; Vite, Node 24, no configured root directory |
| Supabase CLI | 2.117.0, pinned local development dependency; saved local access token returns 401 |
| Supabase plugin | Connected and verified; `QRPrintPlatform`, ref `lvtmbhxjkuocohcdwclu`, Tokyo region, healthy PostgreSQL 17 project |
| GitHub CLI | Portable 2.101.0 in `.tools/gh/bin/gh.exe`, verified against the official release SHA-256 checksum |
| Razorpay | Existing app integration; production variable names are present in Vercel; payment authentication/transactions were not exercised |
| Docker | Not available on PATH; only needed if a fully local Supabase stack is selected |

GitHub, Supabase, and Vercel plugins are installed. GitHub and Supabase plugin
requests succeeded. Vercel's `get_project` plugin request returned an argument
validation error; authenticated CLI/API access is the working fallback.

Vite requires Node 20.19+ or 22.12+; the installed runtime is compatible.
References: [Vite requirements](https://vite.dev/guide/),
[Vercel local development](https://vercel.com/docs/cli/dev),
[Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

## Commands (from the repository root)

```sh
npm run setup           # install both lockfiles on a new checkout
npm run doctor          # names/presence only, no secret values
npm run dev             # Vercel + Vite + API routes at http://localhost:3000
npm run dev:ui          # Vite alone at http://localhost:5173
npm run check           # API-copy consistency, lint, offline tests, build
npm test                # existing frontend regression suite, offline fixtures
npm run build
npm run deploy:preview  # uploads a preview; requires preview env configuration
node scripts/vercel.mjs whoami
node scripts/gh.mjs auth status
npm run supabase -- --version
```

On Windows, use `node scripts/gh.mjs <args>` and `node scripts/vercel.mjs <args>`
for complex CLI arguments; this avoids PowerShell/npm argument forwarding quirks.
The GitHub wrapper reuses the existing Git credential manager in memory and does
not print/store the token. The Vercel wrapper selects the existing Windows login
directory. Other machines can use their ordinary `gh` install and Vercel login.
The portable GitHub executable is ignored, so it is not included in a clone.

`npm run dev` was verified to start and serve `/`, `/login`, `/register`, `/admin`,
and `OPTIONS /api/create-order`. These are routing checks, not authenticated
journey tests. Vite alone proxies API traffic to port 5000, where no server is
provided in this repository; use the Vercel command for full-stack development.

## Environment configuration and remaining setup

The existing frontend local environment files contain stale Supabase credentials:
the tested local database API credential returned 401. The root `.env` management
token also returned 401. The connected Supabase plugin remains usable for
administration. Do not copy these stale credentials to another environment.

Vercel currently has variable entries only for **production**, including Supabase,
Razorpay, `CRON_SECRET`, `REGISTRATION_SECRET`, and `REQUEST_LOG_SECRET`.
`ORDER_SESSION_SECRET` is not explicit there, but order signing supports the
existing registration/request-secret fallback. Values were not displayed.
Preview and development variables remain to be configured after the owner chooses
a test Supabase project and Razorpay test-mode keys. No test environment or paid
resource has been created. Do not use a production database for test writes by
default.

Copy the names from `frontend/.env.example` into ignored `frontend/.env.local` or
configure the development environment in Vercel. The root `.env` is not
automatically the environment of `vercel dev --cwd frontend`. Existing local
frontend configuration lacks Razorpay server keys, registration/request signing
secrets, and an order-signing secret. `npm run doctor` intentionally exits nonzero
until this is completed. It checks presence, not authentication.

Only public Supabase keys and public Razorpay key IDs belong in `VITE_*` variables.
Service-role keys, database URLs containing passwords, signing secrets, and
Razorpay key secrets are server-only. Refresh credentials through the provider's
dashboard/secure connection, not by pasting secrets in chat.

## CI and releases

`ci.yml` checks pushes to main/master/codex branches and pull requests with Node 24,
both lockfiles, lint, isolated tests, API parity, and a build using dummy public
configuration. `deploy.yml` is manually dispatched, defaults to preview, pulls the
selected Vercel environment, builds, and deploys the prebuilt output. Production
uses a separate explicitly selected target and GitHub environment.

There are currently no repository-level GitHub Actions secrets. To use the
deployment workflow, configure `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and
`VERCEL_PROJECT_ID` in repository/environment secrets. Add required reviewers to
the GitHub `production` environment to enforce approval in GitHub itself; the
workflow name alone does not enforce that gate. Neither secrets nor remote
environment protection settings were changed. These workflows have only been
prepared locally, not run on GitHub.

Deploy from `frontend/`, matching the existing workflow and Vercel project. The
repository root also supports deployment through its own `vercel.json`, which
builds `frontend/dist`; both API directories are currently identical. Keep them
in sync until there is an explicit consolidation change. Review the preview URL
and test with test services before requesting a production deployment.

`npm run doctor` checks local prerequisites. `npm run gh -- <arguments>` and
`npm run vercel -- <arguments>` wrap the installed CLIs and reuse existing local
authentication without printing a token. `npm run test:integration` runs the
synthetic workflows in a disposable Supabase project; see [setup](setup.md) and
[verification](verification.md). The recovered database baseline in
`supabase/migrations/` is for fresh databases and must not be reapplied to the
existing production database.

## Application map

| Area | Implementation and behavior |
| --- | --- |
| Routes | `frontend/src/App.jsx`: landing `/` and `/home`, login, registration, payment, dashboard, profile, admin, `/shop/:shopId`, `/order/:orderId` |
| Login | Direct Supabase Auth using phone-derived email; browser token/shop metadata; shop-row recovery logic. The separate `/api/login` handler is not used by this screen |
| Registration | FingerprintJS/BotD; `/api/register-shop` creates Auth user, free-trial shop, hashed registration log |
| Upload | Multiple PDFs/images, preview, ranges, colour, paper size, duplex; browser storage upload then signed server order request |
| Order creation | `/api/create-print-order`: GET issues a 15-minute capability; POST validates it, computes price, enforces trial quota, inserts orders; in-memory rate limits/idempotency |
| Customer status | Direct order + shop query and realtime subscription; cash payment at counter for print jobs |
| Dashboard | Direct order status changes, realtime updates, browser-local history, QR poster, signed file links and browser print/download |
| Subscriptions | Razorpay server-created orders: monthly 9,900 paise, yearly 59,900 paise; HMAC verification and owner/admin checks before shop activation |
| Profile/admin | Mix of direct Supabase operations and authenticated `/api/update-shop` / `/api/delete-shop`; browser UI guards are not a security boundary |
| Cleanup | Vercel daily cron `0 0 * * *`; authorized handler removes files older than five minutes and orders before the current day. The daily schedule does not mean five-minute execution |
| Styling | Current CSS uses light/dark neumorphic surfaces, blue accents, reusable animated buttons and skeuomorphic toggles. `DESIGN.md` describes an older neon/glass direction |
| External assets | PDF.js / Print.js CDNs, Razorpay checkout, alert audio; QR and poster assets are in `frontend/public` |

The generated Python print-agent code in Dashboard references an older socket
backend which is absent. It is not a verified printer integration. Current
printing uses browser download/preview actions; physical printer output has not
been tested.

## Database inventory and confirmed issues

Live metadata was inspected through the Supabase plugin without reading customer
documents or modifying rows.

- `public.shops`: text ID linked by convention to Auth user ID; shop/rates,
  subscription/payment fields, admin flag, trial counters, registration hashes.
- `public.orders`: text ID; foreign key to shops; file path/name, print settings,
  amount, status (`Pending`, `Printing`, `Completed`, `Cancelled`), timestamp.
- `public.registration_attempts`: UUID key; hashed phone/device/IP, outcome,
  JSON details, timestamp. RLS is enabled with no client policy, consistent with
  service-role-only use.
- Realtime publication includes shops and orders. `print-jobs` is a private
  bucket with no configured file-size or MIME-type restriction.
- No tracked Supabase migrations exist in the live migration history. The local
  `schema_update.sql` is only a partial alteration, not a fresh database schema.
- `request_logs` referenced by `/api/login` does not exist. README references to
  `subscriptions` and `device_logs` do not match the live schema.

**Release blocker: unrestricted database policies.** `shops` and `orders` have
public SELECT/INSERT/UPDATE/DELETE policies with unconditional expressions, and
the anon role has the corresponding table privileges. A caller can bypass the
server's order/payment/admin checks through direct database API calls. Storage
policies also permit public upload, read, and delete access within `print-jobs`.
These were verified from policies and grants, without attempting destructive
requests. Restrict access with owner/admin policies and a carefully scoped public
customer path, then validate all browser queries and server APIs together before
applying changes to production.

The `public.delete_old_print_jobs()` SECURITY DEFINER function is executable by
anon and authenticated users and deletes storage-object metadata older than five
minutes. Its search path is mutable. Review its access and implementation with
the cron/storage cleanup design. Supabase remediation references:
[public privileged function](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable),
[function search path](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable).
Leaked-password protection is disabled:
[password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

Other follow-up concerns: uploads construct public URLs for a private bucket;
the print API does not preserve selected page ranges; quota reservation and
order insertion are not one database transaction; rate/idempotency maps are
per-function-instance; payment replay tracking is limited to each shop's stored
last payment; frontend configuration has hardcoded production fallbacks.
These require focused fixes, not speculative changes during tool setup.

## Verification and limits

For the later SEO preview work and current dependency/build observations, see [SEO-AUDIT.md](SEO-AUDIT.md). The deployment wrapper now resolves the frontend's explicit configuration when `--cwd frontend` is supplied, and supports authenticated preview HTTP checks through `curl`. The deployment workflow uses that wrapper and runs SEO regression checks. Production still requires owner approval.

- Production frontend build passes (large-bundle warning remains).
- Lint completes with existing warnings, no errors.
- Existing frontend security regression scenarios pass with synthetic credentials
  and mocked network calls; the yearly pricing path must actually assert 59,900
  paise. Unknown network requests fail the run.
- All 11 API files match between root and frontend. The older root security test
  directly loads `.env` and must not be run against live credentials.
- Root production dependency audit reports zero advisories. Frontend production
  dependency audit reports two moderate advisories. The Vercel development-tool
  dependency tree has 29 advisories (including one critical); a normal audit fix
  did not resolve them. No forced downgrade or unverified overrides were applied.
- Complete login, registration, upload, payment, printing, cleanup, and preview
  deployment journeys still require valid test-environment configuration.
