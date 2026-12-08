import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';
import {PDFDocument} from 'pdf-lib';
import {imageZip} from '../frontend/src/utils/zip.mjs';
import {uploadResumable} from '../frontend/src/utils/resumableUpload.mjs';
import {mapWithConcurrency} from '../api/_lib/concurrency.js';
const env=parseEnv(readFileSync('.env','utf8')),url=env.SUPABASE_URL||env.VITE_SUPABASE_URL;
const admin=createClient(url,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const base=process.argv.find(x=>x.startsWith('--base='))?.slice(7),count=process.argv.includes('--25-files')?25:3;
assert.match(base||'',/^https:\/\/frontend-[a-z0-9]+-shashankshankarmadiwal-3838s-projects\.vercel\.app$/);
const directory=mkdtempSync(join(tmpdir(),'pwqr-upload-review-')),keys=[],checks=[],times=[];let shopId;
const ok=result=>{if(result.error)throw Error(result.error.message);return result.data;};
async function request(resource,input,token,tracking,expected=200){
  const config=join(directory,crypto.randomUUID()+'.cfg');
  const lines=['request = '+JSON.stringify(input?'POST':'GET')];
  if(token)lines.push('header = '+JSON.stringify('Authorization: Bearer '+token));
  if(tracking)lines.push('header = '+JSON.stringify('X-Order-Token: '+tracking));
  if(input)lines.push('header = "Content-Type: application/json"','data = '+JSON.stringify(JSON.stringify(input)));
  writeFileSync(config,lines.join('\n')+'\n',{mode:0o600});
  const args=[resolve('scripts/vercel.mjs'),'curl',resource,'--deployment',base,'--','--silent','--show-error','--max-time','60','--config',config,'--write-out','\nPWQR_HTTP_STATUS:%{http_code};SECONDS:%{time_total}'];
  return new Promise((resolveResult,reject)=>execFile(process.execPath,args,{cwd:resolve('tmp/upload-speed-release-20261027'),windowsHide:true,maxBuffer:2*1024*1024,timeout:90000},(error,stdout)=>{
    unlinkSync(config);
    try{if(error)throw Error('Preview request failed');const marker=stdout.match(/\nPWQR_HTTP_STATUS:(\d+);SECONDS:([\d.]+)\s*$/);assert.ok(marker,'Expected HTTP response');const status=Number(marker[1]);const data=JSON.parse(stdout.slice(0,marker.index));assert.equal(status,expected,resource+': '+(data.error||'unexpected status'));times.push({operation:resource.split('?')[0],seconds:Number(marker[2])});resolveResult(data);}catch(e){reject(e);}
  }));
}
try{
  const email='upload-review-'+crypto.randomUUID()+'@example.invalid',password=crypto.randomBytes(24).toString('base64url');
  shopId=ok(await admin.auth.admin.createUser({email,password,email_confirm:true})).user.id;
  ok(await admin.from('shops').insert({id:shopId,name:'Synthetic upload performance review only',address:'Synthetic',bw_rate:5,color_rate:10,color_enabled:1,is_paid:0,is_admin:false,subscription_status:'free',free_prints_allowed:100,free_prints_used:0}));
  ok(await admin.from('shop_members').insert({shop_id:shopId,user_id:shopId,role:'owner',active:true}));
  const owner=createClient(url,env.VITE_SUPABASE_ANON_KEY||env.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const token=ok(await owner.auth.signInWithPassword({email,password})).session.access_token;
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCuoAAAAASUVORK5CYII=','base64');
  const pdf=await PDFDocument.create();pdf.addPage([200,300]);pdf.addPage([200,300]);
  const document=Buffer.concat([Buffer.from(await pdf.save()),Buffer.alloc(7*1048576,32)]);
  const zip=Buffer.from(await(await imageZip([{name:'generated.png',blob:new Blob([png])}])).arrayBuffer());
  const files=[{bytes:document,name:'generated.pdf',mime:'application/pdf'},{bytes:png,name:'generated.png',mime:'image/png'},{bytes:zip,name:'generated.zip',mime:'application/zip'}];
  while(files.length<count)files.push({bytes:png,name:`generated-${files.length}.png`,mime:'image/png'});
  const orders=await mapWithConcurrency(files,2,async file=>{
    const intent=await request('/api/platform?action=upload_intent',{shopId,name:file.name,mime:file.mime,size:file.bytes.length});keys.push(intent.path);
    if(file.bytes.length>6*1048576)await uploadResumable({intent,projectUrl:url,file:file.bytes,mime:file.mime,state:{},signal:new AbortController().signal});
    else{const form=new FormData();form.append('cacheControl','3600');form.append('',new File([file.bytes],file.name,{type:file.mime}));const sent=await fetch(intent.uploadUrl,{method:'PUT',headers:{'x-upsert':'false'},body:form});assert.ok(sent.ok);}
    return {intentId:intent.intentId,intentToken:intent.intentToken,print_type:'bw',paper_size:'A4',rangeType:'all',duplex:0};
  });checks.push(`${count} generated PDF/image/ZIP uploads accepted using exact-path capabilities`);
  const input={shopId,orders,customerToken:crypto.randomBytes(32).toString('base64url')};
  const placed=await request('/api/create-print-order',input);assert.equal(placed.orderIds.length,count);
  const rows=ok(await admin.from('orders').select('id,pages_to_print,total_amount,print_options').eq('shop_id',shopId));
  assert.equal(rows.length,count);assert.ok(rows.some(x=>x.pages_to_print===2&&Number(x.total_amount)===10));assert.ok(rows.some(x=>x.print_options.fileKind==='zip'&&x.total_amount===null));checks.push('All submitted files appear as correctly priced orders; PDF pages counted server-side; ZIP price pending');
  assert.deepEqual((await request('/api/create-print-order',input)).orderIds,placed.orderIds);checks.push('Retry returns the same order IDs without duplicates');
  const receipt=await request('/api/platform?action=customer_status&orderId='+placed.orderIds[0],null,null,input.customerToken);assert.equal(receipt.orders.length,count);assert.ok(!JSON.stringify(receipt).includes('file_path'));checks.push('Private customer receipt contains every file, without document links');
  const pdfRow=rows.find(x=>x.pages_to_print===2),refs={files:[{orderId:pdfRow.id,index:0}],startPrinting:true};
  await request('/api/platform?action=file_urls',refs,null,null,401);
  const signed=await request('/api/platform?action=file_urls',refs,token);assert.equal(signed.files.length,1);assert.equal(signed.printingStarted,true);checks.push('Authorized owner can start printing; anonymous caller is denied');
  if(count===25){
    const images=rows.filter(row=>row.pages_to_print===1&&row.print_options.fileKind!=='zip');
    assert.equal(images.length,23);
    const all=await request('/api/platform?action=file_urls',{files:images.map(row=>({orderId:row.id,index:0})),startPrinting:true},token);
    assert.equal(all.files.length,23);assert.equal(all.printingStarted,true);checks.push('All 23 images in the 25-file submission authorize together for grouped printing/downloads');
    await request('/api/create-print-order',{...input,orders:[...orders,orders[0]]},null,null,400);checks.push('Server rejects a 26-file request');
  }
  writeFileSync('tmp/upload-'+(count===25?'25-file-verification-20261028':'preview-verification-20261027')+'.json',JSON.stringify({base,count,checks,times},null,2));
}finally{
  if(keys.length){assert.ok(keys.every(key=>key.startsWith(shopId+'/')));ok(await admin.storage.from('print-jobs').remove(keys));}
  if(shopId){ok(await admin.from('orders').delete().eq('shop_id',shopId));ok(await admin.from('print_upload_intents').delete().eq('shop_id',shopId));ok(await admin.from('shop_members').delete().eq('shop_id',shopId));ok(await admin.from('shops').delete().eq('id',shopId));ok(await admin.auth.admin.deleteUser(shopId));}
  rmdirSync(directory);
}
console.log(JSON.stringify({checks,generatedResourcesRemoved:true}));
