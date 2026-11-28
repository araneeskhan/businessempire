-- Apply after world.sql. Additive: preserves every existing army, march and balance.
-- Reapply this file AFTER reapplying world.sql. No service key belongs in the app.
begin;
do $$
begin
  if to_regclass('world_private.accounts') is null or to_regprocedure('world_private.reserve_allows(world_private.accounts,jsonb)') is null then
    raise exception 'Apply the current supabase/world.sql before this Army expansion';
  end if;
end;
$$;
create table if not exists world_private.army_inventory (
  owner_id uuid primary key references world_private.accounts(user_id) on delete cascade,
  silver bigint not null default 0 check(silver between 0 and 1000000000000),
  items jsonb not null default '{"peace_24h":1,"speed_5m":3,"speed_60m":1}',
  peace_until timestamptz not null default '-infinity'
);
create table if not exists world_private.silver_mines (
  id uuid primary key default gen_random_uuid(), world_id integer not null references world_private.worlds(id),
  x numeric not null, y numeric not null, level integer not null check(level between 1 and 5), unique(world_id,x,y)
);
create table if not exists world_private.mining_jobs (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  mine_id uuid not null references world_private.silver_mines(id), level integer not null,
  status text not null default 'active' check(status in ('active','completed')),
  army jsonb not null, started_at timestamptz not null default now(), arrives_at timestamptz not null,
  gathers_at timestamptz not null, returns_at timestamptz not null,
  from_x integer not null, from_y integer not null, to_x numeric not null, to_y numeric not null,
  silver integer not null check(silver between 0 and 30000), drops jsonb not null default '{}',
  delivered_silver integer not null default 0, delivered_items jsonb not null default '{}', completed_at timestamptz,
  check(started_at<=arrives_at and arrives_at<=gathers_at and gathers_at<=returns_at)
);
alter table world_private.mining_jobs add column if not exists delivered_items jsonb not null default '{}';
alter table world_private.silver_mines add column if not exists site_type text not null default 'mine' check(site_type in ('mine','camp','ruins','convoy'));
alter table world_private.mining_jobs add column if not exists site_type text not null default 'mine';
alter table world_private.mining_jobs add column if not exists general_id text;
alter table world_private.mining_jobs add column if not exists general_rank integer not null default 0;
alter table world_private.mining_jobs add column if not exists delivered_general_xp integer not null default 0;
alter table world_private.mining_jobs drop constraint if exists mining_jobs_silver_check;
alter table world_private.mining_jobs add constraint mining_jobs_silver_check check(silver between 0 and 40000);
alter table world_private.army_inventory add column if not exists general_ranks jsonb not null default '{"quartermaster":1}';
alter table world_private.army_inventory add column if not exists general_xp jsonb not null default '{}';
alter table world_private.army_inventory add column if not exists active_general text default 'quartermaster';
alter table world_private.army_inventory add column if not exists general_change_at timestamptz;
alter table world_private.army_inventory add column if not exists assault_until timestamptz not null default '-infinity';
alter table world_private.army_inventory add column if not exists training_until timestamptz not null default '-infinity';
alter table world_private.jobs add column if not exists general_id text;
alter table world_private.jobs add column if not exists general_rank integer not null default 0;
-- Existing marches keep their original stats. Only newly inserted marches capture bonuses.
alter table world_private.jobs add column if not exists general_captured boolean not null default true;
alter table world_private.jobs alter column general_captured set default false;
alter table world_private.jobs add column if not exists general_xp_awarded boolean not null default false;
create or replace function world_private.command_bonuses(inv world_private.army_inventory)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('command_attack_multiplier',
    (1+case when inv.active_general='vanguard' then .04*coalesce((inv.general_ranks->>inv.active_general)::integer,0) else 0 end)*case when inv.assault_until>now() then 1.05 else 1 end,
    'command_training_factor',(1-case when inv.active_general='quartermaster' then .05*coalesce((inv.general_ranks->>inv.active_general)::integer,0) else 0 end)*case when inv.training_until>now() then .9 else 1 end,
    'command_march_factor',1-case when inv.active_general='pathfinder' then .05*coalesce((inv.general_ranks->>inv.active_general)::integer,0) else 0 end,
    'command_loot_multiplier',1+case when inv.active_general='pathfinder' then .05*coalesce((inv.general_ranks->>inv.active_general)::integer,0) else 0 end);
$$;
create unique index if not exists one_miner_per_site on world_private.mining_jobs(mine_id) where status='active';
create index if not exists mining_due on world_private.mining_jobs(returns_at,id) where status='active';
create index if not exists mining_owner on world_private.mining_jobs(owner_id,status,started_at desc);
-- Mining must not lower the power bracket used for fair player-versus-player raids.
create or replace function world_private.account_power(a world_private.accounts)
returns integer language sql stable set search_path='' as $$
  select round((world_private.army_power(a.troops)
    +(select coalesce(sum(world_private.army_power(j.army)),0) from world_private.jobs j where j.owner_id=a.user_id and j.status<>'completed' and j.kind in ('raid','duel','spy','objective'))
    +(select coalesce(sum(world_private.army_power(j.army)),0) from world_private.mining_jobs j where j.owner_id=a.user_id and j.status='active'))
    *(1+0.04*a.weapons_level+0.04*a.armor_level))::integer+a.fort_level*20;
$$;
create table if not exists world_private.army_item_journal (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  source_id uuid not null, item_id text not null, delta bigint not null, created_at timestamptz not null default now()
);
alter table world_private.army_inventory enable row level security;
alter table world_private.silver_mines enable row level security;
alter table world_private.mining_jobs enable row level security;
alter table world_private.army_item_journal enable row level security;
revoke all on world_private.army_inventory,world_private.silver_mines,world_private.mining_jobs,world_private.army_item_journal from public,anon,authenticated;

create or replace function world_private.prepare_army(who uuid)
returns void language plpgsql set search_path='' as $$
declare world integer;
begin
  select world_id into world from world_private.accounts where user_id=who;
  if world is null then return; end if;
  insert into world_private.army_inventory(owner_id) values(who) on conflict do nothing;
  -- Half-tile positions cannot occupy a player's integer estate coordinates.
  insert into world_private.silver_mines(world_id,x,y,level)
    select world,6.5+cx*16,6.5+cy*16,1+mod(cx+cy*3,5) from generate_series(0,5) cx cross join generate_series(0,5) cy
    on conflict(world_id,x,y) do nothing;
  insert into world_private.silver_mines(world_id,x,y,level,site_type)
    select world,8.5+cx*24+kind*6,12.5+cy*24+kind*6,1+mod(cx+cy*2+kind,5),
      (array['camp','ruins','convoy'])[kind+1]
    from generate_series(0,3) cx cross join generate_series(0,2) cy cross join generate_series(0,2) kind
    on conflict(world_id,x,y) do nothing;
end;
$$;
create or replace function world_private.settle_mining(batch_limit integer default 100)
returns integer language plpgsql set search_path='' as $$
declare settled_mine world_private.mining_jobs%rowtype; inv world_private.army_inventory%rowtype; k text; qty integer; delivered bigint; admitted jsonb; processed integer:=0; xp_earned integer;
begin
  if not pg_try_advisory_xact_lock(78241001) then return 0; end if;
  for step in 1..least(greatest(batch_limit,1),200) loop
    select * into settled_mine from world_private.mining_jobs where status='active' and returns_at<=now() order by returns_at,id limit 1;
    exit when not found;
    perform 1 from world_private.accounts where user_id=settled_mine.owner_id for update;
    select * into settled_mine from world_private.mining_jobs where id=settled_mine.id for update;
    continue when not found or settled_mine.status<>'active';
    select * into inv from world_private.army_inventory where owner_id=settled_mine.owner_id for update;
    delivered:=least(settled_mine.silver,1000000000000-inv.silver);
    update world_private.army_inventory set silver=silver+delivered where owner_id=settled_mine.owner_id;
    admitted:='{}';
    for k,qty in select key,value::integer from jsonb_each_text(settled_mine.drops) loop
      qty:=least(qty,9999-coalesce((inv.items->>k)::integer,0));
      if qty>0 then admitted:=admitted||jsonb_build_object(k,qty); end if;
      update world_private.army_inventory set items=jsonb_set(items,array[k],to_jsonb(coalesce((items->>k)::integer,0)+qty)) where owner_id=settled_mine.owner_id;
      insert into world_private.army_item_journal(owner_id,source_id,item_id,delta) values(settled_mine.owner_id,settled_mine.id,k,qty);
    end loop;
    update world_private.accounts set troops=world_private.army_add(troops,settled_mine.army) where user_id=settled_mine.owner_id;
    xp_earned:=0;
    if settled_mine.general_id is not null then
      xp_earned:=least(60*settled_mine.level,greatest(0,1000000-coalesce((inv.general_xp->>settled_mine.general_id)::integer,0)));
      update world_private.army_inventory set general_xp=jsonb_set(general_xp,array[settled_mine.general_id],to_jsonb(coalesce((general_xp->>settled_mine.general_id)::integer,0)+xp_earned)) where owner_id=settled_mine.owner_id;
    end if;
    update world_private.mining_jobs set status='completed',delivered_silver=delivered,delivered_items=admitted,delivered_general_xp=xp_earned,completed_at=settled_mine.returns_at where id=settled_mine.id;
    insert into world_private.army_item_journal(owner_id,source_id,item_id,delta) values(settled_mine.owner_id,settled_mine.id,'silver',delivered);
    processed:=processed+1;
  end loop;
  return processed;
end;
$$;
-- Preserve the installed military resolver, then interleave both queues. The marker
-- prevents copying this wrapper on reapplication; a newer world.sql is picked up.
do $$
declare definition text;
begin
  if position('mining_queue_interleave' in (select prosrc from pg_proc where oid='world_private.process_due(integer)'::regprocedure))=0 then
    definition:=pg_get_functiondef('world_private.process_due(integer)'::regprocedure);
    execute replace(definition,'FUNCTION world_private.process_due(','FUNCTION world_private.process_military_due(');
  end if;
end;
$$;
create or replace function world_private.process_due(batch_limit integer default 100)
returns integer language plpgsql set search_path='' as $$
-- mining_queue_interleave
declare military_at timestamptz; mining_at timestamptz; processed integer:=0; changed integer;
  military_job world_private.jobs%rowtype; outcome text; xp integer;
begin
  if not pg_try_advisory_xact_lock(78241001) then return 0; end if;
  for step in 1..least(greatest(batch_limit,1),200) loop
    select min(due_at) into military_at from world_private.jobs where status<>'completed' and due_at<=now();
    select min(returns_at) into mining_at from world_private.mining_jobs where status='active' and returns_at<=now();
    exit when military_at is null and mining_at is null;
    if mining_at is not null and (military_at is null or mining_at<=military_at) then changed:=world_private.settle_mining(1);
    else
      select * into military_job from world_private.jobs where status<>'completed' and due_at<=now() order by due_at,id limit 1;
      changed:=world_private.process_military_due(1);
      if changed>0 and military_job.general_id is not null then
        update world_private.reports set data=data||jsonb_build_object('attacking_general_id',military_job.general_id,'attacking_general_rank',military_job.general_rank) where job_id=military_job.id;
        if military_job.kind='raid' and military_job.status='returning' and not military_job.general_xp_awarded
          and exists(select 1 from world_private.jobs where id=military_job.id and status='completed') then
          select data->>'outcome' into outcome from world_private.reports where job_id=military_job.id and owner_id=military_job.owner_id limit 1;
          xp:=case outcome when 'victory' then 60 when 'defeat' then 20 else 0 end;
          update world_private.army_inventory set general_xp=jsonb_set(general_xp,array[military_job.general_id],to_jsonb(least(1000000,coalesce((general_xp->>military_job.general_id)::integer,0)+xp))) where owner_id=military_job.owner_id;
          update world_private.jobs set general_xp_awarded=true where id=military_job.id;
          update world_private.reports set data=data||jsonb_build_object('general_xp',xp) where job_id=military_job.id and owner_id=military_job.owner_id;
        end if;
      end if;
    end if;
    exit when changed=0;
    processed:=processed+changed;
  end loop;
  return processed;
end;
$$;
-- Keep purchased protection even if an older client changes its raid toggle.
create or replace function world_private.keep_peace_treaty()
returns trigger language plpgsql security definer set search_path='' as $$
declare expires timestamptz;
begin
  select peace_until into expires from world_private.army_inventory where owner_id=new.user_id;
  if expires>now() then new.shield_until:=greatest(new.shield_until,expires); end if;
  return new;
end;
$$;
drop trigger if exists army_peace_guard on world_private.accounts;
create trigger army_peace_guard before update of shield_until on world_private.accounts for each row execute function world_private.keep_peace_treaty();

create or replace function public.world_army_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); result jsonb; inv world_private.army_inventory%rowtype; sites jsonb; missions jsonb; receipts jsonb;
begin
  if who is null then raise exception 'Sign in required'; end if;
  result:=public.world_snapshot();
  if result->'account'='null'::jsonb then return result; end if;
  -- Settle the military queue before acquiring inventory/seeding locks.
  perform world_private.prepare_army(who);
  select * into inv from world_private.army_inventory where owner_id=who;
  select coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('busy_until',j.returns_at) order by m.level,m.id),'[]') into sites
    from world_private.silver_mines m left join world_private.mining_jobs j on j.mine_id=m.id and j.status='active'
    where m.world_id=(result->'account'->>'world_id')::integer;
  select coalesce(jsonb_agg(to_jsonb(j)-'owner_id'-'silver'-'drops'-'delivered_silver'-'delivered_items'-'delivered_general_xp'-'completed_at' order by j.returns_at),'[]') into missions
    from world_private.mining_jobs j where owner_id=who and status='active';
  select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'created_at',j.completed_at,'level',j.level,'silver',j.delivered_silver,'items',j.delivered_items,
    'site_type',j.site_type,'troops_returned',world_private.army_count(j.army),'general_id',j.general_id,
    'general_xp',j.delivered_general_xp) order by j.completed_at desc),'[]') into receipts
    from (select * from world_private.mining_jobs where owner_id=who and status='completed' order by completed_at desc limit 20) j;
  result:=jsonb_set(result,'{account}',(result->'account')||world_private.command_bonuses(inv)||'{"army_expansion_version":2}'::jsonb);
  result:=jsonb_set(result,'{jobs}',coalesce((select jsonb_agg(entry||jsonb_build_object('general_id',j.general_id,'general_rank',j.general_rank) order by j.due_at,j.id) from jsonb_array_elements(result->'jobs') entry join world_private.jobs j on j.id=(entry->>'id')::uuid),'[]'));
  return result||jsonb_build_object('army_inventory',jsonb_build_object('silver',inv.silver,'items',inv.items,'peace_until',case when isfinite(inv.peace_until) then inv.peace_until else null end,
    'assault_until',case when isfinite(inv.assault_until) then inv.assault_until else null end,'training_until',case when isfinite(inv.training_until) then inv.training_until else null end),
    'generals',jsonb_build_object('ranks',inv.general_ranks,'xp',inv.general_xp,'active',inv.active_general,'change_at',inv.general_change_at),
    'expedition_sites',sites,'silver_mines',coalesce((select jsonb_agg(v) from jsonb_array_elements(sites) v where v->>'site_type'='mine'),'[]'),
    'mining_missions',missions,'mining_receipts',receipts);
end;
$$;
create or replace function public.world_army_command(action_name text,payload jsonb,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a world_private.accounts%rowtype; inv world_private.army_inventory%rowtype; previous world_private.commands%rowtype;
  site world_private.silver_mines%rowtype; job world_private.jobs%rowtype; k text; n integer; unit text; total integer; cost integer; seconds integer;
  jid uuid:=gen_random_uuid(); result jsonb; army jsonb:='{"infantry":0,"armor":0,"artillery":0,"spy":0}';
  travel integer; power integer; reward integer; drops jsonb:='{}'; item text; duration integer; price integer; stamp timestamptz;
  bonuses jsonb; general text; rank integer; seals integer; experience integer; required_power integer; gather integer;
begin
  if who is null or request_id is null or payload is null or jsonb_typeof(payload)<>'object' or pg_column_size(payload)>4096 then raise exception 'Invalid command'; end if;
  if action_name is null or action_name not in ('train','mine','use_item','buy_item','general_recruit','general_upgrade','general_equip') then raise exception 'Unknown army command'; end if;
  perform world_private.process_due(100);
  perform pg_advisory_xact_lock(78241003);
  select * into a from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the world first'; end if;
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_army_command.request_id;
  if found then
    if previous.signature<>jsonb_build_object('action',action_name,'payload',payload) then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  stamp:=(payload->>'requested_at')::timestamptz;
  if stamp is null or stamp<now()-interval '1 day' or stamp>now()+interval '5 minutes' then raise exception 'Command expired. Refresh and retry'; end if;
  if exists(select 1 from world_private.jobs where status<>'completed' and due_at<=now() and (owner_id=who or target_id=who))
    or exists(select 1 from world_private.mining_jobs where owner_id=who and status='active' and returns_at<=now()) then raise exception 'The world is catching up. Try again shortly'; end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then raise exception 'Command limit reached. Wait a moment'; end if;
  perform world_private.prepare_army(who); perform world_private.regenerate(who);
  select * into a from world_private.accounts where user_id=who;
  select * into inv from world_private.army_inventory where owner_id=who for update;
  bonuses:=world_private.command_bonuses(inv);
  if action_name like 'general_%' then
    general:=payload->>'general_id';
    if general is null or general not in ('quartermaster','vanguard','pathfinder') then raise exception 'Unknown general'; end if;
    rank:=coalesce((inv.general_ranks->>general)::integer,0);seals:=coalesce((inv.items->>'command_seal')::integer,0);experience:=coalesce((inv.general_xp->>general)::integer,0);
    if action_name='general_equip' then
      if rank<1 then raise exception 'Recruit this general first'; end if;
      if inv.active_general=general then raise exception 'This general is already active'; end if;
      if inv.general_change_at>now()-interval '5 minutes' then raise exception 'Wait for the command change cooldown'; end if;
      if exists(select 1 from world_private.jobs where owner_id=who and status<>'completed' and kind in ('raid','duel','spy','objective'))
        or exists(select 1 from world_private.mining_jobs where owner_id=who and status='active') then raise exception 'Troops must return before changing generals'; end if;
      update world_private.army_inventory set active_general=general,general_change_at=now() where owner_id=who;
    else
      if action_name='general_recruit' then
        if rank>0 then raise exception 'General already recruited'; end if; price:=8000;cost:=3;n:=0;
      else
        if rank<1 or rank>=3 then raise exception 'General cannot be promoted'; end if;price:=5000*rank;cost:=2*rank;n:=100*rank;
      end if;
      if inv.silver<price or seals<cost or experience<n then raise exception 'More silver, command seals or experience needed'; end if;
      update world_private.army_inventory set silver=silver-price,items=jsonb_set(items,'{command_seal}',to_jsonb(seals-cost)),general_ranks=jsonb_set(general_ranks,array[general],to_jsonb(rank+1)),general_xp=jsonb_set(general_xp,array[general],to_jsonb(experience-n)) where owner_id=who;
      insert into world_private.army_item_journal(owner_id,source_id,item_id,delta) values(who,jid,'silver',-price),(who,jid,'command_seal',-cost);
    end if;
  elsif action_name='train' then
    unit:=payload->>'unit';
    if unit is null or unit not in ('infantry','armor','artillery','spy') or coalesce(payload->>'count','') !~ '^[0-9]{1,3}$' then raise exception 'Choose a valid troop batch'; end if;
    n:=(payload->>'count')::integer;
    if n<1 or n>500 then raise exception 'Train between 1 and 500 troops'; end if;
    if a.barracks_level<(case unit when 'armor' then 2 when 'artillery' then 3 when 'spy' then 2 else 1 end) then raise exception 'Upgrade your Barracks to unlock this unit'; end if;
    if (select count(*) from world_private.jobs where owner_id=who and kind='train' and status<>'completed')>=3+a.barracks_level/2 then raise exception 'All training slots are occupied'; end if;
    total:=world_private.army_count(a.troops)+world_private.army_count(a.wounded)
      +(select coalesce(sum(world_private.army_count(j.army)),0) from world_private.jobs j where owner_id=who and status<>'completed')
      +(select coalesce(sum(world_private.army_count(j.army)),0) from world_private.mining_jobs j where owner_id=who and status='active');
    if total+n>3000+(a.barracks_level-1)*500 then raise exception 'Roster capacity reached'; end if;
    cost:=ceil(n*case unit when 'infantry' then 20 when 'armor' then 65 when 'artillery' then 50 else 40 end*.75);
    -- Apply the factor before rounding, matching the client quote exactly.
    seconds:=greatest(3,ceil(ceil(n/10.0)*case unit when 'infantry' then 4 when 'armor' then 9 when 'artillery' then 7 else 8 end*(1-.1*(a.barracks_level-1))*(1-.03*a.logistics_level)*(bonuses->>'command_training_factor')::numeric));
    if a.credits<cost then raise exception 'Not enough military credits'; end if;
    army:=jsonb_set(army,array[unit],to_jsonb(n));
    update world_private.accounts set credits=credits-cost,credits_spent=credits_spent+cost where user_id=who;
    insert into world_private.jobs(id,owner_id,kind,due_at,army,unit,count,from_x,from_y,to_x,to_y,paid_credits)
      values(jid,who,'train',now()+make_interval(secs=>seconds),army,unit,n,a.x,a.y,a.x,a.y,cost);
    insert into world_private.journal(owner_id,kind,credits_delta) values(who,'train',-cost);
  elsif action_name='mine' then
    select * into site from world_private.silver_mines where id=(payload->>'mine_id')::uuid and world_id=a.world_id for update;
    if not found then raise exception 'Mine unavailable in this world'; end if;
    if exists(select 1 from world_private.mining_jobs where mine_id=site.id and status='active') then raise exception 'This mine is occupied. Choose another site'; end if;
    if (select count(*) from world_private.mining_jobs where owner_id=who and status='active')>=2+a.logistics_level/2 then raise exception 'All mining formations are deployed'; end if;
    if jsonb_typeof(payload->'army') is distinct from 'object' then raise exception 'Choose a formation'; end if;
    foreach k in array array['infantry','armor','artillery','spy'] loop
      if coalesce(payload->'army'->>k,'') !~ '^[0-9]{1,3}$' then raise exception 'Invalid troop composition'; end if;
      n:=(payload->'army'->>k)::integer;
      if n>(a.troops->>k)::integer then raise exception 'Not enough ready troops'; end if;
      army:=jsonb_set(army,array[k],to_jsonb(n));
    end loop;
    total:=world_private.army_count(army); power:=round(world_private.army_power(army)*(bonuses->>'command_attack_multiplier')::numeric);
    if total<1 or total>500 or (army->>'spy')::integer<>0 then raise exception 'Send between 1 and 500 frontline troops'; end if;
    if not world_private.reserve_allows(a,army) then raise exception 'Formation would breach your home reserve order'; end if;
    required_power:=(case site.site_type when 'camp' then 120 when 'ruins' then 100 when 'convoy' then 110 else 80 end)*site.level*site.level;
    if power<required_power then raise exception 'More troop power is needed for this mine'; end if;
    cost:=5+site.level*5;
    if a.supplies<cost then raise exception 'Not enough military supplies'; end if;
    travel:=greatest(15,ceil(least(900,greatest(30,ceil(sqrt(power((a.x-site.x)::numeric,2)+power((a.y-site.y)::numeric,2))*6)))*(1-.04*a.logistics_level)));
    travel:=greatest(15,ceil(travel*(bonuses->>'command_march_factor')::numeric));
    gather:=case site.site_type when 'camp' then 45+20*site.level when 'ruins' then 90+25*site.level when 'convoy' then 60+15*site.level else 60+30*site.level end;
    reward:=floor(((case site.site_type when 'camp' then 3000 when 'ruins' then 1000 when 'convoy' then 2000 else 4000 end)*site.level+floor(random()*(2000*site.level+1)))*(bonuses->>'command_loot_multiplier')::numeric);
    if random()<.30 then drops:=drops||'{"speed_5m":1}'::jsonb; end if;
    if random()<.05*site.level then drops:=drops||'{"silver_crate":1}'::jsonb; end if;
    if random()<.02*site.level then drops:=drops||'{"speed_60m":1}'::jsonb; end if;
    if random()<.005*site.level then drops:=drops||'{"peace_8h":1}'::jsonb; end if;
    if site.site_type='camp' then drops:=drops||jsonb_build_object('speed_1m',1+site.level);if random()<.25 then drops:=drops||'{"command_seal":1}'::jsonb;end if;end if;
    if site.site_type='ruins' then drops:=drops||jsonb_build_object('command_seal',1+site.level/3);end if;
    if site.site_type='convoy' then drops:=drops||jsonb_build_object('supply_crate',1);if random()<.25*site.level then drops:=drops||'{"credit_crate":1}'::jsonb;end if;end if;
    if random()<.05*site.level then drops:=drops||'{"speed_15m":1}'::jsonb;end if;
    update world_private.accounts set troops=world_private.army_add(troops,army,-1),supplies=supplies-cost where user_id=who;
    insert into world_private.mining_jobs(id,owner_id,mine_id,level,army,arrives_at,gathers_at,returns_at,from_x,from_y,to_x,to_y,silver,drops,site_type,general_id,general_rank)
      values(jid,who,site.id,site.level,army,now()+make_interval(secs=>travel),now()+make_interval(secs=>travel+gather),now()+make_interval(secs=>travel*2+gather),a.x,a.y,site.x,site.y,reward,drops,site.site_type,inv.active_general,coalesce((inv.general_ranks->>inv.active_general)::integer,0));
    insert into world_private.journal(owner_id,kind,supplies_delta) values(who,'mining_dispatch',-cost);
  else
    item:=payload->>'item_id';
    duration:=case item when 'speed_1m' then 60 when 'speed_5m' then 300 when 'speed_15m' then 900 when 'speed_60m' then 3600 when 'peace_8h' then 28800 when 'peace_24h' then 86400 when 'silver_crate' then 0 when 'credit_crate' then 0 when 'supply_crate' then 0 when 'assault_orders' then 900 when 'training_orders' then 900 else null end;
    if duration is null then raise exception 'Unknown inventory item'; end if;
    n:=coalesce((inv.items->>item)::integer,0);
    if action_name='buy_item' then
      price:=case item when 'speed_1m' then 120 when 'speed_5m' then 500 when 'speed_15m' then 1350 when 'speed_60m' then 5000 when 'peace_8h' then 8000 when 'peace_24h' then 20000 when 'credit_crate' then 3000 when 'supply_crate' then 1000 when 'assault_orders' then 5000 when 'training_orders' then 3500 else null end;
      if price is null then raise exception 'This item is found in mines'; end if;
      if inv.silver<price or n>=9999 then raise exception 'Not enough silver or item stack full'; end if;
      update world_private.army_inventory set silver=silver-price,items=jsonb_set(items,array[item],to_jsonb(n+1)) where owner_id=who;
      insert into world_private.army_item_journal(owner_id,source_id,item_id,delta) values(who,jid,'silver',-price),(who,jid,item,1);
    else
      if n<1 then raise exception 'You do not own this item'; end if;
      if item like 'speed_%' then
        select * into job from world_private.jobs where id=(payload->>'job_id')::uuid and owner_id=who for update;
        if not found or job.status<>'outbound' or job.kind not in ('train','heal','upgrade') or job.due_at<=now() then raise exception 'Choose an active training, healing or upgrade job'; end if;
        update world_private.jobs set due_at=greatest(now(),due_at-make_interval(secs=>duration)) where id=job.id;
      elsif item like 'peace_%' then
        if exists(select 1 from world_private.jobs where owner_id=who and kind='raid' and status<>'completed') then raise exception 'Your raiding troops must return before using a peace treaty'; end if;
        stamp:=greatest(now(),a.shield_until,inv.peace_until)+make_interval(secs=>duration);
        if stamp>now()+interval '7 days' then raise exception 'Protection can stack up to 7 days'; end if;
        update world_private.army_inventory set peace_until=stamp where owner_id=who;
        update world_private.accounts set shield_until=stamp where user_id=who;
      elsif item in ('assault_orders','training_orders') then
        stamp:=greatest(now(),case item when 'assault_orders' then inv.assault_until else inv.training_until end)+interval '15 minutes';
        if stamp>now()+interval '2 hours' then raise exception 'Boost duration can stack up to 2 hours'; end if;
        update world_private.army_inventory set assault_until=case when item='assault_orders' then stamp else assault_until end,training_until=case when item='training_orders' then stamp else training_until end where owner_id=who;
      elsif item='credit_crate' then
        if a.credits>19000-world_private.escrow(who) then raise exception 'War-credit storage is full'; end if;
        update world_private.accounts set credits=credits+1000 where user_id=who;
        insert into world_private.journal(owner_id,kind,credits_delta) values(who,'inventory_credit_crate',1000);
      elsif item='supply_crate' then
        if a.supplies>450 then raise exception 'Supply storage is full'; end if;
        update world_private.accounts set supplies=supplies+50 where user_id=who;
        insert into world_private.journal(owner_id,kind,supplies_delta) values(who,'inventory_supply_crate',50);
      else
        if inv.silver>1000000000000-1000 then raise exception 'Silver storage is full'; end if;
        update world_private.army_inventory set silver=silver+1000 where owner_id=who;
        insert into world_private.army_item_journal(owner_id,source_id,item_id,delta) values(who,jid,'silver',1000);
      end if;
      update world_private.army_inventory set items=jsonb_set(items,array[item],to_jsonb(n-1)) where owner_id=who;
      insert into world_private.army_item_journal(owner_id,source_id,item_id,delta) values(who,jid,item,-1);
    end if;
  end if;
  result:=jsonb_build_object('job_id',case when action_name in ('train','mine') then jid else null end);
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,request_id,jsonb_build_object('action',action_name,'payload',payload),result);
  return result;
end;
$$;
-- Scheduler remains compatible with existing cron jobs; both queues settle offline.
-- Keep the existing consent, shield, reserve, funding and power-bracket checks.
-- The private function retains the name world_command for its qualified arguments.
do $$
declare definition text;
begin
  if position('general_command_wrapper' in (select prosrc from pg_proc where oid='public.world_command(text,jsonb,uuid)'::regprocedure))=0 then
    definition:=pg_get_functiondef('public.world_command(text,jsonb,uuid)'::regprocedure);
    execute replace(definition,'FUNCTION public.world_command(','FUNCTION world_private.world_command(');
  end if;
end;
$$;
create or replace function public.world_command(action_name text,payload jsonb,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
-- general_command_wrapper
declare result jsonb; inv world_private.army_inventory%rowtype; bonuses jsonb; j world_private.jobs%rowtype; seconds integer;
begin
  result:=world_private.world_command(action_name,payload,request_id);
  if action_name in ('raid','duel','spy') and result->>'job_id' is not null then
    select * into j from world_private.jobs where id=(result->>'job_id')::uuid and owner_id=auth.uid() for update;
    if found and not j.general_captured and j.status='outbound' then
      perform world_private.prepare_army(auth.uid());
      select * into inv from world_private.army_inventory where owner_id=auth.uid() for update;
      bonuses:=world_private.command_bonuses(inv);
      seconds:=greatest(15,ceil(j.travel_seconds*(bonuses->>'command_march_factor')::numeric));
      update world_private.jobs set general_id=inv.active_general,general_rank=coalesce((inv.general_ranks->>inv.active_general)::integer,0),general_captured=true,
        travel_seconds=seconds,due_at=started_at+make_interval(secs=>seconds),
        attack_multiplier=attack_multiplier*case when kind='spy' then 1 else (bonuses->>'command_attack_multiplier')::numeric end where id=j.id;
    end if;
  end if;
  return result;
end;
$$;
create or replace function public.world_tick()
returns integer language plpgsql security definer set search_path='' as $$
declare processed integer;
begin
  processed:=world_private.process_due(200);
  delete from world_private.jobs where status='completed' and due_at<now()-interval '60 days';
  delete from world_private.commands where created_at<now()-interval '7 days';
  delete from world_private.journal where id in (select id from world_private.journal where created_at<now()-interval '60 days' order by created_at limit 500);
  delete from world_private.mining_jobs where id in (select id from world_private.mining_jobs where status='completed' and completed_at<now()-interval '60 days' order by completed_at limit 500);
  delete from world_private.army_item_journal where id in (select id from world_private.army_item_journal where created_at<now()-interval '60 days' order by created_at limit 500);
  return processed;
end;
$$;
revoke all on function world_private.command_bonuses(world_private.army_inventory),world_private.prepare_army(uuid),world_private.settle_mining(integer),world_private.keep_peace_treaty(),world_private.process_due(integer),world_private.process_military_due(integer),world_private.account_power(world_private.accounts) from public,anon,authenticated;
revoke all on function public.world_army_snapshot(),public.world_army_command(text,jsonb,uuid),public.world_tick() from public,anon,authenticated;
revoke all on function world_private.world_command(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.world_army_snapshot(),public.world_army_command(text,jsonb,uuid) to authenticated;
grant execute on function public.world_tick() to service_role;
commit;
