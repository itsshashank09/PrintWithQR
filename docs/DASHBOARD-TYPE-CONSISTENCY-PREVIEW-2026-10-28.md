# Preview typography and logo consistency — 28 October 2026

The user reported remaining differences in fonts and logo sizing between the toolkit preview and PrintWithQR's live dashboard.

Verified differences: the old prototype declared Outfit Variable with a 400 default weight and disabled font synthesis, while production declares Outfit/Inter, a 500 body weight, 1.5 line height and a specific set of loaded font weights. The old prototype also applied separate logo/header sizes at 720px/390px, whereas production preserves the 46px printer and uses a stacked header at 600px. The preview's newer printer icon version used different artwork from production.

Changes are contained in prototypes/dashboard-toolkit:

- Self-hosted the exact Google Fonts font-face declarations and nine WOFF2 files requested by the production CSS. Font licenses included. No font or Google API credentials are involved.
- Reused the live reset, text scale, header rules, 600px breakpoint and normal button CSS in live-foundation.css.
- Added ProjectHeader.jsx using the production header structure, original 0.363.0 printer/settings/logout artwork, 46px logo, 2.2rem wordmark and 1.5rem shop label. Preserved ISC notices and license.
- Reused the original printer in the hero and removed its inconsistent aspect ratio. Body, card titles, labels, button text and table text follow the live type scale. The laptop tool grid uses two columns to accommodate the full text size.
- Preserved data-driven values, theme switching and frontend-only demonstration behavior.

Verification: production build passed; nine existing emulated-DOM interaction scenarios passed. Browser comparison remains excluded by the user's no-browser-testing preference, so pixel-perfect visual equivalence is not claimed. HTTP verification checks the hosted build and font assets.

Do not promote this standalone preview to production. The website, database, billing and paused WhatsApp work are outside this change. No commit or push.

Preview: https://frontend-kqbzwt5v9-shashankshankarmadiwal-3838s-projects.vercel.app
Deployment: `dpl_5q8CnWtPXQoj5xaUZ5QHTDeQwqm6`.

## Follow-up: centered modal and simplified tool form

The shared reset cleared native dialog auto margins. The follow-up restores explicit viewport centering (`position: fixed; inset: 0; margin: auto; height: fit-content`) for all dialogs, retaining their scroll/height limits. Removed Output quality and its state; adapter options default to an empty object. Nine interaction checks and the production build passed.

Latest preview: https://frontend-oein5hkuk-shashankshankarmadiwal-3838s-projects.vercel.app
Deployment: `dpl_FmFqZzDNB7HACcGxiyFQrW4rPz7k`.
