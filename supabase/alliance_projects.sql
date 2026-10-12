-- Apply after the updated world_operations.sql. No local wallet or army imports.
begin;
do $$ begin
  if to_regclass('world_private.alliance_members') is null or to_regprocedure('public.world_operations_snapshot()') is null then
    raise exception 'Apply world.sql and world_operations.sql first';
  end if;
  if not exists(select 1 from information_schema.columns where table_schema='world_private' and table_name='accounts' and column_name='trained_total') then
    raise exception 'Update world.sql before installing alliance projects';
  end if;
end $$;

create table if not exists world_private.alliance_projects (
  alliance_id uuid primary key references world_private.alliances(id) on delete cascade,
  level integer not null default 0 check(level between 0 and 3),
  credits integer not null default 0 check(credits>=0), supplies integer not null default 0 check(supplies>=0),
  completes_at timestamptz, completed_at timestamptz
);
create table if not exists world_private.alliance_contributions (
  id bigint generated always as identity primary key,
  alliance_id uuid not null references world_private.alliances(id) on delete cascade,
  owner_id uuid references world_private.accounts(user_id) on delete set null,
  credits integer not null default 0 check(credits between 0 and 250), supplies integer not null default 0 check(supplies between 0 and 50),
  created_at timestamptz not null default now()
);
create index if not exists alliance_contribution_recent on world_private.alliance_contributions(alliance_id,id desc);
create index if not exists alliance_contribution_daily on world_private.alliance_contributions(owner_id,created_at);
create table if not exists world_private.alliance_rallies (
  id uuid primary key default gen_random_uuid(), alliance_id uuid not null references world_private.alliances(id) on delete cascade,
  kind text not null check(kind in ('depot','recon','extraction','escort','sabotage')),
  starts_at timestamptz not null, created_at timestamptz not null default now(), unique(alliance_id,starts_at)
);
create table if not exists world_private.alliance_rsvps (
  rally_id uuid not null references world_private.alliance_rallies(id) on delete cascade,
  owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  primary key(rally_id,owner_id)
);
alter table world_private.alliance_projects enable row level security;
alter table world_private.alliance_contributions enable row level security;
alter table world_private.alliance_rallies enable row level security;
alter table world_private.alliance_rsvps enable row level security;
revoke all on world_private.alliance_projects,world_private.alliance_contributions,world_private.alliance_rallies,world_private.alliance_rsvps from public,anon,authenticated;

create or replace function public.world_alliance_projects_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); m world_private.alliance_members%rowtype; p world_private.alliance_projects%rowtype;
  contributed_credits integer; contributed_supplies integer; ledger jsonb; rallies jsonb; landmark jsonb; trained bigint;
begin
  if who is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(78241003);
  select * into m from world_private.alliance_members where user_id=who;
  if not found then return jsonb_build_object('server_now',now(),'project',null,'ledger','[]'::jsonb,'rallies','[]'::jsonb,'landmark',null); end if;
  insert into world_private.alliance_projects(alliance_id) values(m.alliance_id) on conflict do nothing;
  update world_private.alliance_projects set level=level+1,credits=0,supplies=0,completed_at=completes_at,completes_at=null
    where alliance_id=m.alliance_id and completes_at<=now() and level<3;
  select * into p from world_private.alliance_projects where alliance_id=m.alliance_id;
  select trained_total into trained from world_private.accounts where user_id=who;
  select coalesce(sum(credits),0),coalesce(sum(supplies),0) into contributed_credits,contributed_supplies
    from world_private.alliance_contributions where owner_id=who and created_at>=(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC');
  select coalesce(jsonb_agg(to_jsonb(rows) order by rows.id desc),'[]'::jsonb) into ledger from (
    select c.id,c.credits,c.supplies,c.created_at,coalesce(pr.username,'Former member') as name,h.code
    from world_private.alliance_contributions c left join public.profiles pr on pr.id=c.owner_id
      left join public.social_handles h on h.user_id=c.owner_id where c.alliance_id=m.alliance_id order by c.id desc limit 30
  ) rows;
  delete from world_private.alliance_rallies where alliance_id=m.alliance_id and starts_at<now()-interval '1 day';
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'starts_at',r.starts_at,
    'attending',exists(select 1 from world_private.alliance_rsvps where rally_id=r.id and owner_id=who),
    'attendees',(select count(*) from world_private.alliance_rsvps v join world_private.alliance_members am on am.user_id=v.owner_id
      where v.rally_id=r.id and am.alliance_id=r.alliance_id)) order by r.starts_at),'[]'::jsonb)
    into rallies from world_private.alliance_rallies r where r.alliance_id=m.alliance_id and r.starts_at>now()-interval '14 minutes';
  select jsonb_build_object('name',al.name,'x',least(94,a.x+2),'y',least(94,a.y+1),'level',p.level,'world_id',a.world_id)
    into landmark from world_private.alliance_members leader join world_private.accounts a on a.user_id=leader.user_id
      join world_private.alliances al on al.id=leader.alliance_id where leader.alliance_id=m.alliance_id and leader.role='leader' and p.level>0;
  return jsonb_build_object('server_now',now(),'role',m.role,'project',jsonb_build_object('level',p.level,'credits',p.credits,'supplies',p.supplies,
    'credit_goal',1500*(p.level+1),'supply_goal',300*(p.level+1),'completes_at',p.completes_at,'completed_at',p.completed_at,
    'daily_credits_left',greatest(0,250-contributed_credits),'daily_supplies_left',greatest(0,50-contributed_supplies),
    'eligible',m.joined_at<=now()-interval '1 day' and trained>=20,'eligible_at',m.joined_at+interval '1 day'),
    'ledger',ledger,'rallies',rallies,'landmark',landmark);
end;
$$;

create or replace function public.world_alliance_project_command(action_name text,payload jsonb,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a world_private.accounts%rowtype; m world_private.alliance_members%rowtype;
  p world_private.alliance_projects%rowtype; previous world_private.commands%rowtype;
  signature jsonb:=jsonb_build_object('alliance_project',action_name,'payload',payload); result jsonb:='{}'::jsonb;
  requested_at timestamptz; debit_credits integer:=0; debit_supplies integer:=0; used_credits integer; used_supplies integer;
  rally world_private.alliance_rallies%rowtype; starts timestamptz; delay_minutes integer; rally_kind text;
begin
  if who is null or request_id is null or payload is null or jsonb_typeof(payload)<>'object' or pg_column_size(payload)>2048
    or action_name is null or action_name not in ('contribute','schedule','rsvp') then raise exception 'Invalid project command'; end if;
  requested_at:=(payload->>'requested_at')::timestamptz;
  if requested_at is null or requested_at<now()-interval '1 day' or requested_at>now()+interval '5 minutes' then raise exception 'Command expired'; end if;
  perform world_private.process_due(100);
  perform pg_advisory_xact_lock(78241003);
  select * into a from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the World first'; end if;
  select * into previous from world_private.commands c where owner_id=who and c.request_id=world_alliance_project_command.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then raise exception 'Command limit reached'; end if;
  select * into m from world_private.alliance_members where user_id=who;
  if not found then raise exception 'Join an alliance first'; end if;
  perform world_private.regenerate(who);
  select * into a from world_private.accounts where user_id=who;
  insert into world_private.alliance_projects(alliance_id) values(m.alliance_id) on conflict do nothing;
  update world_private.alliance_projects set level=level+1,credits=0,supplies=0,completed_at=completes_at,completes_at=null
    where alliance_id=m.alliance_id and completes_at<=now() and level<3;
  select * into p from world_private.alliance_projects where alliance_id=m.alliance_id for update;
  if action_name='contribute' then
    if m.joined_at>now()-interval '1 day' or a.trained_total<20 then raise exception 'Contributions unlock after 24 hours of membership and 20 trained troops'; end if;
    if p.level>=3 or p.completes_at is not null then raise exception 'This project is already funded'; end if;
    if coalesce(payload->>'credits','') !~ '^[0-9]{1,3}$' or coalesce(payload->>'supplies','') !~ '^[0-9]{1,2}$' then raise exception 'Invalid contribution'; end if;
    debit_credits:=(payload->>'credits')::integer; debit_supplies:=(payload->>'supplies')::integer;
    if debit_credits+debit_supplies<1 or debit_credits>250 or debit_supplies>50 then raise exception 'Contribution exceeds daily limit'; end if;
    select coalesce(sum(c.credits),0),coalesce(sum(c.supplies),0) into used_credits,used_supplies
      from world_private.alliance_contributions c where owner_id=who and created_at>=(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC');
    if debit_credits+used_credits>250 or debit_supplies+used_supplies>50 then raise exception 'Daily contribution allowance exhausted'; end if;
    if debit_credits>1500*(p.level+1)-p.credits or debit_supplies>300*(p.level+1)-p.supplies then raise exception 'Contribution exceeds remaining project requirements'; end if;
    if a.credits<debit_credits or a.supplies<debit_supplies then raise exception 'Not enough verified military resources'; end if;
    update world_private.accounts set credits=world_private.accounts.credits-debit_credits,supplies=world_private.accounts.supplies-debit_supplies where user_id=who;
    update world_private.alliance_projects set credits=p.credits+debit_credits,supplies=p.supplies+debit_supplies,
      completes_at=case when p.credits+debit_credits>=1500*(p.level+1) and p.supplies+debit_supplies>=300*(p.level+1) then now()+interval '1 hour' else null end where alliance_id=m.alliance_id;
    insert into world_private.alliance_contributions(alliance_id,owner_id,credits,supplies) values(m.alliance_id,who,debit_credits,debit_supplies);
    insert into world_private.journal(owner_id,kind,credits_delta,supplies_delta) values(who,'alliance_contribution',-debit_credits,-debit_supplies);
  elsif action_name='schedule' then
    if m.role not in ('leader','officer') then raise exception 'Officer permission required'; end if;
    rally_kind:=payload->>'kind';
    if rally_kind is null or rally_kind not in ('depot','recon','extraction','escort','sabotage') or coalesce(payload->>'minutes','') not in ('15','30','60') then raise exception 'Invalid rally plan'; end if;
    delay_minutes:=(payload->>'minutes')::integer;
    if (select count(*) from world_private.alliance_rallies where alliance_id=m.alliance_id and starts_at>now()-interval '15 minutes')>=3 then raise exception 'Three rallies are already scheduled'; end if;
    starts:=to_timestamp(ceil(extract(epoch from now()+make_interval(mins=>delay_minutes))/900)*900);
    if exists(select 1 from world_private.alliance_rallies where alliance_id=m.alliance_id and starts_at=starts) then raise exception 'A rally is already scheduled for that operation round'; end if;
    insert into world_private.alliance_rallies(alliance_id,kind,starts_at) values(m.alliance_id,rally_kind,starts) returning * into rally;
    result:=jsonb_build_object('rally_id',rally.id);
  else
    select * into rally from world_private.alliance_rallies where id=(payload->>'id')::uuid and alliance_id=m.alliance_id;
    if not found or rally.starts_at<now()-interval '14 minutes' then raise exception 'Rally unavailable'; end if;
    if payload->'attending'='true'::jsonb then insert into world_private.alliance_rsvps values(rally.id,who) on conflict do nothing;
    elsif payload->'attending'='false'::jsonb then delete from world_private.alliance_rsvps where rally_id=rally.id and owner_id=who;
    else raise exception 'Choose an attendance status'; end if;
  end if;
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,world_alliance_project_command.request_id,signature,result);
  -- Retain recent display history plus all entries needed to enforce today's per-account limit.
  delete from world_private.alliance_contributions c where c.alliance_id=m.alliance_id and c.created_at<now()-interval '2 days'
    and c.id not in (select id from world_private.alliance_contributions where alliance_id=m.alliance_id order by id desc limit 100);
  return result;
end;
$$;
revoke all on function public.world_alliance_projects_snapshot() from public,anon;
revoke all on function public.world_alliance_project_command(text,jsonb,uuid) from public,anon;
grant execute on function public.world_alliance_projects_snapshot(),public.world_alliance_project_command(text,jsonb,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
