-- Apply after the UPDATED world.sql. Optional extension; never imports local resources.
begin;
do $$ begin
  if to_regprocedure('public.world_snapshot()') is null then raise exception 'Apply world.sql first'; end if;
  if to_regclass('public.social_handles') is null or to_regclass('public.social_friends') is null or to_regclass('public.social_blocks') is null then
    raise exception 'Apply comms.sql and social_hub.sql before World operations';
  end if;
end $$;
create table if not exists world_private.alliances (
  id uuid primary key default gen_random_uuid(), world_id integer not null references world_private.worlds(id),
  name text not null check(char_length(name) between 3 and 32), created_at timestamptz not null default now(),
  unique(world_id,name)
);
create table if not exists world_private.alliance_members (
  user_id uuid primary key references world_private.accounts(user_id) on delete cascade,
  alliance_id uuid not null references world_private.alliances(id) on delete cascade,
  role text not null check(role in ('leader','officer','member')), joined_at timestamptz not null default now()
);
create index if not exists alliance_roster on world_private.alliance_members(alliance_id);
create unique index if not exists alliance_single_leader on world_private.alliance_members(alliance_id) where role='leader';
create table if not exists world_private.alliance_invites (
  alliance_id uuid not null references world_private.alliances(id) on delete cascade,
  user_id uuid not null references world_private.accounts(user_id) on delete cascade,
  expires_at timestamptz not null default now()+interval '1 day', primary key(alliance_id,user_id)
);
create index if not exists alliance_invites_recipient on world_private.alliance_invites(user_id,expires_at);
create table if not exists world_private.alliance_messages (
  id bigint generated always as identity primary key, alliance_id uuid not null references world_private.alliances(id) on delete cascade,
  sender_id uuid references world_private.accounts(user_id) on delete set null, body text not null check(char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists alliance_chat on world_private.alliance_messages(alliance_id,id desc);
create table if not exists world_private.objectives (
  id uuid primary key default gen_random_uuid(), world_id integer not null references world_private.worlds(id),
  round bigint not null, kind text not null check(kind in ('depot','recon','extraction','escort','sabotage')), title text not null,
  required_power integer not null, reward integer not null, ends_at timestamptz not null, unique(world_id,round,kind)
);
create table if not exists world_private.objective_entries (
  job_id uuid primary key references world_private.jobs(id) on delete cascade,
  objective_id uuid not null references world_private.objectives(id) on delete cascade,
  owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  alliance_id uuid references world_private.alliances(id) on delete set null,
  power integer not null, unique(objective_id,owner_id)
);
create index if not exists objectives_expiry on world_private.objectives(world_id,ends_at);
create index if not exists objective_alliance_support on world_private.objective_entries(objective_id,alliance_id);
alter table world_private.objectives drop constraint if exists objectives_kind_check;
alter table world_private.objectives add constraint objectives_kind_check check(kind in ('depot','recon','extraction','escort','sabotage'));
create table if not exists world_private.alliance_reports (
  reporter_id uuid not null references world_private.accounts(user_id) on delete cascade,
  message_id bigint not null references world_private.alliance_messages(id) on delete cascade,
  reason text not null check(reason in ('spam','abuse')), created_at timestamptz not null default now(),
  primary key(reporter_id,message_id)
);
alter table world_private.alliance_reports enable row level security;
revoke all on world_private.alliance_reports from public,anon,authenticated;
alter table world_private.jobs drop constraint if exists jobs_kind_check;
alter table world_private.jobs add constraint jobs_kind_check check(kind in ('train','heal','raid','duel','spy','upgrade','objective'));
alter table world_private.alliances enable row level security;
alter table world_private.alliance_members enable row level security;
alter table world_private.alliance_invites enable row level security;
alter table world_private.alliance_messages enable row level security;
alter table world_private.objectives enable row level security;
alter table world_private.objective_entries enable row level security;
revoke all on world_private.alliances,world_private.alliance_members,world_private.alliance_invites,
  world_private.alliance_messages,world_private.objectives,world_private.objective_entries from public,anon,authenticated;

create or replace function world_private.process_objectives(batch_limit integer default 100)
returns integer language plpgsql set search_path='' as $$
declare j world_private.jobs%rowtype; a world_private.accounts%rowtype; e world_private.objective_entries%rowtype;
  o world_private.objectives%rowtype; n integer:=0; pooled integer; won boolean; casualties jsonb; recovered jsonb; beds integer; reward_credits integer; candidate record;
begin
  if not pg_try_advisory_xact_lock(78241001) then return 0; end if;
  for candidate in select id,owner_id from world_private.jobs where kind='objective' and status<>'completed' and due_at<=now() order by due_at,id limit least(greatest(batch_limit,1),200) loop
    perform 1 from world_private.accounts where user_id=candidate.owner_id for update;
    select * into j from world_private.jobs where id=candidate.id for update;
    if not found or j.status='completed' then continue; end if;
    select * into a from world_private.accounts where user_id=j.owner_id;
    if j.status='returning' then
      update world_private.accounts set troops=world_private.army_add(troops,j.army),credits=credits+j.loot_credits where user_id=j.owner_id;
      insert into world_private.journal(owner_id,kind,credits_delta) values(j.owner_id,'objective_reward',j.loot_credits);
      update world_private.reports set data=data||jsonb_build_object('loot_pending',false,'returned_at',j.due_at,'returned_army',j.army) where owner_id=j.owner_id and job_id=j.id;
      update world_private.jobs set status='completed' where id=j.id;
    else
      select * into e from world_private.objective_entries where job_id=j.id;
      select * into o from world_private.objectives where id=e.objective_id;
      select coalesce(sum(power),0) into pooled from world_private.objective_entries
        where objective_id=e.objective_id and (e.alliance_id is not null and alliance_id=e.alliance_id or owner_id=e.owner_id);
      won:=pooled>=o.required_power;
      casualties:=world_private.army_casualties(j.army,case when o.kind='recon' then 0
        when o.kind='escort' then case when won then 0.02 else 0.10 end
        when o.kind='sabotage' then case when won then 0.06 else 0.16 end
        else case when won then 0.04 else 0.12 end end);
      beds:=100+a.hospital_level*100-world_private.army_count(a.wounded)
        -(select coalesce(sum(world_private.army_count(army)),0) from world_private.jobs where owner_id=j.owner_id and kind='heal' and status<>'completed');
      recovered:=world_private.triage(casualties,greatest(0,beds));
      reward_credits:=case when won then least(o.reward,floor(o.reward*e.power::numeric/greatest(pooled,1))::integer,
        greatest(0,20000-a.credits-world_private.escrow(a.user_id))) else 0 end;
      update world_private.accounts set wounded=world_private.army_add(wounded,recovered),
        troops_lost=troops_lost+world_private.army_count(world_private.army_add(casualties,recovered,-1)) where user_id=j.owner_id;
      update world_private.jobs set status='returning',army=world_private.army_add(j.army,casualties,-1),loot_credits=reward_credits,
        started_at=j.due_at,due_at=j.due_at+interval '30 seconds' where id=j.id;
      insert into world_private.reports(owner_id,job_id,data) values(j.owner_id,j.id,jsonb_build_object('kind','objective','title',o.title,
        'detail',case when won then 'Objective secured. Reward delivers with the returning formation.' else 'Objective not secured. Recover and reinforce before the next operation.' end,
        'outcome',case when won then 'victory' else 'defeat' end,'loot',reward_credits,'loot_pending',true,'army',casualties,
        'wounded',recovered,'killed',world_private.army_add(casualties,recovered,-1),'attack_power',pooled,'defense_power',o.required_power,
        'attack_multiplier',j.attack_multiplier,'paid_supplies',j.paid_supplies));
    end if;
    n:=n+1;
  end loop;
  return n;
end;
$$;

create or replace function public.world_operations_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a world_private.accounts%rowtype; membership world_private.alliance_members%rowtype;
  current_round bigint:=floor(extract(epoch from now())/900)::bigint; result jsonb; objectives jsonb; messages jsonb; roster jsonb; invites jsonb;
begin
  if who is null then raise exception 'Sign in first'; end if;
  perform world_private.process_due(100);
  select * into a from world_private.accounts where user_id=who;
  if not found then raise exception 'Enter the World first'; end if;
  perform world_private.regenerate(who);
  insert into world_private.objectives(world_id,round,kind,title,required_power,reward,ends_at)
    select a.world_id,current_round,kind,title,power,reward,to_timestamp((current_round+1)*900)
      from (values('depot','Supply depot',250,180),('recon','Signals reconnaissance',12,100),('extraction','Civilian extraction',400,260),
        ('escort','Relief convoy escort',300,200),('sabotage','Communications sabotage',180,150)) as defs(kind,title,power,reward)
    on conflict do nothing;
  select * into membership from world_private.alliance_members where user_id=who;
  delete from world_private.objectives where world_id=a.world_id and ends_at<now()-interval '7 days'
    and not exists(select 1 from world_private.objective_entries e join world_private.jobs j on j.id=e.job_id where e.objective_id=world_private.objectives.id and j.status<>'completed');
  delete from world_private.alliance_invites where user_id=who and expires_at<=now();
  select coalesce(jsonb_agg(to_jsonb(o)||jsonb_build_object('enlisted',exists(select 1 from world_private.objective_entries where objective_id=o.id and owner_id=who),
      'support_power',(select coalesce(sum(e.power),0) from world_private.objective_entries e where e.objective_id=o.id and (e.owner_id=who or membership.alliance_id is not null and e.alliance_id=membership.alliance_id)))), '[]') into objectives
    from world_private.objectives o where o.world_id=a.world_id and o.round=current_round;
  select coalesce(jsonb_agg(jsonb_build_object('code',h.code,'name',p.username,'role',m.role)), '[]') into roster
    from world_private.alliance_members m join public.profiles p on p.id=m.user_id join public.social_handles h on h.user_id=m.user_id
    where m.alliance_id=membership.alliance_id;
  select coalesce(jsonb_agg(to_jsonb(chat) order by chat.id), '[]') into messages from (
    select m.id,m.body,m.created_at,p.username as sender,h.code as sender_code from world_private.alliance_messages m left join public.profiles p on p.id=m.sender_id left join public.social_handles h on h.user_id=m.sender_id
    where m.alliance_id=membership.alliance_id and not exists(select 1 from public.social_blocks b
      where b.blocker_id=who and b.blocked_id=m.sender_id or b.blocked_id=who and b.blocker_id=m.sender_id)
    order by m.id desc limit 40) chat;
  select coalesce(jsonb_agg(jsonb_build_object('id',i.alliance_id,'name',al.name)), '[]') into invites
    from world_private.alliance_invites i join world_private.alliances al on al.id=i.alliance_id where i.user_id=who and i.expires_at>now();
  select jsonb_build_object('id',al.id,'name',al.name,'role',membership.role) into result from world_private.alliances al where al.id=membership.alliance_id;
  return jsonb_build_object('version',2,'server_now',now(),'alliance',result,'members',roster,'messages',messages,'invites',invites,'objectives',objectives);
end;
$$;

create or replace function public.world_operations_command(action_name text,payload jsonb,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a world_private.accounts%rowtype; m world_private.alliance_members%rowtype; target uuid; alliance uuid;
  previous world_private.commands%rowtype; o world_private.objectives%rowtype; army jsonb:='{"infantry":0,"armor":0,"artillery":0,"spy":0}';
  unit text; count integer; total integer:=0; supply_cost integer; power integer; job uuid; name text; body text;
  signature jsonb:=jsonb_build_object('extension',action_name,'payload',payload); result jsonb:='{}'; requested_at timestamptz;
begin
  if who is null or request_id is null or payload is null or jsonb_typeof(payload)<>'object' or pg_column_size(payload)>4096
    or action_name is null or action_name not in ('create','invite','join','leave','role','message','report','kick','objective','supply') then raise exception 'Invalid alliance command'; end if;
  requested_at:=(payload->>'requested_at')::timestamptz;
  if requested_at is null or requested_at<now()-interval '1 day' or requested_at>now()+interval '5 minutes' then raise exception 'Command expired'; end if;
  perform world_private.process_due(100);
  -- Common ordered locks serialize membership changes and prevent invite/leave races.
  perform pg_advisory_xact_lock(78241003);
  if action_name='supply' then
    select user_id into target from public.social_handles where code=upper(trim(payload->>'code'));
    if target is null or target=who then raise exception 'Choose another alliance member'; end if;
    perform 1 from world_private.accounts where user_id in (who,target) order by user_id for update;
  end if;
  select * into a from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the World first'; end if;
  select * into previous from world_private.commands c where owner_id=who and c.request_id=world_operations_command.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then raise exception 'Command limit reached'; end if;
  perform world_private.regenerate(who);
  select * into a from world_private.accounts where user_id=who;
  select * into m from world_private.alliance_members where user_id=who;
  if action_name='supply' then
    if m.user_id is null or not world_private.allied(who,target) then raise exception 'Only alliance members can receive supplies'; end if;
    if exists(select 1 from public.social_blocks where blocker_id=who and blocked_id=target or blocker_id=target and blocked_id=who) then raise exception 'Member unavailable'; end if;
    if coalesce(payload->>'count','') !~ '^[0-9]{1,3}$' then raise exception 'Choose a whole supply amount'; end if;
    count:=(payload->>'count')::integer;
    if count<10 or count>100 then raise exception 'Send between 10 and 100 supplies'; end if;
    if exists(select 1 from world_private.journal where owner_id=who and kind='alliance_supply_sent' and created_at>now()-interval '10 minutes') then raise exception 'Supply convoy is on a ten-minute cooldown'; end if;
    perform world_private.regenerate(target);
    if a.supplies<count then raise exception 'Not enough supplies'; end if;
    if not exists(select 1 from world_private.accounts where user_id=target and world_id=a.world_id and supplies+count<=500) then raise exception 'Recipient does not have enough supply storage'; end if;
    update world_private.accounts set supplies=supplies-count where user_id=who;
    update world_private.accounts set supplies=supplies+count where user_id=target;
    insert into world_private.journal(owner_id,kind,supplies_delta) values(who,'alliance_supply_sent',-count),(target,'alliance_supply_received',count);
  elsif action_name='create' then
    if exists(select 1 from world_private.jobs where owner_id=who and kind='objective' and status<>'completed') then raise exception 'Wait for your reinforcements before changing alliances'; end if;
    name:=trim(payload->>'name');
    if m.user_id is not null or name is null or name !~ '^[A-Za-z0-9][A-Za-z0-9 _-]{2,31}$' then raise exception 'Choose a 3-32 character alliance name'; end if;
    if a.credits<500 then raise exception 'Alliance charter costs 500 military credits'; end if;
    insert into world_private.alliances(world_id,name) values(a.world_id,name) returning id into alliance;
    insert into world_private.alliance_members values(who,alliance,'leader',now());
    update world_private.accounts set credits=credits-500,credits_spent=credits_spent+500 where user_id=who;
    insert into world_private.journal(owner_id,kind,credits_delta) values(who,'alliance_charter',-500);
  elsif action_name='invite' then
    if m.user_id is null or m.role not in ('leader','officer') then raise exception 'An officer must invite players'; end if;
    select h.user_id into target from public.social_handles h join world_private.accounts ta on ta.user_id=h.user_id
      where h.code=upper(trim(payload->>'code')) and ta.world_id=a.world_id;
    if target is null or target=who or exists(select 1 from world_private.alliance_members where user_id=target) then raise exception 'Player unavailable'; end if;
    if not exists(select 1 from public.social_friends f where f.member_a=least(who,target) and f.member_b=greatest(who,target) and f.status='accepted') then raise exception 'Add this player as a friend first'; end if;
    if exists(select 1 from public.social_blocks b join world_private.alliance_members am on am.alliance_id=m.alliance_id
      where b.blocker_id=am.user_id and b.blocked_id=target or b.blocked_id=am.user_id and b.blocker_id=target) then raise exception 'Invitation unavailable'; end if;
    if (select count(*) from world_private.alliance_invites where alliance_id=m.alliance_id and expires_at>now())>=12 then raise exception 'Too many pending invitations'; end if;
    insert into world_private.alliance_invites values(m.alliance_id,target,now()+interval '1 day') on conflict(alliance_id,user_id) do update set expires_at=excluded.expires_at;
  elsif action_name='join' then
    if exists(select 1 from world_private.jobs where owner_id=who and kind='objective' and status<>'completed') then raise exception 'Wait for your reinforcements before changing alliances'; end if;
    alliance:=(payload->>'id')::uuid;
    if m.user_id is not null or not exists(select 1 from world_private.alliance_invites where alliance_id=alliance and user_id=who and expires_at>now()) then raise exception 'Invitation expired'; end if;
    if not exists(select 1 from world_private.alliances where id=alliance and world_id=a.world_id) then raise exception 'Alliance unavailable'; end if;
    if (select count(*) from world_private.alliance_members where alliance_id=alliance)>=12 then raise exception 'Alliance is full'; end if;
    if exists(select 1 from public.social_blocks b join world_private.alliance_members am on am.alliance_id=alliance
      where b.blocker_id=am.user_id and b.blocked_id=who or b.blocked_id=am.user_id and b.blocker_id=who) then raise exception 'Alliance unavailable'; end if;
    insert into world_private.alliance_members values(who,alliance,'member',now());
    delete from world_private.alliance_invites where user_id=who;
  elsif action_name='leave' then
    if m.user_id is null then raise exception 'No alliance to leave'; end if;
    if exists(select 1 from world_private.jobs where owner_id=who and kind='objective' and status<>'completed') then raise exception 'Wait for your reinforcements to return'; end if;
    if m.role='leader' and (select count(*) from world_private.alliance_members where alliance_id=m.alliance_id)>1 then raise exception 'Transfer leadership before leaving'; end if;
    delete from world_private.alliance_members where user_id=who;
    if m.role='leader' then delete from world_private.alliances where id=m.alliance_id; end if;
  elsif action_name='role' then
    if m.role is distinct from 'leader' then raise exception 'Only the leader can change roles'; end if;
    select user_id into target from public.social_handles where code=upper(trim(payload->>'code'));
    if target is null or target=who or not exists(select 1 from world_private.alliance_members where user_id=target and alliance_id=m.alliance_id) then raise exception 'Member unavailable'; end if;
    if payload->>'role' not in ('leader','officer','member') or payload->>'role' is null then raise exception 'Invalid role'; end if;
    if payload->>'role'='officer' and (select count(*) from world_private.alliance_members where alliance_id=m.alliance_id and role='officer')>=3 then raise exception 'Officer capacity reached'; end if;
    if payload->>'role'='leader' then update world_private.alliance_members set role='member' where user_id=who; end if;
    update world_private.alliance_members set role=payload->>'role' where user_id=target;
  elsif action_name='report' then
    if m.user_id is null or not exists(select 1 from world_private.alliance_messages where id=(payload->>'message_id')::bigint and alliance_id=m.alliance_id)
      or payload->>'reason' is null or payload->>'reason' not in ('spam','abuse') then raise exception 'Report unavailable'; end if;
    insert into world_private.alliance_reports(reporter_id,message_id,reason) values(who,(payload->>'message_id')::bigint,payload->>'reason') on conflict do nothing;
  elsif action_name='kick' then
    if m.user_id is null or m.role not in ('leader','officer') then raise exception 'Officer permission required'; end if;
    select h.user_id into target from public.social_handles h join world_private.alliance_members am on am.user_id=h.user_id
      where h.code=upper(trim(payload->>'code')) and am.alliance_id=m.alliance_id and am.role='member';
    if target is null or target=who then raise exception 'Member unavailable'; end if;
    if exists(select 1 from world_private.jobs where owner_id=target and kind='objective' and status<>'completed') then raise exception 'Committed reinforcements must return first'; end if;
    delete from world_private.alliance_members where user_id=target;
  elsif action_name='message' then
    body:=trim(payload->>'body');
    if m.user_id is null or body is null or char_length(body) not between 1 and 500 then raise exception 'Message must be 1-500 characters'; end if;
    if exists(select 1 from world_private.alliance_messages where sender_id=who and created_at>now()-interval '3 seconds') then raise exception 'Wait before sending another message'; end if;
    insert into world_private.alliance_messages(alliance_id,sender_id,body) values(m.alliance_id,who,body);
    delete from world_private.alliance_messages where alliance_id=m.alliance_id and id not in (select id from world_private.alliance_messages where alliance_id=m.alliance_id order by id desc limit 200);
  elsif action_name='objective' then
    select * into o from world_private.objectives where id=(payload->>'id')::uuid and world_id=a.world_id;
    if not found or o.ends_at<now()+interval '1 minute' then raise exception 'Objective enrollment closed'; end if;
    if exists(select 1 from world_private.objective_entries where objective_id=o.id and owner_id=who) then raise exception 'Already enlisted in this objective'; end if;
    if exists(select 1 from world_private.jobs where owner_id=who and status<>'completed' and due_at<=now()) then raise exception 'World catching up; retry shortly'; end if;
    if (select count(*) from world_private.jobs where owner_id=who and kind in ('raid','duel','spy','objective') and status<>'completed')>=3+a.logistics_level/2 then raise exception 'Deployment slots full'; end if;
    if payload->'army' is null or jsonb_typeof(payload->'army')<>'object' then raise exception 'Choose a formation'; end if;
    foreach unit in array array['infantry','armor','artillery','spy'] loop
      if coalesce(payload->'army'->>unit,'') !~ '^[0-9]{1,3}$' then raise exception 'Invalid formation'; end if;
      count:=(payload->'army'->>unit)::integer;
      if count>(a.troops->>unit)::integer then raise exception 'Not enough ready troops'; end if;
      total:=total+count; army:=jsonb_set(army,array[unit],to_jsonb(count));
    end loop;
    if total<1 or total>250 then raise exception 'Formation must contain 1-250 troops'; end if;
    if not world_private.reserve_allows(a,army) then raise exception 'Formation would breach your home reserve order'; end if;
    if o.kind='recon' then
      if total<>(army->>'spy')::integer then raise exception 'Reconnaissance requires operatives only'; end if;
      power:=total*3;
    elsif o.kind='sabotage' then
      if (army->>'spy')::integer<1 or (army->>'infantry')::integer<1 or (army->>'armor')::integer>0 or (army->>'artillery')::integer>0 then
        raise exception 'Sabotage requires infantry and operatives only'; end if;
      power:=(army->>'spy')::integer*8+(army->>'infantry')::integer*2;
    elsif o.kind='escort' then
      if (army->>'infantry')::integer<1 or (army->>'spy')::integer>0 then raise exception 'Escort requires infantry and frontline support'; end if;
      power:=floor(((army->>'infantry')::integer*5+(army->>'armor')::integer*10+(army->>'artillery')::integer*2)*(1+0.05*a.logistics_level));
    else
      if (army->>'spy')::integer<>0 then raise exception 'Combat objectives require frontline troops'; end if;
      power:=floor(world_private.army_power(army)*(1+0.06*a.weapons_level));
    end if;
    if power<3 then raise exception 'Formation must contribute useful operational power'; end if;
    supply_cost:=greatest(5,ceil(total*(1-0.05*a.logistics_level))::integer);
    if a.supplies<supply_cost then raise exception 'Insufficient supplies'; end if;
    update world_private.accounts set troops=world_private.army_add(troops,army,-1),supplies=supplies-supply_cost where user_id=who;
    insert into world_private.jobs(owner_id,kind,due_at,army,from_x,from_y,to_x,to_y,target_name,paid_supplies,attack_multiplier)
      values(who,'objective',o.ends_at,army,a.x,a.y,a.x,a.y,o.title,supply_cost,
        case when o.kind in ('recon','sabotage') then 1 when o.kind='escort' then 1+0.05*a.logistics_level else 1+0.06*a.weapons_level end) returning id into job;
    insert into world_private.objective_entries values(job,o.id,who,m.alliance_id,power);
    insert into world_private.journal(owner_id,kind,supplies_delta) values(who,'objective_dispatch',-supply_cost);
    result:=jsonb_build_object('job_id',job);
  end if;
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,world_operations_command.request_id,signature,result);
  return result;
end;
$$;
create or replace function world_private.succeed_alliance_leader()
returns trigger language plpgsql security definer set search_path='' as $$
declare successor uuid;
begin
  if old.role='leader' and exists(select 1 from world_private.alliances where id=old.alliance_id) then
    select user_id into successor from world_private.alliance_members where alliance_id=old.alliance_id
      order by case role when 'officer' then 0 else 1 end,joined_at,user_id limit 1;
    if successor is null then delete from world_private.alliances where id=old.alliance_id;
    else update world_private.alliance_members set role='leader' where user_id=successor; end if;
  end if;
  return old;
end;
$$;
drop trigger if exists alliance_leader_deleted on world_private.alliance_members;
create trigger alliance_leader_deleted after delete on world_private.alliance_members for each row execute function world_private.succeed_alliance_leader();
revoke all on function world_private.succeed_alliance_leader() from public,anon,authenticated;
revoke all on function world_private.process_objectives(integer) from public,anon,authenticated;
revoke all on function public.world_operations_snapshot() from public,anon;
revoke all on function public.world_operations_command(text,jsonb,uuid) from public,anon;
grant execute on function public.world_operations_snapshot(),public.world_operations_command(text,jsonb,uuid) to authenticated;
commit;
