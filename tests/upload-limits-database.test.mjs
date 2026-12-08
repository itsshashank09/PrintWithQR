import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

test('actual SQL: 25-file atomic commit, 50 MiB boundary, retry, pricing and restricted grants', async () => {
  const pg=new PGlite();
  try {
    await pg.exec(`
      create role anon;create role authenticated;create role service_role bypassrls;
      grant usage on schema public to anon,authenticated,service_role;
      create schema storage;grant usage on schema storage to service_role;
      create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));
      create table public.shops(id text primary key,name text,address text,is_paid int,subscription_status text,subscription_expires_at timestamptz,free_prints_allowed int,free_prints_used int,bw_rate numeric,color_rate numeric,color_enabled int);
      create table public.orders(id text primary key,shop_id text,file_path text,file_name text,pages_to_print int,print_type text,paper_size text,duplex int,total_amount numeric,status text,customer_access_hash text,print_options jsonb,created_at timestamptz default now());
      create table public.print_upload_intents(id uuid primary key,shop_id text,object_key text,token_hash text,file_name text,mime_type text constraint print_upload_intents_mime_type_check check(mime_type in ('application/pdf','image/png','image/jpeg')),byte_size bigint,expires_at timestamptz,order_id text,cleaned_at timestamptz);
      grant select,insert,update,delete on all tables in schema public,storage to service_role;
    `);
    await pg.exec(await readFile(new URL('../supabase/migrations/20261003070232_zip_archive_orders.sql',import.meta.url),'utf8'));
    await pg.exec(await readFile(new URL('../supabase/migrations/20261028050129_upload_batch_25_files_50mb.sql',import.meta.url),'utf8'));
    const permission=await pg.query(`select prosecdef,has_function_privilege('anon',oid,'execute') as anon,has_function_privilege('authenticated',oid,'execute') as authenticated,has_function_privilege('service_role',oid,'execute') as service from pg_proc where proname='commit_print_orders'`);
    assert.deepEqual(permission.rows[0],{prosecdef:false,anon:false,authenticated:false,service:true});
    const token='a'.repeat(64),customer='b'.repeat(64);
    async function batch(shop,count,size=8,mime='image/png') {
      await pg.query(`insert into shops(id,is_paid,subscription_status,free_prints_allowed,free_prints_used,bw_rate,color_rate,color_enabled) values($1,0,'free',100,0,5,10,1)`,[shop]);
      const items=[];
      for(let n=0;n<count;n++){
        const id=crypto.randomUUID(),key=shop+'/'+id;
        await pg.query(`insert into print_upload_intents(id,shop_id,object_key,token_hash,file_name,mime_type,byte_size,expires_at) values($1,$2,$3,$4,'synthetic',$5,$6,now()+interval '1 hour')`,[id,shop,key,token,mime,size]);
        await pg.query(`insert into storage.objects values('print-jobs',$1)`,[key]);
        items.push({intent_id:id,token_hash:token,pages:1,print_type:'bw',paper_size:'A4',duplex:0,print_options:{batchIndex:n}});
      }
      return items;
    }
    const commit=async(shop,items,access=customer)=>(await pg.query('select commit_print_orders($1,$2::jsonb,$3) as result',[shop,JSON.stringify(items),access])).rows[0].result;
    const items=await batch('valid-25',25),first=await commit('valid-25',items);
    assert.equal(first.length,25);assert.deepEqual(await commit('valid-25',items),first);
    assert.equal((await pg.query(`select free_prints_used from shops where id='valid-25'`)).rows[0].free_prints_used,25);
    assert.equal(Number((await pg.query(`select sum(total_amount) as amount from orders where shop_id='valid-25'`)).rows[0].amount),125);
    await assert.rejects(commit('valid-25',items,'c'.repeat(64)),/already used/);
    const exact=await batch('exact',2,25*1048576);assert.equal((await commit('exact',exact)).length,2);
    // A retry of previously committed data must not create duplicates or charge again.
    await pg.query(`update print_upload_intents set byte_size=30*1048576 where shop_id='exact'`);
    assert.equal((await commit('exact',exact)).length,2);
    for(const [shop,count,size,error] of [['too-many',26,8,/Invalid request/],['too-large',2,25*1048576+1,/50 MB/]]){
      const input=await batch(shop,count,size);await assert.rejects(commit(shop,input),error);
      assert.equal((await pg.query('select count(*)::int as count from orders where shop_id=$1',[shop])).rows[0].count,0);
      assert.equal((await pg.query('select free_prints_used from shops where id=$1',[shop])).rows[0].free_prints_used,0);
    }
    const zip=await batch('zip',1,100,'application/zip'),zipIds=await commit('zip',zip);
    assert.deepEqual((await pg.query('select pages_to_print,total_amount from orders where id=$1',[zipIds[0]])).rows[0],{pages_to_print:null,total_amount:null});
  } finally {await pg.close();}
});
