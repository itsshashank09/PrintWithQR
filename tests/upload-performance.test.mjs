import test from 'node:test';
import assert from 'node:assert/strict';
import { mapWithConcurrency } from '../api/_lib/concurrency.js';
import { MAX_SUBMISSION_BYTES, uploadSelectionError } from '../api/_lib/upload-limits.js';
import { uploadBatch } from '../frontend/src/utils/uploadBatch.mjs';
import { storageUploadTarget, uploadQueueProgress } from '../frontend/src/utils/upload.mjs';
import { uploadResumable } from '../frontend/src/utils/resumableUpload.mjs';
import { saveReceipt, readReceipts } from '../frontend/src/utils/customerOrders.mjs';
import { createSecureOrders } from '../api/_lib/orders.js';
import { hash } from '../api/_lib/security.js';
const tick = () => new Promise(resolve => setImmediate(resolve));
const intent = n => ({intentId:String(n),intentToken:'A'.repeat(43),uploadUrl:`https://test.supabase.co/storage/v1/object/upload/sign/print-jobs/shop/${n}.pdf?token=private`});

test('25 files / 50 MiB inclusive, rejects 26 files, 1 extra byte and empty files', () => {
  assert.equal(uploadSelectionError(Array(25).fill(MAX_SUBMISSION_BYTES/25)), '');
  assert.equal(uploadSelectionError([MAX_SUBMISSION_BYTES]), '');
  assert.match(uploadSelectionError([MAX_SUBMISSION_BYTES,1]), /50 MB/);
  assert.match(uploadSelectionError(Array(26).fill(1)), /25/);
  assert.match(uploadSelectionError([0]), /non-empty/);
  const values=new Map(),store={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  const orderIds=Array.from({length:25},(_,n)=>'order-'+n);
  assert.equal(saveReceipt({shopId:'shop',orderIds,token:'A'.repeat(43)},store),true);
  assert.equal(readReceipts(store)[0].orderIds.length,25);
});

test('bounded concurrency preserves order and waits for in-flight work on errors', async () => {
  let active=0,peak=0; const release=[];
  const job=mapWithConcurrency([0,1,2,3],2,async n=>{active++;peak=Math.max(peak,active);await new Promise(r=>release[n]=r);active--;return n;});
  assert.equal(active,2);release[1]();await tick();assert.equal(active,2);release[0]();await tick();release[3]();release[2]();
  assert.deepEqual(await job,[0,1,2,3]);assert.equal(peak,2);
  let completed=false,releaseSibling;
  const failed=mapWithConcurrency([0,1,2],2,async n=>{if(n===0){await tick();throw Error('first failure');}await new Promise(r=>releaseSibling=r);completed=true;});
  await tick();assert.equal(completed,false);releaseSibling();await assert.rejects(failed,/first failure/);assert.equal(completed,true);
});

test('concurrent byte progress adds both streams without flicker or premature completion', () => {
  const files=[{file:{size:30}},{file:{size:70}}],p=uploadQueueProgress(files);
  assert.equal(p.update(files[0],50),15);assert.equal(p.update(files[1],50),50);
  assert.equal(p.confirm(files[0]),65);assert.equal(p.update(files[1],40),65);
  assert.equal(p.update(files[1],100),99);assert.equal(p.confirm(files[1]),100);
});

test('batch overlaps two transfers, keeps confirmed files on retry, rejects over-limit before network', async () => {
  const files=Array.from({length:5},(_,n)=>({file:{name:`${n}.pdf`,size:100},mime:'application/pdf'}));
  files[0].uploadIntent=intent(0);let created=0,active=0,peak=0;const seen=[];
  await uploadBatch({files,shopId:'shop',projectUrl:'https://test.supabase.co',controller:new AbortController(),createIntent:async()=>intent(++created),transferSmall:async({onProgress})=>{active++;peak=Math.max(peak,active);onProgress(50);await tick();active--;},onProgress:p=>seen.push({...p})});
  assert.equal(created,4);assert.equal(peak,2);assert.equal(files.filter(f=>f.uploadIntent).length,5);
  assert.equal(seen.at(-1).percent,100);assert.equal(seen.at(-1).uploaded,5);
  assert.ok(seen.every((p,n)=>!n||p.percent>=seen[n-1].percent));
  await assert.rejects(uploadBatch({files:[{file:{size:MAX_SUBMISSION_BYTES+1}}],createIntent:()=>assert.fail('No authorization for excess bytes')}),/50 MB/);
});

test('large file retry reuses only its own intent; switching shops discards resume state', async () => {
  const files=[{file:{size:7*1048576,name:'synthetic.pdf'},mime:'application/pdf'}];let created=0;
  const args={files,shopId:'shop',projectUrl:'https://test.supabase.co',createIntent:async()=>intent(++created)};
  await assert.rejects(uploadBatch({...args,controller:new AbortController(),transferLarge:async({state})=>{state.url='saved';throw Error('disconnect');}}),/disconnect/);
  await uploadBatch({...args,controller:new AbortController(),transferLarge:async({state})=>assert.equal(state.url,'saved')});
  assert.equal(created,1);
  delete files[0].uploadIntent;
  files[0].pendingUpload={shopId:'other',intent:intent(1),state:{url:'other'},createdAt:Date.now()};
  await uploadBatch({...args,controller:new AbortController(),transferLarge:async({state})=>assert.equal(state.url,undefined)});
  assert.equal(created,2);
});

test('signed TUS requests stay private, resume in memory, pause safely and redact errors', async () => {
  let options,instance;
  class FakeTus {constructor(file,opts){options=opts;instance=this;}start(){this.url='https://test.storage.supabase.co/storage/v1/upload/resumable/generated';options.onUploadUrlAvailable();}async abort(){this.aborted=true;}}
  const state={},controller=new AbortController();
  const args={intent:intent(1),projectUrl:'https://test.supabase.co',file:{},mime:'application/pdf',state,loadTus:async()=>({Upload:FakeTus})};
  let task=uploadResumable({...args,signal:controller.signal});await tick();
  assert.equal(options.headers['x-signature'],'private');assert.equal(options.headers.Authorization,undefined);
  assert.equal(options.headers['x-upsert'],'false');assert.equal(options.storeFingerprintForResuming,false);
  assert.equal(options.parallelUploads,1);assert.equal(options.chunkSize,6*1048576);
  assert.equal(options.metadata.objectName,'shop/1.pdf');assert.equal(options.metadata.bucketName,'print-jobs');
  assert.throws(()=>options.onBeforeRequest({getURL:()=> 'https://attacker.invalid/upload'}),/destination/);
  controller.abort();await assert.rejects(task,{name:'AbortError'});assert.equal(instance.aborted,true);assert.ok(state.url);
  task=uploadResumable(args);await tick();assert.equal(options.uploadUrl,state.url);options.onSuccess();await task;
  task=uploadResumable(args);await tick();options.onError({message:'secret token private',originalResponse:{getStatus:()=>403}});
  await assert.rejects(task,error=>error.status===403&&!/private|token/.test(error.message));
  assert.equal(storageUploadTarget(intent(1).uploadUrl,'https://test.supabase.co').target.hostname,'test.storage.supabase.co');
});

test('server validates two files at a time, preserves settings, refuses oversize totals before downloads', async () => {
  process.env.SUPABASE_URL='https://test.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='offline-only';process.env.REQUEST_LOG_SECRET='offline-only';
  const oldFetch=globalThis.fetch,bytes=new Uint8Array([137,80,78,71,13,10,26,10]);
  const rows=Array.from({length:25},(_,n)=>({id:`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,shop_id:'shop',token_hash:hash('A'.repeat(43)),object_key:`shop/${n}.png`,mime_type:'image/png',byte_size:8,expires_at:new Date(Date.now()+600000).toISOString()}));
  let active=0,peak=0,downloads=0,committed;
  globalThis.fetch=async(input,opts={})=>{
    const url=new URL(String(input));
    if(url.pathname.endsWith('/print_rate_limit'))return Response.json(true);
    if(url.pathname.endsWith('/print_upload_intents'))return Response.json(rows.find(r=>url.searchParams.get('id')==='eq.'+r.id));
    if(url.pathname.startsWith('/storage/')){downloads++;active++;peak=Math.max(peak,active);await tick();active--;return new Response(bytes);}
    if(url.pathname.endsWith('/commit_print_orders')){committed=JSON.parse(opts.body);return Response.json(rows.map(r=>r.id));}
    throw Error('Unexpected request');
  };
  const input={shopId:'shop',customerToken:'B'.repeat(43),orders:rows.map(r=>({intentId:r.id,intentToken:'A'.repeat(43),print_type:'bw',paper_size:'A4',rangeType:'all'}))};
  const run=async()=>{const res={statusCode:200,setHeader(){},status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};await createSecureOrders({method:'POST',headers:{},body:input},res);return res;};
  try {
    assert.equal((await run()).statusCode,200);assert.equal(peak,2);assert.equal(downloads,25);
    assert.deepEqual(committed.p_items.map(x=>x.intent_id),rows.map(r=>r.id));assert.deepEqual(committed.p_items.map(x=>x.print_options.batchIndex),rows.map((_,n)=>n));
    rows[0].byte_size=MAX_SUBMISSION_BYTES;downloads=0;committed=null;
    const rejected=await run();assert.equal(rejected.statusCode,400);assert.match(rejected.body.error,/50 MB/);assert.equal(downloads,0);assert.equal(committed,null);
  } finally {globalThis.fetch=oldFetch;}
});
