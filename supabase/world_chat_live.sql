-- Apply after world_chat.sql and world_operations.sql. Needs Supabase Realtime
-- (hosted projects have it; the local test harness stubs it).
--
-- Phase D, step 4: LIVE CHAT NUDGES. A new World or Alliance chat message sends a
-- private Realtime broadcast carrying ONLY the new message id. Clients that hear
-- it read the message through world_chat_read / world_operations_snapshot, so
-- blocks, hidden messages and membership are still enforced by those functions —
-- the broadcast never carries a body, a sender or anything a block should hide.
--
-- Rules (asserted in supabase/tests/world_chat_live.test.sql):
--  · Topics: 'world_chat:<world id>' and 'alliance_chat:<alliance id>', private.
--  · A player can listen only to their own World's topic and their own
--    alliance's topic (RLS on realtime.messages via public.my_chat_topics()).
--  · A Realtime failure never blocks a message: the send is wrapped so the chat
--    insert always commits. Polling stays on as the fallback.
begin;
do $$ begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null or to_regclass('realtime.messages') is null then
    raise exception 'Supabase Realtime is not available on this database';
  end if;
  if to_regclass('world_private.world_chat') is null then raise exception 'Apply world_chat.sql first'; end if;
end $$;

-- The topics the CALLER may listen to. Security definer so the policy below can
-- read private membership without granting clients the tables.
create or replace function public.my_chat_topics()
returns text[] language sql stable security definer set search_path='' as $$
  select array_remove(array[
    (select 'world_chat:' || a.world_id from world_private.accounts a where a.user_id = auth.uid()),
    (select 'alliance_chat:' || m.alliance_id from world_private.alliance_members m where m.user_id = auth.uid())
  ], null);
$$;
revoke all on function public.my_chat_topics() from public, anon, authenticated;
grant execute on function public.my_chat_topics() to authenticated;

create or replace function world_private.nudge_chat()
returns trigger language plpgsql security definer set search_path='' as $$
declare topic text;
begin
  -- Read the row as JSON: a trigger shared by two tables cannot name a column
  -- only one of them has (plpgsql resolves new.alliance_id on a world_chat row).
  if tg_table_name = 'world_chat' then topic := 'world_chat:' || (to_jsonb(new)->>'world_id');
  else topic := 'alliance_chat:' || (to_jsonb(new)->>'alliance_id'); end if;
  begin
    perform realtime.send(jsonb_build_object('id', new.id), 'new', topic, true);
  exception when others then null;  -- a lost nudge costs one poll interval, never the message
  end;
  return null;
end;
$$;

drop trigger if exists world_chat_nudge on world_private.world_chat;
create trigger world_chat_nudge after insert on world_private.world_chat
  for each row execute function world_private.nudge_chat();
drop trigger if exists alliance_chat_nudge on world_private.alliance_messages;
create trigger alliance_chat_nudge after insert on world_private.alliance_messages
  for each row execute function world_private.nudge_chat();

-- Hosted Supabase owns realtime.messages as supabase_realtime_admin and already
-- has RLS on; the SQL editor's role cannot ALTER it ("must be owner of table
-- messages"). Only switch RLS on where it is off and we are allowed to.
do $rls$
begin
  if not (select relrowsecurity from pg_class where oid = 'realtime.messages'::regclass) then
    begin
      execute 'alter table realtime.messages enable row level security';
    exception when insufficient_privilege then
      raise notice 'realtime.messages: RLS is off and this role cannot enable it; enable it in the dashboard';
    end;
  end if;
end;
$rls$;
-- Same ownership caveat for the policy: if this role may not create policies on
-- realtime.messages, chat still works — the apps fall back to polling.
do $policy$
begin
  execute 'drop policy if exists "chat nudges for own world and alliance" on realtime.messages';
  execute $p$create policy "chat nudges for own world and alliance" on realtime.messages
    for select to authenticated
    using (realtime.messages.extension = 'broadcast' and realtime.topic() = any (public.my_chat_topics()))$p$;
exception when insufficient_privilege then
  raise notice 'realtime.messages: this role cannot create the chat policy; live chat falls back to polling';
end;
$policy$;

commit;
