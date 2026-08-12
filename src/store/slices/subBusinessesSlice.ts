import type { StateCreator } from 'zustand';
import { SUB_BUSINESS_CATALOG } from '../../data/subBusinesses';
import type { OwnedSubBusiness } from '../../data/subBusinesses';
import type { GameState } from '../types';

export interface SubBusinessesSlice {
  ownedSubBusinesses: Record<string, OwnedSubBusiness>;
  buySubBusiness: (id: string) => boolean;
  upgradeSubBusiness: (id: string) => boolean;
}

export const createSubBusinessesSlice: StateCreator<GameState, [], [], SubBusinessesSlice> = (set, get) => ({
  ownedSubBusinesses: {},

  buySubBusiness: (subId) => {
    const state = get();
    const def = SUB_BUSINESS_CATALOG.find(s => s.id === subId);
    if (!def || state.ownedSubBusinesses[subId] || !state.canAfford(def.cost)) return false;
    const parentOwned = state.ownedProperties[def.propertyId];
    if (!parentOwned) return false;

    set(s => ({
      money: s.money.subtract(def.cost),
      xp: s.xp + 15,
      ownedSubBusinesses: {
        ...s.ownedSubBusinesses,
        [subId]: { id: subId, level: 1, nextUpgradeCost: def.upgradeCost },
      },
    }));
    get()._checkAchievements();
    return true;
  },

  upgradeSubBusiness: (subId) => {
    const state = get();
    const owned = state.ownedSubBusinesses[subId];
    const def = SUB_BUSINESS_CATALOG.find(s => s.id === subId);
    if (!owned || !def || owned.level >= def.maxLevel || !state.canAfford(owned.nextUpgradeCost)) return false;

    const newLevel = owned.level + 1;
    set(s => ({
      money: s.money.subtract(owned.nextUpgradeCost),
      xp: s.xp + 5,
      ownedSubBusinesses: {
        ...s.ownedSubBusinesses,
        [subId]: { ...owned, level: newLevel, nextUpgradeCost: Math.floor(def.upgradeCost * Math.pow(2, newLevel - 1)) },
      },
    }));
    return true;
  },
});
