-- A standalone rollback must not reintroduce the known PostgREST retry loop.
-- Roll back the whole cloud slice with 20261019000000_cloud_tours.down.sql
-- first (which refuses populated tables and drops save_space_tour).
do $$ begin
 if to_regprocedure('public.save_space_tour(uuid,integer,jsonb)') is not null then
  raise exception 'Refusing standalone conflict repair rollback; roll back the cloud slice first';
 end if;
end $$;
