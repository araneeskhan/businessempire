-- Apply after the current world.sql. No local wallet, inventory or company imports.
begin;
do $$ begin
  if to_regprocedure('world_private.escrow(uuid)') is null or to_regclass('public.social_blocks') is null then
    raise exception 'Install the current world.sql and social_hub.sql first';
  end if;
end $$;

create table if not exists world_private.commerce_goods (
  id text primary key, name text not null, unit_cost integer not null,
  min_price integer not null, max_price integer not null, supply_value integer not null
);
insert into world_private.commerce_goods values
  ('steel','Structural Steel',2,4,24,2), ('fuel','Synthetic Fuel',3,6,36,3),
  ('chips','Microchips',6,12,72,4), ('pharma','Pharmaceuticals',5,10,60,5)
on conflict(id) do nothing;
create table if not exists world_private.commerce_accounts (
  owner_id uuid primary key references world_private.accounts(user_id) on delete cascade,
  joined_at timestamptz not null default now(),
  stock jsonb not null default '{"steel":0,"fuel":0,"chips":0,"pharma":0}',
  batch_good text references world_private.commerce_goods(id), batch_qty integer not null default 0 check(batch_qty between 0 and 100),
  batch_due timestamptz,
  check ((batch_good is null and batch_qty=0 and batch_due is null) or (batch_good is not null and batch_qty>0 and batch_due is not null))
);
create table if not exists world_private.commerce_orders (
  id uuid primary key default gen_random_uuid(), world_id integer not null references world_private.worlds(id),
  seller_id uuid not null references world_private.accounts(user_id) on delete cascade,
  good text not null references world_private.commerce_goods(id),
  quantity integer not null check(quantity between 1 and 200), remaining integer not null check(remaining between 0 and 200),
  price integer not null check(price between 1 and 100),
  status text not null default 'open' check(status in ('open','filled','cancelled','expired')),
  created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours',
  check(remaining<=quantity)
);
create index if not exists commerce_market on world_private.commerce_orders(world_id,good,price,created_at,id) where status='open';
create index if not exists commerce_seller on world_private.commerce_orders(seller_id,status,expires_at);
create table if not exists world_private.commerce_trades (
  id bigint generated always as identity primary key,
  order_id uuid references world_private.commerce_orders(id) on delete set null,
  buyer_id uuid references world_private.accounts(user_id) on delete set null,
  seller_id uuid references world_private.accounts(user_id) on delete set null,
  good text not null, quantity integer not null, price integer not null, created_at timestamptz not null default now()
);
create index if not exists commerce_buyer_history on world_private.commerce_trades(buyer_id,created_at desc);
create index if not exists commerce_seller_history on world_private.commerce_trades(seller_id,created_at desc);
create table if not exists world_private.commerce_ventures (
  id text primary key, name text not null, good text not null references world_private.commerce_goods(id),
  asking_price integer not null, hourly_output integer not null, integration_minutes integer not null,
  background text not null
);
insert into world_private.commerce_ventures values
  ('mercer','Mercer Foundry','steel',2400,4,30,'Family-owned workshop seeking a careful successor.'),
  ('harbor','Harbor Reprocessing','fuel',3000,4,45,'A dockside recycler with a dependable supply contract.'),
  ('signal','Signal Components','chips',4800,3,60,'Specialist technicians with an aging assembly line.'),
  ('lumen','Lumen Laboratories','pharma',4200,3,60,'A small laboratory with a strong district reputation.'),
  ('atlas','Atlas Fabrication','steel',3600,6,45,'A freight-oriented metalworks ready for expansion.'),
  ('tidal','Tidal Biofuels','fuel',3900,5,45,'A coastal producer with room for modern equipment.')
on conflict(id) do nothing;
create table if not exists world_private.commerce_holdings (
  world_id integer not null references world_private.worlds(id), venture_id text not null references world_private.commerce_ventures(id),
  estate_id uuid not null references world_private.accounts(user_id) on delete cascade,
  owner_id uuid not null references world_private.accounts(user_id) on delete cascade,
  approach text not null check(approach in ('preserve','modernize')),
  cost integer not null, hourly_output integer not null, integrates_at timestamptz not null, collected_at timestamptz not null,
  primary key(estate_id,venture_id)
);
create index if not exists commerce_owner_holdings on world_private.commerce_holdings(owner_id);
alter table world_private.commerce_goods enable row level security;
alter table world_private.commerce_accounts enable row level security;
alter table world_private.commerce_orders enable row level security;
alter table world_private.commerce_trades enable row level security;
alter table world_private.commerce_ventures enable row level security;
alter table world_private.commerce_holdings enable row level security;
revoke all on world_private.commerce_goods,world_private.commerce_accounts,world_private.commerce_orders,
  world_private.commerce_trades,world_private.commerce_ventures,world_private.commerce_holdings from public,anon,authenticated;

create or replace function world_private.commerce_reserved(who uuid,goods_id text)
returns integer language sql stable set search_path='' as $$
  select coalesce((select sum(remaining) from world_private.commerce_orders where seller_id=who and good=goods_id and status='open'),0)::integer
    +coalesce((select batch_qty from world_private.commerce_accounts where owner_id=who and batch_good=goods_id),0);
$$;
create or replace function world_private.commerce_settle(who uuid)
returns void language plpgsql set search_path='' as $$
declare o world_private.commerce_orders%rowtype; c world_private.commerce_accounts%rowtype;
begin
  insert into world_private.commerce_accounts(owner_id) values(who) on conflict do nothing;
  -- Callers hold the existing world economy lock. Escrow occupies storage until released.
  for o in select * from world_private.commerce_orders where seller_id=who and status='open' and expires_at<=now() loop
    update world_private.commerce_accounts set stock=jsonb_set(stock,array[o.good],to_jsonb((stock->>o.good)::integer+o.remaining)) where owner_id=who;
    update world_private.commerce_orders set status='expired',remaining=0 where id=o.id;
  end loop;
  select * into c from world_private.commerce_accounts where owner_id=who;
  if c.batch_due<=now() then
    update world_private.commerce_accounts set stock=jsonb_set(stock,array[c.batch_good],to_jsonb((stock->>c.batch_good)::integer+c.batch_qty)),
      batch_good=null,batch_qty=0,batch_due=null where owner_id=who;
  end if;
end;
$$;

create or replace function public.world_commerce_snapshot(goods_filter text default null,page_offset integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a world_private.accounts%rowtype; c world_private.commerce_accounts%rowtype;
  offers jsonb; mine jsonb; ventures jsonb; history jsonb; total integer; reserved jsonb;
begin
  if who is null then raise exception 'Sign in first'; end if;
  if (goods_filter is not null and not exists(select 1 from world_private.commerce_goods where id=goods_filter)) or
    page_offset is null or page_offset<0 or page_offset>10000 then raise exception 'Invalid market page'; end if;
  -- Never wait on the economy lock while another military processor owns accounts.
  if not pg_try_advisory_xact_lock(78241001) then raise exception 'World settlement busy; retry shortly'; end if;
  perform world_private.process_due(100);
  if not pg_try_advisory_xact_lock(78241003) then raise exception 'World economy busy; retry shortly'; end if;
  select * into a from world_private.accounts where user_id=who for update;
  if not found then return jsonb_build_object('server_now',now(),'account',null); end if;
  perform world_private.regenerate(who); perform world_private.commerce_settle(who);
  select * into a from world_private.accounts where user_id=who;
  select * into c from world_private.commerce_accounts where owner_id=who;
  select jsonb_object_agg(id,world_private.commerce_reserved(who,id)) into reserved from world_private.commerce_goods;
  select count(*) into total from world_private.commerce_orders o where o.world_id=a.world_id and o.status='open' and o.expires_at>now()
    and (goods_filter is null or o.good=goods_filter) and not exists(select 1 from public.social_blocks b
      where (b.blocker_id=who and b.blocked_id=o.seller_id) or (b.blocked_id=who and b.blocker_id=o.seller_id));
  select coalesce(jsonb_agg(to_jsonb(r) order by r.price,r.created_at,r.id),'[]'::jsonb) into offers from (
    select o.id,o.seller_id,o.good,o.remaining,o.price,o.expires_at,o.created_at,coalesce(p.username,'Player') as seller_name,h.code as seller_code
      from world_private.commerce_orders o join public.profiles p on p.id=o.seller_id left join public.social_handles h on h.user_id=o.seller_id
      where o.world_id=a.world_id and o.status='open' and o.expires_at>now() and (goods_filter is null or o.good=goods_filter)
        and not exists(select 1 from public.social_blocks b where (b.blocker_id=who and b.blocked_id=o.seller_id) or (b.blocked_id=who and b.blocker_id=o.seller_id))
      order by o.price,o.created_at,o.id limit 30 offset page_offset) r;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) into mine from (
    select id,good,remaining,price,expires_at,created_at from world_private.commerce_orders where seller_id=who and status='open' order by created_at desc limit 10) r;
  select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'name',v.name||' / Block '||a.x||'.'||a.y,'good',v.good,'asking_price',v.asking_price,
    'hourly_output',v.hourly_output,'integration_minutes',v.integration_minutes,'background',v.background,
    'owner_id',h.owner_id,'owner_name',p.username,'approach',h.approach,'output',h.hourly_output,'integrates_at',h.integrates_at,
    'ready',case when h.owner_id=who then greatest(0,least(24,floor(extract(epoch from now()-h.collected_at)/3600))::integer)*h.hourly_output else 0 end)
    order by v.asking_price,v.id),'[]'::jsonb) into ventures from world_private.commerce_ventures v
      left join world_private.commerce_holdings h on h.venture_id=v.id and h.estate_id=who left join public.profiles p on p.id=h.owner_id;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id desc),'[]'::jsonb) into history from (
    select t.id,t.good,t.quantity,t.price,t.created_at,case when t.buyer_id=who then 'buy' else 'sell' end as side,
      coalesce(p.username,'Former player') as counterparty from world_private.commerce_trades t
      left join public.profiles p on p.id=case when t.buyer_id=who then t.seller_id else t.buyer_id end
      where t.buyer_id=who or t.seller_id=who order by t.id desc limit 30) r;
  return jsonb_build_object('server_now',now(),'account',jsonb_build_object('owner_id',who,'world_id',a.world_id,'credits',a.credits,'supplies',a.supplies,
    'stock',c.stock,'reserved',reserved,'capacity',2000,'eligible',c.joined_at<=now()-interval '24 hours' and a.trained_total>=20,
    'eligible_at',c.joined_at+interval '24 hours','trained_total',a.trained_total,
    'trade_left',greatest(0,200-(select coalesce(sum(quantity),0) from world_private.commerce_trades where (buyer_id=who or seller_id=who)
      and created_at>=(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'))),
    'batch_good',c.batch_good,'batch_qty',c.batch_qty,'batch_due',c.batch_due),
    'offers',offers,'mine',mine,'total',total,'ventures',ventures,'history',history,
    'goods',(select jsonb_agg(to_jsonb(g) order by g.id) from world_private.commerce_goods g));
end;
$$;

create or replace function public.world_commerce_command(action_name text,payload jsonb,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); a world_private.accounts%rowtype; c world_private.commerce_accounts%rowtype;
  g world_private.commerce_goods%rowtype; o world_private.commerce_orders%rowtype; v world_private.commerce_ventures%rowtype;
  h world_private.commerce_holdings%rowtype; previous world_private.commands%rowtype; stamp timestamptz;
  signature jsonb:=jsonb_build_object('commerce',action_name,'payload',payload); result jsonb:='{}'::jsonb;
  qty integer; price integer; cost integer; held integer; receiver integer; hours integer; approach text; output integer; due timestamptz;
begin
  if who is null or request_id is null or payload is null or jsonb_typeof(payload)<>'object' or pg_column_size(payload)>2048
    or action_name is null or action_name not in ('produce','post','buy','cancel','acquire','collect','fulfil') then raise exception 'Invalid commerce command'; end if;
  if payload->>'owner_id' is distinct from who::text then raise exception 'Commerce account changed; sign in again'; end if;
  if not pg_try_advisory_xact_lock(78241001) then raise exception 'World settlement busy; retry shortly'; end if;
  perform world_private.process_due(100);
  if not pg_try_advisory_xact_lock(78241003) then raise exception 'World economy busy; retry shortly'; end if;
  select * into a from world_private.accounts where user_id=who for update;
  if not found then raise exception 'Enter the World first'; end if;
  select * into previous from world_private.commands cmd where owner_id=who and cmd.request_id=world_commerce_command.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  stamp:=(payload->>'requested_at')::timestamptz;
  if stamp is null or not isfinite(stamp) or stamp<now()-interval '1 day' or stamp>now()+interval '5 minutes' then raise exception 'Command expired'; end if;
  if (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 minute')>=20
    or (select count(*) from world_private.commands where owner_id=who and created_at>now()-interval '1 day')>=200 then raise exception 'Command limit reached'; end if;
  perform world_private.regenerate(who); perform world_private.commerce_settle(who);
  select * into a from world_private.accounts where user_id=who;
  select * into c from world_private.commerce_accounts where owner_id=who;
  if action_name in ('post','buy','acquire') and (c.joined_at>now()-interval '24 hours' or a.trained_total<20) then
    raise exception 'Trading and acquisitions require 24 hours at the exchange and 20 server-trained troops'; end if;
  if action_name in ('produce','post','fulfil') then
    select * into g from world_private.commerce_goods where id=payload->>'good';
    if not found or coalesce(payload->>'quantity','') !~ '^[0-9]{1,3}$' then raise exception 'Invalid goods quantity'; end if;
    qty:=(payload->>'quantity')::integer; held:=(c.stock->>g.id)::integer;
    if qty<1 or qty>200 then raise exception 'Quantity must be between 1 and 200'; end if;
  end if;
  if action_name='produce' then
    if qty not in (10,50,100) then raise exception 'Choose a batch of 10, 50 or 100'; end if;
    if c.batch_good is not null then raise exception 'A production batch is already running'; end if;
    if held+world_private.commerce_reserved(who,g.id)+qty>2000 then raise exception 'Verified storage full'; end if;
    cost:=g.unit_cost*qty;
    if a.credits<cost then raise exception 'Not enough verified credits'; end if;
    due:=now()+make_interval(secs=>qty*12);
    update world_private.accounts set credits=credits-cost,credits_spent=credits_spent+cost where user_id=who;
    update world_private.commerce_accounts set batch_good=g.id,batch_qty=qty,batch_due=due where owner_id=who;
    result:=jsonb_build_object('due_at',due);
    insert into world_private.journal(owner_id,kind,credits_delta) values(who,'commerce_production',-cost);
  elsif action_name='post' then
    if held<qty then raise exception 'Not enough verified goods'; end if;
    if coalesce(payload->>'price','') !~ '^[0-9]{1,2}$' then raise exception 'Invalid unit price'; end if;
    price:=(payload->>'price')::integer;
    if price<g.min_price or price>g.max_price then raise exception 'Price outside the permitted market band'; end if;
    if (select count(*) from world_private.commerce_orders where seller_id=who and status='open')>=10 then raise exception 'Ten offers are already open'; end if;
    update world_private.commerce_accounts set stock=jsonb_set(stock,array[g.id],to_jsonb(held-qty)) where owner_id=who;
    insert into world_private.commerce_orders(world_id,seller_id,good,quantity,remaining,price) values(a.world_id,who,g.id,qty,qty,price) returning * into o;
    result:=jsonb_build_object('order_id',o.id);
  elsif action_name='buy' then
    select * into o from world_private.commerce_orders where id=(payload->>'id')::uuid for update;
    if not found or o.world_id<>a.world_id or o.status<>'open' or o.expires_at<=now() then raise exception 'Offer no longer available'; end if;
    if o.seller_id=who then raise exception 'You cannot buy your own offer'; end if;
    if exists(select 1 from public.social_blocks where (blocker_id=who and blocked_id=o.seller_id) or (blocked_id=who and blocker_id=o.seller_id)) then raise exception 'Trade unavailable'; end if;
    if coalesce(payload->>'quantity','') !~ '^[0-9]{1,3}$' then raise exception 'Invalid purchase quantity'; end if;
    qty:=(payload->>'quantity')::integer;
    if qty<1 or qty>o.remaining then raise exception 'Offer quantity changed; refresh the exchange'; end if;
    cost:=qty*o.price;
    if a.credits<cost then raise exception 'Not enough verified credits'; end if;
    if (c.stock->>o.good)::integer+world_private.commerce_reserved(who,o.good)+qty>2000 then raise exception 'Verified storage full'; end if;
    if (select coalesce(sum(quantity),0) from world_private.commerce_trades where (buyer_id=who or seller_id=who)
      and created_at>=(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'))+qty>200 then raise exception 'Your daily trade allowance is exhausted'; end if;
    if (select coalesce(sum(quantity),0) from world_private.commerce_trades where (buyer_id=o.seller_id or seller_id=o.seller_id)
      and created_at>=(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'))+qty>200 then raise exception 'Seller daily trade allowance is exhausted'; end if;
    perform 1 from world_private.accounts where user_id=o.seller_id for update;
    perform world_private.regenerate(o.seller_id);
    select credits into receiver from world_private.accounts where user_id=o.seller_id;
    if receiver+world_private.escrow(o.seller_id)+cost>20000 then raise exception 'Seller credit storage is full; choose another offer'; end if;
    update world_private.accounts set credits=credits-cost where user_id=who;
    update world_private.accounts set credits=credits+cost where user_id=o.seller_id;
    update world_private.commerce_accounts set stock=jsonb_set(stock,array[o.good],to_jsonb((stock->>o.good)::integer+qty)) where owner_id=who;
    update world_private.commerce_orders set remaining=remaining-qty,status=case when remaining=qty then 'filled' else 'open' end where id=o.id;
    insert into world_private.commerce_trades(order_id,buyer_id,seller_id,good,quantity,price) values(o.id,who,o.seller_id,o.good,qty,o.price);
    insert into world_private.journal(owner_id,kind,credits_delta) values(who,'commerce_purchase',-cost),(o.seller_id,'commerce_sale',cost);
    result:=jsonb_build_object('quantity',qty,'cost',cost);
  elsif action_name='cancel' then
    select * into o from world_private.commerce_orders where id=(payload->>'id')::uuid and seller_id=who for update;
    if not found or o.status<>'open' then raise exception 'Offer is already closed'; end if;
    update world_private.commerce_accounts set stock=jsonb_set(stock,array[o.good],to_jsonb((stock->>o.good)::integer+o.remaining)) where owner_id=who;
    update world_private.commerce_orders set status='cancelled',remaining=0 where id=o.id;
  elsif action_name='fulfil' then
    if held<qty then raise exception 'Not enough verified goods'; end if;
    output:=qty*g.supply_value;
    if a.supplies+output>500 then raise exception 'Military supply storage full'; end if;
    update world_private.commerce_accounts set stock=jsonb_set(stock,array[g.id],to_jsonb(held-qty)) where owner_id=who;
    update world_private.accounts set supplies=supplies+output where user_id=who;
    insert into world_private.journal(owner_id,kind,supplies_delta) values(who,'commerce_supply_contract',output);
    result:=jsonb_build_object('supplies',output);
  elsif action_name='acquire' then
    select * into v from world_private.commerce_ventures where id=payload->>'id';
    if not found then raise exception 'Company unavailable'; end if;
    approach:=payload->>'approach';
    if approach is null or approach not in ('preserve','modernize') then raise exception 'Choose an acquisition approach'; end if;
    if exists(select 1 from world_private.commerce_holdings where estate_id=who and venture_id=v.id) then raise exception 'This branch is already acquired'; end if;
    if (select count(*) from world_private.commerce_holdings where owner_id=who)>=2 then raise exception 'Two-company acquisition limit reached'; end if;
    cost:=v.asking_price+case when approach='modernize' then 900 else 0 end;
    if a.credits<cost then raise exception 'Not enough verified acquisition capital'; end if;
    due:=now()+make_interval(mins=>v.integration_minutes+case when approach='modernize' then 30 else 0 end);
    update world_private.accounts set credits=credits-cost,credits_spent=credits_spent+cost where user_id=who;
    insert into world_private.commerce_holdings(world_id,venture_id,estate_id,owner_id,approach,cost,hourly_output,integrates_at,collected_at)
      values(a.world_id,v.id,who,who,approach,cost,v.hourly_output+case when approach='modernize' then 2 else 0 end,due,due);
    insert into world_private.journal(owner_id,kind,credits_delta) values(who,'commerce_acquisition',-cost);
    result:=jsonb_build_object('integrates_at',due);
  else
    select * into h from world_private.commerce_holdings where owner_id=who and venture_id=payload->>'id' for update;
    if not found then raise exception 'You do not own this company'; end if;
    if h.integrates_at>now() then raise exception 'Company integration is still underway'; end if;
    select * into v from world_private.commerce_ventures where id=h.venture_id;
    hours:=greatest(0,floor(extract(epoch from now()-h.collected_at)/3600))::integer;
    if hours<1 then raise exception 'No completed production hour to collect'; end if;
    qty:=least(24,hours)*h.hourly_output;
    if (c.stock->>v.good)::integer+world_private.commerce_reserved(who,v.good)+qty>2000 then raise exception 'Verified storage full; sell or fulfil a supply contract first'; end if;
    update world_private.commerce_accounts set stock=jsonb_set(stock,array[v.good],to_jsonb((stock->>v.good)::integer+qty)) where owner_id=who;
    update world_private.commerce_holdings set collected_at=now()-make_interval(secs=>mod(floor(extract(epoch from now()-h.collected_at))::integer,3600))
      where estate_id=h.estate_id and venture_id=h.venture_id;
    result:=jsonb_build_object('quantity',qty);
  end if;
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,world_commerce_command.request_id,signature,result);
  return result;
end;
$$;
revoke all on function world_private.commerce_reserved(uuid,text),world_private.commerce_settle(uuid) from public,anon,authenticated;
revoke all on function public.world_commerce_snapshot(text,integer),public.world_commerce_command(text,jsonb,uuid) from public,anon;
grant execute on function public.world_commerce_snapshot(text,integer),public.world_commerce_command(text,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
