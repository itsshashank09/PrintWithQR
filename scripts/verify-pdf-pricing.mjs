// Generated PDFs/images and one disposable business only. No customer files.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { PDFDocument } from 'pdf-lib';
const env=parseEnv(readFileSync(new URL('../.env',import.meta.url),'utf8'));
const url=env.SUPABASE_URL||env.VITE_SUPABASE_URL;
const admin=createClient(url,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const base=process.argv.find(value=>value.startsWith('--base='))?.slice(7);
assert.ok(/^https:\/\/frontend-[a-z0-9]+-shashankshankarmadiwal-3838s-projects\.vercel\.app$/.test(base||''));
const cookie=readFileSync(join(process.env.TEMP,'printwithqr-stage-headers.txt'),'utf8').match(/set-cookie:\s*(_vercel_jwt=[^;\r\n]+)/i)?.[1];assert.ok(cookie);
const checks=[],keys=[];let userId;
function check(condition,label){assert.ok(condition,label);checks.push(label);console.log('PASS '+label);}
async function request(endpoint,input,token){const response=await fetch(base+'/api/'+endpoint,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(input)});const body=await response.json();assert.equal(response.status,200,body.error||endpoint);return body;}
async function pdf(pages){const document=await PDFDocument.create();for(let n=0;n<pages;n++)document.addPage([200,300]);return new Uint8Array(await document.save());}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCuoAAAAASUVORK5CYII=','base64');
try{
  const email='pdf-pricing-'+crypto.randomUUID()+'@example.invalid',password=crypto.randomBytes(24).toString('base64url');
  const created=await admin.auth.admin.createUser({email,password,email_confirm:true});if(created.error)throw created.error;userId=created.data.user.id;
  let result=await admin.from('shops').insert({id:userId,name:'Synthetic PDF pricing test',address:'Synthetic only',bw_rate:2.5,color_rate:10,color_enabled:1,is_paid:0,is_admin:false,subscription_status:'free',free_prints_allowed:100,free_prints_used:0});if(result.error)throw result.error;
  result=await admin.from('shop_members').insert({shop_id:userId,user_id:userId,role:'owner',active:true});if(result.error)throw result.error;
  const client=createClient(url,env.VITE_SUPABASE_ANON_KEY||env.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const login=await client.auth.signInWithPassword({email,password});if(login.error)throw login.error;
  async function upload(bytes,name,mime){
    const intent=await request('platform?action=upload_intent',{shopId:userId,name,mime,size:bytes.length});keys.push(intent.path);
    const body=new FormData();body.append('cacheControl','3600');body.append('',new File([bytes],name,{type:mime}));assert.ok((await fetch(intent.uploadUrl,{method:'PUT',headers:{'x-upsert':'false'},body})).ok);
    return {intentId:intent.intentId,intentToken:intent.intentToken,print_type:'bw',paper_size:'A4',duplex:0,rangeType:'all',pages_to_print:1,total_amount:0,documentPages:1};
  }
  const orders=[await upload(await pdf(3),'three-pages.pdf','application/pdf'),await upload(await pdf(2),'two-pages.pdf','application/pdf'),await upload(png,'one.png','image/png'),await upload(png,'two.png','image/png')];
  const customerToken=crypto.randomBytes(32).toString('base64url'),input={shopId:userId,orders,customerToken};
  const confirmation=await request('create-print-order',input),rows=await client.from('orders').select('id,pages_to_print,total_amount,print_options,customer_access_hash').in('id',confirmation.orderIds);if(rows.error)throw rows.error;
  const sorted=rows.data.sort((a,b)=>a.print_options.batchIndex-b.print_options.batchIndex);
  check(JSON.stringify(sorted.map(row=>row.print_options.documentPages))==='[3,2,1,1]','server counts every actual PDF page and each image as one page');
  check(JSON.stringify(sorted.map(row=>row.pages_to_print))==='[3,2,1,1]','printable page counts ignore forged client counts');
  check(sorted.reduce((sum,row)=>sum+Number(row.pages_to_print),0)===7,'mixed submission has seven printable pages across all four files');
  check(JSON.stringify(sorted.map(row=>Number(row.total_amount)))==='[7.5,5,2.5,2.5]','each amount uses the business rate and actual page count');
  check(sorted.reduce((sum,row)=>sum+Number(row.total_amount),0)===17.5,'combined mixed submission totals ₹17.50 and ignores forged client amounts');
  const retry=await request('create-print-order',input);check(JSON.stringify(retry.orderIds)===JSON.stringify(confirmation.orderIds),'confirmation retry does not create duplicate priced orders');
  const receipt=await fetch(base+'/api/platform?action=customer_status&orderId='+confirmation.orderIds[0],{headers:{Cookie:cookie,'x-order-token':customerToken}});assert.equal(receipt.status,200);const metadata=await receipt.json();
  check(metadata.orders.reduce((sum,row)=>sum+Number(row.total_amount),0)===17.5,'customer receipt includes the full mixed submission price');
  const selected=await upload(await pdf(5),'selected-pages.pdf','application/pdf');
  const selection=await request('create-print-order',{shopId:userId,customerToken:crypto.randomBytes(32).toString('base64url'),orders:[{...selected,print_type:'color',rangeType:'custom',rangeCustom:'1,3'}]});
  const printed=await client.from('orders').select('pages_to_print,total_amount,print_options').eq('id',selection.orderIds[0]).single();if(printed.error)throw printed.error;
  check(printed.data.print_options.documentPages===5&&printed.data.pages_to_print===2&&Number(printed.data.total_amount)===20,'custom PDF range charges only the two selected pages at the colour rate');
  writeFileSync('docs/PDF-PRICING-VERIFICATION-2026-10-03.json',JSON.stringify({verifiedAt:new Date().toISOString(),base,success:true,checks,note:'Only generated blank PDFs and PNG fixtures. No browser or customer documents.'},null,2));
}finally{
  if(keys.length){const result=await admin.storage.from('print-jobs').remove(keys);if(result.error)throw result.error;}
  if(userId){let result=await admin.from('orders').delete().eq('shop_id',userId);if(result.error)throw result.error;result=await admin.from('shops').delete().eq('id',userId);if(result.error)throw result.error;result=await admin.auth.admin.deleteUser(userId);if(result.error)throw result.error;}
}
console.log('PASS '+checks.length+' PDF and mixed-file pricing checks; disposable resources removed.');
