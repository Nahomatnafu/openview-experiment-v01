-- Run before the cloud tour rollback. Refuses while any AI job, design,
-- output, release or budget exists: generated media and cost records must be
-- exported and reconciled, and Storage cleaned through the reviewed API, first.
-- Never removes Storage rows.
do $$ begin
  if exists (select 1 from app_private.ai_jobs) or exists (select 1 from app_private.ai_variations)
     or exists (select 1 from app_private.ai_outputs) or exists (select 1 from app_private.ai_releases)
     or exists (select 1 from app_private.ai_budgets) then
    raise exception 'Operator AI data remains; export, reconcile costs and perform reviewed API cleanup before rollback'
      using errcode = '55000';
  end if;
end $$;

drop function public.ai_reconcile_cost(uuid, numeric);
drop function public.ai_fail_job(uuid, uuid, text, text, numeric);
drop function public.ai_complete_job(uuid, uuid, jsonb, numeric, text);
drop function public.ai_job_status(uuid, uuid);
drop function public.ai_mark_dispatched(uuid, uuid, integer);
drop function public.ai_job_progress(uuid, uuid, text, integer);
drop function public.ai_claim_job(uuid, integer);
drop function public.ai_publish_variation(uuid, integer);
drop function public.ai_accept_quality(uuid, text);
drop function public.ai_approve_variation(uuid, integer);
drop function public.ai_apply_output(uuid, uuid, integer);
drop function public.ai_cancel_job(uuid);
drop function public.ai_create_job(uuid, uuid, uuid, text, text, text, jsonb, jsonb, uuid[], text, text, text);
drop function public.ai_create_variation(uuid, text, integer);
drop function public.ai_space_state(uuid);
drop function public.ai_set_budget(uuid, numeric, numeric, integer);
drop function app_private.ai_lock_claimed_job(uuid, uuid);
drop function app_private.ai_output_chain(uuid);
drop function app_private.ai_month_committed(uuid);
drop function app_private.ai_job_json(app_private.ai_jobs);
drop function app_private.ai_require_service();
drop function app_private.ai_actor_can_generate(uuid, uuid, uuid);
drop function app_private.ai_can_generate(uuid, uuid);
drop function app_private.ai_space_tenant(uuid);
drop table app_private.ai_releases;
drop table app_private.ai_quality_acceptances;
drop table app_private.ai_outputs;
drop table app_private.ai_jobs;
drop table app_private.ai_variation_scenes;
drop table app_private.ai_variations;
drop table app_private.ai_budgets;
drop table app_private.ai_models;
