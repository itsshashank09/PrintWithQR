# Review of the owner-provided handover

Reviewed 25 September 2026 against the current workspace. The handover is background information written by a previous agent; the checked-in code, live service configuration and owner's direct answers take priority where it differs.

## Confirmed project model

PrintWithQR is a browser-based service for Indian print shops. A customer scans a shop QR code, chooses a PDF or image and printing options, submits the job, then pays and collects at that shop. The shop owner uses a live order dashboard. Shop subscriptions are separate: a 10-page trial, ₹99 for 30 days or ₹599 for 365 days. Vercel hosts the frontend and serverless APIs, Supabase provides auth/database/storage, and Razorpay handles subscriptions. The root and frontend API directories contain 11 matching functions. The current SEO allowlist has 12 public pages, with three policy drafts excluded from search indexing.

## Design findings applied

The source theme in `frontend/src/index.css` uses `#E0E5EC` for the light page and card surface, `#5B7CFA` as the accent, Outfit/Inter typography, and raised/inset shadow recipes. `frontend/src/components/RectangleButtons.jsx` and `buttons.css` provide the Floating Dots and Gradient Beam treatments; `SkeuomorphicToggle` supplies a tactile switch. The user-provided ThreeUI Rectangle Buttons reference describes the same family. The new marketing CSS and static primary-link markup now use these design tokens and the existing Floating Dots treatment while retaining crawlable HTML.

The handover calls the primary surface `#f0f2f5` and lists separate `FloatingDotsButton.jsx`/`GradientBeamButton.jsx` files. Those do not match the current source, so the current theme tokens and consolidated RectangleButtons component were used.

## Claims needing caution

- The handover calls uploaded documents secure. A private bucket alone does not establish private access: production storage policies permit broad signing/access with the publishable key, and database policies permit public shop/order operations. These are open release blockers described in [OPERATIONS.md](OPERATIONS.md) and [SEO-AUDIT.md](SEO-AUDIT.md).
- The daily cleanup selects files older than five minutes when it runs; it does not guarantee deletion five minutes after upload.
- API-level protections and payment checks can be bypassed if the browser's public database credentials have unrestricted table permissions. The API descriptions are useful architecture notes, not proof of end-to-end authorization.
- The document mentions an automatic desktop printer agent, but the current supported print path is browser print/download; no deployed WebSocket print backend was established.
- The document's CLI commands include embedded credentials and some deployment paths that differ from the current frontend configuration. Use `scripts/vercel.mjs` and the deployment runbook, without copying secrets into commands or docs.

The handover itself contains plaintext service credentials. Its exact filename is excluded in `.gitignore`; do not commit, paste or publish it. The Razorpay secret was described as historically exposed and active, so the owner should rotate it in Razorpay and update the hosting environment. Other sensitive tokens in the file should also be reviewed for rotation. No credentials were copied into this review.
