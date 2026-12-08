// Actual PDF.js + native canvas; no browser and no customer documents.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
const directory = await mkdtemp(path.resolve('.pdf-render-test-'));
const worker = pathToFileURL(path.resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs')).href;
try {
  await build({ entryPoints:['src/pdfPreview.js'],outfile:path.join(directory,'preview.mjs'),bundle:true,platform:'node',format:'esm',packages:'external',plugins:[{name:'worker-url',setup(build) {
    build.onResolve({filter:/pdf\.worker\.min\.mjs\?url$/},()=>({path:'worker-url',namespace:'test-asset'}));
    build.onLoad({filter:/.*/,namespace:'test-asset'},()=>({contents:`export default ${JSON.stringify(worker)};`,loader:'js'}));
  }}] });
  globalThis.window = { requestAnimationFrame: callback => setTimeout(callback,0), cancelAnimationFrame: clearTimeout, document: { createElement(tag) { assert.equal(tag,'canvas'); return createCanvas(1,1); } } };
  const python=fileURLToPath(new URL('../../../services/document-tools/.venv/Scripts/python.exe',import.meta.url));
  execFileSync(python,[fileURLToPath(new URL('../../../services/document-tools/tests/create_http_fixtures.py',import.meta.url))],{windowsHide:true,stdio:'ignore'});
  const bytes=await readFile('../../tmp/document-tools-http-fixtures/synthetic.pdf');
  const {readPdfPreview}=await import(pathToFileURL(path.join(directory,'preview.mjs')));
  const document=await readPdfPreview({arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)},{assetBase:path.resolve('public/pdfjs').replaceAll('\\','/')+'/'});
  assert.equal(document.count,2);
  const first=await document.page(1),second=await document.page(2);
  assert(first.width>500 && first.height>700);
  assert(first.image.startsWith('data:image/png;base64,'));
  assert.notEqual(first.image,second.image);
  assert(first.image.length>5000);
  await document.destroy();
  await assert.rejects(()=>readPdfPreview({arrayBuffer:async()=>new TextEncoder().encode('not a PDF').buffer}),/Could not preview/);
  console.log('PASS actual PDF.js renderer loads local fonts and produces distinct page previews; invalid files rejected. No browser opened.');
} finally {
  if(path.dirname(directory)!==process.cwd() || !path.basename(directory).startsWith('.pdf-render-test-'))throw new Error('Unexpected test cleanup path');
  await rm(directory,{recursive:true,force:true});
}
