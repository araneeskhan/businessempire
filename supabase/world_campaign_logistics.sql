-- Install after the Army foundation and world_supply_convoys.sql.
-- The optional, separately installed business ledger contributes verified supplies only.
begin;

do $prerequisite$
begin
  if to_regprocedure('public.world_command_snapshot()') is null
    or to_regprocedure('world_private.support_add(jsonb,jsonb,integer)') is null then
    raise exception 'Install world_supply_convoys.sql before the campaign update';
  end if;
end;
$prerequisite$;

alter table world_private.accounts add column if not exists supply_clock timestamptz;
alter table world_private.accounts add column if not exists supply_remainder numeric not null default 0;
alter table world_private.accounts add column if not exists upkeep_troops integer not null default 0 check (upkeep_troops>=0);
alter table world_private.accounts add column if not exists business_supplies_per_hour numeric not null default 0;
alter table world_private.mining_jobs add column if not exists support_escort jsonb not null default '{}'::jsonb;
alter table world_private.mining_jobs add column if not exists silver_capacity integer check (silver_capacity>0);

-- Initialize once at installation, including occupied beds and deployed troops.
-- In-flight casualties are recorded in troops_lost only when settled.
update world_private.accounts a set supply_clock=now(),
  upkeep_troops=world_private.army_count(a.troops)+world_private.army_count(a.wounded)
    +(select coalesce(sum(world_private.army_count(j.army)),0) from world_private.jobs j
      where j.owner_id=a.user_id and j.status<>'completed' and j.kind<>'train')
    +(select coalesce(sum(world_private.army_count(j.army)),0) from world_private.mining_jobs j
      where j.owner_id=a.user_id and j.status='active')
where a.supply_clock is null;
alter table world_private.accounts alter column supply_clock set default now();
alter table world_private.accounts alter column supply_clock set not null;

create or replace function world_private.next_supply_boundary(who uuid, through timestamptz)
returns timestamptz language sql stable set search_path='' as $$
  select least(through,
    (select min(due_at) from world_private.jobs where owner_id=who and status<>'completed' and due_at<=through),
    (select min(due_at) from world_private.jobs where target_id=who and status<>'completed' and due_at<=through),
    (select min(returns_at) from world_private.mining_jobs where owner_id=who and status='active' and returns_at<=through));
$$;

create or replace function world_private.verified_business_supply(who uuid)
returns numeric language plpgsql stable set search_path='' as $$
declare production numeric;
begin
  if to_regclass('business_private.holdings') is null or to_regclass('business_private.catalog') is null
    or to_regclass('business_private.accounts') is null then return 0; end if;
  execute $query$
    select least(60,coalesce(sum(
      (case h.kind when 'fleet' then h.quantity-h.assigned_quantity else h.quantity end)::numeric
      *case when c.supply_per_unit_minute>0 then c.supply_per_unit_minute*60
        when h.kind='fleet' then 0.4 else 1 end),0))
    from business_private.holdings h join business_private.accounts a on a.owner_id=h.owner_id
    join business_private.catalog c on c.kind=h.kind and c.asset_id=h.asset_id
    where h.owner_id=$1 and a.status='verified' and a.verified_at is not null and c.enabled
  $query$ into production using who;
  return production;
end;
$$;

-- Signed sub-unit remainder makes one offline settlement equivalent to
-- many short refreshes. Discard accrual outside the storage boundaries.
create or replace function world_private.accrue_supplies(a world_private.accounts, at_time timestamptz)
returns world_private.accounts language plpgsql immutable set search_path='' as $$
declare delta numeric; balance numeric;
begin
  if at_time<=a.supply_clock then return a; end if;
  delta:=a.supply_remainder+extract(epoch from at_time-a.supply_clock)
    *(120+a.business_supplies_per_hour-a.upkeep_troops*0.12)/3600;
  balance:=a.supplies+trunc(delta);
  a.supplies:=greatest(0,least(500,balance));
  a.supply_remainder:=case when balance>=500 and delta>0 or balance<=0 and delta<0 then 0 else delta-trunc(delta) end;
  a.supply_clock:=at_time;
  return a;
end;
$$;

create or replace function world_private.settle_campaign_supplies(who uuid, through timestamptz)
returns void language plpgsql set search_path='' as $$
declare a world_private.accounts; settled world_private.accounts; boundary timestamptz; production numeric;
begin
  select * into a from world_private.accounts where user_id=who for update;
  if not found then return; end if;
  boundary:=world_private.next_supply_boundary(who,least(now(),through));
  settled:=world_private.accrue_supplies(a,boundary);
  -- A newly verified holding begins contributing prospectively when the
  -- world observes it. Pending offline combat is settled at the old rate.
  production:=case when boundary=now() then world_private.verified_business_supply(who) else a.business_supplies_per_hour end;
  if settled.supply_clock>a.supply_clock or production<>a.business_supplies_per_hour then
    update world_private.accounts set supplies=settled.supplies,supply_clock=settled.supply_clock,
      supply_remainder=settled.supply_remainder,business_supplies_per_hour=production where user_id=who;
  end if;
end;
$$;

create or replace function world_private.upkeep_roster_transition()
returns trigger language plpgsql set search_path='' as $$
declare settled world_private.accounts;
begin
  if tg_op='INSERT' then
    new.upkeep_troops:=world_private.army_count(new.troops)+world_private.army_count(new.wounded);
  else
    settled:=world_private.accrue_supplies(old,world_private.next_supply_boundary(old.user_id,now()));
    new.supplies:=greatest(0,least(500,settled.supplies+new.supplies-old.supplies));
    new.supply_clock:=settled.supply_clock;
    new.supply_remainder:=settled.supply_remainder;
    new.upkeep_troops:=greatest(0,old.upkeep_troops+new.trained_total-old.trained_total-(new.troops_lost-old.troops_lost));
  end if;
  return new;
end;
$$;
drop trigger if exists world_roster_upkeep_insert on world_private.accounts;
create trigger world_roster_upkeep_insert before insert on world_private.accounts
for each row execute function world_private.upkeep_roster_transition();
drop trigger if exists world_roster_upkeep_change on world_private.accounts;
create trigger world_roster_upkeep_change before update of trained_total,troops_lost on world_private.accounts
for each row when (old.trained_total<>new.trained_total or old.troops_lost<>new.troops_lost)
execute function world_private.upkeep_roster_transition();

create or replace function world_private.regenerate_campaign_credits(who uuid, through timestamptz)
returns void language plpgsql set search_path='' as $$
declare elapsed integer;
begin
  select greatest(0,floor(extract(epoch from least(through,now())-a.regenerated_at)/60))::integer
    into elapsed from world_private.accounts a where a.user_id=who for update;
  if elapsed>0 then
    update world_private.accounts set credits=least(20000-world_private.escrow(who),credits+least(elapsed,10000)*10),
      regenerated_at=regenerated_at+make_interval(mins=>elapsed) where user_id=who;
  end if;
end;
$$;

create or replace function world_private.regenerate(who uuid)
returns void language plpgsql set search_path='' as $$
begin
  perform world_private.regenerate_campaign_credits(who,now());
  perform world_private.settle_campaign_supplies(who,now());
end;
$$;

create or replace function world_private.general_for_mission(who uuid, inv world_private.army_inventory, payload jsonb)
returns text language plpgsql stable set search_path='' as $$
declare commander text; rank integer; explicit_choice boolean:=payload?'general_id';
begin
  if explicit_choice and jsonb_typeof(payload->'general_id') not in ('string','null') then raise exception 'Choose a valid general'; end if;
  commander:=case when explicit_choice then payload->>'general_id' else inv.active_general end;
  if commander is null then return null; end if;
  rank:=coalesce((inv.general_ranks->>commander)::integer,0);
  if commander not in ('quartermaster','vanguard','pathfinder') or rank not between 1 and 3 then
    raise exception 'Recruit this general first';
  end if;
  if exists(select 1 from world_private.jobs where owner_id=who and general_id=commander and status<>'completed')
    or exists(select 1 from world_private.mining_jobs where owner_id=who and general_id=commander and status='active') then
    if explicit_choice then raise exception 'This general is already leading a mission'; end if;
    return null;
  end if;
  return commander;
end;
$$;

create or replace function world_private.expedition_escort(a world_private.accounts, payload jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare request jsonb:=coalesce(payload->'support_escort','{}'::jsonb); unit text; n integer; escort jsonb:='{}';
begin
  if jsonb_typeof(request)<>'object' or exists(select 1 from jsonb_object_keys(request) k
    where k not in (select l.unit from world_private.logistics_units() l)) then raise exception 'Choose valid logistics units'; end if;
  for unit in select l.unit from world_private.logistics_units() l loop
    if request?unit and (jsonb_typeof(request->unit)<>'number' or coalesce(request->>unit,'') !~ '^[0-9]{1,2}$') then
      raise exception 'Choose whole logistics counts'; end if;
    n:=coalesce((request->>unit)::integer,0);
    if n>coalesce((a.logistics_roster->>unit)::integer,0) then raise exception 'Not enough logistics units ready'; end if;
    escort:=jsonb_set(escort,array[unit],to_jsonb(n));
  end loop;
  if world_private.support_count(escort)>25 then raise exception 'Choose at most 25 logistics units'; end if;
  return escort;
end;
$$;

create or replace function world_private.expedition_silver_capacity(army jsonb, escort jsonb)
returns integer language sql immutable set search_path='' as $$
  select 3000 + 40*world_private.army_count(army)
    +coalesce((select sum(l.carry*100*coalesce((escort->>l.unit)::integer,0))::integer from world_private.logistics_units() l),0);
$$;

create or replace function world_private.expedition_march_speed(army jsonb, escort jsonb)
returns integer language sql immutable set search_path='' as $$
  select least(world_private.army_march_speed(army),
    (select min(l.speed) from world_private.logistics_units() l where coalesce((escort->>l.unit)::integer,0)>0));
$$;

create or replace function world_private.restore_expedition_escort()
returns trigger language plpgsql set search_path='' as $$
begin
  update world_private.accounts set logistics_roster=world_private.support_add(logistics_roster,new.support_escort)
    where user_id=new.owner_id;
  return null;
end;
$$;
drop trigger if exists expedition_restore_escort on world_private.mining_jobs;
create trigger expedition_restore_escort after update of status on world_private.mining_jobs
for each row when (old.status='active' and new.status='completed' and new.support_escort<>'{}'::jsonb)
execute function world_private.restore_expedition_escort();

create or replace function world_private.combat_profiles()
returns table(unit text,attack integer,defense integer,health integer,plains numeric,urban numeric,highlands numeric)
language sql immutable set search_path='' as $$
  values ('infantry',4,5,100,1.00,1.15,1.05),('armor',11,12,150,1.15,0.85,0.80),
    ('artillery',8,6,75,1.00,1.05,1.15),('spy',0,0,50,1.00,1.00,1.00),
    ('raider',7,5,90,1.05,1.10,1.00),('warden',5,11,130,1.00,1.05,1.10);
$$;

create or replace function world_private.campaign_unit_costs()
returns table(unit text,credits integer,seconds integer,barracks integer,power integer,speed integer,mobilize integer)
language sql immutable set search_path='' as $$
  values ('infantry',20,4,1,4,100,2),('armor',65,9,2,11,80,6),('artillery',50,7,3,8,70,4),
    ('spy',40,8,2,1,140,0),('raider',42,6,2,7,125,4),('warden',57,8,3,8,85,5);
$$;

create or replace function world_private.army_count(a jsonb)
returns integer language sql immutable set search_path='' as $$
  select coalesce(sum((a->>u.unit)::integer),0)::integer from world_private.campaign_unit_costs() u;
$$;

create or replace function world_private.army_power(a jsonb)
returns integer language sql immutable set search_path='' as $$
  select coalesce(sum((a->>u.unit)::integer*u.power),0)::integer from world_private.campaign_unit_costs() u;
$$;

create or replace function world_private.army_add(a jsonb,b jsonb,sign integer default 1)
returns jsonb language sql immutable set search_path='' as $$
  select (coalesce(a,'{}'::jsonb)-array['infantry','armor','artillery','spy','raider','warden'])||
    jsonb_object_agg(u.unit,coalesce((a->>u.unit)::integer,0)+sign*coalesce((b->>u.unit)::integer,0))
  from world_private.campaign_unit_costs() u
  where u.unit not in ('raider','warden') or coalesce((a->>u.unit)::integer,0)<>0 or coalesce((b->>u.unit)::integer,0)<>0;
$$;

create or replace function world_private.army_march_speed(army jsonb)
returns integer language sql immutable set search_path='' as $$
  select coalesce(min(u.speed),100) from world_private.campaign_unit_costs() u where coalesce((army->>u.unit)::integer,0)>0;
$$;

create or replace function world_private.reserve_allows(a world_private.accounts,army jsonb)
returns boolean language sql immutable set search_path='' as $$
  select not exists(select 1 from world_private.campaign_unit_costs() u where coalesce((army->>u.unit)::integer,0)>0
    and coalesce((a.troops->>u.unit)::integer,0)-(army->>u.unit)::integer<coalesce((a.defense_reserve->>u.unit)::integer,0));
$$;

create or replace function world_private.army_casualties(a jsonb, fraction numeric)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_object_agg(u.unit,least(coalesce((a->>u.unit)::integer,0),ceil(coalesce((a->>u.unit)::integer,0)*fraction)::integer))
  from world_private.campaign_unit_costs() u where u.unit not in ('raider','warden') or coalesce((a->>u.unit)::integer,0)>0;
$$;

create or replace function world_private.triage(casualties jsonb,free_beds integer)
returns jsonb language plpgsql immutable set search_path='' as $$
declare result jsonb:='{"infantry":0,"armor":0,"artillery":0,"spy":0}'; k text; admitted integer;
begin
  free_beds:=greatest(0,coalesce(free_beds,0));
  foreach k in array array['armor','warden','artillery','raider','infantry','spy'] loop
    admitted:=least(free_beds,floor(greatest(0,coalesce((casualties->>k)::integer,0))*0.7)::integer);
    if k not in ('raider','warden') or admitted>0 then result:=jsonb_set(result,array[k],to_jsonb(admitted)); end if;
    free_beds:=free_beds-admitted;
  end loop;
  return result;
end;
$$;

create or replace function world_private.campaign_power(army jsonb,terrain text,defending boolean)
returns numeric language sql immutable set search_path='' as $$
  select coalesce(sum(coalesce((army->>p.unit)::integer,0)
    *case when defending then p.defense else p.attack end
    *case terrain when 'plains' then p.plains when 'urban' then p.urban when 'highlands' then p.highlands else 1 end),0)
  from world_private.combat_profiles() p where p.unit not in ('raider','warden') or coalesce((army->>p.unit)::integer,0)>0;
$$;

create or replace function world_private.campaign_extra_counters(army jsonb, enemy jsonb)
returns numeric language sql immutable set search_path='' as $$
  select least(coalesce((army->>'raider')::integer,0),coalesce((enemy->>'artillery')::integer,0))*2
    +least(coalesce((army->>'artillery')::integer,0),coalesce((enemy->>'warden')::integer,0))*2
    +least(coalesce((army->>'warden')::integer,0),coalesce((enemy->>'raider')::integer,0))*2;
$$;

create or replace function world_private.campaign_casualties(army jsonb,fraction numeric)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_object_agg(p.unit,case when p.unit='spy' then 0 else
    least(coalesce((army->>p.unit)::integer,0),ceil(coalesce((army->>p.unit)::integer,0)*fraction*100/p.health)::integer) end)
  from world_private.combat_profiles() p where p.unit not in ('raider','warden') or coalesce((army->>p.unit)::integer,0)>0;
$$;

create or replace function world_private.prepare_expedition_combat()
returns trigger language plpgsql set search_path='' as $$
begin
  new.mission_outcome:=case when new.silver>0 then 'victory' else 'defeat' end;
  new.casualties:=case when new.silver>0 then '{"infantry":0,"armor":0,"artillery":0,"spy":0}'::jsonb
    when new.silver_capacity is not null then world_private.campaign_casualties(new.army,0.15)
    else world_private.army_casualties(new.army,0.15) end;
  return new;
end;
$$;

create or replace function world_private.capture_campaign_combat()
returns trigger language plpgsql set search_path='' as $$
begin
  new.combat_version:=4;
  return new;
end;
$$;
drop trigger if exists world_job_campaign_combat on world_private.jobs;
create trigger world_job_campaign_combat before insert on world_private.jobs
for each row when (new.kind in ('raid','duel')) execute function world_private.capture_campaign_combat();

-- Patch the installed v7 entry points so the existing request ledger, locks,
-- settlement and reward rules remain the sole paths for these actions.
do $campaign$
declare command_def text; march_def text; process_def text; train_def text; combat_def text; base_def text; standard_def text; view_def text; convoy_def text; ops_def text;
  account_mine text := 'update world_private.accounts set troops=world_private.army_add(troops,army,-1),supplies=supplies-cost where user_id=who;';
  march_choice text := 'bonuses:=world_private.command_bonuses(inv);';
  regen_convoy text := 'supplies=least(500,supplies+least(elapsed_minutes,10000)*2),';
  cap_train text := 'where owner_id=who and status<>''completed'' and (support_unit is not null or kind=''transport''));';
  power_line text := 'dtp:=case when terrain is null then db else world_private.terrain_power(d.troops,terrain) end;';
  result_line text := $anchor$return jsonb_build_object('attack_power',round(ap),$anchor$;
  core_list text := $core$array['infantry','armor','artillery','spy']$core$;
  raid_loop text := $loop$for k in select unnest(array['infantry','armor','artillery','spy']) loop$loop$;
  reserve_loop text := $loop$foreach k in array array['infantry','armor','artillery','spy'] loop$loop$;
  valid_unit text := $units$unit not in ('infantry','armor','artillery','spy')$units$;
  cost_expression text := $cost$case unit when 'infantry' then 20 when 'armor' then 65 when 'artillery' then 50 else 40 end$cost$;
  time_expression text := $time$case unit when 'infantry' then 4 when 'armor' then 9 when 'artillery' then 7 else 8 end$time$;
  unlock_expression text := $unlock$case unit when 'armor' then 2 when 'artillery' then 3 when 'spy' then 2 else 1 end$unlock$;
  reserve_guard text := $guard$(coalesce(defense_reserve,'{}'::jsonb)-array['infantry','armor','artillery','spy'])||army$guard$;
  legacy_reserve_write text := 'set defense_reserve=army where user_id=who;';
  campaign_reserve_write text := $guard$set defense_reserve=coalesce(defense_reserve,'{}'::jsonb)||army where user_id=who;$guard$;
  old_convoy_general text := $anchor$select world_private.command_bonuses(inv) into bonuses from world_private.army_inventory inv where inv.owner_id=who;$anchor$;
begin
  command_def:=pg_get_functiondef('public.world_army_command(text,jsonb,uuid)'::regprocedure);
  if position('campaign_escort' in command_def)=0 then
    if position(account_mine in command_def)=0 or position('elsif action_name=''mine'' then' in command_def)=0
      or position('world_private.army_march_speed(army)' in command_def)=0
      or position('site_type,general_id,general_rank)' in command_def)=0 then
      raise exception 'The expedition command is not compatible with campaign logistics';
    end if;
    command_def:=replace(command_def,'required_power integer; gather integer;',
      'required_power integer; gather integer; campaign_escort jsonb; cargo_capacity integer;');
    command_def:=replace(command_def,'elsif action_name=''mine'' then',
      'elsif action_name=''mine'' then'||E'\n    campaign_escort:=world_private.expedition_escort(a,payload);'
      ||E'\n    inv.active_general:=world_private.general_for_mission(who,inv,payload);'
      ||E'\n    bonuses:=world_private.command_bonuses(inv);');
    command_def:=replace(command_def,'world_private.army_march_speed(army)','world_private.expedition_march_speed(army,campaign_escort)');
    command_def:=replace(command_def,account_mine,
      'cargo_capacity:=world_private.expedition_silver_capacity(army,campaign_escort);'||E'\n    reward:=least(reward,cargo_capacity);'
      ||E'\n    update world_private.accounts set troops=world_private.army_add(troops,army,-1),supplies=supplies-cost,'
      ||' logistics_roster=world_private.support_add(logistics_roster,campaign_escort,-1) where user_id=who;');
    command_def:=replace(command_def,'site_type,general_id,general_rank)','site_type,general_id,general_rank,support_escort,silver_capacity)');
    command_def:=replace(command_def,'coalesce((inv.general_ranks->>inv.active_general)::integer,0));',
      'coalesce((inv.general_ranks->>inv.active_general)::integer,0),campaign_escort,cargo_capacity);');
    command_def:=replace(command_def,valid_unit,'unit not in (select u.unit from world_private.campaign_unit_costs() u)');
    command_def:=replace(command_def,cost_expression,'(select u.credits from world_private.campaign_unit_costs() u(unit_id) where u.unit_id=unit)');
    command_def:=replace(command_def,time_expression,'(select u.seconds from world_private.campaign_unit_costs() u(unit_id) where u.unit_id=unit)');
    command_def:=replace(command_def,unlock_expression,'(select u.barracks from world_private.campaign_unit_costs() u(unit_id) where u.unit_id=unit)');
    command_def:=replace(command_def,$loop$foreach k in array array['infantry','armor','artillery','spy'] loop$loop$,
      'for k in select u.unit from world_private.campaign_unit_costs() u loop');
    command_def:=replace(command_def,$value$coalesce(payload->'army'->>k,'')$value$,$value$coalesce(payload->'army'->>k,'0')$value$);
    command_def:=replace(command_def,$value$n:=(payload->'army'->>k)::integer;$value$,$value$n:=coalesce((payload->'army'->>k)::integer,0);$value$);
    command_def:=replace(command_def,$value$if n>(a.troops->>k)::integer$value$,$value$if n>coalesce((a.troops->>k)::integer,0)$value$);
    execute command_def;
  end if;
  base_def:=pg_get_functiondef('world_private.world_command(text,jsonb,uuid)'::regprocedure);
  if position('world_private.campaign_unit_costs' in base_def)=0 then
    if position(raid_loop in base_def)=0 or position(reserve_loop in base_def)=0
      or (position(reserve_guard in base_def)=0 and position(legacy_reserve_write in base_def)=0)
      or position(cost_expression in base_def)=0 or position(time_expression in base_def)=0 then raise exception 'The Army command is not compatible with the expanded roster'; end if;
    base_def:=replace(base_def,raid_loop,'for k in select u.unit from world_private.campaign_unit_costs() u loop');
    base_def:=replace(base_def,reserve_loop,
      $loop$for k in select u.unit from world_private.campaign_unit_costs() u where u.unit not in ('raider','warden') or (payload->'army')?u.unit loop$loop$);
    base_def:=replace(base_def,reserve_guard,$guard$coalesce(defense_reserve,'{}'::jsonb)||army$guard$);
    base_def:=replace(base_def,legacy_reserve_write,campaign_reserve_write);
    base_def:=replace(base_def,$value$coalesce(payload->'army'->>k,'')$value$,$value$coalesce(payload->'army'->>k,'0')$value$);
    base_def:=replace(base_def,$value$n:=(payload->'army'->>k)::integer;$value$,$value$n:=coalesce((payload->'army'->>k)::integer,0);$value$);
    base_def:=replace(base_def,$value$if n>(a.troops->>k)::integer$value$,$value$if n>coalesce((a.troops->>k)::integer,0)$value$);
    base_def:=replace(base_def,valid_unit,'unit not in (select u.unit from world_private.campaign_unit_costs() u)');
    base_def:=replace(base_def,cost_expression,'(select u.credits from world_private.campaign_unit_costs() u(unit_id) where u.unit_id=unit)');
    base_def:=replace(base_def,time_expression,'(select u.seconds from world_private.campaign_unit_costs() u(unit_id) where u.unit_id=unit)');
    base_def:=replace(base_def,unlock_expression,'(select u.barracks from world_private.campaign_unit_costs() u(unit_id) where u.unit_id=unit)');
    base_def:=replace(base_def,$value$if (a.wounded->>unit)::integer<n$value$,$value$if coalesce((a.wounded->>unit)::integer,0)<n$value$);
    base_def:=replace(base_def,$cost$15+(army->>'infantry')::integer*2+(army->>'armor')::integer*6+(army->>'artillery')::integer*4$cost$,
      $cost$15+(select coalesce(sum((army->>u.unit)::integer*u.mobilize),0) from world_private.campaign_unit_costs() u)$cost$);
    execute base_def;
  end if;
  standard_def:=pg_get_functiondef('world_private.resolve_standard_military_due(integer)'::regprocedure);
  if position('world_private.campaign_unit_costs' in standard_def)=0 then
    if position('from unnest('||core_list||') u;' in standard_def)=0 then raise exception 'The scout report is not compatible with the expanded roster'; end if;
    standard_def:=replace(standard_def,'from unnest('||core_list||') u;',
      'from (select unit as u from world_private.campaign_unit_costs()) known;');
    standard_def:=replace(standard_def,'(d.troops->>u)::integer','coalesce((d.troops->>u)::integer,0)');
    execute standard_def;
  end if;
  view_def:=pg_get_functiondef('world_private.job_view(world_private.jobs)'::regprocedure);
  if position('''raider'',''warden''' in view_def)=0 then
    if position($anchor$'army',j.army,'unit',j.unit,$anchor$ in view_def)=0 then raise exception 'The job view is not compatible with the expanded roster'; end if;
    view_def:=replace(view_def,$anchor$'army',j.army,'unit',j.unit,$anchor$,
      $view$'army',j.army,'unit',case when j.unit in ('raider','warden') then null else j.unit end,$view$);
    execute view_def;
  end if;
  convoy_def:=pg_get_functiondef('public.world_send_supply_convoy(jsonb,uuid)'::regprocedure);
  if position('world_private.general_for_mission' in convoy_def)=0 then
    if position(old_convoy_general in convoy_def)=0 or position('convoy_alliance,support_escort,reinforcement)' in convoy_def)=0 then
      raise exception 'The support command is not compatible with campaign generals';
    end if;
    convoy_def:=replace(convoy_def,'support record; speed integer:=1000; reinforce boolean;',
      'support record; speed integer:=1000; reinforce boolean; inv world_private.army_inventory%rowtype;');
    convoy_def:=replace(convoy_def,old_convoy_general,$commander$
      perform world_private.prepare_army(who);
      select * into inv from world_private.army_inventory where owner_id=who for update;
      inv.active_general:=world_private.general_for_mission(who,inv,payload);
      bonuses:=world_private.command_bonuses(inv);
    $commander$);
    convoy_def:=replace(convoy_def,$keys$k not in ('infantry','armor','artillery','spy')$keys$,
      $keys$k not in (select u.unit from world_private.campaign_unit_costs() u)$keys$);
    convoy_def:=replace(convoy_def,$units$foreach unit in array array['infantry','armor','artillery'] loop$units$,
      $units$for unit in select u.unit from world_private.campaign_unit_costs() u where u.unit<>'spy' loop$units$);
    convoy_def:=replace(convoy_def,$value$coalesce(payload->'army'->>unit,'')$value$,$value$coalesce(payload->'army'->>unit,'0')$value$);
    convoy_def:=replace(convoy_def,$value$n := (payload->'army'->>unit)::integer;$value$,$value$n := coalesce((payload->'army'->>unit)::integer,0);$value$);
    convoy_def:=replace(convoy_def,'convoy_alliance,support_escort,reinforcement)','convoy_alliance,support_escort,reinforcement,general_id,general_rank,general_captured)');
    convoy_def:=replace(convoy_def,'fuel,cargo,alliance,escort,reinforce)',
      $value$fuel,cargo,alliance,escort,reinforce,inv.active_general,coalesce((inv.general_ranks->>inv.active_general)::integer,0),true)$value$);
    execute convoy_def;
  end if;
  ops_def:=pg_get_functiondef('public.world_operations_command(text,jsonb,uuid)'::regprocedure);
  if position('world_private.campaign_unit_costs' in ops_def)=0 then
    if position($anchor$foreach unit in array array['infantry','armor','artillery','spy'] loop$anchor$ in ops_def)=0
      or position($anchor$(army->>'artillery')::integer*2)*(1+0.05*a.logistics_level)$anchor$ in ops_def)=0 then
      raise exception 'The alliance operation command is not compatible with the expanded roster';
    end if;
    ops_def:=replace(ops_def,$loop$foreach unit in array array['infantry','armor','artillery','spy'] loop$loop$,
      'for unit in select u.unit from world_private.campaign_unit_costs() u loop');
    ops_def:=replace(ops_def,$value$coalesce(payload->'army'->>unit,'')$value$,$value$coalesce(payload->'army'->>unit,'0')$value$);
    ops_def:=replace(ops_def,$value$count:=(payload->'army'->>unit)::integer;$value$,$value$count:=coalesce((payload->'army'->>unit)::integer,0);$value$);
    ops_def:=replace(ops_def,$value$if count>(a.troops->>unit)::integer$value$,$value$if count>coalesce((a.troops->>unit)::integer,0)$value$);
    ops_def:=replace(ops_def,$value$(army->>'artillery')::integer>0 then$value$,
      $value$(army->>'artillery')::integer>0 or (army->>'raider')::integer>0 or (army->>'warden')::integer>0 then$value$);
    ops_def:=replace(ops_def,$value$(army->>'artillery')::integer*2)*(1+0.05*a.logistics_level)$value$,
      $value$(army->>'artillery')::integer*2+(army->>'raider')::integer*4+(army->>'warden')::integer*7)*(1+0.05*a.logistics_level)$value$);
    execute ops_def;
  end if;
  march_def:=pg_get_functiondef('public.world_command(text,jsonb,uuid)'::regprocedure);
  if position('world_private.general_for_mission' in march_def)=0 then
    if position(march_choice in march_def)=0 then raise exception 'The march command is not compatible with campaign logistics'; end if;
    march_def:=replace(march_def,march_choice,
      'inv.active_general:=world_private.general_for_mission(auth.uid(),inv,payload);'||E'\n      '||march_choice);
    execute march_def;
  end if;
  train_def:=pg_get_functiondef('public.world_train_logistics(jsonb,uuid)'::regprocedure);
  if position('world_private.mining_jobs' in train_def)=0 then
    if position(cap_train in train_def)=0 then raise exception 'The training command is not compatible with campaign logistics'; end if;
    train_def:=replace(train_def,cap_train,
      rtrim(cap_train,';')||'+(select coalesce(sum(world_private.support_count(support_escort)),0)'
      ||' from world_private.mining_jobs where owner_id=who and status=''active'');');
    execute train_def;
  end if;
  process_def:=pg_get_functiondef('world_private.process_military_due(integer)'::regprocedure);
  if position('world_private.settle_campaign_supplies' in process_def)=0 then
    if position(regen_convoy in process_def)=0 then raise exception 'The convoy resolver is not compatible with supply upkeep'; end if;
    process_def:=replace(process_def,regen_convoy,'');
    process_def:=replace(process_def,'select greatest(0,500-supplies) into free_space',
      'perform world_private.settle_campaign_supplies(j.target_id,j.due_at);'||E'\n        select greatest(0,500-supplies) into free_space');
    execute process_def;
  end if;
  combat_def:=pg_get_functiondef('world_private.resolve_combat(world_private.jobs,world_private.accounts,world_private.accounts)'::regprocedure);
  if position('world_private.campaign_power' in combat_def)=0 then
    if position(power_line in combat_def)=0 or position(result_line in combat_def)=0 then
      raise exception 'The combat resolver is not compatible with versioned unit stats';
    end if;
    combat_def:=replace(combat_def,power_line,power_line||$power$
      if j.combat_version=4 then
        ab:=world_private.campaign_power(j.army,null,false);
        db:=world_private.campaign_power(d.troops,null,true);
        atp:=world_private.campaign_power(j.army,terrain,false);
        dtp:=world_private.campaign_power(d.troops,terrain,true);
      end if;
    $power$);
    combat_def:=replace(combat_def,$line$ab:=world_private.army_power(j.army)-(j.army->>'spy')::integer;$line$,
      $line$if j.combat_version<4 then d.troops:=d.troops-array['raider','warden']; end if;
      ab:=world_private.army_power(j.army)-(j.army->>'spy')::integer;$line$);
    combat_def:=replace(combat_def,$line$ap:=(atp+ac)*j.attack_multiplier;$line$,
      $line$if j.combat_version=4 then ac:=ac+world_private.campaign_extra_counters(j.army,d.troops); end if;
      ap:=(atp+ac)*j.attack_multiplier;$line$);
    combat_def:=replace(combat_def,$line$if j.kind='raid' and j.allied_defense_rules$line$,
      $line$if j.combat_version=4 then dc:=dc+world_private.campaign_extra_counters(d.troops,j.army); end if;
      if j.kind='raid' and j.allied_defense_rules$line$);
    combat_def:=replace(combat_def,result_line,$casualties$
      if j.combat_version=4 then
        ca:=world_private.campaign_casualties(j.army,least(1,fraction_a*stance_loss*pressure));
        cd:=world_private.campaign_casualties(d.troops,least(1,fraction_d*
          case d.defense_posture when 'fortified' then 0.85 when 'counterattack' then 1.1 else 1 end));
      end if;
    $casualties$||result_line);
    execute combat_def;
  end if;
end;
$campaign$;

create or replace function public.world_campaign_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; who uuid:=auth.uid(); a world_private.accounts;
begin
  result:=public.world_command_snapshot();
  if result->'account'='null'::jsonb then return result; end if;
  select * into a from world_private.accounts where user_id=who;
  result:=jsonb_set(result,'{account}',(result->'account')||jsonb_build_object(
    'campaign_version',2,'base_supply_per_hour',120,'business_supply_per_hour',a.business_supplies_per_hour,
    'upkeep_per_hour',a.upkeep_troops*0.12));
  result:=jsonb_set(result,'{jobs}',coalesce((select jsonb_agg(entry||jsonb_build_object('unit',j.unit) order by j.due_at,j.id)
    from jsonb_array_elements(result->'jobs') entry join world_private.jobs j on j.id=(entry->>'id')::uuid and j.owner_id=who),'[]'::jsonb));
  return jsonb_set(result,'{mining_receipts}',coalesce((select jsonb_agg(receipt||jsonb_build_object('silver_capacity',j.silver_capacity)
    order by j.completed_at desc,j.id) from jsonb_array_elements(result->'mining_receipts') receipt
    join world_private.mining_jobs j on j.id=(receipt->>'id')::uuid and j.owner_id=who),'[]'::jsonb));
end;
$$;
revoke all on function world_private.next_supply_boundary(uuid,timestamptz),world_private.verified_business_supply(uuid),
  world_private.accrue_supplies(world_private.accounts,timestamptz),world_private.settle_campaign_supplies(uuid,timestamptz),
  world_private.upkeep_roster_transition(),world_private.regenerate_campaign_credits(uuid,timestamptz),
  world_private.general_for_mission(uuid,world_private.army_inventory,jsonb),world_private.expedition_escort(world_private.accounts,jsonb),
  world_private.expedition_silver_capacity(jsonb,jsonb),world_private.expedition_march_speed(jsonb,jsonb),world_private.restore_expedition_escort(),
  world_private.combat_profiles(),world_private.campaign_unit_costs(),world_private.campaign_power(jsonb,text,boolean),
  world_private.campaign_extra_counters(jsonb,jsonb),world_private.campaign_casualties(jsonb,numeric),
  world_private.capture_campaign_combat(),world_private.prepare_expedition_combat()
from public,anon,authenticated;
revoke all on function public.world_campaign_snapshot() from public,anon,authenticated;
grant execute on function public.world_campaign_snapshot() to authenticated;

commit;
