import type { StateCreator } from 'zustand';
import { generateDailyChallenges, getDayString, type ChallengeDef, type ActiveChallenge } from '../../data/challenges';
import type { OwnedProperty } from '../../data/properties';
import type { GameState } from '../types';

export interface DailyChallengesSlice {
  dailyChallenges: ChallengeDef[];
  activeChallenges: ActiveChallenge[];
  lastChallengeDay: string;
  completedChallengeIds: string[];
  refreshDailyChallenges: () => void;
  claimChallenge: (defId: string) => void;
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
      ips: state.incomePerSecond().toNumber(),
      netWorth: state.netWorth(),
    });
    const { totalEarned, ownedProperties, totalUpgradesDone, contractsCompleted, stockHoldings } = state;
    const totalProps = Object.values(ownedProperties).reduce((s: number, p: OwnedProperty) => s + p.count, 0);
    const totalShares = Object.values(stockHoldings).reduce((s: number, n: number) => s + n, 0);

    const active: ActiveChallenge[] = defs.map(def => {
      let startValue = 0;
      if (def.type === 'earn_cash')          startValue = totalEarned.toNumber();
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
    if (state.completedChallengeIds.includes(defId)) return;
    const def = state.dailyChallenges.find(d => d.id === defId);
    const ac  = state.activeChallenges.find(a => a.defId === defId);
    if (!def || !ac || ac.claimed) return;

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
  },

  checkChallenges: () => {
    // Refresh if the day has rolled over; progress is computed in UI
    get().refreshDailyChallenges();
  },
});
