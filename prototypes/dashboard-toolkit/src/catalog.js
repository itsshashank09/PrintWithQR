// Static tool configuration. Account, usage and file data come from props.
export const toolGroups = [
  { id: 'convert', title: 'Convert', description: 'Convert between PDF, Office, images and more.', icon: 'convert', tools: [
    ['pdf-word', 'PDF to Word\n(DOCX)', 'word', 'blue', '.pdf', 'DOCX'],
    ['word-pdf', 'Word to PDF', 'document', 'sky', '.doc,.docx', 'PDF'],
    ['pdf-excel', 'PDF to Excel', 'excel', 'green', '.pdf', 'XLSX'],
    ['excel-pdf', 'Excel to PDF', 'document', 'green', '.xls,.xlsx', 'PDF'],
    ['pdf-powerpoint', 'PDF to PowerPoint', 'powerpoint', 'orange', '.pdf', 'PPTX'],
    ['powerpoint-pdf', 'PowerPoint to PDF', 'document', 'orange', '.ppt,.pptx', 'PDF'],
    ['pdf-image', 'PDF to Image\n(JPG, PNG)', 'image', 'purple', '.pdf', 'PNG'],
    ['image-pdf', 'Image to PDF', 'document', 'purple', '.jpg,.jpeg,.png,.webp', 'PDF'],
    ['pdf-text', 'PDF to Text\n(TXT)', 'text', 'cyan', '.pdf', 'TXT'],
    ['text-pdf', 'Text to PDF', 'document', 'cyan', '.txt', 'PDF'],
    ['html-pdf', 'HTML to PDF', 'code', 'pink', '.html,.htm', 'PDF'],
    ['pdf-html', 'PDF to HTML', 'document', 'pink', '.pdf', 'HTML'],
  ] },
  { id: 'edit', title: 'Edit & Organize', description: 'Modify, arrange and customize your PDFs.', icon: 'document', tools: [
    ['merge', 'Merge PDF', 'link', 'red', '.pdf', 'PDF'],
    ['split', 'Split PDF', 'scissors', 'red', '.pdf', 'PDF'],
    ['rotate', 'Rotate PDF', 'rotate', 'purple', '.pdf', 'PDF'],
    ['delete-pages', 'Delete / Extract\nPages', 'trash', 'red', '.pdf', 'PDF'],
    ['crop', 'Crop PDF', 'crop', 'purple', '.pdf', 'PDF'],
    ['organize', 'Organize / Reorder\nPages', 'layers', 'violet', '.pdf', 'PDF'],
    ['page-numbers', 'Add Page Numbers', 'hash', 'blue', '.pdf', 'PDF'],
    ['watermark', 'Watermark PDF', 'drop', 'violet', '.pdf', 'PDF'],
    ['flatten', 'Flatten PDF', 'layers', 'sky', '.pdf', 'PDF'],
    ['bates', 'Bates Numbering', 'list', 'blue', '.pdf', 'PDF'],
  ] },
  { id: 'security', title: 'Security', description: 'Protect, unlock and secure your documents.', icon: 'shield', tools: [
    ['protect', 'Protect PDF /\nEncrypt PDF', 'lock', 'green', '.pdf', 'PDF'],
    ['unlock', 'Unlock PDF /\nDecrypt PDF', 'unlock', 'red', '.pdf', 'PDF'],
    ['sign', 'Sign PDF /\nE-Sign PDF', 'pen', 'sky', '.pdf', 'PDF'],
    ['redact', 'Redact PDF', 'hidden', 'red', '.pdf', 'PDF'],
    ['compare', 'Compare PDF', 'files', 'amber', '.pdf', 'PDF'],
    ['repair', 'Repair PDF', 'wrench', 'yellow', '.pdf', 'PDF'],
  ] },
  { id: 'optimize', title: 'Optimization / Advanced', description: 'Optimize file size, quality and advanced processing.', icon: 'bolt', tools: [
    ['compress', 'Compress PDF /\nOptimize PDF', 'compress', 'green', '.pdf', 'PDF'],
    ['ocr', 'OCR PDF\n(Scan to Text)', 'scan', 'cyan', '.pdf,.jpg,.jpeg,.png', 'PDF'],
    ['grayscale', 'Grayscale PDF /\nBlack & White PDF', 'contrast', 'white', '.pdf', 'PDF'],
  ] },
].map(group => ({ ...group, tools: group.tools.map(([id, label, icon, tone, accept, output]) => ({ id, label, icon, tone, accept, output })) }));
export const defaultQuickActionIds = ['merge', 'compress', 'pdf-word', 'image-pdf', 'ocr', 'protect'];
export const deferredTools = new Set(['flatten', 'organize']);
export const shortLabels = { merge: 'Merge PDF', compress: 'Compress PDF', 'pdf-word': 'PDF to Word', 'image-pdf': 'Image to PDF', ocr: 'OCR PDF', protect: 'Protect PDF' };
