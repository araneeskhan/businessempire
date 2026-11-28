-- Install after the campaign logistics and activity updates.
-- Combat can be launched with an empty supply stockpile. Scouting, logistics
-- and higher-tier expeditions keep their existing travel costs.
begin;

do $dispatch$
declare
  definition text;
  raid_guard constant text := $sql$if a.supplies<supply_cost then raise exception 'Not enough military supplies'; end if;$sql$;
  scout_price constant text := $sql$if action_name in ('raid','duel') then supply_cost:=0; end if;$sql$;
  expedition_price constant text := 'cost:=5+site.level*5;';
  free_expedition_price constant text := 'cost:=case when site.level=1 then 0 else 5+site.level*5 end;';
  snapshot_call constant text := 'result:=public.world_command_snapshot();';
begin
  if to_regprocedure('public.world_campaign_snapshot()') is null
    or to_regprocedure('world_private.world_command(text,jsonb,uuid)') is null then
    raise exception 'Install campaign logistics before campaign dispatch';
  end if;

  definition:=pg_get_functiondef('world_private.world_command(text,jsonb,uuid)'::regprocedure);
  if position(scout_price in definition)=0 then
    if position(raid_guard in definition)=0 then raise exception 'Unsupported combat supply check'; end if;
    execute replace(definition,raid_guard,scout_price||E'\n    '||raid_guard);
  end if;

  definition:=pg_get_functiondef('public.world_army_command(text,jsonb,uuid)'::regprocedure);
  if position(free_expedition_price in definition)=0 and position('field_loot_free_expedition' in definition)=0 then
    if position(expedition_price in definition)=0 then raise exception 'Unsupported expedition supply calculation'; end if;
    execute replace(definition,expedition_price,free_expedition_price);
  end if;

  definition:=pg_get_functiondef('public.world_campaign_snapshot()'::regprocedure);
  if position('"open_campaign_dispatch":true' in definition)=0 then
    if position(snapshot_call in definition)=0 then raise exception 'Unsupported campaign snapshot'; end if;
    execute replace(definition,snapshot_call,snapshot_call||E'\n  result:=result||\'{"open_campaign_dispatch":true}\'::jsonb;');
  end if;
end;
$dispatch$;

create or replace function world_private.seed_campaign_sites(target_world integer)
returns void language sql set search_path='' as $$
  insert into world_private.silver_mines(world_id,x,y,site_type,level)
    select target_world,2.5+x*12,3.5+y*12,
      (array['mine','camp','ruins','convoy'])[1+mod(x+y,4)],
      case when mod(x+y*2,3)=0 then 1 else 2+mod(x*3+y,4) end
    from generate_series(0,7) x cross join generate_series(0,7) y
    on conflict(world_id,x,y) do nothing;
$$;

create or replace function world_private.seed_campaign_sites_for_world()
returns trigger language plpgsql set search_path='' as $$
begin
  perform world_private.seed_campaign_sites(new.id);
  return new;
end;
$$;

select world_private.seed_campaign_sites(id) from world_private.worlds;
drop trigger if exists seed_campaign_sites on world_private.worlds;
create trigger seed_campaign_sites after insert on world_private.worlds
  for each row execute function world_private.seed_campaign_sites_for_world();

revoke all on function world_private.seed_campaign_sites(integer),world_private.seed_campaign_sites_for_world()
  from public,anon,authenticated;

commit;
