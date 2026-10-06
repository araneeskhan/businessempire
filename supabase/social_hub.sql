-- Apply after supabase_setup.sql and supabase/comms.sql.
-- Public directory responses deliberately omit auth UUIDs, email and save data.
begin;

do $$
begin
  if to_regclass('public.profiles') is null or to_regclass('public.game_saves') is null then
    raise exception using message = 'Social Hub setup requires the base game schema.',
      hint = 'Run the complete supabase_setup.sql in this project first.';
  end if;
  if to_regclass('public.social_handles') is null or to_regclass('public.social_blocks') is null then
    raise exception using message = 'Social Hub setup requires the Community schema (social_handles and social_blocks).',
      hint = 'Run the complete supabase/comms.sql before retrying supabase/social_hub.sql.';
  end if;
end;
$$;

insert into public.social_handles(user_id)
select p.id from public.profiles p
on conflict (user_id) do nothing;

create or replace function public.ensure_social_handle()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.social_handles(user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_profile_social_handle on public.profiles;
create trigger on_profile_social_handle after insert on public.profiles
  for each row execute function public.ensure_social_handle();

create table if not exists public.social_friends (
  member_a uuid not null references auth.users(id) on delete cascade,
  member_b uuid not null references auth.users(id) on delete cascade,
  requester_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (member_a, member_b),
  constraint social_friends_order check (member_a < member_b),
  constraint social_friends_requester check (requester_id in (member_a, member_b))
);
create index if not exists social_friends_requester_time_idx
  on public.social_friends(requester_id, created_at desc);
create index if not exists social_friends_member_b_idx on public.social_friends(member_b);
alter table public.social_friends enable row level security;
revoke all on public.social_friends from anon, authenticated;
-- Upgrade an earlier draft without dropping friendship rows.
alter table public.social_friends drop constraint if exists social_friends_status_check;
alter table public.social_friends add constraint social_friends_status_check
  check (status in ('pending', 'accepted', 'rejected'));

create or replace function public.remove_friendship_on_block()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.social_friends
    where member_a = least(new.blocker_id, new.blocked_id)
      and member_b = greatest(new.blocker_id, new.blocked_id);
  return new;
end;
$$;
drop trigger if exists on_social_block_remove_friend on public.social_blocks;
create trigger on_social_block_remove_friend after insert on public.social_blocks
  for each row execute function public.remove_friendship_on_block();

create or replace function public.list_social_players(
  search_text text default '', page_offset integer default 0, page_size integer default 30
)
returns table(player_code text, username text, empire_name text, avatar_id text,
  joined_at timestamptz, relationship text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare q text := trim(coalesce(search_text, ''));
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if char_length(q) > 40 then raise exception 'Search is too long'; end if;
  return query
  select h.code, p.username,
    coalesce(nullif(g.save_data->>'empireNamee', ''), p.username),
    coalesce(nullif(g.save_data->>'avatarId', ''), 'don'), p.created_at,
    case when f.status = 'accepted' then 'accepted'
         when f.status = 'pending' and f.requester_id = auth.uid() then 'outgoing'
         when f.status = 'pending' then 'incoming'
         else 'none' end
  from public.profiles p
  join public.social_handles h on h.user_id = p.id
  left join public.game_saves g on g.user_id = p.id
  left join public.social_friends f on f.member_a = least(auth.uid(), p.id)
    and f.member_b = greatest(auth.uid(), p.id)
  where p.id <> auth.uid()
    and (q = '' or position(lower(q) in lower(p.username)) > 0 or h.code like upper(q) || '%')
    and not exists (select 1 from public.social_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = auth.uid()))
  order by lower(p.username), p.id
  limit least(greatest(coalesce(page_size, 30), 1), 30)
  offset least(greatest(coalesce(page_offset, 0), 0), 10000);
end;
$$;

create or replace function public.list_social_friends()
returns table(player_code text, username text, empire_name text, avatar_id text,
  joined_at timestamptz, relationship text)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  return query
  select h.code, p.username,
    coalesce(nullif(g.save_data->>'empireNamee', ''), p.username),
    coalesce(nullif(g.save_data->>'avatarId', ''), 'don'), p.created_at,
    case when f.status = 'accepted' then 'accepted'
         when f.requester_id = auth.uid() then 'outgoing'
         else 'incoming' end
  from public.social_friends f
  join public.profiles p on p.id = case when f.member_a = auth.uid() then f.member_b else f.member_a end
  join public.social_handles h on h.user_id = p.id
  left join public.game_saves g on g.user_id = p.id
  where auth.uid() in (f.member_a, f.member_b)
    and f.status in ('pending', 'accepted')
    and not exists (select 1 from public.social_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = auth.uid()))
  order by case when f.status = 'pending' and f.requester_id <> auth.uid() then 0
                when f.status = 'accepted' then 1 else 2 end,
    f.updated_at desc, lower(p.username)
  limit 200;
end;
$$;

create or replace function public.request_social_friend(player_code text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare target uuid; a uuid; b uuid; existing public.social_friends%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select h.user_id into target from public.social_handles h where h.code = upper(trim(player_code));
  if target is null or target = auth.uid() then raise exception 'Player unavailable'; end if;
  if exists (select 1 from public.social_blocks x where
    (x.blocker_id = auth.uid() and x.blocked_id = target)
    or (x.blocker_id = target and x.blocked_id = auth.uid())) then
    raise exception 'Player unavailable';
  end if;
  a := least(auth.uid(), target); b := greatest(auth.uid(), target);
  perform pg_advisory_xact_lock(hashtext(a::text || b::text));
  select * into existing from public.social_friends f
    where f.member_a = a and f.member_b = b for update;
  if found then
    if existing.status = 'pending' and existing.requester_id = target then
      update public.social_friends f set status = 'accepted', updated_at = now()
        where f.member_a = a and f.member_b = b;
    elsif existing.status = 'rejected' then
      if existing.updated_at > now() - interval '1 day' then
        raise exception 'Wait before sending another request';
      end if;
      if (select count(*) from public.social_friends f
          where f.requester_id = auth.uid() and f.created_at > now() - interval '1 day') >= 30 then
        raise exception 'Friend request limit reached. Try again tomorrow';
      end if;
      update public.social_friends f set status = 'pending', requester_id = auth.uid(),
        created_at = now(), updated_at = now() where f.member_a = a and f.member_b = b;
    end if;
    return;
  end if;
  if (select count(*) from public.social_friends f
      where f.requester_id = auth.uid() and f.created_at > now() - interval '1 day') >= 30 then
    raise exception 'Friend request limit reached. Try again tomorrow';
  end if;
  insert into public.social_friends(member_a, member_b, requester_id) values (a, b, auth.uid());
end;
$$;

create or replace function public.respond_social_friend(player_code text, accept boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare target uuid; a uuid; b uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select h.user_id into target from public.social_handles h where h.code = upper(trim(player_code));
  if target is null then raise exception 'Request unavailable'; end if;
  a := least(auth.uid(), target); b := greatest(auth.uid(), target);
  if not exists (select 1 from public.social_friends f where f.member_a = a and f.member_b = b
    and f.status = 'pending' and f.requester_id = target) then
    raise exception 'Request unavailable';
  end if;
  if accept then
    update public.social_friends f set status = 'accepted', updated_at = now()
      where f.member_a = a and f.member_b = b and f.status = 'pending' and f.requester_id = target;
  else
    update public.social_friends f set status = 'rejected', updated_at = now()
      where f.member_a = a and f.member_b = b and f.status = 'pending' and f.requester_id = target;
  end if;
end;
$$;

create or replace function public.remove_social_friend(player_code text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare target uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select h.user_id into target from public.social_handles h where h.code = upper(trim(player_code));
  if target is null then return; end if;
  update public.social_friends f set status = 'rejected', updated_at = now()
    where f.member_a = least(auth.uid(), target) and f.member_b = greatest(auth.uid(), target)
      and f.status = 'pending' and f.requester_id = auth.uid();
  delete from public.social_friends f where f.member_a = least(auth.uid(), target)
    and f.member_b = greatest(auth.uid(), target) and f.status = 'accepted';
end;
$$;

-- Existing direct-message clients are upgraded to the same friendship rule.
create or replace function public.send_social_message(recipient_code text, message_kind text, message_body text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare recipient uuid; thread uuid; a uuid; b uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if message_kind not in ('text', 'challenge') or char_length(trim(message_body)) not between 1 and 500 then
    raise exception 'Invalid message';
  end if;
  select h.user_id into recipient from public.social_handles h where h.code = upper(trim(recipient_code));
  if recipient is null or recipient = auth.uid() then raise exception 'Player unavailable'; end if;
  if exists (select 1 from public.social_blocks x where
    (x.blocker_id = auth.uid() and x.blocked_id = recipient)
    or (x.blocker_id = recipient and x.blocked_id = auth.uid())) then
    raise exception 'Messaging unavailable';
  end if;
  a := least(auth.uid(), recipient); b := greatest(auth.uid(), recipient);
  if not exists (select 1 from public.social_friends f
      where f.member_a = a and f.member_b = b and f.status = 'accepted') then
    raise exception 'Add this player as a friend before messaging';
  end if;
  if (select count(*) from public.social_messages m
      where m.sender_id = auth.uid() and m.created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Message limit reached. Try again shortly';
  end if;
  insert into public.social_threads(member_a, member_b) values (a, b)
    on conflict (member_a, member_b) do nothing;
  select t.id into thread from public.social_threads t where t.member_a = a and t.member_b = b;
  insert into public.social_messages(thread_id, sender_id, kind, body)
    values (thread, auth.uid(), message_kind, trim(message_body));
  update public.social_threads t set last_message_at = now() where t.id = thread;
  return thread;
end;
$$;

revoke all on function public.list_social_players(text, integer, integer),
  public.list_social_friends(), public.request_social_friend(text),
  public.respond_social_friend(text, boolean), public.remove_social_friend(text)
  from public, anon;
grant execute on function public.list_social_players(text, integer, integer),
  public.list_social_friends(), public.request_social_friend(text),
  public.respond_social_friend(text, boolean), public.remove_social_friend(text)
  to authenticated;

revoke all on function public.ensure_social_handle(), public.remove_friendship_on_block() from public, anon, authenticated;
commit;
