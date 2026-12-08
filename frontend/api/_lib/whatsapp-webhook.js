import { db, fail } from './security.js';
import { waitUntil } from '@vercel/functions';
import { runWhatsAppWorker } from './whatsapp-worker.js';
import { integrationReady, signedWebhook, rawBody, incomingEvents, encrypt, keyedHash, WEBHOOK_LIMIT, secureEqual } from './whatsapp-security.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Robots-Tag','noindex, nofollow, nosnippet, noimageindex');
  try {
    if(req.method==='GET') {
      if(req.query?.['hub.mode']!=='subscribe' || !process.env.WHATSAPP_VERIFY_TOKEN || !secureEqual(req.query?.['hub.verify_token'],process.env.WHATSAPP_VERIFY_TOKEN)) throw fail(403,'Verification denied.');
      const challenge=req.query['hub.challenge'];
      if(typeof challenge!=='string' || !/^\d{1,100}$/.test(challenge)) throw fail(400,'Invalid challenge.');
      res.setHeader('Content-Type','text/plain'); return res.status(200).end(challenge);
    }
    if(req.method!=='POST') throw fail(405,'Method not allowed.');
    const raw=await rawBody(req);
    if(raw.length>WEBHOOK_LIMIT) throw fail(413,'Webhook too large.');
    if(!signedWebhook(raw,req.headers['x-hub-signature-256'])) throw fail(401,'Signature verification failed.');
    if(!integrationReady()) throw fail(503,'WhatsApp intake is disabled.');
    let payload; try {payload=JSON.parse(raw.toString('utf8'));} catch {throw fail(400,'Invalid JSON.');}
    const events=incomingEvents(payload).map(message=>({id:message.id,sender_hash:keyedHash('sender',message.from),event_at:message.at,payload_ciphertext:encrypt(message)}));
    if(events.length) {
      const {error}=await db().rpc('wa_ingest',{p_events:events});
      if(error) throw fail(503,'Message receipt will be retried.');
      waitUntil(runWhatsAppWorker(db()).catch(error=>console.error('[whatsapp-background]',error.code || error.name)));
    }
    // Only acknowledge after durable persistence. A separate worker retries failures.
    return res.status(200).json({received:true});
  } catch(error) {
    if(!error.status) console.error('[whatsapp-webhook]',error.code || error.name);
    return res.status(error.status || 503).json({error:error.status ? error.message : 'Webhook temporarily unavailable.'});
  }
}
