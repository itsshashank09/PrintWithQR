// Generated test images and disposable accounts only. Never enumerate customers.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { dashboardGroups, fetchGroupFiles } from '../frontend/src/utils/dashboardOrders.mjs';
import { individualDownloads, triggerDownloads } from '../frontend/src/utils/imageDownloads.mjs';
const local=parseEnv(readFileSync(new URL('../.env',import.meta.url),'utf8'));
for(const [key,value] of Object.entries(local))if(value&&!value.includes('[SENSITIVE]'))process.env[key]=value;
const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const base=process.argv.find(value=>value.startsWith('--base='))?.slice(7);
assert.ok(base&&/^https:\/\/frontend-[a-z0-9]+-shashankshankarmadiwal-3838s-projects\.vercel\.app$/.test(base),'Exact review URL required');
const cookieFile=join(process.env.TEMP,'printwithqr-stage-headers.txt');
const cookie=existsSync(cookieFile)?readFileSync(cookieFile,'utf8').match(/set-cookie:\s*(_vercel_jwt=[^;\r\n]+)/i)?.[1]:null;
assert.ok(cookie,'Authenticated Vercel review access required');
const users=[],keys=[],checks=[],timings={};
function check(condition,label){assert.ok(condition,label);checks.push(label);console.log('PASS '+label);}
async function call(action,body={},token){
  const headers={'Content-Type':'application/json',Cookie:cookie};if(token)headers.Authorization='Bearer '+token;
  const endpoint=action==='create'?'create-print-order':'platform?action='+action;
  const response=await fetch(base+'/api/'+endpoint,{method:'POST',headers,body:JSON.stringify(body)});
  return {status:response.status,body:await response.json()};
}
// A generated fixture: valid one-pixel PNG, never a customer image.
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCuoAAAAASUVORK5CYII=','base64');
try{
  for(let n=0;n<2;n++){
    const email='image-test-'+crypto.randomUUID()+'@example.invalid',password=crypto.randomBytes(24).toString('base64url');
    const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});if(error)throw error;
    const id=data.user.id;users.push({id});
    let result=await admin.from('shops').insert({id,name:'Synthetic image group test',address:'Synthetic only',bw_rate:5,color_rate:10,color_enabled:1,is_paid:0,is_admin:false,subscription_status:'free',free_prints_allowed:10,free_prints_used:0});if(result.error)throw result.error;
    result=await admin.from('shop_members').insert({shop_id:id,user_id:id,role:'owner',active:true});if(result.error)throw result.error;
    const client=createClient(url,process.env.VITE_SUPABASE_ANON_KEY||process.env.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
    const login=await client.auth.signInWithPassword({email,password});if(login.error)throw login.error;
    Object.assign(users[n],{token:login.data.session.access_token,client});
  }
  const [a,b]=users;
  async function submit(count,customerToken){
    const items=[];
    for(let n=0;n<count;n++){
      const intent=await call('upload_intent',{shopId:a.id,name:n<2?'same.png':'third.png',mime:'image/png',size:image.length});
      assert.equal(intent.status,200);keys.push(intent.body.path);
      const data=new FormData();data.append('cacheControl','3600');data.append('',new File([image],'synthetic.png',{type:'image/png'}));
      assert.ok((await fetch(intent.body.uploadUrl,{method:'PUT',headers:{'x-upsert':'false'},body:data})).ok);
      items.push({intentId:intent.body.intentId,intentToken:intent.body.intentToken,print_type:'bw',paper_size:'A4',duplex:0,rangeType:'all'});
    }
    const input={shopId:a.id,orders:items,customerToken},created=await call('create',input);assert.equal(created.status,200);
    const retry=await call('create',input);assert.deepEqual(retry.body.orderIds,created.body.orderIds);
    return created.body.orderIds;
  }
  const first=await submit(3,crypto.randomBytes(32).toString('base64url')),second=await submit(1,crypto.randomBytes(32).toString('base64url'));
  check(first.length===3&&second.length===1,'multi-image creation and exact retry produce one order per image without duplicates');
  const rows=await a.client.from('orders').select('*').in('id',[...first,...second]);if(rows.error)throw rows.error;
  const groups=dashboardGroups(rows.data);
  check(groups.length===2&&groups.some(group=>group.files.length===3),'same submission becomes one image group; another customer remains separate');
  const group=groups.find(value=>value.files.length===3);
  check(JSON.stringify(group.groupOrders.map(row=>row.print_options.batchIndex))==='[0,1,2]','server preserves the original image selection order');
  check(group.total_amount===15&&group.pages_to_print===3,'group total and page count aggregate existing server prices');
  const other=await b.client.from('orders').select('id').in('id',first);check(!other.error&&!other.data.length,'another shop cannot read the grouped orders');
  const denied=await call('file_url',{orderId:first[0],index:0},b.token);check(denied.status===403,'another shop cannot authorize any image in the group');
  const deniedBatch=await call('file_urls',{files:group.files.map(({orderId,index})=>({orderId,index})),startPrinting:true},b.token);check(deniedBatch.status===403&&!deniedBatch.body.files,'another shop cannot authorize the batch or obtain partial URLs');
  const anonymousBatch=await call('file_urls',{files:group.files.map(({orderId,index})=>({orderId,index}))});check(anonymousBatch.status===401,'anonymous batch access is denied');
  let started=performance.now();
  await fetchGroupFiles(group.files,{projectUrl:url,concurrency:1,getFileUrl:async(orderId,index)=>{
    const result=await call('file_url',{orderId,index},a.token);assert.equal(result.status,200);return result.body.url;
  }});
  timings.previousSequentialMs=Math.round(performance.now()-started); started=performance.now();
  const beforePreparation=await a.client.from('orders').select('status').in('id',first);check(beforePreparation.data.every(row=>row.status==='Pending'),'denied preparation and read-only downloads do not change job status');
  const fetched=await fetchGroupFiles(group.files,{projectUrl:url,getFileUrls:async files=>{
    const result=await call('file_urls',{files,startPrinting:true},a.token);assert.equal(result.status,200);assert.equal(result.body.expiresIn,120);assert.equal(result.body.printingStarted,true);return result.body.files;
  }});
  timings.batchParallelMs=Math.round(performance.now()-started);
  check(fetched.length===3&&(await Promise.all(fetched.map(async file=>Buffer.from(await file.blob.arrayBuffer()).equals(image)))).every(Boolean),'owner bulk preparation retrieves only all three generated images with original bytes');
  const requests=[],revoked=[];
  const prepared=individualDownloads(fetched,{createUrl:()=> 'blob:test-'+requests.length+'-'+crypto.randomUUID(),revokeUrl:value=>revoked.push(value)});
  triggerDownloads(prepared.links,{body:{appendChild(){}},createElement(){return {click(){requests.push(this.download);},remove(){}};}});
  check(requests.length===3&&new Set(requests).size===3&&!requests.some(name=>name.endsWith('.zip')),'one action requests three separate original image downloads with unique names');
  prepared.cleanup();check(revoked.length===3,'temporary download resources are released');
  started=performance.now();
  await Promise.all(first.map(async orderId=>{const result=await call('status',{orderId,status:'Printing'},a.token);assert.equal(result.status,200);}));
  timings.idempotentStatusRetryMs=Math.round(performance.now()-started);
  const printing=await a.client.from('orders').select('*').in('id',first);
  check(dashboardGroups(printing.data)[0].status==='Printing','all member jobs move to Printing while retaining individual records');
  for(const orderId of first){const result=await call('status',{orderId,status:'Completed'},a.token);assert.equal(result.status,200);}
  const finished=await a.client.from('orders').select('*').in('id',first);
  check(!dashboardGroups(finished.data).length,'completed images leave the active group');
  const aged=await admin.from('orders').update({created_at:new Date(Date.now()-3601000).toISOString()}).eq('id',first[0]);if(aged.error)throw aged.error;
  const expired=await call('file_url',{orderId:first[0],index:0},a.token);check(expired.status===410,'expired images remain inaccessible through bulk preparation');
  const expiredBatch=await call('file_urls',{files:group.files.map(({orderId,index})=>({orderId,index}))},a.token);check(expiredBatch.status===410&&!expiredBatch.body.files,'one expired image prevents authorization of the entire batch');
  console.log('MEASURED synthetic PNG preparation: previous sequential '+timings.previousSequentialMs+'ms; combined print authorization/status/parallel transfers '+timings.batchParallelMs+'ms. Excludes browser decode and native print dialog.');
  writeFileSync('docs/IMAGE-PERFORMANCE-VERIFICATION-2026-10-03.json',JSON.stringify({verifiedAt:new Date().toISOString(),base,success:true,checks,timings,note:'Generated synthetic one-pixel PNGs only. Network preparation timing does not establish performance for large images or native printer rendering. No browser was opened.'},null,2));
}finally{
  if(keys.length){const removed=await admin.storage.from('print-jobs').remove(keys);if(removed.error)throw removed.error;}
  for(const user of users){
    let result=await admin.from('orders').delete().eq('shop_id',user.id);if(result.error)throw result.error;
    result=await admin.from('shops').delete().eq('id',user.id);if(result.error)throw result.error;
    result=await admin.auth.admin.deleteUser(user.id);if(result.error)throw result.error;
  }
}
console.log('PASS '+checks.length+' deployed image-group workflow checks; synthetic resources removed.');
