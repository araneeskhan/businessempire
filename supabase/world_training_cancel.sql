-- Requires expedition expansion v6. Cancels only an unfinished training job.
-- The existing command ledger, account lock and due-event processing make a
-- cancellation and graduation mutually exclusive, including offline retries.
begin;
do $migration$
declare
  command_def text; snapshot_def text;
  accepted text := $token$'appearance','reserve','recall')$token$;
  entrance text := $old$  if action_name='reserve' then$old$;
  branch text := $new$  if action_name='cancel_training' then
    select * into recalled from world_private.jobs where id=(payload->>'job_id')::uuid and owner_id=who for update;
    if not found or recalled.kind<>'train' or recalled.status<>'outbound' or recalled.due_at<=now() then
      raise exception 'Only unfinished training can be cancelled';
    end if;
    -- Never exceed the treasury cap or spend credits held in transit.
    cost:=greatest(0,least(floor(recalled.paid_credits/2.0)::integer,20000-a.credits-world_private.escrow(who)));
    update world_private.accounts set credits=credits+cost where user_id=who;
    update world_private.jobs set status='completed',due_at=now() where id=recalled.id;
    insert into world_private.journal(owner_id,kind,credits_delta) values(who,'training_refund',cost);
    insert into world_private.reports(owner_id,job_id,data) values(who,recalled.id,
      jsonb_build_object('kind','train','title','Training cancelled','detail','Training was cancelled before completion.',
        'outcome','cancelled','loot',0,'unit',recalled.unit,'count',recalled.count,'refund',cost));
    jid:=recalled.id;
  elsif action_name='reserve' then$new$;
begin
  select pg_get_functiondef('public.world_army_snapshot()'::regprocedure) into snapshot_def;
  if position('{"army_expansion_version":7}' in snapshot_def)>0 then return; end if;
  if position('{"army_expansion_version":6}' in snapshot_def)=0 then raise exception 'Apply the expedition speed-up update first'; end if;
  select pg_get_functiondef('world_private.world_command(text,jsonb,uuid)'::regprocedure) into command_def;
  if position(accepted in command_def)=0 or position(entrance in command_def)=0 then raise exception 'Unsupported military command; no changes were applied'; end if;
  command_def:=replace(command_def,accepted,'''appearance'',''reserve'',''recall'',''cancel_training'')');
  command_def:=replace(command_def,entrance,branch);
  snapshot_def:=replace(snapshot_def,'{"army_expansion_version":6}','{"army_expansion_version":7}');
  execute command_def;
  execute snapshot_def;
end;
$migration$;
commit;
