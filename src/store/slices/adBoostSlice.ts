import { getPlayerLevel } from '../../data/properties';
import type { StateCreator } from 'zustand';
import { track } from '../../lib/analytics';
import {
  AD_BOOSTS, boostById, canUse, recordUse, usesRemaining, extendBoost,
  levelUpCash, RESEARCH_RUSH_MS, TAX_EXTENSION_MS, OFFLINE_DOUBLE_MULT,
  fuelDeliveryQuote, WORKSHOP_RUSH_MS,
  type BoostId, type BoostUseState, type BoostContext,
} from '../../data/adBoosts';
import { INDUSTRY_FACILITIES } from '../../data/industry';
import { FLEET_CATALOG } from '../../data/transportation';
import { operatingFleetCount } from '../../data/transportOperations';
import type { GameState } from '../types';

/**
 * Ad boosts — the only place in the store where a rewarded video grants power.
 *
 * Every rule is stated and argued in `data/adBoosts.ts`; this file is the
 * thinnest possible wrapper over it, the same way `goldSlice` is over
 * `goldCoins.ts`. The maths, the caps and the clocks live in the pure module.
 *
 * ── ⚠️ THE CALLER MUST HAVE A CONFIRMED REWARD CALLBACK ───────────────────
 *
 * `grantBoost` does not show an ad and cannot check whether one played. Its
 * contract is the same as `grantAdReward`'s: `showRewardedAd` invokes its
 * deduplicated reward callback, and only then calls in. `useAdBoost` is the one
 * hook that does this correctly and every surface goes through it.
 *
 * It re-checks the daily cap itself rather than trusting the caller, because a
 * cap enforced only in a component is one stale render away from being wrong.
 *
 * ── ⚠️ THE ALLOWANCE IS SPENT ON THE GRANT, NEVER ON THE ATTEMPT ───────────
 *
 * A dismissed video, a no-fill and an SDK error all leave `boostUses` untouched.
 * Charging for an attempt means a player with bad ad fill loses the day's
 * boosts to a network problem they cannot see and did not cause.
 */
export interface AdBoostSlice {
  /** Timestamp the 2× income boost runs until. 0 = not running. */
  turboBoostUntil: number;
  /** Per-boost daily counters, reset at the player's own local midnight. */
  boostUses: BoostUseState;
  /** Lifetime completed boost videos. A stat line, and a support-ticket aid. */
  boostsWatchedTotal: number;

  /**
   * The level the player has already been shown a celebration for.
   *
   * ⚠️ Seeded to the CURRENT level on migration, never to 1 — see
   * `saveMigration.ts`. A returning level-40 save seeded at 1 would owe 39
   * celebrations and fire them one after another on the next XP tick.
   */
  lastSeenLevel: number;
  /** The level whose modal is waiting to be shown. 0 = nothing pending. */
  pendingLevelUp: number;

  /**
   * Applies one earned video. Returns false when the cap says no.
   * The single writer for every boost in the game.
   */
  grantBoost: (id: BoostId, context?: BoostContext) => boolean;
  boostUsesLeft: (id: BoostId) => number;
  canUseBoost: (id: BoostId) => boolean;

  /** Detects a level-up and arms the modal. Cheap; safe to call after any XP gain. */
  checkLevelUp: () => void;
  /** Pays the level-up bonus and disarms the modal. Idempotent. */
  claimLevelUp: () => number;
}

const usesOf = (s: GameState): BoostUseState =>
  s.boostUses ?? { used: {}, dayStamp: 0 };

export const createAdBoostSlice: StateCreator<GameState, [], [], AdBoostSlice> = (set, get) => ({
  turboBoostUntil: 0,
  boostUses: { used: {}, dayStamp: 0 },
  boostsWatchedTotal: 0,
  lastSeenLevel: 1,
  pendingLevelUp: 0,

  boostUsesLeft: id => usesRemaining(usesOf(get()), id, Date.now()),
  canUseBoost:   id => canUse(usesOf(get()), id, Date.now()),

  grantBoost: (id, context) => {
    if (id === 'taxExtension') get().tickTaxOffice();
    if (id === 'fuelDelivery') get().tickTransport();
    const state = get();
    const now = Date.now();
    if (!canUse(usesOf(state), id, now)) return false;

    // ── the effect ───────────────────────────────────────────────────────────
    // Each branch touches exactly the fields that boost is about. Anything a
    // boost cannot legitimately reach — arrears, the vault, permanent
    // multipliers — is simply absent from this switch.
    switch (id) {
      case 'fuelDelivery': {
        const room = Math.floor(state.fuelCapacity - state.fuelReserve);
        const units = FLEET_CATALOG.reduce((total, fleet) => total + operatingFleetCount(state, fleet.id), 0);
        if (!Number.isFinite(room) || room <= 0 || state.fuelReserve > state.fuelCapacity * 0.2
          || units <= 0) return false;
        const quoted = context?.fuelGallons ?? fuelDeliveryQuote(units, room);
        if (!Number.isSafeInteger(quoted) || quoted <= 0) return false;
        set({ fuelReserve: state.fuelReserve + Math.min(room, quoted, fuelDeliveryQuote(units, room)) });
        break;
      }
      case 'factoryRush': {
        const id = context?.facilityId;
        const facility = id ? state.facilities[id] : undefined;
        if (!id || !facility || !facility.active || facility.level <= 0 || facility.rushBatchReady
          || !INDUSTRY_FACILITIES.some(def => def.id === id)) return false;
        // Queue work rather than mint output: the regular production tick still
        // consumes inputs, checks capacity and applies the selected output route.
        set({ facilities: { ...state.facilities, [id]: { ...facility, rushBatchReady: true } } });
        break;
      }
      case 'extraSpin':
        if (state.isDailySpinReady() || state.rewardedSpinTickets > 0) return false;
        set({ rewardedSpinTickets: 1 });
        break;
      case 'workshopRush': {
        if (!context?.fleetId || !context.jobId || state.workshopRushCreditMs > 0
          || !FLEET_CATALOG.some(fleet => fleet.id === context.fleetId)) return false;
        const job = state.fleetUpgradeJobs[context.fleetId];
        if (job?.id === context.jobId && job.adRushed) return false;
        const saved = job?.id === context.jobId && job.completesAt > now
          ? Math.min(WORKSHOP_RUSH_MS, Math.max(0, job.completesAt - Math.max(now + 1_000, job.startedAt + 15_000))) : 0;
        set({ workshopRushCreditMs: WORKSHOP_RUSH_MS - saved,
          ...(saved > 0 && job ? { fleetUpgradeJobs: { ...state.fleetUpgradeJobs,
            [context.fleetId]: { ...job, completesAt: job.completesAt - saved, adRushed: true } } } : {}) });
        break;
      }
      case 'turbo':
        set({ turboBoostUntil: extendBoost(state.turboBoostUntil ?? 0, now, 'turbo') });
        break;

      case 'bailout':
        // Clears the jail clock only. The fine was already taken when the crime
        // resolved and is not refunded — this buys back TIME, which is the thing
        // the player is actually stuck on.
        set({ bustUntil: 0 });
        break;

      case 'heatWipe':
        set({ heat: 0 });
        break;

      case 'energy':
        set(s => ({ crimeEnergy: s.crimeMaxEnergy, lastEnergyRegen: now }));
        break;

      case 'researchRush': {
        // ⚠️ Never below `now`: pulling `completesAt` into the past would make
        // the project finish on the next tick with no completion path having
        // run, and a rush that lands exactly on the boundary must still be a
        // completion the normal tick performs.
        const active = state.activeResearch;
        if (!active) return false;
        set({ activeResearch: {
          ...active,
          completesAt: Math.max(now + 1000, active.completesAt - RESEARCH_RUSH_MS),
        } });
        break;
      }

      case 'taxExtension':
        if (state.taxBillAmount <= 0 || state.taxDueAt <= now) return false;
        // ⚠️ Moves the DEADLINE. `taxArrears` and `taxBillAmount` are untouched
        // on purpose — see `data/adBoosts.ts`. An ad that erased a debt would
        // make the whole legal system optional.
        set(s => ({ taxDueAt: Math.max(s.taxDueAt ?? now, now) + TAX_EXTENSION_MS }));
        break;

      case 'offlineDouble': {
        // ⚠️ `offlineEarnings` is a plain number, and it is the amount ALREADY
        // credited — the modal reports it, it does not pay it. So this grants
        // the difference (one further copy) and rewrites the field so the modal
        // reads back what the player actually now has.
        const pending = state.offlineEarnings ?? 0;
        if (!(pending > 0)) return false;
        const bonus = pending * (OFFLINE_DOUBLE_MULT - 1);
        set(s => ({
          money: s.money.add(bonus),
          totalEarned: s.totalEarned.add(bonus),
          offlineEarnings: pending * OFFLINE_DOUBLE_MULT,
        }));
        get()._logTx('offline_double', 'Doubled offline earnings', bonus);
        break;
      }

      case 'heroShard':
        // `free` is the flag `recruitDraw` already has for a no-cash pull — the
        // same path the existing free-recruit cooldown uses, so the odds, the
        // shard maths and the result modal are the published ones and not a
        // second implementation.
        if (!get().recruitDraw('standard', 1, true)) return false;
        break;

      case 'levelUp':
        // The interstitial is shown alongside the claim and grants nothing on
        // its own — `claimLevelUp` pays the bonus. Recorded here only so the
        // daily counter and the lifetime total stay truthful.
        break;

      default:
        return false;
    }

    set(s => ({
      boostUses: recordUse(usesOf(s), id, now),
      boostsWatchedTotal: (s.boostsWatchedTotal ?? 0) + 1,
    }));
    track('ad_boost_granted', { boost: id });
    return true;
  },

  // ── level-up ───────────────────────────────────────────────────────────────

  checkLevelUp: () => {
    const s = get();
    const level = getPlayerLevel(s.xp ?? 0);
    const seen = s.lastSeenLevel ?? 1;
    if (level <= seen) return;
    // ⚠️ `lastSeenLevel` advances to the CURRENT level, not to `seen + 1`. A
    // player who gains three levels in one action gets one celebration naming
    // the level they actually reached, not a queue of three modals.
    set({ pendingLevelUp: level, lastSeenLevel: level });
  },

  claimLevelUp: () => {
    const s = get();
    const level = s.pendingLevelUp ?? 0;
    if (level <= 0) return 0;
    const cash = levelUpCash(level);
    set(st => ({
      money: st.money.add(cash),
      totalEarned: st.totalEarned.add(cash),
      pendingLevelUp: 0,
    }));
    get()._logTx('level_up', `Level ${level} bonus`, cash);
    track('level_up_claimed', { level });
    return cash;
  },
});

/** Re-exported so screens import the catalog from one place. */
export { AD_BOOSTS, boostById };
