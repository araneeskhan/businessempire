-- Apply after world_expedition_combat.sql. Both the item and the target march
-- are locked and consumed/updated by the existing idempotent army command.
begin;
do $migration$
declare
  command_def text; snapshot_def text;
  declaration text := 'bonuses jsonb; general text; rank integer; seals integer; experience integer; required_power integer; gather integer;';
  original text := $old$if not found or job.status<>'outbound' or job.kind not in ('train','heal','upgrade') or job.due_at<=now() then raise exception 'Choose an active training, healing or upgrade job'; end if;
        update world_private.jobs set due_at=greatest(now(),due_at-make_interval(secs=>duration)) where id=job.id;$old$;
  replacement text := $new$
        if found then
          if job.status<>'outbound' or job.kind not in ('train','heal','upgrade') or job.due_at<=now() then raise exception 'Choose active training, healing, construction or an expedition'; end if;
          update world_private.jobs set due_at=greatest(now(),due_at-make_interval(secs=>duration)) where id=job.id;
        else
          select * into mine_job from world_private.mining_jobs where id=(payload->>'job_id')::uuid and owner_id=who for update;
          if not found or mine_job.status<>'active' or mine_job.returns_at<=now() then raise exception 'Choose active training, healing, construction or an expedition'; end if;
          -- Reduce only the phase currently underway. Later phases retain their
          -- duration and all timestamps remain ordered, including after retries.
          stamp:=case when now()<mine_job.arrives_at then mine_job.arrives_at
            when now()<mine_job.gathers_at then mine_job.gathers_at else mine_job.returns_at end;
          phase_reduction:=least(make_interval(secs=>duration),stamp-now());
          update world_private.mining_jobs set
            arrives_at=case when now()<mine_job.arrives_at then arrives_at-phase_reduction else arrives_at end,
            gathers_at=case when now()<mine_job.gathers_at then gathers_at-phase_reduction else gathers_at end,
            returns_at=returns_at-phase_reduction where id=mine_job.id;
        end if;$new$;
begin
  select pg_get_functiondef('public.world_army_snapshot()'::regprocedure) into snapshot_def;
  if position('{"army_expansion_version":6}' in snapshot_def)>0 or position('{"army_expansion_version":7}' in snapshot_def)>0 then return; end if;
  if position('{"army_expansion_version":5}' in snapshot_def)=0 then raise exception 'Apply world_expedition_combat.sql first'; end if;
  select pg_get_functiondef('public.world_army_command(text,jsonb,uuid)'::regprocedure) into command_def;
  if position(declaration in command_def)=0 or position(original in command_def)=0 then
    raise exception 'Unsupported army command; expedition speed-up migration stopped';
  end if;
  command_def:=replace(command_def,declaration,declaration||' mine_job world_private.mining_jobs%rowtype; phase_reduction interval;');
  command_def:=replace(command_def,original,replacement);
  snapshot_def:=replace(snapshot_def,'{"army_expansion_version":5}','{"army_expansion_version":6}');
  execute command_def;
  execute snapshot_def;
end;
$migration$;
commit;
