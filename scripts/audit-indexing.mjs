import { writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { MARKETING_PATHS } from '../frontend/seo/site.mjs';

const base = process.argv[2] || 'https://www.printwithqr.in';
const output = process.argv[3];
const useVercel = process.argv.includes('--vercel');
const run = promisify(execFile);
async function readResponse(url, path) {
  if (!useVercel) return fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(25000), headers: { 'User-Agent': 'PrintWithQR-Indexing-Audit/1.0' } });
  const { stdout } = await run(process.execPath, [fileURLToPath(new URL('./vercel.mjs', import.meta.url)), 'curl', path, '--deployment', base, '--', '--include', '--silent', '--max-time', '30'], { windowsHide: true, timeout: 60000, maxBuffer: 2 * 1024 * 1024 });
  const split = stdout.indexOf('\r\n\r\n');
  if (split < 0) throw new Error('Missing HTTP response');
  const lines = stdout.slice(0, split).split('\r\n');
  const status = Number(lines.shift().match(/HTTP\/\S+\s+(\d+)/)?.[1]);
  const headers = new Headers();
  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon > 0) headers.append(line.slice(0, colon), line.slice(colon + 1).trim());
  }
  return { status, headers, text: async () => stdout.slice(split + 4) };
}
const paths = [...new Set([...MARKETING_PATHS, '/home', '/index.html', '/features/', '/features/index.html', '/features?orderId=indexing-audit', '/login', '/register/start', '/dashboard', '/dashboard/queue', '/profile', '/admin', '/shop/indexing-audit-nonexistent', '/shop/indexing-audit-nonexistent/', '/order/indexing-audit-nonexistent', '/customer/indexing-audit-nonexistent', '/print-queue', '/queue', '/checkout/indexing-audit-nonexistent', '/payment/indexing-audit-nonexistent?plan=yearly', '/print.html?file=indexing-audit-nonexistent.pdf', '/uploads/indexing-audit-nonexistent.pdf', '/files/indexing-audit-nonexistent.pdf', '/unknown-indexing-audit-path', '/?shopId=indexing-audit-nonexistent', '/?utm_source=indexing-audit', '/api/cleanup', '/api/create-order', '/api/create-print-order', '/api/create-subscription-order', '/api/delete-shop', '/api/login', '/api/register-shop', '/api/update-shop', '/api/verify-payment', '/api/verify-subscription-payment', '/api/verify', '/api/nonexistent', '/robots.txt', '/sitemap.xml'])];
const results = [];
const selected = process.argv.find(arg => arg.startsWith('--paths='))?.slice(8).split(',');
if (selected) {
  for (const path of selected) if (!paths.includes(path)) throw new Error(`Unknown audit path: ${path}`);
  paths.splice(0, paths.length, ...selected);
}
// Small batches avoid putting unnecessary load on the live site.
for (let i = 0; i < paths.length; i += 4) {
  results.push(...await Promise.all(paths.slice(i, i + 4).map(async path => {
    const url = new URL(path, base).href;
    try {
      const response = await readResponse(url, path);
      const isHtml = response.headers.get('content-type')?.includes('text/html');
      const body = isHtml || ['/robots.txt', '/sitemap.xml'].includes(path) ? await response.text() : '';
      const row = {
        path, status: response.status, redirect: response.headers.get('location'),
        robotsHeader: response.headers.get('x-robots-tag'), canonicalHeader: response.headers.get('link'),
        robotsMeta: body.match(/<meta\b(?=[^>]*\bname=["']robots["'])[^>]*>/ig) || [],
        canonicals: body.match(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/ig) || [],
        title: body.match(/<title>([^<]*)<\/title>/i)?.[1] || null,
        ...(path === '/robots.txt' || path === '/sitemap.xml' ? { body } : {})
      };
      return row;
    } catch (error) { return { path, error: error.name }; }
  })));
}
const report = { checkedAt: new Date().toISOString(), base, results };
if (output) writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(output ? JSON.stringify({ checkedAt: report.checkedAt, base, checked: results.length, errors: results.filter(row => row.error), statuses: results.reduce((counts, row) => { counts[row.status || 'error'] = (counts[row.status || 'error'] || 0) + 1; return counts; }, {}) }, null, 2) : JSON.stringify(report, null, 2));
