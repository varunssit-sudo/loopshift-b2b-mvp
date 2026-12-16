-- LoopShift Commerce: database for sign-in and shared data on Supabase.
-- Run this once in your Supabase project: SQL Editor > New query > paste all of it > Run.
-- BEFORE YOU RUN IT: put your own email address in the line marked "YOUR EMAIL" below. Only that
-- email can do the first-time setup, so nobody else can claim your project first.
-- It is safe to run again later: it only adds what is missing and replaces the functions.
--
-- What it sets up
--   businesses  one row per business (grocery or lab supplies edition)
--   members     who can open each business, by email, with their role
--   records     every piece of a business's data, one row each: products, customers, orders,
--               stock movements, special prices, learning, audit, settings
--   app_admins  the people who can add businesses (the first person to set up becomes one)
--   views       v_products, v_customers, v_orders, v_order_lines, v_stock_movements,
--               v_special_prices, v_stock for reading and reporting in Supabase
--
-- Security
--   Row level security is on for every table. People who are signed in can only read the
--   businesses they are members of, and every change goes through the functions below, which
--   check membership. The browser only ever has the public "anon" key. Claude API keys and photos
--   of handwritten notes are never stored here.

create table if not exists public.app_settings (
  key text primary key,
  value text not null
);
insert into public.app_settings(key, value) values
  ('first_admin_email', lower(btrim('you@example.com')))   -- YOUR EMAIL: replace you@example.com
on conflict (key) do update set value = excluded.value;

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  added_at timestamptz not null default now()
);

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  edition text not null check (edition in ('grocery','lab')),
  version bigint not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists public.members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  name text not null default '',
  role text not null check (role in ('Owner','Sales desk','Inventory manager','Warehouse')),
  active boolean not null default true,
  added_at timestamptz not null default now(),
  added_by text,
  primary key (business_id, email)
);
-- A member is linked to a sign-in account the first time that person enters the join code the
-- owner gave them. Until then the email alone opens nothing.
alter table public.members add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.members add column if not exists join_code_hash text;
alter table public.members add column if not exists join_code_expires timestamptz;

create table if not exists public.records (
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('product','customer','order','movement','special','learning','audit','setting')),
  id text not null check (length(id) between 1 and 200),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (business_id, kind, id)
);
create index if not exists records_business_idx on public.records(business_id);

alter table public.app_settings enable row level security;
alter table public.app_admins enable row level security;
alter table public.businesses enable row level security;
alter table public.members enable row level security;
alter table public.records enable row level security;

-- Nobody writes to the tables directly; changes go through the functions.
revoke all on public.app_settings, public.app_admins, public.businesses, public.members, public.records from anon, authenticated;
grant select on public.businesses, public.members, public.records to authenticated;

-- ---------- helpers ----------
-- The signed-in person's email, only once they have confirmed it.
create or replace function public.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.app_admins a where a.user_id = auth.uid())
$$;

-- The role of the signed-in person in a business, or null. Admins count as Owner everywhere.
create or replace function public.my_role(p_biz uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when public.is_admin() and exists(select 1 from public.businesses b where b.id = p_biz) then 'Owner'
    else (select m.role from public.members m where m.business_id = p_biz and m.user_id = auth.uid() and m.active) end
$$;

drop policy if exists "members read their businesses" on public.businesses;
create policy "members read their businesses" on public.businesses for select to authenticated
  using (public.my_role(id) is not null);
drop policy if exists "members read their team" on public.members;
create policy "members read their team" on public.members for select to authenticated
  using (public.my_role(business_id) is not null);
drop policy if exists "members read their data" on public.records;
create policy "members read their data" on public.records for select to authenticated
  using (public.my_role(business_id) is not null);

-- ---------- setup and businesses ----------
create or replace function public.setup_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'has_admin', exists(select 1 from public.app_admins),
    'can_setup', not exists(select 1 from public.app_admins) and public.my_email() = (select s.value from public.app_settings s where s.key = 'first_admin_email'),
    'is_admin', public.is_admin(),
    'email', public.my_email())
$$;

create or replace function public.my_businesses(p_edition text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'edition', b.edition, 'role', public.my_role(b.id)) order by b.name), '[]'::jsonb)
  from public.businesses b
  where b.edition = p_edition and public.my_role(b.id) is not null
$$;

-- The first person ever to call this becomes an admin. After that only admins can add businesses.
create or replace function public.create_business(p_name text, p_edition text, p_my_name text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare v_email text := public.my_email(); v_id uuid;
begin
  if auth.uid() is null or v_email is null then raise exception 'Please sign in with a confirmed email first' using errcode = '28000'; end if;
  lock table public.app_admins in exclusive mode;
  if not exists(select 1 from public.app_admins) then
    if v_email is distinct from (select s.value from public.app_settings s where s.key = 'first_admin_email') then
      raise exception 'This LoopShift Commerce is waiting for its owner to set it up' using errcode = '42501';
    end if;
    insert into public.app_admins(user_id, email) values (auth.uid(), v_email);
  elsif not public.is_admin() then
    raise exception 'Only an admin can add a business' using errcode = '42501';
  end if;
  if p_edition not in ('grocery','lab') then raise exception 'Unknown edition' using errcode = '22023'; end if;
  insert into public.businesses(name, edition, updated_by) values (btrim(p_name), p_edition, v_email) returning id into v_id;
  insert into public.members(business_id, email, name, role, added_by, user_id) values (v_id, v_email, coalesce(nullif(btrim(p_my_name),''), v_email), 'Owner', v_email, auth.uid());
  return v_id;
end $$;

create or replace function public.rename_business(p_biz uuid, p_name text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if public.my_role(p_biz) is distinct from 'Owner' then raise exception 'Only an owner can do this' using errcode = '42501'; end if;
  update public.businesses set name = btrim(p_name) where id = p_biz;
end $$;

-- ---------- team ----------
create or replace function public.list_members(p_biz uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role(p_biz) is null then raise exception 'You are not a member of this business' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('email', m.email, 'name', m.name, 'role', m.role, 'active', m.active,
            'joined', m.user_id is not null, 'code_expires', case when m.user_id is null then m.join_code_expires end,
            'admin', exists(select 1 from public.app_admins a where a.email = m.email)) order by m.name), '[]'::jsonb)
          from public.members m where m.business_id = p_biz);
end $$;

-- Add someone or change their role / whether they can sign in. Owners only.
-- Returns a new join code (shown once) when someone is added, or when p_new_code is true and they
-- haven't joined yet. The code works for 7 days, only for an account with that email.
drop function if exists public.set_member(uuid,text,text,text,boolean);
create or replace function public.set_member(p_biz uuid, p_email text, p_name text, p_role text, p_active boolean, p_new_code boolean default false) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); v_me text := public.my_email(); v_code text; v_joined boolean; v_exists boolean;
begin
  if public.my_role(p_biz) is distinct from 'Owner' then raise exception 'Only an owner can manage the team' using errcode = '42501'; end if;
  if v_email = v_me and (p_role <> 'Owner' or not p_active) then raise exception 'You can''t remove your own owner access' using errcode = '42501'; end if;
  select true, m.user_id is not null into v_exists, v_joined from public.members m where m.business_id = p_biz and m.email = v_email;
  insert into public.members(business_id, email, name, role, active, added_by)
    values (p_biz, v_email, coalesce(btrim(p_name),''), p_role, p_active, v_me)
  on conflict (business_id, email) do update set name = coalesce(nullif(btrim(excluded.name),''), public.members.name), role = excluded.role, active = excluded.active;
  if v_exists is null or (p_new_code and not coalesce(v_joined,false)) then
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    update public.members set join_code_hash = encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), join_code_expires = now() + interval '7 days'
      where business_id = p_biz and email = v_email;
  end if;
  return v_code;
end $$;

-- The person signed in enters the join code they were given. Links every business that added
-- their email with that code.
create or replace function public.claim_invite(p_code text) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare v_email text := public.my_email(); v_n integer;
begin
  if auth.uid() is null or v_email is null then raise exception 'Please sign in with a confirmed email first' using errcode = '28000'; end if;
  update public.members m set user_id = auth.uid(), join_code_hash = null, join_code_expires = null
    where m.email = v_email and m.user_id is null and m.join_code_expires > now()
      and m.join_code_hash = encode(sha256(convert_to(upper(btrim(p_code)), 'UTF8')), 'hex');
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'That join code doesn''t match this email, or it has run out. Ask the owner for a new one.' using errcode = '42501'; end if;
  return v_n;
end $$;

create or replace function public.remove_member(p_biz uuid, p_email text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if public.my_role(p_biz) is distinct from 'Owner' then raise exception 'Only an owner can manage the team' using errcode = '42501'; end if;
  if lower(btrim(p_email)) = public.my_email() then raise exception 'You can''t remove yourself' using errcode = '42501'; end if;
  delete from public.members where business_id = p_biz and email = lower(btrim(p_email));
end $$;

-- ---------- data ----------
-- Read a business's data in pages. Every page carries the version, so the app can tell if
-- someone saved while it was reading.
create or replace function public.load_records(p_biz uuid, p_offset integer, p_limit integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role(p_biz) is null then raise exception 'You are not a member of this business' using errcode = '42501'; end if;
  return jsonb_build_object(
    'version', (select b.version from public.businesses b where b.id = p_biz),
    'name', (select b.name from public.businesses b where b.id = p_biz),
    'total', (select count(*) from public.records r where r.business_id = p_biz),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(x.kind, x.id, x.data)), '[]'::jsonb) from (
       select r.kind, r.id, r.data from public.records r where r.business_id = p_biz
       order by r.kind, r.id offset greatest(p_offset,0) limit least(greatest(p_limit,1), 5000)) x));
end $$;

-- Save changes. p_base is the version the app last loaded or saved. If someone else saved since,
-- nothing is written and the app is told to reload ("conflict"). Returns the new version.
-- p_rows: [[kind, id, data], ...] to add or replace. p_deletes: [[kind, id], ...].
create or replace function public.save_changes(p_biz uuid, p_base bigint, p_rows jsonb, p_deletes jsonb) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare v_role text := public.my_role(p_biz); v_me text := public.my_email(); v_version bigint;
begin
  if v_role is null then raise exception 'You are not a member of this business' using errcode = '42501'; end if;
  select b.version into v_version from public.businesses b where b.id = p_biz for update;
  if v_version is distinct from p_base then
    raise exception 'conflict: someone else saved this business after you opened it' using errcode = '40001';
  end if;
  if jsonb_typeof(coalesce(p_rows,'[]')) <> 'array' or jsonb_typeof(coalesce(p_deletes,'[]')) <> 'array' then
    raise exception 'Bad save request' using errcode = '22023';
  end if;
  if v_role <> 'Owner' and (
       exists(select 1 from jsonb_array_elements(coalesce(p_rows,'[]')) e where e->>0 = 'setting' and e->>1 = 'cfg')
    or exists(select 1 from jsonb_array_elements(coalesce(p_deletes,'[]')) e where e->>0 = 'setting')) then
    raise exception 'Only an owner can change the configuration' using errcode = '42501';
  end if;
  if exists(select 1 from jsonb_array_elements(coalesce(p_rows,'[]')) e where octet_length((e->2)::text) > 300000) then
    raise exception 'One record is too large to save' using errcode = '22023';
  end if;
  delete from public.records r using jsonb_array_elements(coalesce(p_deletes,'[]')) e
    where r.business_id = p_biz and r.kind = e->>0 and r.id = e->>1;
  insert into public.records(business_id, kind, id, data, updated_at, updated_by)
    select p_biz, e->>0, e->>1, e->2, now(), v_me from jsonb_array_elements(coalesce(p_rows,'[]')) e
  on conflict (business_id, kind, id) do update set data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  update public.businesses set version = version + 1, updated_at = now(), updated_by = v_me where id = p_biz returning version into v_version;
  return v_version;
end $$;

revoke all on function public.my_email(), public.is_admin(), public.my_role(uuid), public.setup_state(), public.my_businesses(text),
  public.create_business(text,text,text), public.rename_business(uuid,text), public.list_members(uuid),
  public.set_member(uuid,text,text,text,boolean,boolean), public.claim_invite(text), public.remove_member(uuid,text),
  public.load_records(uuid,integer,integer), public.save_changes(uuid,bigint,jsonb,jsonb) from public, anon;
grant execute on function public.my_email(), public.is_admin(), public.my_role(uuid), public.setup_state(), public.my_businesses(text),
  public.create_business(text,text,text), public.rename_business(uuid,text), public.list_members(uuid),
  public.set_member(uuid,text,text,text,boolean,boolean), public.claim_invite(text), public.remove_member(uuid,text),
  public.load_records(uuid,integer,integer), public.save_changes(uuid,bigint,jsonb,jsonb) to authenticated;

-- ---------- views for reading and reports (they follow the same access rules) ----------
create or replace view public.v_products with (security_invoker = true) as
  select r.business_id, r.id as sku, r.data->>'name' as name, r.data->>'hi' as hindi_name, r.data->>'cat' as category,
    (r.data->>'packSize')::numeric as pack_size, r.data->>'packUnit' as pack_unit, r.data->>'sellUnit' as selling_unit,
    (r.data->>'price')::numeric as list_price, (r.data->>'floor')::numeric as minimum_price, (r.data->>'gst')::numeric as gst_percent,
    coalesce((r.data->>'active')::boolean, true) as active, r.data->>'zone' as zone, r.updated_at
  from public.records r where r.kind = 'product';
create or replace view public.v_customers with (security_invoker = true) as
  select r.business_id, r.id as customer_id, r.data->>'name' as name, r.data->>'cat' as type, r.data->>'contact' as contact,
    r.data->>'phone' as phone, r.data->>'email' as email, r.data->>'gstin' as gstin, r.data->>'area' as area,
    (r.data->>'credit')::numeric as credit_limit, coalesce((r.data->>'active')::boolean, true) as active, r.updated_at
  from public.records r where r.kind = 'customer';
create or replace view public.v_orders with (security_invoker = true) as
  select r.business_id, r.id as order_id, r.data->>'cust' as customer_id, r.data->>'st' as status, r.data->>'ch' as channel,
    to_timestamp((r.data->>'ts')::double precision / 1000) as placed_at, jsonb_array_length(coalesce(r.data->'lines','[]')) as line_count, r.updated_at
  from public.records r where r.kind = 'order';
create or replace view public.v_order_lines with (security_invoker = true) as
  select r.business_id, r.id as order_id, l.n as line_no, l.v->>'sku' as sku, (l.v->>'q')::numeric as quantity,
    (l.v->>'price')::numeric as price, (l.v->>'gst')::numeric as gst_percent, l.v->>'src' as price_source
  from public.records r, jsonb_array_elements(coalesce(r.data->'lines','[]')) with ordinality as l(v, n) where r.kind = 'order';
create or replace view public.v_stock_movements with (security_invoker = true) as
  select r.business_id, r.id as movement_id, to_timestamp((r.data->>'ts')::double precision / 1000) as happened_at,
    r.data->>'sku' as sku, r.data->>'type' as type, (r.data->>'dP')::numeric as change_on_hand, (r.data->>'dR')::numeric as change_reserved,
    r.data->>'ref' as reference, r.data->>'note' as note, r.data->>'by' as done_by
  from public.records r where r.kind = 'movement';
create or replace view public.v_special_prices with (security_invoker = true) as
  select r.business_id, r.data->>'cust' as customer_id, r.data->>'sku' as sku, (r.data->>'price')::numeric as price
  from public.records r where r.kind = 'special';
create or replace view public.v_stock with (security_invoker = true) as
  select r.business_id, r.data->>'sku' as sku, sum((r.data->>'dP')::numeric) as on_hand, sum((r.data->>'dR')::numeric) as reserved,
    sum((r.data->>'dP')::numeric) - sum((r.data->>'dR')::numeric) as available
  from public.records r where r.kind = 'movement' group by r.business_id, r.data->>'sku';
revoke all on public.v_stock, public.v_products, public.v_customers, public.v_orders, public.v_order_lines, public.v_stock_movements, public.v_special_prices from anon;
grant select on public.v_stock, public.v_products, public.v_customers, public.v_orders, public.v_order_lines, public.v_stock_movements, public.v_special_prices to authenticated;
