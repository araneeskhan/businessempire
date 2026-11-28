-- Apply after world_campaign_logistics.sql and any installed campaign snapshot updates.
-- Recover a supply-starved roster using war credits, without changing upkeep or production.
begin;

create or replace function public.world_field_resupply(payload jsonb, request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  a world_private.accounts;
  previous world_private.commands;
  signature jsonb := jsonb_build_object('action','field_resupply','payload',payload);
  result jsonb := jsonb_build_object('job_id',null);
  requested timestamptz;
  cost constant integer := 1000;
  quantity constant integer := 50;
begin
  if who is null or request_id is null or jsonb_typeof(payload) is distinct from 'object' or pg_column_size(payload)>4096 then
    raise exception 'Invalid command';
  end if;

  perform world_private.process_due(100);
  perform pg_advisory_xact_lock(78241003);
  select * into a from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the world first'; end if;
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_field_resupply.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;

  requested := (payload->>'requested_at')::timestamptz;
  if requested is null or requested<now()-interval '1 day' or requested>now()+interval '5 minutes' then
    raise exception 'Command expired. Refresh and retry';
  end if;
  if exists(select 1 from world_private.jobs where status<>'completed' and due_at<=now() and (owner_id=who or target_id=who))
    or exists(select 1 from world_private.mining_jobs where owner_id=who and status='active' and returns_at<=now()) then
    raise exception 'The world is catching up. Try again shortly';
  end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then
    raise exception 'Command limit reached';
  end if;

  perform world_private.settle_campaign_supplies(who,now());
  perform world_private.regenerate_campaign_credits(who,now());
  select * into a from world_private.accounts where user_id=who;
  if a.supplies>=quantity or 120+a.business_supplies_per_hour-a.upkeep_troops*0.12>0 then
    raise exception 'Field resupply is available when upkeep stalls a low stockpile';
  end if;
  if a.credits<cost then raise exception 'Not enough war credits'; end if;

  update world_private.accounts set credits=credits-cost, credits_spent=credits_spent+cost, supplies=supplies+quantity where user_id=who;
  insert into world_private.journal(owner_id,kind,credits_delta,supplies_delta) values(who,'field_resupply',-cost,quantity);
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,request_id,signature,result);
  return result;
end;
$$;

revoke all on function public.world_field_resupply(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.world_field_resupply(jsonb,uuid) to authenticated;

-- Advertise the command from the installed campaign snapshot, retaining its existing report and job fields.
do $capability$
declare definition text;
  snapshot_call constant text := 'result:=public.world_command_snapshot();';
begin
  if to_regprocedure('public.world_campaign_snapshot()') is null
    or to_regprocedure('world_private.settle_campaign_supplies(uuid,timestamp with time zone)') is null
    or to_regprocedure('world_private.regenerate_campaign_credits(uuid,timestamp with time zone)') is null then
    raise exception 'Install campaign logistics before field resupply';
  end if;
  definition:=pg_get_functiondef('public.world_campaign_snapshot()'::regprocedure);
  if position('"field_resupply":true' in definition)=0 then
    if position(snapshot_call in definition)=0 then raise exception 'Unsupported campaign snapshot'; end if;
    execute replace(definition,snapshot_call,snapshot_call||E'\n  result:=result||\'{"field_resupply":true}\'::jsonb;');
  end if;
end;
$capability$;

commit;
