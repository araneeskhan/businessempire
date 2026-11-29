-- Apply after world_business_funding.sql (needs campaign logistics installed).
--
-- Phase C, step 1 of the one-army plan: troops trained in the home Barracks
-- can be SENT to the player's World army.
--
-- The home army lives on the phone, so the server cannot see it. The client
-- removes the troops from the home army first, then calls this command; a
-- refused command puts them back. Exactly like world_business_funding, the
-- grant is therefore bounded on the server by hard per-command and per-day
-- unit caps, by the unit's own Barracks unlock and by the World roster
-- capacity: the worst a tampered client can do is what an honest one can
-- already send in a day. Retries reuse request_id and return the first result.
--
-- Constants are mirrored by src/data/worldTransfer.ts and asserted equal by
-- worldTransfer.test.ts.
begin;

create table if not exists world_private.home_transfers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  troops jsonb not null,
  units integer not null check (units > 0),
  created_at timestamptz not null default now()
);
create index if not exists world_home_transfers_owner_time on world_private.home_transfers(owner_id, created_at desc);
alter table world_private.home_transfers enable row level security;

create or replace function public.world_home_transfer(payload jsonb, request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  a world_private.accounts;
  previous world_private.commands;
  signature jsonb := jsonb_build_object('action','home_transfer','payload',payload);
  result jsonb;
  requested timestamptz;
  sent jsonb := '{}'::jsonb;
  k text;
  v jsonb;
  n integer;
  want integer := 0;
  used integer;
  held integer;
  unit_barracks integer;
  per_command_units constant integer := 200;
  daily_units constant integer := 600;
begin
  if who is null or request_id is null or jsonb_typeof(payload) is distinct from 'object' or pg_column_size(payload)>4096 then
    raise exception 'Invalid command';
  end if;

  perform world_private.process_due(100);
  perform pg_advisory_xact_lock(78241005);
  select * into a from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the world first'; end if;
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_home_transfer.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;

  requested := (payload->>'requested_at')::timestamptz;
  if requested is null or requested<now()-interval '1 day' or requested>now()+interval '5 minutes' then
    raise exception 'Command expired. Refresh and retry';
  end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then
    raise exception 'Command limit reached';
  end if;

  if jsonb_typeof(payload->'troops') is distinct from 'object' then raise exception 'Choose troops to send'; end if;
  for k, v in select * from jsonb_each(payload->'troops') loop
    select u.barracks into unit_barracks from world_private.campaign_unit_costs() u where u.unit=k;
    if not found then raise exception 'Unknown unit'; end if;
    if jsonb_typeof(v) is distinct from 'number' then raise exception 'Invalid troop count'; end if;
    n := (v#>>'{}')::numeric::integer;
    if n<>(v#>>'{}')::numeric or n<0 or n>per_command_units then raise exception 'Invalid troop count'; end if;
    if n=0 then continue; end if;
    if a.barracks_level<unit_barracks then raise exception 'Upgrade your World Barracks to receive this unit'; end if;
    sent := sent||jsonb_build_object(k,n);
    want := want+n;
  end loop;
  if want<=0 then raise exception 'Choose troops to send'; end if;
  if want>per_command_units then raise exception 'Too many troops in one transfer'; end if;

  select coalesce(sum(units),0) into used from world_private.home_transfers
    where owner_id=who and created_at>=date_trunc('day', now());
  if used+want>daily_units then raise exception 'Daily troop transfer limit reached'; end if;

  -- The same roster ceiling World training enforces.
  held := world_private.army_count(a.troops)+world_private.army_count(a.wounded)
    +(select coalesce(sum(world_private.army_count(j.army)),0) from world_private.jobs j where j.owner_id=who and j.status<>'completed')
    +(select coalesce(sum(world_private.army_count(j.army)),0) from world_private.mining_jobs j where j.owner_id=who and j.status='active');
  if held+want>3000+(a.barracks_level-1)*500 then raise exception 'Roster capacity reached'; end if;

  update world_private.accounts set troops=world_private.army_add(troops,sent) where user_id=who;
  insert into world_private.home_transfers(owner_id,troops,units) values(who,sent,want);
  result := jsonb_build_object('job_id',null,'troops',sent,'units',want,'daily_units_left',daily_units-used-want);
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,request_id,signature,result);
  return result;
end;
$$;

revoke all on function public.world_home_transfer(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.world_home_transfer(jsonb,uuid) to authenticated;

-- Advertise the command from the installed campaign snapshot (same pattern as business funding).
do $capability$
declare definition text;
  snapshot_call constant text := 'result:=public.world_command_snapshot();';
begin
  if to_regprocedure('public.world_campaign_snapshot()') is null
    or to_regprocedure('world_private.campaign_unit_costs()') is null then
    raise exception 'Install campaign logistics before home troop transfers';
  end if;
  definition:=pg_get_functiondef('public.world_campaign_snapshot()'::regprocedure);
  if position('"home_transfer":true' in definition)=0 then
    if position(snapshot_call in definition)=0 then raise exception 'Unsupported campaign snapshot'; end if;
    execute replace(definition,snapshot_call,snapshot_call||E'\n  result:=result||\'{"home_transfer":true}\'::jsonb;');
  end if;
end;
$capability$;

commit;
