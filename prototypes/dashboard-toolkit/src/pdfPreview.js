import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
GlobalWorkerOptions.workerSrc = workerUrl;

export const pdfAssetBase = `${import.meta.env?.BASE_URL || '/'}pdfjs/`;
export async function pdfFileBytes(file) {
  const bytes = file.arrayBuffer ? await file.arrayBuffer() : await new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('Could not read this file.')); reader.readAsArrayBuffer(file);
  });
  return bytes;
}
export function openBrowserPdf(bytes,assetBase=pdfAssetBase) {
  return getDocument({ data: new Uint8Array(bytes), cMapUrl: `${assetBase}cmaps/`, cMapPacked: true, standardFontDataUrl: `${assetBase}standard_fonts/`, wasmUrl: `${assetBase}wasm/` });
}
export async function readPdfPreview(file, { assetBase = pdfAssetBase } = {}) {
  const bytes=await pdfFileBytes(file);
  const loading = openBrowserPdf(bytes,assetBase);
  try {
    const document = await loading.promise;
    if (document.numPages < 1 || document.numPages > 300) throw new Error('Choose a PDF with 1–300 pages.');
    return {
      count: document.numPages,
      async page(number) {
        const page = await document.getPage(number);
        const original = page.getViewport({ scale: 1 });
        if (original.width <= 0 || original.height <= 0) throw new Error('This page has invalid dimensions.');
        const scale = Math.min(1.5, 1000 / Math.max(original.width, original.height));
        const viewport = page.getViewport({ scale });
        const canvas = window.document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        try {
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          return { width: original.width, height: original.height, image: canvas.toDataURL('image/png') };
        } finally { canvas.width = 0; canvas.height = 0; page.cleanup(); }
      },
      destroy: () => loading.destroy(),
    };
  } catch (error) {
    await loading.destroy();
    throw new Error(error.name === 'PasswordException' ? 'Unlock this PDF before opening the editor.' : 'Could not preview this PDF. Try Repair PDF or export a new copy.');
  }
}
