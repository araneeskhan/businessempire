import type { StateCreator } from 'zustand';
import { Decimal, D } from '../../lib/num';
import {
  FLEET_CATALOG, ROUTE_CATALOG, TRANSPORT_DRIVERS, TRANSPORT_UPGRADES,
  DEMAND_EVENTS, FLEET_SUB_UPGRADES, calcFleetCost, fleetUpgradeCost,
} from '../../data/transportation';
import {
  fleetCostDiscount, fleetUpgradeDurationMs, MAX_FLEET_WORK_REPORTS,
  type FleetUpgradeJob, type FleetUpgradeReport,
} from '../../data/fleetWork';
import { transportIncomePerSec as _computeTransportIncomePerSecCached } from '../derived';
import type { GameState } from '../types';

export interface TransportationSlice {
  ownedFleets: Record<string, { count: number; level: number; hasDriver: boolean }>;
  activeRoutes: string[];
  hiredTransportDrivers: string[];
  transportUpgrades: string[];
  fleetSubUpgrades: Record<string, string[]>;  // fleetId -> purchased sub-upgrade ids
  fleetUpgradeJobs: Record<string, FleetUpgradeJob>;
  fleetUpgradeReports: FleetUpgradeReport[];
  activeSmugRoutes: string[];
  activeDemandEvent: { eventId: string; mult: number; category: string; expiresAt: number } | null;
  totalTransportEarned: number;
  lastTransportTick: number;
  lastTransportSalaryTick: number;
  lastDemandEventCheck: number;
  builtHubs: string[];
  routeMarketShare: Record<string, number>;
  seizedFleets: string[];

  // Fuel System
  fuelReserve: number;
  fuelCapacity: number;
  currentFuelPrice: number;
  buyFuel: (gallons: number) => boolean;
  upgradeFuelCapacity: () => boolean;

  // Ambush System
  activeAmbush: { routeId: string; expiresAt: number } | null;
  resolveAmbush: (choice: 'bribe' | 'mercenaries' | 'abandon') => void;

  buyFleet: (fleetId: string) => boolean;
  upgradeFleet: (fleetId: string) => boolean;
  hireTransportDriver: (driverId: string) => boolean;
  fireTransportDriver: (driverId: string) => void;
  activateRoute: (routeId: string) => boolean;
  deactivateRoute: (routeId: string) => void;
  buyTransportUpgrade: (upgradeId: string) => boolean;
  buyFleetSubUpgrade: (fleetId: string, upgradeId: string) => boolean;
  tickFleetUpgrades: (now?: number) => FleetUpgradeReport[];
  toggleSmugRoute: (routeId: string) => boolean;
  fightPriceWar: (routeId: string) => boolean;
  buildHub: (hubId: string) => boolean;
  replaceSeizedFleet: (fleetId: string) => boolean;
  tickTransport: () => void;
  transportIncomePerSec: () => number;
}

export const createTransportationSlice: StateCreator<GameState, [], [], TransportationSlice> = (set, get) => ({
  ownedFleets: {},
  activeRoutes: [],
  hiredTransportDrivers: [],
  transportUpgrades: [],
  fleetSubUpgrades: {},
  fleetUpgradeJobs: {},
  fleetUpgradeReports: [],
  activeSmugRoutes: [],
  activeDemandEvent: null,
  totalTransportEarned: 0,
  lastTransportTick: Date.now(),
  lastTransportSalaryTick: Date.now(),
  lastDemandEventCheck: Date.now(),
  builtHubs: [],
  routeMarketShare: {},
  seizedFleets: [],

  fuelReserve: 100_000,
  fuelCapacity: 100_000,
  currentFuelPrice: 1.50,
  activeAmbush: null,

  buyFuel: (gallons: number) => {
    const state = get();
    if (!Number.isSafeInteger(gallons) || gallons <= 0) return false;
    const available = Math.floor(state.fuelCapacity - state.fuelReserve);
    const actualGallons = Math.min(gallons, available);
    if (actualGallons <= 0) return false;
    const cost = Math.ceil(actualGallons * state.currentFuelPrice);
    if (state.money.lt(cost)) return false;
    
    set(s => ({
      money: s.money.subtract(cost),
      fuelReserve: s.fuelReserve + actualGallons
    }));
    return true;
  },

  upgradeFuelCapacity: () => {
    const state = get();
    // Capacity upgrade costs base $100k scaling with current capacity
    if (!Number.isSafeInteger(state.fuelCapacity) || state.fuelCapacity <= 0
      || state.fuelCapacity > Math.floor(Number.MAX_SAFE_INTEGER / 2)) return false;
    const cost = state.fuelCapacity;
    if (state.money.lt(cost)) return false;
    
    set(s => ({
      money: s.money.subtract(cost),
      fuelCapacity: s.fuelCapacity * 2
    }));
    return true;
  },

  resolveAmbush: (choice) => {
    const state = get();
    const ambush = (state as any).activeAmbush;
    if (!ambush) return;

    if (choice === 'bribe') {
      const bribeCost = 5_000_000;
      if (state.money.lt(bribeCost)) return; // can't afford
      set(s => ({ money: s.money.subtract(bribeCost), activeAmbush: null }));
    } else if (choice === 'mercenaries') {
      const mercCost = 1_000_000;
      if (state.money.lt(mercCost)) return; // can't afford
      const success = Math.random() < 0.75;
      if (success) {
        set(s => ({ money: s.money.subtract(mercCost), activeAmbush: null }));
      } else {
        // Failed! Seize fleet
        const def = ROUTE_CATALOG.find(r => r.id === ambush.routeId);
        if (def) {
          set(s => {
            const nextRoutes = s.activeRoutes.filter(r => r !== ambush.routeId);
            const seized = [...s.seizedFleets, def.requiresFleet];
            return {
              money: s.money.subtract(mercCost),
              activeRoutes: nextRoutes,
              seizedFleets: seized,
              activeAmbush: null
            };
          });
        }
      }
    } else {
      // Abandon
      const def = ROUTE_CATALOG.find(r => r.id === ambush.routeId);
      if (def) {
        set(s => ({
          activeRoutes: s.activeRoutes.filter(r => r !== ambush.routeId),
          seizedFleets: [...s.seizedFleets, def.requiresFleet],
          activeAmbush: null
        }));
      }
    }
  },

  buyFleet: (fleetId: string) => {
    const state = get();
    const def = FLEET_CATALOG.find(f => f.id === fleetId);
    if (!def) return false;
    if ((state.unlockedRegions ?? []).length < def.requiresRegions) return false;
    const owned = state.ownedFleets[fleetId]?.count ?? 0;
    const discount = fleetCostDiscount(state.hiredAdvisors, state.completedResearch, state.activeBoosts);
    const cost = calcFleetCost(def, owned) * (1 - discount);
    if (state.money.lt(cost)) return false;
    set(s => ({
      money:       s.money.subtract(cost),
      ownedFleets: {
        ...s.ownedFleets,
        [fleetId]: { count: owned + 1, level: s.ownedFleets[fleetId]?.level ?? 0, hasDriver: s.ownedFleets[fleetId]?.hasDriver ?? false },
      },
    }));
    return true;
  },

  upgradeFleet: (fleetId: string) => {
    const state = get();
    const def   = FLEET_CATALOG.find(f => f.id === fleetId);
    const entry = state.ownedFleets[fleetId];
    if (!def || !entry || entry.count < 1 || state.fleetUpgradeJobs[fleetId] || state.seizedFleets.includes(fleetId)) return false;
    const currentLevel = entry.level;
    if (!Number.isSafeInteger(currentLevel) || currentLevel < 0 || currentLevel >= def.maxLevel) return false;
    const now = Date.now();
    const discount = fleetCostDiscount(state.hiredAdvisors, state.completedResearch, state.activeBoosts, now);
    // Scales with fleet size, because the level it buys multiplies income for
    // every unit owned. See fleetUpgradeCost() in data/transportation.ts.
    const cost = fleetUpgradeCost(def, currentLevel, entry.count) * (1 - discount);
    if (!Number.isFinite(cost) || cost <= 0 || state.money.lt(cost)) return false;
    const job: FleetUpgradeJob = { id: `fleet_${fleetId}_${now}_level_${currentLevel + 1}`, fleetId, kind: 'level',
      fromLevel: currentLevel, toLevel: currentLevel + 1, cost, startedAt: now,
      completesAt: now + fleetUpgradeDurationMs(def, currentLevel, entry.count) };
    set(s => ({
      money:       s.money.subtract(cost),
      fleetUpgradeJobs: { ...s.fleetUpgradeJobs, [fleetId]: job },
    }));
    return true;
  },

  hireTransportDriver: (driverId: string) => {
    const state = get();
    if ((state.hiredTransportDrivers ?? []).includes(driverId)) return false;
    const def = TRANSPORT_DRIVERS.find(d => d.id === driverId);
    if (!def) return false;
    if (state.money.lt(def.hiringCost)) return false;
    set(s => ({
      money:                  s.money.subtract(def.hiringCost),
      hiredTransportDrivers:  [...(s.hiredTransportDrivers ?? []), driverId],
    }));
    return true;
  },

  fireTransportDriver: (driverId: string) => {
    set(s => ({ hiredTransportDrivers: (s.hiredTransportDrivers ?? []).filter((id: string) => id !== driverId) }));
  },

  activateRoute: (routeId: string) => {
    const state = get();
    if ((state.activeRoutes ?? []).includes(routeId)) return false;
    const def = ROUTE_CATALOG.find(r => r.id === routeId);
    if (!def) return false;
    if ((state.unlockedRegions ?? []).length < def.requiresRegions) return false;
    if (def.requiresFleet && !(state.ownedFleets[def.requiresFleet]?.count > 0)) return false;
    if (state.money.lt(def.activationCost)) return false;
    set(s => ({
      money:        s.money.subtract(def.activationCost),
      activeRoutes: [...(s.activeRoutes ?? []), routeId],
    }));
    return true;
  },

  deactivateRoute: (routeId: string) => {
    set(s => ({
      activeRoutes:     (s.activeRoutes ?? []).filter((id: string) => id !== routeId),
      activeSmugRoutes: (s.activeSmugRoutes ?? []).filter((id: string) => id !== routeId),
    }));
  },

  buyTransportUpgrade: (upgradeId: string) => {
    const state = get();
    if ((state.transportUpgrades ?? []).includes(upgradeId)) return false;
    const def = TRANSPORT_UPGRADES.find(u => u.id === upgradeId);
    if (!def) return false;
    if (state.money.lt(def.cost)) return false;
    set(s => ({
      money:             s.money.subtract(def.cost),
      transportUpgrades: [...(s.transportUpgrades ?? []), upgradeId],
    }));
    return true;
  },

  buyFleetSubUpgrade: (fleetId: string, upgradeId: string) => {
    const state = get();
    const entry = state.ownedFleets[fleetId];
    const fleet = FLEET_CATALOG.find(f => f.id === fleetId);
    if (!fleet || !entry || entry.count < 1 || state.fleetUpgradeJobs[fleetId] || state.seizedFleets.includes(fleetId)) return false;
    const existing = state.fleetSubUpgrades?.[fleetId] ?? [];
    if (existing.includes(upgradeId)) return false;
    const def = FLEET_SUB_UPGRADES.find(u => u.id === upgradeId && u.fleetId === fleetId);
    if (!def) return false;
    if (state.money.lt(def.cost)) return false;
    const subCost = def.cost;
    const now = Date.now();
    const job: FleetUpgradeJob = { id: `fleet_${fleetId}_${now}_${upgradeId}`, fleetId, kind: 'equipment', upgradeId,
      cost: subCost, startedAt: now, completesAt: now + fleetUpgradeDurationMs(fleet, entry.level, entry.count, 'equipment') };
    set((s: GameState) => ({
      money: s.money.subtract(subCost),
      fleetUpgradeJobs: { ...s.fleetUpgradeJobs, [fleetId]: job },
    }));
    return true;
  },

  tickFleetUpgrades: (now = Date.now()) => {
    if (!Number.isSafeInteger(now) || now <= 0) return [];
    const state = get();
    const due = Object.values(state.fleetUpgradeJobs).filter(job => job.completesAt <= now);
    if (!due.length) return [];
    const jobs = { ...state.fleetUpgradeJobs };
    const fleets = { ...state.ownedFleets };
    const equipment = { ...state.fleetSubUpgrades };
    const completed: FleetUpgradeReport[] = [];
    for (const job of due) {
      delete jobs[job.fleetId];
      const fleet = fleets[job.fleetId];
      if (!fleet || fleet.count < 1) continue;
      if (job.kind === 'level') {
        if (fleet.level !== job.fromLevel) continue;
        // Preserve units bought while the refit was underway.
        fleets[job.fleetId] = { ...fleet, level: job.toLevel };
      } else {
        const installed = equipment[job.fleetId] ?? [];
        if (installed.includes(job.upgradeId)) continue;
        equipment[job.fleetId] = [...installed, job.upgradeId];
      }
      completed.push({ ...job, at: now });
    }
    set({ fleetUpgradeJobs: jobs, ownedFleets: fleets, fleetSubUpgrades: equipment,
      fleetUpgradeReports: [...completed, ...state.fleetUpgradeReports].slice(0, MAX_FLEET_WORK_REPORTS) });
    return completed;
  },

  toggleSmugRoute: (routeId: string) => {
    const state = get();
    const def = ROUTE_CATALOG.find(r => r.id === routeId);
    if (!def || !def.smuggling) return false;
    if (!(state.activeRoutes ?? []).includes(routeId)) return false;
    const active = (state.activeSmugRoutes ?? []).includes(routeId);
    set(s => ({
      activeSmugRoutes: active
        ? (s.activeSmugRoutes ?? []).filter((id: string) => id !== routeId)
        : [...(s.activeSmugRoutes ?? []), routeId],
    }));
    return true;
  },

  fightPriceWar: (routeId: string) => {
    const state = get();
    // E.g. cost 5% of current money or fixed amount based on route
    const cost = 50_000;
    if (state.money.lt(cost)) return false;
    
    set(s => ({
      money: s.money.subtract(cost),
      routeMarketShare: { ...s.routeMarketShare, [routeId]: 100 }
    }));
    return true;
  },

  buildHub: (hubId: string) => {
    const state = get();
    // Need to dynamically import to prevent circular deps
    const { TRANSPORT_HUBS } = require('../../data/transportation');
    const hubDef = TRANSPORT_HUBS?.find((h: any) => h.id === hubId);
    if (!hubDef) return false;
    if (state.builtHubs.includes(hubId)) return false;
    if (state.money.lt(hubDef.cost)) return false;
    
    // Validate required fleets
    for (const f of hubDef.requiredFleets) {
      if (!state.ownedFleets[f] || state.ownedFleets[f].count < 1) return false;
    }
    
    set(s => ({
      money: s.money.subtract(hubDef.cost),
      builtHubs: [...s.builtHubs, hubId]
    }));
    return true;
  },

  replaceSeizedFleet: (fleetId: string) => {
    const state = get();
    if (!state.seizedFleets.includes(fleetId)) return false;
    const { FLEET_CATALOG } = require('../../data/transportation');
    const def = FLEET_CATALOG?.find((f: any) => f.id === fleetId);
    if (!def) return false;
    // penalty cost 10x base cost
    const cost = def.baseCost * 10;
    if (state.money.lt(cost)) return false;
    
    set(s => ({
      money: s.money.subtract(cost),
      seizedFleets: s.seizedFleets.filter((f: string) => f !== fleetId)
    }));
    return true;
  },

  transportIncomePerSec: () => _computeTransportIncomePerSecCached(get()),

  tickTransport: () => {
    const now   = Date.now();
    const state = get();
    const elapsed = (now - (state.lastTransportTick ?? now)) / 1000;
    if (elapsed < 1) return;

    const updates: any = { lastTransportTick: now };

    // --- FUEL SYSTEM TICK ---
    let newFuelPrice = (state as any).currentFuelPrice + (Math.random() * 0.4 - 0.2);
    if (newFuelPrice < 0.5) newFuelPrice = 0.5;
    if (newFuelPrice > 5.0) newFuelPrice = 5.0;
    updates.currentFuelPrice = newFuelPrice;

    const activeRouteCount = state.activeRoutes?.length || 0;
    if (state.fuelReserve > 0) {
      const totalVehicles = Object.values(state.ownedFleets ?? {}).reduce(
        (sum, fleet) => sum + Math.max(0, fleet.count), 0
      );
      const consumption = Math.floor(totalVehicles * elapsed);
      updates.fuelReserve = Math.max(0, (state as any).fuelReserve - consumption);
    }

    // --- AMBUSH SYSTEM TICK ---
    if ((state as any).activeAmbush) {
      if (now > (state as any).activeAmbush.expiresAt) {
        (get() as any).resolveAmbush('abandon');
      }
    } else if (activeRouteCount > 0) {
      const ambushChance = Math.min(0.05, 0.005 * activeRouteCount * elapsed);
      if (Math.random() < ambushChance) {
        const routeId = state.activeRoutes[Math.floor(Math.random() * state.activeRoutes.length)];
        updates.activeAmbush = { routeId, expiresAt: now + 30_000 };
      }
    }

    const ips = (get() as any).transportIncomePerSec() as number;

    let moneyDelta = 0;
    if (ips > 0) {
      const earned = ips * elapsed;
      // Cash earnings and totalEarned are already credited every second via metaSlice.tick()'s
      // incomePerSecond() call. We do not add `earned` to moneyDelta here to avoid double crediting.
      updates.totalTransportEarned = (state.totalTransportEarned ?? 0) + earned;
    }

    // Market Share Drain (Rivals slowly take over routes)
    const activeRoutes = state.activeRoutes || [];
    if (activeRoutes.length > 0) {
      const newShares = { ...(state.routeMarketShare || {}) };
      let changedShare = false;
      for (const routeId of activeRoutes) {
        const curShare = newShares[routeId] ?? 100;
        if (curShare > 50) { // drops to minimum 50%
          newShares[routeId] = Math.max(50, curShare - (elapsed * 0.1)); // drain ~6% per minute
          changedShare = true;
        }
      }
      if (changedShare) updates.routeMarketShare = newShares;
    }

    // Smuggling busts
    const activeSmugglingRoutes = state.activeSmugRoutes || [];
    if (activeSmugglingRoutes.length > 0) {
      const newSeized = [...(state.seizedFleets || [])];
      let busted = false;
      const { ROUTE_CATALOG } = require('../../data/transportation');
      for (const routeId of activeSmugglingRoutes) {
        const rDef = ROUTE_CATALOG.find((r: any) => r.id === routeId);
        if (rDef && Math.random() < (0.005 * elapsed)) { // 0.5% chance per second of elapsed time
          if (!newSeized.includes(rDef.requiresFleet)) {
            newSeized.push(rDef.requiresFleet);
            busted = true;
          }
        }
      }
      if (busted) {
        updates.seizedFleets = newSeized;
        updates.activeSmugRoutes = activeSmugglingRoutes.filter((rId: string) => {
          const rDef = ROUTE_CATALOG.find((r: any) => r.id === rId);
          return !newSeized.includes(rDef?.requiresFleet);
        });
      }
    }

    // Driver salaries — weeklySalary charged per 60s "week", same cadence as crew
    const hiredDrivers = state.hiredTransportDrivers ?? [];
    if (hiredDrivers.length > 0) {
      const salaryTicks = Math.floor((now - (state.lastTransportSalaryTick ?? now)) / 60_000);
      if (salaryTicks >= 1) {
        const totalSalary = hiredDrivers.reduce((sum: number, id: string) => {
          const d = TRANSPORT_DRIVERS.find(x => x.id === id);
          return sum + (d?.weeklySalary ?? 0) * Math.min(salaryTicks, 240);
        }, 0);
        moneyDelta -= totalSalary;
        updates.lastTransportSalaryTick = now;
      }
    } else if (!state.lastTransportSalaryTick) {
      updates.lastTransportSalaryTick = now;
    }

    // Smuggling passive dirty money — Ghost Sal moves contraband 40% faster
    const activeSmug = state.activeSmugRoutes ?? [];
    const ghostSalMult = hiredDrivers.includes('ghost_sal') ? 1.40 : 1;
    const smugMult   = (state.transportUpgrades ?? []).reduce((m: number, id: string) => {
      const u = TRANSPORT_UPGRADES.find(x => x.id === id);
      return u?.effect === 'smug_mult' ? m * u.value : m;
    }, 1) * ghostSalMult;
    if (activeSmug.length > 0) {
      const dirtyRate = activeSmug.reduce((s: number, rid: string) => {
        const r = ROUTE_CATALOG.find(x => x.id === rid);
        return s + (r?.smugDirtyPerSec ?? 0);
      }, 0) * smugMult;
      const dirtyEarned = dirtyRate * elapsed;
      updates.dirtyMoney       = (state.dirtyMoney ?? 0) + dirtyEarned;
      updates.totalDirtyEarned = (state.totalDirtyEarned ?? 0) + dirtyEarned;
      // heat is declared/owned by undergroundSlice.ts; crime, transportation and
      // underground all write to it.
      updates.heat = Math.min(100, (state.heat ?? 0) + 0.002 * activeSmug.length * elapsed);
    }

    // Demand event expiry
    if (state.activeDemandEvent && state.activeDemandEvent.expiresAt <= now) {
      updates.activeDemandEvent = null;
    }

    // Random demand event (check every 10 min)
    const timeSinceCheck = (now - (state.lastDemandEventCheck ?? 0)) / 1000;
    if (timeSinceCheck > 600 && !state.activeDemandEvent) {
      updates.lastDemandEventCheck = now;
      if (Math.random() < 0.35 && Object.keys(state.ownedFleets ?? {}).length > 0) {
        const totalWeight = DEMAND_EVENTS.reduce((s, e) => s + e.weight, 0);
        let r = Math.random() * totalWeight;
        for (const ev of DEMAND_EVENTS) {
          r -= ev.weight;
          if (r <= 0) {
            updates.activeDemandEvent = {
              eventId:   ev.id,
              mult:      ev.mult,
              category:  ev.category,
              expiresAt: now + ev.durationMin * 60_000,
            };
            break;
          }
        }
      }
    }

    set((s: GameState) => ({ ...(updates as any), money: Decimal.max(D(0), s.money.add(moneyDelta)) }));
  },
});
