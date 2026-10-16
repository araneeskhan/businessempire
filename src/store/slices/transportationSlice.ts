import type { StateCreator } from 'zustand';
import { Decimal, D } from '../../lib/num';
import {
  FLEET_CATALOG, ROUTE_CATALOG, TRANSPORT_DRIVERS, TRANSPORT_UPGRADES,
  DEMAND_EVENTS, FLEET_SUB_UPGRADES, calcFleetCost, fleetUpgradeCost,
} from '../../data/transportation';
import {
  fleetCostDiscount, fleetUpgradeDurationMs, MAX_FLEET_WORK_REPORTS, applyWorkshopCredit,
  type FleetUpgradeJob, type FleetUpgradeReport,
} from '../../data/fleetWork';
import { transportIncomePerSec as _computeTransportIncomePerSecCached } from '../derived';
import type { GameState } from '../types';
import { driverPayroll, maxAffordableFuel, operatingFleetCount, routeIsOperational, routeRetentionFloor, routeCampaignQuote, type RouteCampaign, type RouteCampaignStrategy } from '../../data/transportOperations';
import { MAX_OFFLINE_SECONDS } from '../../data/rewardTiming';

export interface TransportationSlice {
  ownedFleets: Record<string, { count: number; level: number; hasDriver: boolean }>;
  activeRoutes: string[];
  hiredTransportDrivers: string[];
  transportUpgrades: string[];
  fleetSubUpgrades: Record<string, string[]>;  // fleetId -> purchased sub-upgrade ids
  fleetUpgradeJobs: Record<string, FleetUpgradeJob>;
  fleetUpgradeReports: FleetUpgradeReport[];
  workshopRushCreditMs: number;
  activeSmugRoutes: string[];
  activeDemandEvent: { eventId: string; mult: number; category: string; expiresAt: number } | null;
  totalTransportEarned: number;
  lastTransportTick: number;
  lastTransportSalaryTick: number;
  lastDemandEventCheck: number;
  builtHubs: string[];
  routeMarketShare: Record<string, number>;
  routeCampaigns: Record<string, RouteCampaign>;
  seizedFleets: string[];

  // Fuel System
  fuelReserve: number;
  fuelCapacity: number;
  currentFuelPrice: number;
  buyFuel: (gallons: number | 'max') => boolean;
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
  fightPriceWar: (routeId: string, strategy?: RouteCampaignStrategy) => boolean;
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
  workshopRushCreditMs: 0,
  activeSmugRoutes: [],
  activeDemandEvent: null,
  totalTransportEarned: 0,
  lastTransportTick: Date.now(),
  lastTransportSalaryTick: Date.now(),
  lastDemandEventCheck: Date.now(),
  builtHubs: [],
  routeMarketShare: {},
  routeCampaigns: {},
  seizedFleets: [],

  fuelReserve: 100_000,
  fuelCapacity: 100_000,
  currentFuelPrice: 1.50,
  activeAmbush: null,

  buyFuel: (gallons: number | 'max') => {
    if (gallons !== 'max' && (!Number.isSafeInteger(gallons) || gallons <= 0)) return false;
    if (!Number.isFinite(get().currentFuelPrice) || get().currentFuelPrice <= 0) return false;
    get().tickTransport();
    const state = get();
    const available = Math.floor(state.fuelCapacity - state.fuelReserve);
    const actualGallons = gallons === 'max' ? maxAffordableFuel(state) : Math.min(gallons, available);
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
    const ambush = state.activeAmbush;
    if (!ambush || !['bribe', 'mercenaries', 'abandon'].includes(choice)) return;
    const cost = choice === 'bribe' ? 5_000_000 : choice === 'mercenaries' ? 1_000_000 : 0;
    if (state.money.lt(cost)) return;
    const lost = choice === 'abandon' || (choice === 'mercenaries' && Math.random() >= 0.75);
    const route = ROUTE_CATALOG.find(r => r.id === ambush.routeId);
    const fleet = lost && route?.requiresFleet && FLEET_CATALOG.some(f => f.id === route.requiresFleet) ? route.requiresFleet : null;
    const affected = (id: string) => lost && (id === ambush.routeId || (!!fleet && ROUTE_CATALOG.find(r => r.id === id)?.requiresFleet === fleet));
    set(s => ({ money: s.money.subtract(cost), activeAmbush: null,
      activeRoutes: s.activeRoutes.filter(id => !affected(id)), activeSmugRoutes: s.activeSmugRoutes.filter(id => !affected(id)),
      seizedFleets: fleet ? [...new Set([...s.seizedFleets, fleet])] : s.seizedFleets }));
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
    if (state.venueBookings.some(b => b.fleet === fleetId) || state.deliveryJobs.some(j => j.fleet === fleetId) || state.controlConvoys.some(c => c.fleetId === fleetId)) return false;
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
    const rushed = applyWorkshopCredit(job, state.workshopRushCreditMs);
    set(s => ({
      money:       s.money.subtract(cost),
      workshopRushCreditMs: rushed.remaining,
      fleetUpgradeJobs: { ...s.fleetUpgradeJobs, [fleetId]: rushed.job },
    }));
    return true;
  },

  hireTransportDriver: (driverId: string) => {
    const state = get();
    if ((state.hiredTransportDrivers ?? []).includes(driverId)) return false;
    const def = TRANSPORT_DRIVERS.find(d => d.id === driverId);
    if (!def) return false;
    const now = Date.now(), payroll = driverPayroll(state, now, true);
    if (state.money.lt(def.hiringCost + payroll.cost)) return false;
    set(s => ({
      money:                  s.money.subtract(def.hiringCost + payroll.cost),
      hiredTransportDrivers:  [...(s.hiredTransportDrivers ?? []), driverId],
      lastTransportSalaryTick: now,
    }));
    return true;
  },

  fireTransportDriver: (driverId: string) => {
    const state = get();
    if (!state.hiredTransportDrivers.includes(driverId)) return;
    const now = Date.now(), payroll = driverPayroll(state, now, true);
    set(s => ({ money: Decimal.max(D(0), s.money.subtract(payroll.cost)), lastTransportSalaryTick: now,
      hiredTransportDrivers: s.hiredTransportDrivers.filter(id => id !== driverId) }));
  },

  activateRoute: (routeId: string) => {
    const state = get();
    if ((state.activeRoutes ?? []).includes(routeId)) return false;
    const def = ROUTE_CATALOG.find(r => r.id === routeId);
    if (!def) return false;
    if ((state.unlockedRegions ?? []).length < def.requiresRegions) return false;
    if (def.requiresFleet && !(state.ownedFleets[def.requiresFleet]?.count > 0)) return false;
    if (!routeIsOperational(def, state)) return false;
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
    if (state.venueBookings.some(b => b.fleet === fleetId) || state.deliveryJobs.some(j => j.fleet === fleetId) || state.controlConvoys.some(c => c.fleetId === fleetId)) return false;
    const existing = state.fleetSubUpgrades?.[fleetId] ?? [];
    if (existing.includes(upgradeId)) return false;
    const def = FLEET_SUB_UPGRADES.find(u => u.id === upgradeId && u.fleetId === fleetId);
    if (!def) return false;
    if (state.money.lt(def.cost)) return false;
    const subCost = def.cost;
    const now = Date.now();
    const job: FleetUpgradeJob = { id: `fleet_${fleetId}_${now}_${upgradeId}`, fleetId, kind: 'equipment', upgradeId,
      cost: subCost, startedAt: now, completesAt: now + fleetUpgradeDurationMs(fleet, entry.level, entry.count, 'equipment') };
    const rushed = applyWorkshopCredit(job, state.workshopRushCreditMs);
    set((s: GameState) => ({
      money: s.money.subtract(subCost),
      workshopRushCreditMs: rushed.remaining,
      fleetUpgradeJobs: { ...s.fleetUpgradeJobs, [fleetId]: rushed.job },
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
    if (!active && (!routeIsOperational(def, state) || state.fuelReserve <= 0)) return false;
    set(s => ({
      activeSmugRoutes: active
        ? (s.activeSmugRoutes ?? []).filter((id: string) => id !== routeId)
        : [...(s.activeSmugRoutes ?? []), routeId],
    }));
    return true;
  },

  fightPriceWar: (routeId: string, strategy = 'promotion') => {
    const state = get();
    const route = ROUTE_CATALOG.find(r => r.id === routeId), now = Date.now();
    if (!route || !['promotion', 'contract'].includes(strategy) || !state.activeRoutes.includes(routeId)
      || !routeIsOperational(route, state) || state.fuelReserve <= 0 || (state.routeCampaigns[routeId]?.until ?? 0) > now) return false;
    const quote = routeCampaignQuote(route, strategy);
    if (!Number.isFinite(quote.cost) || state.money.lt(quote.cost)) return false;
    
    set(s => ({
      money: s.money.subtract(quote.cost),
      routeMarketShare: { ...s.routeMarketShare, [routeId]: 100 },
      routeCampaigns: { ...s.routeCampaigns, [routeId]: { strategy, startedAt: now, until: now + quote.durationMs } },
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
      if (operatingFleetCount(state, f) < 1) return false;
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
    let state = get();
    const elapsed = Math.min(MAX_OFFLINE_SECONDS, (now - (state.lastTransportTick ?? now)) / 1000);
    if (!Number.isFinite(elapsed) || elapsed < 1) return;
    if (state.activeAmbush && now >= state.activeAmbush.expiresAt) { state.resolveAmbush('abandon'); state = get(); }
    const vehicles = FLEET_CATALOG.reduce((sum, fleet) => sum + operatingFleetCount(state, fleet.id), 0);
    const runningSeconds = vehicles > 0 ? Math.min(elapsed, Math.max(0, state.fuelReserve) / vehicles) : 0;

    const updates: any = { lastTransportTick: now };

    // --- FUEL SYSTEM TICK ---
    let newFuelPrice = (state as any).currentFuelPrice + (Math.random() * 0.4 - 0.2);
    if (newFuelPrice < 0.5) newFuelPrice = 0.5;
    if (newFuelPrice > 5.0) newFuelPrice = 5.0;
    updates.currentFuelPrice = newFuelPrice;

    const operationalRoutes = state.activeRoutes.filter(id => { const route = ROUTE_CATALOG.find(r => r.id === id); return route && routeIsOperational(route, state); });
    const activeRouteCount = operationalRoutes.length;
    if (state.fuelReserve > 0) {
      const consumption = vehicles * runningSeconds;
      updates.fuelReserve = Math.max(0, (state as any).fuelReserve - consumption);
    }

    // --- AMBUSH SYSTEM TICK ---
    if (!state.activeAmbush && activeRouteCount > 0 && runningSeconds > 0) {
      const ambushChance = Math.min(0.05, 0.005 * activeRouteCount * runningSeconds);
      if (Math.random() < ambushChance) {
        const routeId = operationalRoutes[Math.floor(Math.random() * operationalRoutes.length)];
        updates.activeAmbush = { routeId, expiresAt: now + 30_000 };
      }
    }

    const ips = (get() as any).transportIncomePerSec() as number;

    let moneyDelta = 0;
    if (ips > 0) {
      const earned = ips * (vehicles > 0 ? runningSeconds : elapsed);
      // Cash earnings and totalEarned are already credited every second via metaSlice.tick()'s
      // incomePerSecond() call. We do not add `earned` to moneyDelta here to avoid double crediting.
      updates.totalTransportEarned = (state.totalTransportEarned ?? 0) + earned;
    }

    // Market Share Drain (Rivals slowly take over routes)
    const activeRoutes = state.activeRoutes || [];
    if (activeRoutes.length > 0) {
      const newShares = { ...(state.routeMarketShare || {}) };
      let changedShare = false;
      for (const routeId of operationalRoutes) {
        const route = ROUTE_CATALOG.find(r => r.id === routeId)!;
        const curShare = newShares[routeId] ?? 100;
        const floor = routeRetentionFloor(route, state);
        const protectedSeconds = Math.min(elapsed, Math.max(0, (state.routeCampaigns[routeId]?.until ?? 0) - (now - elapsed * 1000)) / 1000);
        if (curShare > floor) {
          newShares[routeId] = Math.max(floor, curShare - Math.max(0, elapsed - protectedSeconds) * 0.02);
          changedShare = true;
        }
      }
      if (changedShare) updates.routeMarketShare = newShares;
    }

    // Smuggling busts
    const activeSmugglingRoutes = state.activeSmugRoutes.filter(id => operationalRoutes.includes(id));
    if (activeSmugglingRoutes.length > 0 && runningSeconds > 0) {
      const newSeized = [...(state.seizedFleets || [])];
      let busted = false;
      const { ROUTE_CATALOG } = require('../../data/transportation');
      for (const routeId of activeSmugglingRoutes) {
        const rDef = ROUTE_CATALOG.find((r: any) => r.id === routeId);
        if (rDef && Math.random() < (1 - Math.exp(-0.005 * runningSeconds))) {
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
    const payroll = driverPayroll(state, now);
    moneyDelta -= payroll.cost;
    updates.lastTransportSalaryTick = payroll.paidAt;

    // Smuggling passive dirty money — Ghost Sal moves contraband 40% faster
    const activeSmug = (updates.activeSmugRoutes ?? activeSmugglingRoutes) as string[];
    const ghostSalMult = hiredDrivers.includes('ghost_sal') ? 1.40 : 1;
    const smugMult   = (state.transportUpgrades ?? []).reduce((m: number, id: string) => {
      const u = TRANSPORT_UPGRADES.find(x => x.id === id);
      return u?.effect === 'smug_mult' ? m * u.value : m;
    }, 1) * ghostSalMult;
    if (activeSmug.length > 0 && runningSeconds > 0) {
      const dirtyRate = activeSmug.reduce((s: number, rid: string) => {
        const r = ROUTE_CATALOG.find(x => x.id === rid);
        return s + (r?.smugDirtyPerSec ?? 0);
      }, 0) * smugMult;
      const dirtyEarned = dirtyRate * runningSeconds;
      updates.dirtyMoney       = (state.dirtyMoney ?? 0) + dirtyEarned;
      updates.totalDirtyEarned = (state.totalDirtyEarned ?? 0) + dirtyEarned;
      // heat is declared/owned by undergroundSlice.ts; crime, transportation and
      // underground all write to it.
      updates.heat = Math.min(100, (state.heat ?? 0) + 0.002 * activeSmug.length * runningSeconds);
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
