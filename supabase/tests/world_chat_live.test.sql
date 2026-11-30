-- Asserts for world_chat_live.sql. Run via scripts/test-world-sql.sh.
\set ON_ERROR_STOP 1
insert into auth.users(id,email,raw_user_meta_data) values
  ('d4d4d4d4-0000-4000-8000-000000000001','l1@x.io','{"username":"lima"}'),
  ('d4d4d4d4-0000-4000-8000-000000000002','l2@x.io','{"username":"mike"}');
set role authenticated;
select set_config('request.jwt.claim.sub','d4d4d4d4-0000-4000-8000-000000000001',false); select public.world_enter();
select set_config('request.jwt.claim.sub','d4d4d4d4-0000-4000-8000-000000000002',false); select public.world_enter();
reset role;
-- lima leads an alliance; mike is in the same World but not in it. Move mike to
-- a second world afterwards to prove World topics are per-World.
insert into world_private.alliances(id,world_id,name)
  select 'e5e5e5e5-0000-4000-8000-000000000001', world_id, 'Live Wire' from world_private.accounts where user_id='d4d4d4d4-0000-4000-8000-000000000001';
insert into world_private.alliance_members(user_id,alliance_id,role) values ('d4d4d4d4-0000-4000-8000-000000000001','e5e5e5e5-0000-4000-8000-000000000001','leader');
truncate realtime.messages; -- earlier test files sent chat too
set role authenticated;
do $t$
declare r jsonb; world integer;
begin
  perform set_config('request.jwt.claim.sub','d4d4d4d4-0000-4000-8000-000000000001',false);
  r := public.world_chat_send('live hello', gen_random_uuid());
  world := (public.world_chat_read(0)->>'world_id')::integer;
  assert public.my_chat_topics() @> array['world_chat:' || world, 'alliance_chat:e5e5e5e5-0000-4000-8000-000000000001'], 'leader topics';
  perform set_config('request.jwt.claim.sub','d4d4d4d4-0000-4000-8000-000000000002',false);
  assert public.my_chat_topics() = array['world_chat:' || world], 'outsider has only the World topic';
end $t$;
reset role;
-- the nudge carries only the id, never the body
do $t$ begin
  assert (select count(*) from realtime.messages where topic like 'world_chat:%' and event='new')=1, 'one nudge';
  assert (select payload from realtime.messages where topic like 'world_chat:%') ? 'id', 'id in payload';
  assert not ((select payload from realtime.messages where topic like 'world_chat:%') ? 'body'), 'no body in payload';
end $t$;
-- alliance messages nudge the alliance topic
insert into world_private.alliance_messages(alliance_id,sender_id,body) values ('e5e5e5e5-0000-4000-8000-000000000001','d4d4d4d4-0000-4000-8000-000000000001','team');
do $t$ begin
  assert (select count(*) from realtime.messages where topic='alliance_chat:e5e5e5e5-0000-4000-8000-000000000001')=1, 'alliance nudge';
end $t$;
-- RLS: Realtime authorises a channel JOIN by evaluating this policy with
-- realtime.topic() set to the channel; any visible row means "may join".
-- mike may join the World topic but not the alliance topic
set role authenticated;
do $t$
declare n integer;
begin
  perform set_config('request.jwt.claim.sub','d4d4d4d4-0000-4000-8000-000000000002',false);
  perform set_config('realtime.topic','alliance_chat:e5e5e5e5-0000-4000-8000-000000000001',false);
  select count(*) into n from realtime.messages; assert n=0, 'outsider cannot hear the alliance';
  perform set_config('realtime.topic',(select topic from unnest(public.my_chat_topics()) topic limit 1),false);
  select count(*) into n from realtime.messages; assert n>0, 'member of the World hears the World';
  perform set_config('request.jwt.claim.sub','d4d4d4d4-0000-4000-8000-000000000001',false);
  perform set_config('realtime.topic','alliance_chat:e5e5e5e5-0000-4000-8000-000000000001',false);
  select count(*) into n from realtime.messages; assert n>0, 'member hears the alliance';
  perform set_config('realtime.topic','',false);
end $t$;
reset role;
-- a broken Realtime never blocks a message
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language plpgsql as $$
  begin raise exception 'realtime down'; end $$;
-- (move lima's earlier message out of the 8-second rate-limit window)
update world_private.world_chat set created_at=created_at-interval '1 hour';
set role authenticated;
do $t$ begin
  perform set_config('request.jwt.claim.sub','d4d4d4d4-0000-4000-8000-000000000001',false);
  assert (public.world_chat_send('still delivered', gen_random_uuid())->>'id') is not null, 'message commits without Realtime';
end $t$;
reset role;
do $t$ begin raise notice 'world_chat_live: all assertions passed'; end $t$;
