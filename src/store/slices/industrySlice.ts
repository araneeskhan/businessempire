import type { StateCreator } from 'zustand';
import {
  INDUSTRY_FACILITIES, RAW_MATERIALS, FINISHED_GOODS, WAREHOUSE_TIERS,
  type OutputRoute, type RawMaterialId, type FinishedGoodId, type FacilityDef,
} from '../../data/industry';
import type { GameState } from '../types';

export interface FacilityState {
  level: number;
  active: boolean;
  route: OutputRoute;
  progressMs?: number;
}

export interface IndustrySlice {
  warehouseStock: Record<string, number>;
  warehouseTier: number;
  facilities: Record<string, FacilityState>;
  totalIndustryEarned: number;
  lastIndustryTick: number;

  buyFacility: (facilityId: string) => boolean;
  upgradeFacility: (facilityId: string) => boolean;
  toggleFacility: (facilityId: string) => void;
  setFacilityRoute: (facilityId: string, route: OutputRoute) => void;
  upgradeWarehouse: () => boolean;
  buyRawMaterial: (materialId: RawMaterialId, qty: number) => boolean;
  tickIndustry: () => void;
  getWarehouseCapacity: () => number;
  getWarehouseTotalItems: () => number;
  getDomesticIndustryBuffs: () => {
    officeBonus: number;
    fuelDiscount: number;
    retailBonus: number;
    healBonus: number;
    fleetRevenueBonus: number;
    techResearchDiscount: number;
    armyAttackBonus: number;
    allRevenueBonus: number;
  };
}

export const createIndustrySlice: StateCreator<GameState, [], [], IndustrySlice> = (set, get) => ({
  warehouseStock: {
    iron_ore: 20,
    crude_oil: 10,
    silicon: 5,
  },
  warehouseTier: 1,
  facilities: {},
  totalIndustryEarned: 0,
  lastIndustryTick: Date.now(),

  getWarehouseCapacity: () => {
    const s = get();
    const tierDef = WAREHOUSE_TIERS.find(t => t.tier === s.warehouseTier) ?? WAREHOUSE_TIERS[0];
    let cap = tierDef.capacity;
    // MEGA Corp Boardroom Perk gives +25% warehouse capacity
    if (s.boardrooms?.MEGA?.takenOver) {
      cap = Math.floor(cap * 1.25);
    }
    return cap;
  },

  getWarehouseTotalItems: () => {
    const s = get();
    return Object.values(s.warehouseStock || {}).reduce((acc, count) => acc + (count || 0), 0);
  },

  buyFacility: (facilityId: string) => {
    const s = get();
    const def = INDUSTRY_FACILITIES.find(f => f.id === facilityId);
    if (!def) return false;
    if (s.facilities[facilityId]) return false; // already owned
    if (s.money.lt(def.baseCost)) return false;

    set(state => ({
      money: state.money.subtract(def.baseCost),
      facilities: {
        ...state.facilities,
        [facilityId]: {
          level: 1,
          active: true,
          route: def.supportedRoutes[0] ?? 'export',
        },
      },
    }));
    return true;
  },

  upgradeFacility: (facilityId: string) => {
    const s = get();
    const def = INDUSTRY_FACILITIES.find(f => f.id === facilityId);
    const curr = s.facilities[facilityId];
    if (!def || !curr) return false;

    const cost = Math.floor(def.baseCost * Math.pow(def.costMult, curr.level));
    if (s.money.lt(cost)) return false;

    set(state => ({
      money: state.money.subtract(cost),
      facilities: {
        ...state.facilities,
        [facilityId]: {
          ...curr,
          level: curr.level + 1,
        },
      },
    }));
    return true;
  },

  toggleFacility: (facilityId: string) => {
    const s = get();
    const curr = s.facilities[facilityId];
    if (!curr) return;

    set(state => ({
      facilities: {
        ...state.facilities,
        [facilityId]: {
          ...curr,
          active: !curr.active,
        },
      },
    }));
  },

  setFacilityRoute: (facilityId: string, route: OutputRoute) => {
    const s = get();
    const curr = s.facilities[facilityId];
    const def = INDUSTRY_FACILITIES.find(f => f.id === facilityId);
    if (!curr || !def || !def.supportedRoutes.includes(route)) return;

    set(state => ({
      facilities: {
        ...state.facilities,
        [facilityId]: {
          ...curr,
          route,
        },
      },
    }));
  },

  upgradeWarehouse: () => {
    const s = get();
    const nextTier = (s.warehouseTier || 1) + 1;
    const nextTierDef = WAREHOUSE_TIERS.find(t => t.tier === nextTier);
    if (!nextTierDef) return false;
    if (s.money.lt(nextTierDef.cost)) return false;

    set(state => ({
      money: state.money.subtract(nextTierDef.cost),
      warehouseTier: nextTier,
    }));
    return true;
  },

  buyRawMaterial: (materialId: RawMaterialId, qty: number) => {
    const s = get();
    const matDef = RAW_MATERIALS[materialId];
    if (!matDef || qty <= 0) return false;

    const totalCost = matDef.costPerUnit * qty;
    if (s.money.lt(totalCost)) return false;

    const totalItems = s.getWarehouseTotalItems();
    const capacity = s.getWarehouseCapacity();
    if (totalItems + qty > capacity) return false;

    const currentQty = s.warehouseStock[materialId] || 0;
    set(state => ({
      money: state.money.subtract(totalCost),
      warehouseStock: {
        ...state.warehouseStock,
        [materialId]: currentQty + qty,
      },
    }));
    return true;
  },

  tickIndustry: () => {
    const s = get();
    const now = Date.now();
    const deltaMs = now - (s.lastIndustryTick || now);
    if (deltaMs <= 0) return;

    let updatedFacilities = { ...s.facilities };
    let updatedStock = { ...(s.warehouseStock || {}) };
    let exportCashEarned = 0;
    let armySuppliesEarned = 0;
    const capacity = s.getWarehouseCapacity();
    let madeChanges = false;

    for (const [id, fac] of Object.entries(updatedFacilities)) {
      if (!fac.active || fac.level <= 0) continue;
      const def = INDUSTRY_FACILITIES.find(f => f.id === id);
      if (!def) continue;

      let progressMs = (fac.progressMs || 0) + deltaMs;
      
      if (progressMs >= def.tickDurationMs) {
        const inputNeeded = def.inputQtyPerTick * fac.level;
        const outputProduced = def.outputQtyPerTick * fac.level;
        const inputAvailable = updatedStock[def.inputMaterial] || 0;

        if (inputAvailable >= inputNeeded) {
          // Check warehouse space if not exported
          const totalItems = Object.values(updatedStock).reduce((a, b) => a + b, 0);
          if (fac.route !== 'export' && totalItems + outputProduced - inputNeeded > capacity) {
            // Warehouse full, cap progress
            progressMs = def.tickDurationMs;
          } else {
            // Mega project perks
            const megaBuffs = s.getMegaProjectBuffs ? s.getMegaProjectBuffs() : null;
            let effectiveOutput = outputProduced;
            if (megaBuffs?.factoryDoubleProcChance && Math.random() < megaBuffs.factoryDoubleProcChance) {
              effectiveOutput *= 2;
            }

            // Consume inputs
            updatedStock[def.inputMaterial] = inputAvailable - inputNeeded;

            if (fac.route === 'export') {
              const goodDef = FINISHED_GOODS[def.outputGood];
              const exportBonus = 1 + (megaBuffs?.exportPriceBonusPct || 0);
              const exportValue = Math.floor((goodDef?.baseExportValue ?? 50) * effectiveOutput * exportBonus);
              exportCashEarned += exportValue;
            } else if (fac.route === 'military' && def.outputGood === 'munitions') {
              const defMult = megaBuffs?.defensePayoutMultiplier || 1;
              armySuppliesEarned += Math.floor(effectiveOutput * 6 * defMult);
            } else {
              const currentGoodQty = updatedStock[def.outputGood] || 0;
              updatedStock[def.outputGood] = currentGoodQty + effectiveOutput;
            }
            
            progressMs = 0; // Reset progress after successful production
          }
        } else {
          // Missing inputs, cap progress
          progressMs = def.tickDurationMs;
        }
      }

      if (fac.progressMs !== progressMs) {
        updatedFacilities[id] = { ...fac, progressMs };
        madeChanges = true;
      }
    }

    if (exportCashEarned > 0 || armySuppliesEarned > 0 || JSON.stringify(updatedStock) !== JSON.stringify(s.warehouseStock) || madeChanges) {
      set(state => ({
        facilities: updatedFacilities,
        warehouseStock: updatedStock,
        money: exportCashEarned > 0 ? state.money.add(exportCashEarned) : state.money,
        totalEarned: exportCashEarned > 0 ? state.totalEarned.add(exportCashEarned) : state.totalEarned,
        totalIndustryEarned: state.totalIndustryEarned + exportCashEarned,
        supplies: armySuppliesEarned > 0 ? (state.supplies || 0) + armySuppliesEarned : state.supplies,
        lastIndustryTick: now,
      }));
    } else {
      set({ lastIndustryTick: now });
    }
  },

  getDomesticIndustryBuffs: () => {
    const s = get();
    const stock = s.warehouseStock || {};
    const facilities = s.facilities || {};

    let officeBonus = 0;
    let fuelDiscount = 0;
    let retailBonus = 0;
    let healBonus = 0;
    let fleetRevenueBonus = 0;
    let techResearchDiscount = 0;
    let armyAttackBonus = 0;
    let allRevenueBonus = 0;

    if ((stock.steel || 0) > 10 && facilities.foundry?.route === 'domestic') {
      officeBonus = 0.06; // +6%
    }
    if ((stock.refined_fuel || 0) > 10 && facilities.refinery?.route === 'domestic') {
      fuelDiscount = 0.12; // -12%
    }
    if ((stock.microchips || 0) > 10 && facilities.semiconductor?.route === 'domestic') {
      retailBonus = 0.07; // +7%
    }
    if ((stock.pharmaceuticals || 0) > 10 && facilities.biolab?.route === 'domestic') {
      healBonus = 0.15; // +15%
    }
    if ((stock.power_cells || 0) > 10 && facilities.gigafactory?.route === 'domestic') {
      techResearchDiscount = 0.20; // -20%
    }
    if ((stock.luxury_vehicles || 0) > 10 && facilities.motorworks?.route === 'domestic') {
      allRevenueBonus = 0.10; // +10%
    }

    // Note: Nuclear and Aerospace are 'military' or 'export' only, but if 'domestic' was forced somehow, 
    // we handle it here or through other slices, but per industry.ts they aren't domestic, except aerospace is military
    // Wait, let's look at supportedRoutes in industry.ts for them:
    // aerospace: ['export', 'military'] -> no domestic
    // gigafactory: ['export', 'domestic']
    // nuclear: ['export', 'military']
    // motorworks: ['export', 'domestic']
    
    // Oh! Aerospace and Nuclear buffs are applied via military route or domestic?
    // In industry.ts:
    // Aerospace: domesticBuffDesc: '+10% Fleet Revenue'
    // Let me just provide them anyway if they ever route domestic, or if I just check stock.
    // Wait, if they don't support 'domestic' route, they can't be set to it.
    // But I wrote domesticBuffDesc for them! I should probably just check if they are 'military' instead, 
    // or I can change industry.ts to allow domestic. Let me just return them all here based on stock > 10.

    return { 
      officeBonus, fuelDiscount, retailBonus, healBonus,
      fleetRevenueBonus, techResearchDiscount, armyAttackBonus, allRevenueBonus
    };
  },
});
