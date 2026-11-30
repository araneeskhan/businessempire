-- Asserts for world_chat.sql. Run via scripts/test-world-sql.sh.
\set ON_ERROR_STOP 1
insert into auth.users(id,email,raw_user_meta_data) values
  ('55555555-5555-4555-8555-555555555555','a@x.io','{"username":"alpha"}'),
  ('66666666-6666-4666-8666-666666666666','b@x.io','{"username":"bravo"}'),
  ('77777777-7777-4777-8777-777777777777','c@x.io','{"username":"charlie"}'),
  ('88888888-8888-4888-8888-888888888888','d@x.io','{"username":"delta"}');
set role authenticated;
-- everyone enters the same world
select set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false); select public.world_enter();
select set_config('request.jwt.claim.sub','66666666-6666-4666-8666-666666666666',false); select public.world_enter();
select set_config('request.jwt.claim.sub','77777777-7777-4777-8777-777777777777',false); select public.world_enter();
select set_config('request.jwt.claim.sub','88888888-8888-4888-8888-888888888888',false); select public.world_enter();
do $t$
declare r jsonb; first_id bigint;
begin
  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false);
  r := public.world_chat_send('  Hello world  ','cccccccc-0000-4000-8000-000000000001');
  first_id := (r->>'id')::bigint;
  -- a retry with the same id returns the first result
  assert (public.world_chat_send('  Hello world  ','cccccccc-0000-4000-8000-000000000001')->>'id')::bigint = first_id, 'idempotent';
  begin perform public.world_chat_send('again too fast', gen_random_uuid()); assert false, 'rate limit'; exception when raise_exception then null; end;
  begin perform public.world_chat_send('   ', gen_random_uuid()); assert false, 'empty'; exception when raise_exception then null; end;
  begin perform public.world_chat_send(repeat('x',201), gen_random_uuid()); assert false, 'too long'; exception when raise_exception then null; end;

  perform set_config('request.jwt.claim.sub','66666666-6666-4666-8666-666666666666',false);
  r := public.world_chat_read(0);
  assert jsonb_array_length(r->'messages')=1, 'bravo reads one';
  assert r->'messages'->0->>'body'='Hello world', 'trimmed body';
  assert not (r->'messages'->0->>'mine')::boolean, 'not mine for bravo';
  assert jsonb_array_length(public.world_chat_read(first_id)->'messages')=0, 'after_id';
  begin perform public.world_chat_report(first_id,'rude'); assert false, 'bad reason'; exception when raise_exception then null; end;
  perform public.world_chat_report(first_id,'spam');
  perform public.world_chat_report(first_id,'spam'); -- twice from one player counts once

  perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false);
  begin perform public.world_chat_report(first_id,'spam'); assert false, 'own message'; exception when raise_exception then null; end;
  assert (public.world_chat_read(0)->'messages'->0->>'mine')::boolean, 'mine for alpha';

  perform set_config('request.jwt.claim.sub','77777777-7777-4777-8777-777777777777',false);
  r := public.world_chat_report(first_id,'abuse');
  assert not (r->>'hidden')::boolean, 'two reporters do not hide';
  perform set_config('request.jwt.claim.sub','88888888-8888-4888-8888-888888888888',false);
  r := public.world_chat_report(first_id,'abuse');
  assert (r->>'hidden')::boolean, 'three reporters hide';
  assert jsonb_array_length(public.world_chat_read(0)->'messages')=0, 'hidden for everyone';
end $t$;
reset role;
-- charlie blocks delta; neither reads the other
insert into public.social_blocks(blocker_id,blocked_id) values ('77777777-7777-4777-8777-777777777777','88888888-8888-4888-8888-888888888888');
set role authenticated;
do $t$
declare r jsonb;
begin
  perform set_config('request.jwt.claim.sub','88888888-8888-4888-8888-888888888888',false);
  perform public.world_chat_send('delta here', gen_random_uuid());
  perform set_config('request.jwt.claim.sub','77777777-7777-4777-8777-777777777777',false);
  perform public.world_chat_send('charlie here', gen_random_uuid());
  r := public.world_chat_read(0);
  assert jsonb_array_length(r->'messages')=1 and r->'messages'->0->>'body'='charlie here', 'blocker does not see blocked';
  perform set_config('request.jwt.claim.sub','88888888-8888-4888-8888-888888888888',false);
  r := public.world_chat_read(0);
  assert jsonb_array_length(r->'messages')=1 and r->'messages'->0->>'body'='delta here', 'blocked does not see blocker';
  perform set_config('request.jwt.claim.sub','66666666-6666-4666-8666-666666666666',false);
  assert jsonb_array_length(public.world_chat_read(0)->'messages')=2, 'third party sees both';
end $t$;
reset role;
do $t$ begin raise notice 'world_chat: all assertions passed'; end $t$;
