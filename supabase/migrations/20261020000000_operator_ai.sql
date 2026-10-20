-- OpenView operator AI editor: durable jobs, budgets, draft variations,
-- approval and publication records. Additive; requires the tenant foundation,
-- storage and cloud tour migrations.
--
-- Design:
-- * Tables live in app_private. PostgREST never exposes them and no client
--   role has any table privilege; every read and write goes through the
--   public SECURITY DEFINER functions below, which check permissions as the
--   caller (or, for the service executor, as the recorded requesting
--   operator) and write audit events.
-- * No foreign keys to foundation tables: tenant and space are derived from
--   public.spaces inside each function, never accepted from the caller. Job
--   and cost records deliberately survive space deletion for reconciliation,
--   like audit_events.
-- * Public functions return jsonb and are create-or-replace, so they keep no
--   tracked dependency on app_private and a reviewed foundation re-apply can
--   recreate them.
-- * Nothing here writes public.space_tours or space_assets. Publication only
--   records a release; the live tour changes only through a separately
--   reviewed release path.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Reservation prices come from this table, never from the caller. Seeded from
-- primary provider documentation (see docs/CLAUDE_OPERATOR_AI_EDITOR_RESULT.md).
create table app_private.ai_models (
  provider text not null check (provider in ('mock', 'openrouter')),
  model text not null check (char_length(model) between 1 and 200),
  resolution text not null check (resolution in ('1K', '2K', '4K')),
  output_px integer not null check (output_px between 256 and 8192),
  estimate_usd numeric(12, 6) not null check (estimate_usd >= 0),
  reserve_usd numeric(12, 6) not null check (reserve_usd >= estimate_usd),
  enabled boolean not null default true,
  source text not null,
  verified_on date not null,
  primary key (provider, model, resolution)
);

create table app_private.ai_budgets (
  tenant_id uuid primary key,
  monthly_limit_usd numeric(12, 4) not null check (monthly_limit_usd >= 0 and monthly_limit_usd <= 100000),
  per_job_limit_usd numeric(12, 4) not null check (per_job_limit_usd >= 0 and per_job_limit_usd <= 1000),
  max_concurrent integer not null check (max_concurrent between 1 and 20),
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table app_private.ai_variations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  space_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  base_tour_revision integer not null check (base_tour_revision >= 0),
  -- Verbatim snapshot of the source tour: scene IDs, names, exact original
  -- filenames, asset IDs and every connection (hotspot).
  document jsonb not null,
  revision integer not null default 0 check (revision >= 0),
  status text not null default 'draft' check (status in ('draft', 'approved', 'published')),
  approved_revision integer,
  approved_by uuid,
  approved_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_variations_space_idx on app_private.ai_variations (space_id, created_at);

create table app_private.ai_variation_scenes (
  variation_id uuid not null references app_private.ai_variations (id) on delete cascade,
  scene_id uuid not null,
  output_id uuid not null,
  applied_by uuid not null,
  applied_at timestamptz not null default now(),
  primary key (variation_id, scene_id)
);

create table app_private.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  space_id uuid not null,
  variation_id uuid not null references app_private.ai_variations (id),
  scene_id uuid not null,
  source_asset_id uuid not null,
  base_output_id uuid,
  created_by uuid not null,
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9_-]{16,80}$'),
  kind text not null check (kind in ('edit', 'remove')),
  prompt text not null check (char_length(prompt) <= 2000),
  camera jsonb not null,
  mask jsonb not null check (octet_length(mask::text) <= 262144),
  reference_scene_ids uuid[] not null default '{}' check (cardinality(reference_scene_ids) <= 4),
  provider text not null,
  model text not null,
  resolution text not null,
  output_px integer not null,
  status text not null default 'queued'
    check (status in ('queued', 'claimed', 'dispatched', 'succeeded', 'failed', 'cancelled')),
  stage text not null default 'queued'
    check (stage in ('queued', 'preparing', 'generating', 'blending', 'validating', 'stored', 'failed', 'cancelled')),
  stage_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts between 0 and 3),
  lease_expires_at timestamptz,
  cancel_requested boolean not null default false,
  error_code text,
  error_message text check (char_length(error_message) <= 500),
  currency text not null default 'USD' check (currency = 'USD'),
  estimated_usd numeric(12, 6) not null check (estimated_usd >= 0),
  reserved_usd numeric(12, 6) not null check (reserved_usd >= 0),
  actual_usd numeric(12, 6) check (actual_usd >= 0),
  -- reserved: counted against budget until known; unknown: possibly billed,
  -- still counted until reconciled; actual: provider-reported; released:
  -- never dispatched, nothing billed.
  cost_status text not null default 'reserved' check (cost_status in ('reserved', 'actual', 'unknown', 'released')),
  provider_request_id text check (char_length(provider_request_id) <= 200),
  -- Fencing token of the current worker claim; never returned to browsers.
  claim_token uuid,
  output_id uuid,
  created_at timestamptz not null default now(),
  dispatched_at timestamptz,
  finished_at timestamptz,
  unique (tenant_id, created_by, idempotency_key),
  check ((cost_status = 'actual') = (actual_usd is not null))
);
create index ai_jobs_queue_idx on app_private.ai_jobs (status, created_at);
create index ai_jobs_budget_idx on app_private.ai_jobs (tenant_id, created_at);

-- Immutable generated results. Never updated or deleted by any function.
create table app_private.ai_outputs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  space_id uuid not null,
  job_id uuid not null unique references app_private.ai_jobs (id),
  variation_id uuid not null references app_private.ai_variations (id),
  scene_id uuid not null,
  source_asset_id uuid not null,
  base_output_id uuid references app_private.ai_outputs (id),
  -- 1 + the base output's depth. Lets reconstruction prove it has every
  -- contributing patch; the cap is enforced before work is accepted.
  chain_depth integer not null check (chain_depth between 1 and 100),
  check ((base_output_id is null) = (chain_depth = 1)),
  master_path text not null unique,
  master_sha256 text not null check (master_sha256 ~ '^[0-9a-f]{64}$'),
  master_content_type text not null check (master_content_type in ('image/png', 'image/jpeg', 'image/webp')),
  master_width integer not null check (master_width > 0),
  master_height integer not null check (master_height > 0),
  patch_path text not null unique,
  patch_x integer not null check (patch_x >= 0),
  patch_y integer not null check (patch_y >= 0),
  patch_width integer not null check (patch_width > 0),
  patch_height integer not null check (patch_height > 0),
  viewer_path text not null unique,
  equirect_width integer not null check (equirect_width > 0 and equirect_width = equirect_height * 2),
  equirect_height integer not null check (equirect_height > 0),
  source_px_per_degree numeric(10, 3) not null,
  patch_px_per_degree numeric(10, 3) not null,
  below_target boolean not null,
  below_source_density boolean not null,
  is_mock boolean not null,
  model text not null,
  created_at timestamptz not null default now()
);

create table app_private.ai_quality_acceptances (
  output_id uuid primary key references app_private.ai_outputs (id),
  accepted_by uuid not null,
  note text not null check (char_length(btrim(note)) between 1 and 500),
  accepted_at timestamptz not null default now()
);

create table app_private.ai_releases (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  space_id uuid not null,
  variation_id uuid not null references app_private.ai_variations (id),
  variation_revision integer not null,
  document jsonb not null,
  scene_outputs jsonb not null,
  published_by uuid not null,
  published_at timestamptz not null default now(),
  unique (variation_id, variation_revision)
);

alter table app_private.ai_models enable row level security;
alter table app_private.ai_budgets enable row level security;
alter table app_private.ai_variations enable row level security;
alter table app_private.ai_variation_scenes enable row level security;
alter table app_private.ai_jobs enable row level security;
alter table app_private.ai_outputs enable row level security;
alter table app_private.ai_quality_acceptances enable row level security;
alter table app_private.ai_releases enable row level security;
revoke all on app_private.ai_models, app_private.ai_budgets, app_private.ai_variations,
  app_private.ai_variation_scenes, app_private.ai_jobs, app_private.ai_outputs,
  app_private.ai_quality_acceptances, app_private.ai_releases
  from public, anon, authenticated, service_role;

-- Seed: verified October 19, 2026 against OpenRouter's image endpoint records
-- (output_image price per token, maximum across listed endpoints) and Google's
-- Gemini pricing page (tokens and pixels per 1:1 image). estimate = output
-- tokens x price; reserve adds a $0.03 allowance for input images/prompt.
-- Seedream Flash uses the endpoint's $0.018/output image, free input images,
-- 1K/2K and 1:1 support; its reserve keeps the same conservative $0.03 headroom.
-- The mock provider costs nothing and its outputs can never be published.
insert into app_private.ai_models (provider, model, resolution, output_px, estimate_usd, reserve_usd, source, verified_on) values
  ('mock', 'openview-mock-tint', '1K', 1024, 0, 0, 'OpenView test provider; no network call', '2026-10-19'),
  ('openrouter', 'google/gemini-3-pro-image', '1K', 1024, 0.1344, 0.1644, 'OpenRouter endpoints $0.00012/token; Google 1120 tokens', '2026-10-19'),
  ('openrouter', 'google/gemini-3-pro-image', '2K', 2048, 0.1344, 0.1644, 'OpenRouter endpoints $0.00012/token; Google 1120 tokens', '2026-10-19'),
  ('openrouter', 'google/gemini-3-pro-image', '4K', 4096, 0.2400, 0.2700, 'OpenRouter endpoints $0.00012/token; Google 2000 tokens', '2026-10-19'),
  ('openrouter', 'google/gemini-3.1-flash-image', '1K', 1024, 0.07392, 0.10392, 'OpenRouter max endpoint $0.000066/token; Google 1120 tokens', '2026-10-19'),
  ('openrouter', 'google/gemini-3.1-flash-image', '2K', 2048, 0.11088, 0.14088, 'OpenRouter max endpoint $0.000066/token; Google 1680 tokens', '2026-10-19'),
  ('openrouter', 'google/gemini-3.1-flash-image', '4K', 4096, 0.16632, 0.19632, 'OpenRouter max endpoint $0.000066/token; Google 2520 tokens', '2026-10-19'),
  ('openrouter', 'google/gemini-nano-banana-2.1', '1K', 1024, 0.0336, 0.0636, 'OpenRouter endpoint $0.00003/token; Google 1120 tokens', '2026-10-19'),
  ('openrouter', 'google/gemini-nano-banana-2.1', '2K', 2048, 0.0504, 0.0804, 'OpenRouter endpoint $0.00003/token; Google 1680 tokens', '2026-10-19'),
  ('openrouter', 'google/gemini-nano-banana-2.1', '4K', 4096, 0.1134, 0.1434, 'OpenRouter endpoint $0.00003/token; Google 3780 tokens', '2026-10-19'),
  ('openrouter', 'bytedance-seed/seedream-5-0-flash', '1K', 1024, 0.018, 0.048, 'OpenRouter Seed endpoint $0.018/output image; free input images; 1K/2K', '2026-10-19'),
  ('openrouter', 'bytedance-seed/seedream-5-0-flash', '2K', 2048, 0.018, 0.048, 'OpenRouter Seed endpoint $0.018/output image; free input images; 1K/2K', '2026-10-19');

-- ---------------------------------------------------------------------------
-- Authorization helpers (runtime calls only; no tracked dependencies)
-- ---------------------------------------------------------------------------

create or replace function app_private.ai_space_tenant(p_space uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select s.tenant_id from public.spaces s where s.id = p_space
$$;

-- Operator AI powers: aal2 session, ai.generate on the tenant (staff + active
-- expiring assignment, enforced by has_tenant_permission) and space access.
create or replace function app_private.ai_can_generate(p_tenant uuid, p_space uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or p_tenant is null or p_space is null then return false; end if;
  if coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2' then return false; end if;
  return public.has_tenant_permission(p_tenant, 'ai.generate')
     and public.has_space_permission(p_space, 'space.read')
     and app_private.ai_space_tenant(p_space) = p_tenant;
end $$;

-- Service functions recheck the recorded requesting operator, the same way
-- complete_space_asset rechecks its verified actor. The service credential
-- never substitutes for that operator's authorization.
create or replace function app_private.ai_actor_can_generate(p_actor uuid, p_tenant uuid, p_space uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare old_claims text; permitted boolean;
begin
  old_claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_actor, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  permitted := app_private.ai_can_generate(p_tenant, p_space);
  perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  return coalesce(permitted, false);
end $$;

create or replace function app_private.ai_require_service()
returns void language plpgsql stable set search_path = '' as $$
begin
  if current_setting('role', true) is distinct from 'service_role' then
    raise exception 'Service executor only' using errcode = '42501';
  end if;
end $$;

create or replace function app_private.ai_job_json(p_job app_private.ai_jobs)
returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(p_job) - 'mask' - 'idempotency_key' - 'claim_token'
$$;

-- Month-to-date committed spend: reserved or unknown jobs count at their
-- reservation, reported jobs at their actual charge.
create or replace function app_private.ai_month_committed(p_tenant uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when j.cost_status = 'actual' then j.actual_usd
                           when j.cost_status in ('reserved', 'unknown') then j.reserved_usd
                           else 0 end), 0)
  from app_private.ai_jobs j
  where j.tenant_id = p_tenant and j.created_at >= date_trunc('month', now())
$$;

-- Full contributing ancestry of an output, OLDEST FIRST, as jsonb rows.
-- Fails closed (55000) on a missing link, a cycle, a depth that disagrees
-- with the stored chain_depth, mixed scenes, or more than the 100-edit cap.
-- Never returns a truncated list.
create or replace function app_private.ai_output_chain(p_output uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare cur uuid := p_output; o app_private.ai_outputs; items jsonb := '[]'::jsonb; seen uuid[] := '{}';
  expected integer; scene uuid; source uuid; n integer := 0;
begin
  if p_output is null then return items; end if;
  while cur is not null loop
    if cur = any (seen) then raise exception 'Edit history contains a cycle' using errcode = '55000'; end if;
    select * into o from app_private.ai_outputs where id = cur;
    if not found then raise exception 'Edit history is incomplete' using errcode = '55000'; end if;
    if n = 0 then expected := o.chain_depth; scene := o.scene_id; source := o.source_asset_id; end if;
    if o.chain_depth is distinct from expected - n or o.scene_id <> scene or o.source_asset_id <> source then
      raise exception 'Edit history is inconsistent' using errcode = '55000'; end if;
    n := n + 1;
    if n > 100 then raise exception 'Edit history exceeds the supported depth' using errcode = '55000'; end if;
    seen := seen || cur;
    items := jsonb_build_array(to_jsonb(o)) || items;
    cur := o.base_output_id;
  end loop;
  if n <> expected then raise exception 'Edit history is incomplete' using errcode = '55000'; end if;
  return items;
end $$;

-- ---------------------------------------------------------------------------
-- Operator and reviewer functions (caller JWT)
-- ---------------------------------------------------------------------------

create or replace function public.ai_set_budget(
  p_tenant uuid, p_monthly_limit numeric, p_per_job_limit numeric, p_max_concurrent integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare b app_private.ai_budgets;
begin
  if not app_private.is_platform_admin() then raise exception 'not permitted' using errcode = '42501'; end if;
  if not exists (select 1 from public.tenants where id = p_tenant) then
    raise exception 'Unknown client account' using errcode = '22023'; end if;
  insert into app_private.ai_budgets (tenant_id, monthly_limit_usd, per_job_limit_usd, max_concurrent, updated_by, updated_at)
    values (p_tenant, p_monthly_limit, p_per_job_limit, p_max_concurrent, auth.uid(), now())
    on conflict (tenant_id) do update set monthly_limit_usd = excluded.monthly_limit_usd,
      per_job_limit_usd = excluded.per_job_limit_usd, max_concurrent = excluded.max_concurrent,
      updated_by = excluded.updated_by, updated_at = now()
    returning * into b;
  perform app_private.record_audit(p_tenant, 'ai.budget.set', 'ai_budget', p_tenant::text,
    jsonb_build_object('monthly', p_monthly_limit, 'per_job', p_per_job_limit, 'concurrent', p_max_concurrent));
  return to_jsonb(b);
end $$;

-- Editor state for operators; review state for client approvers.
create or replace function public.ai_space_state(p_space uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t uuid := app_private.ai_space_tenant(p_space); operator boolean; reviewer boolean;
begin
  operator := app_private.ai_can_generate(t, p_space);
  reviewer := t is not null and public.has_tenant_permission(t, 'review.approve')
              and public.has_space_permission(p_space, 'space.read');
  if not (operator or reviewer) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'tenantId', t,
    'spaceId', p_space,
    'canGenerate', operator,
    'canApprove', reviewer,
    'canPublish', public.has_tenant_permission(t, 'release.publish'),
    'budget', case when operator then (select jsonb_build_object('monthlyLimitUsd', b.monthly_limit_usd,
        'perJobLimitUsd', b.per_job_limit_usd, 'maxConcurrent', b.max_concurrent,
        'committedUsd', app_private.ai_month_committed(t),
        'activeJobs', (select count(*) from app_private.ai_jobs j where j.tenant_id = t
                       and j.status in ('queued', 'claimed', 'dispatched')))
      from app_private.ai_budgets b where b.tenant_id = t) end,
    'models', case when operator then (select coalesce(jsonb_agg(to_jsonb(m) order by m.provider, m.model, m.resolution), '[]')
      from app_private.ai_models m where m.enabled) else '[]'::jsonb end,
    'variations', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'status', v.status,
        'revision', v.revision, 'approvedRevision', v.approved_revision, 'baseTourRevision', v.base_tour_revision,
        'document', v.document, 'createdAt', v.created_at,
        'scenes', (select coalesce(jsonb_object_agg(s.scene_id, s.output_id), '{}') from app_private.ai_variation_scenes s
                   where s.variation_id = v.id)) order by v.created_at), '[]')
      from app_private.ai_variations v where v.space_id = p_space and v.tenant_id = t),
    'outputs', (select coalesce(jsonb_agg(to_jsonb(o) || jsonb_build_object('qualityAccepted',
        exists (select 1 from app_private.ai_quality_acceptances q where q.output_id = o.id)) order by o.created_at), '[]')
      from app_private.ai_outputs o where o.space_id = p_space and o.tenant_id = t),
    'jobs', case when operator then (select coalesce(jsonb_agg(app_private.ai_job_json(j) order by j.created_at desc), '[]')
      from (select * from app_private.ai_jobs j where j.space_id = p_space and j.tenant_id = t
            order by j.created_at desc limit 50) j) else '[]'::jsonb end
  );
end $$;

create or replace function public.ai_create_variation(p_space uuid, p_name text, p_expected_tour_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t uuid := app_private.ai_space_tenant(p_space); tour public.space_tours; v app_private.ai_variations;
begin
  if not app_private.ai_can_generate(t, p_space) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 200 then
    raise exception 'Invalid variation name' using errcode = '22023'; end if;
  select * into tour from public.space_tours where space_id = p_space;
  if not found or jsonb_array_length(tour.document -> 'scenes') = 0 then
    raise exception 'Save the original tour before creating a design' using errcode = '22023'; end if;
  if tour.revision is distinct from p_expected_tour_revision then
    raise exception 'Tour changed; reload before creating a design' using errcode = 'PT409'; end if;
  insert into app_private.ai_variations (tenant_id, space_id, name, base_tour_revision, document, created_by)
    values (t, p_space, btrim(p_name), tour.revision, tour.document, auth.uid()) returning * into v;
  perform app_private.record_audit(t, 'ai.variation.created', 'ai_variation', v.id::text,
    jsonb_build_object('space_id', p_space, 'base_tour_revision', tour.revision));
  return to_jsonb(v);
end $$;

create or replace function public.ai_create_job(
  p_variation uuid, p_scene uuid, p_expected_base_output uuid, p_idempotency_key text,
  p_kind text, p_prompt text, p_camera jsonb, p_mask jsonb, p_reference_scenes uuid[],
  p_provider text, p_model text, p_resolution text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v app_private.ai_variations; existing app_private.ai_jobs; j app_private.ai_jobs;
  m app_private.ai_models; b app_private.ai_budgets; scene jsonb; asset uuid; head uuid;
  committed numeric; active integer; yaw numeric; pitch numeric; fov numeric; existing_edits integer; mock_base boolean;
begin
  select * into v from app_private.ai_variations where id = p_variation;
  if not found or not app_private.ai_can_generate(v.tenant_id, v.space_id) then
    raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9_-]{16,80}$' then
    raise exception 'Invalid request key' using errcode = '22023'; end if;

  -- Serialize this tenant's reservations. Lock the budget before the
  -- idempotency check so two identical requests cannot both insert.
  select * into b from app_private.ai_budgets where tenant_id = v.tenant_id for update;
  if not found then raise exception 'No AI budget is configured for this client' using errcode = '54000'; end if;
  select * into existing from app_private.ai_jobs
    where tenant_id = v.tenant_id and created_by = auth.uid() and idempotency_key = p_idempotency_key;
  if found then
    if existing.variation_id <> p_variation or existing.scene_id <> p_scene or existing.prompt <> coalesce(p_prompt, '')
       or existing.model <> p_model or existing.resolution <> p_resolution then
      raise exception 'Request key reused for a different job' using errcode = '22023'; end if;
    return app_private.ai_job_json(existing) || jsonb_build_object('duplicate', true);
  end if;

  if v.status = 'published' then raise exception 'Published designs are read-only; create a new design' using errcode = '22023'; end if;
  if p_kind not in ('edit', 'remove') or p_prompt is null or char_length(p_prompt) > 2000
     or (p_kind = 'edit' and char_length(btrim(p_prompt)) = 0) then
    raise exception 'Invalid prompt' using errcode = '22023'; end if;
  if p_mask is null or jsonb_typeof(p_mask) <> 'object' or octet_length(p_mask::text) > 262144 then
    raise exception 'Invalid selection' using errcode = '22023'; end if;
  if p_camera is null or jsonb_typeof(p_camera) <> 'object' or p_camera - 'yaw' - 'pitch' - 'fov' <> '{}'::jsonb
     or jsonb_typeof(p_camera -> 'yaw') <> 'number' or jsonb_typeof(p_camera -> 'pitch') <> 'number'
     or jsonb_typeof(p_camera -> 'fov') <> 'number' then
    raise exception 'Invalid view' using errcode = '22023'; end if;
  yaw := (p_camera ->> 'yaw')::numeric; pitch := (p_camera ->> 'pitch')::numeric; fov := (p_camera ->> 'fov')::numeric;
  if yaw < -180 or yaw > 180 or pitch < -90 or pitch > 90 or fov < 20 or fov > 110 then
    raise exception 'Invalid view' using errcode = '22023'; end if;

  select e.value into scene from jsonb_array_elements(v.document -> 'scenes') e where e.value ->> 'id' = p_scene::text;
  if scene is null then raise exception 'Scene is not part of this design' using errcode = '22023'; end if;
  asset := (scene ->> 'assetId')::uuid;
  if not exists (select 1 from public.space_assets a where a.id = asset and a.space_id = v.space_id and a.status = 'ready') then
    raise exception 'Scene image is not ready' using errcode = '22023'; end if;
  if coalesce(cardinality(p_reference_scenes), 0) > 4 or exists (
       select 1 from unnest(coalesce(p_reference_scenes, '{}')) r
       where r = p_scene or not exists (select 1 from jsonb_array_elements(v.document -> 'scenes') e where e.value ->> 'id' = r::text)) then
    raise exception 'Invalid reference scenes' using errcode = '22023'; end if;

  -- Optimistic base: the edit must start from the scene's current applied output.
  select output_id into head from app_private.ai_variation_scenes where variation_id = p_variation and scene_id = p_scene;
  if head is distinct from p_expected_base_output then
    raise exception 'This scene changed; reload before generating' using errcode = 'PT409'; end if;

  select * into m from app_private.ai_models where provider = p_provider and model = p_model and resolution = p_resolution and enabled;
  if not found then raise exception 'Unknown or disabled model' using errcode = '22023'; end if;
  if head is not null then
    -- Refuse up front rather than accept work whose base cannot be rebuilt.
    -- ai_output_chain fails closed on any incomplete or cyclic history.
    select jsonb_array_length(chain), exists (select 1 from jsonb_array_elements(chain) e where (e.value ->> 'is_mock')::boolean)
      into existing_edits, mock_base
      from (select app_private.ai_output_chain(head) as chain) c;
    if existing_edits >= 100 then
      raise exception 'This scene already has 100 stacked edits in this design; start a new design from the saved tour' using errcode = '54000'; end if;
    -- Mock pixels can never be published, so a paid edit must not build on them.
    if mock_base and p_provider <> 'mock' then
      raise exception 'A real generation cannot build on a mock result; start from the original or a real result' using errcode = '22023'; end if;
  end if;
  if m.reserve_usd > b.per_job_limit_usd then raise exception 'This model exceeds the per-job limit' using errcode = '54000'; end if;
  select count(*) into active from app_private.ai_jobs where tenant_id = v.tenant_id and status in ('queued', 'claimed', 'dispatched');
  if active >= b.max_concurrent then raise exception 'Too many AI jobs are running for this client' using errcode = '54000'; end if;
  committed := app_private.ai_month_committed(v.tenant_id);
  if committed + m.reserve_usd > b.monthly_limit_usd then
    raise exception 'Monthly AI budget would be exceeded' using errcode = '54000'; end if;

  insert into app_private.ai_jobs (tenant_id, space_id, variation_id, scene_id, source_asset_id, base_output_id,
      created_by, idempotency_key, kind, prompt, camera, mask, reference_scene_ids, provider, model, resolution,
      output_px, estimated_usd, reserved_usd)
    values (v.tenant_id, v.space_id, p_variation, p_scene, asset, head, auth.uid(), p_idempotency_key, p_kind,
      p_prompt, p_camera, p_mask, coalesce(p_reference_scenes, '{}'), p_provider, p_model, p_resolution,
      m.output_px, m.estimate_usd, m.reserve_usd)
    returning * into j;
  perform app_private.record_audit(v.tenant_id, 'ai.job.created', 'ai_job', j.id::text,
    jsonb_build_object('space_id', v.space_id, 'variation_id', p_variation, 'scene_id', p_scene,
      'provider', p_provider, 'model', p_model, 'resolution', p_resolution, 'reserved_usd', m.reserve_usd));
  return app_private.ai_job_json(j) || jsonb_build_object('duplicate', false);
end $$;

create or replace function public.ai_cancel_job(p_job uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j app_private.ai_jobs;
begin
  select * into j from app_private.ai_jobs where id = p_job for update;
  if not found or not app_private.ai_can_generate(j.tenant_id, j.space_id) then
    raise exception 'Not allowed' using errcode = '42501'; end if;
  if j.status in ('queued', 'claimed') then
    -- Not dispatched: nothing can have been billed.
    update app_private.ai_jobs set status = 'cancelled', stage = 'cancelled', stage_at = now(), finished_at = now(),
      cost_status = 'released', lease_expires_at = null where id = p_job returning * into j;
  elsif j.status = 'dispatched' then
    -- Possibly billable: keep the reservation; discard the result on arrival.
    update app_private.ai_jobs set cancel_requested = true where id = p_job returning * into j;
  else
    return app_private.ai_job_json(j);
  end if;
  perform app_private.record_audit(j.tenant_id, 'ai.job.cancel', 'ai_job', j.id::text,
    jsonb_build_object('status', j.status, 'cost_status', j.cost_status));
  return app_private.ai_job_json(j);
end $$;

create or replace function public.ai_apply_output(p_variation uuid, p_output uuid, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v app_private.ai_variations; o app_private.ai_outputs; head uuid;
begin
  select * into v from app_private.ai_variations where id = p_variation for update;
  if not found or not app_private.ai_can_generate(v.tenant_id, v.space_id) then
    raise exception 'Not allowed' using errcode = '42501'; end if;
  if v.status = 'published' then raise exception 'Published designs are read-only' using errcode = '22023'; end if;
  if v.revision is distinct from p_expected_revision then
    raise exception 'Design changed; reload before applying' using errcode = 'PT409'; end if;
  select * into o from app_private.ai_outputs where id = p_output and variation_id = p_variation;
  if not found then raise exception 'Unknown result' using errcode = '22023'; end if;
  select output_id into head from app_private.ai_variation_scenes where variation_id = p_variation and scene_id = o.scene_id;
  if head is distinct from o.base_output_id then
    raise exception 'This result was made from an older version of the scene' using errcode = 'PT409'; end if;
  insert into app_private.ai_variation_scenes (variation_id, scene_id, output_id, applied_by)
    values (p_variation, o.scene_id, o.id, auth.uid())
    on conflict (variation_id, scene_id) do update set output_id = excluded.output_id,
      applied_by = excluded.applied_by, applied_at = now();
  -- Any change invalidates a previous approval.
  update app_private.ai_variations set revision = revision + 1, status = 'draft', approved_revision = null,
    approved_by = null, approved_at = null, updated_at = now() where id = p_variation returning * into v;
  perform app_private.record_audit(v.tenant_id, 'ai.output.applied', 'ai_variation', v.id::text,
    jsonb_build_object('output_id', o.id, 'scene_id', o.scene_id, 'revision', v.revision));
  return to_jsonb(v);
end $$;

-- Client approval follows the existing review.approve grant (owner/reviewer).
create or replace function public.ai_approve_variation(p_variation uuid, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v app_private.ai_variations;
begin
  select * into v from app_private.ai_variations where id = p_variation for update;
  if not found or not public.has_tenant_permission(v.tenant_id, 'review.approve')
     or not public.has_space_permission(v.space_id, 'space.read') then
    raise exception 'Not allowed' using errcode = '42501'; end if;
  if v.revision is distinct from p_expected_revision then
    raise exception 'Design changed; review the latest version' using errcode = 'PT409'; end if;
  if v.status = 'published' then raise exception 'Already published' using errcode = '22023'; end if;
  if not exists (select 1 from app_private.ai_variation_scenes where variation_id = p_variation) then
    raise exception 'This design has no applied results' using errcode = '22023'; end if;
  update app_private.ai_variations set status = 'approved', approved_revision = revision, approved_by = auth.uid(),
    approved_at = now(), updated_at = now() where id = p_variation returning * into v;
  perform app_private.record_audit(v.tenant_id, 'ai.variation.approved', 'ai_variation', v.id::text,
    jsonb_build_object('revision', v.revision));
  return to_jsonb(v);
end $$;

create or replace function public.ai_accept_quality(p_output uuid, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o app_private.ai_outputs; a app_private.ai_quality_acceptances;
begin
  select * into o from app_private.ai_outputs where id = p_output;
  if not found or not app_private.ai_can_generate(o.tenant_id, o.space_id) then
    raise exception 'Not allowed' using errcode = '42501'; end if;
  if o.is_mock then raise exception 'Mock results cannot be accepted for publication' using errcode = '22023'; end if;
  if p_note is null or char_length(btrim(p_note)) not between 1 and 500 then
    raise exception 'Describe what was inspected' using errcode = '22023'; end if;
  insert into app_private.ai_quality_acceptances (output_id, accepted_by, note)
    values (p_output, auth.uid(), btrim(p_note))
    on conflict (output_id) do nothing returning * into a;
  if a.output_id is null then select * into a from app_private.ai_quality_acceptances where output_id = p_output; end if;
  perform app_private.record_audit(o.tenant_id, 'ai.output.quality_accepted', 'ai_output', o.id::text,
    jsonb_build_object('below_target', o.below_target, 'below_source_density', o.below_source_density));
  return to_jsonb(a);
end $$;

-- Publication: operator-only release.publish, exact approved revision. Every
-- output that contributes pixels to an applied scene (the head AND its whole
-- ancestry) must be non-mock, and every quality-flagged contributor needs an
-- explicit acceptance. Records a release; never modifies the live tour.
create or replace function public.ai_publish_variation(p_variation uuid, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v app_private.ai_variations; r app_private.ai_releases; outputs jsonb; head record; item jsonb;
begin
  select * into v from app_private.ai_variations where id = p_variation for update;
  if not found or coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2'
     or not public.has_tenant_permission(v.tenant_id, 'release.publish')
     or not public.has_space_permission(v.space_id, 'space.read') then
    raise exception 'Not allowed' using errcode = '42501'; end if;
  if v.revision is distinct from p_expected_revision then
    raise exception 'Design changed; reload before publishing' using errcode = 'PT409'; end if;
  if v.status <> 'approved' or v.approved_revision is distinct from v.revision then
    raise exception 'The client has not approved this exact version' using errcode = '22023'; end if;
  for head in select s.output_id from app_private.ai_variation_scenes s where s.variation_id = p_variation loop
    -- Fails closed on a missing, inconsistent or cyclic ancestry.
    for item in select e.value from jsonb_array_elements(app_private.ai_output_chain(head.output_id)) e loop
      if (item ->> 'is_mock')::boolean then
        raise exception 'Mock results cannot be published, including mock edits underneath a later result' using errcode = '22023'; end if;
      if ((item ->> 'below_target')::boolean or (item ->> 'below_source_density')::boolean)
         and not exists (select 1 from app_private.ai_quality_acceptances q where q.output_id = (item ->> 'id')::uuid) then
        raise exception 'Accept the flagged image quality of every contributing edit before publishing' using errcode = '22023'; end if;
    end loop;
  end loop;
  select jsonb_object_agg(s.scene_id, s.output_id) into outputs from app_private.ai_variation_scenes s where s.variation_id = p_variation;
  insert into app_private.ai_releases (tenant_id, space_id, variation_id, variation_revision, document, scene_outputs, published_by)
    values (v.tenant_id, v.space_id, v.id, v.revision, v.document, outputs, auth.uid()) returning * into r;
  update app_private.ai_variations set status = 'published', updated_at = now() where id = p_variation;
  perform app_private.record_audit(v.tenant_id, 'ai.variation.published', 'ai_release', r.id::text,
    jsonb_build_object('variation_id', v.id, 'revision', v.revision));
  return to_jsonb(r);
end $$;

-- ---------------------------------------------------------------------------
-- Service executor functions. Callable only by the service role; each one
-- rechecks the requesting operator's live authorization.
--
-- Claim fencing: ai_claim_job issues a fresh random claim token. Every later
-- worker transition must present the CURRENT token and is checked under the
-- row lock, together with the lease and a legal state. Re-queuing an expired
-- claim clears the token, so a stalled worker cannot fail, extend, dispatch
-- or finalize a replacement worker's job. Loss of ownership raises PT410.
-- ---------------------------------------------------------------------------

create or replace function app_private.ai_lock_claimed_job(p_job uuid, p_claim uuid)
returns app_private.ai_jobs language plpgsql security definer set search_path = '' as $$
declare j app_private.ai_jobs;
begin
  select * into j from app_private.ai_jobs where id = p_job for update;
  if not found or p_claim is null or j.claim_token is distinct from p_claim then
    raise exception 'This worker no longer owns the job' using errcode = 'PT410'; end if;
  return j;
end $$;

create or replace function public.ai_claim_job(p_job uuid, p_lease_seconds integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j app_private.ai_jobs; a public.space_assets; refs jsonb; chain_json jsonb; base_depth integer := 0;
begin
  perform app_private.ai_require_service();
  if p_lease_seconds is null or p_lease_seconds not between 30 and 900 then
    raise exception 'Invalid lease' using errcode = '22023'; end if;

  -- Expired leases. Before dispatch: retry (bounded) under a NEW claim. After
  -- dispatch: the provider may have billed, so never re-dispatch; keep the
  -- cost reserved and keep the token so only that worker can still report.
  update app_private.ai_jobs set status = 'failed', stage = 'failed', stage_at = now(), finished_at = now(),
      cost_status = 'unknown', error_code = 'lease_expired_after_dispatch', lease_expires_at = null,
      error_message = 'The worker stopped after sending the request. The provider may have charged; reconcile before retrying.'
    where status = 'dispatched' and lease_expires_at < now();
  update app_private.ai_jobs set status = 'failed', stage = 'failed', stage_at = now(), finished_at = now(),
      cost_status = 'released', error_code = 'retries_exhausted', lease_expires_at = null, claim_token = null,
      error_message = 'The worker stopped repeatedly before sending the request. Nothing was charged.'
    where status = 'claimed' and lease_expires_at < now() and attempts >= 3;
  update app_private.ai_jobs set status = 'queued', stage = 'queued', stage_at = now(), lease_expires_at = null, claim_token = null
    where status = 'claimed' and lease_expires_at < now() and attempts < 3;

  select * into j from app_private.ai_jobs
    where status = 'queued' and (p_job is null or id = p_job)
    order by created_at limit 1 for update skip locked;
  if not found then return null; end if;

  if not app_private.ai_actor_can_generate(j.created_by, j.tenant_id, j.space_id) then
    update app_private.ai_jobs set status = 'failed', stage = 'failed', stage_at = now(), finished_at = now(),
      cost_status = 'released', error_code = 'authorization_revoked',
      error_message = 'Operator access ended before the request was sent. Nothing was charged.'
      where id = j.id returning * into j;
    perform app_private.record_audit(j.tenant_id, 'service.ai.job.revoked', 'ai_job', j.id::text, '{}'::jsonb);
    return jsonb_build_object('job', app_private.ai_job_json(j), 'runnable', false);
  end if;

  -- The current version is the original plus EVERY earlier applied patch,
  -- oldest first. An incomplete, inconsistent or cyclic history fails the
  -- job closed (nothing charged) instead of reconstructing a wrong base.
  if j.base_output_id is not null then
    begin
      select coalesce(jsonb_agg(jsonb_build_object('id', e.value ->> 'id', 'patchPath', e.value ->> 'patch_path',
          'patchX', (e.value ->> 'patch_x')::integer, 'patchY', (e.value ->> 'patch_y')::integer,
          'patchWidth', (e.value ->> 'patch_width')::integer, 'patchHeight', (e.value ->> 'patch_height')::integer,
          'equirectWidth', (e.value ->> 'equirect_width')::integer, 'equirectHeight', (e.value ->> 'equirect_height')::integer,
          'tenantId', e.value ->> 'tenant_id', 'spaceId', e.value ->> 'space_id', 'sceneId', e.value ->> 'scene_id',
          'sourceAssetId', e.value ->> 'source_asset_id') order by e.ordinality), '[]')
        into chain_json
        from jsonb_array_elements(app_private.ai_output_chain(j.base_output_id)) with ordinality e;
      if exists (select 1 from jsonb_array_elements(chain_json) c
                 where c ->> 'tenantId' <> j.tenant_id::text or c ->> 'spaceId' <> j.space_id::text
                    or c ->> 'sceneId' <> j.scene_id::text or c ->> 'sourceAssetId' <> j.source_asset_id::text) then
        raise exception 'Edit history belongs to a different scene' using errcode = '55000'; end if;
      base_depth := jsonb_array_length(chain_json);
    exception when others then
      update app_private.ai_jobs set status = 'failed', stage = 'failed', stage_at = now(), finished_at = now(),
        cost_status = 'released', error_code = 'base_unreconstructable',
        error_message = 'The edit history for this scene could not be fully reconstructed. Nothing was charged.'
        where id = j.id returning * into j;
      perform app_private.record_audit(j.tenant_id, 'service.ai.job.base_unreconstructable', 'ai_job', j.id::text, '{}'::jsonb);
      return jsonb_build_object('job', app_private.ai_job_json(j), 'runnable', false);
    end;
  else
    chain_json := '[]'::jsonb;
  end if;

  update app_private.ai_jobs set status = 'claimed', stage = 'preparing', stage_at = now(), attempts = attempts + 1,
    claim_token = gen_random_uuid(), lease_expires_at = now() + make_interval(secs => p_lease_seconds)
    where id = j.id returning * into j;
  select * into a from public.space_assets where id = j.source_asset_id;
  select coalesce(jsonb_agg(jsonb_build_object('sceneId', r.scene_id, 'originalPath', sa.original_path,
      'viewerPath', sa.viewer_path)), '[]')
    into refs
    from unnest(j.reference_scene_ids) r(scene_id)
    join app_private.ai_variations v on v.id = j.variation_id
    join lateral (select (e.value ->> 'assetId')::uuid asset_id from jsonb_array_elements(v.document -> 'scenes') e
                  where e.value ->> 'id' = r.scene_id::text) sc on true
    join public.space_assets sa on sa.id = sc.asset_id and sa.space_id = j.space_id and sa.status = 'ready';
  return jsonb_build_object('runnable', true,
    'claimToken', j.claim_token,
    'job', app_private.ai_job_json(j) || jsonb_build_object('mask', j.mask),
    'source', jsonb_build_object('assetId', a.id, 'originalPath', a.original_path, 'contentType', a.content_type,
      'width', a.width, 'height', a.height, 'sha256', a.sha256, 'originalFilename', a.original_filename),
    'basePatches', chain_json,
    'baseDepth', base_depth,
    'references', refs);
end $$;

create or replace function public.ai_job_progress(p_job uuid, p_claim uuid, p_stage text, p_lease_seconds integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j app_private.ai_jobs;
begin
  perform app_private.ai_require_service();
  j := app_private.ai_lock_claimed_job(p_job, p_claim);
  if j.status not in ('claimed', 'dispatched') or j.lease_expires_at is null or j.lease_expires_at < now() then
    raise exception 'This worker no longer owns the job' using errcode = 'PT410'; end if;
  if p_stage not in ('preparing', 'blending', 'validating') then raise exception 'Invalid stage' using errcode = '22023'; end if;
  update app_private.ai_jobs set stage = p_stage, stage_at = now(),
    lease_expires_at = now() + make_interval(secs => greatest(30, least(coalesce(p_lease_seconds, 300), 900)))
    where id = p_job returning * into j;
  return app_private.ai_job_json(j);
end $$;

-- Last checkpoint before a possibly billable provider call: current claim,
-- unexpired lease, still claimed (not cancelled), operator still authorized.
create or replace function public.ai_mark_dispatched(p_job uuid, p_claim uuid, p_lease_seconds integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j app_private.ai_jobs;
begin
  perform app_private.ai_require_service();
  j := app_private.ai_lock_claimed_job(p_job, p_claim);
  if j.status <> 'claimed' or j.lease_expires_at is null or j.lease_expires_at < now() then
    raise exception 'This worker no longer owns the job' using errcode = 'PT410'; end if;
  if not app_private.ai_actor_can_generate(j.created_by, j.tenant_id, j.space_id) then
    update app_private.ai_jobs set status = 'failed', stage = 'failed', stage_at = now(), finished_at = now(),
      cost_status = 'released', error_code = 'authorization_revoked', lease_expires_at = null,
      error_message = 'Operator access ended before the request was sent. Nothing was charged.'
      where id = p_job returning * into j;
    return jsonb_build_object('job', app_private.ai_job_json(j), 'dispatch', false);
  end if;
  update app_private.ai_jobs set status = 'dispatched', stage = 'generating', stage_at = now(), dispatched_at = now(),
    lease_expires_at = now() + make_interval(secs => greatest(30, least(coalesce(p_lease_seconds, 600), 900)))
    where id = p_job returning * into j;
  return jsonb_build_object('job', app_private.ai_job_json(j), 'dispatch', true);
end $$;

-- Read by the owning worker before storing results, so cancelled or
-- no-longer-authorized work is discarded without writing any object.
create or replace function public.ai_job_status(p_job uuid, p_claim uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j app_private.ai_jobs;
begin
  perform app_private.ai_require_service();
  j := app_private.ai_lock_claimed_job(p_job, p_claim);
  return app_private.ai_job_json(j) || jsonb_build_object('authorized',
    app_private.ai_actor_can_generate(j.created_by, j.tenant_id, j.space_id));
end $$;

-- Accepts the result only from the current claimant: either while
-- dispatched, or late after its own lease expired post-dispatch (the job was
-- never re-dispatched, so no other worker can hold that token). The reported
-- charge is recorded without replacing an actual charge already on the row.
-- Cost precedence under the claim row lock: an existing actual (including
-- zero, whether reconciled or reported earlier) wins over all late worker
-- values. Conflicting non-null reports are retained as audit evidence only.
-- With no known actual, use the worker value or keep an unknown reservation.
create or replace function public.ai_complete_job(p_job uuid, p_claim uuid, p_output jsonb, p_actual_usd numeric, p_provider_request_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j app_private.ai_jobs; o app_private.ai_outputs; previous_actual numeric; prefix text; depth integer := 1;
begin
  perform app_private.ai_require_service();
  j := app_private.ai_lock_claimed_job(p_job, p_claim);
  if not (j.status = 'dispatched' or (j.status = 'failed' and j.error_code = 'lease_expired_after_dispatch')) then
    raise exception 'Job is not awaiting a result' using errcode = 'PT410'; end if;
  if p_actual_usd is not null and (p_actual_usd < 0 or p_actual_usd > 1000) then
    raise exception 'Invalid cost' using errcode = '22023'; end if;
  previous_actual := j.actual_usd;
  update app_private.ai_jobs set actual_usd = coalesce(j.actual_usd, p_actual_usd),
    cost_status = case when coalesce(j.actual_usd, p_actual_usd) is null then 'unknown' else 'actual' end,
    provider_request_id = left(p_provider_request_id, 200) where id = p_job returning * into j;
  perform app_private.record_audit(j.tenant_id, 'service.ai.cost.reported', 'ai_job', j.id::text,
    jsonb_build_object('source', 'completion', 'reported_actual_usd', p_actual_usd,
      'actual_usd', j.actual_usd, 'cost_status', j.cost_status,
      'precedence', case when previous_actual is not null then 'existing_actual'
                         when p_actual_usd is not null then 'worker_actual' else 'unknown' end,
      'cost_conflict', previous_actual is not null and p_actual_usd is not null and previous_actual <> p_actual_usd));

  if j.cancel_requested then
    update app_private.ai_jobs set status = 'cancelled', stage = 'cancelled', stage_at = now(), finished_at = now(),
      lease_expires_at = null where id = p_job returning * into j;
    return jsonb_build_object('job', app_private.ai_job_json(j), 'stored', false);
  end if;
  -- Finalize checkpoint: access may have been revoked while generating.
  if not app_private.ai_actor_can_generate(j.created_by, j.tenant_id, j.space_id) then
    update app_private.ai_jobs set status = 'failed', stage = 'failed', stage_at = now(), finished_at = now(),
      error_code = 'authorization_revoked', lease_expires_at = null,
      error_message = 'Operator access ended while generating. The result was not stored.'
      where id = p_job returning * into j;
    return jsonb_build_object('job', app_private.ai_job_json(j), 'stored', false);
  end if;
  if p_output is null then
    -- Nothing to store (the worker discarded it); keep the recorded charge.
    update app_private.ai_jobs set status = 'failed', stage = 'failed', stage_at = now(), finished_at = now(),
      error_code = coalesce(error_code, 'not_stored'), lease_expires_at = null where id = p_job returning * into j;
    return jsonb_build_object('job', app_private.ai_job_json(j), 'stored', false);
  end if;

  prefix := j.tenant_id::text || '/' || j.space_id::text || '/ai/' || j.id::text || '/';
  -- Exact names under this job's own prefix; no traversal or foreign paths.
  if coalesce(p_output ->> 'masterPath', '') !~ ('^' || prefix || 'master[.](png|jpg|webp)$')
     or p_output ->> 'patchPath' is distinct from prefix || 'patch.png'
     or p_output ->> 'viewerPath' is distinct from prefix || 'viewer.jpg' then
    raise exception 'Invalid output paths' using errcode = '22023'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'tenant-media' and name = p_output ->> 'masterPath')
     or not exists (select 1 from storage.objects where bucket_id = 'tenant-media' and name = p_output ->> 'patchPath')
     or not exists (select 1 from storage.objects where bucket_id = 'tenant-media' and name = p_output ->> 'viewerPath') then
    raise exception 'Stored result missing' using errcode = '22023'; end if;
  if j.base_output_id is not null then
    select chain_depth + 1 into depth from app_private.ai_outputs where id = j.base_output_id;
  end if;
  insert into app_private.ai_outputs (tenant_id, space_id, job_id, variation_id, scene_id, source_asset_id, base_output_id,
      chain_depth, master_path, master_sha256, master_content_type, master_width, master_height, patch_path, patch_x, patch_y,
      patch_width, patch_height, viewer_path, equirect_width, equirect_height, source_px_per_degree,
      patch_px_per_degree, below_target, below_source_density, is_mock, model)
    values (j.tenant_id, j.space_id, j.id, j.variation_id, j.scene_id, j.source_asset_id, j.base_output_id, depth,
      p_output ->> 'masterPath', p_output ->> 'masterSha256', p_output ->> 'masterContentType',
      (p_output ->> 'masterWidth')::integer, (p_output ->> 'masterHeight')::integer, p_output ->> 'patchPath',
      (p_output ->> 'patchX')::integer, (p_output ->> 'patchY')::integer, (p_output ->> 'patchWidth')::integer,
      (p_output ->> 'patchHeight')::integer, p_output ->> 'viewerPath', (p_output ->> 'equirectWidth')::integer,
      (p_output ->> 'equirectHeight')::integer, (p_output ->> 'sourcePxPerDegree')::numeric,
      (p_output ->> 'patchPxPerDegree')::numeric, (p_output ->> 'equirectWidth')::integer < 4096,
      (p_output ->> 'patchPxPerDegree')::numeric < (p_output ->> 'sourcePxPerDegree')::numeric,
      j.provider = 'mock', j.model)
    returning * into o;
  update app_private.ai_jobs set status = 'succeeded', stage = 'stored', stage_at = now(), finished_at = now(),
    error_code = null, error_message = null, output_id = o.id, lease_expires_at = null
    where id = p_job returning * into j;
  perform app_private.record_audit(j.tenant_id, 'service.ai.job.succeeded', 'ai_job', j.id::text,
    jsonb_build_object('output_id', o.id, 'cost_status', j.cost_status, 'actual_usd', j.actual_usd, 'requested_by', j.created_by));
  return jsonb_build_object('job', app_private.ai_job_json(j), 'stored', true, 'output', to_jsonb(o));
end $$;

create or replace function public.ai_fail_job(p_job uuid, p_claim uuid, p_code text, p_message text, p_actual_usd numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j app_private.ai_jobs; previous_actual numeric;
begin
  perform app_private.ai_require_service();
  j := app_private.ai_lock_claimed_job(p_job, p_claim);
  if p_code is null or p_code !~ '^[a-z_]{1,60}$' then raise exception 'Invalid failure code' using errcode = '22023'; end if;
  if p_actual_usd is not null and (p_actual_usd < 0 or p_actual_usd > 1000) then
    raise exception 'Invalid cost' using errcode = '22023'; end if;
  if j.status = 'failed' and j.error_code = 'lease_expired_after_dispatch' then
    -- Same first-known-actual precedence as completion, under the same lock.
    previous_actual := j.actual_usd;
    update app_private.ai_jobs set actual_usd = coalesce(j.actual_usd, p_actual_usd),
      cost_status = case when coalesce(j.actual_usd, p_actual_usd) is null then 'unknown' else 'actual' end
      where id = p_job returning * into j;
    perform app_private.record_audit(j.tenant_id, 'service.ai.cost.reported', 'ai_job', j.id::text,
      jsonb_build_object('source', 'late_failure', 'reported_actual_usd', p_actual_usd,
        'actual_usd', j.actual_usd, 'cost_status', j.cost_status,
        'precedence', case when previous_actual is not null then 'existing_actual'
                           when p_actual_usd is not null then 'worker_actual' else 'unknown' end,
        'cost_conflict', previous_actual is not null and p_actual_usd is not null and previous_actual <> p_actual_usd));
    return app_private.ai_job_json(j);
  end if;
  if j.status not in ('claimed', 'dispatched') then raise exception 'Job is not running' using errcode = 'PT410'; end if;
  update app_private.ai_jobs set status = 'failed', stage = 'failed', stage_at = now(), finished_at = now(),
    error_code = p_code, error_message = left(coalesce(p_message, 'Generation failed.'), 500), lease_expires_at = null,
    actual_usd = case when j.status = 'dispatched' then p_actual_usd end,
    -- Never dispatched: nothing billed. Dispatched without a reported charge:
    -- possibly billed, so the reservation stays until reconciled.
    cost_status = case when j.status = 'claimed' then 'released'
                       when p_actual_usd is not null then 'actual' else 'unknown' end
    where id = p_job returning * into j;
  perform app_private.record_audit(j.tenant_id, 'service.ai.job.failed', 'ai_job', j.id::text,
    jsonb_build_object('code', p_code, 'cost_status', j.cost_status));
  return app_private.ai_job_json(j);
end $$;

create or replace function public.ai_reconcile_cost(p_job uuid, p_actual_usd numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j app_private.ai_jobs;
begin
  perform app_private.ai_require_service();
  if p_actual_usd is null or p_actual_usd < 0 or p_actual_usd > 1000 then raise exception 'Invalid cost' using errcode = '22023'; end if;
  select * into j from app_private.ai_jobs where id = p_job for update;
  if not found or j.cost_status <> 'unknown' then raise exception 'No unknown charge to reconcile' using errcode = '22023'; end if;
  update app_private.ai_jobs set actual_usd = p_actual_usd, cost_status = 'actual' where id = p_job returning * into j;
  perform app_private.record_audit(j.tenant_id, 'service.ai.cost.reconciled', 'ai_job', j.id::text,
    jsonb_build_object('actual_usd', p_actual_usd));
  return app_private.ai_job_json(j);
end $$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke all on function
  app_private.ai_space_tenant(uuid), app_private.ai_can_generate(uuid, uuid),
  app_private.ai_actor_can_generate(uuid, uuid, uuid), app_private.ai_require_service(),
  app_private.ai_job_json(app_private.ai_jobs), app_private.ai_month_committed(uuid),
  app_private.ai_output_chain(uuid), app_private.ai_lock_claimed_job(uuid, uuid)
  from public, anon, authenticated;
revoke all on function
  public.ai_set_budget(uuid, numeric, numeric, integer), public.ai_space_state(uuid),
  public.ai_create_variation(uuid, text, integer),
  public.ai_create_job(uuid, uuid, uuid, text, text, text, jsonb, jsonb, uuid[], text, text, text),
  public.ai_cancel_job(uuid), public.ai_apply_output(uuid, uuid, integer),
  public.ai_approve_variation(uuid, integer), public.ai_accept_quality(uuid, text),
  public.ai_publish_variation(uuid, integer), public.ai_claim_job(uuid, integer),
  public.ai_job_progress(uuid, uuid, text, integer), public.ai_mark_dispatched(uuid, uuid, integer),
  public.ai_job_status(uuid, uuid), public.ai_complete_job(uuid, uuid, jsonb, numeric, text),
  public.ai_fail_job(uuid, uuid, text, text, numeric), public.ai_reconcile_cost(uuid, numeric)
  from public, anon, authenticated, service_role;
grant execute on function
  public.ai_set_budget(uuid, numeric, numeric, integer), public.ai_space_state(uuid),
  public.ai_create_variation(uuid, text, integer),
  public.ai_create_job(uuid, uuid, uuid, text, text, text, jsonb, jsonb, uuid[], text, text, text),
  public.ai_cancel_job(uuid), public.ai_apply_output(uuid, uuid, integer),
  public.ai_approve_variation(uuid, integer), public.ai_accept_quality(uuid, text),
  public.ai_publish_variation(uuid, integer)
  to authenticated;
grant execute on function
  public.ai_claim_job(uuid, integer), public.ai_job_progress(uuid, uuid, text, integer),
  public.ai_mark_dispatched(uuid, uuid, integer), public.ai_job_status(uuid, uuid),
  public.ai_complete_job(uuid, uuid, jsonb, numeric, text), public.ai_fail_job(uuid, uuid, text, text, numeric),
  public.ai_reconcile_cost(uuid, numeric)
  to service_role;
