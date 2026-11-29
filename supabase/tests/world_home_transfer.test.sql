-- Asserts for world_home_transfer.sql. Run via scripts/test-world-sql.sh.
\set ON_ERROR_STOP 1
insert into auth.users(id,email,raw_user_meta_data) values ('44444444-4444-4444-8444-444444444444','t@x.io','{"username":"mover"}');
set role authenticated;
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
do $t$
declare r jsonb; start_inf int; ts text := to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS"Z"');
begin
  start_inf := (public.world_enter()->'account'->'troops'->>'infantry')::int;
  assert (public.world_campaign_snapshot()->>'home_transfer')::boolean, 'capability advertised';
  r := public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry',150)),'bbbbbbbb-0000-4000-8000-000000000001');
  assert (r->>'units')::int=150 and (r->>'daily_units_left')::int=450, 'first transfer';
  -- an identical retry returns the first result without adding twice
  r := public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry',150)),'bbbbbbbb-0000-4000-8000-000000000001');
  assert (public.world_campaign_snapshot()->'account'->'troops'->>'infantry')::int=start_inf+150, 'retry must not double add';
  begin perform public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry',201)),gen_random_uuid());
    assert false, 'per-command cap'; exception when raise_exception then null; end;
  begin perform public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry',120,'spy',100)),gen_random_uuid());
    assert false, 'per-command total'; exception when raise_exception then null; end;
  begin perform public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry',2.5)),gen_random_uuid());
    assert false, 'fractional'; exception when raise_exception then null; end;
  begin perform public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry',-5)),gen_random_uuid());
    assert false, 'negative'; exception when raise_exception then null; end;
  begin perform public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('dragon',5)),gen_random_uuid());
    assert false, 'unknown unit'; exception when raise_exception then null; end;
  begin perform public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('artillery',5)),gen_random_uuid());
    assert false, 'artillery needs World barracks 3'; exception when raise_exception then null; end;
  begin perform public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry','5')),gen_random_uuid());
    assert false, 'string count'; exception when raise_exception then null; end;
  begin perform public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry',0)),gen_random_uuid());
    assert false, 'zero'; exception when raise_exception then null; end;
  r := public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry',200)),gen_random_uuid());
  r := public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry',200)),gen_random_uuid());
  assert (r->>'daily_units_left')::int=50, 'third transfer';
  begin perform public.world_home_transfer(jsonb_build_object('requested_at',ts,'troops',jsonb_build_object('infantry',51)),gen_random_uuid());
    assert false, 'daily cap'; exception when raise_exception then null; end;
end $t$;
reset role;
do $t$ begin
  assert (select sum(units) from world_private.home_transfers where owner_id='44444444-4444-4444-8444-444444444444')=550, 'ledger';
  raise notice 'world_home_transfer: all assertions passed';
end $t$;
