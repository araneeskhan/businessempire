/**
 * season — the weekly ranked ladder.
 *
 * ── Pure and store-free, like `combat.ts` and `nemesis.ts` ─────────────────
 * No zustand, no React, no `Date.now()`. Every function takes the clock as an
 * argument, which is what makes the rollover logic testable — and rollover is
 * precisely the part that is impossible to exercise by hand, because you would
 * have to wait a week to see it once.
 *
 * ── The window is DERIVED, never stored ────────────────────────────────────
 * A season is a fixed 7-day slice counted from a known Monday-00:00-UTC epoch.
 * Every client computes the same season id from the wall clock alone, so the
 * ladder needs no server tick to roll over and a player who is offline across
 * a boundary comes back into the correct season automatically.
 *
 * Storing `seasonEndsAt` in the save instead would let a player's clock drift
 * (or a deliberately-set clock) desync them from everyone else's week and,
 * worse, would need a migration every time the schedule changed.
 *
 * ── The one hard rule: REWARDS ARE COSMETIC ────────────────────────────────
 * Titles and frames. Never income, never multipliers, never currency.
 *
 * A weekly ladder that grants power compounds: miss one week and you are
 * permanently behind everyone who did not, forever, with no way to catch up.
 * That turns an idle game into a job with a shift rota, and it is the single
 * most common way live-ops kills retention instead of helping it. Cosmetics
 * make the ladder genuinely optional — which is the only honest way to ship a
 * treadmill into a game whose core loop is meant to run while you are away.
 */

/** 2024-01-01 was a Monday. Seasons start Monday 00:00 UTC. */
export const SEASON_EPOCH = Date.UTC(2024, 0, 1);
export const SEASON_MS = 7 * 24 * 60 * 60 * 1000;

/** Which season a moment falls in. Season 1 begins at the epoch. */
export function seasonIdAt(now: number): number {
  if (!Number.isFinite(now) || now <= SEASON_EPOCH) return 1;
  return Math.floor((now - SEASON_EPOCH) / SEASON_MS) + 1;
}

export interface SeasonWindow {
  id: number;
  startsAt: number;
  endsAt: number;
}

export function seasonWindow(id: number): SeasonWindow {
  const safe = Math.max(1, Math.floor(id));
  const startsAt = SEASON_EPOCH + (safe - 1) * SEASON_MS;
  return { id: safe, startsAt, endsAt: startsAt + SEASON_MS };
}

/** Milliseconds until the current season closes. Never negative. */
export function timeLeftMs(now: number): number {
  const w = seasonWindow(seasonIdAt(now));
  return Math.max(0, w.endsAt - now);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tiers
// ─────────────────────────────────────────────────────────────────────────────

export type SeasonTierId = 'unranked' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';

export interface SeasonTier {
  id: SeasonTierId;
  name: string;
  /** Minimum season score to hold this tier. */
  min: number;
  /** A skin material name — the frame colour, and the only thing you "win". */
  material: string;
  /** Cosmetic title awarded on reaching the tier. */
  title: string;
}

/**
 * Thresholds climb by ~100× a step because so does the economy: a player in
 * the space-station tier earns four orders of magnitude more per second than
 * one buying their second office. Linear bands would put everyone past
 * mid-game in the top tier permanently, which is the same "structurally
 * unbeatable" failure `rivals.ts` documents, pointed the other way.
 */
export const SEASON_TIERS: SeasonTier[] = [
  { id: 'unranked', name: 'Unranked', min: 0,     material: 'slate',  title: '' },
  { id: 'bronze',   name: 'Bronze',   min: 1e5,   material: 'orange', title: 'Contender' },
  { id: 'silver',   name: 'Silver',   min: 1e7,   material: 'steel',  title: 'Operator' },
  { id: 'gold',     name: 'Gold',     min: 1e9,   material: 'gold',   title: 'Magnate' },
  { id: 'platinum', name: 'Platinum', min: 1e11,  material: 'teal',   title: 'Kingmaker' },
  { id: 'diamond',  name: 'Diamond',  min: 1e13,  material: 'blue',   title: 'Untouchable' },
];

export function tierFor(score: number): SeasonTier {
  const s = Number.isFinite(score) ? Math.max(0, score) : 0;
  let out = SEASON_TIERS[0];
  for (const t of SEASON_TIERS) if (s >= t.min) out = t;
  return out;
}

/** The next tier up, or null at the top. */
export function nextTier(score: number): SeasonTier | null {
  const cur = tierFor(score);
  const i = SEASON_TIERS.findIndex(t => t.id === cur.id);
  return SEASON_TIERS[i + 1] ?? null;
}

/** 0–1 progress toward the next tier. 1 at the top tier. */
export function tierProgress(score: number): number {
  const cur = tierFor(score);
  const nxt = nextTier(score);
  if (!nxt) return 1;
  const span = nxt.min - cur.min;
  if (span <= 0) return 1;
  return Math.min(1, Math.max(0, (Math.max(0, score) - cur.min) / span));
}

// ─────────────────────────────────────────────────────────────────────────────
// Score
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A season score is what you earned DURING the season, never lifetime total.
 *
 * Ranking on lifetime total would make the ladder a straight restatement of
 * the all-time leaderboard, permanently frozen in the order players installed
 * the game — a new player could never move on it, so it would give them no
 * reason to look. A per-season delta resets the race every week, which is the
 * entire point of having weeks.
 */
export function seasonScore(totalEarned: number, anchorTotalEarned: number): number {
  const delta = (Number.isFinite(totalEarned) ? totalEarned : 0)
    - (Number.isFinite(anchorTotalEarned) ? anchorTotalEarned : 0);
  return Math.max(0, delta);
}

// ─────────────────────────────────────────────────────────────────────────────
// Rewards
// ─────────────────────────────────────────────────────────────────────────────

export interface SeasonReward {
  tier: SeasonTierId;
  title: string;
  material: string;
}

/**
 * Everything a tier grants. Cosmetic by construction — this type has no field
 * that could carry money, a multiplier or an item, and it must not gain one.
 * See the rule in the header.
 */
export function rewardsFor(tierId: SeasonTierId): SeasonReward | null {
  const t = SEASON_TIERS.find(x => x.id === tierId);
  if (!t || !t.title) return null;
  return { tier: t.id, title: t.title, material: t.material };
}

/** Every tier the player has earned at this score and may still claim. */
export function claimableTiers(score: number, alreadyClaimed: SeasonTierId[]): SeasonTierId[] {
  const reached = SEASON_TIERS.filter(t => t.min > 0 && score >= t.min).map(t => t.id);
  return reached.filter(id => !alreadyClaimed.includes(id));
}

// ─────────────────────────────────────────────────────────────────────────────
// Rollover
// ─────────────────────────────────────────────────────────────────────────────

export interface SeasonHistoryEntry {
  seasonId: number;
  score: number;
  tier: SeasonTierId;
  /** Best rank seen while the season was live, or null if never fetched. */
  rank: number | null;
}

/**
 * Whether the stored season is stale, and what the new one is.
 *
 * Returns a plain decision rather than mutating anything, so the slice stays a
 * thin applier and this stays testable without a store.
 */
export interface RolloverDecision {
  rolled: boolean;
  newSeasonId: number;
  /** Present only when `rolled` — the row to append to history. */
  archive: SeasonHistoryEntry | null;
}

export function checkRollover(
  storedSeasonId: number,
  now: number,
  score: number,
  bestRank: number | null,
): RolloverDecision {
  const current = seasonIdAt(now);
  if (storedSeasonId === current) {
    return { rolled: false, newSeasonId: current, archive: null };
  }
  // A player gone for a month skips several seasons. Only the one they were
  // actually playing gets archived — inventing empty rows for the weeks they
  // were away would bury their real result in noise.
  return {
    rolled: true,
    newSeasonId: current,
    archive: {
      seasonId: storedSeasonId,
      score: Math.max(0, score),
      tier: tierFor(score).id,
      rank: bestRank,
    },
  };
}

/** History cap — a year of weeks is plenty and bounds the save. */
export const MAX_SEASON_HISTORY = 52;

export function pushHistory(
  history: SeasonHistoryEntry[], entry: SeasonHistoryEntry,
): SeasonHistoryEntry[] {
  if (history.some(h => h.seasonId === entry.seasonId)) return history;
  return [entry, ...history].slice(0, MAX_SEASON_HISTORY);
}
