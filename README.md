# PrintWithQR

PrintWithQR is a modern, contactless printing platform that bridges the gap between local print shops and their customers. 

For the verified project map, tool setup, environment requirements, known issues,
and preview-first deployment workflow, see [Development and operations](docs/OPERATIONS.md).

Release boundary: the WhatsApp/Meta integration is paused at the owner's request.
Its unfinished draft remains in the working copy and must not be modified,
configured or deployed during unrelated work. The approved lifetime-plan release
was isolated from that draft; see [15 October production release](docs/PRODUCTION-RELEASE-2026-10-15.md).

By simply scanning a QR code at a participating shop, customers can instantly upload documents, configure print settings (B&W/Color, page ranges), and place print orders directly from their mobile browser without installing any apps.

## 🚀 Features

### For Shop Owners (Admins)
- **Instant Setup**: Register your shop and instantly get a unique QR Code poster to print and stick on your counter.
- **Order Dashboard**: A real-time dashboard to manage incoming print requests, view files, and mark orders as complete.
- **Subscription Plans**: 
  - **Free Trial**: New shops get a limited free trial (10 prints) to test the platform.
  - **Premium Plans**: ₹99 for 30 days, ₹599 for 365 days, or ₹1,999 once for lifetime platform access with no expiry or renewal fee.
- **Shop Configuration**: Set custom rates for B&W and Color printing.

### For Customers
- **No App Required**: Works entirely in the mobile web browser.
- **Easy Uploads**: Support for PDF, PNG, JPG, and JPEG files (up to 100MB per file).
- **Print Preview**: Built-in document previewer to review pages before ordering.
- **Custom Print Ranges**: Choose all pages, odd/even only, or a custom range (e.g., `1-3, 5, 7-10`).
- **Fraud Prevention**: Smart device-fingerprinting prevents abuse of the free trial system.

## 🛠 Tech Stack

- **Frontend**: React.js, Vite, Context API
- **Styling**: Vanilla CSS, Modern Glassmorphism, CSS Animations
- **Backend / Database**: [Supabase](https://supabase.com/) (PostgreSQL, Authentication, Realtime Subscriptions, Storage)
- **Deployment**: [Vercel](https://vercel.com/) (Frontend Hosting)
- **Security**: FingerprintJS (Device Fingerprinting & Anti-Fraud)

## 💻 Running Locally

### Prerequisites
- Node.js 22.12+ (Node 24 recommended; see `.nvmrc`)
- A Supabase Project (with URL and Anon Key)

### Setup Instructions

1. **Clone the repository**
   ```bash
   git clone https://github.com/itsshashank09/PrintWithQR.git
   cd PrintWithQR
   ```

2. **Install dependencies**
   From the repository root, install the locked application and tooling dependencies:
   ```bash
   npm run setup
   ```

3. **Environment Variables**
   Configure `frontend/.env.local` using `frontend/.env.example`. Use test services
   for development; the full app also needs the server variables in that example.
   Browser configuration includes:
   ```env
   VITE_SUPABASE_URL=your_supabase_project_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

4. **Start the Development Server**
   ```bash
   npm run dev
   ```
   The app and API routes will be available at `http://localhost:3000` through
   Vercel. `npm run dev:ui` serves only the frontend on port 5173.

## 🗄️ Database Schema

The platform relies on a PostgreSQL schema managed by Supabase.
`schema_update.sql` is an incremental patch and assumes existing tables; it is not
a complete bootstrap script. Verified live tables include:
- `shops` (Shop details, owner references, subscription status)
- `orders` (Print jobs, file URLs, customer names, status)
- `registration_attempts` (Registration outcomes and hashed abuse-tracking metadata)

Subscription details currently live on `shops`. See the operations guide for
confirmed database-policy issues that need remediation before the next release.

## 🔒 Security & Rate Limiting
To prevent abuse of the "Free Trial" mode, PrintWithQR implements robust device fingerprinting. The platform generates a unique hardware hash for the customer's device. If a customer attempts to place an order, the system checks the `device_logs` table to ensure they haven't exceeded the free trial limits, even if they clear their browser cache or use Incognito Mode!

## 📜 License
This project is proprietary and intended for commercial deployment under the PrintWithQR brand.
