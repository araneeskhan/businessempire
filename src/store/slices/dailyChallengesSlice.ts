import type { StateCreator } from 'zustand';
import { generateDailyChallenges, getDayString, getChallengeProgress, type ChallengeSnapshot, type ChallengeDef, type ActiveChallenge } from '../../data/challenges';
import type { OwnedProperty } from '../../data/properties';
import type { GameState } from '../types';
import { toNumberSafe } from '../../lib/num';

export function challengeSnapshot(state: GameState): ChallengeSnapshot {
  return {
    totalEarned: toNumberSafe(state.totalEarned), totalUpg: state.totalUpgradesDone,
    totalProps: Object.values(state.ownedProperties ?? {}).reduce((sum, p) => sum + p.count, 0),
    contractsDone: state.contractsCompleted,
    totalShares: Object.values(state.stockHoldings ?? {}).reduce((sum, count) => sum + count, 0),
    ips: toNumberSafe(state.incomePerSecond()), nw: state.netWorth(),
    dailyClaimed: Date.now() - state.lastDailyBonus < 24 * 3600_000 && state.dailyStreak > 0,
  };
}

export interface DailyChallengesSlice {
  dailyChallenges: ChallengeDef[];
  activeChallenges: ActiveChallenge[];
  lastChallengeDay: string;
  completedChallengeIds: string[];
  refreshDailyChallenges: () => void;
  claimChallenge: (defId: string) => boolean;
  checkChallenges: () => void;
}

export const createDailyChallengesSlice: StateCreator<GameState, [], [], DailyChallengesSlice> = (set, get) => ({
  dailyChallenges: [],
  activeChallenges: [],
  lastChallengeDay: '',
  completedChallengeIds: [],

  refreshDailyChallenges: () => {
    const today = getDayString();
    const state = get();
    if (state.lastChallengeDay === today) return; // already generated for today

    // reach_ips/reach_networth are absolute milestones — only offered when
    // not already exceeded (see generateDailyChallenges / isEligible).
    const defs = generateDailyChallenges({
      ips: toNumberSafe(state.incomePerSecond()),
      netWorth: state.netWorth(),
    });
    const { totalEarned, ownedProperties, totalUpgradesDone, contractsCompleted, stockHoldings } = state;
    const totalProps = Object.values(ownedProperties).reduce((s: number, p: OwnedProperty) => s + p.count, 0);
    const totalShares = Object.values(stockHoldings).reduce((s: number, n: number) => s + n, 0);

    const active: ActiveChallenge[] = defs.map(def => {
      let startValue = 0;
      if (def.type === 'earn_cash')          startValue = toNumberSafe(totalEarned);
      if (def.type === 'buy_properties')     startValue = totalProps;
      if (def.type === 'upgrade_property')   startValue = totalUpgradesDone;
      if (def.type === 'complete_contract')  startValue = contractsCompleted;
      if (def.type === 'buy_stocks')         startValue = totalShares;
      if (def.type === 'reach_ips')          startValue = 0; // absolute target
      if (def.type === 'reach_networth')     startValue = 0;
      if (def.type === 'collect_daily')      startValue = 0;
      return { defId: def.id, startValue, claimed: false };
    });

    set({
      dailyChallenges: defs,
      activeChallenges: active,
      lastChallengeDay: today,
      completedChallengeIds: [], // reset daily
    });
  },

  claimChallenge: (defId) => {
    const state = get();
    if (state.lastChallengeDay !== getDayString()) { state.refreshDailyChallenges(); return false; }
    if (state.completedChallengeIds.includes(defId)) return false;
    const def = state.dailyChallenges.find(d => d.id === defId);
    const ac  = state.activeChallenges.find(a => a.defId === defId);
    if (!def || !ac || ac.claimed || !(getChallengeProgress(def, ac, challengeSnapshot(state)) >= def.target)) return false;

    set(s => ({
      money: s.money.add(def.rewardCash),
      totalEarned: s.totalEarned.add(def.rewardCash),
      xp: s.xp + def.rewardXP,
      completedChallengeIds: [...s.completedChallengeIds, defId],
      activeChallenges: s.activeChallenges.map(a =>
        a.defId === defId ? { ...a, claimed: true } : a
      ),
    }));
    get()._logTx('challenge', `Challenge: ${def.title}`, def.rewardCash);
    return true;
  },

  checkChallenges: () => {
    // Refresh if the day has rolled over; progress is computed in UI
    get().refreshDailyChallenges();
  },
});
