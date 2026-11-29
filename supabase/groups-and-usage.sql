-- Trailhead: trip groups and live location, shared only inside a group.
-- Run this after schema.sql. Safe to run more than once.

create table if not exists public.trip_groups (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  owner uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.trip_groups enable row level security;
-- no policies on purpose: groups are only reachable through the functions below
revoke all on public.trip_groups from anon, authenticated;

alter table public.trip_profiles
  add column if not exists group_id uuid references public.trip_groups(id) on delete set null,
  add column if not exists sharing boolean not null default false,
  add column if not exists loc_lat double precision,
  add column if not exists loc_lon double precision,
  add column if not exists loc_acc real,
  add column if not exists loc_at timestamptz;
create index if not exists trip_profiles_group_idx on public.trip_profiles (group_id);

-- my group and its members. A member's position is only included while they are sharing.
create or replace function public.trip_group_get() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); gid uuid; g public.trip_groups;
begin
  select p.group_id into gid from public.trip_profiles p where p.id = uid and not p.blocked;
  if gid is null then return jsonb_build_object('group', null, 'members', '[]'::jsonb); end if;
  select * into g from public.trip_groups where id = gid;
  return jsonb_build_object(
    'group', jsonb_build_object('name', g.name, 'code', g.code, 'mine', g.owner = uid),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', split_part(p.email, '@', 1), 'me', p.id = uid, 'sharing', p.sharing,
        'lat', case when p.sharing then p.loc_lat end, 'lon', case when p.sharing then p.loc_lon end,
        'acc', case when p.sharing then p.loc_acc end, 'at', case when p.sharing then p.loc_at end)
      order by p.created_at), '[]'::jsonb)
      from public.trip_profiles p where p.group_id = gid and not p.blocked));
end $$;

create or replace function public.trip_group_create(gname text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); gid uuid; c text;
begin
  if not exists (select 1 from public.trip_profiles p where p.id = uid and not p.blocked) then raise exception 'not signed in'; end if;
  if coalesce(trim(gname), '') = '' then raise exception 'give the group a name'; end if;
  loop
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') into c from generate_series(1, 8);
    exit when not exists (select 1 from public.trip_groups where code = c);
  end loop;
  insert into public.trip_groups (code, name, owner) values (c, left(trim(gname), 40), uid) returning id into gid;
  update public.trip_profiles set group_id = gid, sharing = false, loc_lat = null, loc_lon = null, loc_acc = null, loc_at = null where id = uid;
  delete from public.trip_groups g where not exists (select 1 from public.trip_profiles p where p.group_id = g.id);
  return public.trip_group_get();
end $$;

create or replace function public.trip_group_join(gcode text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); gid uuid;
begin
  if not exists (select 1 from public.trip_profiles p where p.id = uid and not p.blocked) then raise exception 'not signed in'; end if;
  select id into gid from public.trip_groups where code = upper(regexp_replace(coalesce(gcode, ''), '[^A-Za-z0-9]', '', 'g'));
  if gid is null then raise exception 'no group has that code'; end if;
  if (select count(*) from public.trip_profiles p where p.group_id = gid) >= 30 then raise exception 'that group is full'; end if;
  update public.trip_profiles set group_id = gid, sharing = false, loc_lat = null, loc_lon = null, loc_acc = null, loc_at = null where id = uid;
  delete from public.trip_groups g where not exists (select 1 from public.trip_profiles p where p.group_id = g.id);
  return public.trip_group_get();
end $$;

create or replace function public.trip_group_leave() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  update public.trip_profiles set group_id = null, sharing = false, loc_lat = null, loc_lon = null, loc_acc = null, loc_at = null where id = uid;
  delete from public.trip_groups g where not exists (select 1 from public.trip_profiles p where p.group_id = g.id);
end $$;

-- store my position for my group, or wipe it when sharing is switched off
create or replace function public.trip_loc_set(lat double precision, lon double precision, acc real, share boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if not share then
    update public.trip_profiles set sharing = false, loc_lat = null, loc_lon = null, loc_acc = null, loc_at = null where id = uid;
    return;
  end if;
  if lat is null or lon is null or abs(lat) > 90 or abs(lon) > 180 then raise exception 'bad position'; end if;
  update public.trip_profiles set sharing = true, loc_lat = lat, loc_lon = lon, loc_acc = acc, loc_at = now()
    where id = uid and group_id is not null and not blocked;
  if not found then raise exception 'join a group first'; end if;
end $$;

revoke execute on function public.trip_group_get(), public.trip_group_create(text), public.trip_group_join(text),
  public.trip_group_leave(), public.trip_loc_set(double precision, double precision, real, boolean) from public, anon;
grant execute on function public.trip_group_get(), public.trip_group_create(text), public.trip_group_join(text),
  public.trip_group_leave(), public.trip_loc_set(double precision, double precision, real, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Google usage counter for the admin panel: one row per month and API.
create table if not exists public.trip_api_usage (
  month date not null,
  api text not null,
  calls bigint not null default 0,
  primary key (month, api)
);
alter table public.trip_api_usage enable row level security;
revoke all on public.trip_api_usage from anon, authenticated;

-- the app reports how many Google requests it just made (signed-in people only, capped per report)
create or replace function public.trip_api_log(counts jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare k text; v text;
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  for k, v in select key, value from jsonb_each_text(counts) loop
    if k in ('tiles', 'autocomplete', 'details', 'nearby', 'routes', 'routes_pro') and v ~ '^[0-9]{1,5}$' then
      insert into public.trip_api_usage (month, api, calls) values (date_trunc('month', now())::date, k, least(v::bigint, 5000))
      on conflict (month, api) do update set calls = public.trip_api_usage.calls + excluded.calls;
    end if;
  end loop;
end $$;

create or replace function public.trip_admin_usage() returns table (api text, calls bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.trip_is_admin() then raise exception 'admins only'; end if;
  return query select u.api, u.calls from public.trip_api_usage u where u.month = date_trunc('month', now())::date;
end $$;

revoke execute on function public.trip_api_log(jsonb), public.trip_admin_usage() from public, anon;
grant execute on function public.trip_api_log(jsonb), public.trip_admin_usage() to authenticated;
