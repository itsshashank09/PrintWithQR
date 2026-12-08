import { useEffect, useRef, useState } from 'react';
import { clamp, cropFromPoints, defaultCrop, numberText, selectedPages, splitGroups } from './pdfEditorModel.js';

const positions = [['tl','Top left'],['tc','Top center'],['tr','Top right'],['bl','Bottom left'],['bc','Bottom center'],['br','Bottom right']];
const defaultLoader = async file => (await import('./pdfPreview.js')).readPdfPreview(file);

export function PdfEditor({ file, toolId, options, onChange, disabled, onState, loadPreview = defaultLoader }) {
  const [document, setDocument] = useState(null);
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const drag = useRef(null);
  const frame = useRef(null);
  useEffect(() => {
    let cancelled = false, opened;
    setDocument(null); setPreview(null); setError(''); setPage(1); onState({ ready: false, count: 0 });
    loadPreview(file).then(value => {
      opened = value;
      if (cancelled) { value.destroy(); return; }
      setDocument(value);
    }).catch(error => { if (!cancelled) { setError(error.message); onState({ ready: false, count: 0 }); } });
    return () => { cancelled = true; opened?.destroy(); };
  }, [file, loadPreview, onState]);
  useEffect(() => {
    if (!document) return;
    let cancelled = false;
    setPreview(null);
    onState({ ready: false, count: document.count });
    document.page(page).then(value => { if (!cancelled) { setError(''); setPreview(value); onState({ ready: true, count: document.count }); } }).catch(() => { if (!cancelled) { setError('This page could not be rendered. Try Repair PDF.'); onState({ ready: false, count: document.count }); } });
    return () => { cancelled = true; };
  }, [document, page, onState]);

  const patch = value => onChange(previous => ({ ...previous, ...value }));
  const crop = options.crop || defaultCrop;
  let groups = [], selection = [], selectionError = '';
  if (document && toolId === 'split') try { groups = splitGroups(options, document.count); selection = groups.flat(); } catch (error) { selectionError = error.message; }
  const selected = options.editorPages === 'current' ? page : 'all';
  const scope = <label className="field">Apply to<select value={options.editorPages || 'all'} disabled={disabled} onChange={event => patch({ editorPages: event.target.value, editorPage: page })}><option value="all">All pages</option><option value="current">Only the page shown</option></select></label>;
  const point = event => { const rect = frame.current.getBoundingClientRect(); return { x: clamp((event.clientX - rect.left) / rect.width, 0, 1), y: clamp((event.clientY - rect.top) / rect.height, 0, 1) }; };
  const pointerDown = event => {
    if (disabled || !preview || toolId === 'split' || toolId === 'page-numbers' || event.button !== 0) return;
    event.preventDefault(); event.currentTarget.setPointerCapture?.(event.pointerId); drag.current = { start: point(event), moved: false };
    if (toolId === 'watermark') patch({ x: point(event).x * 100, y: point(event).y * 100 });
  };
  const pointerMove = event => {
    if (!drag.current || disabled) return;
    const end = point(event); drag.current.moved = true;
    if (toolId === 'crop') { const next = cropFromPoints(drag.current.start, end); if (next) patch({ crop: next }); }
    if (toolId === 'watermark') patch({ x: end.x * 100, y: end.y * 100 });
  };
  const navigate = next => { setPage(next); if (options.editorPages === 'current') patch({ editorPage: next }); };
  const togglePage = number => {
    let current; try { current = selectedPages(options.pages, document.count); } catch { current = []; }
    const next = current.includes(number) ? current.filter(item => item !== number) : [...current, number].sort((a,b) => a-b);
    // Keep empty selection distinct from the API's legacy empty=all convention.
    patch({ pages: next.length ? next.join(',') : 'none' }); navigate(number);
  };
  const width = preview?.width || 595, height = preview?.height || 842;
  const format = options.numberFormat || 'page-total';
  const position = options.position || 'bc', margin = Number(options.margin ?? 18), size = Number(options.fontSize ?? 12);
  const numberX = position.endsWith('l') ? margin : position.endsWith('r') ? width - margin : width / 2;
  const numberY = position.startsWith('t') ? margin + size * .72 : height - margin - size * .2;
  return <section className="pdf-editor" aria-label={`${toolId === 'split' ? 'Split' : toolId === 'crop' ? 'Crop' : toolId === 'watermark' ? 'Watermark' : 'Page numbers'} editor`}>
    <div className="editor-title"><h3>Document editor</h3><span>{document ? `${document.count} pages` : 'Reading PDF…'}</span></div>
    <p className="editor-hint">{toolId === 'crop' ? 'Drag a rectangle over the area to keep, or adjust the edges below.' : toolId === 'watermark' ? 'Click or drag on the page to position your watermark. Adjust its appearance below.' : toolId === 'page-numbers' ? 'Choose the position and size. Preview any page before saving.' : 'Select the pages you want, then choose how to split them. Nothing changes until you process the file.'}</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    {document && <div className="editor-layout"><div className="editor-preview-column">
      <div className="editor-toolbar"><button type="button" className="secondary-button" disabled={disabled || page === 1} onClick={() => navigate(page - 1)} aria-label="Previous preview page">←</button><label>Page <select aria-label="Preview page" disabled={disabled} value={page} onChange={event => navigate(Number(event.target.value))}>{Array.from({ length: document.count }, (_,index) => <option key={index} value={index+1}>{index+1}</option>)}</select> of {document.count}</label><button type="button" className="secondary-button" disabled={disabled || page === document.count} onClick={() => navigate(page + 1)} aria-label="Next preview page">→</button></div>
      <div className="pdf-page-surround"><div ref={frame} className={`pdf-page-frame ${['crop','watermark'].includes(toolId) ? 'editable-frame' : ''}`} style={{ aspectRatio: `${width}/${height}` }} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        {preview ? <img src={preview.image} alt={`Preview of page ${page}`} draggable="false" /> : <span className="page-rendering" role="status">Rendering page…</span>}
        {preview && toolId === 'crop' && <div className="crop-selection" style={{ left: `${crop.left}%`, top: `${crop.top}%`, right: `${crop.right}%`, bottom: `${crop.bottom}%` }}><span>Keep this area</span></div>}
        {preview && ['watermark','page-numbers'].includes(toolId) && <svg className="editor-text-overlay" viewBox={`0 0 ${width} ${height}`} aria-label="Placement preview"><text x={toolId === 'watermark' ? width * (options.x ?? 50)/100 : numberX} y={toolId === 'watermark' ? height * (options.y ?? 50)/100 : numberY} fontFamily="Helvetica, Arial, sans-serif" fontSize={toolId === 'watermark' ? options.fontSize ?? 48 : size} textAnchor={toolId === 'watermark' ? 'middle' : position.endsWith('l') ? 'start' : position.endsWith('r') ? 'end' : 'middle'} fill={toolId === 'watermark' ? '#666666' : '#000000'} opacity={toolId === 'watermark' ? options.opacity ?? .3 : 1} transform={toolId === 'watermark' ? `rotate(${options.angle ?? -45} ${width*(options.x??50)/100} ${height*(options.y??50)/100})` : undefined} dominantBaseline={toolId === 'watermark' ? 'central' : 'auto'}>{toolId === 'watermark' ? options.watermark || 'Your watermark' : numberText(format, page, document.count)}</text></svg>}
      </div></div></div><div className="editor-controls">
      {toolId === 'split' ? <>
        <div className="editor-selection-actions"><button type="button" className="text-button" disabled={disabled} onClick={() => patch({ pages: 'all' })}>Select all pages</button><button type="button" className="text-button" disabled={disabled} onClick={() => patch({ pages: 'none' })}>Clear selection</button></div>
        <div className="split-page-list" aria-label="Select PDF pages">{Array.from({ length: document.count }, (_, index) => <button type="button" key={index} disabled={disabled} className={selection.includes(index+1) ? 'selected' : ''} aria-pressed={selection.includes(index+1)} onClick={() => togglePage(index+1)}>Page {index+1}</button>)}</div>
        <label className="field">Split into<select disabled={disabled} value={options.splitMode || 'each'} onChange={event => patch({ splitMode: event.target.value })}><option value="each">One PDF per selected page</option><option value="selection">One PDF containing selected pages</option><option value="ranges">One PDF per range below</option></select></label>
        <label className="field">{options.splitMode === 'ranges' ? 'Ranges (each comma starts a new PDF)' : 'Selected pages'}<input disabled={disabled} value={options.pages || ''} onChange={event => patch({ pages: event.target.value })} placeholder="1-3,5" /><small>{options.splitMode === 'ranges' ? 'For example 1-3,4-6 creates two PDFs. Use the field to group pages.' : 'Use all, individual numbers or ranges, for example 1-3,5.'}</small></label>
        <div className="split-result-plan" role="status">{selectionError ? <span>{options.pages === 'none' ? 'Choose at least one page.' : selectionError}</span> : <><strong>{groups.length} PDF{groups.length === 1 ? '' : 's'} will be created</strong><ol>{groups.map((group,index) => <li key={index}>PDF {index+1}: {group.length === 1 ? 'page' : 'pages'} {group.join(', ')}</li>)}</ol></>}</div>
      </> : <>
        {scope}
        {toolId === 'crop' && <><div className="editor-edge-fields">{['top','right','bottom','left'].map(edge => <label className="field" key={edge}>{edge[0].toUpperCase()+edge.slice(1)} trim (%)<input type="number" min="0" max="95" step=".5" disabled={disabled} value={Number(crop[edge].toFixed(1))} onChange={event => { const value = Number(event.target.value), opposite = { top:'bottom',bottom:'top',left:'right',right:'left' }[edge]; patch({ crop: { ...crop, [edge]: clamp(value, 0, 98 - crop[opposite]) } }); }} /></label>)}</div><p className="editor-hint" role="status">Keeping {(100-crop.left-crop.right).toFixed(1)}% width × {(100-crop.top-crop.bottom).toFixed(1)}% height. Cropping hides edges; it does not securely remove their contents.</p><button type="button" className="secondary-button" disabled={disabled} onClick={() => patch({ crop: { ...defaultCrop } })}>Reset crop</button></>}
        {toolId === 'watermark' && <><label className="field">Watermark text<input maxLength={160} required disabled={disabled} value={options.watermark || ''} onChange={event => patch({ watermark: event.target.value })} /></label><label className="field">Opacity<input type="number" min=".01" max="1" step=".05" disabled={disabled} value={options.opacity ?? .3} onChange={event => patch({ opacity: clamp(Number(event.target.value),.01,1) })} /></label><div className="editor-edge-fields">{[['x','Horizontal position (%)',50,0,100],['y','Vertical position (%)',50,0,100],['fontSize','Text size (pt)',48,8,120],['angle','Rotation (degrees)',-45,-180,180]].map(([key,label,initial,min,max]) => <label className="field" key={key}>{label}<input type="number" disabled={disabled} min={min} max={max} value={options[key] ?? initial} onChange={event => patch({ [key]: clamp(Number(event.target.value),min,max) })} /></label>)}</div></>}
        {toolId === 'page-numbers' && <><label className="field">Position<select value={position} disabled={disabled} onChange={event => patch({ position: event.target.value })}>{positions.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="field">Number format<select value={format} disabled={disabled} onChange={event => patch({ numberFormat: event.target.value })}><option value="page-total">Page 1 of 3</option><option value="number">1</option><option value="fraction">1 / 3</option></select></label><div className="editor-edge-fields"><label className="field">Text size (pt)<input type="number" min="8" max="48" disabled={disabled} value={size} onChange={event => patch({ fontSize: clamp(Number(event.target.value),8,48) })} /></label><label className="field">Edge spacing (pt)<input type="number" min="0" max="100" disabled={disabled} value={margin} onChange={event => patch({ margin: clamp(Number(event.target.value),0,100) })} /></label></div></>}
        <p className="editor-hint">{selected === 'all' ? 'These settings apply to every page. Check other pages using the controls above.' : `Only page ${selected} will change.`} Layout preview; check the downloaded PDF before printing.</p>
      </>}
    </div></div>}
  </section>;
}
