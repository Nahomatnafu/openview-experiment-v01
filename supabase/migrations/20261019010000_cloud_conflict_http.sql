-- Business revision conflicts are not serialization failures.
-- PostgREST can retry SQLSTATE 40001 indefinitely on some provider versions.
-- PT409 gives a stable HTTP conflict without a retry loop.
create or replace function public.save_space_tour(p_space uuid,p_expected_revision integer,p_document jsonb)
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
 if not found then raise exception 'Tour changed; reload before saving' using errcode='PT409'; end if;
 perform app_private.record_audit(t,'space_tours.saved','space_tour',p_space::text,jsonb_build_object('revision',saved.revision,
 'scene_count',jsonb_array_length(p_document->'scenes'),'connection_count',jsonb_array_length(p_document->'connections')));
 return jsonb_build_object('revision',saved.revision,'scenes',saved.document->'scenes','connections',saved.document->'connections');
end $$;
revoke all on function public.save_space_tour(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.save_space_tour(uuid,integer,jsonb) to authenticated;
