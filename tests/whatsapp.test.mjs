import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { PDFDocument } from 'pdf-lib';
import { integrationReady, encrypt, decrypt, keyedHash, signedWebhook, rawBody, incomingEvents, confirmationId, parseConfirmation } from '../api/_lib/whatsapp-security.js';
import { boundedBytes, mediaUrl, receiveMedia, convertOffice } from '../api/_lib/whatsapp-media.js';
import { whatsappSetting, whatsappState, workerAuthorized } from '../api/_lib/whatsapp-service.js';
import { validatePrintDocument } from '../api/_lib/print-document.js';
import webhook from '../api/_lib/whatsapp-webhook.js';
import platform from '../api/platform.js';
import worker from '../api/_lib/whatsapp-worker-endpoint.js';

Object.assign(process.env,{SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'offline',WHATSAPP_DATA_KEY:Buffer.alloc(32,7).toString('base64url'),WHATSAPP_APP_ID:'789',WHATSAPP_APP_SECRET:'offline-app-secret',WHATSAPP_WABA_ID:'123',WHATSAPP_PHONE_NUMBER_ID:'456',WHATSAPP_GRAPH_VERSION:'v99.0',WHATSAPP_ACCESS_TOKEN:'offline-token',WHATSAPP_VERIFY_TOKEN:'offline-verify',WHATSAPP_WORKER_SECRET:'offline-worker'});
globalThis.fetch=async()=>{throw new Error('Network forbidden in WhatsApp tests');};
const response=()=>({headers:{},statusCode:200,setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(v){this.body=v;return this;},end(v){this.body=v;return this;}});
const payload = message => ({object:'whatsapp_business_account',entry:[{id:'123',changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:'456'},messages:[message]}}]}]});
const sample = {id:'wamid.synthetic',from:'919999999999',timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body:'hello'}};
const document=await PDFDocument.create();for(let i=0;i<3;i++)document.addPage();const pdf=Buffer.from(await document.save());

test('connection defaults off; all required server configuration is mandatory',()=>{
  assert.equal(integrationReady(),false);
  const env={...process.env,WHATSAPP_ENABLED:'true',WHATSAPP_NUMBER:'919999999998',OFFICE_CONVERTER_URL:'https://convert.test.invalid',OFFICE_CONVERTER_USERNAME:'worker',OFFICE_CONVERTER_PASSWORD:'offline'};
  assert.equal(integrationReady(env),true);
  for(const name of ['WHATSAPP_DATA_KEY','WHATSAPP_APP_SECRET','OFFICE_CONVERTER_URL','WHATSAPP_WABA_ID']) assert.equal(integrationReady({...env,[name]:''}),false,name);
});
test('encrypted messages authenticate ciphertext and separate phone hashes by purpose',()=>{
  const plain={from:'919999999999',text:'secret connection'};
  const sealed=encrypt(plain);assert.deepEqual(decrypt(sealed),plain);assert.ok(!sealed.includes(plain.from));
  const bytes=Buffer.from(sealed,'base64url');bytes[29]^=1;assert.throws(()=>decrypt(bytes.toString('base64url')));
  assert.notEqual(keyedHash('sender',plain.from),keyedHash('intent',plain.from));
});
test('signature verifies exact wire bytes; tampering and unsigned requests fail',async()=>{
  const raw=Buffer.from(' { "object": "whatsapp_business_account" } ');
  const signature='sha256='+crypto.createHmac('sha256',process.env.WHATSAPP_APP_SECRET).update(raw).digest('hex');
  assert.equal(signedWebhook(raw,signature),true);assert.equal(signedWebhook(Buffer.from('{}'),signature),false);assert.equal(signedWebhook(raw,''),false);
  const req=Readable.from([raw]);Object.defineProperty(req,'body',{get(){throw new Error('Parsed body getter must never be invoked');}});
  assert.deepEqual(await rawBody(req),raw);
  const res=response();await webhook({method:'POST',body:raw,headers:{}},res);assert.equal(res.statusCode,401);
});
test('verification echoes only a valid challenge; secrets are not returned',async()=>{
  const res=response();await webhook({method:'GET',query:{'hub.mode':'subscribe','hub.verify_token':'offline-verify','hub.challenge':'12345'},headers:{}},res);assert.equal(res.statusCode,200);assert.equal(res.body,'12345');
  const denied=response();await webhook({method:'GET',query:{'hub.mode':'subscribe','hub.verify_token':'wrong','hub.challenge':'12345'},headers:{}},denied);assert.equal(denied.statusCode,403);
  const routed=response();await platform({method:'GET',query:{action:'whatsapp_webhook','hub.mode':'subscribe','hub.verify_token':'offline-verify','hub.challenge':'67890'},headers:{}},routed);assert.equal(routed.body,'67890');
});
test('events are bound to WABA and number; status callbacks and stale/future messages are ignored',()=>{
  assert.equal(incomingEvents(payload(sample)).length,1);
  const wrong=payload(sample);wrong.entry[0].id='different';assert.deepEqual(incomingEvents(wrong),[]);
  const wrongNumber=payload(sample);wrongNumber.entry[0].changes[0].value.metadata.phone_number_id='different';assert.deepEqual(incomingEvents(wrongNumber),[]);
  assert.deepEqual(incomingEvents(payload({...sample,timestamp:String(Math.floor(Date.now()/1000)+120)})),[]);
  assert.deepEqual(incomingEvents(payload({...sample,timestamp:String(Math.floor(Date.now()/1000)-90000)})),[]);
  const status=payload(sample);delete status.entry[0].changes[0].value.messages;assert.deepEqual(incomingEvents(status),[]);
});
test('signed webhook does not acknowledge a failed durable write and sends no plaintext phone to the database',async()=>{
  const old=process.env.WHATSAPP_ENABLED;process.env.WHATSAPP_ENABLED='true';
  Object.assign(process.env,{WHATSAPP_NUMBER:'919999999998',OFFICE_CONVERTER_URL:'https://convert.test.invalid',OFFICE_CONVERTER_USERNAME:'worker',OFFICE_CONVERTER_PASSWORD:'offline'});
  let writes=0;const previousFetch=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{
    assert.match(String(url),/\/rest\/v1\/rpc\/wa_ingest/);writes++;assert.ok(!options.body.includes(sample.from));
    const event=JSON.parse(options.body).p_events[0];assert.equal(decrypt(event.payload_ciphertext).from,sample.from);
    return Response.json({message:'Synthetic database outage'},{status:503});
  };
  try {
    const raw=Buffer.from(JSON.stringify(payload(sample))),signature='sha256='+crypto.createHmac('sha256',process.env.WHATSAPP_APP_SECRET).update(raw).digest('hex');
    const res=response();await platform({method:'POST',query:{action:'whatsapp_webhook'},body:raw,headers:{'x-hub-signature-256':signature}},res);
    assert.equal(writes,1);assert.equal(res.statusCode,503);assert.match(res.body.error,/receipt will be retried/);
  }finally{globalThis.fetch=previousFetch;if(old===undefined)delete process.env.WHATSAPP_ENABLED;else process.env.WHATSAPP_ENABLED=old;}
});
test('a print agent and an owner from another shop cannot alter WhatsApp settings',async()=>{
  for(const membership of [{role:'agent'},null]) {
    let settingsTouched=false;
    const client={auth:{async getUser(){return {data:{user:{id:'synthetic-user'}},error:null};}},from(table){
      if(table==='shop_whatsapp_settings')settingsTouched=true;
      const q={select(){return q;},eq(){return q;},async maybeSingle(){return {data:table==='shop_members'?membership:null,error:null};}};return q;
    }};
    await assert.rejects(whatsappSetting(client,{method:'POST',headers:{authorization:'Bearer offline'}},{shopId:'other-shop',enabled:true}),e=>e.status===403);
    assert.equal(settingsTouched,false);
  }
});
test('confirmation capabilities bind exact batch, revision and action',()=>{
  const batch={id:'11111111-1111-4111-a111-111111111111',revision:2};const value=confirmationId(batch,'bw');
  assert.deepEqual(parseConfirmation(value),{...batch,action:'bw'});
  for(const changed of [value.replace(':2:',':1:'),value.replace(':bw:',':color:'),value.replace('11111111-1111','22222222-1111')]) assert.equal(parseConfirmation(changed),null);
});
test('owner settings and worker require authorization before reading data',async()=>{
  const client={auth:{},from(){throw new Error('Unauthorized database request');}};
  await assert.rejects(whatsappSetting(client,{method:'POST',headers:{}},{shopId:'another',enabled:true}),e=>e.status===401);
  assert.deepEqual(await whatsappState(client,'shop'),{ready:false,enabled:false});
  assert.equal(workerAuthorized({headers:{authorization:'Bearer wrong'}}),false);
  assert.equal(workerAuthorized({headers:{authorization:'Bearer offline-worker'}}),true);
  const res=response();await worker({method:'POST',headers:{}},res);assert.equal(res.statusCode,401);
  const routed=response();await platform({method:'POST',query:{action:'whatsapp_worker'},headers:{}},routed);assert.equal(routed.statusCode,401);
  const setting=response();await platform({method:'POST',query:{action:'whatsapp_settings'},body:{shopId:'other',enabled:true},headers:{}},setting);assert.equal(setting.statusCode,401);
});
test('media redirects and arbitrary hosts are rejected; size is bounded while streaming',async()=>{
  assert.equal(mediaUrl('https://lookaside.fbsbx.com/attachment').hostname,'lookaside.fbsbx.com');
  for(const value of ['http://lookaside.fbsbx.com/x','https://lookaside.fbsbx.com.evil/x','https://127.0.0.1/x','https://a@lookaside.fbsbx.com/x','https://lookaside.fbsbx.com:444/x']) assert.throws(()=>mediaUrl(value));
  await assert.rejects(boundedBytes(new Response(new Uint8Array(11)),10),/size limit/);
});
test('PDF page count comes from bytes and MIME spoofing cannot create an order',async()=>{
  const result=await validatePrintDocument(pdf,'application/pdf',{print_type:'bw',paper_size:'A4'});assert.equal(result.pages,3);
  await assert.rejects(validatePrintDocument(Buffer.from('not an image'),'image/png',{print_type:'bw',paper_size:'A4'}),/format/);
  await assert.rejects(validatePrintDocument(pdf,'image/jpeg',{print_type:'bw',paper_size:'A4'}),/format/);
});
test('Office conversion receives one bounded file with credentials only server-side',async()=>{
  Object.assign(process.env,{OFFICE_CONVERTER_URL:'https://convert.test.invalid',OFFICE_CONVERTER_USERNAME:'worker',OFFICE_CONVERTER_PASSWORD:'offline'});
  const output=await convertOffice(Buffer.from('sample document'),'txt',async(url,options)=>{
    assert.equal(String(url),'https://convert.test.invalid/forms/libreoffice/convert');assert.equal(options.redirect,'error');assert.match(options.headers.Authorization,/^Basic /);
    assert.equal(options.body.get('files').name,'document.txt');assert.equal(options.body.get('exportFormFields'),'false');return new Response(pdf,{headers:{'Content-Type':'application/pdf'}});
  });assert.deepEqual(output,pdf);
  await assert.rejects(convertOffice(Buffer.from('x'),'txt',async()=>new Response('bad document',{status:400})),e=>e.status===400);
});
test('received PDF verifies size/checksum and uses actual page count; unsupported ZIP asks for Website',async()=>{
  const sha=crypto.createHash('sha256').update(pdf).digest('base64');let calls=0;
  const event={type:'document',media:{id:'1234',mime:'application/pdf',name:'example.pdf',sha256:sha}};
  const fetcher=async(url,options)=>{calls++;assert.equal(options.redirect,'error');if(String(url).includes('graph.facebook.com')){assert.match(String(url),/phone_number_id=456/);return Response.json({url:'https://lookaside.fbsbx.com/test',mime_type:'application/pdf',file_size:pdf.length,sha256:sha});}return new Response(pdf);};
  const file=await receiveMedia(event,fetcher);assert.equal(file.validated.pages,3);assert.equal(file.name,'example.pdf');assert.equal(calls,2);
  await assert.rejects(receiveMedia({...event,media:{...event.media,sha256:Buffer.alloc(32).toString('base64')}},fetcher),/verification/);
  await assert.rejects(receiveMedia({type:'document',media:{mime:'application/zip'}},fetcher),/Website/);
});
