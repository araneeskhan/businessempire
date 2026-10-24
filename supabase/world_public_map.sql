-- Apply after world.sql and world_operations.sql. Fictional coordinates only.
-- Public visibility does not opt a player into raids or expose private balances.
begin;
create or replace function world_private.ensure_estate(who uuid)
returns void language plpgsql set search_path='' as $$
declare chosen integer; slot integer;
begin
  if who is null or not exists(select 1 from public.profiles where id=who) then raise exception 'Player profile required'; end if;
  insert into public.social_handles(user_id) values(who) on conflict do nothing;
  if exists(select 1 from world_private.accounts where user_id=who) then return; end if;
  perform pg_advisory_xact_lock(78241002);
  if exists(select 1 from world_private.accounts where user_id=who) then return; end if;
  select w.id into chosen from world_private.worlds w where
    (select count(*) from world_private.accounts a where a.world_id=w.id)<4000 order by w.id limit 1;
  if chosen is null then insert into world_private.worlds default values returning id into chosen; end if;
  select n into slot from generate_series(0,9215) n where not exists
    (select 1 from world_private.accounts a where a.world_id=chosen and a.x=n%96 and a.y=n/96) order by random() limit 1;
  if slot is null then raise exception 'World has no available coordinates'; end if;
  insert into world_private.accounts(user_id,world_id,x,y) values(who,chosen,slot%96,slot/96);
end $$;

create or replace function world_private.atlas_estate(a world_private.accounts)
returns jsonb language sql stable set search_path='' as $$
  select world_private.estate(a)||jsonb_build_object('properties',coalesce((
    select jsonb_agg(property_id order by property_id) from (
      select key as property_id from jsonb_each(case when jsonb_typeof(g.save_data->'ownedProperties')='object'
        then g.save_data->'ownedProperties' else '{}'::jsonb end)
      where key in ('apartment','office','mall','skyscraper','hotel','casino','airport','space_station','megayacht','private_island','oil_empire','tech_megacorp')
        and value->>'count' ~ '^[1-9][0-9]{0,6}$' order by key limit 6
    ) p),a.properties))
  from (select 1) dummy left join public.game_saves g on g.user_id=a.user_id
$$;

create or replace function public.world_enroll_self()
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a world_private.accounts;
begin
  if who is null then raise exception 'Sign in required'; end if;
  perform world_private.ensure_estate(who);
  select * into a from world_private.accounts where user_id=who;
  return world_private.atlas_estate(a);
end $$;

create or replace function world_private.register_profile_estate()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  begin perform world_private.ensure_estate(new.id);
  exception when others then
    -- Authentication must remain usable; the app retries enrollment on sign-in.
    raise warning 'World enrollment deferred: %',sqlstate;
  end;
  return new;
end $$;
drop trigger if exists profile_world_estate on public.profiles;
create trigger profile_world_estate after insert on public.profiles for each row execute function world_private.register_profile_estate();

create or replace function public.world_backfill_estates(batch_size integer default 500)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item record; made integer:=0; remaining bigint;
begin
  for item in select p.id from public.profiles p where not exists(select 1 from world_private.accounts a where a.user_id=p.id)
    order by p.id limit least(greatest(coalesce(batch_size,500),1),1000) loop
    perform world_private.ensure_estate(item.id); made:=made+1;
  end loop;
  select count(*) into remaining from public.profiles p where not exists(select 1 from world_private.accounts a where a.user_id=p.id);
  return jsonb_build_object('created',made,'remaining',remaining);
end $$;

create or replace function public.world_atlas_region(target_world integer,min_x integer,min_y integer,max_x integer,max_y integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); rows jsonb; size integer;
begin
  if who is null or not exists(select 1 from world_private.accounts where user_id=who) then raise exception 'Enter the world first'; end if;
  if target_world is null or min_x is null or min_y is null or max_x is null or max_y is null or min_x>max_x or min_y>max_y
    or max_x-min_x>48 or max_y-min_y>48 then raise exception 'Zoom in to explore this region'; end if;
  select coalesce(jsonb_agg(world_private.atlas_estate(a) order by a.user_id=who desc,
    power((a.x-(min_x+max_x)/2.0)::numeric,2)+power((a.y-(min_y+max_y)/2.0)::numeric,2),a.x,a.y),'[]'),count(*) into rows,size
  from (select a.* from world_private.accounts a where a.world_id=target_world
    and exists(select 1 from public.social_handles h where h.user_id=a.user_id)
    and a.x between greatest(0,min_x) and least(95,max_x) and a.y between greatest(0,min_y) and least(95,max_y)
    and not exists(select 1 from public.social_blocks b where (b.blocker_id=who and b.blocked_id=a.user_id) or (b.blocker_id=a.user_id and b.blocked_id=who))
    order by a.user_id=who desc,power((a.x-(min_x+max_x)/2.0)::numeric,2)+power((a.y-(min_y+max_y)/2.0)::numeric,2),a.x,a.y limit 121) a;
  return jsonb_build_object('estates',case when size>120 then rows-120 else rows end,'truncated',size>120);
end $$;

-- Keyset pagination makes every realm discoverable without a global marker dump.
create or replace function public.world_atlas_players(after_world integer default 0,after_x integer default -1,after_y integer default -1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); rows jsonb; size integer; last_row jsonb;
begin
  if who is null or not exists(select 1 from world_private.accounts where user_id=who) then raise exception 'Enter the world first'; end if;
  if after_world is null or after_x is null or after_y is null or after_world<0 or after_x not between -1 and 95 or after_y not between -1 and 95 then raise exception 'Invalid atlas cursor'; end if;
  select coalesce(jsonb_agg(world_private.atlas_estate(a) order by a.world_id,a.x,a.y),'[]'),count(*) into rows,size
  from (select a.* from world_private.accounts a where a.user_id<>who and (a.world_id,a.x,a.y)>(after_world,after_x,after_y)
    and exists(select 1 from public.social_handles h where h.user_id=a.user_id)
    and not exists(select 1 from public.social_blocks b where (b.blocker_id=who and b.blocked_id=a.user_id) or (b.blocker_id=a.user_id and b.blocked_id=who))
    order by a.world_id,a.x,a.y limit 25) a;
  if size>24 then rows:=rows-24; end if;
  last_row:=rows->(jsonb_array_length(rows)-1);
  return jsonb_build_object('estates',rows,'has_more',size>24,'scope','global','next_cursor',case when size>24 then
    jsonb_build_object('world_id',last_row->'world_id','x',last_row->'x','y',last_row->'y') else null end);
end $$;

create or replace function public.world_atlas_search(query_text text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); q text:=trim(coalesce(query_text,'')); result jsonb;
begin
  if who is null or not exists(select 1 from world_private.accounts where user_id=who) then raise exception 'Enter the world first'; end if;
  if length(q)<2 or length(q)>40 then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(world_private.atlas_estate(a)),'[]') into result from (
    select a.* from world_private.accounts a join public.profiles p on p.id=a.user_id join public.social_handles h on h.user_id=a.user_id
    left join public.game_saves g on g.user_id=a.user_id
    where (position(lower(q) in lower(p.username))>0 or position(lower(q) in lower(left(g.save_data->>'empireNamee',80)))>0 or h.code like upper(q)||'%')
    and not exists(select 1 from public.social_blocks b where (b.blocker_id=who and b.blocked_id=a.user_id) or (b.blocker_id=a.user_id and b.blocked_id=who))
    order by p.username,a.world_id,a.x,a.y limit 20) a;
  return result;
end $$;

revoke all on function world_private.ensure_estate(uuid),world_private.atlas_estate(world_private.accounts),world_private.register_profile_estate() from public,anon,authenticated;
revoke all on function public.world_enroll_self(),public.world_atlas_region(integer,integer,integer,integer,integer),
  public.world_atlas_players(integer,integer,integer),public.world_atlas_search(text) from public,anon;
grant execute on function public.world_enroll_self(),public.world_atlas_region(integer,integer,integer,integer,integer),
  public.world_atlas_players(integer,integer,integer),public.world_atlas_search(text) to authenticated;
revoke all on function public.world_backfill_estates(integer) from public,anon,authenticated;
grant execute on function public.world_backfill_estates(integer) to service_role;
-- Bounded initial backfill. Operators repeat until remaining=0 for a large account base.
select public.world_backfill_estates(500);
commit;
