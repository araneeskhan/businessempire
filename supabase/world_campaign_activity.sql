-- Apply after world_campaign_logistics.sql. Existing formations and receipts are preserved.
begin;

do $prerequisite$
begin
  if to_regprocedure('public.world_campaign_snapshot()') is null
    or to_regprocedure('world_private.expedition_escort(world_private.accounts,jsonb)') is null then
    raise exception 'Install world_campaign_logistics.sql before the campaign activity update';
  end if;
end;
$prerequisite$;

alter table world_private.mining_jobs add column if not exists recalled_at timestamptz;
alter table world_private.mining_jobs add column if not exists recall_progress numeric check (recall_progress between 0 and 1);
create unique index if not exists one_active_expedition_per_site
  on world_private.mining_jobs(mine_id) where status='active' and recalled_at is null;
drop index if exists world_private.one_miner_per_site;
create index if not exists world_mining_receipts_owner on world_private.mining_jobs(owner_id,completed_at desc,id desc)
  where status='completed';
create index if not exists world_reports_recent_battles on world_private.reports(owner_id,created_at desc,id desc)
  where (data->>'kind') not in ('train','heal','upgrade','transport');
create index if not exists world_reports_recent_activity on world_private.reports(owner_id,created_at desc,id desc)
  where (data->>'kind') in ('train','heal','upgrade','transport');

do $compatibility$
declare snapshot_def text; command_def text;
  raw_mission text := $anchor$to_jsonb(j)-'owner_id'-'silver'-'drops'-'delivered_silver'-'delivered_items'-'delivered_general_xp'-'completed_at'$anchor$;
  site_join text := $anchor$left join world_private.mining_jobs j on j.mine_id=m.id and j.status='active'$anchor$;
  site_check text := $anchor$where mine_id=site.id and status='active') then$anchor$;
begin
  snapshot_def:=pg_get_functiondef('public.world_army_snapshot()'::regprocedure);
  if position('campaign_public_mission' in snapshot_def)=0 then
    if position(raw_mission in snapshot_def)=0 or position(site_join in snapshot_def)=0 then
      raise exception 'The expedition snapshot is incompatible with campaign activity';
    end if;
    -- Explicit fields protect outcomes and unexpected future domain fields
    -- across every RPC that goes through the existing Army snapshot.
    snapshot_def:=replace(snapshot_def,raw_mission,$public$jsonb_build_object(
      'id',j.id,'mine_id',j.mine_id,'level',j.level,'army',j.army,'started_at',j.started_at,
      'arrives_at',j.arrives_at,'gathers_at',j.gathers_at,'returns_at',j.returns_at,
      'from_x',j.from_x,'from_y',j.from_y,'to_x',j.to_x,'to_y',j.to_y,
      'site_type',j.site_type,'general_id',j.general_id,'general_rank',j.general_rank,
      'support_escort',j.support_escort,'silver_capacity',j.silver_capacity,
      'recalled_at',j.recalled_at,'recall_progress',j.recall_progress
    ) /* campaign_public_mission */$public$);
    snapshot_def:=replace(snapshot_def,site_join,site_join||' and j.recalled_at is null');
    execute snapshot_def;
  end if;
  command_def:=pg_get_functiondef('public.world_army_command(text,jsonb,uuid)'::regprocedure);
  if position('site.id and status=''active'' and recalled_at is null' in command_def)=0 then
    if position(site_check in command_def)=0 then raise exception 'The expedition dispatch is incompatible with expedition recall'; end if;
    command_def:=replace(command_def,site_check,$guard$where mine_id=site.id and status='active' and recalled_at is null) then$guard$);
    execute command_def;
  end if;
end;
$compatibility$;

create or replace function public.world_recall_expedition(payload jsonb, request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); j world_private.mining_jobs; previous world_private.commands;
  signature jsonb; result jsonb; stamp timestamptz; turn_at timestamptz; progress numeric; seconds integer;
begin
  if who is null or request_id is null or jsonb_typeof(payload) is distinct from 'object' or pg_column_size(payload)>4096
    or coalesce(payload->>'job_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception 'Invalid expedition recall'; end if;
  if not pg_try_advisory_xact_lock(78241001) or not pg_try_advisory_xact_lock(78241003) then
    raise exception 'The world is catching up. Try again shortly'; end if;
  perform world_private.process_due(100);
  perform 1 from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the world first'; end if;
  signature:=jsonb_build_object('action','recall_expedition','payload',payload);
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_recall_expedition.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  stamp:=(payload->>'requested_at')::timestamptz;
  if stamp is null or stamp<now()-interval '1 day' or stamp>now()+interval '5 minutes' then raise exception 'Command expired'; end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then
    raise exception 'Command limit reached'; end if;
  select * into j from world_private.mining_jobs where owner_id=who and id=(payload->>'job_id')::uuid for update;
  turn_at:=clock_timestamp();
  if not found or j.status<>'active' or j.recalled_at is not null or j.arrives_at<=turn_at then
    raise exception 'Only an outbound expedition can be recalled before arrival'; end if;
  progress:=greatest(0,least(1,extract(epoch from turn_at-j.started_at)/greatest(0.001,extract(epoch from j.arrives_at-j.started_at))));
  seconds:=greatest(5,ceil(extract(epoch from turn_at-j.started_at)));
  -- Shorten the trip. Keep the combat and cargo reserved until the scheduled
  -- return, and clear the pending encounter and reward before any settlement.
  update world_private.mining_jobs set recalled_at=turn_at,recall_progress=progress,
    arrives_at=turn_at,gathers_at=turn_at,returns_at=turn_at+make_interval(secs=>seconds),
    silver=0,drops='{}',casualties=null,mission_outcome=null where id=j.id;
  result:=jsonb_build_object('job_id',j.id);
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,request_id,signature,result);
  return result;
end;
$$;

create or replace function public.world_campaign_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; who uuid:=auth.uid(); a world_private.accounts; archive jsonb;
begin
  result:=public.world_command_snapshot();
  if result->'account'='null'::jsonb then return result; end if;
  select * into a from world_private.accounts where user_id=who;
  result:=jsonb_set(result,'{account}',(result->'account')||jsonb_build_object(
    'campaign_version',3,'base_supply_per_hour',120,'business_supply_per_hour',a.business_supplies_per_hour,
    'upkeep_per_hour',a.upkeep_troops*0.12));
  result:=jsonb_set(result,'{jobs}',coalesce((select jsonb_agg(entry||jsonb_build_object('unit',j.unit) order by j.due_at,j.id)
    from jsonb_array_elements(result->'jobs') entry join world_private.jobs j on j.id=(entry->>'id')::uuid and j.owner_id=who),'[]'::jsonb));
  result:=jsonb_set(result,'{mining_receipts}',coalesce((select jsonb_agg(receipt||jsonb_build_object(
    'silver_capacity',j.silver_capacity,'cargo_units_returned',world_private.support_count(j.support_escort),
    'outcome',case when j.recalled_at is not null then 'recalled' else j.mission_outcome end)
    order by j.completed_at desc,j.id desc) from jsonb_array_elements(result->'mining_receipts') receipt
    join world_private.mining_jobs j on j.id=(receipt->>'id')::uuid and j.owner_id=who),'[]'::jsonb));

  -- Training and logistics cannot push battle history out of its own archive.
  with battles as (
    select r.id,r.job_id,r.created_at,r.data from world_private.reports r where r.owner_id=who
      and (r.data->>'kind') not in ('train','heal','upgrade','transport')
      order by r.created_at desc,r.id desc limit 30
  ), services as (
    select r.id,r.job_id,r.created_at,r.data from world_private.reports r where r.owner_id=who
      and (r.data->>'kind') in ('train','heal','upgrade','transport')
      order by r.created_at desc,r.id desc limit 30
  ), expeditions as (
    select j.id,j.id as job_id,j.completed_at as created_at,jsonb_build_object(
      'kind','expedition','title',case when j.recalled_at is not null then 'Expedition recalled'
        when j.mission_outcome='defeat' then 'Expedition failed' else 'Expedition complete' end,
      'detail',case when j.recalled_at is not null then 'The formation turned back before reaching the site.'
        when j.mission_outcome='defeat' then 'Check your hospital and recovery records.' else 'Recovered rewards are in your Army inventory.' end,
      'outcome',case when j.recalled_at is not null then 'recalled' else coalesce(j.mission_outcome,'completed') end,
      'loot',0,'silver_delivered',j.delivered_silver,'items_delivered',j.delivered_items,
      'cargo_units_returned',world_private.support_count(j.support_escort),'army',j.casualties,'wounded',j.delivered_wounded,
      'returned_at',j.completed_at,'returned_army',world_private.army_add(j.army,coalesce(j.casualties,'{}'::jsonb),-1)
    ) as data from world_private.mining_jobs j where j.owner_id=who and j.status='completed' and j.completed_at is not null
      order by j.completed_at desc,j.id desc limit 30
  ), activity as (
    select * from (select * from services union all select * from expeditions) recent
      order by created_at desc,id desc limit 30
  )
  select coalesce(jsonb_agg(data||jsonb_build_object('id',id,'job_id',job_id,'created_at',created_at)
    order by created_at desc,id desc),'[]'::jsonb) into archive
  from (select * from battles union all select * from activity) reports;
  return jsonb_set(result,'{reports}',archive);
end;
$$;
revoke all on function public.world_recall_expedition(jsonb,uuid),public.world_campaign_snapshot() from public,anon,authenticated;
grant execute on function public.world_recall_expedition(jsonb,uuid),public.world_campaign_snapshot() to authenticated;

commit;
