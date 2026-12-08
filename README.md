# PrintWithQR

PrintWithQR lets customers send documents to a local print shop by scanning the shop's QR code. Customers choose their files and print settings in the browser, and the shop works through the queue from its dashboard.

**[Live site](https://www.printwithqr.in/)** · [Setup](docs/setup.md) · [Architecture](docs/architecture.md) · [Database](supabase/README.md) · [Verification](docs/verification.md) · [Development and operations](docs/OPERATIONS.md)

![PrintWithQR landing page](docs/screenshots/landing.png)

> **WhatsApp is paused.** The owner has paused the WhatsApp/Meta order intake. Its code is in this repository but it is not in production. Do not configure or deploy it as part of unrelated work. The approved lifetime-plan release was kept separate from it; see the [15 October production release](docs/PRODUCTION-RELEASE-2026-10-15.md).

## What it does

**Uploads**
- Each shop gets a QR link. Customers can upload PDFs, PNG and JPEG images and ZIP archives, up to 25 files and 50 MB per submission.
- Customers can preview documents and choose page ranges, B/W or colour, paper size (A4, Letter or 16:9), double-sided printing and image layouts.

**Security and pricing**
- Files go to private Storage through upload links that only accept the exact file. Shop downloads need verified shop membership and use short-lived URLs.
- The server counts PDF pages and works out prices. ZIP prices stay pending until the shop confirms them.

**Orders and plans**
- Customers get a receipt for the whole batch, and the queue updates live through Supabase Realtime.
- Shops have accounts, print rates and a free trial of 10 pages. Paid plans are one-off Razorpay payments: ₹99 for 30 days, ₹599 for 365 days or ₹1,999 for lifetime access.

**File expiry**
- Every submitted file expires one hour after submission, whatever its status. An authenticated cleanup worker deletes expired files and keeps the order record.

The shop still prints the order itself. There is no desktop printer agent and no direct connection to the printer.

## Stack

| Part | Technologies |
| --- | --- |
| Interface | React, JavaScript, React Router, Vite, CSS, Lucide |
| API | JavaScript serverless handlers on Vercel |
| Data | Supabase Postgres, Auth, private Storage and Realtime |
| Documents | PDF.js, pdf-lib, zip.js and browser image tools |
| Payments | Razorpay Checkout and server-side signature verification |
| Public pages | Marketing pages, metadata, structured data and sitemap generated at build time |

## Run locally

You need Node.js 24 (see `.nvmrc`) and a separate Supabase project for development.

```sh
git clone https://github.com/itsshashank09/PrintWithQR.git
cd PrintWithQR
npm run setup
npm run dev:ui
```

`npm run dev:ui` starts the interface at the URL Vite prints. Signed-in workflows also need the database baseline, the environment variables and the serverless API; [setup](docs/setup.md) covers all three. `npm run dev` starts the Vercel development environment instead.

Copy `frontend/.env.example` to `frontend/.env.local` and fill it in. Use test services, such as a development Supabase project and Razorpay test keys, never production keys.

```sh
npm run check                # API parity, lint, offline tests, WhatsApp tests, SEO and build
npm run test:integration     # Synthetic workflows in a disposable Supabase project
```

## Code worth reading

- [`api/platform.js`](api/platform.js): checks shop membership and handles upload intents, customer receipts and document access.
- [`api/_lib/orders.js`](api/_lib/orders.js): inspects uploaded files and sets prices on the server.
- [`api/_lib/queue-clock.js`](api/_lib/queue-clock.js) and [`api/_lib/queue-cleanup.js`](api/_lib/queue-cleanup.js): the one-hour deadline and removal of private files.
- [`supabase/migrations/20261005000000_application_baseline.sql`](supabase/migrations/20261005000000_application_baseline.sql): schema, RLS and the transactions that update orders and quotas.
- [`frontend/src/pages/Upload.jsx`](frontend/src/pages/Upload.jsx) and [`frontend/src/components/PrintQueue.jsx`](frontend/src/components/PrintQueue.jsx): the customer and shop workflows.
- [`frontend/seo/`](frontend/seo/): public page content, metadata and structured data.

## Structure

```text
api/                   Serverless handlers for a repository-root deployment
frontend/
  api/                 Matching handlers for a frontend-root deployment
  src/                 Customer, shop and admin interface
  seo/                 Public page content and metadata
  scripts/             Marketing build
supabase/migrations/   Fresh-install application baseline
supabase/history/      Earlier production migrations, kept for reference
scripts/               Development tools and isolated integration tests
tests/                 Offline workflow and authorization checks
docs/                  Setup, architecture, verification, operations and release notes
```

`npm run check:api` checks that the two API copies match. [Source reconciliation](docs/source-reconciliation.md) records how this repository was brought into line with the deployed app.

Both `vercel.json` files turn off automatic deployment from `main`, so merging does not release anything. Production releases happen only after the owner approves them; see [Development and operations](docs/OPERATIONS.md).

## Current limits

The database restore and the core signed-in workflows have been tested with synthetic data.

The integration tests do not cover:
- Razorpay checkout
- SMTP
- full browser journeys
- production load

File retention depends on a correctly configured cleanup worker. Browser fingerprinting is a signal of abuse, not proof of identity. [Verification](docs/verification.md) describes the checks and what they cover.

## Licence

This project is proprietary and intended for commercial deployment under the PrintWithQR brand. This README grants no open-source licence.
