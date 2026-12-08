import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';
const env=parseEnv(readFileSync(new URL('../.env',import.meta.url),'utf8'));
const url=env.SUPABASE_URL||env.VITE_SUPABASE_URL;
const admin=createClient(url,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const client=createClient(url,env.VITE_SUPABASE_ANON_KEY||env.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const phone='000'+String(crypto.randomInt(0,10000000)).padStart(7,'0');
const password=crypto.randomBytes(24).toString('base64url');
let id;
const post=async(path,body,token)=>{
  const r=await fetch('https://www.printwithqr.in/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  return{status:r.status,data:await r.json()};
};
try{
  const result=await post('register-shop',{name:'Synthetic registration verification',phone,password,address:'Synthetic only',printerModel:'Synthetic',bwRate:5,colorRate:10,deviceId:crypto.randomUUID(),botScore:0,botFlags:[]});
  assert.equal(result.status,200,result.data.error);id=result.data.shopId;assert.ok(id);console.log('PASS production registration');
  const signIn=await client.auth.signInWithPassword({email:phone+'@gmail.com',password});assert.ok(!signIn.error);const token=signIn.data.session.access_token;console.log('PASS phone/password authentication');
  const me=await fetch('https://www.printwithqr.in/api/platform?action=me',{headers:{Authorization:'Bearer '+token}});const account=await me.json();assert.equal(me.status,200);assert.equal(account.shops[0].id,id);assert.equal(account.shops[0].member_role,'owner');assert.equal(account.isAdmin,false);console.log('PASS server-provisioned owner access');
  const profile=await post('update-shop',{shopId:id,shopDetails:{name:'Synthetic updated profile',bw_rate:0,color_rate:12}},token);assert.equal(profile.status,200);console.log('PASS authorized profile settings');
  const billing=await post('update-shop',{shopId:id,shopDetails:{is_admin:true,is_paid:1,free_prints_allowed:9999}},token);assert.equal(billing.status,200);
  const saved=await admin.from('shops').select('is_admin,is_paid,free_prints_allowed').eq('id',id).single();assert.equal(saved.data.is_admin,false);assert.equal(saved.data.is_paid,0);assert.equal(saved.data.free_prints_allowed,10);console.log('PASS billing/admin mass-assignment denied');
  const deletion=await post('delete-shop',{shopId:id},token);assert.equal(deletion.status,200);
  const check=await admin.from('shops').select('id').eq('id',id);assert.equal(check.data.length,0);console.log('PASS authorized deletion of synthetic account');
  const revoked=await fetch('https://www.printwithqr.in/api/platform?action=me',{headers:{Authorization:'Bearer '+token}});assert.equal(revoked.status,401);console.log('PASS deleted account loses access');
}finally{
  if(id){await admin.from('shops').delete().eq('id',id);await admin.auth.admin.deleteUser(id);}
}
