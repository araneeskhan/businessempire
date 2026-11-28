-- Install after the world military updates. Existing marches retain their timers.
begin;

alter table world_private.jobs add column if not exists recall_progress numeric
  check (recall_progress between 0 and 1);

create or replace function world_private.record_recall_progress()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Normal settlement starts the return at the old arrival time. A recall
  -- starts earlier, at the actual time the player turned the formation around.
  if old.kind in ('raid', 'duel', 'spy') and old.status = 'outbound'
    and new.status = 'returning' and new.started_at < old.due_at then
    new.recall_progress := greatest(0, least(1,
      extract(epoch from new.started_at - old.started_at) /
      greatest(1, extract(epoch from old.due_at - old.started_at))));
  end if;
  return new;
end;
$$;
revoke all on function world_private.record_recall_progress() from public, anon, authenticated;

drop trigger if exists world_job_record_recall on world_private.jobs;
create trigger world_job_record_recall before update of status on world_private.jobs
for each row execute function world_private.record_recall_progress();

create or replace function world_private.job_view(j world_private.jobs)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',j.id,'kind',j.kind,'status',j.status,'target_code',h.code,'target_name',j.target_name,
    'started_at',j.started_at,'due_at',j.due_at,'army',j.army,'unit',j.unit,'count',j.count,
    'from_x',j.from_x,'from_y',j.from_y,'to_x',j.to_x,'to_y',j.to_y,'recall_progress',j.recall_progress,
    'upgrade_key',j.upgrade_key,'upgrade_level',j.upgrade_level,'stance',j.stance,'attack_multiplier',j.attack_multiplier,
    'paid_credits',j.paid_credits,'paid_supplies',j.paid_supplies,'loot_credits',j.loot_credits,'combat_version',j.combat_version)
  from (select 1) dummy left join public.social_handles h on h.user_id=j.target_id;
$$;

commit;
