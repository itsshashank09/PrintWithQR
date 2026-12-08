// Run only after approval for the ZIP backend rollout. Never print credentials.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';
const env=parseEnv(readFileSync(new URL('../.env',import.meta.url),'utf8'));
const client=createClient(env.SUPABASE_URL||env.VITE_SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const before=await client.storage.getBucket('print-jobs');if(before.error)throw before.error;
assert.equal(before.data.public,false,'The upload bucket must remain private.');
assert.equal(before.data.file_size_limit,52428800,'Preserve the existing 50 MB limit.');
const types=[...new Set([...(before.data.allowed_mime_types||[]),'application/zip'])];
if(!process.argv.includes('--apply')) {
  console.log('Proposed change: allow application/zip alongside existing file types; preserve private access and 50 MB limit. No change applied.');
} else {
  const result=await client.storage.updateBucket('print-jobs',{public:false,fileSizeLimit:before.data.file_size_limit,allowedMimeTypes:types});if(result.error)throw result.error;
  const after=await client.storage.getBucket('print-jobs');if(after.error)throw after.error;
  assert.equal(after.data.public,false);assert.equal(after.data.file_size_limit,before.data.file_size_limit);
  assert.deepEqual([...after.data.allowed_mime_types].sort(),types.sort());
  console.log('Verified ZIP enabled; bucket remains private with the same 50 MB limit.');
}
