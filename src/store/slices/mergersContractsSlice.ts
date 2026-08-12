import type { StateCreator } from 'zustand';
import { PROPERTY_CATALOG } from '../../data/properties';
import {
  BOARD_REFRESH_MS, BOARD_REROLL_COOLDOWN_MS, CONTRACT_SLOTS, RESULT_LOG_CAP,
  contractPayout, contractProgress, generateContractBoard, readMetric,
  type ActiveContract, type ContractMetrics, type ContractOffer, type ContractResult,
} from '../../data/contracts';
import { contractIncomeMult } from '../derived';
import { mergeCost } from '../../data/mergers';
import type { GameState } from '../types';

export interface MergersContractsSlice {
  enterprises: string[];

  // ── Contracts ──────────────────────────────────────────────────────────────
  activeContracts: ActiveContract[];
  contractBoard: ContractOffer[];
  /** When the board rotates on its own. */
  contractBoardRefreshAt: number;
  /** Earliest a manual re-roll is allowed. */
  contractRerollAt: number;
  contractsCompleted: number;
  contractsFailed: number;
  /** Consecutive completions. Drives the payout bonus; any failure zeroes it. */
  contractStreak: number;
  contractBestStreak: number;
  totalContractEarnings: number;
  contractResults: ContractResult[];

  mergeToEnterprise: (propertyId: string) => boolean;
  refreshContractBoard: (force?: boolean) => boolean;
  acceptContract: (offerId: string) => boolean;
  abandonContract: (offerId: string) => void;
  checkContracts: () => void;
}

/**
 * Snapshot of everything contracts measure.
 *
 * `incomePerSec` is deliberately the BASE rate with active-contract boosts
 * divided back out. Without that, an `incomeGrowth` contract would count its
 * own +16% boost as progress toward its own target and complete the instant it
 * was signed — and every reward would compound off boosts the player already
 * holds.
 */
export function contractMetrics(state: GameState): ContractMetrics {
  const boost = contractIncomeMult(state);
  return {
    totalEarned:           state.totalEarned.toNumber(),
    transportEarned:       state.totalTransportEarned ?? 0,
    incomePerSec:          state.incomePerSecond().toNumber() / (boost || 1),
    transportIncomePerSec: state.transportIncomePerSec() / (boost || 1),
    propertyUnits:         Object.values(state.ownedProperties).reduce((s, p) => s + p.count, 0),
    fleetUnits:            Object.values(state.ownedFleets ?? {}).reduce((s: number, e: any) => s + (e?.count ?? 0), 0),
    routeCount:            (state.activeRoutes ?? []).length,
    stockProfit:           state.totalStockProfit ?? 0,
    stockValue:            state.stockPortfolioValue(),
  };
}

const newSeed = () => ((Date.now() ^ Math.floor(Math.random() * 0xFFFFFFFF)) >>> 0);

export const createMergersContractsSlice: StateCreator<GameState, [], [], MergersContractsSlice> = (set, get) => ({
  enterprises: [],

  activeContracts: [],
  contractBoard: [],
  contractBoardRefreshAt: 0,
  contractRerollAt: 0,
  contractsCompleted: 0,
  contractsFailed: 0,
  contractStreak: 0,
  contractBestStreak: 0,
  totalContractEarnings: 0,
  contractResults: [],

  mergeToEnterprise: (propertyId) => {
    const state = get();
    if (state.enterprises.includes(propertyId)) return false;
    const owned = state.ownedProperties[propertyId];
    if (!owned || owned.count < 10) return false;
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    if (!def) return false;
    // Scales with the size of the line being doubled — see data/mergers.ts for
    // why a flat `def.cost * 5` was the same defect `fleetUpgradeCost` fixes.
    const cost = mergeCost(def.cost, owned.count);
    if (state.money.lt(cost)) return false;
    set(s => ({
      money: s.money.subtract(cost),
      enterprises: [...s.enterprises, propertyId],
      xp: s.xp + 500,
    }));
    return true;
  },

  /**
   * Rebuilds the board. `force` is the player pressing the re-roll button and
   * is gated by a cooldown — without one, a player would simply re-roll until
   * the board handed them six easy contracts.
   */
  refreshContractBoard: (force = false) => {
    const state = get();
    const now = Date.now();
    if (force && now < state.contractRerollAt) return false;

    const board = generateContractBoard(contractMetrics(state), newSeed());
    set({
      contractBoard: board,
      contractBoardRefreshAt: now + BOARD_REFRESH_MS,
      ...(force ? { contractRerollAt: now + BOARD_REROLL_COOLDOWN_MS } : {}),
    });
    return true;
  },

  acceptContract: (offerId) => {
    const state = get();
    if (state.activeContracts.length >= CONTRACT_SLOTS) return false;
    if (state.activeContracts.some(c => c.id === offerId)) return false;

    const offer = state.contractBoard.find(o => o.id === offerId);
    if (!offer) return false;
    if (offer.upfrontCost > 0 && state.money.lt(offer.upfrontCost)) return false;

    // Terms are frozen here: the offer is stored inline, and the metric is
    // snapshotted so progress is measured purely from this moment forward.
    const active: ActiveContract = {
      ...offer,
      acceptedAt: Date.now(),
      startValue: readMetric(offer.metric, contractMetrics(state)),
    };

    set(s => ({
      money:           offer.upfrontCost > 0 ? s.money.subtract(offer.upfrontCost) : s.money,
      activeContracts: [...s.activeContracts, active],
      contractBoard:   s.contractBoard.filter(o => o.id !== offerId),
    }));
    if (offer.upfrontCost > 0) get()._logTx('contract', `Advance paid — ${offer.title}`, -offer.upfrontCost);
    return true;
  },

  /**
   * Walking away is treated exactly like missing the deadline: the advance is
   * gone and the standing streak breaks. Otherwise abandoning would be a free
   * escape hatch from every contract about to fail.
   */
  abandonContract: (offerId) => {
    const target = get().activeContracts.find(c => c.id === offerId);
    if (!target) return;
    set(s => ({
      activeContracts: s.activeContracts.filter(c => c.id !== offerId),
      contractStreak:  0,
      contractsFailed: s.contractsFailed + 1,
      contractResults: [{
        id: target.id, title: target.title, clientName: target.clientName,
        clientEmoji: target.clientEmoji, tier: target.tier,
        outcome: 'abandoned' as const, payout: 0, at: Date.now(),
      }, ...s.contractResults].slice(0, RESULT_LOG_CAP),
    }));
  },

  // Deliberately cross-system by design — contracts track metrics spanning
  // properties / stocks / transport / economy.
  checkContracts: () => {
    const state = get();
    const now = Date.now();
    const metrics = contractMetrics(state);

    const remaining: ActiveContract[] = [];
    const results: ContractResult[] = [];
    let bonusCash = 0;
    let bonusXp = 0;
    let completed = 0;
    let failed = 0;
    let streak = state.contractStreak;

    for (const ac of (state.activeContracts ?? [])) {
      // Completion is checked BEFORE expiry, deliberately. While the app is
      // open the tick fires often enough that this never masks a real miss —
      // a met target pays on the next tick. It only matters across an offline
      // gap, where progress genuinely accrued during the term and the player
      // simply was not there to watch the bar fill. Failing them for that
      // would punish closing the app, not missing the target.
      const done = contractProgress(ac, metrics) >= ac.target;

      if (done) {
        // The standing bonus uses the streak as it stands going INTO this
        // completion, then increments — so the first contract of a run pays
        // flat and the bonus is visibly earned rather than granted up front.
        const payout = contractPayout(ac.rewardCash, streak);
        bonusCash += payout;
        bonusXp   += ac.rewardXP;
        completed += 1;
        streak    += 1;
        results.push({
          id: ac.id, title: ac.title, clientName: ac.clientName,
          clientEmoji: ac.clientEmoji, tier: ac.tier,
          outcome: 'completed', payout, at: now,
        });
      } else if (now - ac.acceptedAt > ac.durationMs) {
        failed += 1;
        streak = 0;
        results.push({
          id: ac.id, title: ac.title, clientName: ac.clientName,
          clientEmoji: ac.clientEmoji, tier: ac.tier,
          outcome: 'failed', payout: 0, at: now,
        });
      } else {
        remaining.push(ac);
      }
    }

    // Board rotation shares this tick rather than owning a timer of its own —
    // `useNow()` discipline: never create a second interval for a deadline.
    const boardStale = now >= state.contractBoardRefreshAt || state.contractBoard.length === 0;
    const board = boardStale ? generateContractBoard(metrics, newSeed()) : null;

    if (results.length === 0 && !board) return;

    set(s => ({
      ...(results.length > 0 ? {
        activeContracts:       remaining,
        contractsCompleted:    s.contractsCompleted + completed,
        contractsFailed:       s.contractsFailed + failed,
        contractStreak:        streak,
        contractBestStreak:    Math.max(s.contractBestStreak, streak),
        totalContractEarnings: s.totalContractEarnings + bonusCash,
        money:                 s.money.add(bonusCash),
        totalEarned:           s.totalEarned.add(bonusCash),
        xp:                    s.xp + bonusXp,
        contractResults:       [...results, ...s.contractResults].slice(0, RESULT_LOG_CAP),
      } : {}),
      ...(board ? {
        contractBoard:          board,
        contractBoardRefreshAt: now + BOARD_REFRESH_MS,
      } : {}),
    }));

    if (bonusCash > 0) {
      const label = completed === 1
        ? `Contract paid — ${results.find(r => r.outcome === 'completed')!.title}`
        : `${completed} contracts paid`;
      get()._logTx('contract', label, bonusCash);
    }
  },
});
