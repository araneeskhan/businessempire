import type { StateCreator } from 'zustand';
import { ECONOMIC_PHASES, type EconomicPhase } from '../../data/research';
import type { GameState } from '../types';

export interface EconomyReputationSlice {
  economicPhase: EconomicPhase;
  economicPhaseEndsAt: number;
  reputation: number;   // 0–100
  lastDonationAt: number;
  lastPRCampaignAt: number;
  advanceEconomicPhase: () => void;
  donateToCharity: (amount: number) => boolean;
  runPRCampaign: () => boolean;
  tickReputation: () => void;
}

export const createEconomyReputationSlice: StateCreator<GameState, [], [], EconomyReputationSlice> = (set, get) => ({
  economicPhase: 'expansion' as EconomicPhase,
  economicPhaseEndsAt: Date.now() + 180_000,
  reputation: 65,
  lastDonationAt: 0,
  lastPRCampaignAt: 0,

  advanceEconomicPhase: () => {
    const { economicPhase, economicPhaseEndsAt } = get();
    if (Date.now() < economicPhaseEndsAt) return;
    const next = ECONOMIC_PHASES[economicPhase].next;
    const dur  = ECONOMIC_PHASES[next].durationSec * 1000;
    set({ economicPhase: next, economicPhaseEndsAt: Date.now() + dur });
  },

  tickReputation: () => {
    // Natural decay: -0.3 rep per tick (called every 60s)
    set(s => ({ reputation: Math.max(0, Math.min(100, s.reputation - 0.3)) }));
  },

  // Cheap, frequent, but subject to diminishing returns as reputation climbs
  // (charitable giving is less newsworthy the more reputable you already are)
  // — this is what stops a single cash-rich player from insta-maxing
  // reputation by spamming this once with a big enough amount, and is what
  // creates room for PR Campaign (below) to be the better tool at high rep.
  donateToCharity: (amount) => {
    const state = get();
    if (state.money.lt(amount) || amount <= 0) return false;
    if (Date.now() - state.lastDonationAt < 300_000) return false; // 5 min cooldown
    const diminish = Math.max(0.1, 1 - state.reputation / 100);
    const repGain = Math.min(20, Math.floor(amount / 5_000)) * diminish;
    set(s => ({
      money: s.money.subtract(amount),
      reputation: Math.min(100, s.reputation + repGain),
      lastDonationAt: Date.now(),
    }));
    return true;
  },

  // Flat rep gain regardless of current reputation (no diminishing returns) —
  // a bigger, rarer, more expensive single hit that becomes the more
  // cost-efficient option once reputation is high enough that Donate's
  // diminishing returns have made it inefficient (crossover ~83 rep).
  runPRCampaign: () => {
    const PR_COST = 600_000;
    const state = get();
    if (state.money.lt(PR_COST)) return false;
    if (Date.now() - state.lastPRCampaignAt < 900_000) return false; // 15 min cooldown
    set(s => ({
      money: s.money.subtract(PR_COST),
      reputation: Math.min(100, s.reputation + 20),
      lastPRCampaignAt: Date.now(),
    }));
    return true;
  },
});
