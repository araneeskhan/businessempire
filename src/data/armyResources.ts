/**
 * The army's three resources, all made by the business (owner decision, Nov 2026).
 *
 *   Food      — the existing `supplies` stock, renamed on screen. Every property
 *               and vehicle makes it; every troop eats it (upkeep) and training
 *               spends it. Nothing about its numbers changed.
 *   Materials — made by built-up businesses (offices, malls, towers, the tech
 *               end of the ladder). Spent training troops that need gear.
 *   Fuel      — made by vehicles and the travel/energy businesses. Spent
 *               training the troops that ride or fly.
 *
 * Pure and store-free. The stocks live in the army slice, capped by the same
 * barracks stockpile that caps food, and accrue on the same supply tick.
 *
 * Rates are per owned unit per second and are deliberately below food's, so
 * food stays the everyday resource and materials/fuel are what a player plans
 * around. Production depends only on what is OWNED (counts × a flat table),
 * never on income — no money-printer shape.
 */
import type { PropertyTier } from './properties';

export type ArmyResource = 'materials' | 'fuel';
export const ARMY_RESOURCES: readonly ArmyResource[] = ['materials', 'fuel'];

/** Materials per second, per owned property, by tier. 0 = this tier makes none. */
export const MATERIALS_RATE: Record<PropertyTier, number> = {
  apartment: 0, office: 0.03, mall: 0.07, skyscraper: 0.18,
  hotel: 0, casino: 0, airport: 0.4, space_station: 1.2,
  megayacht: 0, private_island: 0, oil_empire: 0.8, tech_megacorp: 2.5,
};

/** Fuel per second, per owned property, by tier. */
export const FUEL_RATE: Record<PropertyTier, number> = {
  apartment: 0, office: 0, mall: 0, skyscraper: 0,
  hotel: 0.15, casino: 0, airport: 0.6, space_station: 0.9,
  megayacht: 0.5, private_island: 0.4, oil_empire: 2.5, tech_megacorp: 0,
};

/** Fuel per second, per owned vehicle — the fleet is the early fuel source. */
export const FLEET_FUEL_RATE = 0.04;

/**
 * What a returning save starts with when these stocks first exist (v47), and
 * what a fresh empire starts with. Flat, small and military-only: enough for a
 * first geared batch, never a cash grant.
 */
export const RESOURCE_START = 150;

/**
 * A successful crime job also brings back gear: materials and fuel, flat by the
 * job's tier (never by its pay or the player's income). Petty jobs bring none.
 */
export const CRIME_RESOURCE_DROP: Record<'petty' | 'street' | 'organized' | 'elite', Record<ArmyResource, number>> = {
  petty: { materials: 0, fuel: 0 },
  street: { materials: 8, fuel: 8 },
  organized: { materials: 30, fuel: 30 },
  elite: { materials: 90, fuel: 90 },
};

/** Add a drop without cutting a stock already above the cap. */
export function addCapped(stock: number, amount: number, cap: number): number {
  const s = Number.isFinite(stock) ? Math.max(0, stock) : 0;
  return s >= cap ? s : Math.min(cap, s + Math.max(0, amount));
}

export interface OwnedForResources {
  /** Count of owned properties by tier. */
  tierCounts: Partial<Record<PropertyTier, number>>;
  fleetUnits: number;
}

export function resourceRates(owned: OwnedForResources): Record<ArmyResource, number> {
  let materials = 0;
  let fuel = 0;
  for (const [tier, count] of Object.entries(owned.tierCounts) as [PropertyTier, number][]) {
    const n = Math.max(0, Math.floor(count ?? 0));
    materials += (MATERIALS_RATE[tier] ?? 0) * n;
    fuel += (FUEL_RATE[tier] ?? 0) * n;
  }
  fuel += FLEET_FUEL_RATE * Math.max(0, Math.floor(owned.fleetUnits));
  return { materials, fuel };
}

/** Accrue a stock over `dtSec`, clamped to [0, cap]. A stock above a lowered cap is kept, never cut. */
export function accrue(stock: number, ratePerSec: number, dtSec: number, cap: number): number {
  const s = Number.isFinite(stock) ? Math.max(0, stock) : 0;
  if (s >= cap) return s;
  return Math.min(cap, s + Math.max(0, ratePerSec) * Math.max(0, dtSec));
}

/**
 * The army's stockpile (food, materials, fuel share one cap) is the barracks
 * cap widened by the Empire HQ storehouse: each HQ level above 1 adds
 * `HQ_STORAGE_STEP` of the barracks figure. HQ 1 is exactly the old cap, and
 * the multiplier never falls below 1, so no save loses room it had.
 */
export const HQ_STORAGE_STEP = 0.25;
export const HQ_STORAGE_MAX_LEVEL = 12;

export function hqStorageMult(hqLevel: number): number {
  const l = Number.isFinite(hqLevel) ? Math.min(HQ_STORAGE_MAX_LEVEL, Math.max(1, Math.floor(hqLevel))) : 1;
  return 1 + HQ_STORAGE_STEP * (l - 1);
}

/** Shared stockpile cap from the barracks figure, the HQ level and the Logistics research bonus. */
export function stockpileCap(barracksCap: number, hqLevel: number, researchBonus: number): number {
  return Math.floor(barracksCap * hqStorageMult(hqLevel) * (1 + Math.max(0, researchBonus)));
}
