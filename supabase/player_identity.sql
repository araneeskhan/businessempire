-- Apply after supabase_setup.sql and supabase/comms.sql.
-- Repairs missing identities without replacing usernames, IDs, or saves.
begin;

do $$
begin
  if to_regclass('public.profiles') is null or to_regclass('public.game_saves') is null
    or to_regclass('public.social_handles') is null then
    raise exception 'Apply supabase_setup.sql and supabase/comms.sql before player_identity.sql';
  end if;
end;
$$;

create schema if not exists identity_private;
revoke all on schema identity_private from public, anon, authenticated;

create or replace function identity_private.clean_name(value text)
returns text language sql immutable set search_path = '' as $$
  select trim(regexp_replace(regexp_replace(coalesce(value, ''),
    '[[:cntrl:]\u202a-\u202e\u2066-\u2069]', '', 'g'), '[[:space:]]+', ' ', 'g'));
$$;

create or replace function identity_private.ensure_profile(who uuid, strict_name boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb;
  joined timestamptz;
  candidate text;
  fallback_name text := 'Player_' || substr(replace(who::text, '-', ''), 1, 16);
begin
  select u.raw_user_meta_data, u.created_at into meta, joined from auth.users u where u.id = who;
  if not found then raise exception 'Account unavailable'; end if;
  if exists(select 1 from public.profiles p where p.id = who) then
    insert into public.social_handles(user_id) values (who) on conflict (user_id) do nothing;
    return;
  end if;
  candidate := identity_private.clean_name(meta->>'username');
  if candidate <> '' and char_length(candidate) not between 2 and 24 and strict_name then
    raise exception 'Player name must be 2 to 24 characters';
  end if;
  if char_length(candidate) not between 2 and 24 then candidate := fallback_name; end if;
  begin
    insert into public.profiles(id, username, created_at) values (who, candidate, joined)
      on conflict (id) do nothing;
  exception when unique_violation then
    if strict_name then raise exception 'Player name already taken'; end if;
    insert into public.profiles(id, username, created_at) values (who, fallback_name, joined)
      on conflict (id) do nothing;
  end;
  insert into public.social_handles(user_id) values (who) on conflict (user_id) do nothing;
end;
$$;

revoke all on function identity_private.clean_name(text) from public, anon, authenticated;
revoke all on function identity_private.ensure_profile(uuid, boolean) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform identity_private.ensure_profile(new.id, true);
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

do $$
declare who uuid;
begin
  for who in select u.id from auth.users u left join public.profiles p on p.id = u.id where p.id is null loop
    perform identity_private.ensure_profile(who);
  end loop;
end;
$$;
insert into public.social_handles(user_id) select p.id from public.profiles p
  on conflict (user_id) do nothing;

create or replace function public.is_username_taken(uname text)
returns boolean language sql security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p
    where lower(p.username) = lower(identity_private.clean_name(uname)));
$$;
revoke all on function public.is_username_taken(text) from public;
grant execute on function public.is_username_taken(text) to anon, authenticated;

create or replace function public.ensure_player_identity()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid(); result jsonb;
begin
  if who is null then raise exception 'Sign in required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text, 31428));
  perform identity_private.ensure_profile(who);
  select jsonb_build_object(
    'username', p.username, 'player_code', h.code, 'joined_at', coalesce(p.created_at, u.created_at),
    'empire_name', coalesce(nullif(identity_private.clean_name(g.save_data->>'empireNamee'), ''),
      nullif(identity_private.clean_name(u.raw_user_meta_data->>'empire_name'), ''), 'My Empire'),
    'avatar_id', coalesce(nullif(g.save_data->>'avatarId', ''), nullif(u.raw_user_meta_data->>'avatar_id', ''), 'don'),
    'player_bio', left(coalesce(g.save_data->>'playerBio', u.raw_user_meta_data->>'player_bio', ''), 80),
    'email_confirmed', u.email_confirmed_at is not null
  ) into result
  from public.profiles p join auth.users u on u.id = p.id
  join public.social_handles h on h.user_id = p.id
  left join public.game_saves g on g.user_id = p.id where p.id = who;
  return result;
end;
$$;
revoke all on function public.ensure_player_identity() from public, anon;
grant execute on function public.ensure_player_identity() to authenticated;

commit;
