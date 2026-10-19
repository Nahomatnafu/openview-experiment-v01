-- Run before either foundation rollback. Refuse to discard cloud records/media mappings.
do $$ begin
 if exists(select 1 from public.space_assets) or exists(select 1 from public.space_tours) then
  raise exception 'Cloud tour data remains; export and perform reviewed API cleanup before rollback' using errcode='55000';
 end if;
end $$;
drop policy openview_tenant_media_insert on storage.objects;
create policy openview_tenant_media_insert on storage.objects for insert to authenticated
 with check(bucket_id='tenant-media' and app_private.media_path_allows(bucket_id,name,'media.write'));
drop function public.save_space_tour(uuid,integer,jsonb);
drop function app_private.validate_space_tour(uuid,jsonb);
drop function public.complete_space_asset(uuid,uuid,text,integer,integer,bigint,text,text);
drop function public.reserve_space_asset(uuid,text,text,bigint);
drop table public.space_tours;
drop table public.space_assets;
