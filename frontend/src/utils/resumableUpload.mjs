import { storageUploadTarget } from './upload.mjs';

export const RESUMABLE_THRESHOLD = 6 * 1024 * 1024;
const paused = () => Object.assign(new Error('Upload paused. Retry to continue with your selected files.'), { name: 'AbortError' });

// State belongs only to this selected file and its server-issued intent, in RAM.
// Never use localStorage fingerprints: shared devices must not resume another
// customer's upload, or reuse a document when switching shops.
export async function uploadResumable({ intent, projectUrl, file, mime, state, signal, onProgress, loadTus = () => import('tus-js-client') }) {
  const { target, path } = storageUploadTarget(intent.uploadUrl, projectUrl);
  const endpoint = `${target.origin}/storage/v1/upload/resumable/sign`;
  const validUrl = value => {
    const url = new URL(value);
    if (url.origin !== target.origin || url.username || url.password || !(url.pathname === '/storage/v1/upload/resumable' || url.pathname.startsWith('/storage/v1/upload/resumable/'))) throw new Error('Invalid upload destination.');
  };
  if (state.url) validUrl(state.url);
  if (signal?.aborted) throw paused();
  const { Upload } = await loadTus();
  if (signal?.aborted) throw paused();
  return new Promise((resolve, reject) => {
    let settled = false, upload;
    const finish = error => {
      if (settled) return;
      settled = true; signal?.removeEventListener('abort', abort);
      if (error) reject(error); else resolve();
    };
    const abort = () => { upload.abort(false).then(() => finish(paused()), () => finish(paused())); };
    upload = new Upload(file, {
      endpoint, uploadUrl: state.url || null,
      headers: { 'x-signature': target.searchParams.get('token'), 'x-upsert': 'false' },
      metadata: { bucketName: 'print-jobs', objectName: path, contentType: mime, cacheControl: '3600' },
      chunkSize: RESUMABLE_THRESHOLD, uploadDataDuringCreation: true,
      parallelUploads: 1, retryDelays: [0, 1000, 3000, 5000],
      storeFingerprintForResuming: false, removeFingerprintOnSuccess: true,
      onBeforeRequest: request => validUrl(request.getURL()),
      onUploadUrlAvailable: () => { validUrl(upload.url); state.url = upload.url; },
      onProgress: (sent, total) => { if (!settled && !signal?.aborted && total) onProgress?.(Math.min(100, Math.round(sent / total * 100))); },
      onSuccess: () => { if (!signal?.aborted) finish(); },
      onError: error => {
        const status = error.originalResponse?.getStatus?.();
        // Library errors contain credential-bearing URLs. Never surface them.
        finish(Object.assign(new Error(status === 413 ? 'This file exceeds the upload limit.' : status === 401 || status === 403 ? 'Upload authorization expired. Retry to start a new upload.' : 'Connection interrupted. Retry to resume your upload.'), { status }));
      }
    });
    signal?.addEventListener('abort', abort, { once: true });
    try { upload.start(); } catch { finish(new Error('Unable to start this upload. Please retry.')); }
  });
}
