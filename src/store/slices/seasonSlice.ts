import type { StateCreator } from 'zustand';
import { track } from '../../lib/analytics';
import { toNumberSafe } from '../../lib/num';
import {
  seasonIdAt, seasonScore, tierFor, claimableTiers, checkRollover, pushHistory,
  rewardsFor, mutatorForSeason, simulateDivision, TIER_TROPHIES,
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
  /** Best (lowest) rank observed while this season was live. */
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
    return simulateDivision(id, score, Date.now());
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
    const live = seasonIdAt(now);

    // First run (or a save from before seasons existed): adopt the current
    // season and anchor the score HERE, so a veteran's lifetime earnings do
    // not instantly award them Diamond on their first tick.
    if (!s.seasonId) {
      set({
        seasonId: live,
        seasonAnchorEarned: toNumberSafe(s.totalEarned),
        seasonClaimedTiers: [],
        seasonBestRank: null,
      });
      return;
    }

    const decision = checkRollover(s.seasonId, now, s.seasonScoreNow(), s.seasonBestRank);
    if (!decision.rolled) return;

    set(st => ({
      seasonId: decision.newSeasonId,
      seasonAnchorEarned: toNumberSafe(st.totalEarned),
      // Claims do NOT carry over — each season is claimed on its own merits.
      seasonClaimedTiers: [],
      seasonBestRank: null,
      seasonHistory: decision.archive
        ? pushHistory(st.seasonHistory, decision.archive)
        : st.seasonHistory,
    }));
    track('season_rollover', { from: s.seasonId, to: decision.newSeasonId });
  },

  /**
   * Claim a tier's cosmetic reward and optional Trophy Room collectible.
   *
   * ⚠️ Grants a TITLE and prestige TROPHY. Zero money or income multipliers.
   */
  claimSeasonTier: (tier) => {
    const s = get();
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
    if (!Number.isFinite(rank) || rank <= 0) return;
    set(st => ({
      seasonBestRank: st.seasonBestRank == null ? rank : Math.min(st.seasonBestRank, rank),
    }));
  },
});
