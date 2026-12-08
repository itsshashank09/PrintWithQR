import crypto from 'node:crypto';
import { fail, MAX_BYTES } from './security.js';
import { validatePrintDocument } from './print-document.js';

const OFFICE = new Map([
  ['application/msword','doc'], ['application/vnd.ms-excel','xls'], ['application/vnd.ms-powerpoint','ppt'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document','docx'],
  ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','xlsx'],
  ['application/vnd.openxmlformats-officedocument.presentationml.presentation','pptx'], ['text/plain','txt'],
]);
const PRINT = new Map([['application/pdf','pdf'],['image/png','png'],['image/jpeg','jpg']]);
export async function boundedBytes(response, limit = MAX_BYTES) {
  if (!response.ok) throw fail(response.status >= 500 || response.status === 429 ? 503 : 400, 'File service is temporarily unavailable.');
  if (Number(response.headers.get('content-length')) > limit) { await response.body?.cancel(); throw fail(400, 'File exceeds the size limit.'); }
  const reader = response.body?.getReader();
  if (!reader) throw fail(400, 'File is empty.');
  let size = 0; const chunks = [];
  try {
    while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > limit) throw fail(400, 'File exceeds the size limit.'); chunks.push(Buffer.from(value)); }
  } catch (e) { await reader.cancel(); throw e; }
  if (!size) throw fail(400, 'File is empty.');
  return Buffer.concat(chunks, size);
}
export function mediaUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !['lookaside.fbsbx.com','mmg.whatsapp.net'].includes(url.hostname) && !url.hostname.endsWith('.fbcdn.net')) throw fail(400, 'Untrusted media URL.');
  return url;
}
export async function graph(path, options = {}, fetcher = fetch) {
  const version = process.env.WHATSAPP_GRAPH_VERSION;
  if (!/^v\d+\.0$/.test(version || '')) throw fail(503, 'WhatsApp API version is not configured.');
  return fetcher(`https://graph.facebook.com/${version}/${path}`, { ...options, redirect: 'error', signal: AbortSignal.timeout(20000), headers: { ...options.headers, Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` } });
}
export async function convertOffice(bytes, extension, fetcher = fetch) {
  const base = new URL(process.env.OFFICE_CONVERTER_URL || 'https://not-configured.invalid');
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) throw fail(503, 'PDF conversion is not configured.');
  const form = new FormData();
  // Never pass the original filename, URL, macros, passwords, or arbitrary converter options.
  form.append('files', new Blob([bytes]), `document.${extension}`);
  form.append('exportFormFields','false');
  const authorization = 'Basic ' + Buffer.from(`${process.env.OFFICE_CONVERTER_USERNAME}:${process.env.OFFICE_CONVERTER_PASSWORD}`).toString('base64');
  let response;
  try { response = await fetcher(new URL('/forms/libreoffice/convert',base), { method:'POST',body:form,headers:{Authorization:authorization},redirect:'error',signal:AbortSignal.timeout(80000) }); }
  catch { throw fail(503, 'PDF conversion is busy. Your file will be retried.'); }
  if (response.status === 400) throw fail(400, 'This Office document cannot be converted. Send an unlocked PDF instead.');
  if (response.headers.get('content-type')?.split(';')[0] !== 'application/pdf') throw fail(503, 'PDF conversion is temporarily unavailable.');
  return boundedBytes(response);
}
export async function receiveMedia(message, fetcher = fetch) {
  const mime = message.media.mime, extension = PRINT.get(mime) || OFFICE.get(mime);
  if (!extension) throw fail(400, 'Send a PDF, JPG, PNG, Word, Excel, PowerPoint or text document. ZIPs use Upload via Website.');
  const limit = message.type === 'image' ? 5 * 1024 * 1024 : MAX_BYTES;
  const metadataResponse = await graph(`${message.media.id}?phone_number_id=${encodeURIComponent(process.env.WHATSAPP_PHONE_NUMBER_ID)}`, {}, fetcher);
  if (!metadataResponse.ok) throw fail(503, 'Unable to receive the file.');
  const metadata = await metadataResponse.json();
  if (metadata.mime_type !== mime || !Number.isInteger(metadata.file_size) || metadata.file_size < 1 || metadata.file_size > limit) throw fail(400, 'File format or size is not supported. Use Website upload for larger images.');
  const url = mediaUrl(metadata.url);
  const response = await fetcher(url, { headers:{Authorization:`Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`},redirect:'error',signal:AbortSignal.timeout(30000) });
  let bytes = await boundedBytes(response, limit);
  if (bytes.length !== metadata.file_size) throw fail(400, 'The file download was incomplete. Send it again.');
  const digest = crypto.createHash('sha256').update(bytes).digest();
  for (const checksum of [metadata.sha256, message.media.sha256].filter(Boolean)) {
    const expected = /^[a-f0-9]{64}$/i.test(checksum) ? Buffer.from(checksum,'hex') : Buffer.from(checksum,'base64');
    if (expected.length !== 32 || !crypto.timingSafeEqual(digest,expected)) throw fail(400, 'File verification failed. Send it again.');
  }
  let outputMime = mime;
  const converted = OFFICE.has(mime);
  if (converted) {
    const ole = Buffer.from([208,207,17,224,161,177,26,225]);
    if (['doc','xls','ppt'].includes(extension) && !bytes.subarray(0,8).equals(ole) || ['docx','xlsx','pptx'].includes(extension) && !bytes.subarray(0,4).equals(Buffer.from([80,75,3,4]))) throw fail(400, 'Office format does not match this file.');
    bytes = await convertOffice(bytes, extension, fetcher); outputMime = 'application/pdf';
  }
  const name = Array.from(message.media.name).map(char=>char.charCodeAt(0)<32 || char.charCodeAt(0)===127 || '\\/'.includes(char)?'_':char).join('').slice(0,130);
  const outputExtension = converted ? 'pdf' : extension;
  const fileName = `${name.replace(/\.[^.]+$/,'')}.${outputExtension}`;
  const validated = await validatePrintDocument(bytes,outputMime,{print_type:'bw',paper_size:'A4',duplex:false});
  validated.print_options = { ...validated.print_options, source:'whatsapp', ...(converted ? {convertedFrom:extension} : {}) };
  return { bytes, mime:outputMime, extension:outputExtension, name:fileName, validated };
}
