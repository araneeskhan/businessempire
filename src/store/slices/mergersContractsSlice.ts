import type { StateCreator } from 'zustand';
import { PROPERTY_CATALOG } from '../../data/properties';
import {
  BOARD_REFRESH_MS, BOARD_REROLL_COOLDOWN_MS, CONTRACT_SLOTS, RESULT_LOG_CAP,
  contractPayout, contractProgress, generateContractBoard, readMetric, FACTION_RIVALS,
  type ActiveContract, type ContractMetrics, type ContractOffer, type ContractResult,
} from '../../data/contracts';
import { contractIncomeMult } from '../derived';
import { mergeCost } from '../../data/mergers';
import type { GameState } from '../types';
import { toNumberSafe } from '../../lib/num';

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
  factionReputation: Record<string, number>; // FactionId -> reputation (0-100)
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
  claimAllContracts: () => number;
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
    totalEarned:           toNumberSafe(state.totalEarned),
    transportEarned:       state.totalTransportEarned ?? 0,
    incomePerSec:          toNumberSafe(state.incomePerSecond()) / (boost || 1),
    transportIncomePerSec: state.transportIncomePerSec() / (boost || 1),
    propertyUnits:         Object.values(state.ownedProperties ?? {}).reduce((s, p) => s + (p?.count ?? 0), 0),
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
  factionReputation: {},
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

    const board = generateContractBoard(contractMetrics(state), newSeed(), now);
    set({
      contractBoard: board,
      contractBoardRefreshAt: now + BOARD_REFRESH_MS,
      contractRerollAt: force ? now + BOARD_REROLL_COOLDOWN_MS : state.contractRerollAt,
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

    const now = Date.now();
    const speedBonusEligibleUntil = offer.specialClause === 'speed_rush'
      ? now + Math.floor(offer.durationMs * 0.5)
      : undefined;

    // Terms are frozen here: the offer is stored inline, and the metric is
    // snapshotted so progress is measured purely from this moment forward.
    const active: ActiveContract = {
      ...offer,
      acceptedAt: now,
      startValue: readMetric(offer.metric, contractMetrics(state)),
      speedBonusEligibleUntil,
    };

    const heatGain = offer.specialClause === 'syndicate_shadow' ? 10 : 0;

    set(s => ({
      money:           offer.upfrontCost > 0 ? s.money.subtract(offer.upfrontCost) : s.money,
      activeContracts: [...s.activeContracts, active],
      contractBoard:   s.contractBoard.filter(o => o.id !== offerId),
      ...(heatGain > 0 ? { heat: Math.min(100, (s.heat || 0) + heatGain) } : {}),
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
    set(s => {
      const currentRep = s.factionReputation[target.factionId] || 0;
      const newRep = Math.max(0, currentRep - 5); // Abandoning costs 5 rep
      return {
        activeContracts: s.activeContracts.filter(c => c.id !== offerId),
        factionReputation: { ...s.factionReputation, [target.factionId]: newRep },
        contractStreak:  0,
        contractsFailed: s.contractsFailed + 1,
        contractResults: [{
          id: target.id, title: target.title, clientName: target.clientName, factionId: target.factionId,
          tier: target.tier,
          outcome: 'abandoned' as const, payout: 0, at: Date.now(),
        }, ...s.contractResults].slice(0, RESULT_LOG_CAP),
      };
    });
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
    const repChanges: Record<string, number> = {};

    for (const ac of (state.activeContracts ?? [])) {
      const done = contractProgress(ac, metrics) >= ac.target;
      const fId = ac.factionId;
      repChanges[fId] = repChanges[fId] || 0;

      if (done) {
        let payout = contractPayout(ac.rewardCash, streak);
        let repGain = 10;

        if (ac.specialClause === 'speed_rush' && ac.speedBonusEligibleUntil && now <= ac.speedBonusEligibleUntil) {
          const speedBonus = ac.speedBonusCash ?? Math.round(ac.rewardCash * 0.5);
          payout += speedBonus;
          repGain += 10;
        }

        if (ac.specialClause === 'collateral_bond' && ac.upfrontCost > 0) {
          payout += Math.round(ac.upfrontCost * 1.35);
        }

        if (ac.specialClause === 'high_stakes') {
          repGain *= 2;
        }

        bonusCash += payout;
        bonusXp   += ac.rewardXP;
        completed += 1;
        streak    += 1;
        repChanges[fId] += repGain;

        const rivalFid = FACTION_RIVALS[fId];
        if (rivalFid) {
          repChanges[rivalFid] = (repChanges[rivalFid] || 0) - 5; // Rivalry penalty
        }

        results.push({
          id: ac.id, title: ac.title, clientName: ac.clientName, factionId: ac.factionId,
          tier: ac.tier,
          outcome: 'completed', payout, at: now,
        });
      } else if (now - ac.acceptedAt > ac.durationMs) {
        failed += 1;
        streak = 0;
        repChanges[fId] -= 10; // Failure costs -10 rep
        results.push({
          id: ac.id, title: ac.title, clientName: ac.clientName, factionId: ac.factionId,
          tier: ac.tier,
          outcome: 'failed', payout: 0, at: now,
        });
      } else {
        remaining.push(ac);
      }
    }

    let currentBoard = state.contractBoard;
    let boardModified = false;
    
    // Check for poached speed_rush contracts
    const unpoachedBoard = currentBoard.filter(o => !o.poachedAt || now < o.poachedAt);
    if (unpoachedBoard.length < currentBoard.length) {
      const numPoached = currentBoard.length - unpoachedBoard.length;
      const newOffers = generateContractBoard(metrics, newSeed(), now, numPoached);
      currentBoard = [...unpoachedBoard, ...newOffers];
      boardModified = true;
    }

    const boardStale = now >= state.contractBoardRefreshAt || currentBoard.length === 0;
    const board = boardStale ? generateContractBoard(metrics, newSeed(), now) : (boardModified ? currentBoard : null);

    if (results.length === 0 && !board) return;

    set(s => {
      const newRep = { ...s.factionReputation };
      for (const [fId, delta] of Object.entries(repChanges)) {
        newRep[fId] = Math.min(100, Math.max(0, (newRep[fId] || 0) + delta));
      }

      return {
        ...(results.length > 0 ? {
          activeContracts:       remaining,
          contractsCompleted:    s.contractsCompleted + completed,
          contractsFailed:       s.contractsFailed + failed,
          factionReputation:     newRep,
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
      };
    });

    if (bonusCash > 0) {
      const label = completed === 1
        ? `Contract paid — ${results.find(r => r.outcome === 'completed')!.title}`
        : `${completed} contracts paid`;
      get()._logTx('contract', label, bonusCash);
    }
  },

  claimAllContracts: () => {
    get().checkContracts();
    return get().contractsCompleted;
  },
});
