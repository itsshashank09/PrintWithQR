import crypto from 'node:crypto';
import { authorizeShop, user, rateLimit, secret, hash, fail, BUCKET } from './security.js';
import { integrationReady, SESSION_MS, secureEqual } from './whatsapp-security.js';

export async function whatsappState(client, shopId) {
  if (!integrationReady()) return { enabled:false, ready:false };
  const { data, error } = await client.from('shop_whatsapp_settings').select('enabled').eq('shop_id',shopId).maybeSingle();
  if (error) throw fail(503, 'WhatsApp settings are temporarily unavailable.');
  return { ready:true, enabled:!!data?.enabled };
}
export async function whatsappSetting(client, req, input) {
  const caller = await user(client,req);
  await authorizeShop(client,caller.id,String(input.shopId || ''),true);
  if (req.method === 'GET') return whatsappState(client,input.shopId);
  if (typeof input.enabled !== 'boolean') throw fail(400,'Choose whether WhatsApp is enabled.');
  if (!integrationReady()) throw fail(409,'The central WhatsApp integration needs to be connected and tested first.');
  const { error } = await client.from('shop_whatsapp_settings').upsert({shop_id:input.shopId,enabled:input.enabled,updated_at:new Date().toISOString()});
  if (error) throw fail(503,'Unable to save WhatsApp settings.');
  return {ready:true,enabled:input.enabled};
}
export async function whatsappLink(client,req,input) {
  if (!integrationReady()) throw fail(409,'WhatsApp is not available yet. Use Website upload.');
  await rateLimit(client,req,'whatsapp-connect',10);
  const state = await whatsappState(client,String(input.shopId || ''));
  if (!state.enabled) throw fail(403,'WhatsApp is disabled for this counter.');
  const {data:shop,error} = await client.from('shops').select('id,is_paid,subscription_status,subscription_expires_at,free_prints_used,free_prints_allowed').eq('id',input.shopId).maybeSingle();
  const paid = shop?.is_paid === 1 && shop.subscription_status === 'active' && (!shop.subscription_expires_at || Date.parse(shop.subscription_expires_at)>Date.now());
  const trial = shop?.subscription_status === 'free' && Number(shop.free_prints_used || 0)<Number(shop.free_prints_allowed ?? 10);
  if(error || !shop || !paid && !trial) throw fail(403,'Business is unavailable for new print orders.');
  const token = secret(), expiresAt = new Date(Date.now()+SESSION_MS).toISOString();
  const {error:insertError} = await client.from('wa_connect_tokens').insert({token_hash:hash(token),shop_id:shop.id,expires_at:expiresAt});
  if(insertError) throw fail(503,'Unable to prepare a secure connection.');
  return {url:`https://wa.me/${process.env.WHATSAPP_NUMBER}?text=${encodeURIComponent(`PWQR CONNECT ${token}`)}`,expiresAt};
}
export function workerAuthorized(req) {
  const token = process.env.WHATSAPP_WORKER_SECRET;
  return !!token && secureEqual(req.headers.authorization,`Bearer ${token}`);
}
export const eventIntentId = id => {
  const value = crypto.createHash('sha256').update(`pwqr-whatsapp-intent:${id}`).digest('hex');
  return `${value.slice(0,8)}-${value.slice(8,12)}-4${value.slice(13,16)}-a${value.slice(17,20)}-${value.slice(20,32)}`;
};
// The worker only deletes its own uncommitted, expired/cancelled intents. It
// delegates confirmed orders to the existing queue/terminal retention process.
export async function cleanupWhatsAppFiles(client,now=Date.now()) {
  const {data:files,error} = await client.from('wa_files').select('event_id,intent_id,session_id,shop_id,print_upload_intents!inner(id,object_key,order_id,cleaned_at,expires_at)').is('print_upload_intents.order_id',null).is('print_upload_intents.cleaned_at',null).limit(20);
  if(error) throw fail(503,'Unable to check WhatsApp staging retention.');
  let removed=0;
  for(const file of files || []) {
    const intent=file.print_upload_intents;
    const {data:session,error:sessionError}=await client.from('wa_sessions').select('id,expires_at').eq('id',file.session_id).maybeSingle();
    if(sessionError) throw fail(503,'Unable to verify staging retention.');
    const {data:batches,error:batchError}=await client.from('wa_batches').select('status,expires_at').eq('session_id',file.session_id).contains('items',[{intent_id:file.intent_id}]);
    if(batchError) throw fail(503,'Unable to verify staging retention.');
    const expired=Date.parse(intent.expires_at)<=now || !session || Date.parse(session.expires_at)<=now || batches?.some(batch=>batch.status==='cancelled');
    if(!expired) continue;
    // Any confirmed reference is a hard stop, including a concurrent confirmation.
    const {data:current,error:checkError}=await client.from('print_upload_intents').select('order_id').eq('id',file.intent_id).maybeSingle();
    if(checkError || current?.order_id) continue;
    const {error:removeError}=await client.storage.from(BUCKET).remove([intent.object_key]);
    if(removeError) throw fail(503,'WhatsApp file deletion will be retried.');
    const {error:markError}=await client.from('print_upload_intents').update({cleaned_at:new Date(now).toISOString()}).eq('id',file.intent_id).is('order_id',null);
    if(markError) throw fail(503,'WhatsApp file deletion will be retried.');
    removed++;
  }
  return removed;
}
