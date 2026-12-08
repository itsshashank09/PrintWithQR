import React from 'react';
import assert from 'node:assert/strict';
import { render, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { Dashboard } from '../src/Dashboard.jsx';
import { createMockDashboard } from './fixtures/mockData.js';
import { createDashboardData } from '../src/dashboardData.js';
import { App } from '../src/App.jsx';
import { dashboardMetrics } from '../src/metrics.js';
import { formatBytes } from '../src/format.js';

const fixture = () => createMockDashboard();
let passed = 0;
async function check(name, task) { try { await task(); passed++; console.log(`PASS ${name}`); } finally { cleanup(); window.localStorage.clear(); document.documentElement.classList.remove('dark-theme'); } }

await check('served app starts with placeholders and a computed tool count', async () => {
  const view = render(<App />);
  assert.equal(view.queryByText('Shashank'), null);
  assert.equal(view.queryByText('1,240'), null);
  assert(view.getByText('100%'));
  assert.equal(view.container.querySelectorAll('tbody tr').length, 0);
  assert(view.getByText('31'));
  assert(view.getByText('Shop name'));
  assert.equal(view.container.querySelector('.stat-card:nth-child(3) .stat-value').textContent, '0');
  assert.equal(view.container.querySelectorAll('.quick-panel').length, 1);
  const main = view.container.querySelector('main');
  assert([...main.children].indexOf(main.querySelector('.quick-panel')) < [...main.children].indexOf(main.querySelector('.tools-grid')));
  assert(view.getByRole('button', { name: /Printwithqr dashboard/ }).classList.contains('btn-floating-dots'));
});
await check('live-site theme switch persists, reloads and syncs across tabs', async () => {
  let view = render(<Dashboard data={createDashboardData()} />);
  fireEvent.click(view.getByRole('switch', { name: 'Switch to dark mode' }));
  assert(document.documentElement.classList.contains('dark-theme'));
  assert.equal(window.localStorage.getItem('theme'), 'dark');
  cleanup();
  view = render(<Dashboard data={createDashboardData()} />);
  assert.equal(view.getByRole('switch', { name: 'Switch to light mode' }).getAttribute('aria-checked'), 'true');
  window.localStorage.setItem('theme', 'light');
  fireEvent(window, new window.StorageEvent('storage', { key: 'theme', newValue: 'light' }));
  assert.equal(view.getByRole('switch', { name: 'Switch to dark mode' }).getAttribute('aria-checked'), 'false');
  assert.equal(document.documentElement.classList.contains('dark-theme'), false);
});
await check('activity metrics, shop name and file sizes follow new data', async () => {
  const now = Date.now();
  const data = createDashboardData();
  const view = render(<Dashboard demo data={data} />);
  const updated = { ...data, user: { displayName: 'Connected shop' }, settings: undefined,
    recentFiles: [{ id: 'dynamic-file', name: 'actual-selection.pdf', bytes: 3456, processedAt: now - 60000, toolLabel: 'Rotate PDF', status: 'Completed' }] };
  view.rerender(<Dashboard data={updated} />);
  await waitFor(() => assert(view.getByText('Connected shop')));
  assert(view.getByText('3.5 KB'));
  assert.equal(view.container.querySelector('.stat-card:nth-child(3) .stat-value').textContent, '1');
  const metrics = dashboardMetrics({ tools: [{ id: 'one' }], files: [updated.recentFiles[0], { processedAt: now - 90000000 }], now });
  assert.equal(metrics.totalTools, 1); assert.equal(metrics.recentFileCount, 1);
  assert.equal(metrics.securityPercent, null);
  assert.equal(formatBytes(undefined), '—'); assert.equal(formatBytes(11), '11 B');
});

await check('prop-driven values and empty state', async () => {
  const data = fixture(); data.user.displayName = 'Example shop'; data.settings.displayName = 'Example shop'; data.summary.popularToday = 87; data.recentFiles = [];
  const view = render(<Dashboard demo data={data} />);
  assert(view.getByText('Example shop')); assert(view.getByText('87')); assert(view.getByText('No files yet. Choose a tool to get started.'));
  assert.equal(view.container.querySelectorAll('.tool-group').length, 4);
  assert.equal(view.container.querySelectorAll('.tool-group .tool-button').length, 31);
  assert.equal(view.container.querySelectorAll('a[href]').length, 0);
});
await check('settings saves name, compact layout and notifications', async () => {
  const view = render(<Dashboard demo data={fixture()} />);
  fireEvent.click(view.getByRole('button', { name: 'Settings' }));
  fireEvent.change(view.getByLabelText('Display name'), { target: { value: 'Updated shop' } });
  fireEvent.click(view.getByRole('switch', { name: /Compact tool cards/ }));
  fireEvent.click(view.getByRole('button', { name: /Save changes/ }));
  await waitFor(() => assert(view.getByText('Updated shop')));
  assert(view.container.querySelector('.dashboard-shell.compact'));
  assert(view.getByRole('dialog'));
  fireEvent.click(view.getByRole('button', { name: 'Close dialog' }));
});
await check('tool search, selection and wrong-extension validation', async () => {
  const view = render(<Dashboard demo data={fixture()} />);
  fireEvent.click(view.getByRole('button', { name: /View all tools/ }));
  fireEvent.change(view.getByRole('textbox', { name: 'Search tools' }), { target: { value: 'Rotate' } });
  const dialog = view.getByRole('dialog');
  assert.equal(dialog.querySelectorAll('.tool-button').length, 1);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Rotate PDF' }));
  fireEvent.change(view.getByLabelText('Choose files'), { target: { files: [new File(['not PDF'], 'wrong.txt', { type: 'text/plain' })] } });
  assert(view.getByRole('alert').textContent.includes('Choose .pdf'));
  assert(view.getByRole('button', { name: /Run demo/ }).disabled);
});
await check('file selection, demo processing, receipt and counter update', async () => {
  const view = render(<Dashboard demo data={fixture()} />);
  fireEvent.click(view.getAllByRole('button', { name: /Compress PDF/ })[0]);
  assert.equal(view.queryByLabelText('Output quality'), null);
  assert(view.getByText(/does not convert or upload/));
  fireEvent.change(view.getByLabelText('Choose files'), { target: { files: [new File(['synthetic'], 'test-example.pdf', { type: 'application/pdf' })] } });
  fireEvent.click(view.getByRole('button', { name: /Run demo/ }));
  assert(view.getByRole('button', { name: /Running demo/ }).disabled);
  await waitFor(() => assert(view.getByText('Demo workflow complete')), { timeout: 2500 });
  fireEvent.click(view.getByRole('button', { name: 'Close dialog' }));
  assert(view.getByText('test-example.pdf')); assert(view.getByText('Demo complete')); assert(view.getByText('13'));
  fireEvent.click(view.getByRole('button', { name: 'Options for test-example.pdf' }));
  assert(view.getByText('Sample record. No processed document is stored in this preview.'));
});
await check('cancel stops demo completion and prevents orphan results', async () => {
  const view = render(<Dashboard demo data={fixture()} />);
  fireEvent.click(view.getAllByRole('button', { name: /Merge PDF/ })[0]);
  fireEvent.change(view.getByLabelText('Choose files'), { target: { files: [new File(['synthetic'], 'cancel-example.pdf'), new File(['synthetic'], 'cancel-second.pdf')] } });
  fireEvent.click(view.getByRole('button', { name: /Run demo/ }));
  fireEvent.click(view.getByRole('button', { name: 'Close dialog' }));
  await new Promise(resolve => setTimeout(resolve, 1300));
  assert.equal(view.queryByText('cancel-example.pdf'), null);
  assert(view.getByText('12'));
});
await check('recent-file search and logout stay in-page', async () => {
  const view = render(<Dashboard demo data={fixture()} />);
  fireEvent.click(view.getByRole('button', { name: 'View all', exact: true }));
  fireEvent.change(view.getByRole('textbox', { name: 'Search recent files' }), { target: { value: 'invoice' } });
  assert.equal(view.getByRole('dialog').querySelectorAll('tbody tr').length, 1);
  fireEvent.click(view.getByRole('button', { name: 'Close dialog' }));
  fireEvent.click(view.getByRole('button', { name: 'Logout', exact: true }));
  fireEvent.click(view.getByRole('button', { name: 'Preview logout' }));
  await waitFor(() => assert(view.getByText('Demo logout complete. You can keep exploring.')));
});

await check('merge keeps sequential and simultaneous selections in order with removal', async () => {
  let received;
  const view = render(<Dashboard capabilities={{ merge: { available: true } }} onExecute={async request => {
    received = request.files.map(file => file.name);
    return { id: 'merge-test', name: 'result.pdf', bytes: 50, outputs: [{ name: 'result.pdf' }] };
  }} />);
  fireEvent.click(view.getAllByRole('button', { name: /Merge PDF/ })[0]);
  const input = view.getByLabelText('Choose files');
  assert.equal(input.multiple, true);
  const first = new File(['synthetic first'], 'first.pdf');
  const second = new File(['synthetic second'], 'second.pdf');
  const third = new File(['synthetic third'], 'third.pdf');
  fireEvent.change(input, { target: { files: [first] } });
  fireEvent.click(view.getByRole('button', { name: /Process files/ }));
  assert(view.getByRole('alert').textContent.includes('at least two'));
  fireEvent.change(input, { target: { files: [second, third] } });
  assert(view.getByRole('button', { name: /Add more PDFs/ }));
  assert.deepEqual([...view.getByRole('list', { name: 'Selected files' }).querySelectorAll('li > span')].map(node => node.textContent), ['1. first.pdf', '2. second.pdf', '3. third.pdf']);
  fireEvent.click(view.getByRole('button', { name: 'Remove second.pdf' }));
  fireEvent.click(view.getByRole('button', { name: /Process files/ }));
  await waitFor(() => assert.deepEqual(received, ['first.pdf', 'third.pdf']));
  assert(view.getByRole('heading', { name: 'Your file is ready' }));
});

await check('adding files respects combined limits without losing the existing selection', async () => {
  const view = render(<Dashboard capabilities={{ merge: { available: true } }} />);
  fireEvent.click(view.getAllByRole('button', { name: /Merge PDF/ })[0]);
  const input = view.getByLabelText('Choose files');
  fireEvent.change(input, { target: { files: Array.from({ length: 25 }, (_, index) => new File(['synthetic'], `file-${index}.pdf`)) } });
  fireEvent.change(input, { target: { files: [new File(['synthetic extra'], 'extra.pdf')] } });
  assert(view.getByRole('alert').textContent.includes('25 files'));
  assert.equal(view.getByRole('list', { name: 'Selected files' }).children.length, 25);
  fireEvent.click(view.getByRole('button', { name: 'Remove file-0.pdf' }));
  const oversized = new File(['synthetic'], 'too-large.pdf');
  Object.defineProperty(oversized, 'size', { value: 50 * 1024 * 1024 });
  fireEvent.change(input, { target: { files: [oversized] } });
  assert(view.getByRole('alert').textContent.includes('50 MB'));
  assert.equal(view.getByRole('list', { name: 'Selected files' }).children.length, 24);
});

await check('unavailable tools show Coming soon on cards, search and an upload-free dialog', async () => {
  let executed = false;
  const view = render(<Dashboard capabilities={{ ocr: { available: false }, 'word-pdf': { available: false } }} onExecute={() => { executed = true; }} />);
  assert.equal(view.container.querySelectorAll('.tool-group .coming-soon-badge').length, 4);
  fireEvent.click(view.getByRole('button', { name: /View all tools/ }));
  const picker = view.getByRole('dialog');
  assert(within(picker).getByRole('button', { name: /OCR PDF.*Coming soon!!/s }));
  fireEvent.click(within(picker).getByRole('button', { name: /OCR PDF.*Coming soon!!/s }));
  assert(view.getByRole('heading', { name: 'Coming soon!!' }));
  assert.equal(view.queryByLabelText('Choose files'), null);
  assert.equal(view.queryByRole('button', { name: /Process files/ }), null);
  assert.equal(executed, false);
});

for (const resultBytes of [500, 1200]) await check(`compression explains behavior and displays actual sizes (${resultBytes} bytes)`, async () => {
  const view = render(<Dashboard capabilities={{ compress: { available: true, features: { strongCompression: false } } }} onExecute={async () => ({ id: 'compress-test', name: 'result.pdf', bytes: resultBytes, outputs: [{ name: 'result.pdf' }] })} />);
  fireEvent.click(view.getAllByRole('button', { name: /Compress PDF/ })[0]);
  assert(view.getByText(/without reducing image quality/));
  assert(view.getByRole('option', { name: /Stronger compression.*Coming soon!!/ }).disabled);
  fireEvent.change(view.getByLabelText('Choose files'), { target: { files: [new File(['a'.repeat(1000)], 'synthetic.pdf')] } });
  fireEvent.click(view.getByRole('button', { name: /Process files/ }));
  await waitFor(() => assert(view.getByRole('heading', { name: 'Your file is ready' })));
  const result = view.container.querySelector('.compression-result');
  assert(within(result).getByText('1.0 KB'));
  assert(within(result).getByText(formatBytes(resultBytes)));
  assert(within(result).getByText(resultBytes < 1000 ? /50.0% smaller/ : /No size reduction/));
});

await check('image conversion describes full-image A4 layout and keeps added images', async () => {
  const view = render(<Dashboard capabilities={{ 'image-pdf': { available: true } }} />);
  fireEvent.click(view.getAllByRole('button', { name: 'Image to PDF' })[0]);
  assert(view.getByText(/Each image becomes one A4 page/));
  const input = view.getByLabelText('Choose files');
  fireEvent.change(input, { target: { files: [new File(['image one'], 'portrait.png')] } });
  fireEvent.change(input, { target: { files: [new File(['image two'], 'landscape.jpg')] } });
  assert.equal(view.getByRole('list', { name: 'Selected files' }).children.length, 2);
  assert(view.getByRole('button', { name: /Add more images/ }));
});
const syntheticPreview = async () => ({ count: 3, page: async () => ({ width:600,height:800,image:'data:image/png;base64,iVBORw0KGgo=' }), destroy() {} });

await check('dialogs ignore backdrop and Escape and close only with X', async () => {
  const view = render(<Dashboard demo />);
  fireEvent.click(view.getAllByRole('button', { name: /Merge PDF/ })[0]);
  const dialog = view.getByRole('dialog');
  fireEvent.click(dialog);
  const cancel = new Event('cancel', { cancelable: true });
  fireEvent(dialog, cancel);
  assert.equal(cancel.defaultPrevented, true);
  assert(view.getByRole('dialog'));
  assert.equal(view.queryByRole('button', { name:'Cancel',exact:true }),null);
  fireEvent.click(view.getByRole('button', { name:'Close dialog' }));
  assert.equal(view.queryByRole('dialog'),null);
});

await check('Flatten and Organize stay coming soon even with installed engines', async () => {
  const view = render(<Dashboard capabilities={{ flatten:{available:true},organize:{available:true} }} />);
  for (const label of [/Flatten PDF.*Coming soon!!/s,/Organize.*Coming soon!!/s]) {
    fireEvent.click(view.getByRole('button',{name:label}));
    assert(view.getByRole('heading',{name:'Coming soon!!'}));
    assert.equal(view.queryByLabelText('Choose files'),null);
    fireEvent.click(view.getByRole('button',{name:'Close dialog'}));
  }
});

await check('split editor previews pages, plans ranges and downloads individual outputs', async () => {
  let submitted,downloaded;
  const view = render(<Dashboard capabilities={{split:{available:true}}} previewLoader={syntheticPreview} onExecute={async request => {submitted=request.options;return {id:'split-editor',name:'part-001.pdf',bytes:42,outputs:[{index:0,name:'part-001.pdf',bytes:21},{index:1,name:'part-002.pdf',bytes:21}]};}} onFileAction={async (_action,_file,index)=>{downloaded=index;}} />);
  fireEvent.click(view.getByRole('button',{name:'Split PDF'}));
  fireEvent.change(view.getByLabelText('Choose files'),{target:{files:[new File(['synthetic'],'source.pdf')]}});
  await waitFor(()=>assert(view.getByAltText('Preview of page 1')));
  assert(view.getByText('3 PDFs will be created'));
  fireEvent.click(view.getByRole('button',{name:'Page 2',exact:true}));
  assert(view.getByText('2 PDFs will be created'));
  await waitFor(()=>assert(view.getByAltText('Preview of page 2')));
  fireEvent.click(view.getByRole('button',{name:'Clear selection'}));
  fireEvent.click(view.getByRole('button',{name:/Process files/}));
  assert.equal(submitted,undefined);
  assert(view.getByRole('alert').textContent.includes('at least one'));
  fireEvent.change(view.getByLabelText('Split into'),{target:{value:'ranges'}});
  fireEvent.change(view.getByLabelText(/Ranges \(each comma/),{target:{value:'1-2,3'}});
  assert(view.getByText('PDF 1: pages 1, 2'));
  fireEvent.click(view.getByRole('button',{name:/Process files/}));
  await waitFor(()=>assert.equal(submitted.splitMode,'ranges'));
  assert.equal(submitted.pages,'1-2,3');
  fireEvent.click(view.getByRole('button',{name:'Download PDF 2'}));
  await waitFor(()=>assert.equal(downloaded,1));
});

for (const [id,label] of [['crop','Crop PDF'],['watermark','Watermark PDF'],['page-numbers','Add Page Numbers']]) await check(`${label} editor controls reach the processor`, async () => {
  let submitted;
  const view = render(<Dashboard capabilities={{[id]:{available:true}}} previewLoader={syntheticPreview} onExecute={async request=>{submitted=request.options;return {id:`${id}-editor`,name:'result.pdf',bytes:20,outputs:[{index:0,name:'result.pdf',bytes:20}]};}} />);
  fireEvent.click(view.getByRole('button',{name:label}));
  fireEvent.change(view.getByLabelText('Choose files'),{target:{files:[new File(['synthetic'],'source.pdf')]}});
  await waitFor(()=>assert(view.getByAltText('Preview of page 1')));
  fireEvent.change(view.getByLabelText('Apply to'),{target:{value:'current'}});
  fireEvent.click(view.getByRole('button',{name:'Next preview page'}));
  await waitFor(()=>assert(view.getByAltText('Preview of page 2')));
  if (id==='crop') {
    fireEvent.change(view.getByLabelText('Left trim (%)'),{target:{value:'12'}});
    assert(view.getByText(/Keeping 88.0% width/));
    const frame=view.container.querySelector('.pdf-page-frame');
    frame.getBoundingClientRect=()=>({left:0,top:0,width:600,height:800});
    fireEvent(frame,new window.MouseEvent('pointerdown',{bubbles:true,button:0,clientX:60,clientY:80}));
    fireEvent(frame,new window.MouseEvent('pointermove',{bubbles:true,clientX:480,clientY:600}));
    fireEvent(frame,new window.MouseEvent('pointerup',{bubbles:true}));
    assert(view.getByText(/Keeping 70.0% width × 65.0% height/));
  }
  if (id==='watermark') {
    fireEvent.change(view.getByLabelText('Watermark text'),{target:{value:'REVIEW'}});
    fireEvent.change(view.getByLabelText('Horizontal position (%)'),{target:{value:'30'}});
    fireEvent.change(view.getByLabelText('Rotation (degrees)'),{target:{value:'0'}});
    assert(view.container.querySelector('.editor-text-overlay text').textContent==='REVIEW');
  }
  if (id==='page-numbers') {
    fireEvent.change(view.getByLabelText('Position'),{target:{value:'tr'}});
    fireEvent.change(view.getByLabelText('Number format'),{target:{value:'fraction'}});
    assert(view.container.querySelector('.editor-text-overlay text').textContent==='2 / 3');
  }
  fireEvent.click(view.getByRole('button',{name:/Process files/}));
  await waitFor(()=>assert.equal(submitted.editorPage,2));
  assert.equal(submitted.editorPages,'current');
  if(id==='crop') assert(Math.abs(submitted.crop.left-10)<.001);
  if(id==='watermark') assert.equal(submitted.x,30);
  if(id==='page-numbers') assert.equal(submitted.position,'tr');
});

console.log(`${passed} interaction checks passed in an emulated DOM; no browser used.`);
