import { mapWithConcurrency } from '../../api/_lib/concurrency.js';
import { uploadSelectionError } from '../../api/_lib/upload-limits.js';
import { uploadQueueProgress, uploadWithProgress } from './upload.mjs';
import { RESUMABLE_THRESHOLD, uploadResumable } from './resumableUpload.mjs';

export async function uploadBatch({ files, shopId, projectUrl, controller, createIntent, onProgress, transferSmall = uploadWithProgress, transferLarge = uploadResumable }) {
  const limitError = uploadSelectionError(files.map(entry => entry.file.size));
  if (limitError) throw new Error(limitError);
  const queue = uploadQueueProgress(files);
  const publish = () => onProgress?.({ phase: 'uploading', percent: queue.percent, uploaded: files.filter(entry => entry.uploadIntent).length });
  publish();
  return mapWithConcurrency(files, 2, async entry => {
    try {
      if (controller.signal.aborted) throw Object.assign(new Error('Upload paused. Retry to continue.'), { name: 'AbortError' });
      if (entry.uploadIntent) return entry.uploadIntent;
      const large = entry.file.size > RESUMABLE_THRESHOLD;
      // Leave time for confirmation before the two-hour capability expires.
      if (!large || !entry.pendingUpload || entry.pendingUpload.shopId !== shopId || Date.now() - entry.pendingUpload.createdAt > 110 * 60000) {
        const intent = await createIntent({ shopId, name: entry.file.name, mime: entry.mime, size: entry.file.size }, controller.signal);
        entry.pendingUpload = { intent, shopId, state: {}, createdAt: Date.now() };
      }
      const { intent, state } = entry.pendingUpload;
      const args = { intent, url: intent.uploadUrl, projectUrl, file: entry.file, mime: entry.mime, state, signal: controller.signal, onProgress: value => { queue.update(entry, value); publish(); } };
      await (large ? transferLarge : transferSmall)(args);
      entry.uploadIntent = intent; delete entry.pendingUpload;
      queue.confirm(entry); publish();
      return intent;
    } catch (error) {
      if ([401, 403, 404, 409, 410].includes(error.status)) delete entry.pendingUpload;
      controller.abort();
      throw error;
    }
  });
}
