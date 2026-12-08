// HTTP/build inspection only. No browser automation and no customer documents.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const base=process.argv.find(arg=>arg.startsWith('--base='))?.slice(7);
if(!base || !/^https:\/\/frontend-[a-z0-9]+-shashankshankarmadiwal-3838s-projects\.vercel\.app$/.test(base))throw Error('Expected the exact review deployment URL.');
const headers=readFileSync(join(process.env.TEMP,'printwithqr-stage-headers.txt'),'utf8');
const cookie=headers.match(/set-cookie:\s*(_vercel_jwt=[^;\r\n]+)/i)?.[1];
assert.ok(cookie,'Authenticated Vercel preview cookie required.');
const results=[];
async function get(path){
  const response=await fetch(base+path,{headers:{Cookie:cookie},redirect:'manual'});
  assert.equal(response.status,200,path);
  const text=await response.text();assert.match(response.headers.get('x-robots-tag')||'',/noindex/,path);
  results.push({path,status:response.status,noindex:true});return text;
}
const homepage=await get('/'),marketing=await get('/marketing.css'),design=await get('/design-system.css');
assert.match(homepage,/btn-floating-dots/);assert.match(marketing,/@import url\('\/design-system.css'\)/);
assert.match(design,/\.btn-floating-dots/);assert.match(design,/\.theme-toggle-track/);
const theme=await get('/marketing-theme.js');assert.match(theme,/getElementById\('root'\)/);
const app=await get('/shop/f4a5d800-0f83-4496-9a6a-ad8ef5d44617');
await get('/order/security-test-placeholder');await get('/dashboard');await get('/login');
assert.match(app,/src="\/marketing-theme.js"/);
const indexScript=app.match(/src="(\/assets\/index-[^"]+\.js)"/)[1];
const bundle=await get(indexScript);
const uploadScript='/assets/'+bundle.match(/Upload-[A-Za-z0-9_-]+\.js/)[0];
const receiptScript='/assets/'+bundle.match(/OrderStatus-[A-Za-z0-9_-]+\.js/)[0];
const upload=await get(uploadScript),receipt=await get(receiptScript);
assert.match(upload,/Choose files from phone/);assert.match(upload,/Retry submission/);assert.match(upload,/Uploading/);assert.doesNotMatch(upload,/\balert\(/);
assert.match(upload,/Uploaded:/);assert.match(upload,/File upload progress/);assert.match(upload,/Selected file details/);
assert.match(upload,/getPageCount/);assert.match(upload,/Estimated total for all files/);
const dashboardScript='/assets/'+bundle.match(/Dashboard-[A-Za-z0-9_-]+\.js/)[0];
const dashboard=await get(dashboardScript);
assert.match(dashboard,/Download all images/);assert.match(dashboard,/file_urls/);assert.match(dashboard,/individual image downloads/);assert.doesNotMatch(dashboard,/Download all \(ZIP\)/);
assert.match(dashboard,/total pages/);assert.doesNotMatch(dashboard,/Submission total|These retry links/);
assert.match(receipt,/Copy private tracking link/);assert.match(receipt,/Remove tracking from this device/);
const production=[];
for(const host of ['printwithqr.in','www.printwithqr.in','printwithqr.com','www.printwithqr.com']){
  const response=await fetch('https://'+host+'/shop/security-test-placeholder',{redirect:'manual'});
  assert.equal(response.status,200,host);const html=await response.text();
  const liveScript=html.match(/src="(\/assets\/index-[^"]+\.js)"/)[1];
  assert.notEqual(liveScript,indexScript,'Live domains must remain on the previous release.');
  production.push({host,status:response.status,unchanged:true,appScript:liveScript});
}
writeFileSync('docs/CUSTOMER-PREVIEW-VERIFICATION-2026-10-02.json',JSON.stringify({verifiedAt:new Date().toISOString(),base,success:true,results,production,note:'HTTP and built-code checks only; no browser/mobile rendering or physical printing test.'},null,2));
console.log(`PASS ${results.length} review route/asset checks; all four live domains remain on their earlier app build.`);
