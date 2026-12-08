// Run only after production promotion and RLS cutover.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
const env=parseEnv(readFileSync('.env','utf8'));
const client=createClient(env.SUPABASE_URL||env.VITE_SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const {secret}=JSON.parse(readFileSync(join(process.env.TEMP,'printwithqr-cleanup-secret.json'),'utf8'));
const {error}=await client.rpc('configure_print_cleanup',{p_secret:secret});
if(error){console.error('Cleanup scheduling failed:',error.code);process.exitCode=1;}
else console.log('Cleanup scheduled every minute; authorization stored in Supabase Vault.');
