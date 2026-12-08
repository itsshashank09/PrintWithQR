// Generated files only. No existing customer document or order is read.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {createClient} from '@supabase/supabase-js';
import {PDFDocument} from 'pdf-lib';
import {uploadResumable} from '../frontend/src/utils/resumableUpload.mjs';
import {Upload as TusUpload} from '../frontend/node_modules/tus-js-client/lib.esm/node/index.js';

const env=parseEnv(readFileSync(new URL('../.env',import.meta.url),'utf8'));
const projectUrl=env.SUPABASE_URL||env.VITE_SUPABASE_URL;
assert.equal(new URL(projectUrl).hostname,'lvtmbhxjkuocohcdwclu.supabase.co');
const client=createClient(projectUrl,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const key=`upload-speed-review-${crypto.randomUUID()}/generated.pdf`;
const storage=client.storage.from('print-jobs'),checks=[];
const ok=result=>{if(result.error)throw Error(result.error.message);return result.data;};
let created=false,completed=false;
try {
  const pdf=await PDFDocument.create();pdf.addPage([200,300]);const raw=await pdf.save();
  const bytes=Buffer.concat([Buffer.from(raw),Buffer.alloc(7*1048576,32)]);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(),1);
  const signed=ok(await storage.createSignedUploadUrl(key,{upsert:false}));created=true;
  const urlToken=new URL(signed.signedUrl).searchParams.get('token');console.log(JSON.stringify({tokenSegments:urlToken.split('.').length,sdkTokenMatches:urlToken===signed.token,tokenLength:urlToken.length}));
  const intent={uploadUrl:signed.signedUrl},state={},controller=new AbortController();
  let chunks=0;
  class PauseAfterChunk extends TusUpload {
    constructor(file,options){super(file,{...options,onError:error=>{const body=error.originalResponse?.getBody?.()||'';try{const parsed=JSON.parse(body);console.log(JSON.stringify({status:error.originalResponse?.getStatus?.(),code:parsed.code,error:parsed.error,message:String(parsed.message||'').replace(/https?:\S+|[A-Za-z0-9_-]{40,}/g,'[redacted]')}));}catch{console.log('Non-JSON storage rejection');}options.onError(error);},onChunkComplete:(_size,accepted,total)=>{if(accepted<total){chunks++;controller.abort();}}});}
  }
  const started=performance.now();
  await assert.rejects(uploadResumable({intent,projectUrl,file:bytes,mime:'application/pdf',state,signal:controller.signal,loadTus:async()=>({Upload:PauseAfterChunk})}),{name:'AbortError'});
  assert.ok(state.url&&chunks===1);checks.push('Signed upload accepts one 6 MiB chunk, pauses and retains its upload URL in memory');
  let resumedAt=0;
  await uploadResumable({intent,projectUrl,file:bytes,mime:'application/pdf',state,signal:new AbortController().signal,onProgress:p=>{if(!resumedAt&&p)resumedAt=p;},loadTus:async()=>({Upload:TusUpload})});
  assert.ok(resumedAt>=80);checks.push('Retry resumes the stored chunk rather than starting the file again');
  const downloaded=ok(await storage.download(key));
  assert.equal(crypto.createHash('sha256').update(Buffer.from(await downloaded.arrayBuffer())).digest('hex'),crypto.createHash('sha256').update(bytes).digest('hex'));
  checks.push('The generated 7 MiB PDF is stored byte-for-byte unchanged');
  const withoutToken=await fetch(`${projectUrl}/storage/v1/object/authenticated/print-jobs/${key}`);
  assert.ok(!withoutToken.ok);checks.push('Anonymous file download remains denied');
  completed=true;
  writeFileSync('tmp/resumable-storage-verification-20261027.json',JSON.stringify({checks,bytes:bytes.length,elapsedSeconds:Number(((performance.now()-started)/1000).toFixed(2)),note:'One generated file from this workstation; not a customer speed guarantee.'},null,2));
} finally {
  if(created){ok(await storage.remove([key]));const found=ok(await storage.list(key.split('/')[0]));assert.equal(found.length,0);}
  console.log(JSON.stringify({passed:completed,checks,generatedFileRemoved:created}));
}
