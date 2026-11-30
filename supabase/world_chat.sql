-- Apply after world_operations.sql and comms.sql (needs world accounts, profiles,
-- social handles and social blocks).
--
-- Phase D, step 1: a WORLD chat channel — everyone on the same World map in one
-- room. Alliance chat stays in world_operations.sql.
--
-- Rules (asserted in supabase/tests/world_chat.test.sql):
--  · Rate limits: one message per 8 seconds, 20 per 10 minutes, and the same
--    text cannot be sent twice within a minute.
--  · Messages are 1–200 characters, trimmed; the last 500 per world are kept.
--  · Blocks work both ways: you never read a player you blocked or who blocked
--    you (public.social_blocks, the same table direct messages use).
--  · Reports: spam or abuse, one per player per message, never your own. Three
--    different reporters hide a message for everyone.
--  · Clients never touch the tables; only these functions.
begin;

create table if not exists world_private.world_chat (
  id bigint generated always as identity primary key,
  world_id integer not null references world_private.worlds(id) on delete cascade,
  sender_id uuid references world_private.accounts(user_id) on delete set null,
  body text not null check (char_length(body) between 1 and 200),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists world_chat_room on world_private.world_chat(world_id, id desc);
create index if not exists world_chat_sender on world_private.world_chat(sender_id, created_at desc);

create table if not exists world_private.world_chat_reports (
  reporter_id uuid not null references world_private.accounts(user_id) on delete cascade,
  message_id bigint not null references world_private.world_chat(id) on delete cascade,
  reason text not null check (reason in ('spam','abuse')),
  created_at timestamptz not null default now(),
  primary key (reporter_id, message_id)
);

alter table world_private.world_chat enable row level security;
alter table world_private.world_chat_reports enable row level security;
revoke all on world_private.world_chat, world_private.world_chat_reports from public, anon, authenticated;

create or replace function public.world_chat_read(after_id bigint default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  room integer;
  feed jsonb;
begin
  if who is null then raise exception 'Sign in to chat'; end if;
  select world_id into room from world_private.accounts where user_id=who;
  if room is null then raise exception 'Enter the world first'; end if;
  select coalesce(jsonb_agg(x order by x.id), '[]'::jsonb) into feed from (
    select m.id, m.body, m.created_at, coalesce(p.username, 'Player') as sender, h.code as sender_code,
      (m.sender_id = who) as mine
    from world_private.world_chat m
    left join public.profiles p on p.id = m.sender_id
    left join public.social_handles h on h.user_id = m.sender_id
    where m.world_id = room and not m.hidden and m.id > coalesce(after_id, 0)
      and not exists (select 1 from public.social_blocks b
        where (b.blocker_id = who and b.blocked_id = m.sender_id) or (b.blocker_id = m.sender_id and b.blocked_id = who))
    order by m.id desc limit 50
  ) x;
  return jsonb_build_object('server_now', now(), 'world_id', room, 'messages', feed);
end;
$$;

create or replace function public.world_chat_send(message_body text, request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  room integer;
  msg text := btrim(coalesce(message_body, ''));
  previous world_private.commands;
  signature jsonb := jsonb_build_object('action','world_chat','body',btrim(coalesce(message_body,'')));
  result jsonb;
  new_id bigint;
begin
  if who is null or request_id is null then raise exception 'Sign in to chat'; end if;
  select world_id into room from world_private.accounts where user_id=who for update;
  if room is null then raise exception 'Enter the world first'; end if;
  select * into previous from world_private.commands c where c.owner_id=who and c.request_id=world_chat_send.request_id;
  if found then
    if previous.signature<>signature then raise exception 'Retry token already used'; end if;
    return previous.result;
  end if;
  if char_length(msg) < 1 or char_length(msg) > 200 then raise exception 'Messages are 1 to 200 characters'; end if;
  if exists (select 1 from world_private.world_chat where sender_id=who and created_at>now()-interval '8 seconds') then
    raise exception 'Wait a few seconds before sending again';
  end if;
  if (select count(*) from world_private.world_chat where sender_id=who and created_at>now()-interval '10 minutes')>=20 then
    raise exception 'Chat limit reached. Try again in a few minutes';
  end if;
  if exists (select 1 from world_private.world_chat where sender_id=who and lower(world_private.world_chat.body)=lower(msg) and created_at>now()-interval '1 minute') then
    raise exception 'You just sent that';
  end if;

  insert into world_private.world_chat(world_id, sender_id, body) values (room, who, msg) returning id into new_id;
  delete from world_private.world_chat where world_id=room and id <= new_id - 500;
  result := jsonb_build_object('job_id', null, 'id', new_id);
  insert into world_private.commands(owner_id,request_id,signature,result) values(who,request_id,signature,result);
  return result;
end;
$$;

create or replace function public.world_chat_report(message_id bigint, report_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  m world_private.world_chat;
  room integer;
  reports integer;
begin
  if who is null then raise exception 'Sign in to chat'; end if;
  if report_reason is null or report_reason not in ('spam','abuse') then raise exception 'Choose spam or abuse'; end if;
  select world_id into room from world_private.accounts where user_id=who;
  select * into m from world_private.world_chat c where c.id=world_chat_report.message_id;
  if not found or m.world_id is distinct from room then raise exception 'Message unavailable'; end if;
  if m.sender_id = who then raise exception 'You cannot report your own message'; end if;
  insert into world_private.world_chat_reports(reporter_id, message_id, reason) values (who, m.id, report_reason)
    on conflict do nothing;
  select count(*) into reports from world_private.world_chat_reports r where r.message_id=m.id;
  if reports >= 3 then update world_private.world_chat set hidden=true where id=m.id; end if;
  return jsonb_build_object('reported', true, 'hidden', reports >= 3);
end;
$$;

revoke all on function public.world_chat_read(bigint), public.world_chat_send(text,uuid), public.world_chat_report(bigint,text) from public, anon, authenticated;
grant execute on function public.world_chat_read(bigint), public.world_chat_send(text,uuid), public.world_chat_report(bigint,text) to authenticated;

commit;
