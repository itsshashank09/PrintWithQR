import { db, fail } from './security.js';
import { integrationReady } from './whatsapp-security.js';
import { workerAuthorized } from './whatsapp-service.js';
import { runWhatsAppWorker } from './whatsapp-worker.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Robots-Tag','noindex, nofollow, nosnippet');
  try {
    if(!['GET','POST'].includes(req.method)) throw fail(405,'Method not allowed.');
    if(!workerAuthorized(req)) throw fail(401,'Worker authorization required.');
    if(!integrationReady()) throw fail(409,'WhatsApp intake is disabled.');
    return res.json({success:true,...await runWhatsAppWorker(db())});
  } catch(error) {
    if(!error.status) console.error('[whatsapp-worker]',error.code || error.name);
    return res.status(error.status || 503).json({error:error.status?error.message:'Worker will retry.'});
  }
}
