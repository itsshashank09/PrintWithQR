# Prototype Instructions

## User feedback — 28 October 2026

- Match the live PrintWithQR dashboard's neumorphic light/dark tokens, header, controls and shadows; the original navy mock is no longer the color/style target.
- Use PrintWithQR's ThreeUI blue Floating Dots CTA and its existing floating theme toggle.
- Do not ship preset names, usage counts or recent-file rows/sizes. Missing backend data renders an empty state or a dash; tool counts come from the catalog. User-selected demo files can generate dynamic, clearly labelled local records. On 29 October the user explicitly requested a static “Secure Processing 100%” display; this is a display label, not measured security telemetry.
- Place the existing Quick Actions section near the top, before the full tool groups, so it is visible at normal laptop heights. Do not add a duplicate section.
- Keep this frontend-only preview separate from production. Honor the user's standing no-browser-testing request; DOM/build/HTTP checks are permitted.
- Further consistency feedback: typography and brand/logo dimensions must use the live dashboard's exact font-face definitions, text weights, header structure, original icon artwork and mobile header rules. Avoid approximate logo sizing or separate variable-font defaults from the screenshot prototype.
- Tool dialogs must be centered horizontally and vertically in the viewport, including after shared CSS resets. Do not show the generic Output quality selector.
- Merge PDF must accumulate selections across repeated file-picker/drop actions, support selecting several PDFs at once, and clearly offer Add more PDFs with removable ordered files. Preserve the 25-file/50-MiB total limit.
- Explain PDF compression in plain language and show actual original/result sizes. Do not promise every PDF becomes smaller.
- Image to PDF must produce one A4 portrait page (210 × 297 mm) per image, fitting the entire image without stretching or cropping, in selection order.
- Tools whose processing capability is unavailable must be labelled “Coming soon!!” on their cards and show that disclaimer when opened, instead of inviting uploads into a non-working tool.
- 29 October: Split PDF needs a visual page editor with explicit output choices. Crop, Watermark and Add Page Numbers need document previews and editable placement. Mark Flatten and Organize / Reorder Pages as Coming soon even when their runtimes are installed. Dialogs must not dismiss on backdrop clicks or Escape; the X is the explicit dismissal control. Keep processing cancellation separate from closing the dialog.

## Document-engine integration — 28 October 2026

- The user subsequently requested real integration using the specified repositories. `src/App.jsx` now connects to the isolated local service in `services/document-tools`; simulations are opt-in test fixtures only. Keep the prototype separate from production and preserve all design feedback above.
- User approved exact requested engines with licensing review **before publishing**, and **local testing first with no paid setup**. No deployment is authorized by these setup answers.
- After WSL installation failed because C: ran out of space, the user explicitly requested Docker removal and preview testing instead. Docker Desktop has been uninstalled with its official uninstaller. Do not reinstall it or continue WSL setup unless requested. The native processor still supports 23 verified actions in the local preview; the existing hosted Vercel preview does not contain a real conversion backend. See `services/document-tools/IMPLEMENTATION.md` for evidence and remaining cloud work.
- Do not expose a processing-service key in frontend code or browser storage. Job capabilities remain in memory/header only. Keep 25-file/50-MiB limits, actual engine availability, real download results, cancellation, deletion and one-hour expiry.
- 29 October release: the user explicitly authorized production integration, then selected browser-only tools first, with hosted tools marked Coming soon. Browser mode must use on-device PDF.js/pdf-lib without document API uploads, include licence notices, and live behind the dashboard Tools entry immediately left of Settings. The user reports an existing commercial licence; its coverage is unverified and no Artifex/native engine is included in this browser-only release. Preserve the native local mode for development and keep paused WhatsApp work excluded from production.

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.
