# PrintWithQR WhatsApp setup and activation

Status: implemented locally; OFF by default. No production migration, deployment,
Meta app, API number, server purchase, or real Office conversion has been performed.
Do not enable shops until the development and real-device checklist below passes.

Vercel preview environment inspection found **no configured environment variables**.
A working preview needs its isolated development credentials; do not substitute
production secrets or claim a deployed preview is functional without them.

## First manual step — Meta account and test app

1. Open https://developers.facebook.com/ and sign in with your own Facebook account.
2. Choose **Get Started** if you are not registered as a developer. Complete Meta's
   identity/contact prompts yourself. Never share passwords or OTPs with Codex.
3. Open **My Apps → Create App**. Name it **PrintWithQR** and use your business
   contact email. Choose the WhatsApp/business-messaging use case offered in your
   dashboard and associate a PrintWithQR business portfolio. Meta changes these
   screens; if the WhatsApp option is absent, stop and share the screen with secret
   values hidden. Do not create an unrelated app or delete a WhatsApp account.
4. Open the app's **WhatsApp → API Setup / Getting Started** page. Start with
   Meta's supplied test phone number and add your own test recipient, completing
   the verification yourself. This does not require purchasing a server or moving
   your personal number.
5. Tell Codex only that the app/test-number page is ready. Do not paste its token,
   app secret, verification PIN or OTP into chat.

Use Meta's official collection/reference:
https://www.postman.com/meta/whatsapp-business-platform/collection/wlk6lh4/whatsapp-cloud-api
Some Meta developer-documentation pages returned 429 during this implementation;
the collection supplied the verified endpoint and media contracts. The current
account UI must be checked during onboarding, rather than assumed complete.

## Isolated development environment

- Use a development Supabase project with synthetic shops/memberships. Applying
  `20261011110836_whatsapp_file_intake.sql` to production is a separate reviewed step.
  Do not copy real customer documents or weaken production RLS for tests.
- Configure a stable, HTTPS development backend. Meta must reach its webhook
  without Vercel Authentication/SSO. Keep webhook HMAC authentication and worker
  bearer authentication; deployment protection is separate from these controls.
- Put development credentials in an ignored local env file or Vercel's encrypted
  **development/preview** environment settings. Do not commit env files. Do not
  prefix any WhatsApp/converter/service credential with `VITE_`.
- `frontend/.env.example` lists the required variable NAMES only.
- `WHATSAPP_GRAPH_VERSION`: copy the currently supported version shown in Meta's
  API Setup/docs; code deliberately has no guessed version default.
- `WHATSAPP_DATA_KEY`: a new random 32-byte base64url key, used to encrypt message
  payloads/receipt capabilities and HMAC sender IDs/confirmation buttons. Retain
  securely. Rotation needs draining/expiring old sessions, not silently changing it.
- Generate separate random verification and worker secrets. The verification token
  is our chosen webhook handshake secret, not Meta's access token.

## PDF converter recommendation

Use a small always-on Linux server: a 2 GiB/1-vCPU DigitalOcean Basic Droplet is
currently US$12/month, before taxes. This is a starting capacity estimate for one
conversion at a time, not a performance guarantee. No server was purchased.
https://www.digitalocean.com/pricing/droplets

The deployment template is `infra/office-converter/compose.yaml`. It pins Gotenberg
8.37.0 and Caddy 2.11.7, keeps LibreOffice off the Internet on an internal Docker
network, exposes only HTTPS conversion/health through Caddy, requires Basic auth,
disables URL/webhook fetches, blocks external/local linked content with current
Gotenberg hardening, and caps memory/processes/time/queue size. No host document
folder or Meta/Supabase credential is mounted into the converter.

Before running it:
1. Obtain approval for hosting cost and choose a nearby region.
2. Provision the server and Docker using the host's official instructions.
3. Set a dedicated owned hostname in its `.env`; point its DNS A record at this
   server. Open only required HTTPS/ACME ports and protected administrative access.
4. Create `secrets/converter.env` locally on that server, mode 600, from the example.
   Use a new strong password. Copy those converter credentials into the server-only
   backend env fields; never put them in the website or share them in chat.
5. Run Docker Compose and validate its config, actual image tags, HTTPS certificate,
   denied anonymous requests, denied routes, health, and real DOC/DOCX/XLS/XLSX/PPTX
   synthetic conversion. Docker is not installed here, so the container deployment
   has NOT yet been executed or verified.
6. Check fonts/page breaks; LibreOffice can differ from Microsoft Office. Customers
   should send their own PDF when exact Office formatting matters. Originals are
   streamed through the converter and only resulting PDFs are stored by PrintWithQR.
   Test failure/timeout/OOM cleanup and restart recovery before live use.

## Meta phone, IDs, credentials and webhook

- For production choose ONE dedicated PrintWithQR number capable of receiving Meta
  verification SMS/voice. Do not remove a personal/Business App account. If reusing
  an existing number, check the official migration/coexistence flow first.
- Add it in WhatsApp API Setup/WhatsApp Manager and complete OTP and two-step PIN
  prompts yourself in Meta. Complete display-name/business/billing requirements
  actually shown for your account; do not assume those approvals already exist.
- Copy the **Phone Number ID**, **WABA ID**, and public international number to
  server env settings. Number format in `WHATSAPP_NUMBER` is digits only.
- Start with a temporary dashboard token for testing. Before production create a
  business system user with the app/WABA assets and `whatsapp_business_messaging`
  and necessary `whatsapp_business_management` permissions. Store its token only
  in server secrets. Scope access to this business; monitor revocation/expiry.
- Put the app secret from app settings in `WHATSAPP_APP_SECRET` server-side.
- Set callback URL **https://YOUR-DEVELOPMENT-HOST/api/platform?action=whatsapp_webhook** and enter our
  chosen `WHATSAPP_VERIFY_TOKEN` in Meta. Verify the callback, subscribe to
  **messages**, and subscribe this app to the exact WABA. Receiving statuses alone
  does not prove incoming messages are subscribed.
- POST `/api/platform?action=whatsapp_webhook` requires an exact-body `X-Hub-Signature-256` HMAC using the
  app secret, correct WABA and phone ID. The verify token alone cannot send files.
- Run `node --env-file=PATH-TO-IGNORED-DEV-ENV scripts/check-whatsapp-readiness.mjs`.
  It performs account/migration reads and sends synthetic text to the private
  converter, not customer documents or WhatsApp messages. It does not change Meta.

## Reliable worker scheduling

Signed incoming messages are encrypted and persisted before HTTP acknowledgement.
Vercel `waitUntil` starts processing immediately. PostgreSQL event IDs prevent
duplicate intake; a persistent sender lease serializes media and connection events.
Durable replies retry delivery, but an ambiguous Meta network timeout may deliver
the same reply twice. Repeated confirmation still cannot create duplicate orders.

A separate authenticated, minutely fallback job MUST call `/api/platform?action=whatsapp_worker`
using `WHATSAPP_WORKER_SECRET` from Supabase Vault or another scheduler's secrets.
Configure it in the isolated development project first. Vercel Hobby cron timing
is unsuitable for a minutely fallback; reuse Supabase's existing pg_cron/pg_net
architecture, with a separate job so print-file retention is not delayed by Office
conversion. No scheduled job/Vault secret has been created by this local work.
Review worker backlog, failed messages/deletions, leases and converter health.
Logs contain error codes only; do not log phone numbers, connection messages,
file bodies, original names, receipt links or provider responses.

## Routing, files and privacy

Existing `/shop/:id` QR links stay unchanged. Owner-only settings control whether
the upload chooser appears. The global feature is disabled until configured.
Disabled shops open Website upload directly. No new marketing/indexable URL exists.

WhatsApp connection tokens have 256-bit randomness, are stored hashed, expire after
15 minutes, and bind once to the verified sender. Merely opening WhatsApp does not
connect a customer: they must SEND the prefilled message. Each customer's session
is independent. Switching shop cancels the previous unconfirmed batch. Stale
messages/connections are refused. Every order requires a signed button binding the
sender, session, exact batch revision and named destination. Old buttons never
reassign files to a different shop. No file is forwarded without this confirmation.

Up to 10 PDFs/images/Office files form a batch. Each file gets its own order/page
count/price, sharing the existing customer receipt capability. All images use the
existing grouped print/download buttons. WhatsApp defaults are all pages, A4,
single sided; customers explicitly choose B&W or Colour in the named-shop review.
Other print options remain available through Website upload.

Meta supports PDF/Office/text documents up to 100 MB and PNG/JPEG images up to
5 MB; PrintWithQR keeps its stricter **50 MB document/output** limit. Office MIME,
magic, output PDF, page count, media checksum and bounded downloads are checked.
ZIPs continue to use Website upload; they are outside the verified Cloud API MIME
list. Downloads use Meta's media endpoint with phone-number ownership checking;
redirects/arbitrary hosts are refused.
https://www.postman.com/meta/whatsapp-business-platform/folder/13382743-ecb27be5-4d27-4763-bbee-6a8002c04bf3

Unconfirmed staging files are removed by the WhatsApp worker after cancellation,
switching or the 15-minute connection expiry. Failed deletions stay retryable.
Confirmed orders retain the existing 10-minute Pending timer and existing
Printing/Done/Cancel retention behavior. Confirmation atomically reuses the
existing price/quota/order RPC. No anonymous table or bucket permission is added.
WhatsApp/Meta may retain their own copies: PrintWithQR's storage cleanup does not
delete messages/files from customers' WhatsApp accounts or promise Meta deletion.
Update the reviewed privacy disclosure before enabling production WhatsApp.

## Costs

Official direct Cloud API avoids a third-party BSP subscription. Meta's newer FAQ
states that from **1 October 2026**, the first **1,000 outgoing service messages per
phone number per month** are free and further service messages are charged.
Rates depend on market/category and can change. Confirm the current India rate
card/billing in your account before activation. Some older pricing-page copy still
describes unlimited free service messages; do not use that to promise free operation.
The bot uses user-initiated sessions and sends no proactive templates or marketing.
Additional server, Supabase/Vercel resource usage and SIM costs are separate.
https://whatsappbusiness.com/resources/faq/

## Mandatory real workflow checklist before activation

- Disabled shop QR still opens the original mobile website flow.
- Owner can enable/disable only their own shop; print agents cannot change it.
- Enabled QR offers both routes, in light/dark mode and on Android/iPhone.
- Test number receives a signed webhook and responds in the real customer's chat.
- Two simultaneous customers at two shops; switch shops before/after files;
  replay an old link/confirmation; edit the prefilled token; let it expire.
- Actual synthetic PDFs/images/DOCX/XLSX convert with correct per-file pages/prices,
  then appear only in the authorized dashboard; printer/download buttons work.
- Bulk image handling, encrypted receipt tracking, duplicate webhook/redelivery,
  missing filename, corrupt/password-protected file, oversize MIME/checksum mismatch.
- Converter outage, token revocation, delayed/out-of-order media, lost reply,
  expired confirmation, shop toggle/subscription/quota change during submission.
- Actual Storage removal of unconfirmed/expired/cancelled files, retry on deletion
  failure, no removal of Printing or newly confirmed orders, expired signed links.
- Verify default-off rollback, cron fallback, RLS grants, Vault/env isolation and
  document-free logs. Obtain production approval only after all checks pass.
