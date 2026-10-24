-- STAGING ONLY. Requires authority, economy and the complete generated catalog.
-- Policy explicitly chosen by the owner: accept the full existing cloud save once.
-- This is an administrative grant, not evidence that historical balances were earned.
begin;
create table if not exists business_private.legacy_adoptions (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  receipt_id uuid not null unique, source_save_revision bigint not null,
  policy text not null check(policy='full_cloud_one_time_v1'),
  full_save jsonb not null, captured_at timestamptz not null default now(),
  result jsonb not null
);
alter table business_private.legacy_adoptions enable row level security;
revoke all on business_private.legacy_adoptions from public,anon,authenticated;

create or replace function business_private.legacy_money(value text)
returns numeric language plpgsql immutable set search_path='' as $$
declare n numeric;
begin
  if value is null or length(value)>330 or value !~ '^[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]{1,4})?$' then raise exception 'Unsupported legacy monetary value'; end if;
  n:=value::numeric;
  if n<0 or n>1e300 or scale(n)>18 then raise exception 'Legacy monetary value needs attention; it was not clamped'; end if;
  return n;
end $$;

create or replace function public.business_grandfather_cloud(target_owner uuid,migration_receipt uuid,expected_save_revision bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare source public.game_saves; previous business_private.legacy_adoptions; frozen jsonb; manifest jsonb;
  assets jsonb:='[]'::jsonb; item record; category text; owned jsonb; q integer; lvl integer;
  c business_private.catalog; entry jsonb; result jsonb; balance numeric; next_price numeric; upgrade_price numeric;
  reason text;
begin
  if target_owner is null or migration_receipt is null or expected_save_revision is null or expected_save_revision<0 then raise exception 'Migration identity and revision required'; end if;
  -- Same ordering as ordinary cloud commits and the existing baseline approval.
  select * into source from public.game_saves where user_id=target_owner for update;
  if not found then raise exception 'No source cloud save'; end if;
  select * into previous from business_private.legacy_adoptions where owner_id=target_owner;
  if found then
    if previous.receipt_id<>migration_receipt or previous.source_save_revision<>expected_save_revision then
      raise exception 'This player already has a frozen one-time adoption';
    end if;
    return previous.result;
  end if;
  if source.save_revision<>expected_save_revision then raise exception 'Source cloud save changed; retry with the current revision'; end if;
  frozen:=source.save_data;
  -- A validation failure keeps the entire original save, but grants nothing partially.
  begin
    if jsonb_typeof(frozen) is distinct from 'object' then raise exception 'Legacy save must be an object'; end if;
    balance:=business_private.legacy_money(frozen->>'money');
    foreach category in array array['property','fleet'] loop
      owned:=coalesce(frozen->case when category='property' then 'ownedProperties' else 'ownedFleets' end,'{}'::jsonb);
      if jsonb_typeof(owned) is distinct from 'object' then raise exception 'Legacy ownership needs attention'; end if;
      for item in select key,value from jsonb_each(owned) loop
        if jsonb_typeof(item.value) is distinct from 'object' or coalesce(item.value->>'count','') !~ '^[0-9]{1,7}$' then raise exception 'Legacy asset quantity needs attention'; end if;
        q:=(item.value->>'count')::integer;
        if q=0 then continue; end if;
        if coalesce(item.value->>case when category='property' then 'upgradeLevel' else 'level' end,'0') !~ '^[0-9]{1,5}$' then raise exception 'Legacy asset level needs attention'; end if;
        lvl:=coalesce(item.value->>case when category='property' then 'upgradeLevel' else 'level' end,'0')::integer;
        select * into c from business_private.catalog where kind=category and asset_id=item.key;
        if not found or q>c.max_quantity or lvl>c.max_level then raise exception 'Legacy asset is unknown or outside supported limits; no assets were dropped'; end if;
        assets:=assets||jsonb_build_array(jsonb_build_object('kind',category,'asset_id',item.key,'quantity',q,'level',lvl));
      end loop;
    end loop;
    -- Pending work, routes and all other systems stay in the archive. Do not
    -- drop a paid in-flight order or pretend its conversion is implemented.
    if coalesce(frozen->'pendingPropertyPurchases','{}'::jsonb)<>'{}'::jsonb
      or coalesce(frozen->'propertyUpgrades','{}'::jsonb)<>'{}'::jsonb
      or coalesce(frozen->'propertyRefurbishments','{}'::jsonb)<>'{}'::jsonb
      or coalesce(frozen->'fleetUpgradeJobs','{}'::jsonb)<>'{}'::jsonb then
      raise exception 'Pending paid business work requires conversion before adoption';
    end if;
    manifest:=jsonb_build_object('cash',balance::text,'assets',assets);
    -- This policy accepts history as a grant. Catalog activation and economy
    -- enrollment are still separate operator actions, not part of adoption.
    if exists(select 1 from business_private.catalog catalog join jsonb_array_elements(assets) asset
      on catalog.kind=asset->>'kind' and catalog.asset_id=asset->>'asset_id' where not catalog.enabled) then
      raise exception 'Catalog is not approved for adoption';
    end if;
    result:=public.business_approve_migration(target_owner,migration_receipt,expected_save_revision,manifest,
      'Owner-approved policy: full cloud save accepted as a one-time administrative grant; source history is not verified');
    for entry in select value from jsonb_array_elements(assets) loop
      category:=entry->>'kind';
      owned:=frozen->case when category='property' then 'ownedProperties' else 'ownedFleets' end->(entry->>'asset_id');
      select * into c from business_private.catalog where kind=category and asset_id=entry->>'asset_id';
      if category='property' then
        next_price:=business_private.legacy_money(owned->>'nextCost');
        upgrade_price:=business_private.legacy_money(owned->>'upgradeCost');
        if next_price<=0 or upgrade_price<=0 then raise exception 'Legacy pricing needs attention'; end if;
        if jsonb_typeof(owned->'hasManager') is distinct from 'boolean' then raise exception 'Legacy manager state needs attention'; end if;
      else next_price:=1; upgrade_price:=1; end if;
      insert into business_private.asset_state(owner_id,kind,asset_id,catalog_version,next_cost,upgrade_cost,has_manager)
        values(target_owner,category,entry->>'asset_id',c.catalog_version,next_price,upgrade_price,
          case when category='property' then (owned->>'hasManager')::boolean else false end);
    end loop;
    result:=result||jsonb_build_object('policy','full_cloud_one_time_v1','adoption_status','granted','original_save_preserved',true);
  exception when others then
    get stacked diagnostics reason=message_text;
    result:=jsonb_build_object('policy','full_cloud_one_time_v1','adoption_status','needs_attention',
      'original_save_preserved',true,'cutover_ready',false,'reason',reason);
  end;
  insert into business_private.legacy_adoptions(owner_id,receipt_id,source_save_revision,policy,full_save,result)
    values(target_owner,migration_receipt,expected_save_revision,'full_cloud_one_time_v1',frozen,result);
  return result;
end $$;

revoke all on function business_private.legacy_money(text) from public,anon,authenticated;
revoke all on function public.business_grandfather_cloud(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.business_grandfather_cloud(uuid,uuid,bigint) to service_role;
commit;
