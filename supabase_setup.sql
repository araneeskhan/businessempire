-- Run this in Supabase Dashboard → SQL Editor

-- ── Game saves ───────────────────────────────────────────────────────────────
create table if not exists public.game_saves (
  id             uuid default gen_random_uuid() primary key,
  user_id        uuid references auth.users(id) on delete cascade not null unique,
  save_data      jsonb not null default '{}',
  net_worth      numeric default 0,
  total_earned   numeric default 0,
  prestige_count integer default 0,
  updated_at     timestamptz default now()
);

-- Migration for an EXISTING deployed database — `create table if not exists`
-- above no-ops on one, so this adds the column that pre-existing installs are
-- missing. Idempotent, safe to re-run. Must run before the `leaderboard` view
-- below, since that view selects prestige_count.
alter table public.game_saves add column if not exists prestige_count integer default 0;

-- New-player shield: epoch-ms the account's 72h raid immunity lapses, or null
-- if it's permanently broken (the player attacked someone) or was never set
-- (a save from before this column existed — treated as "not shielded", which
-- is correct: an existing account's real gameStartTime is already long past
-- 72h old). Pushed alongside save_data on every sync so OTHER players'
-- clients can exclude this account from their own ghost-target list without
-- reading save_data's jsonb blob — see fetchLeaderboard() in useCloudSync.ts.
alter table public.game_saves add column if not exists army_shield_until bigint;
create index if not exists game_saves_net_worth_idx on public.game_saves (net_worth desc);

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

-- Own-row only. This used to be `using (true)`, which let ANYONE holding the
-- anon key (it ships in the client, by design) enumerate every account's auth
-- UUID and username. Nothing needed that: the client never selects from
-- `profiles` at all — it reads the public `leaderboard` view, and checks
-- username availability through the SECURITY DEFINER `is_username_taken` RPC.
-- Both bypass this policy, so narrowing it costs no functionality.
drop policy if exists "Public profiles are viewable" on public.profiles;
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles for select
  using (auth.uid() = id);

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
  on conflict (id) do nothing;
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
-- `create or replace view` can only APPEND columns at the end — it errors if
-- the new select list reorders/renames an existing column (here, inserting
-- prestige_count before updated_at shifts updated_at's position). Drop first
-- so this is safe to re-run regardless of column order.
--
-- `security_invoker = false` is stated EXPLICITLY rather than left to the
-- Postgres default. It is what makes the public leaderboard work at all: the
-- view runs as its owner, so it can read across every row of `game_saves`
-- and `profiles` without the caller's RLS applying. Leaving it implicit means
-- the leaderboard silently breaks for every player the day that default
-- changes or someone recreates the view with `security_invoker = on` — and
-- the own-row `profiles` policy above now depends on this being definer.
--
-- The exposed column list is the privacy contract: username, net worth, total
-- earned, prestige count, shield expiry, avatar_id, empire_name, last update.
-- No sensitive save_data, no email, no user_id. That matches what the in-app
-- Privacy Policy tells players is public.
drop view if exists public.leaderboard;
create view public.leaderboard with (security_invoker = false) as
  select
    p.username,
    g.net_worth,
    g.total_earned,
    g.prestige_count,
    g.army_shield_until,
    coalesce(g.save_data->>'avatarId', 'don') as avatar_id,
    coalesce(g.save_data->>'empireNamee', p.username) as empire_name,
    g.updated_at
  from public.game_saves g
  join public.profiles p on p.id = g.user_id;

grant select on public.leaderboard to anon, authenticated;
