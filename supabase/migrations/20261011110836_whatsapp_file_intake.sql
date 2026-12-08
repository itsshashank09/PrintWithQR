-- Prepared locally. Apply to an isolated development project first.
-- No change to existing order/storage policies, grants, or cleanup functions.
begin;
create table public.shop_whatsapp_settings (
  shop_id text primary key references public.shops(id) on delete cascade,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.wa_connect_tokens (
  token_hash text primary key check(length(token_hash)=64),
  shop_id text not null references public.shops(id) on delete cascade,
  expires_at timestamptz not null,
  used_by text,
  session_id uuid,
  created_at timestamptz not null default now()
);
create table public.wa_senders (
  sender_hash text primary key check(length(sender_hash)=64),
  lease_id uuid,
  lease_until timestamptz,
  last_at timestamptz not null default now()
);
create table public.wa_sessions (
  sender_hash text primary key references public.wa_senders(sender_hash),
  id uuid not null unique,
  shop_id text not null references public.shops(id) on delete cascade,
  connected_at timestamptz not null,
  expires_at timestamptz not null
);
create table public.wa_events (
  id text primary key,
  ingress_seq bigint generated always as identity,
  sender_hash text not null references public.wa_senders(sender_hash),
  event_at timestamptz not null,
  payload_ciphertext text,
  status text not null default 'queued' check(status in ('queued','processing','done','failed')),
  attempts int not null default 0,
  available_at timestamptz not null default now(),
  lease_id uuid,
  lease_until timestamptz,
  error_code text,
  created_at timestamptz not null default now()
);
create index wa_events_sender_work on public.wa_events(sender_hash,event_at,created_at) where status in ('queued','processing');
create index wa_events_retention on public.wa_events(created_at);
create table public.wa_batches (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  sender_hash text not null references public.wa_senders(sender_hash),
  shop_id text not null references public.shops(id) on delete cascade,
  revision int not null default 0,
  items jsonb not null default '[]' check(jsonb_typeof(items)='array' and jsonb_array_length(items)<=10),
  access_hash text not null check(length(access_hash)=64),
  quoted_bw_rate numeric,
  quoted_color_rate numeric,
  access_ciphertext text,
  order_ids jsonb,
  status text not null default 'pending' check(status in ('pending','confirmed','cancelled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create unique index wa_one_pending_batch on public.wa_batches(session_id) where status='pending';
create index wa_batches_retention on public.wa_batches(expires_at);
create table public.wa_files (
  event_id text primary key references public.wa_events(id),
  intent_id uuid not null unique references public.print_upload_intents(id),
  validated_item jsonb not null,
  session_id uuid not null,
  shop_id text not null references public.shops(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.wa_outbox (
  id text primary key,
  payload_ciphertext text,
  expires_at timestamptz not null,
  status text not null default 'queued' check(status in ('queued','processing','sent','failed')),
  attempts int not null default 0,
  available_at timestamptz not null default now(),
  lease_id uuid,
  lease_until timestamptz,
  error_code text,
  created_at timestamptz not null default now()
);
create index wa_outbox_work on public.wa_outbox(available_at) where status in ('queued','processing');

create function public.wa_ingest(p_events jsonb) returns void
language plpgsql security invoker set search_path='' as $$
declare e jsonb;
begin
  if jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events)>100 then raise exception 'Invalid events'; end if;
  for e in select value from jsonb_array_elements(p_events) loop
    if exists(select 1 from public.wa_events where id=e->>'id') then continue; end if;
    if (select count(*) from public.wa_events where sender_hash=e->>'sender_hash' and created_at>now()-interval '15 minutes')>=80 then continue; end if;
    insert into public.wa_senders(sender_hash,last_at) values(e->>'sender_hash',(e->>'event_at')::timestamptz)
      on conflict(sender_hash) do update set last_at=greatest(public.wa_senders.last_at,excluded.last_at);
    insert into public.wa_events(id,sender_hash,event_at,payload_ciphertext)
      values(e->>'id',e->>'sender_hash',(e->>'event_at')::timestamptz,e->>'payload_ciphertext') on conflict(id) do nothing;
  end loop;
end $$;

create function public.wa_claim_event() returns jsonb
language plpgsql security invoker set search_path='' as $$
declare s public.wa_senders%rowtype; e public.wa_events%rowtype; v_lease uuid=gen_random_uuid();
begin
  -- The persistent sender lease prevents two workers processing the same sender,
  -- even after this transaction ends while a media download is in progress.
  for s in select * from public.wa_senders x where (x.lease_until is null or x.lease_until<now())
    and exists(select 1 from public.wa_events y where y.sender_hash=x.sender_hash and y.status in ('queued','processing'))
    order by x.last_at for update skip locked limit 100 loop
    select * into e from public.wa_events where sender_hash=s.sender_hash and status in ('queued','processing')
      order by event_at,ingress_seq limit 1 for update;
    if e.available_at>now() or (e.status='processing' and e.lease_until>now()) then continue; end if;
    update public.wa_senders set lease_id=v_lease,lease_until=now()+interval '4 minutes' where sender_hash=s.sender_hash;
    update public.wa_events set status='processing',attempts=attempts+1,lease_id=v_lease,lease_until=now()+interval '4 minutes' where id=e.id returning * into e;
    return to_jsonb(e);
  end loop;
  return null;
end $$;
grant usage,select on sequence public.wa_events_ingress_seq_seq to service_role;

create function public.wa_finish_event(p_id text,p_lease uuid,p_error text default null) returns void
language plpgsql security invoker set search_path='' as $$
declare e public.wa_events%rowtype;
begin
  select * into e from public.wa_events where id=p_id and lease_id=p_lease for update;
  if not found then return; end if;
  update public.wa_events set status=case when p_error is null then 'done' when attempts>=4 then 'failed' else 'queued' end,
    available_at=now()+make_interval(secs=>least(300,30*e.attempts)), lease_until=null,
    error_code=left(p_error,80), payload_ciphertext=case when p_error is null or attempts>=4 then null else payload_ciphertext end where id=p_id;
  update public.wa_senders set lease_until=null,lease_id=null where sender_hash=e.sender_hash and lease_id=p_lease;
end $$;

create function public.wa_connect(p_token_hash text,p_sender_hash text,p_at timestamptz) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare t public.wa_connect_tokens%rowtype; s public.wa_sessions%rowtype; v_id uuid=gen_random_uuid();
begin
  perform 1 from public.wa_senders where sender_hash=p_sender_hash for update;
  select * into t from public.wa_connect_tokens where token_hash=p_token_hash for update;
  if not found or t.expires_at<now() then raise exception 'Connection expired'; end if;
  if not exists(select 1 from public.shop_whatsapp_settings where shop_id=t.shop_id and enabled) then raise exception 'WhatsApp disabled'; end if;
  select * into s from public.wa_sessions where sender_hash=p_sender_hash for update;
  if t.used_by is not null then
    if t.used_by<>p_sender_hash or s.id is distinct from t.session_id or s.expires_at<now() then raise exception 'Connection already used'; end if;
    return to_jsonb(s);
  end if;
  if s.id is not null and p_at<=s.connected_at then raise exception 'Stale connection'; end if;
  if p_at<now()-interval '15 minutes' or p_at>now()+interval '1 minute' then raise exception 'Connection expired'; end if;
  update public.wa_batches set status='cancelled' where sender_hash=p_sender_hash and status='pending';
  insert into public.wa_sessions(sender_hash,id,shop_id,connected_at,expires_at)
    values(p_sender_hash,v_id,t.shop_id,p_at,least(t.expires_at,p_at+interval '15 minutes'))
    on conflict(sender_hash) do update set id=excluded.id,shop_id=excluded.shop_id,connected_at=excluded.connected_at,expires_at=excluded.expires_at returning * into s;
  update public.wa_connect_tokens set used_by=p_sender_hash,session_id=v_id where token_hash=p_token_hash;
  return to_jsonb(s);
end $$;

create function public.wa_stage(p_sender_hash text,p_session uuid,p_at timestamptz,p_item jsonb,p_access_hash text,p_access_ciphertext text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare s public.wa_sessions%rowtype; b public.wa_batches%rowtype; u public.print_upload_intents%rowtype; shop public.shops%rowtype;
begin
  select * into s from public.wa_sessions where sender_hash=p_sender_hash for update;
  if not found or s.id<>p_session or s.expires_at<now() or p_at<s.connected_at or p_at>s.expires_at then raise exception 'Connection expired'; end if;
  if not exists(select 1 from public.shop_whatsapp_settings where shop_id=s.shop_id and enabled) then raise exception 'WhatsApp disabled'; end if;
  select * into u from public.print_upload_intents where id=(p_item->>'intent_id')::uuid and shop_id=s.shop_id and token_hash=p_item->>'token_hash';
  if not found or u.expires_at<now() or u.cleaned_at is not null then raise exception 'Upload expired'; end if;
  if not exists(select 1 from public.wa_files where intent_id=u.id and session_id=s.id) then raise exception 'Invalid upload'; end if;
  -- A retry after order confirmation must never append the same intent elsewhere.
  if u.order_id is not null then
    select * into b from public.wa_batches where session_id=s.id and status='confirmed' and items @> jsonb_build_array(jsonb_build_object('intent_id',u.id::text));
    if found then return to_jsonb(b); end if;
    raise exception 'Upload already used';
  end if;
  update public.wa_batches set status='cancelled' where session_id=s.id and status='pending' and expires_at<now();
  select * into b from public.wa_batches where session_id=s.id and status='pending' for update;
  if not found then
    insert into public.wa_batches(session_id,sender_hash,shop_id,access_hash,access_ciphertext,expires_at)
      values(s.id,p_sender_hash,s.shop_id,p_access_hash,p_access_ciphertext,s.expires_at) returning * into b;
  end if;
  if b.items @> jsonb_build_array(jsonb_build_object('intent_id',u.id::text)) then return to_jsonb(b); end if;
  if jsonb_array_length(b.items)>=10 then raise exception 'Batch full'; end if;
  select * into shop from public.shops where id=s.shop_id;
  update public.wa_batches set items=items||jsonb_build_array(p_item),revision=revision+1,quoted_bw_rate=shop.bw_rate,quoted_color_rate=shop.color_rate where id=b.id returning * into b;
  return to_jsonb(b);
end $$;

create function public.wa_confirm(p_batch uuid,p_sender_hash text,p_revision int,p_type text,p_at timestamptz) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare s public.wa_sessions%rowtype; b public.wa_batches%rowtype; items jsonb; ids jsonb; shop public.shops%rowtype;
begin
  select * into s from public.wa_sessions where sender_hash=p_sender_hash for update;
  select * into b from public.wa_batches where id=p_batch and sender_hash=p_sender_hash for update;
  if s.id is null or b.id is null or s.id<>b.session_id or s.expires_at<now() or p_at<s.connected_at or p_at>s.expires_at then raise exception 'Connection expired'; end if;
  if b.revision<>p_revision then raise exception 'Files changed; review latest confirmation'; end if;
  if b.status='confirmed' then return to_jsonb(b); end if;
  if b.status<>'pending' or b.expires_at<now() then raise exception 'Batch expired'; end if;
  -- Lock the setting with the order commit so a concurrent disable has a clear boundary.
  perform 1 from public.shop_whatsapp_settings where shop_id=b.shop_id and enabled for update;
  if not found then raise exception 'WhatsApp disabled'; end if;
  if p_type='cancel' then
    update public.wa_batches set status='cancelled' where id=b.id returning * into b;
  else
    if p_type not in ('bw','color') then raise exception 'Invalid print type'; end if;
    select * into shop from public.shops where id=b.shop_id for update;
    if (p_type='bw' and shop.bw_rate is distinct from b.quoted_bw_rate) or (p_type='color' and shop.color_rate is distinct from b.quoted_color_rate) then raise exception 'Price changed; review a new submission'; end if;
    select jsonb_agg(x.value||jsonb_build_object('print_type',p_type,'print_options',coalesce(x.value->'print_options','{}'::jsonb)||jsonb_build_object('source','whatsapp','batchIndex',x.ordinality-1))) into items from jsonb_array_elements(b.items) with ordinality as x(value,ordinality);
    ids=public.commit_print_orders(b.shop_id,items,b.access_hash);
    update public.wa_batches set status='confirmed',order_ids=ids where id=b.id returning * into b;
  end if;
  return to_jsonb(b);
end $$;

create function public.wa_claim_reply() returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r public.wa_outbox%rowtype;
begin
  select * into r from public.wa_outbox where status in ('queued','processing') and available_at<=now()
    and expires_at>now() and (lease_until is null or lease_until<now()) order by created_at for update skip locked limit 1;
  if not found then return null; end if;
  update public.wa_outbox set status='processing',attempts=attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '1 minute' where id=r.id returning * into r;
  return to_jsonb(r);
end $$;

-- RLS plus explicit grants: no client can enumerate settings, sessions, messages,
create function public.wa_prune() returns void
language plpgsql security invoker set search_path='' as $$
begin
  update public.wa_batches set status='cancelled' where status='pending' and expires_at<now();
  update public.wa_outbox set status='failed',payload_ciphertext=null where status in ('queued','processing') and expires_at<now();
  -- Remove staging references only after deletion, or when the existing order
  -- retention process owns the object. Do not delete any customer order here.
  delete from public.wa_files f using public.print_upload_intents u where f.intent_id=u.id and (u.cleaned_at is not null or u.order_id is not null);
  update public.wa_batches set items='[]',access_ciphertext=null where created_at<now()-interval '1 day';
  delete from public.wa_batches where created_at<now()-interval '7 days';
  delete from public.wa_events e where e.created_at<now()-interval '7 days' and not exists(select 1 from public.wa_files f where f.event_id=e.id);
  delete from public.wa_outbox where created_at<now()-interval '7 days';
  delete from public.wa_connect_tokens where expires_at<now()-interval '1 day';
  delete from public.wa_sessions where expires_at<now()-interval '1 day';
  delete from public.wa_senders s where s.last_at<now()-interval '7 days' and not exists(select 1 from public.wa_events e where e.sender_hash=s.sender_hash) and not exists(select 1 from public.wa_sessions x where x.sender_hash=s.sender_hash) and not exists(select 1 from public.wa_batches b where b.sender_hash=s.sender_hash);
end $$;

-- connection capabilities, phone identifiers, or private staging metadata.
do $$ declare n text; f regprocedure; begin
  foreach n in array array['shop_whatsapp_settings','wa_connect_tokens','wa_senders','wa_sessions','wa_events','wa_batches','wa_files','wa_outbox'] loop
    execute format('alter table public.%I enable row level security',n);
    execute format('revoke all on public.%I from public, anon, authenticated',n);
    execute format('grant select,insert,update,delete on public.%I to service_role',n);
  end loop;
  for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in ('wa_ingest','wa_claim_event','wa_finish_event','wa_connect','wa_stage','wa_confirm','wa_claim_reply','wa_prune') loop
    execute format('revoke all on function %s from public, anon, authenticated',f);
    execute format('grant execute on function %s to service_role',f);
  end loop;
end $$;
commit;
