-- Apply after world_army_expansion.sql.
begin;
-- Apply after world_army_expansion.sql.

-- Run after world_army_expansion.sql. Keep this transactional: clients enable
-- underpowered dispatch only when the snapshot advertises version 4.

do $migration$
declare
  command_def text;
  snapshot_def text;
  settlement_def text;
  gate text := 'if power<required_power then raise exception ''More troop power is needed for this mine''; end if;';
  dispatch text := 'update world_private.accounts set troops=world_private.army_add(troops,army,-1),supplies=supplies-cost where user_id=who;';
  version_marker text := '{"army_expansion_version":2}';
  old_outcome text := 'if power<required_power then reward:=0; drops:=''{}''::jsonb; end if;';
  new_outcome text := 'if power<required_power and random()>=greatest(0.05,least(0.95,power::numeric/required_power)) then reward:=0; drops:=''{}''::jsonb; end if;';
begin
  select pg_get_functiondef('public.world_army_command(text,jsonb,uuid)'::regprocedure) into command_def;
  select pg_get_functiondef('public.world_army_snapshot()'::regprocedure) into snapshot_def;
  -- A newer installed combat version already includes this migration; do not
  -- try to downgrade it when a player or operator reruns the setup scripts.
  if position('{"army_expansion_version":4}' in snapshot_def) > 0
     or position('{"army_expansion_version":5}' in snapshot_def) > 0
     or position('{"army_expansion_version":6}' in snapshot_def) > 0
     or position('{"army_expansion_version":7}' in snapshot_def) > 0 then
    return;
  end if;
  if position('{"army_expansion_version":3}' in snapshot_def) > 0 then
    version_marker := '{"army_expansion_version":3}';
    if position(old_outcome in command_def) = 0 then
      raise exception 'Unsupported version 3 expedition command';
    end if;
    command_def := replace(command_def, old_outcome, new_outcome);
  elsif position(gate in command_def) > 0 and position(dispatch in command_def) > 0 then
    command_def := replace(command_def, gate, '-- Underpowered formations may be dispatched at the player''s choice.');
    command_def := replace(command_def, dispatch, new_outcome || E'\n    ' || dispatch);
  else
    raise exception 'Unsupported army schema: apply world_army_expansion.sql first and review later changes';
  end if;
  if position(version_marker in snapshot_def) = 0 then
    raise exception 'Unsupported army snapshot version';
  end if;
  select pg_get_functiondef('world_private.settle_mining(integer)'::regprocedure) into settlement_def;
  if position('if settled_mine.general_id is not null then' in settlement_def) = 0 then
    raise exception 'Unsupported expedition settlement function';
  end if;
  -- No combat experience is awarded for an unsuccessful expedition.
  settlement_def := replace(settlement_def, 'if settled_mine.general_id is not null then',
    'if settled_mine.general_id is not null and settled_mine.silver>0 then');
  snapshot_def := replace(snapshot_def, version_marker, '{"army_expansion_version":4}');
  execute command_def;
  execute settlement_def;
  execute snapshot_def;
end;
$migration$;

-- Requires world_expedition_choice.sql. Existing marches keep their old outcome;
-- only expeditions launched after this migration can incur casualties.

alter table world_private.mining_jobs add column if not exists mission_outcome text;
alter table world_private.mining_jobs add column if not exists casualties jsonb;
alter table world_private.mining_jobs add column if not exists delivered_wounded jsonb;

-- Relative march speed. A formation moves at the pace of its slowest unit.
create or replace function world_private.army_march_speed(army jsonb)
returns integer language sql immutable set search_path='' as $$
  select coalesce((select min(speed) from (values
    ('infantry',100),('armor',80),('artillery',70),('spy',140)) units(unit,speed)
    where coalesce((army->>unit)::integer,0)>0),100);
$$;

create or replace function world_private.prepare_expedition_combat()
returns trigger language plpgsql set search_path='' as $$
begin
  -- The preceding command has already rolled success on the server. A zero
  -- reward uniquely denotes failure; all successful sites have positive loot.
  new.mission_outcome:=case when new.silver>0 then 'victory' else 'defeat' end;
  new.casualties:=case when new.silver>0 then '{"infantry":0,"armor":0,"artillery":0,"spy":0}'::jsonb
    else world_private.army_casualties(new.army,0.15) end;
  return new;
end;
$$;
drop trigger if exists expedition_combat_on_dispatch on world_private.mining_jobs;
create trigger expedition_combat_on_dispatch before insert on world_private.mining_jobs
for each row execute function world_private.prepare_expedition_combat();

do $migration$
declare
  settlement_def text; snapshot_def text; command_def text; wrapper_def text; combat_command_def text;
  restore_line text := 'update world_private.accounts set troops=world_private.army_add(troops,settled_mine.army) where user_id=settled_mine.owner_id;';
  receipt_line text := $line$'site_type',j.site_type,'troops_returned',world_private.army_count(j.army),'general_id',j.general_id,$line$;
  restore_replacement text := $code$
    if settled_mine.casualties is null then
      update world_private.accounts set troops=world_private.army_add(troops,settled_mine.army) where user_id=settled_mine.owner_id;
    else
      select greatest(0,100+a.hospital_level*100-world_private.army_count(a.wounded)
        -(select coalesce(sum(world_private.army_count(j.army)),0) from world_private.jobs j where j.owner_id=a.user_id and j.kind='heal' and j.status<>'completed'))
        into free_beds from world_private.accounts a where a.user_id=settled_mine.owner_id;
      survivors:=world_private.army_add(settled_mine.army,settled_mine.casualties,-1);
      recovered:=world_private.triage(settled_mine.casualties,free_beds);
      update world_private.accounts set troops=world_private.army_add(troops,survivors),
        wounded=world_private.army_add(wounded,recovered),
        troops_lost=troops_lost+world_private.army_count(world_private.army_add(settled_mine.casualties,recovered,-1))
        where user_id=settled_mine.owner_id;
      update world_private.mining_jobs set delivered_wounded=recovered where id=settled_mine.id;
    end if;
  $code$;
begin
  select pg_get_functiondef('public.world_army_snapshot()'::regprocedure) into snapshot_def;
  if position('{"army_expansion_version":5}' in snapshot_def)>0 or position('{"army_expansion_version":6}' in snapshot_def)>0 or position('{"army_expansion_version":7}' in snapshot_def)>0 then return; end if;
  if position('{"army_expansion_version":4}' in snapshot_def)=0 then raise exception 'Apply world_expedition_choice.sql first'; end if;
  select pg_get_functiondef('world_private.settle_mining(integer)'::regprocedure) into settlement_def;
  select pg_get_functiondef('public.world_army_command(text,jsonb,uuid)'::regprocedure) into command_def;
  select pg_get_functiondef('public.world_command(text,jsonb,uuid)'::regprocedure) into wrapper_def;
  select pg_get_functiondef('world_private.world_command(text,jsonb,uuid)'::regprocedure) into combat_command_def;
  if position(restore_line in settlement_def)=0 or position(receipt_line in snapshot_def)=0 then
    raise exception 'Unsupported expedition functions; migration stopped without changing player progress';
  end if;
  if position('travel:=greatest(15,ceil(travel*(bonuses->>''command_march_factor'')::numeric));' in command_def)=0
    or position('seconds:=greatest(15,ceil(j.travel_seconds*(bonuses->>''command_march_factor'')::numeric));' in wrapper_def)=0 then
    raise exception 'Unsupported military march functions';
  end if;
  if position('if greatest(power_a,power_d)>greatest(100,least(power_a,power_d)*2) then' in combat_command_def)=0 then
    raise exception 'Unsupported player raid eligibility function';
  end if;
  -- Players may choose to attack a stronger enemy. Protect weaker targets,
  -- while retaining both players' opt-in, shields and alliance restrictions.
  combat_command_def:=replace(combat_command_def,
    'if greatest(power_a,power_d)>greatest(100,least(power_a,power_d)*2) then',
    'if power_a>greatest(100,power_d*2) then');
  command_def:=replace(command_def,
    'travel:=greatest(15,ceil(travel*(bonuses->>''command_march_factor'')::numeric));',
    'travel:=greatest(15,ceil(ceil(travel*(bonuses->>''command_march_factor'')::numeric)*100.0/world_private.army_march_speed(army)));');
  wrapper_def:=replace(wrapper_def,
    'seconds:=greatest(15,ceil(j.travel_seconds*(bonuses->>''command_march_factor'')::numeric));',
    'seconds:=greatest(15,ceil(ceil(j.travel_seconds*(bonuses->>''command_march_factor'')::numeric)*100.0/world_private.army_march_speed(j.army)));');
  settlement_def:=replace(settlement_def,'xp_earned integer;', 'xp_earned integer; free_beds integer; survivors jsonb; recovered jsonb;');
  settlement_def:=replace(settlement_def,restore_line,restore_replacement);
  snapshot_def:=replace(snapshot_def,receipt_line,
    $code$'site_type',j.site_type,'troops_returned',world_private.army_count(world_private.army_add(j.army,coalesce(j.casualties,'{"infantry":0,"armor":0,"artillery":0,"spy":0}'::jsonb),-1)),'outcome',j.mission_outcome,'casualties',j.casualties,'wounded',j.delivered_wounded,'general_id',j.general_id,$code$);
  snapshot_def:=replace(snapshot_def,'{"army_expansion_version":4}','{"army_expansion_version":5}');
  execute settlement_def;
  execute command_def;
  execute combat_command_def;
  execute wrapper_def;
  execute snapshot_def;
end;
$migration$;
revoke all on function world_private.prepare_expedition_combat(),world_private.army_march_speed(jsonb) from public,anon,authenticated;

-- Apply after world_expedition_combat.sql. Both the item and the target march
-- are locked and consumed/updated by the existing idempotent army command.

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


-- Compatibility foundation only: this does not enable new troop types.
-- Preserve extra fields on a stored stack when a legacy four-type command
-- adds or removes troops. Unknown keys supplied by a command are not granted.

do $$
begin
  if to_regprocedure('world_private.army_add(jsonb,jsonb,integer)') is null then
    raise exception 'Install the current world military schema first';
  end if;
end;
$$;
create or replace function world_private.army_add(a jsonb, b jsonb, sign integer default 1)
returns jsonb language sql immutable set search_path = '' as $$
  select (coalesce(a,'{}'::jsonb) - array['infantry','armor','artillery','spy']) ||
    jsonb_object_agg(k, coalesce((a->>k)::integer,0) + sign*coalesce((b->>k)::integer,0))
  from unnest(array['infantry','armor','artillery','spy']) as units(k);
$$;
-- Legacy reserve requests specify only the original four units. Keep any
-- future reserve keys rather than replacing the whole server-owned object.
do $migration$
declare
  definition text;
  old_line text := 'update world_private.accounts set defense_reserve=army where user_id=who;';
  new_line text := 'update world_private.accounts set defense_reserve=(coalesce(defense_reserve,''{}''::jsonb)-array[''infantry'',''armor'',''artillery'',''spy''])||army where user_id=who;';
begin
  if to_regprocedure('world_private.world_command(text,jsonb,uuid)') is null then
    raise exception 'Install the army expansion before troop compatibility';
  end if;
  select pg_get_functiondef('world_private.world_command(text,jsonb,uuid)'::regprocedure) into definition;
  if position(new_line in definition)>0 then return; end if;
  if position(old_line in definition)=0 then raise exception 'Unsupported reserve command; no changes were applied'; end if;
  execute replace(definition,old_line,new_line);
end;
$migration$;

-- Requires expedition expansion v6. Cancels only an unfinished training job.
-- The existing command ledger, account lock and due-event processing make a
-- cancellation and graduation mutually exclusive, including offline retries.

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

-- Guard against sparse legacy casualty objects creating phantom patients.
create or replace function world_private.triage(casualties jsonb, free_beds integer)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  result jsonb := '{"infantry":0,"armor":0,"artillery":0,"spy":0}'::jsonb;
  unit text; admitted integer; remaining integer := greatest(0, coalesce(free_beds, 0)); available integer;
begin
  foreach unit in array array['armor','artillery','infantry','spy'] loop
    available := greatest(0, coalesce((casualties->>unit)::integer, 0));
    admitted := least(remaining, floor(available * 0.7)::integer);
    result := jsonb_set(result, array[unit], to_jsonb(admitted));
    remaining := remaining - admitted;
  end loop;
  return result;
end;
$$;

commit;
