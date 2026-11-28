-- Apply after World Operations, the Army foundation and the march recall update.
begin;

do $setup$
begin
  if to_regprocedure('public.world_army_snapshot()') is null
    or to_regprocedure('world_private.process_military_due(integer)') is null
    or to_regprocedure('world_private.army_march_speed(jsonb)') is null
    or to_regclass('world_private.alliance_members') is null
    or not exists(select 1 from pg_attribute where attrelid='world_private.jobs'::regclass
      and attname='recall_progress' and not attisdropped) then
    raise exception 'Install World Operations, the Army foundation and march recall before supply convoys';
  end if;
  if to_regprocedure('world_private.resolve_standard_military_due(integer)') is null then
    alter function world_private.process_military_due(integer) rename to resolve_standard_military_due;
  end if;
end;
$setup$;

alter table world_private.jobs add column if not exists cargo_supplies integer not null default 0
  check (cargo_supplies between 0 and 100);
alter table world_private.jobs add column if not exists convoy_alliance uuid;
alter table world_private.jobs add column if not exists support_unit text
  check (support_unit in ('logistics_crew','cargo_carrier'));
alter table world_private.jobs add column if not exists support_escort jsonb not null default '{}'::jsonb;
alter table world_private.jobs add column if not exists reinforcement boolean not null default false;
alter table world_private.jobs add column if not exists stationed_at timestamptz;
alter table world_private.jobs add column if not exists allied_defense_rules boolean not null default false;
alter table world_private.jobs drop constraint if exists jobs_kind_check;
alter table world_private.jobs add constraint jobs_kind_check
  check (kind in ('train','heal','raid','duel','spy','upgrade','objective','transport'));
alter table world_private.accounts add column if not exists returned_supply_reserve bigint not null default 0
  check (returned_supply_reserve >= 0);
alter table world_private.accounts add column if not exists logistics_roster jsonb not null default '{}'::jsonb;
alter table world_private.accounts add column if not exists accept_reinforcements boolean not null default false;

create or replace function world_private.logistics_units()
returns table(unit text,label text,carry integer,speed integer,credits integer,seconds integer,barracks integer,logistics integer)
language sql immutable set search_path='' as $$
  values ('logistics_crew','Logistics Crew',25,95,35,12,1,0),
    ('cargo_carrier','Armored Carrier',60,70,100,25,2,1);
$$;

create or replace function world_private.support_add(a jsonb, b jsonb, direction integer default 1)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_object_agg(unit,coalesce((a->>unit)::integer,0)+direction*coalesce((b->>unit)::integer,0))
    from world_private.logistics_units();
$$;

create or replace function world_private.support_count(a jsonb)
returns integer language sql immutable set search_path='' as $$
  select coalesce(sum((a->>unit)::integer),0)::integer from world_private.logistics_units();
$$;

-- Returned cargo has first claim on free storage. A full warehouse never
-- destroys cargo or lets an account spend above its normal supply capacity.
create or replace function world_private.unload_supply_reserve()
returns trigger language plpgsql set search_path='' as $$
declare unloaded integer;
begin
  unloaded := least(new.returned_supply_reserve, greatest(0,500-new.supplies));
  new.supplies := new.supplies + unloaded;
  new.returned_supply_reserve := new.returned_supply_reserve - unloaded;
  return new;
end;
$$;
drop trigger if exists world_unload_supply_reserve on world_private.accounts;
create trigger world_unload_supply_reserve before update of supplies,returned_supply_reserve on world_private.accounts
for each row when (new.returned_supply_reserve > 0) execute function world_private.unload_supply_reserve();

create or replace function world_private.account_power(a world_private.accounts)
returns integer language sql stable set search_path='' as $$
  select round((world_private.army_power(a.troops)
    +(select coalesce(sum(world_private.army_power(j.army)),0) from world_private.jobs j
      where j.owner_id=a.user_id and j.status<>'completed' and j.kind in ('raid','duel','spy','objective','transport'))
    +(select coalesce(sum(world_private.army_power(j.army)),0) from world_private.mining_jobs j
      where j.owner_id=a.user_id and j.status='active'))
    *(1+0.04*a.weapons_level+0.04*a.armor_level))::integer+a.fort_level*20;
$$;

-- Match the exact alliance captured at dispatch. Membership rows are locked
-- while checking arrival so a concurrent kick cannot race the delivery.
create or replace function world_private.convoy_partners(sender uuid, recipient uuid, alliance uuid)
returns boolean language plpgsql set search_path='' as $$
declare members integer;
begin
  perform 1 from world_private.alliance_members m where m.user_id in (sender,recipient) and m.alliance_id=alliance
    order by m.user_id for share;
  get diagnostics members=row_count;
  return members=2 and not exists(
    select 1 from public.social_blocks b where (b.blocker_id=sender and b.blocked_id=recipient)
      or (b.blocker_id=recipient and b.blocked_id=sender));
end;
$$;

create or replace function world_private.mark_allied_defense_rules()
returns trigger language plpgsql set search_path='' as $$
begin
  new.allied_defense_rules:=true;
  return new;
end;
$$;
drop trigger if exists world_job_allied_defense_rules on world_private.jobs;
create trigger world_job_allied_defense_rules before insert on world_private.jobs
for each row when (new.kind='raid') execute function world_private.mark_allied_defense_rules();

create or replace function world_private.end_allied_station()
returns trigger language plpgsql set search_path='' as $$
begin
  if TG_TABLE_NAME='alliance_members' then
    update world_private.jobs set due_at=least(due_at,now())
      where reinforcement and stationed_at is not null and status='outbound'
        and convoy_alliance=old.alliance_id and old.user_id in (owner_id,target_id);
  else
    update world_private.jobs set due_at=least(due_at,now())
      where reinforcement and stationed_at is not null and status='outbound' and target_id=new.user_id;
  end if;
  return null;
end;
$$;
drop trigger if exists world_member_end_allied_station on world_private.alliance_members;
create trigger world_member_end_allied_station after delete on world_private.alliance_members
for each row execute function world_private.end_allied_station();
drop trigger if exists world_estate_end_allied_station on world_private.accounts;
create trigger world_estate_end_allied_station after update of accept_reinforcements on world_private.accounts
for each row when (old.accept_reinforcements and not new.accept_reinforcements) execute function world_private.end_allied_station();

-- The stationed escort runs the outer defense posts. It improves the
-- garrison's effective defense, but does not enter the estate casualty pool.
create or replace function world_private.resolve_combat(j world_private.jobs,a world_private.accounts,d world_private.accounts)
returns jsonb language plpgsql stable set search_path='' as $$
declare ap numeric; dp numeric; dm numeric; victory boolean; fraction_a numeric; fraction_d numeric; pressure numeric;
  ca jsonb; cd jsonb; stance_loss numeric; terrain text; ab numeric; db numeric; atp numeric; dtp numeric; ac numeric; dc numeric;
  allied_power numeric:=0;
begin
  ab:=world_private.army_power(j.army)-(j.army->>'spy')::integer;
  db:=world_private.army_power(d.troops)-(d.troops->>'spy')::integer;
  terrain:=case when j.combat_version>=3 then world_private.terrain(d.x,d.y) else null end;
  atp:=case when terrain is null then ab else world_private.terrain_power(j.army,terrain) end;
  dtp:=case when terrain is null then db else world_private.terrain_power(d.troops,terrain) end;
  ac:=least((j.army->>'infantry')::integer,(d.troops->>'artillery')::integer)*1.2
    +least((j.army->>'armor')::integer,(d.troops->>'infantry')::integer)*3
    +least((j.army->>'artillery')::integer,(d.troops->>'armor')::integer)*3;
  ap:=(atp+ac)*j.attack_multiplier;
  dm:=(1+d.fort_level*0.08)*(1+d.armor_level*0.06)
    *case d.defense_posture when 'fortified' then 1.08 when 'counterattack' then 0.96 else 1 end
    *case terrain when 'urban' then 1.1 when 'highlands' then 1.12 else 1 end;
  dc:=least((d.troops->>'infantry')::integer,(j.army->>'artillery')::integer)*1.2
    +least((d.troops->>'armor')::integer,(j.army->>'infantry')::integer)*3
    +least((d.troops->>'artillery')::integer,(j.army->>'armor')::integer)*3;
  if j.kind='raid' and j.allied_defense_rules and d.accept_reinforcements then
    select least((dtp+dc)*0.25,coalesce(sum(world_private.army_power(f.army)),0))
      into allied_power from world_private.jobs f
      join world_private.alliance_members sender on sender.user_id=f.owner_id and sender.alliance_id=f.convoy_alliance
      join world_private.alliance_members host on host.user_id=f.target_id and host.alliance_id=f.convoy_alliance
      where f.kind='transport' and f.reinforcement and f.target_id=d.user_id and f.status='outbound'
        and f.stationed_at<=j.due_at and f.due_at>j.due_at
        and not exists(select 1 from public.social_blocks b where (b.blocker_id=f.owner_id and b.blocked_id=f.target_id)
          or (b.blocker_id=f.target_id and b.blocked_id=f.owner_id));
  end if;
  dp:=(dtp+dc+allied_power)*dm;
  victory:=ap>dp;
  fraction_a:=case when dp=0 then 0 when victory then 0.08+0.12*least(1,dp/greatest(1,ap))
    else least(0.75,0.30+0.25*least(2,dp/greatest(1,ap))) end;
  fraction_d:=case when victory then least(0.75,0.30+0.25*least(2,ap/greatest(1,dp)))
    else 0.08+0.12*least(1,ap/greatest(1,dp)) end;
  stance_loss:=case j.stance when 'assault' then 1.2 when 'cautious' then 0.8 else 1 end;
  pressure:=case d.defense_posture when 'counterattack' then 1.2 when 'fortified' then 0.85 else 1 end;
  ca:=world_private.army_casualties(j.army,least(1,fraction_a*stance_loss*pressure));
  cd:=jsonb_set(world_private.army_casualties(d.troops,least(1,fraction_d*
    case d.defense_posture when 'fortified' then 0.85 when 'counterattack' then 1.1 else 1 end)),'{spy}','0');
  return jsonb_build_object('attack_power',round(ap),'defense_power',round(dp),'attack_multiplier',j.attack_multiplier,
    'attack_base',ab,'defense_base',db,'attack_counter',ac,'defense_counter',dc,'allied_defense_power',allied_power,
    'terrain',terrain,'terrain_attack',case when ab=0 then 1 else atp/ab end,'terrain_defense',case when db=0 then 1 else dtp/db end,
    'defense_multiplier',dm,'victory',victory,'casualties_a',ca,'casualties_d',cd);
end;
$$;

create or replace function world_private.process_military_due(batch_limit integer default 100)
returns integer language plpgsql set search_path='' as $$
declare j world_private.jobs%rowtype; processed integer:=0; delivered integer; free_space integer; elapsed_minutes integer;
  sender_code text; recipient_code text; display_name text; allied_power numeric;
begin
  if not pg_try_advisory_xact_lock(78241001) then return 0; end if;
  for step in 1..least(greatest(batch_limit,1),200) loop
    select * into j from world_private.jobs where status<>'completed' and due_at<=now() order by due_at,id limit 1;
    exit when not found;
    if j.kind='objective' then
      exit when world_private.resolve_standard_military_due(1)=0;
      processed := processed+1;
      continue;
    end if;
    -- Defer this event while a membership command holds the shared lock.
    exit when j.kind='transport' and not pg_try_advisory_xact_lock(78241003);
    perform 1 from world_private.accounts where user_id in (j.owner_id,j.target_id) order by user_id for update;
    select * into j from world_private.jobs where id=j.id for update;
    continue when not found or j.status='completed' or j.due_at>now();
    if j.kind='train' and j.support_unit is not null then
      update world_private.accounts set logistics_roster=world_private.support_add(logistics_roster,
        jsonb_build_object(j.support_unit,j.count)) where user_id=j.owner_id;
      insert into world_private.reports(owner_id,job_id,data) values(j.owner_id,j.id,jsonb_build_object(
        'kind','train','title','Logistics training complete','detail','Your new units are ready to escort supply convoys.',
        'outcome','completed','loot',0,'support_unit',j.support_unit,'count',j.count,'paid_credits',j.paid_credits));
      update world_private.jobs set status='completed' where id=j.id;
      processed := processed+1;
      continue;
    end if;
    if j.kind <> 'transport' then
      allied_power := null;
      if j.kind='raid' and j.status='outbound' and j.allied_defense_rules and exists(
        select 1 from world_private.jobs f where f.target_id=j.target_id and f.kind='transport'
          and f.reinforcement and f.status='outbound' and f.stationed_at<=j.due_at and f.due_at>j.due_at) then
        select (world_private.resolve_combat(j,a,d)->>'allied_defense_power')::numeric into allied_power
          from world_private.accounts a,world_private.accounts d where a.user_id=j.owner_id and d.user_id=j.target_id;
      end if;
      exit when world_private.resolve_standard_military_due(1)=0;
      if allied_power>0 then
        update world_private.reports set data=data||jsonb_build_object('allied_defense_power',allied_power)
          where job_id=j.id and data->>'outcome' in ('victory','defeat');
      end if;
      processed := processed+1;
      continue;
    end if;
    if j.status='returning' then
      update world_private.accounts set troops=world_private.army_add(troops,j.army),
        logistics_roster=world_private.support_add(logistics_roster,j.support_escort),
        returned_supply_reserve=returned_supply_reserve+j.cargo_supplies where user_id=j.owner_id;
      if j.cargo_supplies>0 then
        insert into world_private.journal(owner_id,kind,supplies_delta) values(j.owner_id,'convoy_cargo_returned',j.cargo_supplies);
      end if;
      update world_private.reports set data=data||jsonb_build_object('returned_army',j.army,
        'returned_at',j.due_at,'returned_supplies',j.cargo_supplies) where owner_id=j.owner_id and job_id=j.id;
      update world_private.jobs set status='completed',cargo_supplies=0 where id=j.id;
    elsif j.reinforcement then
      if j.stationed_at is null and j.target_id is not null and
        exists(select 1 from world_private.accounts where user_id=j.target_id and accept_reinforcements)
        and world_private.convoy_partners(j.owner_id,j.target_id,j.convoy_alliance)
        and not exists(select 1 from world_private.jobs where id<>j.id and target_id=j.target_id
          and reinforcement and status='outbound' and stationed_at is not null and due_at>j.due_at) then
        update world_private.jobs set stationed_at=j.due_at,due_at=j.due_at+interval '30 minutes' where id=j.id;
        insert into world_private.reports(owner_id,job_id,data) values
          (j.owner_id,j.id,jsonb_build_object('kind','transport','title','Reinforcements stationed','detail','Your troops are supporting an ally’s defenses.',
            'outcome','stationed','loot',0)),
          (j.target_id,j.id,jsonb_build_object('kind','transport','title','Reinforcements arrived','detail','An allied formation is supporting your defenses for 30 minutes.',
            'outcome','received','loot',0));
      else
        update world_private.jobs set status='returning',started_at=j.due_at,
          due_at=j.due_at+make_interval(secs=>j.travel_seconds) where id=j.id;
        insert into world_private.reports(owner_id,job_id,data) values(j.owner_id,j.id,jsonb_build_object(
          'kind','transport','title','Reinforcements returning','detail','The assignment ended or the estate is unavailable.',
          'outcome','returning','loot',0)) on conflict(owner_id,job_id) do nothing;
      end if;
    else
      delivered := 0;
      if j.target_id is not null and world_private.convoy_partners(j.owner_id,j.target_id,j.convoy_alliance) then
        -- Restore time-based income only through arrival, leaving later
        -- minutes for the normal account refresh or the next due job.
        select greatest(0,floor(extract(epoch from j.due_at-regenerated_at)/60))::integer into elapsed_minutes
          from world_private.accounts where user_id=j.target_id;
        if elapsed_minutes>0 then
          update world_private.accounts set credits=least(20000-world_private.escrow(j.target_id),credits+least(elapsed_minutes,10000)*10),
            supplies=least(500,supplies+least(elapsed_minutes,10000)*2),regenerated_at=regenerated_at+make_interval(mins=>elapsed_minutes)
            where user_id=j.target_id;
        end if;
        select greatest(0,500-supplies) into free_space from world_private.accounts
          where user_id=j.target_id and world_id=(select world_id from world_private.accounts where user_id=j.owner_id);
        delivered := least(j.cargo_supplies,coalesce(free_space,0));
      end if;
      select code into sender_code from public.social_handles where user_id=j.owner_id;
      select code into recipient_code from public.social_handles where user_id=j.target_id;
      if delivered>0 then
        update world_private.accounts set supplies=supplies+delivered where user_id=j.target_id;
        insert into world_private.journal(owner_id,kind,supplies_delta) values(j.target_id,'alliance_supply_received',delivered);
        insert into world_private.reports(owner_id,job_id,data) values(j.target_id,j.id,jsonb_build_object(
          'kind','transport','title','Convoy received','detail','An ally delivered supplies to your estate.',
          'outcome','received','target_code',sender_code,'loot',0,'delivered_supplies',delivered));
      end if;
      display_name := case when delivered=0 then 'Convoy returning with cargo'
        when delivered<j.cargo_supplies then 'Convoy partly unloaded' else 'Convoy delivered' end;
      insert into world_private.reports(owner_id,job_id,data) values(j.owner_id,j.id,jsonb_build_object(
        'kind','transport','title',display_name,'detail','Undelivered cargo and the escort return together.',
        'outcome',case when delivered>0 then 'delivered' else 'undelivered' end,
        'target_code',recipient_code,'loot',0,'delivered_supplies',delivered));
      update world_private.jobs set status='returning',started_at=j.due_at,
        due_at=j.due_at+make_interval(secs=>j.travel_seconds),cargo_supplies=j.cargo_supplies-delivered where id=j.id;
    end if;
    processed := processed+1;
  end loop;
  return processed;
end;
$$;

create or replace function public.world_send_supply_convoy(payload jsonb,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); recipient uuid; alliance uuid; a world_private.accounts%rowtype; d world_private.accounts%rowtype;
  previous world_private.commands%rowtype; signature jsonb; result jsonb; stamp timestamptz;
  unit text; n integer; total integer:=0; capacity integer:=0; cargo integer; seconds integer; fuel integer;
  army jsonb:='{"infantry":0,"armor":0,"artillery":0,"spy":0}'; bonuses jsonb;
  escort jsonb:='{}'; support record; speed integer:=1000; reinforce boolean;
begin
  if who is null or request_id is null or jsonb_typeof(payload) is distinct from 'object' or pg_column_size(payload)>4096 then
    raise exception 'Invalid convoy request';
  end if;
  signature := jsonb_build_object('action','transport','payload',payload);
  if coalesce(payload->>'mode','transport') not in ('transport','reinforce') then raise exception 'Invalid support mission'; end if;
  reinforce := coalesce(payload->>'mode','transport')='reinforce';
  if not pg_try_advisory_xact_lock(78241001) or not pg_try_advisory_xact_lock(78241003) then
    raise exception 'The world is catching up. Try again shortly';
  end if;
  perform world_private.process_due(100);
  select user_id into recipient from public.social_handles where code=upper(trim(payload->>'target_code'));
  perform 1 from world_private.accounts where user_id in (who,recipient) order by user_id for update;
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_send_supply_convoy.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  stamp := (payload->>'requested_at')::timestamptz;
  if stamp is null or stamp<now()-interval '1 day' or stamp>now()+interval '5 minutes' then raise exception 'Command expired'; end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then
    raise exception 'Command limit reached';
  end if;
  select * into a from world_private.accounts where user_id=who;
  select * into d from world_private.accounts where user_id=recipient;
  select m.alliance_id into alliance from world_private.alliance_members m where m.user_id=who;
  if a.user_id is null or d.user_id is null or who=recipient or a.world_id<>d.world_id
    or not world_private.convoy_partners(who,recipient,alliance) then raise exception 'Choose an alliance member in your world'; end if;
  if reinforce and not d.accept_reinforcements then raise exception 'This ally is not accepting reinforcements'; end if;
  if exists(select 1 from world_private.jobs where owner_id=who and kind='transport' and status<>'completed') then
    raise exception 'Your supply convoy or reinforcement is already deployed'; end if;
  if exists(select 1 from world_private.journal where owner_id=who and kind in ('alliance_supply_sent','reinforcement_sent') and created_at>now()-interval '10 minutes') then
    raise exception 'Support missions are on a ten-minute cooldown'; end if;
  if exists(select 1 from world_private.jobs where owner_id=who and status<>'completed' and due_at<=now()) then
    raise exception 'The world is catching up. Try again shortly'; end if;
  perform world_private.regenerate(who);
  select * into a from world_private.accounts where user_id=who;
  if jsonb_typeof(payload->'army') is distinct from 'object' or coalesce(payload->>'supplies','') !~ '^[0-9]{1,3}$' then
    raise exception 'Choose a whole cargo amount and escort'; end if;
  cargo := (payload->>'supplies')::integer;
  if (reinforce and cargo<>0) or (not reinforce and (cargo<10 or cargo>100)) or coalesce(payload->'army'->>'spy','0')<>'0' or
    exists(select 1 from jsonb_object_keys(payload->'army') k
      where k not in ('infantry','armor','artillery','spy') and k not in (select units.unit from world_private.logistics_units() units)) then
    raise exception 'Choose a valid cargo amount and a valid escort';
  end if;
  foreach unit in array array['infantry','armor','artillery'] loop
    if coalesce(payload->'army'->>unit,'') !~ '^[0-9]{1,2}$' then raise exception 'Invalid escort count'; end if;
    n := (payload->'army'->>unit)::integer;
    if n>greatest(0,coalesce((a.troops->>unit)::integer,0)-coalesce((a.defense_reserve->>unit)::integer,0)) then
      raise exception 'Not enough troops outside your home reserves'; end if;
    total := total+n;
    capacity := capacity+n*case unit when 'armor' then 12 when 'artillery' then 4 else 8 end;
    army := jsonb_set(army,array[unit],to_jsonb(n));
  end loop;
  if total>0 then speed:=world_private.army_march_speed(army); end if;
  for support in select * from world_private.logistics_units() loop
    if coalesce(payload->'army'->>support.unit,'0') !~ '^[0-9]{1,2}$' then raise exception 'Invalid logistics count'; end if;
    n:=coalesce((payload->'army'->>support.unit)::integer,0);
    if reinforce and n>0 then raise exception 'Choose combat troops to reinforce an ally'; end if;
    if n>coalesce((a.logistics_roster->>support.unit)::integer,0) then raise exception 'Not enough logistics units ready'; end if;
    if n>0 then speed:=least(speed,support.speed); end if;
    total:=total+n;
    capacity:=capacity+n*support.carry;
    escort:=jsonb_set(escort,array[support.unit],to_jsonb(n));
  end loop;
  if total<1 or total>25 then raise exception 'Send between 1 and 25 escort troops'; end if;
  if cargo>capacity then raise exception 'The escort cannot carry that much cargo'; end if;
  select world_private.command_bonuses(inv) into bonuses from world_private.army_inventory inv where inv.owner_id=who;
  seconds := greatest(15,ceil(least(900,greatest(30,ceil(sqrt(power((a.x-d.x)::numeric,2)+power((a.y-d.y)::numeric,2))*6)))
    *(1-0.04*a.logistics_level)*100/speed*coalesce((bonuses->>'command_march_factor')::numeric,1)));
  fuel := greatest(5,ceil(seconds/60.0));
  if a.supplies<cargo+fuel then raise exception 'Not enough supplies for cargo and travel'; end if;
  update world_private.accounts set troops=world_private.army_add(troops,army,-1),
    logistics_roster=world_private.support_add(logistics_roster,escort,-1),supplies=supplies-cargo-fuel where user_id=who;
  insert into world_private.jobs(owner_id,target_id,kind,due_at,travel_seconds,army,target_name,from_x,from_y,to_x,to_y,
    paid_supplies,cargo_supplies,convoy_alliance,support_escort,reinforcement)
  values(who,recipient,'transport',now()+make_interval(secs=>seconds),seconds,army,
    coalesce((select username from public.profiles where id=recipient),payload->>'target_code'),a.x,a.y,d.x,d.y,fuel,cargo,alliance,escort,reinforce)
  returning jsonb_build_object('job_id',id) into result;
  insert into world_private.journal(owner_id,kind,supplies_delta) values(who,case when reinforce then 'reinforcement_sent' else 'alliance_supply_sent' end,-cargo-fuel);
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,request_id,signature,result);
  return result;
end;
$$;

create or replace function public.world_train_logistics(payload jsonb,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a world_private.accounts%rowtype; previous world_private.commands%rowtype;
  rule record; signature jsonb; result jsonb; stamp timestamptz; n integer; used integer; cost integer; duration integer; bonuses jsonb;
begin
  if who is null or request_id is null or jsonb_typeof(payload) is distinct from 'object' or pg_column_size(payload)>4096
    or coalesce(payload->>'count','') !~ '^[0-9]{1,2}$' then raise exception 'Invalid logistics training request'; end if;
  signature:=jsonb_build_object('action','train_support','payload',payload);
  if not pg_try_advisory_xact_lock(78241001) or not pg_try_advisory_xact_lock(78241003) then
    raise exception 'The world is catching up. Try again shortly';
  end if;
  perform world_private.process_due(100);
  select * into a from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the world first'; end if;
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_train_logistics.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  stamp:=(payload->>'requested_at')::timestamptz;
  if stamp is null or stamp<now()-interval '1 day' or stamp>now()+interval '5 minutes' then raise exception 'Command expired'; end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then
    raise exception 'Command limit reached';
  end if;
  select * into rule from world_private.logistics_units() where unit=payload->>'unit';
  if not found then raise exception 'Choose a logistics unit'; end if;
  n:=(payload->>'count')::integer;
  if n<1 or n>25 then raise exception 'Train between 1 and 25 logistics units'; end if;
  if a.barracks_level<rule.barracks or a.logistics_level<rule.logistics then raise exception 'Upgrade your logistics facilities first'; end if;
  if (select count(*) from world_private.jobs where owner_id=who and kind='train' and status<>'completed')>=3+a.barracks_level/2 then
    raise exception 'All training slots are occupied';
  end if;
  used:=world_private.support_count(a.logistics_roster)+(select coalesce(sum(case when support_unit is not null then count
    else world_private.support_count(support_escort) end),0) from world_private.jobs
    where owner_id=who and status<>'completed' and (support_unit is not null or kind='transport'));
  if used+n>100 then raise exception 'Logistics roster capacity reached'; end if;
  perform world_private.prepare_army(who);
  perform world_private.regenerate(who);
  select * into a from world_private.accounts where user_id=who;
  select world_private.command_bonuses(inv) into bonuses from world_private.army_inventory inv where inv.owner_id=who;
  cost:=n*rule.credits;
  duration:=greatest(3,ceil(ceil(n/5.0)*rule.seconds*(1-0.1*(a.barracks_level-1))*(1-0.03*a.logistics_level)
    *coalesce((bonuses->>'command_training_factor')::numeric,1)));
  if a.credits<cost then raise exception 'Not enough military credits'; end if;
  update world_private.accounts set credits=credits-cost,credits_spent=credits_spent+cost where user_id=who;
  insert into world_private.jobs(owner_id,kind,due_at,target_name,count,from_x,from_y,to_x,to_y,paid_credits,support_unit)
    values(who,'train',now()+make_interval(secs=>duration),rule.label,n,a.x,a.y,a.x,a.y,cost,rule.unit)
    returning jsonb_build_object('job_id',id) into result;
  insert into world_private.journal(owner_id,kind,credits_delta) values(who,'train',-cost);
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,request_id,signature,result);
  return result;
end;
$$;

create or replace function public.world_set_allied_defense(payload jsonb,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); previous world_private.commands%rowtype; signature jsonb; stamp timestamptz;
  recalled world_private.jobs%rowtype; elapsed integer; progress numeric; result jsonb:='{"job_id":null}';
begin
  if who is null or request_id is null or jsonb_typeof(payload) is distinct from 'object' or pg_column_size(payload)>4096
    or (not (payload?'job_id') and jsonb_typeof(payload->'enabled') is distinct from 'boolean') then
    raise exception 'Invalid support command'; end if;
  signature:=jsonb_build_object('action','allied_defense','payload',payload);
  if not pg_try_advisory_xact_lock(78241001) or not pg_try_advisory_xact_lock(78241003) then
    raise exception 'The world is catching up. Try again shortly';
  end if;
  perform world_private.process_due(100);
  perform 1 from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the world first'; end if;
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_set_allied_defense.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  stamp:=(payload->>'requested_at')::timestamptz;
  if stamp is null or stamp<now()-interval '1 day' or stamp>now()+interval '5 minutes' then raise exception 'Command expired'; end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then
    raise exception 'Command limit reached';
  end if;
  if payload?'job_id' then
    select * into recalled from world_private.jobs where id=(payload->>'job_id')::uuid and owner_id=who
      and kind='transport' and status='outbound' and due_at>now() for update;
    if not found then raise exception 'Choose an active support formation'; end if;
    if recalled.stationed_at is not null then
      elapsed:=recalled.travel_seconds;
      progress:=1;
    else
      progress:=greatest(0,least(1,extract(epoch from now()-recalled.started_at)/greatest(1,recalled.travel_seconds)));
      elapsed:=greatest(5,ceil(progress*recalled.travel_seconds));
    end if;
    update world_private.jobs set status='returning',started_at=now(),due_at=now()+make_interval(secs=>elapsed),
      recall_progress=progress where id=recalled.id;
    insert into world_private.reports(owner_id,job_id,data) values(who,recalled.id,jsonb_build_object(
      'kind','transport','title','Support formation recalled','detail','Your units are returning with any remaining cargo.',
      'outcome','returning','loot',0)) on conflict(owner_id,job_id) do nothing;
    result:=jsonb_build_object('job_id',recalled.id);
  else
    update world_private.accounts set accept_reinforcements=(payload->>'enabled')::boolean where user_id=who;
  end if;
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,request_id,signature,result);
  return result;
end;
$$;

-- New clients use this wrapper. Existing snapshots and expansion version numbers stay compatible.
create or replace function public.world_command_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); result jsonb; convoys jsonb;
begin
  result:=public.world_army_snapshot();
  if result->'account'='null'::jsonb then return result; end if;
  result:=jsonb_set(result,'{account}',(result->'account')||jsonb_build_object('supply_convoy_version',1,
    'logistics_roster',(select logistics_roster from world_private.accounts where user_id=who),
    'accept_reinforcements',(select accept_reinforcements from world_private.accounts where user_id=who),
    'returned_supply_reserve',(select returned_supply_reserve from world_private.accounts where user_id=who),
    'next_convoy_at',(select max(created_at)+interval '10 minutes' from world_private.journal
      where owner_id=who and kind in ('alliance_supply_sent','reinforcement_sent') and created_at>now()-interval '10 minutes')));
  result:=jsonb_set(result,'{jobs}',coalesce((select jsonb_agg(entry||case when j.kind='transport'
    then jsonb_build_object('cargo_supplies',j.cargo_supplies,'support_escort',j.support_escort,
      'reinforcement',j.reinforcement,'stationed_at',j.stationed_at)
    when j.support_unit is not null then jsonb_build_object('support_unit',j.support_unit)
    else '{}'::jsonb end order by j.due_at,j.id)
    from jsonb_array_elements(result->'jobs') entry join world_private.jobs j on j.id=(entry->>'id')::uuid),'[]'::jsonb));
  select coalesce(jsonb_agg((world_private.job_view(j)-'army'-'target_code'-'target_name')||
    jsonb_build_object('target_code',h.code,'target_name',p.username,'cargo_supplies',j.cargo_supplies,
      'reinforcement',j.reinforcement,'stationed_at',j.stationed_at)
    order by j.due_at,j.id),'[]'::jsonb) into convoys
    from world_private.jobs j join public.social_handles h on h.user_id=j.owner_id join public.profiles p on p.id=j.owner_id
    where j.target_id=who and j.kind='transport' and j.status='outbound'
      and j.convoy_alliance=(select alliance_id from world_private.alliance_members where user_id=who)
      and exists(select 1 from world_private.alliance_members where user_id=j.owner_id and alliance_id=j.convoy_alliance)
      and not exists(select 1 from public.social_blocks b where (b.blocker_id=who and b.blocked_id=j.owner_id)
        or (b.blocker_id=j.owner_id and b.blocked_id=who));
  return jsonb_set(result,'{incoming}',(result->'incoming')||convoys);
end;
$$;

revoke all on function world_private.process_military_due(integer),world_private.resolve_standard_military_due(integer),
  world_private.convoy_partners(uuid,uuid,uuid),world_private.unload_supply_reserve(),world_private.logistics_units(),
  world_private.support_add(jsonb,jsonb,integer),world_private.support_count(jsonb),world_private.mark_allied_defense_rules(),
  world_private.end_allied_station(),world_private.resolve_combat(world_private.jobs,world_private.accounts,world_private.accounts)
  from public,anon,authenticated;
revoke all on function public.world_command_snapshot(),public.world_send_supply_convoy(jsonb,uuid),
  public.world_train_logistics(jsonb,uuid),public.world_set_allied_defense(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.world_command_snapshot(),public.world_send_supply_convoy(jsonb,uuid),
  public.world_train_logistics(jsonb,uuid),public.world_set_allied_defense(jsonb,uuid) to authenticated;

commit;
