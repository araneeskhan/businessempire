import { FLEET_CATALOG, ROUTE_CATALOG, TRANSPORT_DRIVERS, type RouteDef } from './transportation';
import { MAX_OFFLINE_SECONDS } from './rewardTiming';
import type { Decimal } from '../lib/num';

export function maxAffordableFuel(state: { money: Decimal; fuelReserve: number; fuelCapacity: number; currentFuelPrice: number }): number {
  const room = Math.floor(state.fuelCapacity - state.fuelReserve);
  if (!Number.isSafeInteger(room) || room <= 0 || !Number.isFinite(state.currentFuelPrice) || state.currentFuelPrice <= 0) return 0;
  let low = 0, high = room;
  // Match the purchase's whole-dollar rounding without converting large balances to numbers.
  while (low < high) {
    const gallons = low + Math.ceil((high - low) / 2);
    if (state.money.gte(Math.ceil(gallons * state.currentFuelPrice))) low = gallons;
    else high = gallons - 1;
  }
  return low;
}

export type RouteCampaignStrategy = 'promotion' | 'contract';
export interface RouteCampaign { strategy: RouteCampaignStrategy; startedAt: number; until: number; }
export interface TransportOperationsState {
  ownedFleets: Record<string, { count: number; level: number }>;
  seizedFleets?: string[]; controlConvoys?: { fleetId: string }[];
  hiredTransportDrivers: string[]; builtHubs?: string[];
}
export function operatingFleetCount(state: TransportOperationsState, id: string): number {
  if (state.seizedFleets?.includes(id)) return 0;
  const count = state.ownedFleets[id]?.count ?? 0;
  return Number.isFinite(count) ? Math.max(0, Math.floor(count) - (state.controlConvoys ?? []).filter(c => c.fleetId === id).length) : 0;
}
export function routeIsOperational(route: RouteDef, state: TransportOperationsState): boolean {
  return !route.requiresFleet || operatingFleetCount(state, route.requiresFleet) > 0;
}
export function routeRetentionFloor(route: RouteDef, state: TransportOperationsState): number {
  const fleet = FLEET_CATALOG.find(f => f.id === route.requiresFleet);
  const rawLevel = state.ownedFleets[route.requiresFleet]?.level;
  const level = Number.isFinite(rawLevel) ? Math.max(0, Math.min(3, rawLevel!)) : 0;
  const driver = fleet && state.hiredTransportDrivers.some(id => TRANSPORT_DRIVERS.find(d => d.id === id)?.specialty === fleet.category);
  return Math.min(90, 50 + level * 10 + (driver ? 5 : 0) + Math.min(5, (state.builtHubs?.length ?? 0) * 5));
}
export function routeCampaignQuote(route: RouteDef, strategy: RouteCampaignStrategy) {
  return strategy === 'contract' ? { cost: Math.max(150_000, Math.ceil(route.activationCost * 0.05)), durationMs: 60 * 60_000 }
    : { cost: 50_000, durationMs: 20 * 60_000 };
}
export function driverPayroll(state: { hiredTransportDrivers: string[]; lastTransportSalaryTick: number }, now: number, flush = false) {
  const start = Number.isFinite(state.lastTransportSalaryTick) && state.lastTransportSalaryTick > 0 ? state.lastTransportSalaryTick : now;
  const elapsed = Math.max(0, now - start);
  const payable = Math.min(MAX_OFFLINE_SECONDS * 1000, flush ? elapsed : Math.floor(elapsed / 60_000) * 60_000);
  const salary = [...new Set(state.hiredTransportDrivers)].reduce((sum, id) => sum + (TRANSPORT_DRIVERS.find(d => d.id === id)?.weeklySalary ?? 0), 0);
  return { cost: salary * payable / 60_000,
    paidAt: !state.hiredTransportDrivers.length || flush ? now : now - elapsed % 60_000 };
}
export function normalizeRouteCampaigns(value: unknown): Record<string, RouteCampaign> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const output: Record<string, RouteCampaign> = {};
  for (const route of ROUTE_CATALOG) {
    const raw = (value as Record<string, RouteCampaign>)[route.id];
    if (raw && ['promotion', 'contract'].includes(raw.strategy) && Number.isSafeInteger(raw.startedAt) && raw.startedAt > 0
      && Number.isSafeInteger(raw.until) && raw.until > raw.startedAt && raw.until - raw.startedAt <= 60 * 60_000) output[route.id] = { strategy: raw.strategy, startedAt: raw.startedAt, until: raw.until };
  }
  return output;
}
export function normalizeRouteShares(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(ROUTE_CATALOG.flatMap(route => {
    const share = (value as Record<string, unknown>)[route.id];
    return typeof share === 'number' && Number.isFinite(share) ? [[route.id, Math.max(0, Math.min(100, share))]] : [];
  }));
}
