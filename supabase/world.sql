-- Apply AFTER supabase_setup.sql, comms.sql and social_hub.sql.
-- Verified military economy v3. Reapply this complete migration; existing marches retain v2 rules.
-- Local saves are NEVER imported as balances.
-- Revision: military-v3-tactics-20261008. Run this complete file, not an older editor tab.
begin;
-- Validate prerequisites before making any changes to the military schema.
do $$
begin
  if to_regclass('public.profiles') is null or to_regclass('public.game_saves') is null then
    raise exception using message = 'Shared World setup requires the base game schema.',
      hint = 'Run the complete supabase_setup.sql in this project first.';
  end if;
  if to_regclass('public.social_handles') is null or to_regclass('public.social_blocks') is null then
    raise exception using message = 'Shared World setup requires the Community schema (social_handles and social_blocks).',
      hint = 'Run the complete supabase/comms.sql, then supabase/social_hub.sql, then retry the complete supabase/world.sql.';
  end if;
  if to_regclass('public.social_friends') is null then
    raise exception using message = 'Shared World setup requires the friendship schema (social_friends).',
      hint = 'Run the complete supabase/social_hub.sql after supabase/comms.sql, then retry the complete supabase/world.sql.';
  end if;
end;
$$;
create schema if not exists world_private;
revoke all on schema world_private from public, anon, authenticated;

create table if not exists world_private.worlds (
  id integer generated always as identity primary key,
  created_at timestamptz not null default now()
);
create table if not exists world_private.accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  world_id integer not null references world_private.worlds(id),
  x integer not null check (x between 0 and 95), y integer not null check (y between 0 and 95),
  credits integer not null default 3000 check (credits between 0 and 20000),
  supplies integer not null default 300 check (supplies between 0 and 500),
  troops jsonb not null default '{"infantry":30,"armor":4,"artillery":4,"spy":3}',
  wounded jsonb not null default '{"infantry":0,"armor":0,"artillery":0,"spy":0}',
  fort_level integer not null default 1 check (fort_level between 1 and 5),
  raids boolean not null default false, duels boolean not null default true,
  shield_until timestamptz not null default now() + interval '1 day',
  raid_lock_until timestamptz not null default now(),
  regenerated_at timestamptz not null default now(),
  wins integer not null default 0, losses integer not null default 0,
  properties jsonb not null default '[]',
  appearance_at timestamptz,
  unique (world_id, x, y)
);
create index if not exists world_accounts_region on world_private.accounts(world_id, x, y);
alter table world_private.accounts
  add column if not exists defense_reserve jsonb not null default '{"infantry":0,"armor":0,"artillery":0,"spy":0}',
  add column if not exists last_active_at timestamptz,
  add column if not exists barracks_level integer not null default 1 check (barracks_level between 1 and 5),
  add column if not exists hospital_level integer not null default 1 check (hospital_level between 1 and 5),
  add column if not exists weapons_level integer not null default 0 check (weapons_level between 0 and 5),
  add column if not exists armor_level integer not null default 0 check (armor_level between 0 and 5),
  add column if not exists logistics_level integer not null default 0 check (logistics_level between 0 and 5),
  add column if not exists defense_posture text not null default 'balanced' check (defense_posture in ('balanced','fortified','counterattack')),
  add column if not exists trained_total bigint not null default 0,
  add column if not exists troops_killed bigint not null default 0,
  add column if not exists troops_lost bigint not null default 0,
  add column if not exists credits_spent bigint not null default 0,
  add column if not exists looted_total bigint not null default 0,
  add column if not exists looted_lost bigint not null default 0;

create table if not exists world_private.jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  target_id uuid references world_private.accounts(user_id) on delete set null,
  kind text not null check (kind in ('train','heal','raid','duel','spy')),
  status text not null default 'outbound' check (status in ('outbound','returning','completed')),
  started_at timestamptz not null default now(), due_at timestamptz not null,
  travel_seconds integer not null default 0,
  army jsonb not null default '{"infantry":0,"armor":0,"artillery":0,"spy":0}',
  unit text, count integer, target_name text not null default '',
  from_x integer not null, from_y integer not null, to_x integer not null, to_y integer not null
);
create index if not exists world_jobs_due on world_private.jobs(due_at, id) where status <> 'completed';
create index if not exists world_jobs_owner on world_private.jobs(owner_id, status);
create index if not exists world_jobs_target on world_private.jobs(target_id, status);
create index if not exists world_jobs_active_owner_kind on world_private.jobs(owner_id,kind) where status<>'completed';
alter table world_private.jobs drop constraint if exists jobs_kind_check;
alter table world_private.jobs add constraint jobs_kind_check check (kind in ('train','heal','raid','duel','spy','upgrade','objective'));
alter table world_private.jobs
  add column if not exists combat_version integer not null default 2,
  add column if not exists upgrade_key text,
  add column if not exists upgrade_level integer,
  add column if not exists stance text not null default 'balanced' check (stance in ('balanced','assault','cautious')),
  add column if not exists attack_multiplier numeric not null default 1,
  add column if not exists paid_credits integer not null default 0,
  add column if not exists paid_supplies integer not null default 0,
  add column if not exists loot_credits integer not null default 0 check (loot_credits between 0 and 500);
create table if not exists world_private.reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  job_id uuid not null references world_private.jobs(id) on delete cascade,
  created_at timestamptz not null default now(), data jsonb not null,
  unique (owner_id, job_id)
);
create index if not exists world_jobs_completed_retention on world_private.jobs(due_at) where status='completed';
create index if not exists world_reports_owner on world_private.reports(owner_id, created_at desc);
create table if not exists world_private.commands (
  owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  request_id uuid not null, signature jsonb not null, result jsonb not null,
  created_at timestamptz not null default now(), primary key (owner_id, request_id)
);
create index if not exists world_commands_owner_time on world_private.commands(owner_id,created_at desc);
create index if not exists world_commands_retention on world_private.commands(created_at);
create table if not exists world_private.journal (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  kind text not null, credits_delta integer not null default 0, supplies_delta integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists world_journal_owner_time on world_private.journal(owner_id,created_at desc);
create index if not exists world_journal_retention on world_private.journal(created_at);
alter table world_private.journal enable row level security;

alter table world_private.worlds enable row level security;
alter table world_private.accounts enable row level security;
alter table world_private.jobs enable row level security;
alter table world_private.reports enable row level security;
alter table world_private.commands enable row level security;
revoke all on all tables in schema world_private from public, anon, authenticated;

create or replace function world_private.army_power(a jsonb)
returns integer language sql immutable set search_path = '' as $$
  select coalesce((a->>'infantry')::integer,0)*4 + coalesce((a->>'armor')::integer,0)*11
    + coalesce((a->>'artillery')::integer,0)*8 + coalesce((a->>'spy')::integer,0);
$$;
create or replace function world_private.army_count(a jsonb)
returns integer language sql immutable set search_path = '' as $$
  select coalesce((a->>'infantry')::integer,0) + coalesce((a->>'armor')::integer,0)
    + coalesce((a->>'artillery')::integer,0) + coalesce((a->>'spy')::integer,0);
$$;
create or replace function world_private.army_add(a jsonb, b jsonb, sign integer default 1)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_object_agg(k, coalesce((a->>k)::integer,0) + sign*coalesce((b->>k)::integer,0))
  from unnest(array['infantry','armor','artillery','spy']) as units(k);
$$;
create or replace function world_private.army_fraction(a jsonb, fraction numeric)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_object_agg(k, floor(coalesce((a->>k)::integer,0)*fraction)::integer)
  from unnest(array['infantry','armor','artillery','spy']) as units(k);
$$;
create or replace function world_private.army_casualties(a jsonb, fraction numeric)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_object_agg(k, least(coalesce((a->>k)::integer,0),ceil(coalesce((a->>k)::integer,0)*fraction)::integer))
  from unnest(array['infantry','armor','artillery','spy']) as units(k);
$$;
create or replace function world_private.escrow(who uuid)
returns integer language sql stable set search_path = '' as $$
  select coalesce(sum(loot_credits),0)::integer from world_private.jobs where owner_id=who and status='returning';
$$;
create or replace function world_private.account_power(a world_private.accounts)
returns integer language sql stable set search_path = '' as $$
  select round((world_private.army_power(a.troops)+(select coalesce(sum(world_private.army_power(j.army)),0)
    from world_private.jobs j where j.owner_id=a.user_id and j.status<>'completed' and j.kind in ('raid','duel','spy','objective')))
    *(1+0.04*a.weapons_level+0.04*a.armor_level))::integer+a.fort_level*20;
$$;
create or replace function world_private.triage(casualties jsonb, free_beds integer)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare result jsonb:='{"infantry":0,"armor":0,"artillery":0,"spy":0}'; unit text; admitted integer;
begin
  -- Specialist-first triage; patients already in treatment still occupy a bed.
  foreach unit in array array['armor','artillery','infantry','spy'] loop
    admitted:=least(greatest(0,free_beds),floor((casualties->>unit)::integer*0.7)::integer);
    result:=jsonb_set(result,array[unit],to_jsonb(admitted)); free_beds:=free_beds-admitted;
  end loop;
  return result;
end;
$$;
create or replace function world_private.upgrade_quote(a world_private.accounts, upgrade_key text)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare level integer; base integer; seconds integer; research boolean:=false; factor integer;
begin
  case upgrade_key
    when 'barracks' then level:=a.barracks_level; base:=600; seconds:=60;
    when 'hospital' then level:=a.hospital_level; base:=500; seconds:=45;
    when 'fort' then level:=a.fort_level; base:=400; seconds:=45;
    when 'weapons' then level:=a.weapons_level; base:=600; seconds:=90; research:=true;
    when 'armor' then level:=a.armor_level; base:=550; seconds:=90; research:=true;
    when 'logistics' then level:=a.logistics_level; base:=500; seconds:=75; research:=true;
    else raise exception 'Unknown military upgrade';
  end case;
  if level>=5 then raise exception 'Already at maximum level'; end if;
  if research and a.barracks_level<2 then raise exception 'Research requires Barracks level 2'; end if;
  factor:=case when research then level+1 else level end;
  return jsonb_build_object('level',level+1,'credits',base*factor*factor,'seconds',seconds*factor);
end;
$$;
create or replace function world_private.terrain(x integer,y integer)
returns text language sql immutable set search_path='' as $$
  select (array['plains','urban','highlands'])[1+(x/8+(y/8)*2)%3];
$$;
create or replace function world_private.terrain_power(army jsonb,terrain text)
returns numeric language sql immutable set search_path='' as $$
  select (army->>'infantry')::integer*4*case terrain when 'urban' then 1.15 when 'highlands' then 1.05 else 1 end
    +(army->>'armor')::integer*11*case terrain when 'urban' then 0.85 when 'highlands' then 0.8 else 1.15 end
    +(army->>'artillery')::integer*8*case terrain when 'urban' then 1.05 when 'highlands' then 1.15 else 1 end;
$$;
create or replace function world_private.reserve_allows(a world_private.accounts,army jsonb)
returns boolean language sql immutable set search_path='' as $$
  select not exists(select 1 from unnest(array['infantry','armor','artillery','spy']) u
    where (army->>u)::integer>0 and (a.troops->>u)::integer-(army->>u)::integer < coalesce((a.defense_reserve->>u)::integer,0));
$$;
create or replace function world_private.allied(first_id uuid,second_id uuid)
returns boolean language plpgsql stable set search_path='' as $$
declare result boolean:=false;
begin
  if to_regclass('world_private.alliance_members') is not null then
    execute 'select exists(select 1 from world_private.alliance_members a join world_private.alliance_members b on a.alliance_id=b.alliance_id where a.user_id=$1 and b.user_id=$2)'
      into result using first_id,second_id;
  end if;
  return result;
end;
$$;
create or replace function world_private.resolve_combat(j world_private.jobs,a world_private.accounts,d world_private.accounts)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare ap numeric; dp numeric; dm numeric; victory boolean; fraction_a numeric; fraction_d numeric; pressure numeric;
  ca jsonb; cd jsonb; stance_loss numeric; terrain text; ab numeric; db numeric; atp numeric; dtp numeric; ac numeric; dc numeric;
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
  dp:=(dtp+dc)*dm;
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
    'attack_base',ab,'defense_base',db,'attack_counter',ac,'defense_counter',dc,
    'terrain',terrain,'terrain_attack',case when ab=0 then 1 else atp/ab end,'terrain_defense',case when db=0 then 1 else dtp/db end,
    'defense_multiplier',dm,'victory',victory,'casualties_a',ca,'casualties_d',cd);
end;
$$;
create or replace function world_private.regenerate(who uuid)
returns void language plpgsql set search_path = '' as $$
declare minutes integer;
begin
  select greatest(0, floor(extract(epoch from (now()-a.regenerated_at))/60))::integer
    into minutes from world_private.accounts a where a.user_id=who for update;
  if minutes > 0 then
    update world_private.accounts set credits=least(20000-world_private.escrow(who),credits+least(minutes,10000)*10),
      supplies=least(500,supplies+least(minutes,10000)*2),
      regenerated_at=regenerated_at+make_interval(mins=>minutes) where user_id=who;
  end if;
end;
$$;

-- Global resolver lock preserves due-time ordering, including late offline jobs.
-- Commands lock account pairs in UUID order; a job is settled exactly once.
create or replace function world_private.process_due(batch_limit integer default 100)
returns integer language plpgsql set search_path = '' as $$
declare j world_private.jobs%rowtype; a world_private.accounts%rowtype; d world_private.accounts%rowtype;
  processed integer:=0; ap numeric; dp numeric; victory boolean; loot integer; blocked boolean;
  casualty_a jsonb; casualty_d jsonb; survivors jsonb; wounded_a jsonb; wounded_d jsonb; report jsonb;
  empty_army constant jsonb:='{"infantry":0,"armor":0,"artillery":0,"spy":0}';
  target_code text; owner_code text; detected boolean; salt integer;
  combat jsonb; penalty integer; beds_a integer; beds_d integer; uncertainty numeric; intel_low jsonb; intel_high jsonb;
begin
  if not pg_try_advisory_xact_lock(78241001) then return 0; end if;
  for step in 1..least(greatest(batch_limit,1),200) loop
    select * into j from world_private.jobs where status<>'completed' and due_at<=now()
      order by due_at,id limit 1;
    exit when not found;
    if j.kind='objective' then
      if to_regprocedure('world_private.process_objectives(integer)') is null then exit; end if;
      execute 'select world_private.process_objectives(1)';
      processed:=processed+1;
      continue;
    end if;
    perform 1 from world_private.accounts where user_id in (j.owner_id,j.target_id)
      order by user_id for update;
    -- Account deletion also locks accounts before cascading to their jobs.
    select * into j from world_private.jobs where id=j.id for update;
    continue when not found;
    perform world_private.regenerate(j.owner_id);
    if j.target_id is not null then perform world_private.regenerate(j.target_id); end if;
    select * into a from world_private.accounts where user_id=j.owner_id;
    select * into d from world_private.accounts where user_id=j.target_id;
    select code into target_code from public.social_handles where user_id=j.target_id;
    select code into owner_code from public.social_handles where user_id=j.owner_id;
    if j.status='returning' then
      update world_private.accounts set troops=world_private.army_add(troops,j.army),credits=credits+j.loot_credits,
        looted_total=looted_total+j.loot_credits where user_id=j.owner_id;
      if j.loot_credits>0 then
        insert into world_private.journal(owner_id,kind,credits_delta) values(j.owner_id,'raid_loot',j.loot_credits);
      end if;
      update world_private.reports set data=data||jsonb_build_object('loot_pending',false,'settled_at',now(),
        'returned_at',j.due_at,'returned_army',j.army,'detail',case
          when j.kind='duel' and data->>'outcome' in ('victory','defeat') then 'Exercise completed. Formation returned; no battle losses. Deployment supplies consumed.'
          when j.kind='raid' and data->>'outcome' in ('victory','defeat') and world_private.army_count(j.army)>0 then 'Survivors have returned. Check casualty and hospital records.'
          else data->>'detail' end) where owner_id=j.owner_id and job_id=j.id;
      update world_private.jobs set status='completed' where id=j.id;
    elsif j.kind in ('train','heal') then
      update world_private.accounts set troops=world_private.army_add(troops,j.army),
        trained_total=trained_total+case when j.kind='train' then j.count else 0 end where user_id=j.owner_id;
      insert into world_private.reports(owner_id,job_id,data) values(j.owner_id,j.id,
        jsonb_build_object('kind',j.kind,'title',case when j.kind='train' then 'Training complete' else 'Recovery complete' end,
          'detail',j.count||' '||j.unit||' ready for duty','outcome','completed','loot',0,'army',j.army,
          'power_gain',round(world_private.army_power(j.army)*(1+0.04*a.weapons_level+0.04*a.armor_level)), 'paid_credits',j.paid_credits));
      update world_private.jobs set status='completed' where id=j.id;
    elsif j.kind='upgrade' then
      update world_private.accounts set
        barracks_level=case when j.upgrade_key='barracks' then j.upgrade_level else barracks_level end,
        hospital_level=case when j.upgrade_key='hospital' then j.upgrade_level else hospital_level end,
        fort_level=case when j.upgrade_key='fort' then j.upgrade_level else fort_level end,
        weapons_level=case when j.upgrade_key='weapons' then j.upgrade_level else weapons_level end,
        armor_level=case when j.upgrade_key='armor' then j.upgrade_level else armor_level end,
        logistics_level=case when j.upgrade_key='logistics' then j.upgrade_level else logistics_level end where user_id=j.owner_id;
      insert into world_private.reports(owner_id,job_id,data) values(j.owner_id,j.id,
        jsonb_build_object('kind','upgrade','title','Military upgrade complete','detail',j.upgrade_key||' reached level '||j.upgrade_level,
          'outcome','completed','loot',0,'paid_credits',j.paid_credits));
      update world_private.jobs set status='completed' where id=j.id;
    else
      blocked:=d.user_id is null or a.world_id<>d.world_id or exists (
        select 1 from public.social_blocks b where (b.blocker_id=j.owner_id and b.blocked_id=j.target_id)
          or (b.blocker_id=j.target_id and b.blocked_id=j.owner_id));
      if j.kind in ('raid','spy') then blocked:=blocked or world_private.allied(j.owner_id,j.target_id); end if;
      if j.kind='raid' then blocked:=blocked or not d.raids or d.shield_until>j.due_at; end if;
      if j.kind='duel' then blocked:=blocked or not d.duels; end if;
      if blocked then
        report:=jsonb_build_object('kind',j.kind,'title','Mission recalled','detail','The target is no longer available.',
          'outcome','recalled','loot',0,'target_code',target_code,'paid_credits',j.paid_credits,'paid_supplies',j.paid_supplies);
      elsif j.kind='spy' then
        -- Secret server-side draw; mission IDs do not let a client predict detection.
        salt:=floor(random()*100)::integer;
        detected:=salt<least(85,greatest(10,35+(d.troops->>'spy')::integer*2-(j.army->>'spy')::integer*4));
        if detected then
          casualty_a:=jsonb_build_object('infantry',0,'armor',0,'artillery',0,'spy',greatest(1,ceil((j.army->>'spy')::integer*0.25)::integer));
          j.army:=world_private.army_add(j.army,casualty_a,-1);
          update world_private.accounts set troops_lost=troops_lost+world_private.army_count(casualty_a) where user_id=j.owner_id;
          update world_private.accounts set troops_killed=troops_killed+world_private.army_count(casualty_a) where user_id=j.target_id;
          report:=jsonb_build_object('kind','spy','title','Operatives detected','detail','Counterintelligence intercepted the mission.',
            'outcome','detected','loot',0,'target_code',target_code,'army',casualty_a,'killed',casualty_a,'paid_credits',j.paid_credits,'paid_supplies',j.paid_supplies);
          insert into world_private.reports(owner_id,job_id,data) values(j.target_id,j.id,
            jsonb_build_object('kind','spy','title','Intrusion detected','detail','Your counterintelligence intercepted enemy operatives.',
              'outcome','defended','loot',0,'target_code',owner_code,'enemy_killed',casualty_a));
        else
          uncertainty:=greatest(0.1,least(0.35,0.3+(d.troops->>'spy')::integer*0.005-(j.army->>'spy')::integer*0.02));
          select jsonb_object_agg(u,greatest(0,floor((d.troops->>u)::integer*(1-uncertainty)))) ,
            jsonb_object_agg(u,ceil((d.troops->>u)::integer*(1+uncertainty))) into intel_low,intel_high
            from unnest(array['infantry','armor','artillery','spy']) u;
          report:=jsonb_build_object('kind','spy','title','Reconnaissance complete','detail','Estimated garrison bands at arrival; not an exact roster.',
            'outcome','success','loot',0,'target_code',target_code,'enemy_army_min',intel_low,'enemy_army_max',intel_high,
            'captured_at',j.due_at,'intel_uncertainty',uncertainty,
            'enemy_credits_min',floor(d.credits*(1-uncertainty)),'enemy_credits_max',ceil(d.credits*(1+uncertainty)),
            'fort_level',d.fort_level,'defense_posture',d.defense_posture,
            'defense_multiplier',(1+d.fort_level*0.08)*(1+d.armor_level*0.06)*case d.defense_posture when 'fortified' then 1.08 when 'counterattack' then 0.96 else 1 end,
            'paid_credits',j.paid_credits,'paid_supplies',j.paid_supplies,'expires_at',j.due_at+interval '10 minutes');
        end if;
      else
        combat:=world_private.resolve_combat(j,a,d);
        ap:=(combat->>'attack_power')::numeric; dp:=(combat->>'defense_power')::numeric;
        victory:=(combat->>'victory')::boolean; loot:=0; penalty:=0;
        casualty_a:=empty_army; casualty_d:=empty_army; wounded_a:=empty_army; wounded_d:=empty_army;
        if j.kind='raid' then
          casualty_a:=combat->'casualties_a'; casualty_d:=combat->'casualties_d';
          beds_a:=100+a.hospital_level*100-world_private.army_count(a.wounded)
            -(select coalesce(sum(world_private.army_count(army)),0) from world_private.jobs where owner_id=j.owner_id and kind='heal' and status<>'completed');
          beds_d:=100+d.hospital_level*100-world_private.army_count(d.wounded)
            -(select coalesce(sum(world_private.army_count(army)),0) from world_private.jobs where owner_id=j.target_id and kind='heal' and status<>'completed');
          wounded_a:=world_private.triage(casualty_a,beds_a); wounded_d:=world_private.triage(casualty_d,beds_d);
          if victory then
            loot:=greatest(0,least(500,floor(d.credits*0.08)::integer,
              floor(world_private.army_count(world_private.army_add(j.army,casualty_a,-1))*8*
                case j.stance when 'assault' then 1.05 when 'cautious' then 0.8 else 1 end)::integer,
              20000-a.credits-world_private.escrow(j.owner_id)));
          else
            penalty:=greatest(0,least(250,floor(a.credits*0.04)::integer,20000-d.credits-world_private.escrow(j.target_id)));
          end if;
          update world_private.accounts set credits=credits-penalty,looted_lost=looted_lost+penalty,
            wounded=world_private.army_add(wounded,wounded_a),
            troops_lost=troops_lost+world_private.army_count(world_private.army_add(casualty_a,wounded_a,-1)),
            troops_killed=troops_killed+world_private.army_count(world_private.army_add(casualty_d,wounded_d,-1)),
            wins=wins+case when victory then 1 else 0 end, losses=losses+case when victory then 0 else 1 end where user_id=j.owner_id;
          update world_private.accounts set credits=credits-loot+penalty,looted_lost=looted_lost+loot,looted_total=looted_total+penalty,
            troops_lost=troops_lost+world_private.army_count(world_private.army_add(casualty_d,wounded_d,-1)),
            troops_killed=troops_killed+world_private.army_count(world_private.army_add(casualty_a,wounded_a,-1)),
            troops=world_private.army_add(troops,casualty_d,-1),wounded=world_private.army_add(wounded,wounded_d),
            shield_until=greatest(shield_until,j.due_at+interval '10 minutes'),
            wins=wins+case when victory then 0 else 1 end, losses=losses+case when victory then 1 else 0 end where user_id=j.target_id;
          if loot>0 then insert into world_private.journal(owner_id,kind,credits_delta) values(j.target_id,'raid_loss',-loot); end if;
          if penalty>0 then insert into world_private.journal(owner_id,kind,credits_delta)
            values(j.owner_id,'raid_penalty',-penalty),(j.target_id,'repelled_raider',penalty); end if;
        end if;
        survivors:=world_private.army_add(j.army,casualty_a,-1); j.army:=survivors;
        report:=jsonb_build_object('kind',j.kind,'title',case when victory then 'Victory at ' else 'Defeat at ' end||j.target_name,
          'detail',case when j.kind='duel' then 'Friendly exercise. No battle losses; deployment supplies consumed.'
            when world_private.army_count(survivors)=0 then 'Formation destroyed. Check casualty and hospital records.'
            else 'Survivors are returning. Check casualty and hospital records.' end,
          'outcome',case when victory then 'victory' else 'defeat' end,'loot',loot-penalty,'army',casualty_a,'wounded',wounded_a,
          'killed',world_private.army_add(casualty_a,wounded_a,-1),'enemy_killed',world_private.army_add(casualty_d,wounded_d,-1),
          'attack_power',round(ap),'defense_power',round(dp),'attack_multiplier',combat->'attack_multiplier','defense_multiplier',combat->'defense_multiplier',
          'attack_base',combat->'attack_base','defense_base',combat->'defense_base',
          'attack_counter',combat->'attack_counter','defense_counter',combat->'defense_counter','combat_version',j.combat_version,'stance',j.stance,'paid_credits',j.paid_credits,'paid_supplies',j.paid_supplies,'loot_pending',loot>0,'target_code',target_code,
          'perspective','attacker','terrain',combat->'terrain','terrain_attack',combat->'terrain_attack','terrain_defense',combat->'terrain_defense','defense_posture',d.defense_posture);
        insert into world_private.reports(owner_id,job_id,data) values(j.target_id,j.id,
          jsonb_build_object('kind',j.kind,'title',case when j.kind='duel' then 'Friendly challenge resolved' when victory then 'Defense breached' else 'Defense held' end,
            'detail',case when j.kind='duel' then 'Friendly exercise. No losses.' else 'An incoming raid has been resolved.' end,
            'outcome',case when victory then 'defeat' else 'victory' end,'loot',penalty-loot,'army',casualty_d,'wounded',wounded_d,
            'killed',world_private.army_add(casualty_d,wounded_d,-1),'enemy_killed',world_private.army_add(casualty_a,wounded_a,-1),
            'attack_power',round(ap),'defense_power',round(dp),'attack_multiplier',combat->'attack_multiplier','defense_multiplier',combat->'defense_multiplier',
            'attack_base',combat->'attack_base','defense_base',combat->'defense_base',
          'attack_counter',combat->'attack_counter','defense_counter',combat->'defense_counter','combat_version',j.combat_version,'target_code',owner_code,
          'perspective','defender','terrain',combat->'terrain','terrain_attack',combat->'terrain_attack','terrain_defense',combat->'terrain_defense','defense_posture',d.defense_posture));
      end if;
      insert into world_private.reports(owner_id,job_id,data) values(j.owner_id,j.id,report);
      update world_private.jobs set status='returning',army=j.army,loot_credits=case when j.kind='raid' and not blocked then loot else 0 end,started_at=j.due_at,
        due_at=j.due_at+make_interval(secs=>j.travel_seconds) where id=j.id;
    end if;
    processed:=processed+1;
  end loop;
  return processed;
end;
$$;

create or replace function world_private.estate(a world_private.accounts)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('player_code',h.code,'username',p.username,
    'empire_name',coalesce(nullif(left(g.save_data->>'empireNamee',80),''),p.username||' Estate'),
    'avatar_id',coalesce(nullif(left(g.save_data->>'avatarId',40),''),'don'),'world_id',a.world_id,'x',a.x,'y',a.y,
    'net_worth',case when g.net_worth>=0 and g.net_worth::text not in ('NaN','Infinity') then g.net_worth::text else null end,
    'total_earned',case when g.total_earned>=0 and g.total_earned::text not in ('NaN','Infinity') then g.total_earned::text else null end,
    'prestige_count',greatest(coalesce(g.prestige_count,0),0),'synced_at',g.updated_at,'last_active_at',a.last_active_at,
    'power',world_private.account_power(a),
    'wealth_tier',case when a.credits>=10000 then 'Established' when a.credits>=3000 then 'Growing' else 'Developing' end,
    'properties',a.properties,'mine',a.user_id=auth.uid(),'ally',world_private.allied(a.user_id,auth.uid()),'raids',a.raids,'duels',a.duels,'shield_until',a.shield_until,
    'friend',exists(select 1 from public.social_friends f where f.member_a=least(a.user_id,auth.uid())
      and f.member_b=greatest(a.user_id,auth.uid()) and f.status='accepted'))
  from public.profiles p join public.social_handles h on h.user_id=p.id
    left join public.game_saves g on g.user_id=p.id where p.id=a.user_id;
$$;
create or replace function world_private.job_view(j world_private.jobs)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',j.id,'kind',j.kind,'status',j.status,'target_code',h.code,'target_name',j.target_name,
    'started_at',j.started_at,'due_at',j.due_at,'army',j.army,'unit',j.unit,'count',j.count,
    'from_x',j.from_x,'from_y',j.from_y,'to_x',j.to_x,'to_y',j.to_y,
    'upgrade_key',j.upgrade_key,'upgrade_level',j.upgrade_level,'stance',j.stance,'attack_multiplier',j.attack_multiplier,
    'paid_credits',j.paid_credits,'paid_supplies',j.paid_supplies,'loot_credits',j.loot_credits,'combat_version',j.combat_version)
  from (select 1) dummy left join public.social_handles h on h.user_id=j.target_id;
$$;

create or replace function public.world_snapshot()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=auth.uid(); a world_private.accounts%rowtype; code text; jobs jsonb; reports jsonb; incoming jsonb; journal jsonb;
begin
  if who is null then raise exception 'Sign in required'; end if;
  select * into a from world_private.accounts where user_id=who;
  if not found then return jsonb_build_object('military_version',3,'server_now',now(),'account',null,'jobs','[]'::jsonb,'reports','[]'::jsonb,'incoming','[]'::jsonb,'journal','[]'::jsonb); end if;
  perform world_private.process_due(100);
  perform world_private.regenerate(who);
  update world_private.accounts set last_active_at=now() where user_id=who
    and (last_active_at is null or last_active_at < now()-interval '1 minute');
  select * into a from world_private.accounts where user_id=who;
  if not found then return jsonb_build_object('military_version',3,'server_now',now(),'account',null,'jobs','[]'::jsonb,'reports','[]'::jsonb,'incoming','[]'::jsonb,'journal','[]'::jsonb); end if;
  select h.code into code from public.social_handles h where h.user_id=who;
  select coalesce(jsonb_agg(world_private.job_view(j) order by j.due_at),'[]') into jobs
    from world_private.jobs j where j.owner_id=who and j.status<>'completed';
  select coalesce(jsonb_agg(r.data||jsonb_build_object('id',r.id,'job_id',r.job_id,'created_at',r.created_at) order by r.created_at desc),'[]') into reports
    from (select * from world_private.reports where owner_id=who order by created_at desc,id desc limit 30) r;
  select coalesce(jsonb_agg(to_jsonb(e)-'owner_id' order by e.created_at desc,e.id desc),'[]') into journal
    from (select * from world_private.journal where owner_id=who order by created_at desc,id desc limit 30) e;
  -- Incoming composition is secret. Own reports reveal casualties after resolution.
  select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'kind',j.kind,'status',j.status,'target_code',h.code,
    'target_name',p.username,'started_at',j.started_at,'due_at',j.due_at,'army','{"infantry":0,"armor":0,"artillery":0,"spy":0}'::jsonb,
    'from_x',j.from_x,'from_y',j.from_y,'to_x',j.to_x,'to_y',j.to_y) order by j.due_at),'[]') into incoming
    from world_private.jobs j join public.social_handles h on h.user_id=j.owner_id
      join public.profiles p on p.id=j.owner_id where j.target_id=who and j.kind in ('raid','duel') and j.status='outbound';
  return jsonb_build_object('military_version',3,'server_now',now(),'account',jsonb_build_object('player_code',code,'world_id',a.world_id,'x',a.x,'y',a.y,'defense_reserve',a.defense_reserve,
    'credits',a.credits,'supplies',a.supplies,'troops',a.troops,'wounded',a.wounded,'fort_level',a.fort_level,
    'raids',a.raids,'duels',a.duels,'shield_until',a.shield_until,'raid_lock_until',a.raid_lock_until,'wins',a.wins,'losses',a.losses,'properties',a.properties,
    'barracks_level',a.barracks_level,'hospital_level',a.hospital_level,'weapons_level',a.weapons_level,'armor_level',a.armor_level,
    'logistics_level',a.logistics_level,'defense_posture',a.defense_posture,'power',world_private.account_power(a),
    'available_power',round(world_private.army_power(a.troops)*(1+0.04*a.weapons_level+0.04*a.armor_level)),
    'escrow_credits',world_private.escrow(who),'trained_total',a.trained_total,'troops_killed',a.troops_killed,'troops_lost',a.troops_lost,
    'credits_spent',a.credits_spent,'looted_total',a.looted_total,'looted_lost',a.looted_lost),
    'jobs',jobs,'reports',reports,'incoming',incoming,'journal',journal);
end;
$$;

create or replace function public.world_enter()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=auth.uid(); chosen integer; slot integer;
begin
  if who is null or not exists(select 1 from public.profiles where id=who) then raise exception 'Sign in with a player profile first'; end if;
  perform pg_advisory_xact_lock(78241002);
  if not exists(select 1 from world_private.accounts where user_id=who) then
    select w.id into chosen from world_private.worlds w where
      (select count(*) from world_private.accounts a where a.world_id=w.id)<4000 order by w.id limit 1;
    if chosen is null then insert into world_private.worlds default values returning id into chosen; end if;
    -- Pick from free tiles once on enrollment; independent of local save data.
    select n into slot from generate_series(0,9215) n where not exists
      (select 1 from world_private.accounts a where a.world_id=chosen and a.x=n%96 and a.y=n/96)
      order by random() limit 1;
    insert into public.social_handles(user_id) values(who) on conflict do nothing;
    insert into world_private.accounts(user_id,world_id,x,y) values(who,chosen,slot%96,slot/96);
  end if;
  return public.world_snapshot();
end;
$$;

create or replace function public.world_region(target_world integer,min_x integer,min_y integer,max_x integer,max_y integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare rows jsonb; size integer;
begin
  if auth.uid() is null or not exists(select 1 from world_private.accounts where user_id=auth.uid() and world_id=target_world) then
    raise exception 'Enter this world first'; end if;
  if min_x is null or min_y is null or max_x is null or max_y is null or min_x>max_x or min_y>max_y
    or max_x-min_x>48 or max_y-min_y>48 then raise exception 'Zoom in to explore this region'; end if;
  -- Keep the same nearest-first order when dropping the 121st sentinel row.
  select coalesce(jsonb_agg(world_private.estate(a) order by a.user_id=auth.uid() desc,
    power((a.x-(min_x+max_x)/2.0)::numeric,2)+power((a.y-(min_y+max_y)/2.0)::numeric,2),a.x,a.y),'[]'),count(*) into rows,size
    from (select a.* from world_private.accounts a where a.world_id=target_world
      and a.x between greatest(0,min_x) and least(95,max_x) and a.y between greatest(0,min_y) and least(95,max_y)
      and not exists(select 1 from public.social_blocks b where (b.blocker_id=auth.uid() and b.blocked_id=a.user_id)
        or (b.blocker_id=a.user_id and b.blocked_id=auth.uid()))
      order by a.user_id=auth.uid() desc,
        power((a.x-(min_x+max_x)/2.0)::numeric,2)+power((a.y-(min_y+max_y)/2.0)::numeric,2),a.x,a.y limit 121) a;
  return jsonb_build_object('estates',case when size>120 then rows-120 else rows end,'truncated',size>120);
end;
$$;

create or replace function public.world_search(query_text text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare wid integer; q text:=trim(coalesce(query_text,'')); result jsonb;
begin
  select world_id into wid from world_private.accounts where user_id=auth.uid();
  if wid is null then raise exception 'Enter a world first'; end if;
  if length(q)<2 or length(q)>40 then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(world_private.estate(a)),'[]') into result from (
    select a.* from world_private.accounts a join public.profiles p on p.id=a.user_id
      join public.social_handles h on h.user_id=a.user_id where a.world_id=wid
      and (position(lower(q) in lower(p.username))>0 or h.code like upper(q)||'%')
      and not exists(select 1 from public.social_blocks b where (b.blocker_id=auth.uid() and b.blocked_id=a.user_id)
        or (b.blocker_id=a.user_id and b.blocked_id=auth.uid())) order by p.username,a.user_id limit 20) a;
  return result;
end;
$$;

-- Browse real enrolled estates without reading private military balances or saves.
create or replace function public.world_players(page_offset integer default 0,page_size integer default 24)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=auth.uid(); me world_private.accounts%rowtype;
  rows jsonb; size integer; take integer:=least(greatest(coalesce(page_size,24),1),24);
  skip integer:=least(greatest(coalesce(page_offset,0),0),4000);
begin
  select * into me from world_private.accounts where user_id=who;
  if who is null or not found then raise exception 'Enter a world first'; end if;
  select coalesce(jsonb_agg(world_private.estate(a.account) order by a.distance,a.x,a.y),'[]'::jsonb),count(*) into rows,size
  from (
    select a as account,a.x,a.y,power((a.x-me.x)::numeric,2)+power((a.y-me.y)::numeric,2) as distance
    from world_private.accounts a where a.world_id=me.world_id and a.user_id<>who
      and not exists(select 1 from public.social_blocks b where (b.blocker_id=who and b.blocked_id=a.user_id)
        or (b.blocker_id=a.user_id and b.blocked_id=who))
    order by distance,a.x,a.y limit take+1 offset skip
  ) a;
  return jsonb_build_object('estates',case when size>take then rows-take else rows end,'has_more',size>take);
end;
$$;

create or replace function public.world_command(action_name text,payload jsonb,request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=auth.uid(); target uuid; a world_private.accounts%rowtype; d world_private.accounts%rowtype;
  previous world_private.commands%rowtype; army jsonb:='{"infantry":0,"armor":0,"artillery":0,"spy":0}';
  unit text; n integer; cost integer; seconds integer; supply_cost integer; jid uuid; result jsonb;
  k text; total integer; power_a integer; power_d integer; raid_enabled boolean; duel_enabled boolean;
  requested_at timestamptz; stance text; upgrade_key text; quote jsonb; multiplier numeric;
  facility_slots integer; unit_unlock_level integer; recalled world_private.jobs%rowtype;
begin
  if who is null or request_id is null or payload is null or jsonb_typeof(payload)<>'object' or pg_column_size(payload)>4096 then raise exception 'Invalid command'; end if;
  if action_name not in ('train','heal','raid','duel','spy','defense','upgrade','doctrine','settings','appearance','reserve','recall') or action_name is null then raise exception 'Unknown command'; end if;
  if not exists(select 1 from world_private.accounts where user_id=who) then raise exception 'Enter the world first'; end if;
  if action_name in ('raid','duel','spy') then
    select h.user_id into target from public.social_handles h where h.code=upper(trim(payload->>'target_code'));
    if target is null or target=who then raise exception 'Target unavailable'; end if;
  end if;
  perform world_private.process_due(100);
  perform pg_advisory_xact_lock(78241003);
  perform 1 from world_private.accounts where user_id in (who,target) order by user_id for update;
  select * into a from world_private.accounts where user_id=who;
  if not found then raise exception 'Enter the world first'; end if;
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_command.request_id;
  if found then
    if previous.signature<>jsonb_build_object('action',action_name,'payload',payload) then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  requested_at:=(payload->>'requested_at')::timestamptz;
  if requested_at is null or requested_at<now()-interval '1 day' or requested_at>now()+interval '5 minutes' then
    raise exception 'This command expired. Refresh and submit a new command'; end if;
  if exists(select 1 from world_private.jobs j where j.due_at<=now() and j.status<>'completed' and (j.owner_id=who or j.target_id=who or j.owner_id=target or j.target_id=target)) then
    raise exception 'The world is catching up. Try again shortly'; end if;
  perform world_private.regenerate(who); select * into a from world_private.accounts where user_id=who;
  if target is not null then select * into d from world_private.accounts where user_id=target; end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20 then
    raise exception 'Command limit reached. Wait a moment'; end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then
    raise exception 'Daily command limit reached'; end if;
  if action_name='reserve' then
    if jsonb_typeof(payload->'army') is distinct from 'object' then raise exception 'Choose a reserve formation'; end if;
    foreach k in array array['infantry','armor','artillery','spy'] loop
      if coalesce(payload->'army'->>k,'') !~ '^[0-9]{1,4}$' then raise exception 'Invalid reserve count'; end if;
      n:=(payload->'army'->>k)::integer;
      if n>2000 then raise exception 'Reserve count exceeds roster capacity'; end if;
      army:=jsonb_set(army,array[k],to_jsonb(n));
    end loop;
    update world_private.accounts set defense_reserve=army where user_id=who;
  elsif action_name='recall' then
    select * into recalled from world_private.jobs where id=(payload->>'job_id')::uuid and owner_id=who for update;
    if not found or recalled.kind not in ('raid','duel','spy') or recalled.status<>'outbound' or recalled.due_at<=now() then
      raise exception 'Only an outbound mission can be recalled before arrival';
    end if;
    seconds:=greatest(5,least(recalled.travel_seconds,ceil(extract(epoch from now()-recalled.started_at))::integer));
    update world_private.jobs set status='returning',started_at=now(),due_at=now()+make_interval(secs=>seconds) where id=recalled.id;
    insert into world_private.reports(owner_id,job_id,data) values(who,recalled.id,jsonb_build_object('kind',recalled.kind,
      'title','Formation recalled','detail','Withdrawal before contact. Troops are returning; mobilization and supplies remain spent.',
      'outcome','recalled','loot',0,'paid_credits',recalled.paid_credits,'paid_supplies',recalled.paid_supplies));
    jid:=recalled.id;
  elsif action_name in ('train','heal') then
    unit:=payload->>'unit';
    if unit is null or unit not in ('infantry','armor','artillery','spy') then raise exception 'Choose a valid unit'; end if;
    if coalesce(payload->>'count','') !~ '^[0-9]{1,3}$' then raise exception 'Choose a whole troop count'; end if;
    n:=(payload->>'count')::integer;
    if n<1 or n>100 then raise exception 'Batch size must be between 1 and 100'; end if;
    if action_name='train' then
      facility_slots:=2+a.barracks_level/2;
    else
      facility_slots:=1+a.hospital_level/2;
    end if;
    if (select count(*) from world_private.jobs where owner_id=who and kind=action_name and status<>'completed') >= facility_slots then
      raise exception 'All slots in this facility are occupied';
    end if;
    cost:=n*case unit when 'infantry' then 20 when 'armor' then 65 when 'artillery' then 50 else 40 end;
    seconds:=n*case unit when 'infantry' then 4 when 'armor' then 9 when 'artillery' then 7 else 8 end;
    army:=jsonb_set(army,array[unit],to_jsonb(n));
    if action_name='heal' then
      if (a.wounded->>unit)::integer<n then raise exception 'Not enough wounded troops'; end if;
      cost:=ceil(cost*0.4)::integer; seconds:=greatest(3,ceil(seconds*0.5*(1-0.08*(a.hospital_level-1)))::integer);
      update world_private.accounts set wounded=world_private.army_add(wounded,army,-1) where user_id=who;
    else
      total:=world_private.army_count(a.troops)+world_private.army_count(a.wounded)
        +(select coalesce(sum(world_private.army_count(j.army)),0) from world_private.jobs j where j.owner_id=who and j.status<>'completed');
      unit_unlock_level:=case unit when 'armor' then 2 when 'artillery' then 3 when 'spy' then 2 else 1 end;
      if a.barracks_level < unit_unlock_level then
        raise exception 'Upgrade your Barracks to unlock this unit';
      end if;
      if total+n>1000+(a.barracks_level-1)*250 then raise exception 'Roster capacity reached. Upgrade your Barracks'; end if;
      seconds:=greatest(3,ceil(seconds*(1-0.1*(a.barracks_level-1))*(1-0.03*a.logistics_level))::integer);
    end if;
    if a.credits<cost then raise exception 'Not enough military credits'; end if;
    update world_private.accounts set credits=credits-cost,credits_spent=credits_spent+cost where user_id=who;
    insert into world_private.journal(owner_id,kind,credits_delta) values(who,action_name,-cost);
    insert into world_private.jobs(owner_id,kind,due_at,army,unit,count,from_x,from_y,to_x,to_y,paid_credits)
      values(who,action_name,now()+make_interval(secs=>seconds),army,unit,n,a.x,a.y,a.x,a.y,cost) returning id into jid;
  elsif action_name in ('raid','duel','spy') then
    if d.user_id is null or a.world_id<>d.world_id or exists(select 1 from public.social_blocks b where
      (b.blocker_id=who and b.blocked_id=target) or (b.blocker_id=target and b.blocked_id=who)) then raise exception 'Target unavailable'; end if;
    if (select count(*) from world_private.jobs where owner_id=who and kind in ('raid','duel','spy','objective') and status<>'completed')>=3+a.logistics_level/2 then raise exception 'All deployment slots are occupied'; end if;
    if (select count(*) from world_private.jobs where target_id=target and status='outbound' and kind in ('raid','duel','spy'))>=6 then raise exception 'This estate has too many incoming missions. Try again later'; end if;
    if exists(select 1 from world_private.jobs where owner_id=who and target_id=target and kind in ('raid','duel','spy') and status<>'completed') then raise exception 'A mission to this player is already active'; end if;
    if exists(select 1 from world_private.jobs where owner_id=who and target_id=target and kind=action_name and started_at>now()-interval '10 minutes') then raise exception 'This target is on cooldown'; end if;
    if jsonb_typeof(payload->'army') is distinct from 'object' then raise exception 'Choose troops'; end if;
    for k in select unnest(array['infantry','armor','artillery','spy']) loop
      if coalesce(payload->'army'->>k,'') !~ '^[0-9]{1,4}$' then raise exception 'Invalid troop composition'; end if;
      n:=(payload->'army'->>k)::integer;
      if n>(a.troops->>k)::integer then raise exception 'Not enough available troops'; end if;
      army:=jsonb_set(army,array[k],to_jsonb(n));
    end loop;
    total:=world_private.army_count(army);
    if total<1 or total>250 then raise exception 'Deploy between 1 and 250 troops'; end if;
    if not world_private.reserve_allows(a,army) then raise exception 'Formation would breach your home reserve order'; end if;
    if action_name in ('raid','spy') and world_private.allied(who,target) then raise exception 'Alliance members cannot raid or spy on each other'; end if;
    if action_name='spy' then
      if (army->>'spy')::integer<1 or total<>(army->>'spy')::integer then raise exception 'Only operatives can scout'; end if;
    elsif (army->>'spy')::integer<>0 then raise exception 'Operatives cannot join a combat march'; end if;
    if action_name='duel' and not d.duels then raise exception 'This player is not accepting friendly challenges'; end if;
    if action_name='raid' then
      if not a.raids or not d.raids then raise exception 'Both players must enable raids'; end if;
      if a.shield_until>now() or d.shield_until>now() then raise exception 'A protection shield is active'; end if;
      power_a:=world_private.account_power(a); power_d:=world_private.account_power(d);
      if greatest(power_a,power_d)>greatest(100,least(power_a,power_d)*2) then raise exception 'Target is outside your power bracket'; end if;
      update world_private.accounts set raid_lock_until=now()+interval '1 day' where user_id in (who,target);
    end if;
    stance:=coalesce(payload->>'stance','balanced');
    if stance not in ('balanced','assault','cautious') then raise exception 'Unknown attack stance'; end if;
    if action_name='spy' then stance:='balanced'; end if;
    multiplier:=(1+a.weapons_level*0.06)*case stance when 'assault' then 1.15 when 'cautious' then 0.92 else 1 end;
    seconds:=greatest(15,ceil(least(900,greatest(30,ceil(sqrt(power((a.x-d.x)::numeric,2)+power((a.y-d.y)::numeric,2))*6)::integer))*(1-0.04*a.logistics_level))::integer);
    supply_cost:=greatest(5,ceil((ceil(total/3.0)+ceil(seconds/30.0))*(1-0.05*a.logistics_level)
      *case stance when 'assault' then 1.2 when 'cautious' then 0.9 else 1 end
      *case world_private.terrain(d.x,d.y) when 'urban' then 1.1 when 'highlands' then 1.15 else 1 end)::integer);
    cost:=case action_name when 'raid' then 15+(army->>'infantry')::integer*2+(army->>'armor')::integer*6+(army->>'artillery')::integer*4
      when 'spy' then 5+(army->>'spy')::integer*5 else 0 end;
    if a.supplies<supply_cost then raise exception 'Not enough military supplies'; end if;
    if a.credits<cost then raise exception 'Not enough military credits to mobilize'; end if;
    update world_private.accounts set troops=world_private.army_add(troops,army,-1),supplies=supplies-supply_cost,
      credits=credits-cost,credits_spent=credits_spent+cost where user_id=who;
    insert into world_private.journal(owner_id,kind,credits_delta,supplies_delta) values(who,action_name||'_dispatch',-cost,-supply_cost);
    insert into world_private.jobs(owner_id,target_id,kind,due_at,travel_seconds,army,target_name,from_x,from_y,to_x,to_y,stance,attack_multiplier,paid_credits,paid_supplies,combat_version)
      values(who,target,action_name,now()+make_interval(secs=>seconds),seconds,army,
        (select username from public.profiles where id=target),a.x,a.y,d.x,d.y,stance,multiplier,cost,supply_cost,3) returning id into jid;
  elsif action_name in ('defense','upgrade') then
    if exists(select 1 from world_private.jobs where owner_id=who and kind='upgrade' and status<>'completed') then raise exception 'A military development project is already active'; end if;
    upgrade_key:=case when action_name='defense' then 'fort' else payload->>'upgrade_key' end;
    quote:=world_private.upgrade_quote(a,upgrade_key); cost:=(quote->>'credits')::integer; seconds:=(quote->>'seconds')::integer;
    if a.credits<cost then raise exception 'Not enough military credits for this project'; end if;
    update world_private.accounts set credits=credits-cost,credits_spent=credits_spent+cost where user_id=who;
    insert into world_private.journal(owner_id,kind,credits_delta) values(who,'upgrade_'||upgrade_key,-cost);
    insert into world_private.jobs(owner_id,kind,due_at,from_x,from_y,to_x,to_y,upgrade_key,upgrade_level,paid_credits)
      values(who,'upgrade',now()+make_interval(secs=>seconds),a.x,a.y,a.x,a.y,upgrade_key,(quote->>'level')::integer,cost) returning id into jid;
  elsif action_name='doctrine' then
    stance:=payload->>'defense_posture';
    if stance is null or stance not in ('balanced','fortified','counterattack') then raise exception 'Unknown defense posture'; end if;
    update world_private.accounts set defense_posture=stance where user_id=who;
  elsif action_name='settings' then
    if jsonb_typeof(payload->'raids') is distinct from 'boolean' or jsonb_typeof(payload->'duels') is distinct from 'boolean' then raise exception 'Invalid settings'; end if;
    raid_enabled:=(payload->>'raids')::boolean; duel_enabled:=(payload->>'duels')::boolean;
    if not raid_enabled and a.raids and (a.raid_lock_until>now() or exists(select 1 from world_private.jobs where
      kind='raid' and status<>'completed' and (owner_id=who or target_id=who))) then raise exception 'Raids are locked until all missions return and the 24-hour commitment ends'; end if;
    update world_private.accounts set raids=raid_enabled,duels=duel_enabled,
      shield_until=case when raid_enabled and not a.raids then now() else shield_until end,
      raid_lock_until=case when raid_enabled and not a.raids then now()+interval '1 day' else raid_lock_until end where user_id=who;
  else
    if jsonb_typeof(payload->'properties') is distinct from 'array' or jsonb_array_length(payload->'properties')>6 then raise exception 'Choose up to six estate buildings'; end if;
    if a.appearance_at>now()-interval '1 minute' then raise exception 'Estate appearance is on cooldown'; end if;
    if exists(select 1 from jsonb_array_elements_text(payload->'properties') p where length(p)>64 or p !~ '^[a-zA-Z0-9_-]+$') then raise exception 'Invalid building ID'; end if;
    update world_private.accounts set properties=payload->'properties',appearance_at=now() where user_id=who;
  end if;
  result:=jsonb_build_object('job_id',jid);
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,request_id,jsonb_build_object('action',action_name,'payload',payload),result);
  return result;
end;
$$;

-- Only the scheduler/service role can settle the entire queue without authentication.
create or replace function public.world_tick()
returns integer language plpgsql security definer set search_path = '' as $$
declare processed integer;
begin
  processed:=world_private.process_due(200);
  delete from world_private.jobs where status='completed' and due_at<now()-interval '60 days';
  -- Expired network requests cannot replay after their receipt is pruned.
  delete from world_private.commands where created_at<now()-interval '7 days';
  delete from world_private.journal where id in (select id from world_private.journal where created_at<now()-interval '60 days' order by created_at limit 500);
  return processed;
end;
$$;

revoke all on all functions in schema world_private from public,anon,authenticated;
revoke all on function public.world_enter(),public.world_snapshot(),public.world_region(integer,integer,integer,integer,integer),
  public.world_search(text),public.world_players(integer,integer),public.world_command(text,jsonb,uuid),public.world_tick() from public,anon,authenticated;
grant execute on function public.world_enter(),public.world_snapshot(),public.world_region(integer,integer,integer,integer,integer),
  public.world_search(text),public.world_players(integer,integer),public.world_command(text,jsonb,uuid) to authenticated;
grant execute on function public.world_tick() to service_role;
commit;
