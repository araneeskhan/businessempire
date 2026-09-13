import type { StateCreator } from 'zustand';
import { ECONOMIC_PHASES, type EconomicPhase } from '../../data/research';
import { PROPERTY_CATALOG, getPriceMult, type OwnedProperty } from '../../data/properties';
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

  buyForeclosureDeal: (dealId: string) => {
    const state = get();
    const deal = state.foreclosureDeals.find(d => d.id === dealId);
    if (!deal || deal.claimed || Date.now() > deal.expiresAt) return false;
    if (!state.canAfford(deal.discountedCost)) return false;

    const propDef = PROPERTY_CATALOG.find(p => p.id === deal.propertyId);
    if (!propDef) return false;

    const existing = state.ownedProperties[deal.propertyId];
    const tierIndex = PROPERTY_CATALOG.indexOf(propDef);
    const currentCount = existing?.count ?? 0;
    const newCount = currentCount + 1;
    const mult = getPriceMult(tierIndex, currentCount);
    const updated: OwnedProperty = existing
      ? { ...existing, count: newCount, nextCost: Math.ceil(existing.nextCost * mult) }
      : {
          id: deal.propertyId,
          count: 1,
          upgradeLevel: 0,
          hasManager: false,
          upgradeCost: Math.floor(propDef.cost * 12),
          nextCost: Math.ceil(propDef.cost * getPriceMult(tierIndex, 0)),
        };

    const updatedDeals = state.foreclosureDeals.map(d =>
      d.id === dealId ? { ...d, claimed: true } : d
    );

    set(s => ({
      money: s.money.subtract(deal.discountedCost),
      ownedProperties: { ...s.ownedProperties, [deal.propertyId]: updated },
      foreclosureDeals: updatedDeals,
      xp: s.xp + (tierIndex + 1) * 20,
    }));

    get()._checkAchievements();
    get()._logTx('buy_property', `Acquired Distressed Property: ${propDef.name}`, -deal.discountedCost);
    track('foreclosure_deal_purchased', { propertyId: deal.propertyId, discount: deal.discountPct });
    return true;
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
