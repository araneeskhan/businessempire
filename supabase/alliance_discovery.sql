-- Apply after world_operations.sql. Additive: preserves alliances and invitations.
begin;
do $$ begin
  if to_regclass('world_private.alliance_members') is null or to_regprocedure('public.world_operations_snapshot()') is null then
    raise exception 'Apply world_operations.sql before alliance discovery';
  end if;
end $$;

create table if not exists world_private.alliance_applications (
  alliance_id uuid not null references world_private.alliances(id) on delete cascade,
  user_id uuid not null references world_private.accounts(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(alliance_id,user_id)
);
create index if not exists alliance_applications_recent on world_private.alliance_applications(alliance_id,created_at);
create index if not exists alliance_applications_by_user on world_private.alliance_applications(user_id,created_at);
alter table world_private.alliance_applications enable row level security;
revoke all on world_private.alliance_applications from public,anon,authenticated;
create or replace function world_private.clear_joined_alliance_applications()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from world_private.alliance_applications where user_id=new.user_id;
  return new;
end $$;
drop trigger if exists clear_joined_alliance_applications on world_private.alliance_members;
create trigger clear_joined_alliance_applications after insert on world_private.alliance_members
  for each row execute function world_private.clear_joined_alliance_applications();
revoke all on function world_private.clear_joined_alliance_applications() from public,anon,authenticated;

create or replace function public.world_alliance_directory(search_term text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a world_private.accounts%rowtype; member world_private.alliance_members%rowtype;
  directory jsonb; requests jsonb; term text:=trim(coalesce(search_term,''));
begin
  if who is null then raise exception 'Sign in first'; end if;
  if char_length(term)>32 then raise exception 'Search is too long'; end if;
  select * into a from world_private.accounts where user_id=who;
  if not found then raise exception 'Enter the World first'; end if;
  select * into member from world_private.alliance_members where user_id=who;
  select coalesce(jsonb_agg(to_jsonb(row_data) order by row_data.name,row_data.id),'[]'::jsonb) into directory from (
    select al.id,al.name,count(m.user_id)::integer as member_count,coalesce(sum(world_private.account_power(ma)),0) as power,
      exists(select 1 from world_private.alliance_applications ap where ap.alliance_id=al.id and ap.user_id=who and ap.created_at>now()-interval '7 days') as applied
    from world_private.alliances al join world_private.alliance_members m on m.alliance_id=al.id join world_private.accounts ma on ma.user_id=m.user_id
    where al.world_id=a.world_id and (term='' or position(lower(term) in lower(al.name))>0)
      and (al.id=member.alliance_id or not exists(select 1 from public.social_blocks b join world_private.alliance_members am on am.alliance_id=al.id
        where (b.blocker_id=am.user_id and b.blocked_id=who) or (b.blocked_id=am.user_id and b.blocker_id=who))
      )
    group by al.id,al.name order by (al.id=member.alliance_id) desc nulls last,al.name,al.id limit 50
  ) row_data;
  select coalesce(jsonb_agg(to_jsonb(row_data) order by row_data.created_at,row_data.code),'[]'::jsonb) into requests from (
    select h.code,p.username as name,ap.created_at from world_private.alliance_applications ap
      join public.social_handles h on h.user_id=ap.user_id join public.profiles p on p.id=ap.user_id
      where member.role in ('leader','officer') and ap.alliance_id=member.alliance_id and ap.created_at>now()-interval '7 days'
      and not exists(select 1 from world_private.alliance_members m where m.user_id=ap.user_id)
      and not exists(select 1 from public.social_blocks b join world_private.alliance_members am on am.alliance_id=member.alliance_id
        where (b.blocker_id=am.user_id and b.blocked_id=ap.user_id) or (b.blocked_id=am.user_id and b.blocker_id=ap.user_id))
      order by ap.created_at,ap.user_id limit 30
  ) row_data;
  return jsonb_build_object('alliances',directory,'requests',requests);
end $$;

create or replace function public.world_alliance_application(action_name text,payload jsonb,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a world_private.accounts%rowtype; member world_private.alliance_members%rowtype;
  previous world_private.commands%rowtype; target uuid; alliance uuid; requested_at timestamptz;
  signature jsonb:=jsonb_build_object('alliance_application',action_name,'payload',payload); result jsonb:='{}'::jsonb;
begin
  if who is null or request_id is null or payload is null or jsonb_typeof(payload)<>'object' or pg_column_size(payload)>2048
    or action_name is null or action_name not in ('apply','cancel','accept','decline') then raise exception 'Invalid application command'; end if;
  requested_at:=(payload->>'requested_at')::timestamptz;
  if requested_at is null or requested_at<now()-interval '1 day' or requested_at>now()+interval '5 minutes' then raise exception 'Command expired'; end if;
  perform pg_advisory_xact_lock(78241003);
  select * into a from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the World first'; end if;
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_alliance_application.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then raise exception 'Command limit reached'; end if;
  select * into member from world_private.alliance_members where user_id=who;
  if action_name in ('apply','cancel') then
    alliance:=(payload->>'alliance_id')::uuid;
    if not exists(select 1 from world_private.alliances where id=alliance and world_id=a.world_id) then raise exception 'Alliance unavailable'; end if;
    if action_name='cancel' then
      delete from world_private.alliance_applications where alliance_id=alliance and user_id=who;
    else
      if member.user_id is not null then raise exception 'Leave your alliance before applying'; end if;
      if (select count(*) from world_private.alliance_members where alliance_id=alliance)>=12 then raise exception 'Alliance is full'; end if;
      if exists(select 1 from public.social_blocks b join world_private.alliance_members m on m.alliance_id=alliance
        where (b.blocker_id=m.user_id and b.blocked_id=who) or (b.blocked_id=m.user_id and b.blocker_id=who)) then raise exception 'Alliance unavailable'; end if;
      delete from world_private.alliance_applications where user_id=who and created_at<=now()-interval '7 days';
      if (select count(*) from world_private.alliance_applications where user_id=who)>=5
        and not exists(select 1 from world_private.alliance_applications where alliance_id=alliance and user_id=who) then raise exception 'You have five pending applications'; end if;
      if (select count(*) from world_private.alliance_applications where alliance_id=alliance and created_at>now()-interval '7 days')>=30
        and not exists(select 1 from world_private.alliance_applications where alliance_id=alliance and user_id=who) then raise exception 'Alliance has too many applications'; end if;
      insert into world_private.alliance_applications(alliance_id,user_id) values(alliance,who) on conflict do nothing;
    end if;
  else
    if member.user_id is null or member.role not in ('leader','officer') then raise exception 'Officer permission required'; end if;
    select h.user_id into target from public.social_handles h where h.code=upper(trim(payload->>'code'));
    if target is null or not exists(select 1 from world_private.alliance_applications where alliance_id=member.alliance_id and user_id=target and created_at>now()-interval '7 days') then raise exception 'Application unavailable'; end if;
    if action_name='accept' then
      perform 1 from world_private.accounts where user_id=target and world_id=a.world_id for update;
      if not found or exists(select 1 from world_private.alliance_members where user_id=target) then raise exception 'Player unavailable'; end if;
      if exists(select 1 from world_private.jobs where owner_id=target and kind='objective' and status<>'completed') then raise exception 'Wait for their reinforcements to return'; end if;
      if (select count(*) from world_private.alliance_members where alliance_id=member.alliance_id)>=12 then raise exception 'Alliance is full'; end if;
      if exists(select 1 from public.social_blocks b join world_private.alliance_members m on m.alliance_id=member.alliance_id
        where (b.blocker_id=m.user_id and b.blocked_id=target) or (b.blocked_id=m.user_id and b.blocker_id=target)) then raise exception 'Player unavailable'; end if;
      insert into world_private.alliance_members(user_id,alliance_id,role) values(target,member.alliance_id,'member');
      delete from world_private.alliance_invites where user_id=target;
      delete from world_private.alliance_applications where user_id=target;
    else
      delete from world_private.alliance_applications where alliance_id=member.alliance_id and user_id=target;
    end if;
  end if;
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,world_alliance_application.request_id,signature,result);
  return result;
end $$;
revoke all on function public.world_alliance_directory(text),public.world_alliance_application(text,jsonb,uuid) from public,anon;
grant execute on function public.world_alliance_directory(text),public.world_alliance_application(text,jsonb,uuid) to authenticated;
commit;
