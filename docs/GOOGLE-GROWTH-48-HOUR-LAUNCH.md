# PrintWithQR: 48-hour setup and seven-day ad test

Prepared 26 September 2026. This is a launch draft, not a live Google Ads campaign. The owner chose a ₹500 maximum total bill for a one-week test, all-India targeting, and said there is no Google Ads account yet. Audience: owners and staff of print shops, cyber cafés, and staffed document-printing counters. Customer upload pages are not ad destinations.

## Outcome and limits

- Paid: get an eligible Search ad in front of relevant business-owner searches for one week, subject to Google's review and auction. A first ad placement is a bidding goal, not a guarantee.
- Organic: make the existing public business pages discoverable and measure their search queries. A first organic result within a week cannot be promised.
- Primary business result: completed business registrations. Record enquiries and calls separately. A click is not a registration.

## Day 1: prepare

1. The owner creates a Google Ads account using their Google account at `https://ads.google.com/`, chooses India, INR, and the correct India time zone, and enters their own legal billing and payment details. Google allows account creation without publishing a campaign. The campaign stays off until this is ready.
2. Inspect Keyword Planner for search volume, estimated top-of-page bid ranges, and forecasts in the chosen locations. Adjust the keyword list using account data.
3. Configure a completed-business-registration conversion after the registration API confirms success. Use one consistent conversion action on both site domains, with duplicate-event protection. Do not count visits to `/register/start` as registrations.
4. Confirm the final URL is `https://www.printwithqr.in/for-print-shops` for the business-intent group and `https://www.printwithqr.in/` for the brand group. These are public, indexable pages with a business call to action.
5. In Search Console, the owner checks the `.in` property's sitemap status and inspects the homepage and `/for-print-shops`. No separate `.com` sitemap is needed while `.in` is canonical. This task does not make Search Console changes.

## Day 2: submit, then run for seven days once eligible

1. Create one Search-only campaign, initially on Google Search with Search Partners and Display expansion off. Target India; consider the Presence setting to avoid paying for people merely interested in India.
2. Separate brand from business-intent traffic into ad groups within this one campaign. Use exact and phrase matches to start. Search matching can still include close intent variants.
3. If the Ads account offers a **campaign total budget** for a new Search campaign, set ₹400 total with a seven-day start and end window. Google says this is a hard campaign spend cap and supports Search campaigns lasting at least three days. At 18% India GST, ₹400 in ad spend would total ₹472, leaving ₹28 under the owner's ₹500 ceiling. Confirm the account's actual taxes, fees, and billing summary before enabling. Keep all other campaigns off. If campaign total budget is unavailable, stop and recalculate a daily-budget and end-date plan before launch; a daily budget alone is not a ₹500 total cap.
4. Submit ads for Google's review. Once eligible, start the seven-day campaign window. Use Ad Preview and Diagnosis to inspect eligibility. Review actual search terms, spend, clicks, and completed registrations during the week. Add negatives for irrelevant consumer-intent terms only after checking that they will not exclude business searches.
5. If the owner prioritises first-ad visibility over acquisition cost, evaluate Target impression share with Absolute top placement on the narrow brand group. Set a CPC limit and monitor cost. Do not use this as a blanket setting for broad discovery traffic.

## Draft campaign structure

| Ad group | Initial keywords to price in Keyword Planner | Final URL |
| --- | --- | --- |
| Brand | `[printwithqr]`, `[print with qr]`, `"printwithqr"` | `https://www.printwithqr.in/` |
| Print-shop software | `"qr printing software for shops"`, `"print shop qr upload software"`, `"print order management software"` | `https://www.printwithqr.in/for-print-shops` |
| Cyber cafés | `"cyber cafe printing software"`, `"qr printing for cyber cafe"` | `https://www.printwithqr.in/online-xerox` |

The spaced phrase `print with qr` is broad and has consumer intent. At this ₹500 cap, prioritise the narrower business-owner queries; include `[print with qr]` only if Keyword Planner shows a viable cost. Search queries such as `how to print qr code`, `qr code generator`, and `qr sticker printing` are possible negatives for the business-intent groups; confirm actual search terms before applying them.

## Draft responsive search ad copy

Headlines (each at most 30 characters):

- PrintWithQR for Businesses
- One QR for Print Requests
- Manage Orders in One Queue
- QR Uploads for Print Shops
- Built for Cyber Cafés
- Start Your Business Trial
- Set Your Own Print Rates
- Customers Scan Your Shop QR

Descriptions (each at most 90 characters):

- Give customers your QR code. Receive files and print choices in your business queue.
- Built for print shops and cyber cafés. Review each order before printing.
- Start with a 10-page business trial. Set your rates and test your shop QR.
- Customers pay your shop directly for printing. Your team controls the queue.

Use the verified site name and the same `.in` domain in the display URL and final URL. Ads should avoid claims of unattended printing, instant deletion, or guaranteed revenue.

## Organic work during setup and the test week

The site already has public pages for the business workflow, cyber cafés, QR printing, pricing, and setup. Keep those pages linked from the homepage and sitemap, with `.in` canonicals. Use Search Console's performance report to identify the real queries and pages after Google crawls them. Prioritise useful copy for business-owner questions and real links or mentions from partners; do not create duplicate keyword pages.

## Decision after seven days

Report actual spend, search terms, clicks, completed business registrations, and cost per registration. Continue or increase spending only for terms that produce relevant registrations or qualified enquiries. Organic ranking will be monitored separately through Search Console impressions and clicks.
