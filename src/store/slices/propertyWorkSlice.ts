import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { PROPERTY_CATALOG, getPriceMult, getPlayerLevel } from '../../data/properties';
import { getActivePropertyDiscount, getRefurbishCost, propertyUpgradeDiscount } from './propertiesSlice';
import { districtForProperty, newDistrictState, clampMetric } from '../../data/livingDistricts';
import { track } from '../../lib/analytics';
import { propertyPurchaseDurationMs, propertyUpgradeDurationMs, refurbishmentDurationMs, applyPropertyPurchase, applyPropertyUpgrade,
  type PropertyPurchaseJob, type PropertyRefurbishmentJob, type PropertyUpgradeJob, type PropertyWorkCompletion } from '../../data/propertyWork';

export interface PropertyWorkSlice {
  pendingPropertyPurchases: Record<string, PropertyPurchaseJob>;
  propertyRefurbishments: Record<string, PropertyRefurbishmentJob>;
  propertyUpgrades: Record<string, PropertyUpgradeJob>;
  startPropertyPurchase: (id: string, quantity: number, foreclosureDealId?: string) => number;
  startPropertyRefurbishment: (id: string) => boolean;
  startPropertyUpgrade: (id: string) => boolean;
  tickPropertyWork: (now?: number) => PropertyWorkCompletion[];
}
const NO_COMPLETIONS: PropertyWorkCompletion[] = [];

export const createPropertyWorkSlice: StateCreator<GameState, [], [], PropertyWorkSlice> = (set, get) => ({
  pendingPropertyPurchases: {}, propertyRefurbishments: {}, propertyUpgrades: {},
  startPropertyPurchase: (id, quantity, foreclosureDealId) => {
    const s = get(); const now = Date.now();
    const def = PROPERTY_CATALOG.find(p => p.id === id);
    if (!def || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000 || s.pendingPropertyPurchases[id] || s.propertyRefurbishments[id] || s.propertyUpgrades[id]) return 0;
    if (s.fitoutJobs.some(j => j.propertyId === id)) return 0;
    const deal = foreclosureDealId ? s.foreclosureDeals.find(d => d.id === foreclosureDealId) : undefined;
    if (foreclosureDealId && (!deal || deal.propertyId !== id || deal.claimed || deal.expiresAt <= now || quantity !== 1)) return 0;
    const owned = s.ownedProperties[id];
    const firstOfType = !owned || owned.count < 1;
    const tier = PROPERTY_CATALOG.indexOf(def);
    const discount = getActivePropertyDiscount(s);
    let nextCost = owned?.nextCost ?? def.cost;
    let cost = 0; let reserved = 0;
    for (let i = 0; i < quantity; i++) {
      const price = deal ? deal.discountedCost : Math.ceil(nextCost * (1 - discount));
      const followingCost = Math.ceil(nextCost * getPriceMult(tier, (owned?.count ?? 0) + i));
      const totalCost = cost + price;
      if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(followingCost)
        || !Number.isFinite(totalCost) || s.money.lt(totalCost)) break;
      cost = totalCost; reserved++; nextCost = followingCost;
    }
    if (!reserved) { track('purchase_attempt_failed', { item: id }); return 0; }
    const consumeDiscount = !deal && s.propertyDiscountExpiry > now && s.propertyDiscountPct > 0;
    const job: PropertyPurchaseJob = { propertyId: id, quantity: reserved, cost, nextCost,
      xp: (tier + 1) * (deal ? 20 : 10) * reserved, startedAt: now,
      completesAt: now + propertyPurchaseDurationMs(id, firstOfType), firstOfType };
    set({ money: s.money.subtract(cost), pendingPropertyPurchases: { ...s.pendingPropertyPurchases, [id]: job },
      ...(consumeDiscount ? { propertyDiscountPct: 0, propertyDiscountExpiry: 0 } : {}),
      ...(deal ? { foreclosureDeals: s.foreclosureDeals.map(d => d.id === deal.id ? { ...d, claimed: true } : d) } : {}) });
    get()._logTx('buy_property', `Closing ordered: ${def.name} x${reserved}`, -cost);
    if (deal) track('foreclosure_deal_purchased', { propertyId: id, discount: deal.discountPct });
    return reserved;
  },
  startPropertyRefurbishment: id => {
    const s = get(); const now = Date.now();
    const owned = s.ownedProperties[id]; const def = PROPERTY_CATALOG.find(p => p.id === id);
    if (!owned || !def || owned.count < 1 || s.propertyRefurbishments[id] || s.pendingPropertyPurchases[id] || s.propertyUpgrades[id]) return false;
    if (s.fitoutJobs.some(j => j.propertyId === id)) return false;
    const condition = Math.max(0, Math.min(100, owned.condition ?? 100));
    if (condition >= 100) return false;
    const cost = getRefurbishCost(def, owned, s);
    if (!Number.isFinite(cost) || cost <= 0 || s.money.lt(cost)) return false;
    set({ money: s.money.subtract(cost), propertyRefurbishments: { ...s.propertyRefurbishments, [id]: {
      propertyId: id, cost, fromCondition: condition, startedAt: now, completesAt: now + refurbishmentDurationMs(condition, id),
    } } });
    return true;
  },
  startPropertyUpgrade: id => {
    const s = get(), owned = s.ownedProperties[id], now = Date.now();
    if (!owned || owned.count < 1 || !PROPERTY_CATALOG.some(p => p.id === id) || s.propertyUpgrades[id]
      || s.pendingPropertyPurchases[id] || s.propertyRefurbishments[id]) return false;
    if (s.fitoutJobs.some(j => j.propertyId === id)) return false;
    const cost = Math.ceil(owned.upgradeCost * (1 - Math.min(propertyUpgradeDiscount(s), 0.80)));
    const nextUpgradeCost = Math.floor(owned.upgradeCost * 5);
    if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(nextUpgradeCost) || nextUpgradeCost <= 0
      || !Number.isSafeInteger(owned.upgradeLevel) || owned.upgradeLevel < 0 || !s.canAfford(cost)) return false;
    set({ money: s.money.subtract(cost), propertyUpgrades: { ...s.propertyUpgrades, [id]: { propertyId: id, cost,
      fromLevel: owned.upgradeLevel, nextUpgradeCost, startedAt: now, completesAt: now + propertyUpgradeDurationMs(id, owned.upgradeLevel) } } });
    get()._logTx('expense', 'Property improvements: ' + id, -cost);
    return true;
  },
  tickPropertyWork: (now = Date.now()) => {
    const s = get();
    const purchases = Object.values(s.pendingPropertyPurchases).filter(j => j.completesAt <= now);
    const repairs = Object.values(s.propertyRefurbishments).filter(j => j.completesAt <= now);
    const upgrades = Object.values(s.propertyUpgrades).filter(j => j.completesAt <= now);
    if (!purchases.length && !repairs.length && !upgrades.length) return NO_COMPLETIONS;
    const owned = { ...s.ownedProperties }; const pending = { ...s.pendingPropertyPurchases };
    const refurbishments = { ...s.propertyRefurbishments }; const districts = { ...s.livingDistricts };
    const pendingUpgrades = { ...s.propertyUpgrades };
    const completions: PropertyWorkCompletion[] = [];
    let xp = s.xp;
    const firstEver = Object.values(owned).every(p => p.count < 1);
    for (const job of purchases) {
      owned[job.propertyId] = applyPropertyPurchase(owned[job.propertyId], job);
      delete pending[job.propertyId]; xp += job.xp;
      completions.push({ propertyId: job.propertyId, kind: 'purchase', quantity: job.quantity });
    }
    for (const job of repairs) {
      const property = owned[job.propertyId]; delete refurbishments[job.propertyId];
      if (!property) continue;
      owned[job.propertyId] = { ...property, condition: 100 };
      const districtId = districtForProperty(job.propertyId);
      if (districtId) {
        const district = districts[districtId] ?? newDistrictState(); const recovered = 100 - job.fromCondition;
        districts[districtId] = { ...district, occupancy: clampMetric(district.occupancy + Math.min(9, recovered * 0.12)), reputation: clampMetric(district.reputation + Math.min(5, recovered * 0.06)) };
      }
      completions.push({ propertyId: job.propertyId, kind: 'refurbishment', quantity: property.count });
    }
    let upgradesDone = 0;
    for (const job of upgrades) {
      const property = owned[job.propertyId]; delete pendingUpgrades[job.propertyId];
      if (!property || property.upgradeLevel !== job.fromLevel) continue;
      owned[job.propertyId] = applyPropertyUpgrade(property, job); upgradesDone++; xp += 5;
      completions.push({ propertyId: job.propertyId, kind: 'upgrade', quantity: property.count });
    }
    set({ ownedProperties: owned, pendingPropertyPurchases: pending, propertyRefurbishments: refurbishments,
      propertyUpgrades: pendingUpgrades, livingDistricts: districts, xp, totalUpgradesDone: s.totalUpgradesDone + upgradesDone });
    if (purchases.length || upgradesDone) {
      get()._checkAchievements();
      if (firstEver && purchases.length) track('first_property_bought');
      const level = getPlayerLevel(xp);
      if (level > getPlayerLevel(s.xp)) { track('level_up', { level }); if (level === 10) track('crime_tab_unlocked'); }
    }
    return completions;
  },
});
