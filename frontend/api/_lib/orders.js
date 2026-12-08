import { db, headers, body, hash, fail, BUCKET, MAX_BYTES, rateLimit } from './security.js';
import { validatePrintDocument } from './print-document.js';
import { mapWithConcurrency } from './concurrency.js';
import { MAX_UPLOAD_FILES, uploadSelectionError } from './upload-limits.js';

export async function createSecureOrders(req, res) {
  try {
    headers(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') throw fail(405, 'Method not allowed.');
    const input = body(req);
    const { shopId, orders, customerToken } = input;
    if (typeof shopId !== 'string' || !Array.isArray(orders) || orders.length < 1 || orders.length > MAX_UPLOAD_FILES) throw fail(400, 'Select 1–25 documents.');
    if (new Set(orders.map(item => item?.intentId)).size !== orders.length) throw fail(400, 'Each document may appear only once.');
    if (typeof customerToken !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(customerToken)) throw fail(401, 'A secure order session is required. Please refresh.');
    const client = db();
    await rateLimit(client, req, 'order', 25);
    const intents = await mapWithConcurrency(orders, 2, async item => {
      if (!/^[0-9a-f-]{36}$/i.test(item.intentId || '') || typeof item.intentToken !== 'string' || item.intentToken.length !== 43) throw fail(403, 'Invalid upload authorization.');
      const { data: intent, error } = await client.from('print_upload_intents').select('*').eq('id', item.intentId).eq('shop_id', shopId).eq('token_hash', hash(item.intentToken)).maybeSingle();
      if (error) throw fail(503, 'Unable to verify upload.');
      if (!intent) throw fail(403, 'Upload does not belong to this order session.');
      return intent;
    });
    // Existing completed submissions remain replayable after a response loss.
    if (!intents.every(intent => intent.order_id)) {
      const limitError = uploadSelectionError(intents.map(intent => Number(intent.byte_size)));
      if (limitError) throw fail(400, limitError);
    }
    // Two independent files at a time: reduce round trips without buffering the
    // entire batch or trusting client-supplied page counts/file headers.
    const items = await mapWithConcurrency(orders, 2, async (item, batchIndex) => {
      const intent = intents[batchIndex];
      // A retry reuses the validated item; the RPC checks the original customer token.
      if (intent.order_id) {
        return { intent_id: intent.id, token_hash: intent.token_hash, pages: 1, print_type: 'bw', paper_size: 'A4', duplex: 0, print_options: {} };
      }
      if (Date.parse(intent.expires_at) < Date.now()) throw fail(410, 'Upload authorization expired. Upload the file again.');
      const { data: blob, error: downloadError } = await client.storage.from(BUCKET).download(intent.object_key);
      if (downloadError || !blob) throw fail(400, 'Document upload is incomplete.');
      if (blob.size !== Number(intent.byte_size) || blob.size > MAX_BYTES) throw fail(400, 'Document size does not match the authorized upload.');
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return { intent_id: intent.id, token_hash: intent.token_hash, ...await validatePrintDocument(bytes, intent.mime_type, item, batchIndex) };
    });
    const { data, error } = await client.rpc('commit_print_orders', { p_shop_id: shopId, p_items: items, p_access_hash: hash(customerToken) });
    if (error) {
      const safe = ['Upload authorization expired.','Upload already used.','Shop unavailable.','Not enough trial pages.','Color printing unavailable.','Invalid rate.'];
      throw fail(409, safe.includes(error.message) ? error.message : 'Unable to place the order. Refresh and try again.');
    }
    return res.json({ success: true, orderIds: data });
  } catch (error) {
    if (!error.status) console.error('[orders] Operation failed:', error.code || error.name);
    return res.status(error.status || 503).json({ error: error.status ? error.message : 'Service is temporarily unavailable.' });
  }
}
