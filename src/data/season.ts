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

import type { GlyphName, MaterialName } from '../components/ui3d';

/** 2024-01-01 was a Monday. Seasons start Monday 00:00 UTC. */
export const SEASON_EPOCH = Date.UTC(2024, 0, 1);
export const SEASON_MS = 7 * 24 * 60 * 60 * 1000;

export interface SeasonMutator {
  id: string;
  name: string;
  emoji: string;
  glyph: GlyphName;
  material: MaterialName;
  tagline: string;
  description: string;
  modifierBadge: string;
}

export const SEASON_MUTATORS: SeasonMutator[] = [
  {
    id: 'bull_mania',
    name: 'Bull Market Mania',
    emoji: '🐂',
    glyph: 'trending',
    material: 'green',
    tagline: 'High Equity Volatility & Cheap Trading',
    description: 'Stock volatility increases by 50%, trading transaction fees slashed to 1%.',
    modifierBadge: 'VOL +50% · FEES -50%',
  },
  {
    id: 'supply_crunch',
    name: 'Supply Chain Crunch',
    emoji: '🚢',
    glyph: 'plane',
    material: 'orange',
    tagline: 'Export Commodity Boom',
    description: 'Heavy industry finished goods export prices +100%, input materials cost +40%.',
    modifierBadge: 'EXPORTS 2× · INPUTS +40%',
  },
  {
    id: 'deregulation',
    name: 'The Deregulation Blitz',
    emoji: '🏛️',
    glyph: 'briefcase',
    material: 'purple',
    tagline: 'Political Influence & Offshore Haven Surge',
    description: 'Offshore haven annual retainers slashed 40%; Political PAC bills last 50% longer.',
    modifierBadge: 'HAVENS -40% · BILLS +50%',
  },
  {
    id: 'gold_standard',
    name: 'The Sovereign Gold Standard',
    emoji: '🪙',
    glyph: 'coins',
    material: 'gold',
    tagline: 'Safe Haven Bullion Hegemony',
    description: 'Collectible vault trophies appreciate at 2× speed; $GOLD dividend doubled.',
    modifierBadge: 'APPRAISAL 2× · GOLD 2×',
  },
  {
    id: 'silicon_breakthrough',
    name: 'Silicon Valley Breakthrough',
    emoji: '💻',
    glyph: 'terminal',
    material: 'teal',
    tagline: 'Deep Tech & Semiconductor Surge',
    description: 'Tech Venture contract payouts +35%; Microchip factory output +50%.',
    modifierBadge: 'VENTURES +35% · CHIPS +50%',
  },
  {
    id: 'great_deflation',
    name: 'The Great Deflation',
    emoji: '📉',
    glyph: 'target',
    material: 'blue',
    tagline: 'Cheaper Expansion, Tighter Margins',
    description: 'Commercial property expansion cost reduced by 25%; global baseline income -15%.',
    modifierBadge: 'PROPERTY -25% · INCOME -15%',
  },
];

export function mutatorForSeason(seasonId: number): SeasonMutator {
  const safeId = Math.max(1, Math.floor(seasonId));
  return SEASON_MUTATORS[(safeId - 1) % SEASON_MUTATORS.length];
}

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

export const TIER_TROPHIES: Partial<Record<SeasonTierId, string>> = {
  gold: 'trophy_sovereign_seal',
  platinum: 'trophy_gilded_bull',
  diamond: 'trophy_syndicate_cup',
};

/**
 * Everything a tier grants. Cosmetic titles and trophy room clout by construction —
 * no field that could carry money or income multipliers.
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

// ─────────────────────────────────────────────────────────────────────────────
// Syndicate Rivals & Division Simulation
// ─────────────────────────────────────────────────────────────────────────────

export interface SyndicateRival {
  id: string;
  name: string;
  title: string;
  avatarGlyph: GlyphName;
  material: MaterialName;
  scoreMult: number;
}

export const SYNDICATE_RIVALS: SyndicateRival[] = [
  { id: 'riv_1', name: 'Lord Sterling Vance', title: 'Mayfair Family Office', avatarGlyph: 'crown', material: 'gold', scoreMult: 1.15 },
  { id: 'riv_2', name: 'Evelyn Cross', title: 'Manhattan Arbitrage Hedge', avatarGlyph: 'gem', material: 'teal', scoreMult: 1.05 },
  { id: 'riv_3', name: 'Kazuo Takahashi', title: 'Ginza Robotics Venture', avatarGlyph: 'terminal', material: 'blue', scoreMult: 0.95 },
  { id: 'riv_4', name: 'Sheikh Hamdan Al-Zayed', title: 'Gulf Sovereign Fund', avatarGlyph: 'trophy', material: 'orange', scoreMult: 0.90 },
  { id: 'riv_5', name: 'Dmitri Volkov', title: 'Black Sea Maritime Transport', avatarGlyph: 'factory', material: 'steel', scoreMult: 0.85 },
  { id: 'riv_6', name: 'Elena Rostova', title: 'Geneva Private Fiduciary', avatarGlyph: 'shield', material: 'purple', scoreMult: 0.78 },
  { id: 'riv_7', name: 'Julian Drake', title: 'Vanguard Aerospace Capital', avatarGlyph: 'rocket', material: 'indigo', scoreMult: 0.72 },
  { id: 'riv_8', name: 'Camilla Valenti', title: 'Milan Luxury Conglomerate', avatarGlyph: 'star', material: 'red', scoreMult: 0.65 },
  { id: 'riv_9', name: 'Viktor Thorne', title: 'Zurich Offshore Trust', avatarGlyph: 'briefcase', material: 'slate', scoreMult: 0.58 },
  { id: 'riv_10', name: 'Marcus Sterling', title: 'Belgravia Holdings', avatarGlyph: 'money', material: 'gold', scoreMult: 0.50 },
  { id: 'riv_11', name: 'Chloe Dubois', title: 'Paris Private Equity', avatarGlyph: 'medal', material: 'steel', scoreMult: 0.44 },
  { id: 'riv_12', name: 'Kenji Sato', title: 'Tokyo Autonomous Fleet', avatarGlyph: 'plane', material: 'blue', scoreMult: 0.38 },
  { id: 'riv_13', name: 'Arthur Pendelton', title: 'Westminster Merchant Bank', avatarGlyph: 'property', material: 'teal', scoreMult: 0.32 },
  { id: 'riv_14', name: 'Sophia Chen', title: 'Shenzhen Silicon Foundry', avatarGlyph: 'terminal', material: 'green', scoreMult: 0.28 },
  { id: 'riv_15', name: 'Gabriel Santana', title: 'São Paulo Agro-Industrial', avatarGlyph: 'factory', material: 'orange', scoreMult: 0.22 },
  { id: 'riv_16', name: 'Oliver Hayes', title: 'Boston Bio-Pharma Capital', avatarGlyph: 'sparkle', material: 'purple', scoreMult: 0.18 },
  { id: 'riv_17', name: 'Nadia Petrova', title: 'Cyprus Shipping Syndicate', avatarGlyph: 'coins', material: 'gold', scoreMult: 0.14 },
  { id: 'riv_18', name: 'Sebastian Meyer', title: 'Frankfurt Industrial Fiduciary', avatarGlyph: 'gear', material: 'slate', scoreMult: 0.10 },
  { id: 'riv_19', name: 'Lucas Rossi', title: 'Monaco Private Wealth', avatarGlyph: 'crown', material: 'teal', scoreMult: 0.08 },
];

export interface DivisionLeaderboardEntry {
  id: string;
  name: string;
  title: string;
  avatarGlyph: GlyphName;
  material: MaterialName;
  score: number;
  isPlayer: boolean;
  rank: number;
}

function pseudoRandom(seed: number, salt: string): number {
  let h = seed;
  for (let i = 0; i < salt.length; i++) {
    h = ((h << 5) - h + salt.charCodeAt(i)) | 0;
  }
  return Math.abs((Math.sin(h) * 10000) % 1);
}

export function simulateDivision(
  seasonId: number,
  playerScore: number,
  now: number
): DivisionLeaderboardEntry[] {
  const window = seasonWindow(seasonId);
  const elapsed = Math.max(0, Math.min(SEASON_MS, now - window.startsAt));
  const weekProgress = elapsed / SEASON_MS;

  const currentTier = tierFor(playerScore);
  const benchmarkBase = Math.max(100_000, (currentTier.min || 100_000) * 1.2);

  const rivalEntries: DivisionLeaderboardEntry[] = SYNDICATE_RIVALS.map(r => {
    const variance = 0.85 + pseudoRandom(seasonId, r.id) * 0.30;
    const progressFactor = Math.max(0.15, weekProgress);
    const score = Math.round(benchmarkBase * r.scoreMult * variance * progressFactor);
    return {
      id: r.id,
      name: r.name,
      title: r.title,
      avatarGlyph: r.avatarGlyph,
      material: r.material,
      score,
      isPlayer: false,
      rank: 0,
    };
  });

  const playerEntry: DivisionLeaderboardEntry = {
    id: 'player',
    name: 'You (CEO)',
    title: currentTier.title || 'Contender',
    avatarGlyph: 'user',
    material: (currentTier.id === 'unranked' ? 'teal' : currentTier.material) as MaterialName,
    score: Math.round(playerScore),
    isPlayer: true,
    rank: 0,
  };

  const allEntries = [...rivalEntries, playerEntry].sort((a, b) => b.score - a.score);
  return allEntries.map((e, idx) => ({ ...e, rank: idx + 1 }));
}
