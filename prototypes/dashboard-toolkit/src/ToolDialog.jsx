import { useEffect, useRef, useState } from 'react';
import { Icon, IconTile } from './Icons.jsx';
import { Dialog } from './Dialog.jsx';
import { formatBytes } from './format.js';
import { shortLabels } from './catalog.js';
import { PrimaryButton } from './PrimaryButton.jsx';
import { initialOptions, toolOptions } from './toolOptions.js';
import { PdfEditor } from './PdfEditor.jsx';
import { deferredTools } from './catalog.js';
import { editorTools, splitGroups } from './pdfEditorModel.js';

export function ToolDialog({ tool, demo, onExecute, onComplete, onClose, engine, connectionError, onDownload, previewLoader }) {
  const [files, setFiles] = useState([]);
  const [stage, setStage] = useState('select');
  const [error, setError] = useState('');
  const [options, setOptions] = useState(() => initialOptions(tool.id));
  const [certificate, setCertificate] = useState(null);
  const [transfer, setTransfer] = useState(null);
  const [result, setResult] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [editorState, setEditorState] = useState({ ready: false, count: 0 });
  const [selectionVersion, setSelectionVersion] = useState(0);
  const busy = ['uploading', 'queued', 'processing'].includes(stage);
  const ready = demo || engine?.available === true;
  const comingSoon = deferredTools.has(tool.id) || (!demo && engine?.available === false);
  const visualEditor = !demo && editorTools.has(tool.id);
  const device = engine?.location === 'device';
  const fields = ['crop','split'].includes(tool.id) ? [] : toolOptions[tool.id] || [];
  const multiple = ['merge', 'image-pdf', 'compare'].includes(tool.id);
  const input = useRef(null);
  const controller = useRef(null);
  const timer = useRef(null);
  useEffect(() => () => { clearTimeout(timer.current); controller.current?.abort(); }, []);
  const choose = list => {
    setError('');
    const picked = Array.from(list || []);
    if (!picked.length) return;
    if (!multiple && picked.length > 1) { setError('Choose one file for this tool.'); return; }
    const selection = multiple ? [...files, ...picked] : picked;
    const extensions = tool.accept.split(',');
    if (selection.some(file => !extensions.some(ext => file.name.toLowerCase().endsWith(ext)))) { setError(`Choose ${tool.accept.replaceAll(',', ', ')} files for this tool.`); return; }
    if (selection.length > 25 || selection.reduce((sum, file) => sum + file.size, 0) > 50 * 1024 * 1024) { setError('Choose up to 25 files, 50 MB total.'); return; }
    if (tool.id === 'compare' && selection.length > 2) { setError('Choose exactly two PDFs to compare. Remove a file before adding another.'); return; }
    setFiles(selection); setStage('select'); setEditorState({ ready: false, count: 0 });
    setSelectionVersion(previous => previous + 1);
    if (visualEditor) setOptions(initialOptions(tool.id));
  };
  const run = async () => {
    if (!files.length || busy || !ready) return;
    if (tool.id === 'merge' && files.length < 2) { setError('Choose at least two PDFs to merge.'); return; }
    if (tool.id === 'compare' && files.length !== 2) { setError('Choose exactly two PDFs to compare.'); return; }
    if (visualEditor && !editorState.ready) { setError('Wait for the PDF preview to load before processing.'); return; }
    if (tool.id === 'split' && !demo) try { splitGroups(options, editorState.count); } catch (error) { setError(options.pages === 'none' ? 'Choose at least one page.' : error.message); return; }
    const inputFiles = tool.id === 'sign' && !demo ? [...files, ...(certificate ? [certificate] : [])] : files;
    if (tool.id === 'sign' && !demo && !certificate) { setError('Choose your signing certificate.'); return; }
    if (inputFiles.reduce((sum, file) => sum + file.size, 0) > 50 * 1024 * 1024) { setError('Files must total 50 MB or less.'); return; }
    if (fields.some(field => field.required && !String(options[field.key] ?? '').trim())) { setError('Fill in the required options.'); return; }
    if (fields.some(field => field.minLength && String(options[field.key]).length < field.minLength)) { setError('Use a password of at least eight characters.'); return; }
    setError(''); setStage(demo || device ? 'processing' : 'uploading');
    const operation = new AbortController();
    controller.current = operation;
    try {
      let result;
      if (demo) {
        await new Promise(resolve => { timer.current = setTimeout(resolve, 1200); });
        result = { id: crypto.randomUUID(), name: files[0].name, bytes: files.reduce((sum, file) => sum + file.size, 0), status: 'Demo complete' };
      } else {
        if (!onExecute) throw new Error('This tool is not connected yet.');
        result = await onExecute({ toolId: tool.id, files: inputFiles, options, signal: operation.signal, onProgress: progress => { if (controller.current === operation && !operation.signal.aborted) { setTransfer(progress); setStage(progress.phase); } } });
        if (!result?.id || !result?.name) throw new Error('The service did not return a completed file.');
      }
      if (operation.signal.aborted || controller.current !== operation) return;
      onComplete({ ...result, toolId: tool.id, toolLabel: shortLabels[tool.id] || tool.label.replace('\n', ' '), processedAt: Date.now(), icon: 'file', tone: tool.tone });
      setResult(result); setCertificate(null);
      setStage('complete');
    } catch (err) { if (!operation.signal.aborted && controller.current === operation && err.name !== 'AbortError') { setError(demo ? 'Processing could not finish. Please try again.' : err.message || 'Processing failed. Please try again.'); setStage('select'); } }
  };
  if (comingSoon) return <Dialog title={tool.label.replace('\n', ' ')} onClose={onClose}>
    <div className="tool-coming-soon" role="status"><IconTile name={tool.icon} tone={tool.tone} /><h3>Coming soon!!</h3><p>This tool isn’t available yet. You can use the other available tools meanwhile.</p></div>
  </Dialog>;
  const totalInputBytes = files.reduce((sum, file) => sum + file.size, 0);
  const savedBytes = totalInputBytes - (result?.bytes || 0);
  const pickerLabel = tool.id === 'merge' ? files.length ? 'Add more PDFs' : 'Choose PDFs' : tool.id === 'image-pdf' ? files.length ? 'Add more images' : 'Choose images' : files.length && multiple ? 'Add more files' : 'Choose files';
  const download = async index => { setDownloading(true); setError(''); try { await onDownload(result, index); } catch (error) { setError(error.message); } finally { setDownloading(false); } };
  return <Dialog title={tool.label.replace('\n', ' ')} wide={visualEditor && files.length > 0} onClose={onClose}>
    <div className="tool-dialog-intro"><IconTile name={tool.icon} tone={tool.tone} /><p>{demo ? 'Interactive preview. Files stay on your device; this demo does not convert or upload documents.' : device ? 'Files are processed on your device and never uploaded. Results stay in this tab for up to one hour; closing or refreshing clears them.' : `Choose your files to create a ${tool.output} document. Results expire after one hour.`}</p></div>
    {!demo && tool.id === 'compress' && <p className="tool-help">Repackage your PDF structure for easier sharing without reducing image quality. A PDF that is already optimized may not become smaller.</p>}
    {!demo && tool.id === 'image-pdf' && <p className="tool-help">Each image becomes one A4 page (210 × 297 mm), fitted as large as possible without stretching or cropping. Images appear in the order listed.</p>}
    {tool.id === 'merge' && <p className="tool-help">Choose several PDFs together, or add them one at a time. They merge in the order listed below. Compatibility merging is available for PDFs the standard method cannot combine. Review the result before printing; advanced forms and bookmarks may differ.</p>}
    {!ready && <p className="error-message" role="status">{connectionError || engine?.reason || 'This engine is not available on the local processing service yet.'}</p>}
    {stage === 'complete' ? <div className="completion" role="status"><Icon name="check" size={52} /><h3>{demo ? 'Demo workflow complete' : 'Your file is ready'}</h3><p>{demo ? 'A sample result has been added to Recent Files. Your original files have not changed.' : `${result?.outputs?.length || 1} result file(s) ready to download.`}</p>{!demo && tool.id === 'compress' && <div className="compression-result"><dl><div><dt>Original size</dt><dd>{formatBytes(totalInputBytes)}</dd></div><div><dt>New size</dt><dd>{formatBytes(result?.bytes)}</dd></div></dl><p>{savedBytes > 0 ? `Saved ${formatBytes(savedBytes)} · ${(savedBytes / totalInputBytes * 100).toFixed(1)}% smaller` : 'No size reduction. This PDF may already be optimized; you can keep your original.'}</p></div>}{!demo && onDownload && <PrimaryButton disabled={downloading} onClick={() => download()}>{downloading ? 'Downloading…' : result?.outputs?.length > 1 ? 'Download all files' : 'Download result'}<Icon name="download" size={20} /></PrimaryButton>}{!demo && result?.outputs?.length > 1 && <ul className="result-downloads" aria-label="Result files">{result.outputs.map((output, index) => <li key={output.index ?? index}><span>{output.name} · {formatBytes(output.bytes)}</span><button type="button" className="secondary-button" disabled={downloading} onClick={() => download(output.index ?? index)}>Download {tool.id === 'split' ? 'PDF' : 'file'} {index + 1}</button></li>)}</ul>}{error && <p className="error-message" role="alert">{error}</p>}</div> : <>
      <input ref={input} className="sr-only" type="file" accept={tool.accept} multiple={multiple} disabled={busy || !ready} onChange={e => { choose(e.target.files); e.target.value = ''; }} tabIndex={-1} aria-label="Choose files" />
      <button className="file-picker" disabled={busy || !ready} onClick={() => input.current.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!busy && ready) choose(e.dataTransfer.files); }}>
        <Icon name="upload" size={38} /><strong>{pickerLabel}</strong><span>{files.length ? `${files.length} file${files.length === 1 ? '' : 's'} selected · ${formatBytes(totalInputBytes)}${multiple ? '' : ' · Click to change'}` : 'or drop your files here'}</span><small>{multiple ? 'Up to 25 files' : 'One input file'} · 50 MB total</small>
      </button>
      {files.length > 0 && <ul className="selected-files" aria-label="Selected files">{files.map((file, index) => <li key={`${file.name}-${index}`}><Icon name="file" size={18} /><span>{index + 1}. {file.name}</span><small>{formatBytes(file.size)}</small><button type="button" className="icon-button remove-selected-file" disabled={busy} aria-label={`Remove ${file.name}`} onClick={() => { setFiles(previous => previous.filter((_, position) => position !== index)); setError(''); }}><Icon name="close" size={18} /></button></li>)}</ul>}
      {visualEditor && files[0] && <PdfEditor key={selectionVersion} file={files[0]} toolId={tool.id} options={options} onChange={setOptions} disabled={busy} onState={setEditorState} loadPreview={previewLoader} />}{tool.id === 'sign' && !demo && <label className="field">Signing certificate (.p12 / .pfx)<input type="file" accept=".p12,.pfx" disabled={busy} onChange={event => setCertificate(event.target.files?.[0] || null)} /></label>}
      {!demo && tool.id !== 'watermark' && fields.map(field => <label key={field.key} className="field">{field.label}{field.type === 'select' ? <select disabled={busy} value={options[field.key]} onChange={event => setOptions(previous => ({ ...previous, [field.key]: field.numeric ? Number(event.target.value) : event.target.value }))}>{field.choices.map(([value, label]) => <option key={value} value={value} disabled={tool.id === 'compress' && value === 'strong' && !engine?.features?.strongCompression}>{label}{tool.id === 'compress' && value === 'strong' && !engine?.features?.strongCompression ? ' · Coming soon!!' : ''}</option>)}</select> : <input disabled={busy} type={field.type} autoComplete="off" required={field.required} min={field.min} max={field.max} step={field.step} minLength={field.minLength} maxLength={field.maxLength} value={options[field.key]} onChange={event => setOptions(previous => ({ ...previous, [field.key]: field.type === 'number' ? Number(event.target.value) : event.target.value }))} />}{field.help && <small>{field.help}</small>}</label>)}
      {!demo && busy && <div className="tool-upload-progress" role="status"><strong>{device ? 'Processed' : 'Uploaded'}: {transfer?.completed || 0} of {transfer?.total || input.current?.files?.length || files.length} {device ? 'items' : 'files'}</strong><progress aria-label={device ? 'Processing progress' : 'Upload progress'} max={device ? transfer?.total || 1 : transfer?.totalBytes || 1} value={device ? transfer?.completed || 0 : stage === 'uploading' ? transfer?.sent || 0 : undefined} /><span>{stage === 'uploading' ? 'Uploading your files…' : stage === 'queued' ? 'Waiting for the processing engine…' : device ? 'Processing on your device…' : 'Processing your document…'}</span></div>}
      {error && <p className="error-message" role="alert"><Icon name="warning" size={19} />{error}</p>}
      <div className="dialog-actions">{busy && <button className="secondary-button" onClick={() => { clearTimeout(timer.current); controller.current?.abort(); setStage('select'); setTransfer(null); setError('Processing cancelled. Your file selection is still here.'); }}>Cancel processing</button>}<PrimaryButton disabled={!files.length || busy || !ready || (visualEditor && !editorState.ready)} onClick={run}>{busy ? <><span className="spinner" />{demo ? 'Running demo…' : 'Processing…'}</> : <>{demo ? 'Run demo' : 'Process files'}<Icon name="arrow" size={20} /></>}</PrimaryButton></div>
    </>}
  </Dialog>;
}
