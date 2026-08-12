-- Weekly season ladder. Run this in the Supabase SQL editor before shipping
-- the season feature; src/lib/seasonLadder.ts degrades gracefully until it
-- exists, so the app is safe to run without it.
--
-- One row per (player, season). `season_id` is derived client-side from the
-- wall clock (see src/data/season.ts) — there is no server tick and no cron,
-- which is deliberate: the schedule is pure arithmetic from a fixed epoch, so
-- every client agrees without anything needing to run on a timer.

create table if not exists public.season_scores (
  user_id     uuid        not null references auth.users(id) on delete cascade,
  season_id   integer     not null,
  username    text        not null default 'Anonymous',
  score       bigint      not null default 0 check (score >= 0),
  tier        text        not null default 'unranked',
  updated_at  timestamptz not null default now(),
  primary key (user_id, season_id)
);

-- The only query shapes the client issues: top-N within a season, and an exact
-- head-count of players above a score within a season. Both are covered by one
-- composite index.
create index if not exists season_scores_rank_idx
  on public.season_scores (season_id, score desc);

alter table public.season_scores enable row level security;

-- The board is public — that is the point of a ladder.
drop policy if exists "season scores are readable by everyone" on public.season_scores;
create policy "season scores are readable by everyone"
  on public.season_scores for select
  using (true);

-- ...but a player may only ever write their OWN row. Without this a client
-- could upsert any user_id and rewrite the whole board, since the anon key is
-- shipped inside the app and must be assumed public.
drop policy if exists "players write only their own score" on public.season_scores;
create policy "players write only their own score"
  on public.season_scores for insert
  with check (auth.uid() = user_id);

drop policy if exists "players update only their own score" on public.season_scores;
create policy "players update only their own score"
  on public.season_scores for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
