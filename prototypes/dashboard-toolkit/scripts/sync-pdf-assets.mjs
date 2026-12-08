import { cp, mkdir } from 'node:fs/promises';
// PDF.js resources stay on this origin; documents never go to a CDN for preview.
const source = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const target = new URL('../public/pdfjs/', import.meta.url);
await mkdir(target, { recursive: true });
for (const folder of ['cmaps', 'standard_fonts', 'wasm']) await cp(new URL(folder, source), new URL(folder, target), { recursive: true });
await cp(new URL('LICENSE', source), new URL('LICENSE', target));
