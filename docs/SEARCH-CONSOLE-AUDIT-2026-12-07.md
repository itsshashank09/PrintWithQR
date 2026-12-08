# PrintWithQR: Search Console audit and fixes

**Audit date:** 7 December 2026 (fixes made 8 December 2026)
**Data source:** Google Search Console for `sc-domain:printwithqr.in`, web search, last 3 months (6 Sep to 5 Dec 2026), plus the live site's HTML.
**Search Console changes:** none. No indexing requests, sitemap submissions or validations were made.
**Site changes:** made on branch `seo/search-console-fixes`. Not committed and not deployed (see "What was changed").

---

## Snapshot

| Metric | Value |
|---|---|
| Clicks | 239 |
| Impressions | 1,743 |
| Average click rate (CTR) | 13.7% |
| Average position | 8.8 |
| Clicks from India | 218 (91%) |
| Desktop / mobile clicks | 138 / 99 |
| Pages indexed / not indexed | 9 / 10 |
| **Links from other websites** | **0** |
| Share of clicks going to the homepage | 181 of 239 (76%) |

Only about 33 of the 239 clicks show up under a named search term. Google hides the rest because each of those searches was too rare to report.

## Already in good shape

- Pages are plain HTML from the server, with unique titles and descriptions, one H1 each, canonical tags, Open Graph tags and structured data (Organization, WebSite, Breadcrumb, FAQPage).
- HTTPS is used everywhere. robots.txt is fine, and Google last read the sitemap successfully on 30 Nov.
- `/home` returns a 308 redirect to `/`.
- `/privacy-policy`, `/terms` and `/refund-policy` have been indexable since the 2 Oct approval. **Search Console still lists them as "Excluded by noindex"** because that status comes from a crawl before 2 Oct. It is not a current problem.

## Problems found

### 1. No other website links to you (biggest problem; can't be fixed in code)

Search Console shows 0 external links. Links from other sites are one of Google's strongest signals of trust. Without any, Google ranks the site cautiously and is slow to crawl new pages.

**What to do:**
- Put the site link in the YouTube channel, every video description, and the Instagram bio.
- List PrintWithQR on software and startup directories such as Product Hunt, G2, Capterra and SaaSWorthy.
- Ask shops already using PrintWithQR to link to the site from their website or Google Business Profile.
- Share helpful answers in print-shop and cyber-café communities.

### 2. The pages used different words from what people search ✅ fixed

| Search term | Impressions | Position |
|---|---|---|
| scan and print | 24 | 10.5 |
| print qr | 20 | 3.2 |
| qr print | 20 | 59.1 |
| qr se print | 19 | 42.6 |
| qr code printing | 18 | 38.2 |
| qr code printing cost | 14 | 39.0 |
| qr printer | 11 | 20.6 |
| scan to print | 10 | 7.6 |

The homepage title and H1 ("One QR code. Every print request in one queue.") didn't mention "scan and print" or "QR code printing". `/qr-printing` got 205 impressions but sat on page 2 (position 17.3).

"auto print qr code" (19 impressions) is deliberately **not** targeted, because the product does not print automatically.

### 3. `/online-printing` and `/online-xerox` aren't indexed ✅ content fixed

Search Console reports "Discovered – currently not indexed" for both, and for `/register`. The likely causes:
- the site is new and has no outside links (problem 1)
- each page had only about 200 words of main content
- they read much alike

### 4. Some pages show up in search but rarely get clicked ✅ fixed

| Page | Impressions | CTR | Position |
|---|---|---|---|
| /pricing | 78 | 1.3% | 12.9 |
| /for-print-shops | 76 | 3.9% | 9.5 |
| /how-it-works | 53 | 3.8% | 4.8 |
| /features | 52 | 1.9% | 6.2 |

### 5. Some people search in Hindi or Hinglish (open)

Searches like "qr se print", "koi charge lagega" and "hindi me btao" show up. A Hindi page linked to the English version with `hreflang` tags could win them. Not built yet, because Hindi copy needs the owner's review.

### 6. Searches for similarly named services (no action)

Examples: "www.qrprint" (64 impressions), "printgoqr" (27), "print go qr" and "qrtoprint". You already rank around 4–5 for these, and a low click rate is normal.

### 7. Minor (open)

- ~~`og:image` is the square logo.~~ Fixed: a 1200×630 share image is live (round 3, below).
- Core Web Vitals has no data yet because traffic is too low.

---

## What was changed

All changes are in `frontend/seo/content.mjs`, `frontend/seo/render.mjs` and `frontend/public/marketing.css`. These files were already untracked, part of the earlier uncommitted SEO work, so `git diff` won't show these edits separately.

| Page | Change |
|---|---|
| `/` | Title → `Scan and Print with QR Code – For Print Shops \| PrintWithQR`. H1 → "Scan and print with one QR code. Every request in one queue." New description. New "How scan and print works" section. The highlighted H1 line wraps evenly (`text-wrap: balance`). |
| `/qr-printing` | Rebuilt as the main "QR code printing" page, about 200 → 700 words: what it means, what customers do, what staff see, "Do you need a special QR printer?", what it costs, and supported files and options. New title, H1 and description. |
| `/online-printing` | About 200 → 465 words, with a new angle: why move orders online, a worked example order, and file preparation. New title, H1 and description. |
| `/online-xerox` | About 200 → 430 words, with a cyber-café / xerox angle: common jobs, setting your own B/W and colour rates, and the paper-vs-file distinction. New H1 and description. Also **corrected an error**: the old copy said customers choose "copies", but the upload flow has no copies option. |
| `/pricing`, `/how-it-works`, `/features`, `/for-print-shops` | New titles and descriptions aimed at more clicks. |
| `/faq` | Added "Does my shop need a special QR printer?". |

Product claims were checked against the code: no customer app or account is needed, files can be PDF, PNG, JPEG or ZIP, options are page range, B/W or colour, paper size and double-sided, and files expire one hour after submission. No automatic printing is claimed.

**Verified:** `npm run test:seo` passes (6/6). `npm run build` generates 15 pages and a 15-URL sitemap. The homepage, `/qr-printing` and `/online-xerox` were checked in a browser at 1280px and 375px, with no sideways scrolling.

## Round 2 (8 Dec 2026): claude-seo and seo-audit-mcp

Two open-source SEO tools were installed for Claude Code at user scope (outside this repo):

- **claude-seo** ([AgriciDaniel/claude-seo](https://github.com/AgriciDaniel/claude-seo)), v2.7.1. A plugin of SEO skills. Its quality gates, metadata rules, schema guidance and GEO (AI-search) rules were applied below.
- **seo-audit-mcp** ([Nexariza-AI/seo-audit-mcp](https://github.com/Nexariza-AI/seo-audit-mcp)). An MCP server that audits a URL. It was run over all 15 pages before and after the changes.

Both were reviewed before installing. Remove them with `claude plugin uninstall claude-seo` and `claude mcp remove seo-audit -s user`.

### What the audit found

The seo-audit MCP flagged six commercial pages as **thin content**, under claude-seo's minimums of 500 words for the homepage and 600–800 for service, landing and FAQ pages. Two policy-page titles were under 30 characters. Schema had no prices, no service area and no contact-page type.

### What was changed

| Page | Words before → after (seo-audit MCP count) | What was added |
|---|---|---|
| `/` | 448 → 521 | "What does PrintWithQR cost?": customers pay nothing to the platform, plan prices, no commission, no auto-renewal |
| `/features` | 290 → 664 | Several files and ZIP in one order, paper sizes, estimated charge, colour on/off, new-order alert sound, customer order tracking, QR poster download, "What PrintWithQR does not do" |
| `/how-it-works` | 201 → 538 | An answer-first "How does PrintWithQR work?" summary, fuller steps 1–4, "What happens to the files afterwards?", "What do you need before you start?" |
| `/pricing` | 264 → 510 | "Is there a charge for customers?", "What happens when the 10 free pages are used?", "Which plan is right for my shop?" (₹1,188/yr monthly vs ₹599 annual vs ₹1,999 lifetime), "Do plans renew automatically?", a link to the refund policy |
| `/for-print-shops` | 285 → 575 | "Who is PrintWithQR for?", "What changes compared with collecting files on WhatsApp?", a busy-counter example (exam-form deadline) |
| `/setup-guide` | 238 → 504 | Fuller steps, "Where should you place the QR poster?", "What if the first test order does not work?" (troubleshooting). **Error fixed**: step 4 told owners to review "copies", but there is no copies option. |
| `/faq` | 346 → 630 | New questions: "Is there any charge for customers to use PrintWithQR?" (matches the "koi charge lagega" searches), "Can I send more than one file?", paper sizes and options, "How will I know when my printout is ready?", "Do paid plans renew automatically?". The trial answer now says what happens when the free pages run out. New description. |
| `/privacy-policy`, `/refund-policy` | n/a | Titles lengthened to 30–60 characters |

**Structured data** (`render.mjs`):

- **`/` and `/pricing`**: `SoftwareApplication` with `featureList` and four INR `Offer`s (free trial ₹0, ₹99, ₹599, ₹1,999). The prices come from `api/_lib/subscription-plans.js`, the same source the checkout uses.
- **`Organization`**: `areaServed: India`.
- **`/contact`**: page type is now `ContactPage`.
- **All pages**:
  - `inLanguage: en-IN`
  - `dateModified`, taken from `CONTENT_UPDATED` in `content.mjs`. Update that date when the copy changes.

No ratings, reviews or HowTo markup were added.

**Facts were checked against the code before writing:**

- Multiple files and ZIP: `Upload.jsx` accepts `multiple`; ZIP pages and price are confirmed at the counter.
- Paper sizes A4, Letter and 16:9.
- The new-order sound in `Dashboard.jsx`.
- The customer tracking link: saved 7 days; shows "Ready to collect".
- When the trial runs out, the upload page rejects new orders (`whatsapp-service.js`).
- Plans are one-off Razorpay orders, not subscriptions (`create-order.js`).
- The upload form doesn't ask customers for a phone number.

**Verified after the changes:**

- `npm run test:seo` passes 6/6.
- `npm run build` generates 15 pages.
- All 15 titles are 30–60 characters and all descriptions are 120–160 characters.
- The seo-audit MCP no longer flags any commercial page as thin. Only `/register`, `/contact` and `/refund-policy` remain short, which is normal for utility pages.
- No broken links.

## Round 3 (8 Dec 2026): live in production

| Change | Detail |
|---|---|
| `/online-printing` | 460 → 706 words (main content). Added "What are online print orders?" up front, "Can customers send files before they reach the counter?" (bounded by the one-hour file expiry), the upload limits (25 files and 50 MB per submission, ZIP allowed), and "What does it cost to accept online print orders?" |
| `/online-xerox` | 427 → 621 words. Added "What is an online xerox order?", "Which files can customers send, and how many?", "How do customers know their printout is ready?", and plan prices in the rates section |
| Link-preview image | New `public/og-image.png` (1200×630, 173 KB, under WhatsApp's ~300 KB limit), in the site's style. `og:image` with width, height and alt, and `twitter:card` changed to `summary_large_image`. `/og-image.png` was added to the routing asset allowlist, because unknown files return 404. The source template is `docs/og-image/og-image.html`; regenerate the image with `docs/og-image/render_og.py` if the headline or plans change. |
| Backlinks | Plan written in [BACKLINK-PLAN.md](BACKLINK-PLAN.md) |

Deployed to production on 8 Dec 2026 as `dpl_ByUfY5bJsJBLTaZSUGkifMYyppLb`. Compared with the previous production deployment, only `content.mjs`, `render.mjs` and `routing.mjs` changed, plus the new `og-image.png`. The app bundle is unchanged (`index-W0ixekpi.js`). Live checks: all pages return 200, `/og-image.png` is served intact, and claude-seo `page_checks.py` reports 0 findings out of 47 checks on both `/online-printing` and `/online-xerox`. To roll back to round 2, run `vercel promote dpl_9ac18Cf7C6AA2YPa14YoFqF6b9uH`.

These facts were checked against the live code: upload limits in `api/_lib/upload-limits.js`, which is unchanged in production. No location restriction exists on `/shop/:id` upload links.

**Preview:** https://frontend-jzctz8iub-shashankshankarmadiwal-3838s-projects.vercel.app. It was built the same SEO-only way. Compared with the 29 Oct production source, only `marketing.css`, `content.mjs`, `render.mjs` and `routing.mjs` differ, plus the new `og-image.png`. Tests pass 6/6 and the build passes.

## Production deploy (8 Dec 2026, 22:09 IST)

Deployed to www.printwithqr.in as deployment `dpl_9ac18Cf7C6AA2YPa14YoFqF6b9uH`.

**Only the SEO changes were deployed.** The local `frontend/` folder also holds unreleased work that is not in production:

- the WhatsApp integration (`api/_lib/whatsapp-*.js`, `WhatsAppChoice.jsx`, `WhatsAppSettings.jsx`);
- changes to `api/platform.js`, `Upload.jsx`, `Profile.jsx`, `PrintQueue.jsx`, `customer.css` and `vercel.json`.

To ship only the SEO files, the release was built from the previous production deployment's exact source, downloaded via the Vercel API, plus three changed files: `seo/content.mjs`, `seo/render.mjs` and `public/marketing.css`.

Verified after deploying:

- Vercel's file list shows exactly those 3 files changed versus the previous production deployment.
- The app bundle hash is unchanged (`index-W0ixekpi.js`), so the shop and customer app is byte-for-byte the same.
- All public pages return 200 with the new titles. The sitemap lists 15 URLs.
- The seo-audit MCP reports 0 issues on `/` and `/pricing`.
- claude-seo `page_checks.py` reports 0 findings out of 47 checks on `/`.

**Rollback**, if needed: `vercel promote dpl_62TzCmUsTGNwm5FfDMk9EEwCZTnq`. That was the previous production deployment, from 29 Oct 2026.

**Warning:** a future `vercel deploy --prod` straight from `frontend/` will ship the WhatsApp work and the other app changes too. Make sure that work is ready first, including any database tables and environment variables it needs.

## Next steps

1. ~~Review and deploy.~~ Done (see above).
2. **Indexing requested on 8 Dec 2026** (Search Console → URL Inspection → Request indexing) for 8 pages. Google's daily quota ran out on the 9th.

   | Page | Status at inspection | Request |
   |---|---|---|
   | `/` | Indexed | ✅ Requested |
   | `/qr-printing` | Indexed | ✅ Requested |
   | `/online-printing` | Discovered, currently not indexed | ✅ Requested |
   | `/online-xerox` | Discovered, currently not indexed | ✅ Requested |
   | `/pricing` | Indexed | ✅ Requested |
   | `/faq` | Indexed | ✅ Requested |
   | `/features` | Indexed | ✅ Requested |
   | `/how-it-works` | Indexed | ✅ Requested |
   | `/for-print-shops` | Indexed | ❌ Quota exceeded. Retry 9 Dec or later |
   | `/setup-guide` | Not inspected | ❌ Retry 9 Dec or later |

   Both remaining pages are in the sitemap, so Google will also recrawl them on its own schedule.

   The original instructions for this step, kept for reference: in Search Console, **URL Inspection → Request indexing** for `/`, `/qr-printing`, `/online-printing`, `/online-xerox`, `/pricing`, `/faq`, `/features`, `/how-it-works`, `/for-print-shops` and `/setup-guide`. Then test `/` and `/pricing` in Google's [Rich Results Test](https://search.google.com/test/rich-results) to confirm the new `SoftwareApplication` offers are read. Optionally click **Validate fix** on "Excluded by noindex" so Google rechecks the policy pages.
3. Start getting outside links (problem 1). This will matter more than any on-page change.
4. Check positions in about 4–8 weeks for "scan and print", "qr code printing", "qr printer" and "online xerox".
