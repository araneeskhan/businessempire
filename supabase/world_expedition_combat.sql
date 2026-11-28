-- Requires world_expedition_choice.sql. Existing marches keep their old outcome;
-- only expeditions launched after this migration can incur casualties.
begin;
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
commit;
