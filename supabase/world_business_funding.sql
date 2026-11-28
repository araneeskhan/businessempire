-- Apply after world_field_resupply.sql (needs campaign logistics installed).
--
-- Phase 3 of the core redesign: the World army is FUNDED BY THE BUSINESS.
-- Before this, war credits only came from a flat +10/min server drip and the
-- business supply bonus depended on an uninstalled verified-business schema,
-- so a $30T empire and a $500 empire fielded the same online army.
--
-- The client pays the cash cost from the local business wallet (priced by its
-- Empire HQ level, see src/data/worldFunding.ts) and then calls this command.
-- The server cannot see the local wallet, so the grant is bounded on the
-- server by hard per-command and per-day caps and by the treasury/stockpile
-- ceilings: the worst a tampered client can do is what an honest one can
-- already buy in a day. Retries reuse request_id and return the first result.
begin;

create or replace function public.world_business_funding(payload jsonb, request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  a world_private.accounts;
  previous world_private.commands;
  signature jsonb := jsonb_build_object('action','business_funding','payload',payload);
  result jsonb;
  requested timestamptz;
  want_credits integer;
  want_supplies integer;
  used_credits integer;
  used_supplies integer;
  per_command_credits constant integer := 5000;
  per_command_supplies constant integer := 200;
  daily_credits constant integer := 10000;
  daily_supplies constant integer := 400;
  treasury_cap constant integer := 20000;
  supply_cap constant integer := 500;
begin
  if who is null or request_id is null or jsonb_typeof(payload) is distinct from 'object' or pg_column_size(payload)>4096 then
    raise exception 'Invalid command';
  end if;

  perform world_private.process_due(100);
  perform pg_advisory_xact_lock(78241004);
  select * into a from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the world first'; end if;
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_business_funding.request_id;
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

  if jsonb_typeof(payload->'credits') is distinct from 'number' or jsonb_typeof(payload->'supplies') is distinct from 'number' then
    raise exception 'Invalid funding amount';
  end if;
  want_credits := (payload->>'credits')::numeric::integer;
  want_supplies := (payload->>'supplies')::numeric::integer;
  if want_credits<>(payload->>'credits')::numeric or want_supplies<>(payload->>'supplies')::numeric
    or want_credits<0 or want_supplies<0 or want_credits+want_supplies<=0
    or want_credits>per_command_credits or want_supplies>per_command_supplies then
    raise exception 'Invalid funding amount';
  end if;

  select coalesce(sum(credits_delta),0), coalesce(sum(supplies_delta),0) into used_credits, used_supplies
    from world_private.journal
    where owner_id=who and kind='business_funding' and created_at>=date_trunc('day', now());
  if used_credits+want_credits>daily_credits or used_supplies+want_supplies>daily_supplies then
    raise exception 'Daily business funding limit reached';
  end if;

  perform world_private.settle_campaign_supplies(who,now());
  perform world_private.regenerate_campaign_credits(who,now());
  select * into a from world_private.accounts where user_id=who;
  if a.credits+world_private.escrow(who)+want_credits>treasury_cap then
    raise exception 'The war chest is too full for that much';
  end if;
  if a.supplies+want_supplies>supply_cap then
    raise exception 'The supply depot is too full for that much';
  end if;

  update world_private.accounts set credits=credits+want_credits, supplies=supplies+want_supplies where user_id=who;
  insert into world_private.journal(owner_id,kind,credits_delta,supplies_delta) values(who,'business_funding',want_credits,want_supplies);
  result := jsonb_build_object('job_id',null,'credits',want_credits,'supplies',want_supplies,
    'daily_credits_left',daily_credits-used_credits-want_credits,'daily_supplies_left',daily_supplies-used_supplies-want_supplies);
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,request_id,signature,result);
  return result;
end;
$$;

revoke all on function public.world_business_funding(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.world_business_funding(jsonb,uuid) to authenticated;

-- Advertise the command from the installed campaign snapshot (same pattern as field resupply).
do $capability$
declare definition text;
  snapshot_call constant text := 'result:=public.world_command_snapshot();';
begin
  if to_regprocedure('public.world_campaign_snapshot()') is null
    or to_regprocedure('world_private.settle_campaign_supplies(uuid,timestamp with time zone)') is null
    or to_regprocedure('world_private.regenerate_campaign_credits(uuid,timestamp with time zone)') is null then
    raise exception 'Install campaign logistics before business funding';
  end if;
  definition:=pg_get_functiondef('public.world_campaign_snapshot()'::regprocedure);
  if position('"business_funding":true' in definition)=0 then
    if position(snapshot_call in definition)=0 then raise exception 'Unsupported campaign snapshot'; end if;
    execute replace(definition,snapshot_call,snapshot_call||E'\n  result:=result||\'{"business_funding":true}\'::jsonb;');
  end if;
end;
$capability$;

commit;
