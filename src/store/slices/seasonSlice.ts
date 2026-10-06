import type { StateCreator } from 'zustand';
import { track } from '../../lib/analytics';
import { toNumberSafe } from '../../lib/num';
import {
  seasonIdAt, seasonScore, tierFor, claimableTiers, advanceSeasonLedger,
  rewardsFor, mutatorForSeason, simulateDivision, divisionBenchmark, TIER_TROPHIES,
  type SeasonTierId, type SeasonHistoryEntry, type SeasonMutator, type DivisionLeaderboardEntry,
} from '../../data/season';
import { COLLECTIBLES_CATALOG } from '../../data/collectibles';
import type { GameState } from '../types';

export interface SeasonSlice {
  /** The season the save currently believes it is in. Compared against the
   *  clock-derived id every tick; a mismatch is a rollover. */
  seasonId: number;
  /** `totalEarned` at the moment this season opened — the score is the delta. */
  seasonAnchorEarned: number;
  seasonClaimedTiers: SeasonTierId[];
  /** Best (lowest) NPC division rank observed while this season was live. */
  seasonBestRank: number | null;
  seasonHistory: SeasonHistoryEntry[];
  /** Cosmetic titles the player owns, ever. Never consumed, never spent. */
  seasonTitles: string[];
  seasonLastSubmitAt: number;

  tickSeason: () => void;
  seasonScoreNow: () => number;
  seasonTierId: () => SeasonTierId;
  claimSeasonTier: (tier: SeasonTierId) => boolean;
  seasonClaimable: () => SeasonTierId[];
  noteSeasonRank: (rank: number) => void;
  getSeasonMutator: () => SeasonMutator;
  getDivisionLeaderboard: () => DivisionLeaderboardEntry[];
}

export const createSeasonSlice: StateCreator<GameState, [], [], SeasonSlice> = (set, get) => ({
  seasonId: 0,               // 0 = never initialised; the first tick adopts the live season
  seasonAnchorEarned: 0,
  seasonClaimedTiers: [],
  seasonBestRank: null,
  seasonHistory: [],
  seasonTitles: [],
  seasonLastSubmitAt: 0,

  seasonScoreNow: () => {
    const s = get();
    if (s.seasonId !== seasonIdAt(Date.now())) return 0;
    return seasonScore(toNumberSafe(s.totalEarned), s.seasonAnchorEarned);
  },

  seasonTierId: () => tierFor(get().seasonScoreNow()).id,

  seasonClaimable: () => {
    const s = get();
    return claimableTiers(s.seasonScoreNow(), s.seasonClaimedTiers);
  },

  getSeasonMutator: () => {
    const id = get().seasonId || seasonIdAt(Date.now());
    return mutatorForSeason(id);
  },

  getDivisionLeaderboard: () => {
    const s = get();
    const id = s.seasonId || seasonIdAt(Date.now());
    const score = s.seasonScoreNow();
    return simulateDivision(id, score, Date.now(), divisionBenchmark(s.seasonHistory[0]?.score ?? 0));
  },

  /**
   * Adopt the live season, archiving the previous one if the week has turned.
   *
   * Called from the game loop and on resume. Cheap and idempotent: in the
   * overwhelmingly common case the stored id already matches and this is a
   * single integer compare.
   */
  tickSeason: () => {
    const s = get();
    const now = Date.now();
    if (Number.isSafeInteger(s.seasonId) && s.seasonId >= seasonIdAt(now)) return;
    const patch = advanceSeasonLedger(s, toNumberSafe(s.totalEarned), now);
    if (!patch) return;
    set(patch);
    if (s.seasonId > 0) track('season_rollover', { from: s.seasonId, to: patch.seasonId });
  },

  /**
   * Claim a tier's cosmetic reward and optional Trophy Room collectible.
   *
   * ⚠️ Grants a TITLE and prestige TROPHY. Zero money or income multipliers.
   */
  claimSeasonTier: (tier) => {
    get().tickSeason();
    const s = get();
    if (s.seasonId !== seasonIdAt(Date.now())) return false;
    if (!s.seasonClaimable().includes(tier)) return false;
    const reward = rewardsFor(tier);
    if (!reward) return false;

    let updatedCollectibles = s.ownedCollectibles;
    const trophyId = TIER_TROPHIES[tier];
    if (trophyId && !s.ownedCollectibles[trophyId]) {
      const def = COLLECTIBLES_CATALOG[trophyId];
      if (def) {
        updatedCollectibles = {
          ...s.ownedCollectibles,
          [trophyId]: {
            acquiredAt: Date.now(),
            purchasePrice: 0,
            currentAppraisal: 1_000_000,
            condition: 100,
          },
        };
      }
    }

    set(st => ({
      seasonClaimedTiers: [...st.seasonClaimedTiers, tier],
      seasonTitles: st.seasonTitles.includes(reward.title)
        ? st.seasonTitles
        : [...st.seasonTitles, reward.title],
      ownedCollectibles: updatedCollectibles,
    }));
    track('season_tier_claimed', { tier, season: s.seasonId, trophy: trophyId });
    return true;
  },

  /** Records the best rank seen this season, for the history row. */
  noteSeasonRank: (rank) => {
    get().tickSeason();
    if (!Number.isSafeInteger(rank) || rank <= 0 || get().seasonId !== seasonIdAt(Date.now())) return;
    const best = get().seasonBestRank;
    if (best != null && best <= rank) return;
    set(st => ({
      seasonBestRank: st.seasonBestRank == null ? rank : Math.min(st.seasonBestRank, rank),
    }));
  },
});
