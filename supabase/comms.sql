-- Apply after supabase_setup.sql. Social IDs are public codes, never auth UUIDs.
create table if not exists public.social_handles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))
);

create table if not exists public.social_threads (
  id uuid primary key default gen_random_uuid(),
  member_a uuid not null references auth.users(id) on delete cascade,
  member_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  read_a_at timestamptz not null default now(),
  read_b_at timestamptz not null default now(),
  constraint social_thread_order check (member_a < member_b),
  constraint social_thread_pair unique (member_a, member_b)
);

create table if not exists public.social_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.social_threads(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('text', 'challenge')),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists social_messages_thread_time_idx on public.social_messages(thread_id, created_at desc);
create index if not exists social_messages_sender_time_idx on public.social_messages(sender_id, created_at desc);

create table if not exists public.social_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint social_no_self_block check (blocker_id <> blocked_id)
);

create table if not exists public.social_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references public.social_messages(id) on delete cascade,
  reason text not null check (reason in ('spam', 'abuse')),
  created_at timestamptz not null default now(),
  unique (reporter_id, message_id)
);

alter table public.social_handles enable row level security;
alter table public.social_threads enable row level security;
alter table public.social_messages enable row level security;
alter table public.social_blocks enable row level security;
alter table public.social_reports enable row level security;

-- Clients use the functions below; direct table access remains denied.
revoke all on public.social_handles, public.social_threads, public.social_messages,
  public.social_blocks, public.social_reports from anon, authenticated;

create or replace function public.my_social_code()
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare result text;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  insert into public.social_handles(user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select code into result from public.social_handles where user_id = auth.uid();
  return result;
end;
$$;

create or replace function public.find_social_player(lookup_text text)
returns table(player_code text, username text) language plpgsql security definer
set search_path = public, pg_temp as $$
declare target uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if char_length(trim(lookup_text)) < 3 or char_length(lookup_text) > 24 then return; end if;
  select p.id into target from public.profiles p
    left join public.social_handles h on h.user_id = p.id
    where lower(p.username) = lower(trim(lookup_text)) or h.code = upper(trim(lookup_text))
    limit 1;
  if target is null or target = auth.uid() then return; end if;
  insert into public.social_handles(user_id) values (target) on conflict (user_id) do nothing;
  return query select h.code, p.username from public.social_handles h
    join public.profiles p on p.id = h.user_id where h.user_id = target;
end;
$$;

create or replace function public.list_social_threads()
returns table(thread_id uuid, player_code text, username text, last_body text,
  last_kind text, last_at timestamptz, unread_count bigint, blocked boolean)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  return query
  select t.id, h.code, p.username, coalesce(last_msg.body, ''),
    coalesce(last_msg.kind, 'text'), t.last_message_at,
    (select count(*) from public.social_messages m
      where m.thread_id = t.id and m.sender_id <> auth.uid()
      and m.created_at > case when t.member_a = auth.uid() then t.read_a_at else t.read_b_at end),
    exists (select 1 from public.social_blocks b where b.blocker_id = auth.uid() and b.blocked_id = h.user_id)
  from public.social_threads t
  join public.social_handles h on h.user_id = case when t.member_a = auth.uid() then t.member_b else t.member_a end
  join public.profiles p on p.id = h.user_id
  left join lateral (
    select m.body, m.kind from public.social_messages m
    where m.thread_id = t.id order by m.created_at desc limit 1
  ) last_msg on true
  where t.member_a = auth.uid() or t.member_b = auth.uid()
  order by t.last_message_at desc limit 50;
end;
$$;

create or replace function public.read_social_messages(target_thread uuid)
returns table(message_id uuid, mine boolean, kind text, body text, sent_at timestamptz)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.social_threads t where t.id = target_thread
    and auth.uid() in (t.member_a, t.member_b)
  ) then raise exception 'Thread unavailable'; end if;
  return query select m.id, m.sender_id = auth.uid(), m.kind, m.body, m.created_at
    from public.social_messages m where m.thread_id = target_thread
    order by m.created_at desc limit 100;
end;
$$;

create or replace function public.mark_social_read(target_thread uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  update public.social_threads t set
    read_a_at = case when t.member_a = auth.uid() then now() else t.read_a_at end,
    read_b_at = case when t.member_b = auth.uid() then now() else t.read_b_at end
    where t.id = target_thread and auth.uid() in (t.member_a, t.member_b);
end;
$$;

create or replace function public.send_social_message(recipient_code text, message_kind text, message_body text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare recipient uuid; thread uuid; a uuid; b uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if message_kind not in ('text', 'challenge') or char_length(trim(message_body)) not between 1 and 500 then
    raise exception 'Invalid message';
  end if;
  select user_id into recipient from public.social_handles where code = upper(trim(recipient_code));
  if recipient is null or recipient = auth.uid() then raise exception 'Player unavailable'; end if;
  if exists (select 1 from public.social_blocks where
    (blocker_id = auth.uid() and blocked_id = recipient)
    or (blocker_id = recipient and blocked_id = auth.uid())) then
    raise exception 'Messaging unavailable';
  end if;
  if (select count(*) from public.social_messages
      where sender_id = auth.uid() and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Message limit reached. Try again shortly';
  end if;
  insert into public.social_handles(user_id) values (auth.uid()) on conflict (user_id) do nothing;
  a := least(auth.uid(), recipient); b := greatest(auth.uid(), recipient);
  insert into public.social_threads(member_a, member_b) values (a, b)
    on conflict (member_a, member_b) do nothing;
  select id into thread from public.social_threads where member_a = a and member_b = b;
  insert into public.social_messages(thread_id, sender_id, kind, body)
    values (thread, auth.uid(), message_kind, trim(message_body));
  update public.social_threads set last_message_at = now() where id = thread;
  return thread;
end;
$$;

create or replace function public.block_social_player(player_code text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare target uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select user_id into target from public.social_handles where code = upper(trim(player_code));
  if target is null or target = auth.uid() then raise exception 'Player unavailable'; end if;
  insert into public.social_blocks(blocker_id, blocked_id) values (auth.uid(), target)
    on conflict do nothing;
end;
$$;

create or replace function public.unblock_social_player(player_code text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  delete from public.social_blocks where blocker_id = auth.uid()
    and blocked_id = (select user_id from public.social_handles where code = upper(trim(player_code)));
end;
$$;

create or replace function public.report_social_message(target_message uuid, report_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or report_reason not in ('spam', 'abuse') then raise exception 'Invalid report'; end if;
  if not exists (select 1 from public.social_messages m join public.social_threads t on t.id = m.thread_id
    where m.id = target_message and m.sender_id <> auth.uid()
    and auth.uid() in (t.member_a, t.member_b)) then raise exception 'Message unavailable'; end if;
  insert into public.social_reports(reporter_id, message_id, reason)
    values (auth.uid(), target_message, report_reason) on conflict do nothing;
end;
$$;

revoke all on function public.my_social_code(), public.find_social_player(text),
  public.list_social_threads(), public.read_social_messages(uuid), public.mark_social_read(uuid),
  public.send_social_message(text, text, text), public.block_social_player(text),
  public.unblock_social_player(text), public.report_social_message(uuid, text) from public, anon;
grant execute on function public.my_social_code(), public.find_social_player(text),
  public.list_social_threads(), public.read_social_messages(uuid), public.mark_social_read(uuid),
  public.send_social_message(text, text, text), public.block_social_player(text),
  public.unblock_social_player(text), public.report_social_message(uuid, text) to authenticated;
