export const MAX_UPLOAD_FILES = 25;
export const MAX_SUBMISSION_BYTES = 50 * 1024 * 1024;
export const UPLOAD_LIMIT_LABEL = 'Up to 25 files · 50 MB total';

export function uploadSelectionError(sizes) {
  if (sizes.length > MAX_UPLOAD_FILES) return 'Choose up to 25 files per submission.';
  if (sizes.some(size => !Number.isSafeInteger(size) || size < 1)) return 'Choose non-empty files.';
  if (sizes.reduce((sum, size) => sum + size, 0) > MAX_SUBMISSION_BYTES) return 'Your selected files exceed 50 MB in total. Remove a file or choose smaller files.';
  return '';
}
