-- Trailhead: one plan that a whole trip group can see and edit ("Plan together").
-- Run this after groups-and-usage.sql. Safe to run more than once.

create table if not exists public.trip_shared (
  group_id uuid primary key references public.trip_groups(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  rev bigint not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.trip_shared enable row level security;
-- no policies on purpose: the shared plan is only reachable through the functions below, by members of that group
revoke all on public.trip_shared from anon, authenticated;

-- my group's shared plan, or null when the group has none yet
create or replace function public.trip_shared_get() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); gid uuid; s public.trip_shared;
begin
  select p.group_id into gid from public.trip_profiles p where p.id = uid and not p.blocked;
  if gid is null then return null; end if;
  select * into s from public.trip_shared where group_id = gid;
  if not found then return null; end if;
  return jsonb_build_object('rev', s.rev, 'data', s.data, 'at', s.updated_at,
    'by', (select split_part(p.email, '@', 1) from public.trip_profiles p where p.id = s.updated_by));
end $$;

-- save the shared plan. base_rev is the version the caller started from: if someone else saved in between,
-- nothing is written and the newer plan comes back so the app can merge and try again.
create or replace function public.trip_shared_set(new_data jsonb, base_rev bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); gid uuid; s public.trip_shared;
begin
  select p.group_id into gid from public.trip_profiles p where p.id = uid and not p.blocked;
  if gid is null then raise exception 'join a trip group first'; end if;
  if pg_column_size(new_data) > 1500000 then raise exception 'this plan is too large to share'; end if;
  select * into s from public.trip_shared where group_id = gid for update;
  if not found then
    insert into public.trip_shared (group_id, data, rev, updated_by) values (gid, new_data, 1, uid);
    return jsonb_build_object('conflict', false, 'rev', 1);
  end if;
  if s.rev <> coalesce(base_rev, 0) then
    return jsonb_build_object('conflict', true, 'rev', s.rev, 'data', s.data);
  end if;
  update public.trip_shared set data = new_data, rev = s.rev + 1, updated_at = now(), updated_by = uid where group_id = gid;
  return jsonb_build_object('conflict', false, 'rev', s.rev + 1);
end $$;

revoke execute on function public.trip_shared_get(), public.trip_shared_set(jsonb, bigint) from public, anon;
grant execute on function public.trip_shared_get(), public.trip_shared_set(jsonb, bigint) to authenticated;
