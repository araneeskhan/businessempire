-- Ownership migration foundation. Apply to STAGING after the base game schema.
-- Does NOT activate a new economy, import local saves, or change current purchases.
begin;
do $$ begin
  if to_regclass('public.profiles') is null or to_regclass('public.game_saves') is null
    or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='game_saves' and column_name='save_revision') then
    raise exception 'Business authority requires profiles and revisioned game saves';
  end if;
end $$;

create schema if not exists business_private;
revoke all on schema business_private from public, anon, authenticated;

create table if not exists business_private.catalog (
  kind text not null check(kind in ('property','fleet')),
  asset_id text not null check(length(asset_id) between 1 and 80),
  catalog_version integer not null check(catalog_version > 0),
  max_quantity integer not null check(max_quantity between 1 and 1000000),
  max_level integer not null check(max_level between 0 and 10000),
  supply_per_unit_minute numeric not null default 0 check(supply_per_unit_minute between 0 and 10000),
  enabled boolean not null default false,
  primary key(kind,asset_id)
);
create table if not exists business_private.accounts (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null default 'pending_review' check(status in ('pending_review','verified')),
  revision bigint not null default 0 check(revision >= 0),
  source_save_revision bigint,
  cash numeric not null default 0 check(cash >= 0 and cash <= 1e300 and scale(cash)<=18),
  verified_at timestamptz
);
create table if not exists business_private.holdings (
  owner_id uuid not null references business_private.accounts(owner_id) on delete cascade,
  kind text not null, asset_id text not null,
  quantity integer not null check(quantity between 1 and 1000000),
  level integer not null check(level between 0 and 10000),
  assigned_quantity integer not null default 0 check(assigned_quantity between 0 and quantity),
  revision bigint not null default 1 check(revision > 0),
  primary key(owner_id,kind,asset_id), foreign key(kind,asset_id) references business_private.catalog(kind,asset_id)
);
create table if not exists business_private.migration_receipts (
  receipt_id uuid primary key,
  owner_id uuid not null references business_private.accounts(owner_id) on delete cascade,
  source_save_revision bigint not null,
  manifest jsonb not null,
  review_note text not null check(length(trim(review_note)) between 1 and 2000),
  result jsonb not null, created_at timestamptz not null default now()
);

alter table business_private.catalog enable row level security;
alter table business_private.accounts enable row level security;
alter table business_private.holdings enable row level security;
alter table business_private.migration_receipts enable row level security;
revoke all on all tables in schema business_private from public, anon, authenticated;

-- Reviewed manifests are issued by trusted migration tooling, never by a player's app.
create or replace function public.business_approve_migration(
  target_owner uuid, migration_receipt uuid, expected_save_revision bigint, verified_manifest jsonb, review_note text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  current_revision bigint; previous business_private.migration_receipts; item jsonb;
  rule business_private.catalog; balance numeric; n integer; lvl integer; result jsonb;
begin
  if target_owner is null or migration_receipt is null or expected_save_revision is null or expected_save_revision < 0
    or review_note is null or length(trim(review_note)) not between 1 and 2000 then
    raise exception 'Reviewed migration identity, revision and note are required';
  end if;
  -- Lock the source save first; normal cloud commits already lock this row.
  select save_revision into current_revision from public.game_saves where user_id=target_owner for update;
  if not found then raise exception 'No source save to review'; end if;
  select * into previous from business_private.migration_receipts where receipt_id=migration_receipt;
  if found then
    if previous.owner_id<>target_owner or previous.source_save_revision<>expected_save_revision
      or previous.manifest is distinct from verified_manifest or previous.review_note<>review_note then
      raise exception 'Migration receipt was already used for another review';
    end if;
    return previous.result;
  end if;
  if current_revision<>expected_save_revision then raise exception 'Source save changed; review it again'; end if;
  if jsonb_typeof(verified_manifest) is distinct from 'object'
    or verified_manifest - array['cash','assets'] <> '{}'::jsonb
    or jsonb_typeof(verified_manifest->'assets') is distinct from 'array' then
    raise exception 'Invalid verified business manifest';
  end if;
  if jsonb_array_length(verified_manifest->'assets')>128
    or coalesce(verified_manifest->>'cash','') !~ '^[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]{1,4})?$'
    or length(verified_manifest->>'cash')>330 then raise exception 'Invalid verified balances'; end if;
  balance:=(verified_manifest->>'cash')::numeric;
  if balance<0 or balance>1e300 or scale(balance)>18 then raise exception 'Verified balance is out of range'; end if;
  insert into business_private.accounts(owner_id) values(target_owner) on conflict do nothing;
  perform 1 from business_private.accounts where owner_id=target_owner and status='pending_review' for update;
  if not found then raise exception 'Business ownership was already migrated'; end if;
  if exists(select 1 from business_private.holdings where owner_id=target_owner) then raise exception 'Pending account already has holdings'; end if;
  for item in select value from jsonb_array_elements(verified_manifest->'assets') loop
    if jsonb_typeof(item) is distinct from 'object' or item - array['kind','asset_id','quantity','level'] <> '{}'::jsonb
      or coalesce(item->>'quantity','') !~ '^[0-9]{1,7}$' or coalesce(item->>'level','') !~ '^[0-9]{1,5}$' then
      raise exception 'Invalid reviewed holding';
    end if;
    select * into rule from business_private.catalog where kind=item->>'kind' and asset_id=item->>'asset_id' and enabled;
    if not found then raise exception 'Business catalog entry is unavailable'; end if;
    n:=(item->>'quantity')::integer; lvl:=(item->>'level')::integer;
    if n<1 or n>rule.max_quantity or lvl<0 or lvl>rule.max_level then raise exception 'Reviewed holding exceeds catalog limits'; end if;
    insert into business_private.holdings(owner_id,kind,asset_id,quantity,level)
      values(target_owner,rule.kind,rule.asset_id,n,lvl);
  end loop;
  update business_private.accounts set status='verified',revision=revision+1,source_save_revision=expected_save_revision,
    cash=balance,verified_at=now() where owner_id=target_owner returning revision into current_revision;
  result:=jsonb_build_object('revision',current_revision,'status','verified','cutover_ready',false);
  insert into business_private.migration_receipts(receipt_id,owner_id,source_save_revision,manifest,review_note,result)
    values(migration_receipt,target_owner,expected_save_revision,verified_manifest,review_note,result);
  return result;
end $$;

create or replace function public.business_authority_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a business_private.accounts;
begin
  if who is null then raise exception 'Sign in required'; end if;
  select * into a from business_private.accounts where owner_id=who;
  return jsonb_build_object('authority_version',1,'owner_id',who,'cutover_ready',false,
    'status',coalesce(a.status,'pending_review'),'revision',coalesce(a.revision,0),
    'cash',coalesce(a.cash,0)::text,'source_save_revision',a.source_save_revision,
    'holdings',coalesce((select jsonb_agg(jsonb_build_object('kind',h.kind,'asset_id',h.asset_id,
      'quantity',h.quantity,'level',h.level,'revision',h.revision) order by h.kind,h.asset_id)
      from business_private.holdings h where h.owner_id=who),'[]'::jsonb));
end $$;

revoke all on function public.business_approve_migration(uuid,uuid,bigint,jsonb,text) from public, anon, authenticated;
grant execute on function public.business_approve_migration(uuid,uuid,bigint,jsonb,text) to service_role;
revoke all on function public.business_authority_snapshot() from public, anon;
grant execute on function public.business_authority_snapshot() to authenticated;
comment on function public.business_approve_migration(uuid,uuid,bigint,jsonb,text) is
  'Trusted reviewed migration only. A saved-game JSON document is not economic proof. Never expose this operation to player clients.';
commit;
