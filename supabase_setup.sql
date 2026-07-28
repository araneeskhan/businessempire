-- Run this in Supabase Dashboard → SQL Editor

-- ── Game saves ───────────────────────────────────────────────────────────────
create table if not exists public.game_saves (
  id           uuid default gen_random_uuid() primary key,
  user_id      uuid references auth.users(id) on delete cascade not null unique,
  save_data    jsonb not null default '{}',
  net_worth    numeric default 0,
  total_earned numeric default 0,
  updated_at   timestamptz default now()
);

alter table public.game_saves enable row level security;

drop policy if exists "Users can read own save" on public.game_saves;
create policy "Users can read own save"
  on public.game_saves for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own save" on public.game_saves;
create policy "Users can insert own save"
  on public.game_saves for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own save" on public.game_saves;
create policy "Users can update own save"
  on public.game_saves for update
  using (auth.uid() = user_id);

-- NOTE: The delete-account Edge Function runs under the service-role key (bypasses RLS),
-- so no user-level DELETE policy is needed for game_saves. The ON DELETE CASCADE on
-- the user_id FK also handles cleanup when the auth user is deleted.

-- ── Profiles (username uniqueness) ───────────────────────────────────────────
create table if not exists public.profiles (
  id         uuid references auth.users(id) on delete cascade primary key,
  username   text not null,
  created_at timestamptz default now()
);

-- A table-level UNIQUE constraint can't target an expression like
-- lower(username) — only a column. A unique index is the only way to get
-- case-insensitive uniqueness here.
create unique index if not exists profiles_username_unique
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

drop policy if exists "Public profiles are viewable" on public.profiles;
create policy "Public profiles are viewable"
  on public.profiles for select using (true);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Auto-create profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(new.raw_user_meta_data->>'username', 'Player_' || substr(new.id::text, 1, 6)))
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RPC: check if a username is already taken (case-insensitive)
create or replace function public.is_username_taken(uname text)
returns boolean language sql security definer set search_path = public as $$
  select exists(
    select 1 from public.profiles where lower(username) = lower(uname)
  );
$$;

-- Client calls this RPC before a session exists (signup form, guest upgrade
-- modal), so anon must be able to execute it — don't rely on default
-- privileges, grant it explicitly.
grant execute on function public.is_username_taken(text) to anon, authenticated;

-- ── Public leaderboard view ───────────────────────────────────────────────────
create or replace view public.leaderboard as
  select
    p.username,
    g.net_worth,
    g.total_earned,
    g.updated_at
  from public.game_saves g
  join public.profiles p on p.id = g.user_id
  order by g.net_worth desc
  limit 100;

grant select on public.leaderboard to anon, authenticated;
