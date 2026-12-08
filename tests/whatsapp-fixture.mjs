import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

export async function fixture() {
  const pg=new PGlite();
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
  for(const name of ['20261003070232_zip_archive_orders.sql','20261011110836_whatsapp_file_intake.sql']) await pg.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
  const objects=new Map();let deletionFailure=false;
  const quote=value=>{if(!/^[a-z_]+$/.test(value))throw Error('Unsafe fixture identifier');return '"'+value+'"';};
  const parameter=value=>value && typeof value==='object'?JSON.stringify(value):value;
  function from(table) {
    let columns='*',method='select',values,conflict,ignore=false,filters=[],limit,one=false;
    const q={
      select(v='*'){columns=v;return q;},eq(k,v){filters.push([k,'=',v]);return q;},is(k,v){filters.push([k,'is',v]);return q;},contains(k,v){filters.push([k,'@>',v]);return q;},limit(v){limit=v;return q;},maybeSingle(){one=true;return q;},single(){one=true;return q;},insert(v){method='insert';values=v;return q;},update(v){method='update';values=v;return q;},upsert(v,o={}){method='insert';values=v;conflict=o.onConflict || (table==='shop_whatsapp_settings'?'shop_id':'id');ignore=o.ignoreDuplicates;return q;},
      async then(resolve,reject) {
        try {
          const args=[];const param=v=>{args.push(parameter(v));return '$'+args.length;};
          const joined=columns.includes('!inner');const where=filters.map(([k,op,v])=>{
            const name=k.startsWith('print_upload_intents.')?'u.'+quote(k.split('.')[1]):(joined?'t.':'')+quote(k);
            return op==='is'?`${name} is ${v===null?'null':v===true?'true':'false'}`:`${name}${op}${param(v)}`;
          });
          const suffix=where.length?' where '+where.join(' and '):'';let sql;
          if(method==='select') {
            const projection=joined?'t.*,to_jsonb(u) as print_upload_intents':columns==='*'?'*':columns.split(',').map(quote).join(',');
            sql=`select ${projection} from public.${quote(table)}${joined?' t join public.print_upload_intents u on u.id=t.intent_id':''}${suffix}${limit!==undefined?' limit '+Number(limit):''}`;
          } else if(method==='insert') {
            const keys=Object.keys(values);sql=`insert into public.${quote(table)}(${keys.map(quote)}) values(${keys.map(k=>param(values[k]))})`;
            if(conflict) sql+=` on conflict(${quote(conflict)}) ${ignore?'do nothing':'do update set '+keys.filter(k=>k!==conflict).map(k=>quote(k)+'=excluded.'+quote(k)).join(',')}`;
            sql+=' returning *';
          } else {
            sql=`update public.${quote(table)} set ${Object.entries(values).map(([k,v])=>quote(k)+'='+param(v)).join(',')}${suffix} returning *`;
          }
          const {rows}=await pg.query(sql,args);resolve({data:one?rows[0] || null:rows,error:null});
        } catch(error){if(resolve)resolve({data:null,error:{message:error.message,code:error.code}});else reject(error);}
      }
    };return q;
  }
  const client={from,async rpc(name,input={}){
    try {const entries=Object.entries(input);const {rows}=await pg.query(`select public.${quote(name)}(${entries.map(([key],i)=>`${quote(key)}=>$${i+1}`).join(',')}) as data`,entries.map(([,v])=>parameter(v)));return {data:rows[0].data,error:null};}
    catch(error){return {data:null,error:{message:error.message,code:error.code}};}
  },storage:{from(bucket){return {
    async upload(path,bytes){if(objects.has(path))return {error:{statusCode:409}};objects.set(path,Buffer.from(bytes));await pg.query('insert into storage.objects(bucket_id,name) values($1,$2)',[bucket,path]);return {error:null};},
    async download(path){return {data:objects.has(path)?new Blob([objects.get(path)]):null,error:objects.has(path)?null:{message:'missing'}};},
    async remove(paths){if(deletionFailure){deletionFailure=false;return {error:{message:'Synthetic transient deletion failure'}};}for(const path of paths){objects.delete(path);await pg.query('delete from storage.objects where bucket_id=$1 and name=$2',[bucket,path]);}return {error:null};}
  };}}};
  return {pg,client,objects,failNextDeletion(){deletionFailure=true;}};
}
