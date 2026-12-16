-- LoopShift Commerce: database for sign-in and shared data on Supabase.
-- Run this once in your Supabase project: SQL Editor > New query > paste all of it > Run.
-- BEFORE YOU RUN IT: put your own email address in the line marked "YOUR EMAIL" below. Only that
-- email can do the first-time setup, so nobody else can claim your project first.
-- It is safe to run again later: it only adds what is missing and replaces the functions.
--
-- What it sets up
--   businesses  one row per business (grocery or lab supplies edition)
--   members     who can open each business, by email, with their role and, if the owner set
--               one, their own list of permissions
--   records     every piece of a business's data, one row each: products, customers, orders,
--               stock movements, special prices, learning, audit, settings
--   app_admins  the people who can add businesses (the first person to set up becomes one)
--   views       v_products, v_customers, v_orders, v_order_lines, v_stock_movements,
--               v_special_prices, v_stock for reading and reporting in Supabase
--
-- Security
--   Row level security is on for every table. People who are signed in can only read the
--   businesses they are members of, and every change goes through the functions below, which
--   check membership and permissions. The browser only ever has the public "anon" key. Claude API
--   keys and photos of handwritten notes are never stored here.
--
-- Permissions
--   An Owner can do everything, and only owners manage users and roles. Every other role is a list
--   of permissions (see all_perms below). The owner can change a role's list, add roles, and give
--   one person their own list. save_changes checks each changed row against the person's list.

create table if not exists public.app_settings (
  key text primary key,
  value text not null
);
insert into public.app_settings(key, value) values
  ('first_admin_email', lower(btrim('varunssit@gmail.com')))   -- YOUR EMAIL: replace you@example.com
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
  role text not null check (length(btrim(role)) between 1 and 40),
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
-- Roles are no longer a fixed list: the owner can add their own.
alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check check (length(btrim(role)) between 1 and 40);
-- null: the person has their role's permissions. A list: the owner gave this person their own.
alter table public.members add column if not exists perms text[];

create table if not exists public.records (
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('product','customer','order','movement','special','specialPct','custItems','vendor','po','learning','audit','setting')),
  id text not null check (length(id) between 1 and 200),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (business_id, kind, id)
);
-- an older copy of this file allowed fewer kinds
alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check
  check (kind in ('product','customer','order','movement','special','specialPct','custItems','vendor','po','learning','audit','setting'));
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

-- ---------- permissions ----------
-- Keep these in step with E.PERMS and E.BUILTIN_ROLES in engine.js.
create or replace function public.all_perms() returns text[]
language sql immutable set search_path = '' as $$
  select array['dashboard','orders_view','orders_create','orders_review','orders_price','orders_approve','orders_credit',
    'orders_cancel','warehouse_pick','warehouse_dispatch','products_view','products_edit','prices_edit','customers_view',
    'customers_edit','credit','inventory_view','inventory_adjust','purchase','intel','reports','import','export','tally','org','config','audit']
$$;
create or replace function public.builtin_role_perms(p_role text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_role
    when 'Sales desk' then array['dashboard','orders_view','orders_create','orders_review','orders_price','orders_approve',
      'orders_cancel','products_view','products_edit','prices_edit','customers_view','customers_edit','inventory_view','reports','import','export']
    when 'Inventory manager' then array['dashboard','products_view','products_edit','prices_edit','inventory_view',
      'inventory_adjust','purchase','intel','reports','import','export']
    when 'Warehouse' then array['warehouse_pick','warehouse_dispatch','inventory_view','export']
  end
$$;
-- A role's permissions: the owner's version (setting "roles") if there is one, else the built-in list.
create or replace function public.role_perms(p_biz uuid, p_role text) returns text[]
language sql stable security definer set search_path = '' as $$
  select case when p_role = 'Owner' then public.all_perms() else coalesce(
    (select array(select t.x from unnest(public.all_perms()) with ordinality t(x, n)
                   where t.x in (select jsonb_array_elements_text(r.data->p_role->'perms')) order by t.n)
       from public.records r where r.business_id = p_biz and r.kind = 'setting' and r.id = 'roles'
         and jsonb_typeof(r.data->p_role->'perms') = 'array'),
    public.builtin_role_perms(p_role), '{}'::text[]) end
$$;
create or replace function public.role_exists(p_biz uuid, p_role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_role = 'Owner' or public.builtin_role_perms(p_role) is not null
    or exists(select 1 from public.records r where r.business_id = p_biz and r.kind = 'setting' and r.id = 'roles'
                and jsonb_typeof(r.data->p_role) = 'object')
$$;
-- What the signed-in person may do in a business: null if they can't open it.
create or replace function public.my_perms(p_biz uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare v_role text := public.my_role(p_biz); v_perms text[];
begin
  if v_role is null then return null; end if;
  if v_role = 'Owner' then return public.all_perms(); end if;
  select m.perms into v_perms from public.members m where m.business_id = p_biz and m.user_id = auth.uid() and m.active;
  if v_perms is not null then return array(select t.x from unnest(public.all_perms()) with ordinality t(x, n) where t.x = any(v_perms) order by t.n); end if;
  return public.role_perms(p_biz, v_role);
end $$;
create or replace function public.my_access(p_biz uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.my_role(p_biz) is null then null
    else jsonb_build_object('role', public.my_role(p_biz), 'perms', to_jsonb(public.my_perms(p_biz))) end
$$;

-- Why one changed row is not allowed for someone with these permissions, or null if it is.
-- p_old is the row before (null when new), p_new after (null when removed). Owners skip this.
create or replace function public.change_problem(p_perms text[], p_kind text, p_id text, p_old jsonb, p_new jsonb, p_credit_block boolean)
returns text language plpgsql immutable set search_path = '' as $$
declare v_keys text[]; s_old text; s_new text; v_need text[]; v_what text;
begin
  if p_old is not null and p_new is not null and p_old = p_new then return null; end if;
  if p_old is not null and p_new is not null then
    select coalesce(array_agg(k), '{}') into v_keys from (
      select jsonb_object_keys(p_old) k union select jsonb_object_keys(p_new)) x
      where p_old->k is distinct from p_new->k;
  end if;
  if p_kind = 'product' then
    if p_old is not null and p_new is not null then
      -- linking an item to its Tally stock item name and unit
      if v_keys <@ array['tallyItem','tallyUnit'] and p_perms && array['tally'] then return null; end if;
      if v_keys && array['price','floor'] and not p_perms && array['prices_edit'] then return 'You don''t have permission to change prices'; end if;
      if exists(select 1 from unnest(v_keys) k where k not in ('price','floor')) and not p_perms && array['products_edit'] then return 'You don''t have permission to edit products'; end if;
      return null;
    end if;
    v_need := array['products_edit']; v_what := 'add, edit or remove products';
  elsif p_kind = 'customer' then
    -- linking a customer to its Tally ledger name
    if p_old is not null and p_new is not null and v_keys <@ array['tally'] and p_perms && array['tally'] then return null; end if;
    -- payment terms and credit limit need the credit permission; the discount on all items needs prices_edit
    if p_old is not null and p_new is not null and v_keys && array['credit','terms'] and not p_perms && array['credit'] then
      return 'You don''t have permission to change payment terms or credit limits'; end if;
    if p_old is not null and p_new is not null and 'disc' = any(v_keys) and not p_perms && array['prices_edit'] then
      return 'You don''t have permission to change prices'; end if;
    -- a new customer gets the standard credit limit and no payment terms unless the person may set them
    if p_old is null and p_new is not null and not p_perms && array['credit']
       and ((p_new ? 'credit' and (p_new->>'credit') is distinct from '50000') or coalesce(p_new->>'terms','') <> '') then
      return 'You don''t have permission to change payment terms or credit limits'; end if;
    if p_old is not null and p_new is not null and v_keys <@ array['disc'] then return null; end if;
    if p_old is not null and p_new is not null and v_keys <@ array['outstanding'] then
      v_need := array['customers_edit','warehouse_dispatch','credit'];
    elsif p_old is not null and p_new is not null and v_keys <@ array['outstanding','payments'] then
      v_need := array['customers_edit','credit']; v_what := 'record payments';
    else v_need := array['customers_edit']; end if;
    v_what := coalesce(v_what, 'add or edit customers');
  elsif p_kind = 'special' then
    v_need := case when p_new is null then array['prices_edit'] else array['prices_edit','orders_approve'] end; v_what := 'change customer prices';
  elsif p_kind = 'specialPct' then
    v_need := array['prices_edit']; v_what := 'change customer prices';
  elsif p_kind = 'custItems' then
    v_need := array['customers_edit']; v_what := 'change a customer''s item list';
  elsif p_kind in ('vendor','po') then
    v_need := array['purchase']; v_what := 'change vendors or purchase orders';
  elsif p_kind = 'learning' then
    v_need := case when p_new is null then array['orders_review'] else array['orders_create','orders_review'] end; v_what := 'change what the handwriting reader has learned';
  elsif p_kind = 'audit' then
    if p_old is null and p_new is not null then return null; end if;
    return 'Only an owner can change or remove audit log entries';
  elsif p_kind = 'movement' then
    if p_old is not null or p_new is null then return 'Stock movements can''t be changed or removed, only added'; end if;
    v_need := case when p_new->>'type' in ('RESERVE','RELEASE') then array['orders_create','orders_approve','orders_cancel','warehouse_pick']
                   when p_new->>'type' = 'ISSUE' then array['warehouse_dispatch']
                   when p_new->>'type' = 'RECEIPT' and p_new ? 'po' then array['inventory_adjust','purchase']
                   else array['inventory_adjust'] end;
    v_what := 'record this stock movement';
  elsif p_kind = 'setting' then
    if p_new is null then return 'Only an owner can remove settings'; end if;
    if p_id = 'counters' then return null; end if;
    if p_id = 'cfg' then
      if exists(select 1 from unnest(coalesce(v_keys, array(select jsonb_object_keys(p_new)))) k where k not in ('catDisc','company')) and not p_perms && array['config'] then
        return 'You don''t have permission to change configuration'; end if;
      -- the company name follows the organization profile
      if 'company' = any(coalesce(v_keys, array(select jsonb_object_keys(p_new)))) and not p_perms && array['config','org'] then
        return 'You don''t have permission to change configuration'; end if;
      if (p_old is null or 'catDisc' = any(v_keys)) and p_new ? 'catDisc' and not p_perms && array['prices_edit'] then
        return 'You don''t have permission to change prices'; end if;
      return null;
    end if;
    if p_id = 'org' then v_need := array['org']; v_what := 'edit the organization profile';
    elsif p_id = 'groups' then v_need := array['products_edit']; v_what := 'change item groups';
    elsif p_id in ('tally','tallyLog') then v_need := array['tally']; v_what := 'change the Tally connection';
    else return 'Only an owner can change '||p_id; end if;
  elsif p_kind = 'order' then
    if p_new is null then return 'Only an owner can remove orders'; end if;
    -- a line priced by hand that wasn't on the order before
    if exists(select 1 from jsonb_array_elements(coalesce(p_new->'lines','[]')) l where l->>'src' = 'Manual price'
         and not exists(select 1 from jsonb_array_elements(coalesce(p_old->'lines','[]')) m
                        where m->>'sku' = l->>'sku' and m->>'src' = 'Manual price' and abs((m->>'price')::numeric - (l->>'price')::numeric) < 0.005))
       and not p_perms && array['orders_price'] then
      return 'You don''t have permission to change the price on an order line';
    end if;
    -- recording what happened when the order was sent to Tally
    if p_old is not null and v_keys <@ array['tallyOut'] and p_perms && array['tally'] then return null; end if;
    s_old := p_old->>'st'; s_new := p_new->>'st';
    if s_new = 'Confirmed' and (s_old is null or s_old in ('Draft','Pending approval')) then
      if p_credit_block and p_new ? 'creditFlag' and not p_perms && array['orders_credit'] then
        return 'You don''t have permission to approve orders over a credit limit'; end if;
      v_need := array['orders_approve']; v_what := 'confirm and approve orders';
    elsif s_old is null then
      v_need := case when s_new in ('Draft','Pending approval') then array['orders_create'] else '{}' end; v_what := 'create orders';
    elsif s_new = s_old then
      v_need := case when s_new in ('Draft','Pending approval') then array['orders_create','orders_review','orders_approve']
                     when s_new = 'Confirmed' then array['orders_approve','warehouse_pick','orders_cancel']
                     when s_new = 'Picking' then array['warehouse_pick']
                     when s_new in ('Picked','Packed') then array['warehouse_pick','warehouse_dispatch']
                     else array['warehouse_dispatch','orders_approve','orders_cancel'] end;
      v_what := 'change this order';
    elsif s_new = 'Cancelled' and s_old in ('Draft','Pending approval','Confirmed','Picking','Picked') then
      v_need := array['orders_cancel']; v_what := 'cancel or reject orders';
    elsif s_old = 'Draft' and s_new = 'Pending approval' then
      v_need := array['orders_create','orders_review','orders_approve']; v_what := 'change this order';
    elsif (s_old, s_new) in (('Confirmed','Picking'), ('Picking','Picked')) then
      v_need := array['warehouse_pick']; v_what := 'pick and verify orders';
    elsif (s_old, s_new) in (('Picked','Packed'), ('Packed','Dispatched')) then
      v_need := array['warehouse_dispatch']; v_what := 'pack and dispatch orders';
    elsif s_old = 'Dispatched' and s_new = 'Delivered' then
      v_need := array['warehouse_dispatch','orders_approve']; v_what := 'mark orders delivered';
    else
      return 'Only an owner can move an order from '||coalesce(s_old,'nothing')||' to '||coalesce(s_new,'nothing');
    end if;
  else
    return 'Only an owner can change '||p_kind||' records';
  end if;
  if p_perms && v_need then return null; end if;
  return 'You don''t have permission to '||v_what;
end $$;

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
            'perms', to_jsonb(m.perms), 'joined', m.user_id is not null, 'code_expires', case when m.user_id is null then m.join_code_expires end,
            'admin', exists(select 1 from public.app_admins a where a.email = m.email)) order by m.name), '[]'::jsonb)
          from public.members m where m.business_id = p_biz);
end $$;

-- Add someone or change their role / whether they can sign in. Owners only.
-- Returns a new join code (shown once) when someone is added, or when p_new_code is true and they
-- haven't joined yet. The code works for 7 days, only for an account with that email.
-- p_perms: null to give them their role's permissions, or their own list (ignored for owners).
drop function if exists public.set_member(uuid,text,text,text,boolean);
drop function if exists public.set_member(uuid,text,text,text,boolean,boolean);
create or replace function public.set_member(p_biz uuid, p_email text, p_name text, p_role text, p_active boolean, p_new_code boolean default false, p_perms text[] default null) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); v_me text := public.my_email(); v_code text; v_joined boolean; v_exists boolean;
  v_role text := btrim(coalesce(p_role,'')); v_perms text[];
begin
  if public.my_role(p_biz) is distinct from 'Owner' then raise exception 'Only an owner can manage the team' using errcode = '42501'; end if;
  if v_email = v_me and (v_role <> 'Owner' or not p_active) then raise exception 'You can''t remove your own owner access' using errcode = '42501'; end if;
  if not public.role_exists(p_biz, v_role) then raise exception 'There is no role called %', v_role using errcode = '22023'; end if;
  if v_role <> 'Owner' and p_perms is not null then
    v_perms := array(select distinct x from unnest(p_perms) x where x = any(public.all_perms()) order by x);
  end if;
  select true, m.user_id is not null into v_exists, v_joined from public.members m where m.business_id = p_biz and m.email = v_email;
  insert into public.members(business_id, email, name, role, active, added_by, perms)
    values (p_biz, v_email, coalesce(btrim(p_name),''), v_role, p_active, v_me, v_perms)
  on conflict (business_id, email) do update set name = coalesce(nullif(btrim(excluded.name),''), public.members.name), role = excluded.role, active = excluded.active, perms = excluded.perms;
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
  v_perms text[]; v_block boolean; v_bad text; c record;
begin
  if v_role is null then raise exception 'You are not a member of this business' using errcode = '42501'; end if;
  select b.version into v_version from public.businesses b where b.id = p_biz for update;
  if v_version is distinct from p_base then
    raise exception 'conflict: someone else saved this business after you opened it' using errcode = '40001';
  end if;
  if jsonb_typeof(coalesce(p_rows,'[]')) <> 'array' or jsonb_typeof(coalesce(p_deletes,'[]')) <> 'array' then
    raise exception 'Bad save request' using errcode = '22023';
  end if;
  -- Everyone but an owner: check every changed row against what this person may do.
  if v_role <> 'Owner' then
    v_perms := public.my_perms(p_biz);
    select coalesce(x.data->>'creditCheck','warn') = 'block' into v_block from public.records x
      where x.business_id = p_biz and x.kind = 'setting' and x.id = 'cfg';
    for c in select e->>0 as kind, e->>1 as id, e->2 as data, x.data as old
             from jsonb_array_elements(coalesce(p_rows,'[]')) e
             left join public.records x on x.business_id = p_biz and x.kind = e->>0 and x.id = e->>1 loop
      v_bad := public.change_problem(v_perms, c.kind, c.id, c.old, c.data, coalesce(v_block,false));
      if v_bad is not null then raise exception '% (% %)', v_bad, c.kind, c.id using errcode = '42501'; end if;
    end loop;
    for c in select e->>0 as kind, e->>1 as id, x.data as old
             from jsonb_array_elements(coalesce(p_deletes,'[]')) e
             join public.records x on x.business_id = p_biz and x.kind = e->>0 and x.id = e->>1 loop
      v_bad := public.change_problem(v_perms, c.kind, c.id, c.old, null, coalesce(v_block,false));
      if v_bad is not null then raise exception '% (% %)', v_bad, c.kind, c.id using errcode = '42501'; end if;
    end loop;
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
  public.set_member(uuid,text,text,text,boolean,boolean,text[]), public.claim_invite(text), public.remove_member(uuid,text),
  public.load_records(uuid,integer,integer), public.save_changes(uuid,bigint,jsonb,jsonb),
  public.my_perms(uuid), public.my_access(uuid) from public, anon;
revoke all on function public.all_perms(), public.builtin_role_perms(text), public.role_perms(uuid,text), public.role_exists(uuid,text),
  public.change_problem(text[],text,text,jsonb,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.my_email(), public.is_admin(), public.my_role(uuid), public.setup_state(), public.my_businesses(text),
  public.create_business(text,text,text), public.rename_business(uuid,text), public.list_members(uuid),
  public.set_member(uuid,text,text,text,boolean,boolean,text[]), public.claim_invite(text), public.remove_member(uuid,text),
  public.load_records(uuid,integer,integer), public.save_changes(uuid,bigint,jsonb,jsonb),
  public.my_perms(uuid), public.my_access(uuid) to authenticated;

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
