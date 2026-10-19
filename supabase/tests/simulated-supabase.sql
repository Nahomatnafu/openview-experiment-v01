-- ===========================================================================
-- SIMULATED SUPABASE PLATFORM — PGlite TESTS ONLY. NOT A MIGRATION.
-- ===========================================================================
-- Real Supabase provides these objects. This file recreates the minimum the
-- OpenView migrations depend on so the actual migration SQL can execute on
-- PGlite. Passing tests against this shim does NOT verify Supabase Auth
-- (GoTrue), PostgREST, the Storage API, JWT signing/verification or MFA.
--
-- Simulated pieces:
-- * Roles anon, authenticated (no login, no BYPASSRLS) and service_role
--   (BYPASSRLS), mirroring Supabase's API roles.
-- * Supabase's default privileges on the public schema (grant all to the API
--   roles), so the migration's revokes are exercised rather than assumed.
-- * auth.users with only id, email and email_confirmed_at.
-- * auth.uid() / auth.jwt() reading the request.jwt.claims setting, the same
--   source PostgREST populates from a verified JWT. Tests set these claims
--   directly; there is no signature check here.
-- * storage.buckets / storage.objects with a subset of columns and RLS on.
-- * Hosted Supabase's deletion guard: any direct DELETE statement on either
--   storage table fails, even one that matches zero rows, with the provider's
--   message. Only the Storage API removes objects and buckets. The simulator
--   models the API's server-side removal with the setting
--   openview_sim.storage_api; that name is a simulator invention, not the
--   provider's mechanism, and nothing outside simulateStorageApiCleanup uses it.

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key,
  email text unique,
  email_confirmed_at timestamptz
);

create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;

grant execute on function auth.uid(), auth.jwt() to anon, authenticated, service_role;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;

create table storage.buckets (
  id text primary key,
  name text not null unique,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz default now()
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner_id text,
  metadata jsonb,
  created_at timestamptz default now(),
  unique (bucket_id, name)
);

alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant all on storage.buckets, storage.objects to anon, authenticated, service_role;

create function storage.simulated_delete_guard() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('openview_sim.storage_api', true), '') <> 'on' then
    raise exception 'Direct deletion from storage tables is not allowed. Use the Storage API instead.'
      using errcode = '42501';
  end if;
  return null;
end
$$;

create trigger simulated_delete_guard before delete on storage.objects
  for each statement execute function storage.simulated_delete_guard();
create trigger simulated_delete_guard before delete on storage.buckets
  for each statement execute function storage.simulated_delete_guard();
