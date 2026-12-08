// Real HTTP + engine test in an emulated DOM; no browser or customer documents.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Window } from 'happy-dom';
import FetchRequestHeaderUtility from '../node_modules/happy-dom/lib/fetch/utilities/FetchRequestHeaderUtility.js';
const window = new Window({ url: 'http://127.0.0.1:4173' });
const native = { fetch: globalThis.fetch, XMLHttpRequest: globalThis.XMLHttpRequest, document: globalThis.document };
// Emulate the browser's Origin header on unsafe same-origin methods. Happy DOM
// currently strips the caller's Origin and only adds its own on CORS requests.
const originalHeaders = FetchRequestHeaderUtility.getRequestHeaders;
FetchRequestHeaderUtility.getRequestHeaders = options => {
  const headers = originalHeaders.call(FetchRequestHeaderUtility, options);
  if (!['GET', 'HEAD'].includes(options.request.method)) headers.Origin = options.window.location.origin;
  return headers;
};
globalThis.fetch = window.fetch.bind(window);
globalThis.XMLHttpRequest = window.XMLHttpRequest;
globalThis.document = window.document;
const downloads = [];
const blobURLs = new Map();
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
URL.createObjectURL = blob => { const url = `blob:local-test-${blobURLs.size}`; blobURLs.set(url, blob); return url; };
URL.revokeObjectURL = url => blobURLs.delete(url);
window.HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download, blob: blobURLs.get(this.href) }); };
// Keep the production 60-second revoke timers from holding this test process open.
const nativeTimeout = globalThis.setTimeout;
globalThis.setTimeout = (callback, delay, ...args) => { const timer = nativeTimeout(callback, delay, ...args); if (delay === 60000) timer.unref(); return timer; };
let record;
let removeRecord;
const processorPython = fileURLToPath(new URL('../../../services/document-tools/.venv/Scripts/python.exe', import.meta.url));
execFileSync(processorPython, [fileURLToPath(new URL('../../../services/document-tools/tests/create_http_fixtures.py', import.meta.url))], { windowsHide: true, stdio: 'ignore' });
try {
  const { connectTools, executeTool, downloadToolResult, deleteToolResult } = await import('../src/toolsClient.js');
  removeRecord = deleteToolResult;
  const capabilities = await connectTools(new AbortController().signal);
  assert.equal(capabilities.tools.split.available, true);
  const data = await readFile('../../tmp/document-tools-http-fixtures/synthetic.pdf');
  const file = new window.File([data], 'synthetic.pdf', { type: 'application/pdf' });
  const progress = [];
  record = await executeTool({ toolId: 'split', files: [file], options: { pages: '2', splitMode: 'selection' }, signal: new AbortController().signal, onProgress: value => progress.push(value) });
  assert.equal(record.status, 'Completed');
  assert.equal(record.outputs.length, 1);
  assert(progress.some(value => value.phase === 'uploading' && value.completed === 1 && value.sent === file.size));
  await downloadToolResult(record);
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].name, 'part-001.pdf');
  const output = Buffer.from(await downloads[0].blob.arrayBuffer());
  assert(output.subarray(0, 5).equals(Buffer.from('%PDF-')));
  // Independent parser checks the selected content, not just the extension.
  const { PDFDocument } = await import('pdf-lib');
  assert.equal((await PDFDocument.load(output)).getPageCount(), 1);
  await deleteToolResult(record);
  await assert.rejects(() => downloadToolResult(record), /expired/);
  record = await executeTool({ toolId: 'merge', files: [file, new window.File([data], 'second.pdf', { type: 'application/pdf' })], options: {}, signal: new AbortController().signal });
  await downloadToolResult(record);
  const merged = Buffer.from(await downloads.at(-1).blob.arrayBuffer());
  assert.equal((await PDFDocument.load(merged)).getPageCount(), 4);
  await deleteToolResult(record);
  const compatibleData = await readFile('../../tmp/document-tools-http-fixtures/compatibility.pdf');
  record = await executeTool({ toolId: 'merge', files: [file, new window.File([compatibleData], 'compatibility.pdf', { type: 'application/pdf' })], options: {}, signal: new AbortController().signal });
  await downloadToolResult(record);
  const recovered = Buffer.from(await downloads.at(-1).blob.arrayBuffer());
  assert.equal((await PDFDocument.load(recovered)).getPageCount(), 4);
  await deleteToolResult(record);
  const unsupportedData = await readFile('../../tmp/document-tools-http-fixtures/unsupported.pdf');
  record = await executeTool({ toolId: 'merge', files: [file, new window.File([unsupportedData], 'unsupported.pdf', { type: 'application/pdf' })], options: {}, signal: new AbortController().signal });
  await downloadToolResult(record);
  const alternateMerge = Buffer.from(await downloads.at(-1).blob.arrayBuffer());
  assert.equal((await PDFDocument.load(alternateMerge)).getPageCount(), 4);
  await deleteToolResult(record);
  const images = await Promise.all(['portrait.png', 'landscape.jpg'].map(async name => new window.File([await readFile('../../tmp/document-tools-http-fixtures/' + name)], name, { type: name.endsWith('png') ? 'image/png' : 'image/jpeg' })));
  record = await executeTool({ toolId: 'image-pdf', files: images, options: {}, signal: new AbortController().signal });
  await downloadToolResult(record);
  const converted = Buffer.from(await downloads.at(-1).blob.arrayBuffer());
  const a4 = await PDFDocument.load(converted);
  assert.equal(a4.getPageCount(), 2);
  for (const page of a4.getPages()) {
    assert(Math.abs(page.getWidth() - 210 * 72/25.4) < .01);
    assert(Math.abs(page.getHeight() - 297 * 72/25.4) < .01);
  }
  await deleteToolResult(record);
  record = await executeTool({ toolId: 'split', files: [file], options: { pages:'1,2', splitMode:'ranges' }, signal:new AbortController().signal });
  assert.equal(record.outputs.length,2);
  const downloadCount = downloads.length;
  await downloadToolResult(record,1);
  assert.equal(downloads.length,downloadCount+1);
  assert.equal(downloads.at(-1).name,'part-002.pdf');
  await assert.rejects(()=>downloadToolResult(record,999),/not available/);
  await deleteToolResult(record);
  for (const [toolId,options] of [
    ['crop',{crop:{left:10,right:20,top:15,bottom:25},editorPages:'current',editorPage:2}],
    ['watermark',{visualEditor:true,watermark:'HTTP REVIEW',x:30,y:40,fontSize:24,opacity:.6,angle:0,editorPages:'current',editorPage:2}],
    ['page-numbers',{position:'tr',numberFormat:'fraction',fontSize:18,margin:24,editorPages:'current',editorPage:2}],
  ]) {
    record = await executeTool({toolId,files:[file],options,signal:new AbortController().signal});
    await downloadToolResult(record,0);
    const resultPdf = await PDFDocument.load(Buffer.from(await downloads.at(-1).blob.arrayBuffer()));
    assert.equal(resultPdf.getPageCount(),2);
    if(toolId==='crop') {
      const [first,second]=resultPdf.getPages();
      assert(Math.abs(second.getCropBox().width/first.getCropBox().width-.7)<.001);
      assert(Math.abs(second.getCropBox().height/first.getCropBox().height-.6)<.001);
    }
    await deleteToolResult(record);
  }
  console.log('PASS live client → Vite proxy → API → isolated Python worker → PDF download → deletion');
  console.log('PASS multiple-PDF merge and multiple-image A4 conversion through the live client');
  console.log('PASS native merge compatibility recovery through upload, worker, download and deletion');
  console.log('PASS qpdf page-copy fallback for a PDF still rejected after normalization');
  console.log('PASS visual crop, watermark, page numbers, range splitting and individual result downloads through the live service');
  console.log('No browser opened; generated synthetic PDF only.');
} finally {
  if (record && removeRecord) await removeRecord(record).catch(() => {});
  URL.createObjectURL = originalCreate; URL.revokeObjectURL = originalRevoke;
  FetchRequestHeaderUtility.getRequestHeaders = originalHeaders;
  globalThis.setTimeout = nativeTimeout;
  Object.assign(globalThis, native);
  await window.happyDOM.close();
}
