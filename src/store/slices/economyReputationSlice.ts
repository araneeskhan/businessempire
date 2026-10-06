import type { StateCreator } from 'zustand';
import { ECONOMIC_PHASES, type EconomicPhase } from '../../data/research';
import { PROPERTY_CATALOG } from '../../data/properties';
import { track } from '../../lib/analytics';
import type { GameState } from '../types';

export interface ForeclosureDeal {
  id: string;
  propertyId: string;
  propertyName: string;
  originalCost: number;
  discountedCost: number;
  discountPct: number;      // e.g. 0.40 = 40% discount
  expiresAt: number;
  claimed: boolean;
}

export interface EconomyReputationSlice {
  economicPhase: EconomicPhase;
  economicPhaseEndsAt: number;
  reputation: number;       // 0–100
  lastDonationAt: number;
  lastPRCampaignAt: number;
  foreclosureDeals: ForeclosureDeal[];
  advanceEconomicPhase: () => void;
  buyForeclosureDeal: (dealId: string) => boolean;
  donateToCharity: (amount: number) => boolean;
  runPRCampaign: () => boolean;
  tickReputation: () => void;
}

export const createEconomyReputationSlice: StateCreator<GameState, [], [], EconomyReputationSlice> = (set, get) => ({
  economicPhase: 'expansion' as EconomicPhase,
  economicPhaseEndsAt: Date.now() + 480_000,
  reputation: 65,
  lastDonationAt: 0,
  lastPRCampaignAt: 0,
  foreclosureDeals: [],

  advanceEconomicPhase: () => {
    const { economicPhase, economicPhaseEndsAt } = get();
    if (Date.now() < economicPhaseEndsAt) return;
    const next = ECONOMIC_PHASES[economicPhase].next;
    const dur  = ECONOMIC_PHASES[next].durationSec * 1000;
    const nextEndsAt = Date.now() + dur;

    let newForeclosureDeals: ForeclosureDeal[] = [];
    if (next === 'trough') {
      // Pick 2 random unique properties from catalog for recession fire-sales
      const shuffled = [...PROPERTY_CATALOG].sort(() => Math.random() - 0.5);
      const chosen = shuffled.slice(0, 2);
      newForeclosureDeals = chosen.map((prop, idx) => {
        const discountPct = 0.35 + Math.floor(Math.random() * 16) / 100; // 35% to 50% off
        const discountedCost = Math.ceil(prop.cost * (1 - discountPct));
        return {
          id: `fc_${Date.now()}_${idx}_${prop.id}`,
          propertyId: prop.id,
          propertyName: prop.name,
          originalCost: prop.cost,
          discountedCost,
          discountPct,
          expiresAt: nextEndsAt,
          claimed: false,
        };
      });
    }

    set({
      economicPhase: next,
      economicPhaseEndsAt: nextEndsAt,
      foreclosureDeals: next === 'trough' ? newForeclosureDeals : [],
    });
    track('economic_phase_changed', { phase: next });
  },

  buyForeclosureDeal: dealId => {
    const deal = get().foreclosureDeals.find(d => d.id === dealId);
    return !!deal && get().startPropertyPurchase(deal.propertyId, 1, dealId) === 1;
  },

  tickReputation: () => {
    // Natural decay: -0.3 rep per tick (called every 60s)
    set(s => ({ reputation: Math.max(0, Math.min(100, s.reputation - 0.3)) }));
  },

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
