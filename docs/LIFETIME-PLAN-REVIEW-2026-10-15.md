# ₹1,999 lifetime plan

User confirmed: a one-time ₹1,999 payment for lifetime platform access, with no renewal fee. Monthly (₹99 / 30 days), annual (₹599 / 365 days), and the 10-page trial remain available.

## Implementation

- Shared public plan catalog is in `api/_lib/subscription-plans.js`, mirrored into `frontend/api/_lib/`. Amount for lifetime is 199,900 paise. This module contains no credentials.
- Both Razorpay create-order routes and both verification routes support lifetime. This uses the existing one-time Orders checkout, not a recurring Razorpay subscription.
- New authenticated checkout requests bind the payment order to the business after verifying owner/admin access. Existing lifetime accounts cannot open another checkout through that flow.
- Verification checks the HMAC, authoritative order amount/currency/plan, and the corresponding captured, unrefunded payment. Client-supplied prices and plan names cannot grant access.
- Lifetime activation sets `is_paid=1`, `subscription_status='active'`, `subscription_plan='lifetime'`, and `subscription_expires_at=null`. Existing paid-access checks already support null expiry.
- Existing lifetime records cannot be overwritten by monthly/annual payment verification, including a concurrent renewal. Administrative activation/deactivation preserves lifetime; expiry changes and renewal controls are blocked for lifetime plans.
- Updated payment screen, profile upgrades/status, dashboard lifetime offer/status, admin labels, public pricing cards, FAQ, registration explanation, terms pricing and product facts. Retains shared neumorphic surfaces and Rectangle buttons.
- Checkout loading remains active until dismissal, failure or completed verification. Plan choices use native radio inputs and are disabled during checkout.

## Database and isolation

Read-only production metadata confirmed the existing `shops.subscription_plan` is text and `subscription_expires_at` is nullable `timestamptz`. The table has no plan-value constraint or custom trigger requiring modification. No migration, policy change, data update, secret change or production deployment was performed.

The paused WhatsApp/Meta integration was not resumed or edited. Its dedicated source, migration, configuration and infrastructure files were checked against SHA-256 hashes recorded before this work.

## Verification

- `npm run test:billing`: nine backend regression cases, plus an offline UI/checkout integration script covering all three selectable plans, lifetime query parameters, loading, authenticated requests, exact Razorpay amounts/descriptions, null-expiry activation, failure/dismissal and repeat-purchase prevention.
- Existing security, customer upload/status, grouped printing/downloads, file access, ZIP and queue-expiry tests passed.
- Six SEO/indexing tests passed. API copies match. Frontend build passed. Lint passed with existing warnings.
- No browser was opened, real payment made, or real customer data read. Payment provider/Supabase responses in payment tests are synthetic. A real Razorpay test-mode checkout remains a release acceptance check.

## Review and release

Deployed to production on 15 October 2026 after the user explicitly requested deployment. See [the production release record](PRODUCTION-RELEASE-2026-10-15.md). The release was built from the prior production source with only the billing overlay; the paused WhatsApp draft was excluded. Staged and live HTTP checks passed on both domain families. No actual payment was made, so a real Razorpay test-mode transaction remains unperformed.

For future releases, follow the user's preview-first preference unless production deployment is explicitly authorized. A functional payment preview needs an isolated test backend and Razorpay test keys; do not copy live billing credentials into a test environment. Do not apply the paused WhatsApp migration or deploy its draft code during unrelated work.

Provider references checked for this implementation:

- https://razorpay.com/docs/api/orders/create/
- https://razorpay.com/docs/api/payments/fetch-with-id/
- https://supabase.com/docs/reference/javascript/update
