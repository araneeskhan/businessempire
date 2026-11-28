import type { StateCreator } from 'zustand';
import {
  INDUSTRY_FACILITIES, RAW_MATERIALS, FINISHED_GOODS, WAREHOUSE_TIERS,
  type OutputRoute, type RawMaterialId, type FinishedGoodId,
} from '../../data/industry';
import { getPlayerLevel } from '../../data/properties';
import type { GameState } from '../types';
import { industryRestockPlan } from '../../data/industryPlanning';

export interface FacilityState {
  level: number;
  active: boolean;
  route: OutputRoute;
  progressMs?: number;
  rushBatchReady?: boolean;
}

export interface IndustryUpgradeJob { fromLevel: number; startedAt: number; completesAt: number }
export function industryUpgradeDurationMs(level: number): number {
  return (2 + Math.min(18, Math.max(0, Math.floor(level) - 1))) * 60_000;
}

export interface IndustrySlice {
  warehouseStock: Record<string, number>;
  warehouseTier: number;
  facilities: Record<string, FacilityState>;
  totalIndustryEarned: number;
  lastIndustryTick: number;
  industryUpgradeJobs: Record<string, IndustryUpgradeJob>;

  buyFacility: (facilityId: string) => boolean;
  upgradeFacility: (facilityId: string) => boolean;
  toggleFacility: (facilityId: string) => void;
  setFacilityRoute: (facilityId: string, route: OutputRoute) => void;
  upgradeWarehouse: () => boolean;
  buyRawMaterial: (materialId: RawMaterialId, qty: number) => boolean;
  restockIndustry: (cycles: number) => boolean;
  sellIndustrialGoods: (good: FinishedGoodId, qty: number) => number;
  tickIndustry: (until?: number) => void;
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
  industryUpgradeJobs: {},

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
    get().tickIndustry();
    const s = get();
    const def = INDUSTRY_FACILITIES.find(f => f.id === facilityId);
    if (!def || getPlayerLevel(s.xp) < def.unlockLevel) return false;
    if (s.facilities[facilityId]) return false; // already owned
    if (s.money.lt(def.baseCost)) return false;

    set(state => ({
      money: state.money.subtract(def.baseCost),
      lastIndustryTick: Date.now(),
      facilities: {
        ...state.facilities,
        [facilityId]: {
          level: 1,
          active: true,
          route: def.supportedRoutes[0] ?? 'export',
        },
      },
    }));
    get()._logTx('expense', `${def.name} construction`, -def.baseCost);
    return true;
  },

  upgradeFacility: (facilityId: string) => {
    get().tickIndustry();
    const s = get();
    const def = INDUSTRY_FACILITIES.find(f => f.id === facilityId);
    const curr = s.facilities[facilityId];
    if (!def || !curr || s.industryUpgradeJobs[facilityId]) return false;

    const cost = Math.floor(def.baseCost * Math.pow(def.costMult, curr.level));
    if (!Number.isFinite(cost) || cost <= 0) return false;
    if (s.money.lt(cost)) return false;

    set(state => ({
      money: state.money.subtract(cost),
      industryUpgradeJobs: { ...state.industryUpgradeJobs, [facilityId]: {
        fromLevel: curr.level, startedAt: Date.now(), completesAt: Date.now() + industryUpgradeDurationMs(curr.level),
      } },
    }));
    get()._logTx('expense', `${def.name} upgrade`, -cost);
    return true;
  },

  toggleFacility: (facilityId: string) => {
    get().tickIndustry();
    const s = get();
    const curr = s.facilities[facilityId];
    if (!curr) return;

    set(state => ({
      lastIndustryTick: Date.now(),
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
    get().tickIndustry();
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
    get().tickIndustry();
    const s = get();
    const nextTier = (s.warehouseTier || 1) + 1;
    const nextTierDef = WAREHOUSE_TIERS.find(t => t.tier === nextTier);
    if (!nextTierDef || s.industryUpgradeJobs.warehouse) return false;
    if (s.money.lt(nextTierDef.cost)) return false;

    set(state => ({
      money: state.money.subtract(nextTierDef.cost),
      industryUpgradeJobs: { ...state.industryUpgradeJobs, warehouse: {
        fromLevel: state.warehouseTier, startedAt: Date.now(), completesAt: Date.now() + industryUpgradeDurationMs(state.warehouseTier),
      } },
    }));
    get()._logTx('expense', 'Industrial warehouse expansion', -nextTierDef.cost);
    return true;
  },

  buyRawMaterial: (materialId: RawMaterialId, qty: number) => {
    get().tickIndustry();
    const s = get();
    const matDef = RAW_MATERIALS[materialId];
    if (!matDef || !Number.isSafeInteger(qty) || qty <= 0 || !Number.isFinite(matDef.costPerUnit)) return false;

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
    get()._logTx('expense', `${qty} ${matDef.name} ordered`, -totalCost);
    return true;
  },

  restockIndustry: cycles => {
    if (!Number.isSafeInteger(cycles) || cycles < 1 || cycles > 10) return false;
    get().tickIndustry();
    const s = get(), plan = industryRestockPlan(s.facilities, s.warehouseStock, cycles);
    if (!plan.units || !Number.isFinite(plan.cost) || s.money.lt(plan.cost) || s.getWarehouseTotalItems() + plan.units > s.getWarehouseCapacity()) return false;
    const stock = { ...s.warehouseStock };
    for (const order of plan.orders) stock[order.material] = (stock[order.material] ?? 0) + order.qty;
    set({ money: s.money.subtract(plan.cost), warehouseStock: stock });
    get()._logTx('expense', `Production inputs for ${cycles} cycles`, -plan.cost);
    return true;
  },

  sellIndustrialGoods: (good, qty) => {
    if (!Number.isSafeInteger(qty) || qty <= 0 || !Object.prototype.hasOwnProperty.call(FINISHED_GOODS, good)) return 0;
    get().tickIndustry();
    const s = get(), held = s.warehouseStock[good] ?? 0;
    if (qty > held) return 0;
    const revenue = Math.floor(FINISHED_GOODS[good].baseExportValue * qty * (1 + (s.getMegaProjectBuffs?.().exportPriceBonusPct ?? 0)));
    if (!Number.isFinite(revenue) || revenue <= 0) return 0;
    set({ warehouseStock: { ...s.warehouseStock, [good]: held - qty }, money: s.money.add(revenue), totalEarned: s.totalEarned.add(revenue),
      totalIndustryEarned: s.totalIndustryEarned + revenue });
    get()._logTx('income', `${qty} ${FINISHED_GOODS[good].name} exported`, revenue);
    return revenue;
  },

  tickIndustry: (until) => {
    const s = get();
    const now = Math.min(Date.now(), until ?? Date.now());
    const due = Object.values(s.industryUpgradeJobs ?? {}).filter(job => Number.isFinite(job?.completesAt) && job.completesAt <= now);
    const boundary = due.reduce((first, job) => Math.min(first, job.completesAt), now);
    if (due.length && boundary <= s.lastIndustryTick && s.lastIndustryTick < now) {
      get().tickIndustry(s.lastIndustryTick);
      get().tickIndustry(now);
      return;
    }
    if (boundary > s.lastIndustryTick && boundary < now) {
      get().tickIndustry(boundary);
      get().tickIndustry(now);
      return;
    }
    const deltaMs = Math.max(0, now - (s.lastIndustryTick || now));
    if (deltaMs <= 0 && !due.length) return;

    const updatedFacilities = { ...s.facilities };
    const updatedStock = { ...(s.warehouseStock || {}) };
    let exportCashEarned = 0;
    let armySuppliesEarned = 0;
    const capacity = s.getWarehouseCapacity();
    const megaBuffs = s.getMegaProjectBuffs?.();
    let totalItems = Object.values(updatedStock).reduce((sum, count) => sum + count, 0);
    let madeChanges = false;

    for (const [id, fac] of Object.entries(updatedFacilities)) {
      if (!fac.active || fac.level <= 0) continue;
      const def = INDUSTRY_FACILITIES.find(f => f.id === id);
      if (!def) continue;

      let progressMs = (fac.progressMs || 0) + Math.min(deltaMs, 30 * 60_000);
      let batches = 0;
      let rushBatchReady = fac.rushBatchReady === true;
      
      while ((progressMs >= def.tickDurationMs || rushBatchReady) && batches++ < 180) {
        const accelerated = progressMs < def.tickDurationMs;
        const inputNeeded = def.inputQtyPerTick * fac.level;
        const outputProduced = def.outputQtyPerTick * fac.level;
        const inputAvailable = updatedStock[def.inputMaterial] || 0;

        if (inputAvailable >= inputNeeded) {
          // Check warehouse space if not exported
          const storesOutput = fac.route !== 'export' && !(fac.route === 'military' && def.outputGood === 'munitions');
          if (storesOutput && totalItems + outputProduced - inputNeeded > capacity) {
            // Warehouse full, cap progress
            progressMs = Math.min(progressMs, def.tickDurationMs);
            break;
          } else {
            // Mega project perks
            let effectiveOutput = outputProduced;
            if (megaBuffs?.factoryDoubleProcChance && Math.random() < megaBuffs.factoryDoubleProcChance) {
              if (fac.route === 'export' || fac.route === 'military' && def.outputGood === 'munitions'
                || totalItems - inputNeeded + effectiveOutput * 2 <= capacity) effectiveOutput *= 2;
            }

            // Consume inputs
            updatedStock[def.inputMaterial] = inputAvailable - inputNeeded;
            totalItems -= inputNeeded;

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
              totalItems += effectiveOutput;
            }
            
            if (accelerated) rushBatchReady = false;
            else progressMs -= def.tickDurationMs;
          }
        } else {
          // Missing inputs, cap progress
          progressMs = Math.min(progressMs, def.tickDurationMs);
          break;
        }
      }

      if (fac.progressMs !== progressMs || (fac.rushBatchReady === true) !== rushBatchReady) {
        updatedFacilities[id] = { ...fac, progressMs, ...(fac.rushBatchReady !== undefined ? { rushBatchReady } : {}) };
        madeChanges = true;
      }
    }

    const jobs = { ...s.industryUpgradeJobs };
    let warehouseTier = s.warehouseTier;
    for (const [id, job] of Object.entries(jobs)) {
      if (job.completesAt > now) continue;
      if (id === 'warehouse' && warehouseTier === job.fromLevel) warehouseTier++;
      else if (updatedFacilities[id]?.level === job.fromLevel) updatedFacilities[id] = { ...updatedFacilities[id], level: job.fromLevel + 1 };
      delete jobs[id]; madeChanges = true;
    }
    if (exportCashEarned > 0 || armySuppliesEarned > 0 || Object.keys(updatedStock).some(key => updatedStock[key] !== s.warehouseStock[key]) || madeChanges) {
      set(state => ({
        facilities: updatedFacilities,
        industryUpgradeJobs: jobs, warehouseTier,
        warehouseStock: updatedStock,
        money: exportCashEarned > 0 ? state.money.add(exportCashEarned) : state.money,
        totalEarned: exportCashEarned > 0 ? state.totalEarned.add(exportCashEarned) : state.totalEarned,
        totalIndustryEarned: state.totalIndustryEarned + exportCashEarned,
        supplies: armySuppliesEarned > 0 ? (state.supplies || 0) + armySuppliesEarned : state.supplies,
        lastIndustryTick: now,
      }));
    } else if (now - s.lastIndustryTick >= 5_000 && Object.keys(s.facilities).length) {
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

    if ((stock.aerospace_parts || 0) > 10 && facilities.aerospace?.route === 'military') fleetRevenueBonus = 0.10;
    if ((stock.nuclear_fuel || 0) > 10 && facilities.nuclear?.route === 'military') armyAttackBonus = 0.05;

    return { 
      officeBonus, fuelDiscount, retailBonus, healBonus,
      fleetRevenueBonus, techResearchDiscount, armyAttackBonus, allRevenueBonus
    };
  },
});
