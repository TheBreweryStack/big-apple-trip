-- Big Apple Trip: accounts, saved trips and the admin panel.
-- Safe to run more than once. Everything is prefixed trip_ so it can share a project.

create table if not exists public.trip_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  is_admin boolean not null default false,
  blocked boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create table if not exists public.trip_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.trip_profiles enable row level security;
alter table public.trip_states enable row level security;

-- helpers (security definer so policies can read trip_profiles without recursion)
create or replace function public.trip_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin and not p.blocked from public.trip_profiles p where p.id = (select auth.uid())), false)
$$;
create or replace function public.trip_is_blocked() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.blocked from public.trip_profiles p where p.id = (select auth.uid())), false)
$$;

-- people can read their own profile; all profile changes go through the functions below
drop policy if exists trip_profiles_select_own on public.trip_profiles;
create policy trip_profiles_select_own on public.trip_profiles for select to authenticated
  using (id = (select auth.uid()));

-- people can read and write only their own trip, unless blocked
drop policy if exists trip_states_own on public.trip_states;
create policy trip_states_own on public.trip_states for all to authenticated
  using (user_id = (select auth.uid()) and not public.trip_is_blocked())
  with check (user_id = (select auth.uid()) and not public.trip_is_blocked());

revoke all on public.trip_profiles, public.trip_states from anon;
revoke insert, update, delete on public.trip_profiles from authenticated;
-- explicit grants, for projects where new tables are not opened to signed-in users by default
grant select on public.trip_profiles to authenticated;
grant select, insert, update, delete on public.trip_states to authenticated;

-- called by the app after sign-in: creates the profile on first use and stamps last_seen.
-- The very first account becomes the admin.
create or replace function public.trip_ensure_profile() returns public.trip_profiles
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); p public.trip_profiles;
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(hashtext('trip_first_admin'));
  insert into public.trip_profiles (id, email, is_admin)
  values (uid, (select u.email from auth.users u where u.id = uid), not exists (select 1 from public.trip_profiles))
  on conflict (id) do update set last_seen = now(), email = excluded.email
  returning * into p;
  return p;
end $$;

-- admin panel: list of people with a summary of their trip (no place details)
create or replace function public.trip_admin_users() returns table (
  id uuid, email text, is_admin boolean, blocked boolean, created_at timestamptz, last_seen timestamptz,
  trip_name text, trip_start text, trip_end text, places int, trip_updated timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.trip_is_admin() then raise exception 'admins only'; end if;
  return query
    select p.id, p.email, p.is_admin, p.blocked, p.created_at, p.last_seen,
      s.data->'trip'->>'name', s.data->'trip'->>'start', s.data->'trip'->>'end',
      coalesce(jsonb_array_length(case when jsonb_typeof(s.data->'places') = 'array' then s.data->'places' else '[]'::jsonb end), 0),
      s.updated_at
    from public.trip_profiles p left join public.trip_states s on s.user_id = p.id
    order by p.created_at desc;
end $$;

create or replace function public.trip_admin_set(target uuid, make_admin boolean, make_blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.trip_is_admin() then raise exception 'admins only'; end if;
  if target = (select auth.uid()) then raise exception 'you cannot change your own access'; end if;
  update public.trip_profiles set is_admin = make_admin and not make_blocked, blocked = make_blocked where id = target;
end $$;

create or replace function public.trip_admin_clear(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.trip_is_admin() then raise exception 'admins only'; end if;
  delete from public.trip_states where user_id = target;
end $$;

revoke execute on function public.trip_is_admin(), public.trip_is_blocked(), public.trip_ensure_profile(),
  public.trip_admin_users(), public.trip_admin_set(uuid, boolean, boolean), public.trip_admin_clear(uuid) from public, anon;
grant execute on function public.trip_is_admin(), public.trip_is_blocked(), public.trip_ensure_profile(),
  public.trip_admin_users(), public.trip_admin_set(uuid, boolean, boolean), public.trip_admin_clear(uuid) to authenticated;
