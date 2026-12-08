import { PDFDocument } from 'pdf-lib';
import { fail, MAX_BYTES, pageSelection } from './security.js';
import { validateZip } from './archives.js';

// The website and WhatsApp use the same byte validation and page accounting.
export async function validatePrintDocument(bytes, mime, settings = {}, batchIndex = 0) {
  if (!bytes?.length || bytes.length > MAX_BYTES) throw fail(400, 'Document exceeds the file size limit.');
  if (mime === 'application/zip') return { pages: 1, print_type: 'bw', paper_size: 'A4', duplex: 0, print_options: { fileKind: 'zip', pricePending: true, ...await validateZip(bytes), batchIndex } };
  let total;
  if (mime === 'application/pdf') {
    if (Buffer.from(bytes.slice(0, 5)).toString() !== '%PDF-') throw fail(400, 'This document is not a valid PDF.');
    try { total = (await PDFDocument.load(bytes)).getPageCount(); }
    catch { throw fail(400, 'PDF is damaged or password protected. Upload an unlocked PDF.'); }
  } else {
    const png = Buffer.from(bytes.slice(0, 8)).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    if (!((mime === 'image/png' && png) || (mime === 'image/jpeg' && jpeg))) throw fail(400, 'Image format does not match the upload.');
    total = 1;
  }
  const rangeType = settings.rangeType || 'all', rangeCustom = settings.rangeCustom || '';
  const pages = pageSelection(total, rangeType, rangeCustom);
  if (!pages) throw fail(400, 'Select at least one page.');
  if (!['bw','color'].includes(settings.print_type) || !['A4','Letter','16:9'].includes(settings.paper_size)) throw fail(400, 'Invalid print settings.');
  return { pages, print_type: settings.print_type, paper_size: settings.paper_size, duplex: settings.duplex ? 1 : 0, print_options: { rangeType, rangeCustom, documentPages: total, batchIndex } };
}
