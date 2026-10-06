import type { StateCreator } from 'zustand';
import { track } from '../../lib/analytics';
import {
  PROPERTY_CATALOG, PROPERTY_CARE, PROPERTY_CAMPAIGNS, getPropertyCare, getPropertyCampaign,
  getPriceMult, getPlayerLevel, getPropertyBaseGrossPerSecond,
  type OwnedProperty, type PropertyDef, type PropertyCarePolicy, type PropertyCampaignGoal,
} from '../../data/properties';
import { GLOBAL_UPGRADES } from '../../data/globalUpgrades';
import { MARKET_EVENTS, type ActiveMarketEvent } from '../../data/marketEvents';
import { PRESTIGE_UPGRADES } from '../../data/prestigeUpgrades';
import { ADVISOR_CATALOG } from '../../data/advisors';
import { RESEARCH_CATALOG, ECONOMIC_PHASES } from '../../data/research';
import type { GameState } from '../types';
import { clampMetric, districtForProperty, newDistrictState } from '../../data/livingDistricts';

/** Advisor costDiscount is permanent while hired; research costDiscount only
 * counts while its boost is active (activeBoosts expiry) — matches how every
 * other research bonus in this game works (see transportationSlice.ts's
 * identical pattern for fleetCostDiscount).
 * Also factors in the macroeconomic phase property discount. */
export function propertyCostDiscount(state: GameState): number {
  const advisorDiscount = (state.hiredAdvisors || []).reduce((d, id) => {
    const a = ADVISOR_CATALOG.find(x => x.id === id);
    return d + (a?.costDiscount ?? 0);
  }, 0);
  const now = Date.now();
  const researchDiscount = (state.completedResearch || []).reduce((d, id) => {
    if ((state.activeBoosts?.[id] ?? 0) <= now) return d;
    const r = RESEARCH_CATALOG.find(x => x.id === id);
    return d + (r?.costDiscount ?? 0);
  }, 0);
  const econDiscount = ECONOMIC_PHASES[state.economicPhase]?.propertyDiscount ?? 0;
  return advisorDiscount + researchDiscount + econDiscount;
}

/** Total combined property discount across prestige, black market,
 * advisors, research, and macroeconomic phases, capped at 80%. */
export function getActivePropertyDiscount(state: GameState): number {
  const prestigeDiscount = (state.purchasedPrestigeUpgrades || []).reduce((acc, id) => {
    const u = PRESTIGE_UPGRADES.find(x => x.id === id);
    return acc + (u?.costDiscount ?? 0);
  }, 0);
  const bmDiscount = (state.propertyDiscountExpiry ?? 0) > Date.now() ? (state.propertyDiscountPct ?? 0) : 0;
  return Math.min(prestigeDiscount + bmDiscount + propertyCostDiscount(state), 0.80);
}

/** Same idea for upgradeProperty's cost — CFO advisor + Lean Operations/
 * Process Automation research both promise "-X% upgrade costs" but neither
 * was ever wired into upgradeProperty, which used to apply zero discount. */
export function propertyUpgradeDiscount(state: GameState): number {
  const advisorDiscount = state.hiredAdvisors.reduce((d, id) => {
    const a = ADVISOR_CATALOG.find(x => x.id === id);
    return d + (a?.upgradeDiscount ?? 0);
  }, 0);
  const now = Date.now();
  const researchDiscount = state.completedResearch.reduce((d, id) => {
    if ((state.activeBoosts[id] ?? 0) <= now) return d;
    const r = RESEARCH_CATALOG.find(x => x.id === id);
    return d + (r?.upgradeDiscount ?? 0);
  }, 0);
  return advisorDiscount + researchDiscount;
}

export interface PropertiesSlice {
  ownedProperties: Record<string, OwnedProperty>;
  purchasedUpgrades: string[];
  totalUpgradesDone: number;
  marketEvent: ActiveMarketEvent | null;
  activeAdCampaigns: Record<string, number>;
  buyProperty: (id: string) => boolean;
  buyPropertyMultiple: (id: string, count: number) => number;
  upgradeProperty: (id: string) => boolean;
  hireManager: (id: string) => boolean;
  buyGlobalUpgrade: (id: string) => boolean;
  tryFireMarketEvent: () => void;
  refurbishProperty: (id: string) => boolean;
  setPropertyCarePolicy: (id: string, policy: PropertyCarePolicy) => boolean;
  buyRenovation: (id: string, renovationId: string) => boolean;
  runAdCampaign: (id: string, goal?: PropertyCampaignGoal) => boolean;
  sellProperty: (id: string, qty: number) => boolean;
  tickPropertyCondition: () => void;
}

type PropertyPricingState = Pick<GameState, 'purchasedPrestigeUpgrades' | 'purchasedUpgrades'>;
type PropertyPricingOwned = Pick<OwnedProperty, 'count' | 'upgradeLevel' | 'hasManager' | 'condition'>;

export function estimatePropertyIncome(def: PropertyDef, existing: PropertyPricingOwned, state: PropertyPricingState): number {
  if (!def || !existing || !existing.count) return 0;
  const gross = getPropertyBaseGrossPerSecond(
    def, existing.count, existing.upgradeLevel ?? 0, !!existing.hasManager
  );
  
  const prestigeMilestoneMult = state.purchasedPrestigeUpgrades.includes('milestone_boost_1') ? 1.5 : 1;
  const globalMult = GLOBAL_UPGRADES
    .filter(u => state.purchasedUpgrades.includes(u.id))
    .reduce((acc, u) => acc * u.multiplier, 1);
    
  return gross * prestigeMilestoneMult * globalMult;
}

export function getRefurbishCost(def: PropertyDef, existing: PropertyPricingOwned, state: PropertyPricingState): number {
  const ips = estimatePropertyIncome(def, existing, state);
  const missing = Math.min(100, Math.max(0, 100 - (existing.condition ?? 100)));
  return missing === 0 ? 0 : Math.max(1, Math.ceil(ips * missing));
}

export function getAdCampaignCost(
  def: PropertyDef, existing: PropertyPricingOwned, state: PropertyPricingState,
  goal: PropertyCampaignGoal = 'flash',
): number {
  const ips = estimatePropertyIncome(def, existing, state);
  return Math.floor(ips * getPropertyCampaign(goal).costSeconds);
}

export const createPropertiesSlice: StateCreator<GameState, [], [], PropertiesSlice> = (set, get) => ({
  ownedProperties: {},
  purchasedUpgrades: [],
  totalUpgradesDone: 0,
  marketEvent: null,
  activeAdCampaigns: {},

  runAdCampaign: (propertyId: string, goal: PropertyCampaignGoal = 'flash') => {
    const state = get();
    if (!Object.prototype.hasOwnProperty.call(PROPERTY_CAMPAIGNS, goal)) return false;
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    const existing = state.ownedProperties[propertyId];
    if (!def || !existing) return false;
    if ((state.activeAdCampaigns[propertyId] ?? 0) > Date.now()) return false;
    
    const campaign = PROPERTY_CAMPAIGNS[goal];
    const cost = getAdCampaignCost(def, existing, state, goal);
    if (state.money.lt(cost)) return false;

    const districtId = districtForProperty(propertyId);
    set(s => ({
      money: s.money.subtract(cost),
      reputation: Math.min(100, s.reputation + campaign.reputation),
      livingDistricts: districtId ? {
        ...s.livingDistricts,
        [districtId]: (() => {
          const district = s.livingDistricts[districtId] ?? newDistrictState();
          return {
            ...district,
            demand: clampMetric(district.demand + (goal === 'flash' ? 4 : 2)),
            reputation: clampMetric(district.reputation + (goal === 'brand' ? 5 : 0)),
          };
        })(),
      } : s.livingDistricts,
      ownedProperties: {
        ...s.ownedProperties,
        [propertyId]: { ...s.ownedProperties[propertyId], campaignGoal: goal },
      },
      activeAdCampaigns: {
        ...s.activeAdCampaigns,
        [propertyId]: Date.now() + campaign.durationMs,
      }
    }));
    return true;
  },

  sellProperty: (propertyId, qty) => {
    const state = get();
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    const existing = state.ownedProperties[propertyId];
    if (!def || !existing || !Number.isSafeInteger(qty) || qty <= 0
      || state.pendingPropertyPurchases[propertyId] || state.propertyRefurbishments[propertyId] || state.propertyUpgrades[propertyId]) return false;

    const level = getPlayerLevel(state.xp);
    // Limit: sell max (level * 5) properties per transaction
    const maxSales = Math.max(1, Math.floor(level * 5));
    
    // Cap the quantity they are trying to sell by their transaction limit and their actual count
    const actualQty = Math.min(qty, maxSales, existing.count);
    if (actualQty <= 0) return false;

    let totalValue = 0;
    let currentCost = existing.nextCost;
    const tierIndex = PROPERTY_CATALOG.indexOf(def);
    
    for (let i = 0; i < actualQty; i++) {
        const costOfThisOne = Math.ceil(currentCost / getPriceMult(tierIndex, existing.count - 1 - i));
        totalValue += costOfThisOne;
        currentCost = costOfThisOne;
    }

    const upgradeSpend = existing.upgradeLevel > 0 ? (existing.upgradeCost * 2) : 0;
    const proportionalUpgradeSpend = upgradeSpend * (actualQty / existing.count);
    const refund = Math.floor((totalValue + proportionalUpgradeSpend) * 0.80);

    const newCount = existing.count - actualQty;
    
    set(s => {
      const nextOwned = { ...s.ownedProperties };
      if (newCount <= 0) {
        delete nextOwned[propertyId];
      } else {
        nextOwned[propertyId] = {
          ...existing,
          count: newCount,
          nextCost: currentCost,
        };
      }
      return {
        money: s.money.add(refund),
        ownedProperties: nextOwned,
      };
    });
    
    track('property_sold', { item: propertyId, qty: actualQty, refund });
    return true;
  },

  buyProperty: propertyId => get().startPropertyPurchase(propertyId, 1) === 1,

  buyPropertyMultiple: (propertyId, count) => get().startPropertyPurchase(propertyId, count),

  upgradeProperty: propertyId => get().startPropertyUpgrade(propertyId),

  hireManager: (propertyId) => {
    const state = get();
    const owned = state.ownedProperties[propertyId];
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    if (!owned || !def || owned.hasManager || !state.canAfford(def.managerCost)) return false;

    set(s => ({
      money: s.money.subtract(def.managerCost),
      ownedProperties: { ...s.ownedProperties, [propertyId]: { ...owned, hasManager: true } },
    }));
    get()._checkAchievements();
    return true;
  },

  buyGlobalUpgrade: (upgradeId) => {
    const state = get();
    if (state.purchasedUpgrades.includes(upgradeId)) return false;
    const def = GLOBAL_UPGRADES.find(u => u.id === upgradeId);
    if (!def || !state.canAfford(def.cost)) return false;

    set(s => ({ money: s.money.subtract(def.cost), purchasedUpgrades: [...s.purchasedUpgrades, upgradeId] }));
    get()._checkAchievements();
    return true;
  },

  tryFireMarketEvent: () => {
    const { marketEvent } = get();
    if (marketEvent) {
      if (Date.now() > marketEvent.expiresAt) set({ marketEvent: null });
      return;
    }
    // 2% chance per 5s check ≈ one event every ~4 minutes on average.
    // Old value (8%) was firing roughly every minute — too punishing.
    if (Math.random() > 0.02) return;
    const ev = MARKET_EVENTS[Math.floor(Math.random() * MARKET_EVENTS.length)];
    set({ marketEvent: { def: ev, expiresAt: Date.now() + ev.durationMs } });
  },

  refurbishProperty: propertyId => get().startPropertyRefurbishment(propertyId),

  setPropertyCarePolicy: (propertyId, policy) => {
    if (!Object.prototype.hasOwnProperty.call(PROPERTY_CARE, policy)) return false;
    const owned = get().ownedProperties[propertyId];
    if (!owned || owned.count < 1) return false;
    if ((owned.carePolicy ?? 'reactive') === policy) return true;
    set(s => ({ ownedProperties: {
      ...s.ownedProperties,
      [propertyId]: { ...s.ownedProperties[propertyId], carePolicy: policy },
    } }));
    return true;
  },

  buyRenovation: (propertyId: string, renovationId: string) => {
    const state = get();
    const existing = state.ownedProperties[propertyId];
    if (!existing) return false;
    
    // We import RENOVATIONS dynamically to avoid circular dependencies if any
    const { RENOVATIONS } = require('../../data/properties');
    const renDef = RENOVATIONS.find((r: any) => r.id === renovationId);
    if (!renDef) return false;
    
    if (state.money.lt(renDef.cost)) return false;
    
    const currRen = existing.renovationIds || [];
    if (currRen.includes(renovationId)) return false; // already own
    
    set(s => ({
      money: s.money.subtract(renDef.cost),
      ownedProperties: {
        ...s.ownedProperties,
        [propertyId]: { ...existing, renovationIds: [...currRen, renovationId] }
      }
    }));
    return true;
  },

  tickPropertyCondition: () => {
    set(s => {
      let changed = false;
      const newProps = { ...s.ownedProperties };
      Object.keys(newProps).forEach(id => {
        const prop = newProps[id];
        // Only properties we own degrade
        if (prop.count > 0 && !s.propertyRefurbishments[id]) {
          const oldCond = prop.condition ?? 100;
          if (oldCond > 0) {
            const decay = (Math.random() * 2 + 1)
              * getPropertyCare(prop.carePolicy).decayMultiplier;
            newProps[id] = { ...prop, condition: Math.max(0, oldCond - decay) };
            changed = true;
          }
        }
      });
      return changed ? { ownedProperties: newProps } : {};
    });
  },
});
