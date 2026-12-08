const pages = { key: 'pages', label: 'Pages', type: 'text', initial: 'all', help: 'Use all or a range such as 1-3,5.' };
export const toolOptions = {
  split: [pages, { key: 'splitMode', label: 'Split into', type: 'select', initial: 'each', choices: [['each','One PDF per page'],['selection','One PDF with the selected pages']] }],
  compress: [{ key: 'compression', label: 'Compression method', type: 'select', initial: 'lossless', choices: [['lossless','Lossless optimization'],['strong','Stronger compression (may reduce detail)']] }],
  'pdf-image': [pages, { key: 'format', label: 'Image format', type: 'select', initial: 'png', choices: [['png','PNG'],['jpg','JPG']] }, { key: 'dpi', label: 'Resolution (DPI)', type: 'number', initial: 150, min: 72, max: 300 }],
  rotate: [pages, { key: 'angle', label: 'Rotate clockwise', type: 'select', initial: 90, numeric: true, choices: [[90,'90°'],[180,'180°'],[270,'270°']] }],
  crop: [{ key: 'keepMargin', label: 'Keep original margin (%)', type: 'number', initial: 10, min: 0, max: 100 }],
  protect: [{ key: 'password', label: 'PDF password', type: 'password', initial: '', required: true, minLength: 8, help: 'Use at least eight characters. Keep this password to reopen your PDF.' }],
  unlock: [{ key: 'password', label: 'Current PDF password', type: 'password', initial: '', required: true }],
  sign: [{ key: 'certificatePassword', label: 'Certificate password', type: 'password', initial: '' }],
  ocr: [{ key: 'language', label: 'OCR languages', type: 'select', initial: 'eng', choices: [['eng','English'],['eng+hin','English + Hindi'],['eng+kan','English + Kannada']] }],
  'pdf-excel': [pages, { key: 'tableMode', label: 'Table type', type: 'select', initial: 'lattice', choices: [['lattice','Tables with grid lines'],['stream','Tables without borders']] }],
  watermark: [{ key: 'watermark', label: 'Watermark text', type: 'text', initial: '', required: true, maxLength: 160 }, { key: 'opacity', label: 'Opacity', type: 'number', initial: .3, min: .01, max: 1, step: .05 }],
  redact: [{ key: 'redactText', label: 'Text to permanently remove', type: 'text', initial: '', required: true, maxLength: 160, help: 'All matching text is removed. Image-only scans need region selection, which is not enabled yet.' }],
  bates: [{ key: 'prefix', label: 'Bates prefix', type: 'text', initial: '', maxLength: 40 }, { key: 'start', label: 'Starting number', type: 'number', initial: 1, min: 1, max: 99999999 }],
  'delete-pages': [{ key: 'pageAction', label: 'Action', type: 'select', initial: 'extract', choices: [['extract','Extract selected pages'],['delete','Delete selected pages']] }, { ...pages, initial: '', required: true }],
  organize: [{ ...pages, label: 'Page order', initial: '', required: true, help: 'Enter the new order, for example 3,1,2.' }],
};
export function initialOptions(id) {
  const options = Object.fromEntries((toolOptions[id] || []).map(field => [field.key, field.initial]));
  if (['crop','watermark','page-numbers'].includes(id)) Object.assign(options, { editorPages: 'all', editorPage: 1 });
  if (id === 'crop') options.crop = { left: 0, top: 0, right: 0, bottom: 0 };
  if (id === 'watermark') Object.assign(options, { visualEditor: true, x: 50, y: 50, fontSize: 48, angle: -45 });
  if (id === 'page-numbers') Object.assign(options, { position: 'bc', fontSize: 12, margin: 18, numberFormat: 'page-total' });
  return options;
}
