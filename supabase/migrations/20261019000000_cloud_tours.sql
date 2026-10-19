-- OpenView original cloud tours. Requires the two reviewed tenant migrations.
-- Original bytes stay in private Storage; only server-verified assets can be linked.
create table public.space_assets (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 space_id uuid not null,
 created_by uuid references auth.users(id) on delete set null,
 original_filename text not null check (length(original_filename) between 1 and 255),
 content_type text not null check (content_type in ('image/jpeg','image/png','image/webp')),
 declared_bytes bigint not null check (declared_bytes between 1 and 52428800),
 original_path text not null unique,
 status text not null default 'pending' check (status in ('pending','ready')),
 width integer, height integer, sha256 text, viewer_path text, thumbnail_path text,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 minutes',
 foreign key (tenant_id,space_id) references public.spaces(tenant_id,id) on delete cascade,
 unique (space_id,id),
 check ((status='pending' and width is null and height is null and sha256 is null and viewer_path is null and thumbnail_path is null)
  or (status='ready' and width is not null and height is not null and sha256 is not null and width>0 and height>0 and width::bigint*height<=80000000 and width=height*2
  and sha256 ~ '^[0-9a-f]{64}$' and viewer_path is not null and thumbnail_path is not null))
);
create index space_assets_space_idx on public.space_assets(space_id,created_at);
create table public.space_tours (
 space_id uuid primary key,
 tenant_id uuid not null,
 revision integer not null default 0 check (revision>=0),
 document jsonb not null default '{"scenes":[],"connections":[]}'::jsonb,
 updated_at timestamptz not null default now(),
 foreign key (tenant_id,space_id) references public.spaces(tenant_id,id) on delete cascade
);
alter table public.space_assets enable row level security;
alter table public.space_tours enable row level security;
revoke all on public.space_assets,public.space_tours from public,anon,authenticated,service_role;
grant select on public.space_assets,public.space_tours to authenticated,service_role;
create policy space_assets_select on public.space_assets for select to authenticated
 using (public.has_space_permission(space_id,'media.read') and (status='ready' or created_by=auth.uid()));
create policy space_tours_select on public.space_tours for select to authenticated
 using (public.has_space_permission(space_id,'space.read'));

create function public.reserve_space_asset(p_space uuid,p_filename text,p_content_type text,p_bytes bigint)
returns public.space_assets language plpgsql security definer set search_path='' as $$
declare t uuid; a public.space_assets; new_id uuid:=gen_random_uuid();
begin
 if auth.uid() is null or not public.has_space_permission(p_space,'media.write') then
  raise exception 'Not allowed' using errcode='42501'; end if;
 if p_filename is null or length(p_filename) not between 1 and 255 or p_content_type is null
 or p_content_type not in ('image/jpeg','image/png','image/webp') or p_bytes is null or p_bytes not between 1 and 52428800 then
  raise exception 'Invalid image declaration' using errcode='22023'; end if;
 select tenant_id into t from public.spaces where id=p_space for update;
 -- Serializes reservation limits for this space; pending intents cannot grow unbounded.
 if (select count(*) from public.space_assets where space_id=p_space)>=500
 or (select count(*) from public.space_assets where space_id=p_space and created_by=auth.uid()
     and status='pending' and expires_at>now())>=10 then
  raise exception 'Upload limit reached' using errcode='54000'; end if;
 insert into public.space_assets(id,tenant_id,space_id,created_by,original_filename,content_type,declared_bytes,original_path)
 values(new_id,t,p_space,auth.uid(),p_filename,p_content_type,p_bytes,t::text||'/'||p_space::text||'/'||new_id::text||'/original') returning * into a;
 perform app_private.record_audit(t,'space_assets.reserved','space_asset',new_id::text,jsonb_build_object('space_id',p_space,'bytes',p_bytes));
 return a;
end $$;
revoke all on function public.reserve_space_asset(uuid,text,text,bigint) from public,anon,authenticated;
grant execute on function public.reserve_space_asset(uuid,text,text,bigint) to authenticated;

-- Signed upload URLs reserve exactly an original object, never arbitrary/derived paths.
-- Signing may outlive our intent TTL; finalization still rejects expired intents.
drop policy openview_tenant_media_insert on storage.objects;
create policy openview_tenant_media_insert on storage.objects for insert to authenticated
 with check (bucket_id='tenant-media' and app_private.media_path_allows(bucket_id,name,'media.write')
 and exists(select 1 from public.space_assets a where a.original_path=name and a.created_by=auth.uid()
            and a.status='pending' and a.expires_at>now()));

-- Service credential is used ONLY after server byte verification and user-JWT reads.
-- It cannot be called by clients; recheck the verified actor atomically before commit.
create function public.complete_space_asset(p_asset uuid,p_actor uuid,p_aal text,p_width integer,p_height integer,p_bytes bigint,p_sha256 text,p_content_type text)
returns public.space_assets language plpgsql security definer set search_path='' as $$
declare a public.space_assets; old_claims text; permitted boolean; prefix text;
begin
 if current_setting('role',true) is distinct from 'service_role' then
  raise exception 'Service finalizer only' using errcode='42501'; end if;
 select * into a from public.space_assets where id=p_asset for update;
 if not found or a.created_by is distinct from p_actor or a.status<>'pending' or a.expires_at<=now()
 or p_aal is null or p_aal not in ('aal1','aal2') then
  raise exception 'Invalid upload intent' using errcode='22023'; end if;
 old_claims:=current_setting('request.jwt.claims',true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',p_actor,'role','authenticated','aal',p_aal)::text,true);
 permitted:=public.has_space_permission(a.space_id,'media.write');
 perform set_config('request.jwt.claims',coalesce(old_claims,''),true);
 if not permitted then raise exception 'Not allowed' using errcode='42501'; end if;
 if p_width is null or p_height is null or p_width<=0 or p_height<=0 or p_width::bigint*p_height>80000000
 or p_width<>p_height*2 or p_bytes is distinct from a.declared_bytes or p_sha256 is null
 or p_sha256 !~ '^[0-9a-f]{64}$' or p_content_type is distinct from a.content_type then
  raise exception 'Invalid verified image' using errcode='22023'; end if;
 if not exists(select 1 from storage.objects where bucket_id='tenant-media' and name=a.original_path) then
  raise exception 'Original upload missing' using errcode='22023'; end if;
 prefix:=a.tenant_id::text||'/'||a.space_id::text||'/'||a.id::text;
 if not exists(select 1 from storage.objects where bucket_id='tenant-media' and name=prefix||'/viewer.jpg')
 or not exists(select 1 from storage.objects where bucket_id='tenant-media' and name=prefix||'/thumbnail.jpg') then
  raise exception 'Viewer derivatives missing' using errcode='22023'; end if;
 update public.space_assets set status='ready',width=p_width,height=p_height,sha256=p_sha256,
 viewer_path=prefix||'/viewer.jpg',thumbnail_path=prefix||'/thumbnail.jpg' where id=p_asset returning * into a;
 perform app_private.record_audit(a.tenant_id,'service.asset.verified','space_asset',a.id::text,
 jsonb_build_object('verified_actor',p_actor,'space_id',a.space_id,'width',p_width,'height',p_height,'bytes',p_bytes,'sha256',p_sha256));
 return a;
end $$;
revoke all on function public.complete_space_asset(uuid,uuid,text,integer,integer,bigint,text,text) from public,anon,authenticated;
grant execute on function public.complete_space_asset(uuid,uuid,text,integer,integer,bigint,text,text) to service_role;

create function app_private.validate_space_tour(p_space uuid,p_doc jsonb)
returns void language plpgsql set search_path='' as $$
declare s jsonb; c jsonb; scene_ids text[]:='{}'; link_ids text[]:='{}'; uuid_pattern text:='^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
 if p_doc is null or jsonb_typeof(p_doc)<>'object' or p_doc-'scenes'-'connections'<>'{}'::jsonb
 or jsonb_typeof(p_doc->'scenes') is distinct from 'array' or jsonb_typeof(p_doc->'connections') is distinct from 'array'
 or octet_length(p_doc::text)>2097152 then raise exception 'Invalid tour document' using errcode='22023'; end if;
 if jsonb_array_length(p_doc->'scenes')>500 or jsonb_array_length(p_doc->'connections')>5000 then
  raise exception 'Tour limit reached' using errcode='22023'; end if;
 for s in select value from jsonb_array_elements(p_doc->'scenes') loop
  if jsonb_typeof(s)<>'object' or s-'id'-'name'-'originalFilename'-'order'-'assetId'<>'{}'::jsonb
  or (s->>'id') is null or (s->>'id') !~ uuid_pattern or (s->>'assetId') is null or (s->>'assetId') !~ uuid_pattern
  or (s->>'id')=any(scene_ids) or jsonb_typeof(s->'name') is distinct from 'string'
  or length(s->>'name') not between 1 and 255 or jsonb_typeof(s->'order') is distinct from 'number' then
   raise exception 'Invalid tour scene' using errcode='22023'; end if;
  if (s->>'order')::numeric<0 or (s->>'order')::numeric>9007199254740991 or (s->>'order')::numeric<>trunc((s->>'order')::numeric) then
   raise exception 'Invalid scene order' using errcode='22023'; end if;
  if not exists(select 1 from public.space_assets a where a.id=(s->>'assetId')::uuid and a.space_id=p_space
     and a.status='ready' and s->>'originalFilename'=a.original_filename) then
   raise exception 'Invalid scene asset' using errcode='22023'; end if;
  scene_ids:=array_append(scene_ids,s->>'id');
 end loop;
 for c in select value from jsonb_array_elements(p_doc->'connections') loop
  if jsonb_typeof(c)<>'object' or c-'id'-'from'-'to'-'yaw'-'pitch'-'surface'-'size'<>'{}'::jsonb
  or (c->>'id') is null or (c->>'id') !~ uuid_pattern or (c->>'id')=any(link_ids)
  or coalesce(c->>'from','')<>all(scene_ids) or coalesce(c->>'to','')<>all(scene_ids)
  or c->>'from'=c->>'to' or (c->>'surface') is null or c->>'surface' not in ('floor','wall')
  or jsonb_typeof(c->'yaw') is distinct from 'number' or jsonb_typeof(c->'pitch') is distinct from 'number' then
   raise exception 'Invalid tour connection' using errcode='22023'; end if;
  if (c->>'yaw')::numeric< -180 or (c->>'yaw')::numeric>=180 or abs((c->>'pitch')::numeric)>90
  or (c ? 'size' and (jsonb_typeof(c->'size') is distinct from 'number'
      or (c->>'size')::numeric<24 or (c->>'size')::numeric>96)) then
   raise exception 'Invalid connection appearance' using errcode='22023'; end if;
  link_ids:=array_append(link_ids,c->>'id');
 end loop;
end $$;
revoke all on function app_private.validate_space_tour(uuid,jsonb) from public,anon,authenticated;

create function public.save_space_tour(p_space uuid,p_expected_revision integer,p_document jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t uuid; saved public.space_tours;
begin
 if not public.has_space_permission(p_space,'hotspot.write') then raise exception 'Not allowed' using errcode='42501'; end if;
 if p_expected_revision is null or p_expected_revision<0 then raise exception 'Invalid revision' using errcode='22023'; end if;
 select tenant_id into t from public.spaces where id=p_space;
 perform app_private.validate_space_tour(p_space,p_document);
 insert into public.space_tours(space_id,tenant_id) values(p_space,t) on conflict(space_id) do nothing;
 update public.space_tours set document=p_document,revision=revision+1,updated_at=now()
 where space_id=p_space and revision=p_expected_revision returning * into saved;
 if not found then raise exception 'Tour changed; reload before saving' using errcode='40001'; end if;
 perform app_private.record_audit(t,'space_tours.saved','space_tour',p_space::text,jsonb_build_object('revision',saved.revision,
 'scene_count',jsonb_array_length(p_document->'scenes'),'connection_count',jsonb_array_length(p_document->'connections')));
 return jsonb_build_object('revision',saved.revision,'scenes',saved.document->'scenes','connections',saved.document->'connections');
end $$;
revoke all on function public.save_space_tour(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.save_space_tour(uuid,integer,jsonb) to authenticated;
