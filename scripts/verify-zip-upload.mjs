// Explicit generated-resource integration test; no real customer documents.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { PDFDocument } from 'pdf-lib';
import { imageZip } from '../frontend/src/utils/zip.mjs';
const env=parseEnv(readFileSync(new URL('../.env',import.meta.url),'utf8'));
const url=env.SUPABASE_URL||env.VITE_SUPABASE_URL;
const admin=createClient(url,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const base=process.argv.find(arg=>arg.startsWith('--base='))?.slice(7);
assert.match(base||'',/^https:\/\/frontend-[a-z0-9]+-shashankshankarmadiwal-3838s-projects\.vercel\.app$/);
const cookie=readFileSync(join(process.env.TEMP,'printwithqr-stage-headers.txt'),'utf8').match(/set-cookie:\s*(_vercel_jwt=[^;\r\n]+)/i)?.[1];assert.ok(cookie);
const keys=[],users=[],checks=[];let shopId;
const check=(condition,label)=>{assert.ok(condition,label);checks.push(label);console.log('PASS '+label);};
async function request(endpoint,input,token,expected=200){const response=await fetch(base+'/api/'+endpoint,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(input)});const result=await response.json();assert.equal(response.status,expected,result.error||endpoint);return result;}
async function account(){const email='zip-review-'+crypto.randomUUID()+'@example.invalid',password=crypto.randomBytes(24).toString('base64url');const created=await admin.auth.admin.createUser({email,password,email_confirm:true});if(created.error)throw created.error;users.push(created.data.user.id);const client=createClient(url,env.VITE_SUPABASE_ANON_KEY||env.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});const signed=await client.auth.signInWithPassword({email,password});if(signed.error)throw signed.error;return {id:created.data.user.id,token:signed.data.session.access_token};}
try{
  const owner=await account(),other=await account();shopId=owner.id;
  let result=await admin.from('shops').insert({id:shopId,name:'Synthetic ZIP review only',address:'Synthetic',bw_rate:2.5,color_rate:10,color_enabled:1,is_paid:0,is_admin:false,subscription_status:'free',free_prints_allowed:100,free_prints_used:0});if(result.error)throw result.error;
  result=await admin.from('shop_members').insert({shop_id:shopId,user_id:shopId,role:'owner',active:true});if(result.error)throw result.error;
  const pdf=await PDFDocument.create();for(let n=0;n<3;n++)pdf.addPage([200,300]);const pdfBytes=await pdf.save();
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCuoAAAAASUVORK5CYII=','base64');
  const zip=await imageZip([{name:'generated.pdf',blob:new Blob([pdfBytes])},{name:'generated.png',blob:new Blob([png])}]);
  async function upload(blob,name,mime){const intent=await request('platform?action=upload_intent',{shopId,name,mime,size:blob.size});keys.push(intent.path);const body=new FormData();body.append('cacheControl','3600');body.append('',new File([blob],name,{type:mime}));assert.ok((await fetch(intent.uploadUrl,{method:'PUT',headers:{'x-upsert':'false'},body})).ok);return {intentId:intent.intentId,intentToken:intent.intentToken,...(mime==='application/zip'?{}:{print_type:'bw',paper_size:'A4',duplex:0,rangeType:'all'}),pages_to_print:999,total_amount:999};}
  const customerToken=crypto.randomBytes(32).toString('base64url');
  const input={shopId,customerToken,orders:[await upload(zip,'generated.zip','application/zip'),await upload(new Blob([pdfBytes]),'generated.pdf','application/pdf')]};
  const placed=await request('create-print-order',input);
  const rows=await admin.from('orders').select('id,pages_to_print,total_amount,print_options').in('id',placed.orderIds);if(rows.error)throw rows.error;
  const archive=rows.data.find(row=>row.print_options.fileKind==='zip'),document=rows.data.find(row=>row.id!==archive?.id);
  check(archive?.pages_to_print===null&&archive?.total_amount===null&&archive.print_options.pricePending===true,'ZIP has unknown pages and price rather than one page or ₹0');
  check(archive.print_options.archiveFiles===2,'ZIP directory metadata verified without extracting files');
  check(document.pages_to_print===3&&Number(document.total_amount)===7.5,'normal PDF still uses actual pages and the shop rate');
  const retried=await request('create-print-order',input);check(JSON.stringify(retried.orderIds)===JSON.stringify(placed.orderIds),'retry reuses the same ZIP/PDF orders');
  const shop=await admin.from('shops').select('free_prints_used').eq('id',shopId).single();if(shop.error)throw shop.error;check(shop.data.free_prints_used===4,'ZIP consumes one trial submission unit; PDF consumes actual pages');
  const receipt=await fetch(base+'/api/platform?action=customer_status&orderId='+archive.id,{headers:{Cookie:cookie,'x-order-token':customerToken}});assert.equal(receipt.status,200);const metadata=await receipt.json();check(metadata.orders.some(row=>row.print_options?.fileKind==='zip'&&row.total_amount===null)&&!JSON.stringify(metadata).includes('file_path'),'private receipt identifies ZIP pricing without exposing storage paths');
  const signed=await request('platform?action=file_url',{orderId:archive.id,index:0},owner.token);
  const download=await fetch(signed.url);assert.equal(download.status,200);check(Buffer.from(await download.arrayBuffer()).equals(Buffer.from(await zip.arrayBuffer())),'authorized owner downloads the original unchanged ZIP');
  await request('platform?action=file_url',{orderId:archive.id,index:0},null,401);check(true,'anonymous callers cannot obtain ZIP download links');
  await request('platform?action=file_url',{orderId:archive.id,index:0},other.token,403);check(true,'another account cannot obtain the ZIP download link');
  await request('platform?action=file_urls',{files:[{orderId:archive.id,index:0}],startPrinting:true},owner.token,400);check(true,'ZIP print preparation is rejected; download access is retained');
  await request('platform?action=status',{orderId:document.id,status:'Completed'},owner.token,409);check(true,'normal PDF cannot skip its printing state');
  await request('platform?action=status',{orderId:archive.id,status:'Printing'},owner.token,409);
  await request('platform?action=status',{orderId:archive.id,status:'Completed'},owner.token);check(true,'owner can mark ZIP Done directly; ZIP cannot start printing');
  const expired=await admin.from('orders').update({created_at:new Date(Date.now()-3601000).toISOString()}).eq('id',archive.id);if(expired.error)throw expired.error;
  await request('platform?action=file_url',{orderId:archive.id,index:0},owner.token,410);check(true,'ZIP download access expires one hour after submission, even after Done');
  const cancelled=await request('create-print-order',{shopId,customerToken:crypto.randomBytes(32).toString('base64url'),orders:[await upload(zip,'cancelled.zip','application/zip')]});
  await request('platform?action=status',{orderId:cancelled.orderIds[0],status:'Cancelled'},owner.token);
  const cancelledRow=await admin.from('orders').select('status,completed_at').eq('id',cancelled.orderIds[0]).single();if(cancelledRow.error)throw cancelledRow.error;
  check(cancelledRow.data.status==='Cancelled'&&Number.isFinite(Date.parse(cancelledRow.data.completed_at)),'ZIP Cancel records the decision without extending its original deadline');
  const bad=await upload(new Blob(['not a ZIP']),'bad.zip','application/zip');await request('create-print-order',{shopId,customerToken:crypto.randomBytes(32).toString('base64url'),orders:[bad]},null,400);check(true,'non-ZIP contents are rejected before creating an order');
  writeFileSync('docs/ZIP-VERIFICATION-2026-10-03.json',JSON.stringify({verifiedAt:new Date().toISOString(),base,success:true,checks,note:'Generated resources only; no browser or real customer documents.'},null,2));
}finally{
  if(keys.length){const result=await admin.storage.from('print-jobs').remove(keys);if(result.error)throw result.error;}
  if(shopId){let result=await admin.from('orders').delete().eq('shop_id',shopId);if(result.error)throw result.error;result=await admin.from('shops').delete().eq('id',shopId);if(result.error)throw result.error;}
  for(const id of users){const result=await admin.auth.admin.deleteUser(id);if(result.error)throw result.error;}
}
console.log('PASS '+checks.length+' ZIP integration checks; generated resources removed.');
