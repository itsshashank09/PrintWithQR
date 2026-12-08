import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { fixture } from './whatsapp-fixture.mjs';
import { hash } from '../api/_lib/security.js';
import { encrypt, keyedHash, confirmationId } from '../api/_lib/whatsapp-security.js';
import { runWhatsAppWorker } from '../api/_lib/whatsapp-worker.js';
import { cleanupWhatsAppFiles } from '../api/_lib/whatsapp-service.js';
import { dashboardGroups } from '../frontend/src/utils/dashboardOrders.mjs';
import { readTrackingToken } from '../frontend/src/utils/customerOrders.mjs';

Object.assign(process.env,{WHATSAPP_DATA_KEY:Buffer.alloc(32,8).toString('base64url'),WHATSAPP_PHONE_NUMBER_ID:'456',WHATSAPP_GRAPH_VERSION:'v99.0',WHATSAPP_ACCESS_TOKEN:'offline',OFFICE_CONVERTER_URL:'https://converter.test.invalid',OFFICE_CONVERTER_USERNAME:'worker',OFFICE_CONVERTER_PASSWORD:'offline'});
globalThis.fetch=async()=>{throw Error('Unmocked network access is forbidden');};
const f=await fixture(), {pg,client,objects}=f, replies=[];
await pg.exec("insert into public.shops values('shop-a','Synthetic Shop A','A Road',1,'active',null,10,0,2,5,1),('shop-b','Synthetic Shop B','B Road',1,'active',null,10,0,5,10,1);insert into public.shop_whatsapp_settings(shop_id,enabled) values('shop-a',true),('shop-b',true)");
const pdfDoc=await PDFDocument.create();for(let i=0;i<3;i++)pdfDoc.addPage();const pdf=Buffer.from(await pdfDoc.save());
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWl8AAAAASUVORK5CYII=','base64');
const assets=new Map([['1',{bytes:pdf,mime:'application/pdf',name:'synthetic.pdf'}],['2',{bytes:png,mime:'image/png',name:'image-a.png'}],['3',{bytes:png,mime:'image/png',name:'image-b.png'}],['4',{bytes:Buffer.from([80,75,3,4,0,0,0,0]),mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',name:'synthetic.docx'}]]);
let conversions=0;
const fetcher=async(url,options={})=>{
  const value=new URL(url);
  if(value.origin==='https://converter.test.invalid'){conversions++;assert.equal(options.body.get('files').name,'document.docx');return new Response(pdf,{headers:{'Content-Type':'application/pdf'}});}
  if(value.pathname.endsWith('/messages')){replies.push(JSON.parse(options.body));return Response.json({messages:[{id:'synthetic-response'}]});}
  const id=value.pathname.split('/').pop(), asset=assets.get(id);assert.ok(asset,'Only synthetic media IDs are allowed');
  if(value.hostname==='graph.facebook.com')return Response.json({url:`https://lookaside.fbsbx.com/${id}`,mime_type:asset.mime,file_size:asset.bytes.length,sha256:crypto.createHash('sha256').update(asset.bytes).digest('base64')});
  assert.equal(value.hostname,'lookaside.fbsbx.com');return new Response(asset.bytes);
};
const now=Date.now();let count=0;const alice='919999999991',bob='919999999992';
async function send(from,content,offset=0) {
  const message={id:'synthetic-'+(++count),from,at:new Date(now+offset).toISOString(),...content};
  const result=await client.rpc('wa_ingest',{p_events:[{id:message.id,sender_hash:keyedHash('sender',from),event_at:message.at,payload_ciphertext:encrypt(message)}]});assert.equal(result.error,null);
  return message;
}
async function connect(from,shop,offset=0) {
  const token=crypto.randomBytes(32).toString('base64url');await pg.query('insert into public.wa_connect_tokens(token_hash,shop_id,expires_at) values($1,$2,$3)',[hash(token),shop,new Date(now+900000).toISOString()]);
  await send(from,{type:'text',text:'PWQR CONNECT '+token},offset);await runWhatsAppWorker(client,fetcher);
}
const media=id=>({type:'document',media:{id,...assets.get(id),bytes:undefined,sha256:crypto.createHash('sha256').update(assets.get(id).bytes).digest('base64')}});

await test('worker receives synthetic files, converts Office with a mocked converter, then commits to the existing queue only after confirmation',async()=>{
  await connect(alice,'shop-a',-2000);
  for(const id of ['1','2','3','4'])await send(alice,media(id));
  const result=await runWhatsAppWorker(client,fetcher);assert.equal(result.processed,4);assert.equal(conversions,1);
  assert.equal((await pg.query('select count(*)::int n from public.orders')).rows[0].n,0);
  const review=replies.filter(r=>r.type==='interactive').at(-1);assert.match(review.interactive.body.text,/Synthetic Shop A/);assert.match(review.interactive.body.text,/8 pages/);assert.match(review.interactive.body.text,/₹16.00/);
  // Obsolete intermediate summaries were discarded; customers approve the full batch.
  assert.equal(replies.filter(r=>r.type==='interactive').length,1);
  await send(alice,{type:'interactive',button:review.interactive.action.buttons[0].reply.id});await runWhatsAppWorker(client,fetcher);
  const {rows}=await pg.query('select * from public.orders');assert.equal(rows.length,4);assert.ok(rows.every(r=>r.shop_id==='shop-a'));
  assert.deepEqual(rows.map(r=>r.pages_to_print).sort(),[1,1,3,3]);assert.equal(rows.reduce((n,r)=>n+Number(r.total_amount),0),16);
  assert.equal(rows.filter(r=>r.print_options.convertedFrom==='docx').length,1);
  const groups=dashboardGroups(rows);assert.equal(groups.filter(g=>g.isImageGroup).length,1);assert.equal(groups.find(g=>g.isImageGroup).files.length,2);
  const tracked=replies.find(r=>r.text?.body.includes('Track every file:'));const link=new URL(tracked.text.body.split('Track every file: ')[1]);assert.ok(readTrackingToken(rows[0].id,link.hash));
  await send(alice,{type:'interactive',button:review.interactive.action.buttons[0].reply.id});await runWhatsAppWorker(client,fetcher);assert.equal((await pg.query('select count(*)::int n from public.orders')).rows[0].n,4);
});
await test('shop switching refuses old buttons and deletes only cancelled, uncommitted staging files',async()=>{
  await connect(bob,'shop-a',1000);await send(bob,media('1'),1000);await runWhatsAppWorker(client,fetcher);
  const batch=(await pg.query("select * from public.wa_batches where sender_hash=$1 and status='pending'",[keyedHash('sender',bob)])).rows[0];const old=confirmationId(batch,'bw');
  const staged=(await pg.query('select u.object_key from public.wa_files f join public.print_upload_intents u on u.id=f.intent_id where f.session_id=$1',[batch.session_id])).rows[0].object_key;assert.ok(objects.has(staged));
  await connect(bob,'shop-b',2000);assert.equal(objects.has(staged),false);
  await send(bob,{type:'interactive',button:old},2000);await runWhatsAppWorker(client,fetcher);
  assert.match(replies.at(-1).text.body,/expired/);assert.equal((await pg.query('select count(*)::int n from public.orders')).rows[0].n,4);
  assert.equal(objects.size,4,'Confirmed documents remain under existing order retention');
});
await test('expired staging deletion is retryable and does not delete confirmed/Printing documents',async()=>{
  await send(bob,media('1'),2000);await runWhatsAppWorker(client,fetcher);
  const file=(await pg.query('select u.id,u.object_key from public.wa_files f join public.print_upload_intents u on u.id=f.intent_id where f.session_id=(select id from public.wa_sessions where sender_hash=$1)',[keyedHash('sender',bob)])).rows[0];
  await pg.query("update public.wa_sessions set expires_at=now()-interval '5 seconds' where sender_hash=$1",[keyedHash('sender',bob)]);
  await pg.query("update public.orders set status='Printing' where id=(select id from public.orders limit 1)");
  f.failNextDeletion();await assert.rejects(cleanupWhatsAppFiles(client),/retried/);assert.ok(objects.has(file.object_key));
  assert.equal((await pg.query('select cleaned_at from public.print_upload_intents where id=$1',[file.id])).rows[0].cleaned_at,null);
  assert.equal(await cleanupWhatsAppFiles(client),1);assert.equal(objects.has(file.object_key),false);assert.equal(objects.size,4);
});
await test('a database interruption after upload recovers stored PDF bytes without converting twice',async()=>{
  const originalFrom=client.from;let fail=true;
  client.from=table=>{
    const q=originalFrom(table);
    if(table==='wa_files') {const upsert=q.upsert;q.upsert=(...args)=>{if(fail){fail=false;return Promise.resolve({error:{message:'Synthetic write interruption'}});}return upsert(...args);};}
    return q;
  };
  const before=conversions;const event=await send(alice,media('4'));
  const first=await runWhatsAppWorker(client,fetcher);assert.equal(first.retrying,1);assert.equal(conversions,before+1);
  await pg.query('update public.wa_events set available_at=now() where id=$1',[event.id]);
  const retry=await runWhatsAppWorker(client,fetcher);assert.equal(retry.processed,1);assert.equal(conversions,before+1);
  const staged=(await pg.query("select items from public.wa_batches where sender_hash=$1 and status='pending'",[keyedHash('sender',alice)])).rows[0];assert.equal(staged.items[0].pages,3);
  client.from=originalFrom;
});
await pg.close();
