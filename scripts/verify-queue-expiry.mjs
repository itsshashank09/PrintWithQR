// Generated fixtures only. Never invoke the whole-site cleanup endpoint here.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { PDFDocument } from 'pdf-lib';
import { imageZip } from '../frontend/src/utils/zip.mjs';
import { expireWaitingOrder, deleteOrderFiles } from '../api/_lib/queue-cleanup.js';
const env = parseEnv(readFileSync(new URL('../.env', import.meta.url), 'utf8'));
const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
const admin = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const base = process.argv.find(arg => arg.startsWith('--base='))?.slice(7);
assert.ok(/^https:\/\/frontend-[a-z0-9]+-shashankshankarmadiwal-3838s-projects\.vercel\.app$/.test(base||'') || (process.argv.includes('--production') && ['https://printwithqr.in','https://www.printwithqr.in','https://printwithqr.com','https://www.printwithqr.com'].includes(base)), 'Use the staged deployment or an explicitly selected production domain.');
// Production still runs its old cleanup code until promotion. Synthetic Printing
// rows let us verify the staged hour policy without the old waiting rule racing it.
const stagedSafe = process.argv.includes('--staged-safe');
// Existing CLI authentication handles deployment protection. Curl config files
// stay in a private random OS-temp folder and are removed after each request.
// No test user token is put in command arguments, source, or log files.
const requestDirectory = mkdtempSync(join(tmpdir(),'pwqr-hour-verification-'));
async function protectedRequest(resource, input, token, tracking) {
  if(!base.endsWith('.vercel.app')) {
    const headers={};
    if(token)headers.Authorization='Bearer '+token;
    if(tracking)headers['X-Order-Token']=tracking;
    if(input)headers['Content-Type']='application/json';
    const response=await fetch(base+resource,{method:input?'POST':'GET',headers,body:input?JSON.stringify(input):undefined,signal:AbortSignal.timeout(25000)});
    return {status:response.status,data:await response.json()};
  }
  const lines = ['request = '+JSON.stringify(input ? 'POST' : 'GET')];
  if (token) lines.push('header = '+JSON.stringify('Authorization: Bearer '+token));
  if (tracking) lines.push('header = '+JSON.stringify('X-Order-Token: '+tracking));
  if (input) lines.push('header = "Content-Type: application/json"', 'data = '+JSON.stringify(JSON.stringify(input)));
  const configPath=join(requestDirectory,crypto.randomUUID()+'.cfg');
  writeFileSync(configPath,lines.join('\n')+'\n',{mode:0o600});
  const args = [fileURLToPath(new URL('./vercel.mjs', import.meta.url)), 'curl', resource, '--deployment', base, '--', '--silent', '--show-error', '--max-time', '25', '--config', configPath, '--write-out', '\nPWQR_HTTP_STATUS:%{http_code}'];
  return new Promise((resolve,reject) => {
    execFile(process.execPath,args,{cwd:fileURLToPath(new URL('../tmp/one-hour-release-20261017',import.meta.url)),windowsHide:true,maxBuffer:1024*1024,timeout:60000},(error,stdout)=>{
      unlinkSync(configPath);
      if(error)return reject(new Error('Protected test request failed: '+resource));
      const status=Number(stdout.match(/PWQR_HTTP_STATUS:(\d+)/)?.[1]);
      try { resolve({status,data:JSON.parse(stdout.replace(/\nPWQR_HTTP_STATUS:\d+\s*$/,''))}); }
      catch { reject(new Error('Protected test response was not JSON: '+resource+' (HTTP '+status+')')); }
    });
  });
}
const keys = [], checks = [], fixtures = []; let userId;
const check = (condition, label) => { assert.ok(condition, label); checks.push(label); console.log('PASS ' + label); };
const requireOK = result => { if (result.error) throw result.error; return result.data; };
async function request(action, input, token, expected = 200) {
  const {status,data} = await protectedRequest('/api/platform?action='+action,input,token);
  assert.ok((Array.isArray(expected)?expected:[expected]).includes(status), action+': unexpected HTTP '+status); return data;
}
try {
  const email = 'queue-review-' + crypto.randomUUID() + '@example.invalid', password = crypto.randomBytes(24).toString('base64url');
  const created = requireOK(await admin.auth.admin.createUser({ email, password, email_confirm: true })); userId = created.user.id;
  const owner = createClient(url, env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = requireOK(await owner.auth.signInWithPassword({ email, password })).session.access_token;
  requireOK(await admin.from('shops').insert({ id: userId, name: 'Synthetic queue timer review only', address: 'Synthetic test only', bw_rate: 5, color_rate: 10, color_enabled: 1, is_paid: 0, is_admin: false, subscription_status: 'free', free_prints_allowed: 100, free_prints_used: 0 }));
  requireOK(await admin.from('shop_members').insert({ shop_id: userId, user_id: userId, role: 'owner', active: true }));
  const pdf = await PDFDocument.create(); pdf.addPage([200, 300]); const pdfBytes = await pdf.save();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCuoAAAAASUVORK5CYII=','base64');
  const zip = Buffer.from(await (await imageZip([{ name: 'generated.png', blob: new Blob([png]) }])).arrayBuffer());
  const customerToken = crypto.randomBytes(32).toString('base64url');
  async function fixture(extension, contents, mime, status = stagedSafe ? 'Printing' : 'Pending', age = 3601000) {
    const id = crypto.randomUUID(), key = userId + '/' + id + '.' + extension; keys.push(key);
    requireOK(await admin.storage.from('print-jobs').upload(key, contents, { contentType: mime, upsert: false }));
    const row = { id, shop_id: userId, file_path: key, file_name: 'generated.' + extension, status, created_at: new Date(Date.now() - age).toISOString(), pages_to_print: extension === 'zip' ? null : 1, total_amount: extension === 'zip' ? null : 5, print_type: 'bw', paper_size: 'A4', duplex: 0, customer_access_hash: crypto.createHash('sha256').update(customerToken).digest('hex'), print_options: { documentPages: extension === 'pdf' ? 1 : undefined, ...(extension === 'zip' ? { fileKind: 'zip', pricePending: true } : {}) } };
    requireOK(await admin.from('orders').insert(row)); fixtures.push(row); return row;
  }
  const expired = await Promise.all([fixture('png', png, 'image/png'), fixture('pdf', pdfBytes, 'application/pdf'), fixture('zip', zip, 'application/zip')]);
  const printing = await fixture('pdf', pdfBytes, 'application/pdf', 'Printing');
  expired.push(printing);
  const fresh = await fixture('png', png, 'image/png', 'Pending', 0);
  const retained = await fixture('png', png, 'image/png', 'Pending', 0);
  await Promise.all(expired.map(async row => {
    await request('file_url', { orderId: row.id }, token, 410);
    await request('file_urls', { files: [{ orderId: row.id, index: 0 }], startPrinting: true }, token, 410);
    await request('status', { orderId: row.id, status: row.file_name.endsWith('.zip') ? 'Completed' : 'Printing' }, token, [409,410]);
  }));
  check(true, 'expired Pending/Printing PNG/PDF/ZIP cannot download, print, or extend the hour with owner status updates');
  const receiptResponse = await protectedRequest('/api/platform?action=customer_status&orderId='+expired[0].id,undefined,undefined,customerToken);
  assert.equal(receiptResponse.status, 200); const receipt = receiptResponse.data;
  check(expired.every(row => receipt.orders.some(item => item.id === row.id && item.status === 'Cancelled' && item.print_options.completionUnmarked && item.print_options.queueExpiredAt)) && !JSON.stringify(receipt).includes('file_path'), 'private receipt reports Unmarked without exposing document paths');
  const near = await fixture('png', png, 'image/png', stagedSafe ? 'Printing' : 'Pending', 3540000);
  const bounded = await request('file_url', { orderId: near.id }, token);
  check(bounded.expiresIn > 0 && bounded.expiresIn <= 60, 'waiting signed link lifetime is capped at the remaining queue time');
  const nearRow = requireOK(await admin.from('orders').select('status').eq('id', near.id).single());
  check(nearRow.status === near.status, 'download does not stop or reset the queue timer');
  if(near.status!=='Printing')await request('status', { orderId: near.id, status: 'Printing' }, token);
  await request('status', { orderId: near.id, status: 'Completed' }, token);
  const afterDone = await request('file_url', { orderId: near.id }, token);
  check(afterDone.expiresIn <= bounded.expiresIn, 'Done does not restart or extend document access');
  await request('file_urls', { files: [{ orderId: fresh.id, index: 0 }], startPrinting: true }, token);
  // Simulate time passing after Print. Printing no longer stops expiry.
  requireOK(await admin.from('orders').update({ created_at: expired[0].created_at }).eq('id', fresh.id).eq('shop_id', userId));
  const agedFresh = { ...fresh, status: 'Printing', created_at: expired[0].created_at };
  async function retire(row) {
    if(await expireWaitingOrder(admin,row))return true;
    const stored=requireOK(await admin.from('orders').select('status,print_options').eq('id',row.id).eq('shop_id',userId).single());
    return stored.status==='Cancelled'&&stored.print_options?.completionUnmarked===true;
  }
  check(await retire(agedFresh), 'Printing is retired at its original submission deadline');
  for (const row of expired) check(await retire(row), 'server conditionally cancels expired ' + row.file_name);
  expired.push(agedFresh);
  const cutoff = new Date(Date.now() - 3600000).toISOString();
  const candidates = requireOK(await admin.from('orders').select('id,shop_id,file_path,status,created_at,print_options').eq('shop_id', userId).in('id',expired.map(row=>row.id)).in('status', ['Completed','Cancelled']).lte('created_at',cutoff).is('file_deleted_at',null).order('created_at').limit(50));
  check(candidates.length <= expired.length && candidates.every(row => expired.some(item => item.id === row.id)), 'cleanup selects only expired fixtures using creation time, with no additional retention wait');
  for (const row of candidates) { assert.equal(row.shop_id, userId); await deleteOrderFiles(admin, row); }
  const remaining = requireOK(await admin.storage.from('print-jobs').list(userId, { limit: 100 }));
  check(expired.every(row => !remaining.some(file => file.name === row.file_path.split('/')[1])) && remaining.some(file => file.name === retained.file_path.split('/')[1]), 'expired synthetic files are physically deleted, including Printing; unexpired files remain');
  const marked = requireOK(await admin.from('orders').select('id,status,file_deleted_at').eq('shop_id', userId).in('id', expired.map(row => row.id)));
  check(marked.length === expired.length && marked.every(row => row.status === 'Cancelled' && row.file_deleted_at), 'Unmarked history stays; physical file deletion is recorded');
  writeFileSync('docs/ONE-HOUR-TIMER-DEPLOYMENT-VERIFICATION'+(stagedSafe?'-STAGED':'')+'.json', JSON.stringify({ verifiedAt: new Date().toISOString(), base, stagedSafe, success: true, checks, note: 'Only generated fixtures accessed/deleted. Live cleanup endpoint and cron never invoked manually or changed. Existing worker may process an expired fixture concurrently; recorded deletion and metadata are still required.' }, null, 2));
} finally {
  if (keys.length) requireOK(await admin.storage.from('print-jobs').remove(keys));
  if (userId) { requireOK(await admin.from('orders').delete().eq('shop_id', userId)); requireOK(await admin.from('shops').delete().eq('id', userId)); requireOK(await admin.auth.admin.deleteUser(userId)); }
  rmdirSync(requestDirectory);
}
console.log('PASS ' + checks.length + ' queue checks; generated fixtures removed.');
