-- STAGING ONLY. Requires business_authority.sql, then business_catalog.sql.
-- No account is enrolled and no live/local wallet is replaced by applying this file.
begin;
create table if not exists business_private.asset_rules (
  kind text not null, asset_id text not null, catalog_version integer not null check(catalog_version>0),
  source_hash text not null, definition jsonb not null check(jsonb_typeof(definition)='object'),
  primary key(kind,asset_id,catalog_version),
  foreign key(kind,asset_id) references business_private.catalog(kind,asset_id)
);
create table if not exists business_private.economy_context (
  owner_id uuid primary key references business_private.accounts(owner_id) on delete cascade,
  staging_enabled boolean not null default false,
  base_income_enabled boolean not null default false,
  settled_at timestamptz not null default now(),
  offline_cap_seconds integer not null default 28800 check(offline_cap_seconds between 0 and 86400),
  property_discount numeric not null default 0 check(property_discount between 0 and 0.8),
  upgrade_discount numeric not null default 0 check(upgrade_discount between 0 and 0.8),
  fleet_discount numeric not null default 0 check(fleet_discount between 0 and 0.8),
  regions integer not null default 0 check(regions between 0 and 100)
);
create table if not exists business_private.asset_state (
  owner_id uuid not null references business_private.accounts(owner_id) on delete cascade,
  kind text not null, asset_id text not null,
  catalog_version integer not null check(catalog_version>0),
  next_cost numeric not null check(next_cost>0 and next_cost<=1e300),
  upgrade_cost numeric not null check(upgrade_cost>0 and upgrade_cost<=1e300),
  has_manager boolean not null default false,
  primary key(owner_id,kind,asset_id), foreign key(kind,asset_id,catalog_version) references business_private.asset_rules(kind,asset_id,catalog_version)
);
create table if not exists business_private.work (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references business_private.accounts(owner_id) on delete cascade,
  kind text not null, asset_id text not null, action text not null check(action in ('buy','upgrade')),
  quantity integer not null check(quantity between 1 and 1000), from_quantity integer not null check(from_quantity>=0),
  from_level integer not null check(from_level>=0), catalog_version integer not null,
  paid numeric not null check(paid>0 and paid<=1e300), started_at timestamptz not null, finish_at timestamptz not null,
  completed_at timestamptz, check(finish_at>=started_at),
  foreign key(kind,asset_id,catalog_version) references business_private.asset_rules(kind,asset_id,catalog_version)
);
create unique index if not exists business_one_active_work on business_private.work(owner_id,kind,asset_id) where completed_at is null;
create index if not exists business_due_work on business_private.work(owner_id,finish_at,id) where completed_at is null;
create table if not exists business_private.quotes (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references business_private.accounts(owner_id) on delete cascade,
  action text not null check(action in ('buy','upgrade')), kind text not null, asset_id text not null,
  quantity integer not null, from_quantity integer not null, from_level integer not null,
  catalog_version integer not null, account_revision bigint not null, context_signature text not null,
  cost numeric not null check(cost>0 and cost<=1e300), next_cost numeric not null, next_upgrade_cost numeric not null,
  duration_seconds integer not null check(duration_seconds between 0 and 3600),
  expires_at timestamptz not null, used_by uuid,
  foreign key(kind,asset_id,catalog_version) references business_private.asset_rules(kind,asset_id,catalog_version)
);
create index if not exists business_owner_quotes on business_private.quotes(owner_id,expires_at);
create table if not exists business_private.receipts (
  owner_id uuid not null references business_private.accounts(owner_id) on delete cascade,
  request_id uuid not null, quote_id uuid not null references business_private.quotes(id),
  result jsonb not null, created_at timestamptz not null default now(), primary key(owner_id,request_id)
);
create table if not exists business_private.wallet_journal (
  id bigint generated always as identity primary key, owner_id uuid not null references business_private.accounts(owner_id) on delete cascade,
  reason text not null, delta numeric not null, balance_after numeric not null check(balance_after between 0 and 1e300),
  work_id uuid references business_private.work(id), request_id uuid, effective_at timestamptz not null default now()
);
alter table business_private.asset_rules enable row level security;
alter table business_private.economy_context enable row level security;
alter table business_private.asset_state enable row level security;
alter table business_private.work enable row level security;
alter table business_private.quotes enable row level security;
alter table business_private.receipts enable row level security;
alter table business_private.wallet_journal enable row level security;
revoke all on all tables in schema business_private from public,anon,authenticated;
revoke all on all sequences in schema business_private from public,anon,authenticated;

create or replace function business_private.price_multiplier(rule jsonb, owned integer)
returns numeric language sql immutable set search_path='' as $$
  select (rule->>'price_base')::numeric * case when owned>=20 then 1.8 when owned>=10 then 1.35 else 1 end
$$;

-- This is the catalog baseline, not the final global/timed/tax/transport income model.
-- It can run only on an explicitly enrolled staging account with a second opt-in.
create or replace function business_private.base_income(who uuid)
returns numeric language plpgsql stable set search_path='' as $$
declare h record; d jsonb; mult numeric; maintenance numeric; rate numeric:=0; i integer;
begin
  for h in select holdings.*,r.definition,s.has_manager from business_private.holdings holdings
    left join business_private.asset_state s on s.owner_id=holdings.owner_id and s.kind=holdings.kind and s.asset_id=holdings.asset_id
    left join business_private.asset_rules r on r.kind=s.kind and r.asset_id=s.asset_id and r.catalog_version=s.catalog_version
    where holdings.owner_id=who order by holdings.kind,holdings.asset_id loop
    d:=h.definition;
    if d is null then raise exception 'Business holding needs reviewed pricing state before income is enabled'; end if;
    if h.kind='property' then
      mult:=1;
      for i in 0..jsonb_array_length(d->'milestones')-1 loop
        if h.quantity>=(d->'milestones'->>i)::integer then mult:=(d->'multipliers'->>i)::numeric; end if;
      end loop;
      mult:=least(mult,(d->>'milestone_cap')::numeric);
      maintenance:=coalesce((d->>'maintenance')::numeric,case when h.quantity<=10 then 0 when h.quantity<=20 then 0.05 when h.quantity<=50 then 0.08 else 0.1 end);
      rate:=rate+(d->>'baseIncome')::numeric*h.quantity*power((d->>'upgrade_base')::numeric,h.level)*mult*(1-maintenance)
        *case when h.has_manager then 1.25 else 1 end;
    else
      rate:=rate+(d->>'baseIncome')::numeric*h.quantity*(d->'upgradeMultipliers'->>h.level)::numeric;
    end if;
  end loop;
  return rate;
end $$;

create or replace function business_private.settle(who uuid)
returns void language plpgsql set search_path='' as $$
declare a business_private.accounts; c business_private.economy_context; j business_private.work;
  present timestamptz; cursor_at timestamptz; boundary_at timestamptz;
  income numeric:=0; amount numeric; changed boolean:=false;
begin
  select * into a from business_private.accounts where owner_id=who for update;
  select * into c from business_private.economy_context where owner_id=who for update;
  if a.status is distinct from 'verified' or c.staging_enabled is distinct from true then raise exception 'Business economy is not enabled'; end if;
  present:=clock_timestamp();
  cursor_at:=greatest(c.settled_at,present-make_interval(secs=>c.offline_cap_seconds));
  if c.settled_at>present then raise exception 'Business clock checkpoint is ahead of server time'; end if;
  for j in select * from business_private.work where owner_id=who and completed_at is null and finish_at<=present order by finish_at,id for update loop
    boundary_at:=greatest(cursor_at,j.finish_at);
    if c.base_income_enabled then income:=income+business_private.base_income(who)*extract(epoch from boundary_at-cursor_at); end if;
    cursor_at:=boundary_at;
    if j.action='buy' then
      if coalesce((select quantity from business_private.holdings where owner_id=who and kind=j.kind and asset_id=j.asset_id),0)<>j.from_quantity then
        raise exception 'Business closing no longer matches its holding';
      end if;
      insert into business_private.holdings(owner_id,kind,asset_id,quantity,level) values(who,j.kind,j.asset_id,j.quantity,0)
      on conflict(owner_id,kind,asset_id) do update set quantity=business_private.holdings.quantity+excluded.quantity,revision=business_private.holdings.revision+1;
    else
      update business_private.holdings set level=level+1,revision=revision+1
        where owner_id=who and kind=j.kind and asset_id=j.asset_id and level=j.from_level and quantity=j.from_quantity;
      if not found then raise exception 'Business job no longer matches its holding'; end if;
    end if;
    update business_private.work set completed_at=present where id=j.id;
    changed:=true;
  end loop;
  if c.base_income_enabled then income:=income+business_private.base_income(who)*extract(epoch from present-cursor_at); end if;
  amount:=least(trunc(income,18),1e300-a.cash);
  if amount>0 then
    update business_private.accounts set cash=cash+amount where owner_id=who returning cash into a.cash;
    insert into business_private.wallet_journal(owner_id,reason,delta,balance_after,effective_at) values(who,'base_income',amount,a.cash,present);
    changed:=true;
  end if;
  if changed then update business_private.accounts set revision=revision+1 where owner_id=who; end if;
  update business_private.economy_context set settled_at=present where owner_id=who;
end $$;

create or replace function public.business_quote(action_name text,asset_kind text,target_asset text,requested_quantity integer default 1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a business_private.accounts; c business_private.economy_context; h business_private.holdings;
  catalog business_private.catalog; state business_private.asset_state; rule jsonb; q business_private.quotes;
  n integer; lvl integer; price numeric; next_price numeric; upgrade_price numeric; cost numeric:=0;
  seconds integer:=0; i integer; discount numeric;
begin
  if who is null then raise exception 'Sign in required'; end if;
  if action_name not in ('buy','upgrade') or action_name is null or asset_kind not in ('property','fleet') or asset_kind is null
    or requested_quantity is null or requested_quantity not between 1 and 1000 or (action_name='upgrade' and requested_quantity<>1) then raise exception 'Invalid business order'; end if;
  perform business_private.settle(who);
  select * into a from business_private.accounts where owner_id=who;
  select * into c from business_private.economy_context where owner_id=who;
  select * into catalog from business_private.catalog where kind=asset_kind and asset_id=target_asset and enabled;
  if not found then raise exception 'Business catalog entry is unavailable'; end if;
  select definition into rule from business_private.asset_rules where kind=asset_kind and asset_id=target_asset and catalog_version=catalog.catalog_version;
  if not found then raise exception 'Business rules are unavailable'; end if;
  select * into h from business_private.holdings where owner_id=who and kind=asset_kind and asset_id=target_asset;
  n:=coalesce(h.quantity,0); lvl:=coalesce(h.level,0);
  if exists(select 1 from business_private.work where owner_id=who and kind=asset_kind and asset_id=target_asset and completed_at is null) then raise exception 'Business work is already in progress'; end if;
  if h.assigned_quantity>0 then raise exception 'Assigned business assets cannot be changed'; end if;
  if asset_kind='fleet' and c.regions<(rule->>'requiresRegions')::integer then raise exception 'Business region requirement not met'; end if;
  select * into state from business_private.asset_state where owner_id=who and kind=asset_kind and asset_id=target_asset;
  if not found then
    if asset_kind='property' then
      next_price:=(rule->>'cost')::numeric;
      for i in 0..n-1 loop
        next_price:=ceil(next_price*business_private.price_multiplier(rule,i));
        if next_price>1e300 then raise exception 'Business price is out of range'; end if;
      end loop;
      upgrade_price:=(rule->>'cost')::numeric*12;
      for i in 1..lvl loop
        upgrade_price:=upgrade_price*5;
        if upgrade_price>1e300 then raise exception 'Business upgrade price is out of range'; end if;
      end loop;
    else next_price:=(rule->>'baseCost')::numeric; upgrade_price:=1; end if;
    insert into business_private.asset_state(owner_id,kind,asset_id,catalog_version,next_cost,upgrade_cost)
      values(who,asset_kind,target_asset,catalog.catalog_version,next_price,upgrade_price) returning * into state;
  end if;
  if state.catalog_version<>catalog.catalog_version then raise exception 'Business holding needs a reviewed catalog upgrade'; end if;
  next_price:=state.next_cost; upgrade_price:=state.upgrade_cost;
  discount:=case when asset_kind='fleet' then c.fleet_discount when action_name='buy' then c.property_discount else c.upgrade_discount end;
  if action_name='buy' then
    if n+requested_quantity>catalog.max_quantity then raise exception 'Business ownership limit reached'; end if;
    for i in 0..requested_quantity-1 loop
      if asset_kind='property' then
        price:=ceil(next_price*(1-discount)); next_price:=ceil(next_price*business_private.price_multiplier(rule,n+i));
      else price:=floor((rule->>'baseCost')::numeric*power((rule->>'costMult')::numeric,n+i))*(1-discount); end if;
      cost:=cost+price;
      if cost>1e300 or next_price>1e300 then raise exception 'Business price is out of range'; end if;
    end loop;
    if asset_kind='property' then seconds:=case when n=0 then 75+15*(rule->>'complexity')::integer else 40+8*(rule->>'complexity')::integer end; end if;
  else
    if n<1 or lvl>=catalog.max_level then raise exception 'Business upgrade is unavailable'; end if;
    if asset_kind='property' then
      cost:=ceil(upgrade_price*(1-discount)); upgrade_price:=upgrade_price*5;
      seconds:=25+5*(rule->>'complexity')::integer+5*least(lvl,5);
    else
      cost:=ceil((rule->'upgradeCosts'->>lvl)::numeric*power(n::numeric,0.9))*(1-discount);
      seconds:=least(600,greatest(15,ceil((rule->>'upgrade_seconds')::numeric*(1+0.5*lvl)*(1+least(0.5,ln(n::numeric)/ln(2::numeric)*0.05)))::integer));
    end if;
  end if;
  if cost<=0 or cost>a.cash or cost>1e300 or upgrade_price>1e300 then raise exception 'Business funds or price are invalid'; end if;
  -- Used quotes remain with receipts; abandoned expired quotes have no committed effect.
  delete from business_private.quotes old where old.owner_id=who and old.expires_at<clock_timestamp() and old.used_by is null;
  if (select count(*) from business_private.quotes where owner_id=who and used_by is null and expires_at>clock_timestamp())>=32 then raise exception 'Too many pending business quotes'; end if;
  insert into business_private.quotes(owner_id,action,kind,asset_id,quantity,from_quantity,from_level,catalog_version,account_revision,
    context_signature,cost,next_cost,next_upgrade_cost,duration_seconds,expires_at)
    values(who,action_name,asset_kind,target_asset,requested_quantity,n,lvl,catalog.catalog_version,a.revision,
      md5((to_jsonb(c)-'settled_at')::text),cost,next_price,upgrade_price,seconds,clock_timestamp()+interval '60 seconds') returning * into q;
  return jsonb_build_object('quote_id',q.id,'owner_id',who,'action',q.action,'kind',q.kind,'asset_id',q.asset_id,'quantity',q.quantity,
    'cost',q.cost::text,'duration_seconds',q.duration_seconds,'expires_at',q.expires_at,'revision',q.account_revision,'catalog_version',q.catalog_version);
end $$;

create or replace function public.business_commit(quote_id uuid,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); q business_private.quotes; previous business_private.receipts; a business_private.accounts;
  c business_private.economy_context; job business_private.work; result jsonb; server_at timestamptz;
begin
  if who is null then raise exception 'Sign in required'; end if;
  if quote_id is null or request_id is null then raise exception 'Business quote and retry token are required'; end if;
  perform 1 from business_private.accounts where owner_id=who for update;
  select * into previous from business_private.receipts r where r.owner_id=who and r.request_id=business_commit.request_id;
  if found then
    if previous.quote_id<>quote_id then raise exception 'Business retry token was already used'; end if;
    return previous.result;
  end if;
  select * into q from business_private.quotes where id=quote_id and owner_id=who for update;
  if not found then raise exception 'Business quote not found'; end if;
  select * into a from business_private.accounts where owner_id=who;
  select * into c from business_private.economy_context where owner_id=who;
  if a.status is distinct from 'verified' or c.staging_enabled is distinct from true then raise exception 'Business economy is not enabled'; end if;
  if q.used_by is not null then raise exception 'Business quote was already committed'; end if;
  if q.expires_at<=clock_timestamp() then raise exception 'Business quote expired'; end if;
  if q.account_revision<>a.revision or q.context_signature<>md5((to_jsonb(c)-'settled_at')::text)
    or not exists(select 1 from business_private.catalog where kind=q.kind and asset_id=q.asset_id and enabled and catalog_version=q.catalog_version)
    or exists(select 1 from business_private.work where owner_id=who and kind=q.kind and asset_id=q.asset_id and completed_at is null)
    or exists(select 1 from business_private.holdings where owner_id=who and kind=q.kind and asset_id=q.asset_id and assigned_quantity>0)
    then raise exception 'Business quote changed; request a new quote'; end if;
  -- The account lock prevents a concurrent mutation between validation and debit.
  -- Settle existing production before applying the acquisition/level, never retroactively.
  perform business_private.settle(who);
  select * into a from business_private.accounts where owner_id=who;
  if a.cash<q.cost then raise exception 'Insufficient business funds'; end if;
  server_at:=clock_timestamp();
  insert into business_private.work(owner_id,kind,asset_id,action,quantity,from_quantity,from_level,catalog_version,paid,started_at,finish_at)
    values(who,q.kind,q.asset_id,q.action,q.quantity,q.from_quantity,q.from_level,q.catalog_version,q.cost,server_at,
      server_at+make_interval(secs=>q.duration_seconds)) returning * into job;
  update business_private.accounts set cash=cash-q.cost,revision=revision+1 where owner_id=who returning * into a;
  update business_private.asset_state set next_cost=q.next_cost,upgrade_cost=q.next_upgrade_cost where owner_id=who and kind=q.kind and asset_id=q.asset_id;
  insert into business_private.wallet_journal(owner_id,reason,delta,balance_after,work_id,request_id,effective_at)
    values(who,q.action,-q.cost,a.cash,job.id,business_commit.request_id,server_at);
  update business_private.quotes set used_by=business_commit.request_id where id=q.id;
  result:=jsonb_build_object('owner_id',who,'request_id',request_id,'job_id',job.id,'cash',a.cash::text,'revision',a.revision,'finish_at',job.finish_at);
  insert into business_private.receipts(owner_id,request_id,quote_id,result) values(who,business_commit.request_id,q.id,result);
  perform business_private.settle(who);
  return result;
end $$;

create or replace function public.business_economy_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a business_private.accounts; c business_private.economy_context;
begin
  if who is null then raise exception 'Sign in required'; end if;
  perform 1 from business_private.accounts where owner_id=who for update;
  select * into c from business_private.economy_context where owner_id=who;
  if c.staging_enabled then perform business_private.settle(who); end if;
  select * into a from business_private.accounts where owner_id=who;
  return jsonb_build_object('owner_id',who,'economy_version',1,'cutover_ready',false,'staging_enabled',coalesce(c.staging_enabled,false),
    'base_income_enabled',coalesce(c.base_income_enabled,false),'cash',coalesce(a.cash,0)::text,'revision',coalesce(a.revision,0),
    'holdings',coalesce((select jsonb_agg(to_jsonb(h)-'owner_id' order by h.kind,h.asset_id) from business_private.holdings h where h.owner_id=who),'[]'::jsonb),
    'jobs',coalesce((select jsonb_agg(to_jsonb(w)-'owner_id' order by w.finish_at,w.id) from business_private.work w where w.owner_id=who and w.completed_at is null),'[]'::jsonb));
end $$;

revoke all on all functions in schema business_private from public,anon,authenticated;
revoke all on function public.business_quote(text,text,text,integer) from public,anon;
revoke all on function public.business_commit(uuid,uuid) from public,anon;
revoke all on function public.business_economy_snapshot() from public,anon;
grant execute on function public.business_quote(text,text,text,integer),public.business_commit(uuid,uuid),public.business_economy_snapshot() to authenticated;
commit;
