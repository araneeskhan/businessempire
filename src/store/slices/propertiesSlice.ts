import type { StateCreator } from 'zustand';
import { track } from '../../lib/analytics';
import {
  PROPERTY_CATALOG, getPriceMult, getPlayerLevel, getMilestoneMultiplier, type OwnedProperty,
} from '../../data/properties';
import { GLOBAL_UPGRADES } from '../../data/globalUpgrades';
import { MARKET_EVENTS, type ActiveMarketEvent } from '../../data/marketEvents';
import { PRESTIGE_UPGRADES } from '../../data/prestigeUpgrades';
import { ADVISOR_CATALOG } from '../../data/advisors';
import { RESEARCH_CATALOG, ECONOMIC_PHASES } from '../../data/research';
import type { GameState } from '../types';

export const EARLY_BIRD_REAL_ESTATE_DISCOUNT = 0.25; // 25% discount on real estate
export const EARLY_BIRD_DURATION_MS = 2 * 60 * 60 * 1000; // 2 hours

export function earlyBirdPropertyDiscount(state: { earlyBirdDiscountExpiry?: number }): number {
  return (state.earlyBirdDiscountExpiry ?? 0) > Date.now() ? EARLY_BIRD_REAL_ESTATE_DISCOUNT : 0;
}

export function earlyBirdRemainingMs(state: { earlyBirdDiscountExpiry?: number }): number {
  return Math.max(0, (state.earlyBirdDiscountExpiry ?? 0) - Date.now());
}

/** Advisor costDiscount is permanent while hired; research costDiscount only
 * counts while its boost is active (activeBoosts expiry) — matches how every
 * other research bonus in this game works (see transportationSlice.ts's
 * identical pattern for fleetCostDiscount).
 * Also factors in the Macroeconomic phase property discount (e.g. 20% in trough),
 * and the 25% Early Bird discount during the first 2 hours of play. */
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
  const earlyBird = earlyBirdPropertyDiscount(state);
  return advisorDiscount + researchDiscount + econDiscount + earlyBird;
}

/** Total combined property discount across prestige, black market, early bird,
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
  buyRenovation: (id: string, renovationId: string) => boolean;
  runAdCampaign: (id: string) => boolean;
  sellProperty: (id: string, qty: number) => boolean;
  propertySales: { count: number; windowStart: number };
  tickPropertyCondition: () => void;
}

export function estimatePropertyIncome(def: any, existing: any, state: any): number {
  if (!def || !existing || !existing.count) return 0;
  const base = def.baseIncome || 0;
  const count = existing.count || 0;
  const upgradeMult = Math.pow(2, existing.upgradeLevel || 0);
  const managerMult = existing.hasManager ? 2 : 1;
  const milestoneMult = getMilestoneMultiplier(count);
  
  const prestigeMilestoneMult = (state?.purchasedPrestigeUpgrades || []).includes('milestone_boost_1') ? 1.5 : 1;
  const globalMult = state?.purchasedUpgrades ? GLOBAL_UPGRADES
    .filter((u: any) => state.purchasedUpgrades.includes(u.id))
    .reduce((acc: number, u: any) => acc * u.multiplier, 1) : 1;
    
  return base * count * upgradeMult * managerMult * milestoneMult * prestigeMilestoneMult * globalMult;
}

export function getRefurbishCost(def: any, existing: any, state: any): number {
  const ips = estimatePropertyIncome(def, existing, state);
  return Math.floor(ips * 150);
}

export function getAdCampaignCost(def: any, existing: any, state: any): number {
  const ips = estimatePropertyIncome(def, existing, state);
  return Math.floor(ips * 60);
}

export const createPropertiesSlice: StateCreator<GameState, [], [], PropertiesSlice> = (set, get) => ({
  ownedProperties: {},
  purchasedUpgrades: [],
  totalUpgradesDone: 0,
  marketEvent: null,
  activeAdCampaigns: {},
  propertySales: { count: 0, windowStart: 0 },

  runAdCampaign: (propertyId: string) => {
    const state = get();
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    const existing = state.ownedProperties[propertyId];
    if (!def || !existing) return false;
    
    // Ad campaign costs 1 minute of income
    const cost = getAdCampaignCost(def, existing, state); 
    if (state.money.lt(cost)) return false;

    // 1 minute duration (60_000 ms)
    set(s => ({
      money: s.money.subtract(cost),
      activeAdCampaigns: {
        ...((s as any).activeAdCampaigns || {}),
        [propertyId]: Date.now() + 60_000,
      }
    }));
    return true;
  },

  sellProperty: (propertyId, qty) => {
    const state = get();
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    const existing = state.ownedProperties[propertyId];
    if (!def || !existing || qty <= 0) return false;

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
        propertySales: (s as any).propertySales // leave unmodified as we removed timer
      };
    });
    
    track('property_sold', { item: propertyId, qty: actualQty, refund });
    return true;
  },

  buyProperty: (propertyId) => {
    const state = get();
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    if (!def) return false;

    const existing = state.ownedProperties[propertyId];
    const rawCost = existing ? existing.nextCost : def.cost;
    const bmDiscount = (state.propertyDiscountExpiry ?? 0) > Date.now() ? (state.propertyDiscountPct ?? 0) : 0;
    const totalDiscount = getActivePropertyDiscount(state);
    const buyCost = Math.ceil(rawCost * (1 - totalDiscount));
    if (!state.canAfford(buyCost)) {
      track('purchase_attempt_failed', { item: propertyId });
      return false;
    }
    // Consume the one-time black market discount
    if (bmDiscount > 0) set({ propertyDiscountPct: 0, propertyDiscountExpiry: 0 });

    const tierIndex = PROPERTY_CATALOG.indexOf(def);
    const currentCount = existing?.count ?? 0;
    const newCount  = currentCount + 1;
    const mult = getPriceMult(tierIndex, currentCount);
    const updated: OwnedProperty = existing
      ? { ...existing, count: newCount, nextCost: Math.ceil(existing.nextCost * mult) }
      : { id: propertyId, count: 1, upgradeLevel: 0, hasManager: false,
          upgradeCost: Math.floor(def.cost * 12),
          nextCost: Math.ceil(def.cost * getPriceMult(tierIndex, 0)) };

    const prevXp = state.xp;
    const prevLevel = getPlayerLevel(prevXp);
    const wasFirstEver = Object.keys(state.ownedProperties).length === 0;
    set(s => ({
      money: s.money.subtract(buyCost),
      xp: s.xp + (tierIndex + 1) * 10,
      ownedProperties: { ...s.ownedProperties, [propertyId]: updated },
    }));
    get()._checkAchievements();
    get()._logTx('buy_property', `Bought ${def.name}`, -buyCost);
    if (wasFirstEver) track('first_property_bought');
    const newLevel = getPlayerLevel(get().xp);
    if (newLevel > prevLevel) {
      track('level_up', { level: newLevel });
      if (newLevel === 10) track('crime_tab_unlocked');
    }
    return true;
  },

  buyPropertyMultiple: (propertyId, count) => {
    // Batch all purchases into a single set() call instead of N individual state updates
    const state = get();
    const def   = PROPERTY_CATALOG.find(p => p.id === propertyId);
    if (!def) return 0;

    const totalDiscount = getActivePropertyDiscount(state);
    const bmDiscount   = (state.propertyDiscountExpiry ?? 0) > Date.now() ? (state.propertyDiscountPct ?? 0) : 0;

    let existing       = state.ownedProperties[propertyId];
    let nextCost       = existing ? existing.nextCost : def.cost;
    let totalSpent     = 0;
    let bought         = 0;
    const tierIndex    = PROPERTY_CATALOG.indexOf(def);
    let countSoFar     = existing?.count ?? 0;

    for (let i = 0; i < count; i++) {
      const buyCost = Math.ceil(nextCost * (1 - totalDiscount));
      if (state.money.subtract(totalSpent).lt(buyCost)) break;
      totalSpent += buyCost;
      nextCost   = Math.ceil(nextCost * getPriceMult(tierIndex, countSoFar));
      countSoFar++;
      bought++;
    }

    if (bought === 0) return 0;

    const newCount  = (existing?.count ?? 0) + bought;
    const updated: OwnedProperty = existing
      ? { ...existing, count: newCount, nextCost }
      : { id: propertyId, count: bought, upgradeLevel: 0, hasManager: false,
          upgradeCost: Math.floor(def.cost * 12), nextCost };

    if (bmDiscount > 0) {
      set(s => ({
        money: s.money.subtract(totalSpent),
        xp:    s.xp + (tierIndex + 1) * 10 * bought,
        ownedProperties: { ...s.ownedProperties, [propertyId]: updated },
        propertyDiscountPct: 0, propertyDiscountExpiry: 0,
      }));
    } else {
      set(s => ({
        money: s.money.subtract(totalSpent),
        xp:    s.xp + (tierIndex + 1) * 10 * bought,
        ownedProperties: { ...s.ownedProperties, [propertyId]: updated },
      }));
    }

    get()._checkAchievements();
    return bought;
  },

  upgradeProperty: (propertyId) => {
    const state = get();
    const owned = state.ownedProperties[propertyId];
    if (!owned) return false;
    const discount = Math.min(propertyUpgradeDiscount(state), 0.80);
    const cost = Math.ceil(owned.upgradeCost * (1 - discount));
    if (!state.canAfford(cost)) return false;

    set(s => ({
      money: s.money.subtract(cost),
      totalUpgradesDone: s.totalUpgradesDone + 1,
      xp: s.xp + 5,
      ownedProperties: {
        ...s.ownedProperties,
        [propertyId]: { ...owned, upgradeLevel: owned.upgradeLevel + 1, upgradeCost: Math.floor(owned.upgradeCost * 5) },
      },
    }));
    get()._checkAchievements();
    return true;
  },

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

  refurbishProperty: (propertyId: string) => {
    const state = get();
    const existing = state.ownedProperties[propertyId];
    if (!existing) return false;
    
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    if (!def) return false;
    
    // Refurbish costs 5 minutes of income
    const cost = getRefurbishCost(def, existing, state);
    if (state.money.lt(cost)) return false;
    
    set(s => ({
      money: s.money.subtract(cost),
      ownedProperties: {
        ...s.ownedProperties,
        [propertyId]: { ...existing, condition: 100 }
      }
    }));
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
        if (prop.count > 0) {
          const oldCond = prop.condition ?? 100;
          if (oldCond > 0) {
            // degrade by 1% to 2% every tick (this tick runs every X seconds)
            const decay = Math.random() * 2 + 1;
            newProps[id] = { ...prop, condition: Math.max(0, oldCond - decay) };
            changed = true;
          }
        }
      });
      return changed ? { ownedProperties: newProps } : {};
    });
  },
});
