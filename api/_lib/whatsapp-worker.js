import { fail, hash, secret, BUCKET } from './security.js';
import { encrypt, decrypt, keyedHash, confirmationId, parseConfirmation } from './whatsapp-security.js';
import { eventIntentId, cleanupWhatsAppFiles } from './whatsapp-service.js';
import { receiveMedia, graph } from './whatsapp-media.js';
import { validatePrintDocument } from './print-document.js';

async function rpc(client,name,args={}) {
  const {data,error}=await client.rpc(name,args);
  if(error) {
    const safe=['Connection expired','Connection already used','Stale connection','WhatsApp disabled','Upload expired','Upload already used','Batch full','Batch expired','Files changed; review latest confirmation','Price changed; review a new submission','Shop unavailable.','Not enough trial pages.','Color printing unavailable.','Invalid rate.'];
    if(safe.includes(error.message)) throw fail(409,error.message+'. Scan the shop QR again or use Website upload.');
    throw fail(503,'WhatsApp processing will be retried.');
  }
  return data;
}
async function queueReply(client,event,key,content) {
  const payload={messaging_product:'whatsapp',recipient_type:'individual',to:event.from,...content};
  const {error}=await client.from('wa_outbox').upsert({id:key,payload_ciphertext:encrypt(payload),expires_at:new Date(Date.parse(event.at)+24*3600000).toISOString()},{onConflict:'id',ignoreDuplicates:true});
  if(error) throw fail(503,'Unable to queue a reply.');
}
const textReply = text => ({type:'text',text:{body:text,preview_url:false}});
const safeLabel = value => Array.from(String(value || '')).map(char=>char.charCodeAt(0)<32 || char.charCodeAt(0)===127 || '*_~`'.includes(char)?' ':char).join('').slice(0,100);

async function batchReply(client,event,batch) {
  if(batch.status==='confirmed') {
    const token=decrypt(batch.access_ciphertext);
    const link=`https://www.printwithqr.in/order/${batch.order_ids[0]}#track=${encodeURIComponent(token)}`;
    return queueReply(client,event,`confirmed:${batch.id}`,textReply(`Sent ${batch.items.length} file(s) to the selected shop. Pay at the counter. Waiting orders expire after 10 minutes. Track every file: ${link}`));
  }
  if(batch.status==='cancelled') return queueReply(client,event,`cancelled:${batch.id}`,textReply('Submission cancelled. These unsubmitted files will be removed. Scan the shop QR to start again.'));
  const {data:shop,error}=await client.from('shops').select('name,address,bw_rate,color_rate,color_enabled').eq('id',batch.shop_id).single();
  if(error) throw fail(503,'Unable to verify the destination shop.');
  const pages=batch.items.reduce((total,item)=>total+item.pages,0);
  const files=batch.items.map((item,i)=>`${i+1}. ${safeLabel(item.name).slice(0,40)} (${item.pages} page${item.pages===1?'':'s'})`).join('\n');
  const body=`Confirm the destination:\n${safeLabel(shop.name)}\n${safeLabel(shop.address==='Not Provided'?'':shop.address)}\n\n${files}\n\n${pages} pages · A4 · single sided · all pages\nB&W: ₹${(pages*Number(batch.quoted_bw_rate)).toFixed(2)}${shop.color_enabled!==0?` · Colour: ₹${(pages*Number(batch.quoted_color_rate)).toFixed(2)}`:''}\nPay at the counter. Tap Send only if this is the right shop. Add more files before confirming (up to 10). Use Website for other print options.`;
  const buttons=[{type:'reply',reply:{id:confirmationId(batch,'bw'),title:'Send B&W'}}];
  if(shop.color_enabled!==0) buttons.push({type:'reply',reply:{id:confirmationId(batch,'color'),title:'Send Colour'}});
  buttons.push({type:'reply',reply:{id:confirmationId(batch,'cancel'),title:'Cancel'}});
  return queueReply(client,event,`review:${batch.id}:${batch.revision}`,{type:'interactive',interactive:{type:'button',body:{text:body.slice(0,1024)},action:{buttons}}});
}

export async function processMessage(client,row,fetcher=fetch) {
  const event=decrypt(row.payload_ciphertext);
  if(keyedHash('sender',event.from)!==row.sender_hash || event.id!==row.id || Date.parse(event.at)!==Date.parse(row.event_at)) throw fail(400,'Message integrity check failed.');
  const connect=event.type==='text' && event.text?.match(/^PWQR CONNECT ([A-Za-z0-9_-]{43})$/);
  if(connect) {
    const session=await rpc(client,'wa_connect',{p_token_hash:hash(connect[1]),p_sender_hash:row.sender_hash,p_at:event.at});
    const {data:shop,error}=await client.from('shops').select('name,address').eq('id',session.shop_id).single();
    if(error) throw fail(503,'Unable to verify the shop.');
    await queueReply(client,event,`connect:${event.id}`,textReply(`Connected to ${safeLabel(shop.name)}${shop.address && shop.address!=='Not Provided'?` · ${safeLabel(shop.address)}`:''}. Send up to 10 PDFs, images or Office documents, then confirm the shop and price. This connection lasts 15 minutes from opening the link. Office files convert to PDF. PrintWithQR deletes waiting files after 10 minutes; WhatsApp/Meta may retain their own copies. Scan another shop QR and send its connection message to switch shops.`));
    return;
  }
  const confirm=event.type==='interactive' && parseConfirmation(event.button);
  if(confirm) {
    const batch=await rpc(client,'wa_confirm',{p_batch:confirm.id,p_sender_hash:row.sender_hash,p_revision:confirm.revision,p_type:confirm.action,p_at:event.at});
    await batchReply(client,event,batch); return;
  }
  if(!event.media) {
    await queueReply(client,event,`help:${event.id}`,textReply('Scan your shop’s PrintWithQR QR code, choose WhatsApp, and send the prefilled connection message. Then send PDFs, images or Office files and tap the latest shop confirmation.')); return;
  }
  const {data:session,error:sessionError}=await client.from('wa_sessions').select('*').eq('sender_hash',row.sender_hash).maybeSingle();
  if(sessionError) throw fail(503,'Unable to check the shop connection.');
  if(!session || Date.parse(session.expires_at)<=Date.now() || Date.parse(event.at)<Date.parse(session.connected_at) || Date.parse(event.at)>Date.parse(session.expires_at)) throw fail(409,'Your shop connection expired. Scan the shop QR and send its connection message again.');
  const {data:setting,error:settingError}=await client.from('shop_whatsapp_settings').select('enabled').eq('shop_id',session.shop_id).maybeSingle();
  if(settingError) throw fail(503,'Unable to verify the shop.');
  if(!setting?.enabled) throw fail(409,'This shop disabled WhatsApp. Use its Website upload option.');
  const {data:previous,error:previousError}=await client.from('wa_files').select('validated_item,session_id').eq('event_id',event.id).maybeSingle();
  if(previousError) throw fail(503,'Unable to recover file processing.');
  if(previous && previous.session_id!==session.id) throw fail(409,'This file belonged to an earlier shop connection. Send it again after connecting to the right shop.');
  let item=previous?.validated_item;
  if(!item) {
    const {data:pending,error:pendingError}=await client.from('wa_batches').select('items').eq('session_id',session.id).eq('status','pending').maybeSingle();
    if(pendingError) throw fail(503,'Unable to check this submission.');
    if(pending?.items?.length>=10) throw fail(409,'This submission has 10 files. Confirm it before sending more.');
    const intentId=eventIntentId(event.id), tokenHash=keyedHash('intent',event.id);
    const {data:existing,error:existingError}=await client.from('print_upload_intents').select('*').eq('id',intentId).maybeSingle();
    if(existingError) throw fail(503,'Unable to recover the upload.');
    if(existing && (existing.shop_id!==session.shop_id || existing.token_hash!==tokenHash || existing.order_id || existing.cleaned_at || Date.parse(existing.expires_at)<=Date.now())) throw fail(409,'This file belongs to an earlier submission. Send it again after connecting to the shop.');
    let file,stored=false;
    if(existing) {
      const {data:blob}=await client.storage.from(BUCKET).download(existing.object_key);
      if(blob) {
        if(blob.size!==Number(existing.byte_size)) throw fail(409,'Upload recovery failed. Send this file again.');
        const bytes=Buffer.from(await blob.arrayBuffer());
        file={bytes,mime:existing.mime_type,name:existing.file_name,extension:existing.object_key.split('.').pop(),validated:await validatePrintDocument(bytes,existing.mime_type,{print_type:'bw',paper_size:'A4',duplex:0})};
        file.validated.print_options.source='whatsapp';stored=true;
      }
    }
    if(!file) file=await receiveMedia(event,fetcher);
    const objectKey=`${session.shop_id}/${intentId}.${file.extension}`;
    const {error:intentError}=await client.from('print_upload_intents').upsert({id:intentId,shop_id:session.shop_id,object_key:objectKey,token_hash:tokenHash,file_name:file.name,mime_type:file.mime,byte_size:file.bytes.length,expires_at:session.expires_at},{onConflict:'id',ignoreDuplicates:true});
    if(intentError) throw fail(503,'Unable to prepare private file storage.');
    if(!stored) {
      if(existing) {
        const {error:repairError}=await client.from('print_upload_intents').update({byte_size:file.bytes.length}).eq('id',intentId).is('order_id',null);
        if(repairError) throw fail(503,'Unable to recover the upload.');
      }
      const {error:uploadError}=await client.storage.from(BUCKET).upload(objectKey,file.bytes,{contentType:file.mime,upsert:false});
      if(uploadError) throw fail(503,'File upload will be retried.');
    }
    item={intent_id:intentId,token_hash:tokenHash,name:file.name,...file.validated};
    const {error:fileError}=await client.from('wa_files').upsert({event_id:event.id,intent_id:intentId,session_id:session.id,shop_id:session.shop_id,validated_item:item},{onConflict:'event_id',ignoreDuplicates:true});
    if(fileError) throw fail(503,'Unable to recover uploaded file metadata.');
  }
  const receiptToken=secret();
  const batch=await rpc(client,'wa_stage',{p_sender_hash:row.sender_hash,p_session:session.id,p_at:event.at,p_item:item,p_access_hash:hash(receiptToken),p_access_ciphertext:encrypt(receiptToken)});
  await batchReply(client,event,batch);
}

export async function runWhatsAppWorker(client,fetcher=fetch) {
  const started=Date.now(); let processed=0, replies=0, retrying=0;
  for(let n=0;n<10 && Date.now()-started<80000;n++) {
    const event=await rpc(client,'wa_claim_event'); if(!event) break;
    let failure=null;
    try { await processMessage(client,event,fetcher); processed++; }
    catch(error) {
      if(error.status && error.status<500) {
        await queueReply(client,decrypt(event.payload_ciphertext),`error:${event.id}`,textReply(error.message));
      } else {
        failure='PROCESSING_RETRY'; retrying++;
        if(event.attempts>=4) await queueReply(client,decrypt(event.payload_ciphertext),`error:${event.id}`,textReply('We could not process this file after retrying. No new order was confirmed. Please use Website upload or send an unlocked PDF again.'));
      }
    }
    await rpc(client,'wa_finish_event',{p_id:event.id,p_lease:event.lease_id,p_error:failure});
  }
  for(let i=0;i<20 && Date.now()-started<230000;i++) {
    const reply=await rpc(client,'wa_claim_reply'); if(!reply) break;
    let sent=false,stale=false;
    const review=reply.id.match(/^review:([0-9a-f-]{36}):(\d+)$/);
    if(review) {
      const {data:current,error:currentError}=await client.from('wa_batches').select('status,revision,expires_at').eq('id',review[1]).maybeSingle();
      if(currentError) throw fail(503,'Unable to verify the current confirmation.');
      stale=!current || current.status!=='pending' || current.revision!==Number(review[2]) || Date.parse(current.expires_at)<=Date.now();
    }
    try {
      if(!stale) {
        const response=await graph(`${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(decrypt(reply.payload_ciphertext))},fetcher);
        if(response.ok) {sent=true;replies++;}
      }
    } catch { /* Durable outbox retries; never log message content or provider tokens. */ }
    const {error}=await client.from('wa_outbox').update({status:sent?'sent':stale || reply.attempts>=4?'failed':'queued',payload_ciphertext:sent || stale || reply.attempts>=4?null:reply.payload_ciphertext,lease_until:null,available_at:new Date(Date.now()+30000*reply.attempts).toISOString(),error_code:sent?null:stale?'OUTDATED_REVIEW':'DELIVERY_RETRY'}).eq('id',reply.id).eq('lease_id',reply.lease_id);
    if(error) throw fail(503,'Unable to record reply delivery.');
  }
  const removed=await cleanupWhatsAppFiles(client);
  await rpc(client,'wa_prune');
  return {processed,replies,retrying,removed};
}
