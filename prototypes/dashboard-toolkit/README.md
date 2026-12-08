# Print With Qr dashboard preview

Standalone React/Vite dashboard preview. The screenshot supplies its tool catalog; the user's Vercel feedback makes the live PrintWithQR dashboard the source for colors, header, shadows, buttons and theme toggle. All controls stay on the same page. No credentials, storage or API integration is included.

## Integration boundary

`src/Dashboard.jsx` exports the reusable `Dashboard` component. `src/dashboardData.js` supplies an empty model; `src/catalog.js` configures tool groups and formats. Test fixtures live under `tests/fixtures` and are excluded from deployment. No preset customer name, activity numbers, security percentage or sample file rows are shipped. The tool count comes from the catalog. Recent activity and byte sizes come from records or supplied aggregate props. Missing usage/security metrics show a dash.

Pass `data`, `groups`, `quickActionIds`, `demo`, `onExecute`, `onSettingsChange`, `onLogout`, `onDashboard`, and `onFileAction`. Keep navigation callbacks in-page to preserve this preview's scope. Set `demo={false}` only after real adapters exist.

`onExecute({toolId, files, options, signal})` must return `{id, name, bytes, status}` for a completed result. Respect the AbortSignal, enforce server authorization and input limits, and supply server-side conversion yourself. Preview mode does not read, upload, transform, persist or offer fake downloads of selected files. It demonstrates selection, processing, cancellation and completion using in-memory records labelled **Demo complete**.

`onSettingsChange(settings)` may persist preferences. `onFileAction('download', file)` may obtain an authorized backend download. No guessed storage URLs are generated. Do not wire preview data or the illustrative security percentage into real business metrics.

The catalog contains 31 tools, so the tool count displays 31. No fixed 28-count is used. Recent-file dates and popular tools are derived from records, using India time for today's activity, and refresh periodically. Local demo results update counts immediately. Aggregate props remain available for future paginated backend responses.

`public/design-system.css` and `src/ThemeToggle.jsx` are reused from the verified live release. `src/PrimaryButton.jsx` uses the live Floating Dots CTA structure. Theme preference uses the same `theme` localStorage key with cross-tab synchronization. Only the theme preference is persisted. `src/project-theme.css` applies those tokens to this page. Quick Actions appears once, near the top.

Typography/logo refinement: `public/fonts/live-fonts.css` preserves the production Google Fonts declarations for Outfit 400–800 and Inter 400–700, with identical font files self-hosted under `public/fonts/`. Font licenses are included. `src/live-foundation.css` reuses the live reset, type scale, header, 600px mobile header breakpoint and action-button rules. `src/ProjectHeader.jsx` mirrors the production header structure, 46px original Lucide printer artwork, 2.2rem wordmark and 1.5rem shop name. Original Lucide 0.363.0 artwork is preserved in `src/project-icons/` with its license and rendered with the current React-compatible Lucide helper. The old preview's independent logo resizing does not apply to this header.

## Design and assets

Reference: `C:/Users/shashank/Downloads/Print With Qr Dashboard UI.png` (1672×941).
Outfit is self-hosted through [Fontsource](https://fontsource.org/fonts/outfit). Icons are [Phosphor](https://github.com/phosphor-icons/react). Hero art is generated for this preview; the raster reference's exact proprietary icon artwork was not supplied separately. Typography, dimensions, sections and control density follow the reference. Responsive layouts support narrow screens without adding sections.

## Commands

- `npm run dev` — local Vite development.
- `npm run build` — static bundle in `dist/client`.
- `node tests/run-interactions.mjs` — emulated DOM interaction checks, no browser.
- `npm run test:sites` — starter hosting checks.

This is a preview only and sends `noindex, nofollow`. See `design-qa.md` for verification limits.
