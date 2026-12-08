import { Window } from 'happy-dom';
import { build } from 'esbuild';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
const window = new Window({ url: 'http://localhost:4173' });
for (const key of ['window','document','navigator','localStorage','HTMLElement','HTMLDialogElement','Node','Event','MouseEvent','File','FileList','MutationObserver','getComputedStyle']) {
  Object.defineProperty(globalThis, key, { configurable: true, value: key === 'window' ? window : typeof window[key] === 'function' && key === 'getComputedStyle' ? window[key].bind(window) : window[key] });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// Emulation only: native focus trapping and visual layout remain browser-review items.
window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
globalThis.fetch = async () => { throw new Error('Unexpected network call in standalone preview'); };
const buildDirectory = path.resolve('.test-build');
if (path.dirname(buildDirectory) !== process.cwd() || path.basename(buildDirectory) !== '.test-build') throw new Error('Unexpected test build directory');
await mkdir(buildDirectory, { recursive: true });
try {
  await build({ entryPoints: ['tests/interaction.test.jsx'], outfile: '.test-build/interactions.mjs', bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', logLevel: 'silent', plugins: [{ name: 'pdf-preview-test-boundary', setup(build) {
    // DOM interaction tests inject page images. Actual PDF.js rendering has a
    // separate native-canvas test, since Happy DOM has no canvas renderer.
    build.onResolve({ filter: /\.\/pdfPreview\.js$/ }, () => ({ path: 'pdf-preview-test', namespace: 'preview-test' }));
    build.onLoad({ filter: /.*/, namespace: 'preview-test' }, () => ({ contents: 'export async function readPdfPreview() { throw new Error("Inject a preview loader in the DOM test."); } export function openBrowserPdf() {throw new Error("Use the native canvas test.");} export function pdfFileBytes() {throw new Error("Use the native canvas test.");}', loader: 'js' }));
  } }] });
  await import('../.test-build/interactions.mjs');
} finally { await window.happyDOM.close(); await rm(buildDirectory, { recursive: true, force: true }); }
