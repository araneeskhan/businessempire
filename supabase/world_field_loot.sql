-- Apply after world_campaign_dispatch.sql. Existing missions retain their queued drops and costs.
begin;

do $prerequisites$
begin
  if to_regprocedure('public.world_campaign_snapshot()') is null
    or to_regprocedure('world_private.seed_campaign_sites(integer)') is null
    or to_regprocedure('world_private.world_command(text,jsonb,uuid)') is null
    or to_regprocedure('public.world_army_command(text,jsonb,uuid)') is null
    or to_regprocedure('world_private.prepare_expedition_combat()') is null
    or to_regclass('world_private.army_item_journal') is null then
    raise exception 'Apply world_campaign_dispatch.sql and its prerequisites before world_field_loot.sql';
  end if;
end;
$prerequisites$;

-- Apply the pricing before the existing balance checks and accounting. The
-- command ledger and all existing formation and general checks stay in place.
do $pricing$
declare
  definition text;
  guard constant text := $code$if a.supplies<supply_cost then raise exception 'Not enough military supplies'; end if;$code$;
  free_raid constant text := $code$if action_name='raid' then cost:=0; supply_cost:=0; end if; -- field_loot_free_raid$code$;
  starter_price constant text := 'cost:=case when site.level=1 then 0 else 5+site.level*5 end;';
  free_expedition constant text := 'cost:=0; -- field_loot_free_expedition';
begin
  definition:=pg_get_functiondef('world_private.world_command(text,jsonb,uuid)'::regprocedure);
  if position(free_raid in definition)=0 then
    if position(guard in definition)=0 then raise exception 'Unsupported raid pricing for field dispatch'; end if;
    execute replace(definition,guard,free_raid||E'\n    '||guard);
  end if;
  definition:=pg_get_functiondef('public.world_army_command(text,jsonb,uuid)'::regprocedure);
  if position(free_expedition in definition)=0 then
    if position(starter_price in definition)=0 then raise exception 'Apply world_campaign_dispatch.sql before field dispatch'; end if;
    execute replace(definition,starter_price,free_expedition);
  end if;
end;
$pricing$;

-- One source for server rolls and the odds shown on the map.
create or replace function world_private.field_loot_rules()
returns table(source text, item text, chance integer, per_level integer, quantity integer, per_tier integer)
language sql immutable set search_path='' as $$
  values
    ('mine',   'silver_crate',     12,  6, 1, 0),
    ('mine',   'speed_5m',         30,  0, 1, 0),
    ('mine',   'speed_15m',         4,  4, 1, 0),
    ('camp',   'speed_1m',        100,  0, 1, 1),
    ('camp',   'speed_5m',         25,  5, 1, 0),
    ('camp',   'speed_15m',         4,  4, 1, 0),
    ('camp',   'command_seal',    25,  0, 1, 0),
    ('camp',   'assault_orders',   5,  5, 1, 0),
    ('ruins',  'command_seal',   100,  0, 1, 3),
    ('ruins',  'training_orders',  8,  5, 1, 0),
    ('ruins',  'peace_8h',         6,  3, 1, 0),
    ('ruins',  'peace_24h',        0,  2, 1, 0),
    ('ruins',  'speed_60m',        0,  3, 1, 0),
    ('convoy', 'supply_crate',   100,  0, 1, 0),
    ('convoy', 'credit_crate',     0, 25, 1, 0),
    ('convoy', 'silver_crate',    10,  6, 1, 0),
    ('convoy', 'training_orders', 10,  3, 1, 0),
    ('raid',   'speed_5m',         30,  0, 1, 0),
    ('raid',   'assault_orders',  15,  0, 1, 0),
    ('raid',   'credit_crate',    10,  0, 1, 0);
$$;

create or replace function world_private.roll_field_loot(target_type text, target_level integer)
returns jsonb language sql volatile set search_path='' as $$
  select coalesce(jsonb_object_agg(r.item,r.quantity+coalesce(target_level/nullif(r.per_tier,0),0)),'{}'::jsonb)
  from world_private.field_loot_rules() r
  where r.source=target_type
    and random()*100 < least(100,r.chance+r.per_level*target_level);
$$;

create or replace function world_private.prepare_expedition_field_loot()
returns trigger language plpgsql set search_path='' as $$
begin
  -- The existing combat trigger runs first. Store the roll with the job so
  -- speed-ups, recalls, scheduler retries and disconnects cannot reroll it.
  new.drops:=case when new.mission_outcome='victory'
    then world_private.roll_field_loot(new.site_type,new.level) else '{}'::jsonb end;
  return new;
end;
$$;

drop trigger if exists expedition_field_loot_on_dispatch on world_private.mining_jobs;
create trigger expedition_field_loot_on_dispatch before insert on world_private.mining_jobs
  for each row execute function world_private.prepare_expedition_field_loot();

create table if not exists world_private.raid_field_loot (
  owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  target_id uuid not null references world_private.accounts(user_id) on delete cascade,
  rolled_at timestamptz not null,
  primary key(owner_id,target_id)
);
create index if not exists raid_field_loot_target on world_private.raid_field_loot(target_id);
alter table world_private.raid_field_loot enable row level security;
revoke all on world_private.raid_field_loot from public,anon,authenticated;

create or replace function world_private.settle_raid_field_loot()
returns trigger language plpgsql set search_path='' as $$
declare
  report_id uuid;
  drops jsonb;
  admitted jsonb:='{}';
  contents jsonb;
  reward record;
  amount integer;
  rolled timestamptz:=clock_timestamp();
begin
  if new.target_id is null or world_private.army_count(new.army)=0 then return new; end if;
  -- The military resolver already holds both account locks and has written
  -- the attacker report. Get the private inventory before touching rewards.
  select r.id into report_id from world_private.reports r
    where r.owner_id=new.owner_id and r.job_id=new.id and r.data->>'kind'='raid'
      and r.data->>'perspective'='attacker' and r.data->>'outcome'='victory'
    order by r.created_at desc,r.id desc limit 1;
  if report_id is null then return new; end if;

  select items into contents from world_private.army_inventory where owner_id=new.owner_id for update;
  if not found then return new; end if;

  insert into world_private.raid_field_loot as previous(owner_id,target_id,rolled_at)
    values(new.owner_id,new.target_id,rolled)
    on conflict(owner_id,target_id) do update set rolled_at=excluded.rolled_at
    where previous.rolled_at<=excluded.rolled_at-interval '24 hours';
  if not found then
    update world_private.reports set data=data||'{"field_loot_status":"cooldown"}'::jsonb where id=report_id;
    return new;
  end if;

  drops:=world_private.roll_field_loot('raid',1);
  for reward in select key,value::integer as quantity from jsonb_each_text(drops) loop
    amount:=least(reward.quantity,9999-coalesce((contents->>reward.key)::integer,0));
    if amount>0 then
      contents:=jsonb_set(contents,array[reward.key],to_jsonb(coalesce((contents->>reward.key)::integer,0)+amount));
      admitted:=admitted||jsonb_build_object(reward.key,amount);
      insert into world_private.army_item_journal(owner_id,source_id,item_id,delta)
        values(new.owner_id,new.id,reward.key,amount);
    end if;
  end loop;
  if admitted<>'{}'::jsonb then
    update world_private.army_inventory set items=contents where owner_id=new.owner_id;
  end if;
  update world_private.reports set data=data||jsonb_build_object(
    'field_loot_status',case when drops<>'{}'::jsonb and admitted='{}'::jsonb then 'full' else 'rolled' end,
    'items_delivered',admitted) where id=report_id;
  return new;
end;
$$;

drop trigger if exists raid_field_loot_on_return on world_private.jobs;
create trigger raid_field_loot_on_return after update of status on world_private.jobs
  for each row when (new.kind='raid' and old.status='returning' and new.status='completed')
  execute function world_private.settle_raid_field_loot();

-- Extend the installed snapshot in place, preserving existing capability flags
-- and the activity archive. Reapplying the script leaves the hook in place.
do $snapshot$
declare
  definition text:=pg_get_functiondef('public.world_campaign_snapshot()'::regprocedure);
  anchor constant text:='result:=public.world_command_snapshot();';
  field constant text:=$code$
  result:=result||jsonb_build_object('free_field_dispatch',true,'field_loot',(
    select jsonb_agg(to_jsonb(r) order by r.source,r.chance desc,r.item)
    from world_private.field_loot_rules() r
  ));$code$;
begin
  if position('world_private.field_loot_rules()' in definition)=0 then
    if position(anchor in definition)=0 then raise exception 'Unsupported campaign snapshot for field loot'; end if;
    execute replace(definition,anchor,anchor||field);
  end if;
end;
$snapshot$;

revoke all on function world_private.field_loot_rules(),world_private.roll_field_loot(text,integer),
  world_private.prepare_expedition_field_loot(),world_private.settle_raid_field_loot()
  from public,anon,authenticated;

commit;

