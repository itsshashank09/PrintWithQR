import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import crypto from 'node:crypto';

// An isolated in-memory PostgreSQL instance. No live Supabase, customer files,
// or production credentials are used. Base schema is a narrow fixture of the
// real columns referenced by the unchanged production order-commit function.
const pg=new PGlite();
await pg.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
grant usage on schema public to anon,authenticated,service_role;
create schema storage;
create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));
create table public.shops(id text primary key,name text,address text,is_paid int,subscription_status text,subscription_expires_at timestamptz,free_prints_allowed int,free_prints_used int,bw_rate numeric,color_rate numeric,color_enabled int);
create table public.orders(id text primary key,shop_id text,file_path text,file_name text,pages_to_print int,print_type text,paper_size text,duplex int,total_amount numeric,status text,customer_access_hash text,print_options jsonb,created_at timestamptz default now());
create table public.print_upload_intents(id uuid primary key,shop_id text,object_key text,token_hash text,file_name text,mime_type text constraint print_upload_intents_mime_type_check check(mime_type in ('application/pdf','image/png','image/jpeg')),byte_size bigint,expires_at timestamptz,order_id text,cleaned_at timestamptz);
grant usage on schema storage to service_role;
grant select,insert,update,delete on all tables in schema public,storage to service_role;
`);
await pg.exec(await readFile(new URL('../supabase/migrations/20261003070232_zip_archive_orders.sql',import.meta.url),'utf8'));
await pg.exec(await readFile(new URL('../supabase/migrations/20261011110836_whatsapp_file_intake.sql',import.meta.url),'utf8'));
const query=(sql,args=[])=>pg.query(sql,args);
const rpc=async(name,args=[])=>{const {rows}=await query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) as result`,args);return rows[0].result;};
const alice='a'.repeat(64),bob='b'.repeat(64),now=Date.now(),at=offset=>new Date(now+offset).toISOString();
const uuid=()=>crypto.randomUUID();
async function token(shop,hash) {await query('insert into public.wa_connect_tokens(token_hash,shop_id,expires_at) values($1,$2,$3)',[hash,shop,at(15*60000)]);return hash;}
async function stage(session,sender,pages,name='synthetic.pdf') {
  const id=uuid(),event='file-'+id,key=`${session.shop_id}/${id}.pdf`,hash='c'.repeat(64);
  await rpc('wa_ingest',[JSON.stringify([{id:event,sender_hash:sender,event_at:at(0),payload_ciphertext:'offline-fixture'}])]);
  await query(`insert into public.print_upload_intents(id,shop_id,object_key,token_hash,file_name,mime_type,byte_size,expires_at) values($1,$2,$3,$4,$5,'application/pdf',123,$6)`,[id,session.shop_id,key,hash,name,at(15*60000)]);
  await query("insert into storage.objects(bucket_id,name) values('print-jobs',$1)",[key]);
  const item={intent_id:id,token_hash:hash,name,pages,print_type:'bw',paper_size:'A4',duplex:0,print_options:{documentPages:pages,rangeType:'all',source:'whatsapp'}};
  await query('insert into public.wa_files(event_id,intent_id,validated_item,session_id,shop_id) values($1,$2,$3,$4,$5)',[event,id,JSON.stringify(item),session.id,session.shop_id]);
  const args=[sender,session.id,at(0),JSON.stringify(item),'d'.repeat(64),'encrypted-offline-receipt'];
  return {batch:await rpc('wa_stage',args),args,id};
}
await query(`insert into public.shops values('shop-a','Shop A','A Road',1,'active',null,10,0,2,5,1),('shop-b','Shop B','B Road',1,'active',null,10,0,5,10,1)`);
await query("insert into public.shop_whatsapp_settings(shop_id,enabled) values('shop-a',true),('shop-b',true)");

await test('new tables have RLS and only service-role access; RPCs deny anon and authenticated',async()=>{
  const {rows}=await query("select relname,relrowsecurity,has_table_privilege('anon',oid,'select') as anon,has_table_privilege('authenticated',oid,'select') as authenticated,has_table_privilege('service_role',oid,'select') as service from pg_class where relnamespace='public'::regnamespace and (relname like 'wa_%' or relname='shop_whatsapp_settings') and relkind='r'");
  assert.equal(rows.length,8);for(const row of rows){assert.equal(row.relrowsecurity,true);assert.equal(row.anon,false);assert.equal(row.authenticated,false);assert.equal(row.service,true);}
  const funcs=await query("select proname,prosecdef,has_function_privilege('anon',oid,'execute') as anon,has_function_privilege('authenticated',oid,'execute') as authenticated from pg_proc where pronamespace='public'::regnamespace and proname like 'wa_%'");
  assert.equal(funcs.rows.length,8);for(const row of funcs.rows){assert.equal(row.prosecdef,false);assert.equal(row.anon,false);assert.equal(row.authenticated,false);}
  await pg.exec('set role anon');await assert.rejects(rpc('wa_claim_event'),/permission denied/);await pg.exec('reset role');
});
await test('durable ingestion deduplicates and sender leases serialize independent workers',async()=>{
  const events=[{id:'connect-a',sender_hash:alice,event_at:at(-5000),payload_ciphertext:'offline'},{id:'later-a',sender_hash:alice,event_at:at(-4000),payload_ciphertext:'offline'},{id:'connect-b',sender_hash:bob,event_at:at(-3000),payload_ciphertext:'offline'}];
  await rpc('wa_ingest',[JSON.stringify(events)]);await rpc('wa_ingest',[JSON.stringify(events)]);
  assert.equal((await query('select count(*)::int as n from public.wa_events')).rows[0].n,3);
  const first=await rpc('wa_claim_event'),second=await rpc('wa_claim_event');assert.notEqual(first.sender_hash,second.sender_hash);assert.equal(await rpc('wa_claim_event'),null);
  await rpc('wa_finish_event',[first.id,first.lease_id,null]);await rpc('wa_finish_event',[second.id,second.lease_id,null]);
  const next=await rpc('wa_claim_event');assert.equal(next.id,'later-a');await rpc('wa_finish_event',[next.id,next.lease_id,null]);
});
let aliceA,bobA,aliceB,oldBatch,latest;
await test('temporary connection is one-sender only and idempotent without extending expiry',async()=>{
  const t=await token('shop-a','1'.repeat(64));aliceA=await rpc('wa_connect',[t,alice,at(-2000)]);
  const again=await rpc('wa_connect',[t,alice,at(-2000)]);assert.equal(again.id,aliceA.id);assert.equal(again.expires_at,aliceA.expires_at);
  await assert.rejects(rpc('wa_connect',[t,bob,at(-1000)]),/already used/);
  bobA=await rpc('wa_connect',[await token('shop-a','2'.repeat(64)),bob,at(-2000)]);
  assert.notEqual(bobA.id,aliceA.id);
});
await test('switching shops cancels pending batches and old confirmations cannot route files',async()=>{
  oldBatch=(await stage(aliceA,alice,2)).batch;
  aliceB=await rpc('wa_connect',[await token('shop-b','3'.repeat(64)),alice,at(-1000)]);
  assert.equal((await query('select status from public.wa_batches where id=$1',[oldBatch.id])).rows[0].status,'cancelled');
  await assert.rejects(rpc('wa_confirm',[oldBatch.id,alice,oldBatch.revision,'bw',at(0)]),/Connection expired/);
  await assert.rejects(rpc('wa_connect',['1'.repeat(64),alice,at(0)]),/already used/);
  assert.equal((await query('select count(*)::int as n from public.orders')).rows[0].n,0);
});
await test('batch revisions reject stale approvals, isolate senders, and commit all files atomically',async()=>{
  const first=await stage(aliceB,alice,4);const second=await stage(aliceB,alice,1,'synthetic-image.pdf');latest=second.batch;
  assert.equal(latest.revision,2);assert.equal(latest.items.length,2);
  assert.equal((await rpc('wa_stage',second.args)).revision,2);
  await assert.rejects(rpc('wa_confirm',[latest.id,bob,2,'bw',at(0)]),/Connection expired/);
  await assert.rejects(rpc('wa_confirm',[latest.id,alice,first.batch.revision,'bw',at(0)]),/Files changed/);
  const result=await rpc('wa_confirm',[latest.id,alice,2,'bw',at(0)]);assert.equal(result.order_ids.length,2);
  const duplicate=await rpc('wa_confirm',[latest.id,alice,2,'bw',at(0)]);assert.deepEqual(duplicate.order_ids,result.order_ids);
  const {rows}=await query('select shop_id,pages_to_print,total_amount,print_options from public.orders order by pages_to_print');
  assert.deepEqual(rows.map(r=>[r.shop_id,r.pages_to_print,Number(r.total_amount)]),[['shop-b',1,5],['shop-b',4,20]]);
  for(const row of rows)assert.equal(row.print_options.source,'whatsapp');
});
await test('shop disable, cancelled batch and expired session deny order creation',async()=>{
  const first=await stage(bobA,bob,1);
  await query("update public.shop_whatsapp_settings set enabled=false where shop_id='shop-a'");
  await assert.rejects(rpc('wa_confirm',[first.batch.id,bob,1,'bw',at(0)]),/disabled/);
  await query("update public.shop_whatsapp_settings set enabled=true where shop_id='shop-a'");
  await query("update public.shops set bw_rate=3 where id='shop-a'");
  await assert.rejects(rpc('wa_confirm',[first.batch.id,bob,1,'bw',at(0)]),/Price changed/);
  await query("update public.shops set bw_rate=2 where id='shop-a'");
  const cancelled=await rpc('wa_confirm',[first.batch.id,bob,1,'cancel',at(0)]);assert.equal(cancelled.status,'cancelled');
  await assert.rejects(rpc('wa_confirm',[first.batch.id,bob,1,'bw',at(0)]),/expired/);
  const second=await stage(bobA,bob,1);await query("update public.wa_sessions set expires_at=now()-interval '1 second' where sender_hash=$1",[bob]);
  await assert.rejects(rpc('wa_confirm',[second.batch.id,bob,1,'bw',at(0)]),/Connection expired/);
  assert.equal((await query('select count(*)::int as n from public.orders')).rows[0].n,2);
});
await test('metadata pruning preserves customer orders and expired staging references for deletion retries',async()=>{
  await query("update public.wa_batches set expires_at=now()-interval '1 second' where status='pending'");await rpc('wa_prune');
  assert.equal((await query("select count(*)::int as n from public.wa_batches where status='pending'")).rows[0].n,0);
  assert.equal((await query('select count(*)::int as n from public.orders')).rows[0].n,2);
  assert.ok((await query('select count(*)::int as n from public.wa_files')).rows[0].n>0);
});
await pg.close();
