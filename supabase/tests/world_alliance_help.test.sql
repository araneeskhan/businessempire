-- Asserts for world_alliance_help.sql. Run via scripts/test-world-sql.sh.
\set ON_ERROR_STOP 1
insert into auth.users(id,email,raw_user_meta_data) values
  ('a1a1a1a1-0000-4000-8000-000000000001','h1@x.io','{"username":"hope"}'),
  ('a1a1a1a1-0000-4000-8000-000000000002','h2@x.io','{"username":"iris"}'),
  ('a1a1a1a1-0000-4000-8000-000000000003','h3@x.io','{"username":"jade"}'),
  ('a1a1a1a1-0000-4000-8000-000000000004','h4@x.io','{"username":"kit"}');
set role authenticated;
select set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000001',false); select public.world_enter();
select set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000002',false); select public.world_enter();
select set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000003',false); select public.world_enter();
select set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000004',false); select public.world_enter();
reset role;
-- hope (leader), iris and jade share an alliance; kit is outside it.
insert into world_private.alliances(id,world_id,name)
  select 'b2b2b2b2-0000-4000-8000-000000000001', world_id, 'Helpers' from world_private.accounts
  where user_id='a1a1a1a1-0000-4000-8000-000000000001';
insert into world_private.alliance_members(user_id,alliance_id,role) values
  ('a1a1a1a1-0000-4000-8000-000000000001','b2b2b2b2-0000-4000-8000-000000000001','leader'),
  ('a1a1a1a1-0000-4000-8000-000000000002','b2b2b2b2-0000-4000-8000-000000000001','member'),
  ('a1a1a1a1-0000-4000-8000-000000000003','b2b2b2b2-0000-4000-8000-000000000001','member');
-- a 1,000-second training job for hope, a 100-second one, and a finished one.
insert into world_private.jobs(id,owner_id,kind,started_at,due_at,unit,count,from_x,from_y,to_x,to_y) values
  ('c3c3c3c3-0000-4000-8000-000000000001','a1a1a1a1-0000-4000-8000-000000000001','train',now(),now()+interval '1000 seconds','infantry',50,0,0,0,0),
  ('c3c3c3c3-0000-4000-8000-000000000002','a1a1a1a1-0000-4000-8000-000000000001','train',now(),now()+interval '100 seconds','infantry',5,0,0,0,0),
  ('c3c3c3c3-0000-4000-8000-000000000003','a1a1a1a1-0000-4000-8000-000000000001','train',now()-interval '1 hour',now()-interval '1 minute','infantry',5,0,0,0,0),
  ('c3c3c3c3-0000-4000-8000-000000000004','a1a1a1a1-0000-4000-8000-000000000002','raid',now(),now()+interval '600 seconds',null,null,0,0,0,0);
set role authenticated;
do $t$
declare r jsonb; due_before timestamptz; due_after timestamptz;
begin
  -- asking
  perform set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000002',false);
  begin perform public.alliance_help_ask('c3c3c3c3-0000-4000-8000-000000000001'); assert false, 'not your job'; exception when raise_exception then null; end;
  begin perform public.alliance_help_ask('c3c3c3c3-0000-4000-8000-000000000004'); assert false, 'raids cannot be helped'; exception when raise_exception then null; end;
  perform set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000001',false);
  begin perform public.alliance_help_ask('c3c3c3c3-0000-4000-8000-000000000003'); assert false, 'finished job'; exception when raise_exception then null; end;
  assert (public.alliance_help_ask('c3c3c3c3-0000-4000-8000-000000000001')->>'asked')::boolean, 'asked';
  assert not (public.alliance_help_ask('c3c3c3c3-0000-4000-8000-000000000001')->>'asked')::boolean, 'asking twice is a no-op';
  perform public.alliance_help_ask('c3c3c3c3-0000-4000-8000-000000000002');
  begin perform public.alliance_help_give('c3c3c3c3-0000-4000-8000-000000000001'); assert false, 'own job'; exception when raise_exception then null; end;

  -- outsiders see nothing and cannot help
  perform set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000004',false);
  assert jsonb_array_length(public.alliance_help_list()->'requests')=0, 'outsider list empty';
  begin perform public.alliance_help_give('c3c3c3c3-0000-4000-8000-000000000001'); assert false, 'outsider'; exception when raise_exception then null; end;

  -- a member helps: 2% of 1000 s = 20 s, so the 30 s floor applies
  perform set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000002',false);
  r := public.alliance_help_list();
  assert jsonb_array_length(r->'requests')=2, 'member sees both requests';
  assert not (r->'requests'->0->>'helped')::boolean, 'not yet helped';
  select (x->>'due_at')::timestamptz into due_before from jsonb_array_elements(public.alliance_help_list()->'requests') x where x->>'job_id'='c3c3c3c3-0000-4000-8000-000000000001';
  r := public.alliance_help_give('c3c3c3c3-0000-4000-8000-000000000001');
  assert (r->>'seconds')::integer=30 and (r->>'helps')::integer=1, 'one help of 30 s';
  select (x->>'due_at')::timestamptz into due_after from jsonb_array_elements(public.alliance_help_list()->'requests') x where x->>'job_id'='c3c3c3c3-0000-4000-8000-000000000001';
  assert due_before - due_after = interval '30 seconds', 'job is 30 s shorter';
  assert not (public.alliance_help_give('c3c3c3c3-0000-4000-8000-000000000001')->>'helped')::boolean, 'second help from the same member is a no-op';
  select (x->>'due_at')::timestamptz into due_before from jsonb_array_elements(public.alliance_help_list()->'requests') x where x->>'job_id'='c3c3c3c3-0000-4000-8000-000000000001';
  assert due_before = due_after, 'no double cut';

  -- helping never pushes a job past now: 100 s job, jade + iris take 30 s each
  perform public.alliance_help_give('c3c3c3c3-0000-4000-8000-000000000002');
  perform set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000003',false);
  perform public.alliance_help_give('c3c3c3c3-0000-4000-8000-000000000002');
end $t$;
reset role;
do $t$ begin assert (select due_at from world_private.jobs where id='c3c3c3c3-0000-4000-8000-000000000002') >= now() - interval '1 second', 'never in the past'; end $t$;
-- the cap: a request at 10 helps refuses the next one
update world_private.alliance_help_requests set helps=10 where job_id='c3c3c3c3-0000-4000-8000-000000000001';
set role authenticated;
do $t$
begin
  perform set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000003',false);
  begin perform public.alliance_help_give('c3c3c3c3-0000-4000-8000-000000000001'); assert false, 'cap of 10'; exception when raise_exception then null; end;
end $t$;
reset role;
-- leaving takes the request along: hope leaves, iris no longer sees it
update world_private.alliance_help_requests set helps=1 where job_id='c3c3c3c3-0000-4000-8000-000000000001';
delete from world_private.alliance_members where user_id='a1a1a1a1-0000-4000-8000-000000000001';
set role authenticated;
do $t$
begin
  perform set_config('request.jwt.claim.sub','a1a1a1a1-0000-4000-8000-000000000003',false);
  assert jsonb_array_length(public.alliance_help_list()->'requests')=0, 'gone after the owner leaves';
  begin perform public.alliance_help_give('c3c3c3c3-0000-4000-8000-000000000001'); assert false, 'closed after leaving'; exception when raise_exception then null; end;
  begin perform public.alliance_help_list(); exception when others then assert false, 'list never throws for a member'; end;
end $t$;
reset role;
-- clients cannot read the tables directly
set role authenticated;
do $t$
begin
  begin perform 1 from world_private.alliance_help_requests; assert false, 'table hidden'; exception when insufficient_privilege then null; end;
end $t$;
reset role;
do $t$ begin raise notice 'world_alliance_help: all assertions passed'; end $t$;
