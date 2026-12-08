import crypto from 'node:crypto';
import { fail } from './security.js';

export const SESSION_MS = 15 * 60 * 1000;
export const WEBHOOK_LIMIT = 1024 * 1024;
export function integrationReady(env = process.env) {
  return env.WHATSAPP_ENABLED === 'true' && ['WHATSAPP_APP_ID','WHATSAPP_APP_SECRET','WHATSAPP_VERIFY_TOKEN','WHATSAPP_ACCESS_TOKEN','WHATSAPP_PHONE_NUMBER_ID','WHATSAPP_WABA_ID','WHATSAPP_NUMBER','WHATSAPP_GRAPH_VERSION','WHATSAPP_DATA_KEY','WHATSAPP_WORKER_SECRET','OFFICE_CONVERTER_URL','OFFICE_CONVERTER_USERNAME','OFFICE_CONVERTER_PASSWORD'].every(key => !!env[key])
    && /^\d{8,15}$/.test(env.WHATSAPP_NUMBER) && /^v\d+\.0$/.test(env.WHATSAPP_GRAPH_VERSION)
    && Buffer.from(env.WHATSAPP_DATA_KEY || '', 'base64url').length === 32
    && env.OFFICE_CONVERTER_URL?.startsWith('https://');
}
function key() {
  const value = Buffer.from(process.env.WHATSAPP_DATA_KEY || '', 'base64url');
  if (value.length !== 32) throw fail(503, 'WhatsApp setup is incomplete.');
  return value;
}
export const keyedHash = (purpose, value) => crypto.createHmac('sha256', key()).update(`${purpose}:${value}`).digest('hex');
export function encrypt(value) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url');
}
export function decrypt(value) {
  const bytes = Buffer.from(value, 'base64url');
  const cipher = crypto.createDecipheriv('aes-256-gcm', key(), bytes.subarray(0, 12));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8'));
}
export function secureEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || Buffer.byteLength(a) !== Buffer.byteLength(b)) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
export function signedWebhook(raw, signature, appSecret = process.env.WHATSAPP_APP_SECRET) {
  if (!appSecret || !/^sha256=[a-f0-9]{64}$/.test(signature || '')) return false;
  return secureEqual(signature, 'sha256=' + crypto.createHmac('sha256', appSecret).update(raw).digest('hex'));
}
export async function rawBody(req) {
  // Never serialize a parsed object: signature verification needs the exact wire bytes.
  // Vercel's body helper is a lazy getter. Do not invoke it before reading the stream.
  const property = Object.getOwnPropertyDescriptor(req, 'body');
  if (property && 'value' in property && Buffer.isBuffer(property.value)) return property.value;
  if (property && 'value' in property && typeof property.value === 'string') return Buffer.from(property.value);
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > WEBHOOK_LIMIT) throw fail(413, 'Webhook too large.');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
export function incomingEvents(payload, now = Date.now()) {
  if (payload?.object !== 'whatsapp_business_account') throw fail(400, 'Invalid webhook.');
  const result = [];
  for (const entry of payload.entry || []) {
    if (String(entry.id) !== process.env.WHATSAPP_WABA_ID) continue;
    for (const change of entry.changes || []) {
      const value = change.value;
      if (change.field !== 'messages' || String(value?.metadata?.phone_number_id) !== process.env.WHATSAPP_PHONE_NUMBER_ID || value.messaging_product !== 'whatsapp') continue;
      for (const m of value.messages || []) {
        const at = Number(m.timestamp) * 1000;
        if (!/^\d{8,15}$/.test(m.from || '') || typeof m.id !== 'string' || !m.id || m.id.length > 200 || !Number.isFinite(at)) throw fail(400, 'Invalid message.');
        if (at > now + 60000 || at < now - 24 * 3600000) continue;
        if (result.length >= 100) throw fail(413, 'Too many messages.');
        const message = { id: m.id, from: m.from, at: new Date(at).toISOString(), type: m.type };
        if (m.type === 'text') message.text = String(m.text?.body || '').slice(0, 512).trim();
        if (m.type === 'interactive') message.button = String(m.interactive?.button_reply?.id || '').slice(0, 256);
        if (m.type === 'image' || m.type === 'document') {
          const media = m[m.type];
          if (!/^\d{1,30}$/.test(media?.id || '')) throw fail(400, 'Invalid media.');
          message.media = { id: media.id, mime: String(media.mime_type || ''), sha256: String(media.sha256 || ''), name: String(media.filename || `image-${media.id}`).slice(0, 150) };
        }
        result.push(message);
      }
    }
  }
  return result;
}
export function confirmationId(batch, action) {
  const prefix = `PWQR:${batch.id}:${batch.revision}:${action}`;
  return `${prefix}:${crypto.createHmac('sha256', key()).update(prefix).digest('base64url')}`;
}
export function parseConfirmation(value) {
  const match = String(value || '').match(/^PWQR:([0-9a-f-]{36}):(\d{1,3}):(bw|color|cancel):([A-Za-z0-9_-]{43})$/);
  if (!match) return null;
  const batch = { id: match[1], revision: Number(match[2]) };
  return secureEqual(value, confirmationId(batch, match[3])) ? { ...batch, action: match[3] } : null;
}
