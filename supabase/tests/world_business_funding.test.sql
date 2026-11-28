-- Asserts for world_business_funding.sql. Run via scripts/test-world-sql.sh.
\set ON_ERROR_STOP 1
insert into auth.users(id,email,raw_user_meta_data) values ('11111111-1111-4111-8111-111111111111','p@x.io','{"username":"tester"}');
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $t$
declare r jsonb; start_credits int; ts text := to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS"Z"');
begin
  start_credits := (public.world_enter()->'account'->>'credits')::int;
  r := public.world_business_funding(jsonb_build_object('requested_at',ts,'credits',2000,'supplies',100),'aaaaaaaa-0000-4000-8000-000000000001');
  assert (r->>'credits')::int=2000 and (r->>'daily_credits_left')::int=8000, 'first grant';
  -- an identical retry returns the first result without granting twice
  r := public.world_business_funding(jsonb_build_object('requested_at',ts,'credits',2000,'supplies',100),'aaaaaaaa-0000-4000-8000-000000000001');
  assert (public.world_campaign_snapshot()->'account'->>'credits')::int=start_credits+2000, 'retry must not double grant';
  begin perform public.world_business_funding(jsonb_build_object('requested_at',ts,'credits',9000,'supplies',0),gen_random_uuid());
    assert false, 'per-command cap'; exception when raise_exception then null; end;
  begin perform public.world_business_funding(jsonb_build_object('requested_at',ts,'credits',10.5,'supplies',0),gen_random_uuid());
    assert false, 'fractional'; exception when raise_exception then null; end;
  begin perform public.world_business_funding(jsonb_build_object('requested_at',ts,'credits','500','supplies',0),gen_random_uuid());
    assert false, 'string amount'; exception when raise_exception then null; end;
  begin perform public.world_business_funding(jsonb_build_object('requested_at',ts,'credits',0,'supplies',0),gen_random_uuid());
    assert false, 'zero'; exception when raise_exception then null; end;
  r := public.world_business_funding(jsonb_build_object('requested_at',ts,'credits',5000,'supplies',0),gen_random_uuid());
  begin perform public.world_business_funding(jsonb_build_object('requested_at',ts,'credits',3001,'supplies',0),gen_random_uuid());
    assert false, 'daily cap'; exception when raise_exception then null; end;
end $t$;
reset role;
do $t$ begin
  assert (select count(*) from world_private.journal where owner_id='11111111-1111-4111-8111-111111111111' and kind='business_funding')=2, 'journal';
  raise notice 'world_business_funding: all assertions passed';
end $t$;
