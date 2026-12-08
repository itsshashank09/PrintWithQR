export const editorTools = new Set(['split', 'crop', 'watermark', 'page-numbers']);
export const defaultCrop = { left: 0, top: 0, right: 0, bottom: 0 };
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function selectedPages(value, count) {
  if (!value?.trim()) throw new Error('Choose at least one page.');
  if (value.trim().toLowerCase() === 'all') return Array.from({ length: count }, (_, index) => index + 1);
  const result = [];
  for (const part of value.split(',')) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
    if (!match) throw new Error('Use page numbers or ranges, for example 1-3,5.');
    const start = Number(match[1]), end = Number(match[2] || match[1]);
    if (start < 1 || end < start || end > count) throw new Error(`Choose pages between 1 and ${count}.`);
    for (let page = start; page <= end; page++) {
      if (result.includes(page)) throw new Error('A page was selected more than once.');
      result.push(page);
    }
  }
  return result;
}

export function splitGroups(options, count) {
  const mode = options.splitMode || 'each';
  if (!['each', 'selection', 'ranges'].includes(mode)) throw new Error('Choose a split method.');
  const chosen = selectedPages(options.pages, count);
  if (!chosen.length) throw new Error('Choose at least one page.');
  if (mode === 'each') return chosen.map(page => [page]);
  if (mode === 'selection') return [chosen];
  if (!options.pages?.trim() || options.pages.trim().toLowerCase() === 'all') return [chosen];
  return options.pages.split(',').map(range => selectedPages(range, count));
}

export function cropFromPoints(start, end) {
  const left = Math.min(start.x, end.x), top = Math.min(start.y, end.y);
  const right = Math.max(start.x, end.x), bottom = Math.max(start.y, end.y);
  if (right - left < .02 || bottom - top < .02) return null;
  return { left: left * 100, top: top * 100, right: (1 - right) * 100, bottom: (1 - bottom) * 100 };
}

export function numberText(format, page, total) {
  return format === 'number' ? String(page) : format === 'fraction' ? `${page} / ${total}` : `Page ${page} of ${total}`;
}
