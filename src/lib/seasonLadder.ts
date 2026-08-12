/**
 * seasonLadder — the Supabase side of the weekly ladder.
 *
 * Kept out of `useCloudSync.ts` because that file owns SAVE sync (a private,
 * whole-blob push/pull keyed to the user). This is a public, per-season
 * scoreboard with different access rules and a different lifetime, and the two
 * should not share a failure mode.
 *
 * ── Requires a table. See `supabase/season_scores.sql`. ────────────────────
 * Every function here degrades to a null/empty result rather than throwing, so
 * the ladder UI can render "unavailable" and the rest of the game is unaffected
 * if the table is missing or the device is offline.
 */
import { supabase } from './supabase';

export interface SeasonScoreRow {
  season_id: number;
  username: string;
  score: number;
  tier: string;
  updated_at: string;
}

/**
 * Upsert this player's score for the current season.
 *
 * The primary key is (season_id, user_id), so a player holds exactly one row
 * per season and re-submitting overwrites rather than accumulating.
 */
export async function submitSeasonScore(
  userId: string, seasonId: number, username: string, score: number, tier: string,
): Promise<boolean> {
  if (!userId || !Number.isFinite(score) || score < 0) return false;
  const { error } = await supabase.from('season_scores').upsert(
    {
      user_id: userId,
      season_id: seasonId,
      username,
      // Round: the column is bigint and JS floats past 2^53 are not exact
      // anyway. Ranking does not need sub-dollar precision.
      score: Math.floor(Math.min(score, Number.MAX_SAFE_INTEGER)),
      tier,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,season_id' },
  );
  return !error;
}

export async function fetchSeasonLeaderboard(
  seasonId: number, limit = 100,
): Promise<{ rows: SeasonScoreRow[]; error: boolean }> {
  const { data, error } = await supabase
    .from('season_scores')
    .select('season_id, username, score, tier, updated_at')
    .eq('season_id', seasonId)
    .order('score', { ascending: false })
    .limit(limit);
  return { rows: (data as SeasonScoreRow[] | null) ?? [], error: !!error };
}

/**
 * True rank within the season, independent of the top-N window — an exact
 * head-count rather than fetching every row, so it stays cheap at any scale.
 * Mirrors `fetchMyRank` in useCloudSync.ts.
 */
export async function fetchSeasonRank(seasonId: number, score: number): Promise<number | null> {
  const { count, error } = await supabase
    .from('season_scores')
    .select('*', { count: 'exact', head: true })
    .eq('season_id', seasonId)
    .gt('score', Math.floor(score));
  if (error || count === null) return null;
  return count + 1;
}
