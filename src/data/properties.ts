export function getPlayerLevel(xp: number): number {
  return Math.floor(xp / 500) + 1;
}

export type PropertyTier =
  | 'apartment' | 'office' | 'mall' | 'skyscraper'
  | 'hotel' | 'casino' | 'airport' | 'space_station'
  | 'megayacht' | 'private_island' | 'oil_empire' | 'tech_megacorp';

export interface PropertyDef {
  id: string;
  name: string;
  tier: PropertyTier;
  emoji: string;
  image?: any;
  cost: number;
  baseIncome: number;
  managerCost: number;
  color: string;
}

export interface OwnedProperty {
  id: string;
  count: number;
  upgradeLevel: number;
  hasManager: boolean;
  upgradeCost: number;
  nextCost: number; // escalates +45% per purchase
}

// ─── Catalog ──────────────────────────────────────────────────────────────────

/**
 * ── Income curve, and why it looks like this ──────────────────────────────────
 *
 * The number that matters per tier is PAYBACK = cost / baseIncome, i.e. how many
 * seconds a purchase takes to repay itself. It used to be a flat ~1000s across
 * the opening tiers and got *worse* from there, so a new player's very first
 * Apartment — $100 for $0.10/s — took 16 minutes just to break even, and the
 * second one (price scales +45%) took 24. That reads as a broken game rather
 * than a slow one: nothing visibly moves in the first session.
 *
 * The fix is a boost that DECAYS with tier, so the opening is quick and the
 * late game is left where it was tuned:
 *
 *   tier            cost      old inc     old payback     new inc   new payback
 *   apartment        100         0.10          1000s          1.0        100s
 *   office         1_000         1.0           1000s          8          125s
 *   mall          10_000        10             1000s         60          167s
 *   skyscraper   100_000        85             1176s        400          250s
 *   hotel          1e6         750             1333s      2_800          357s
 *   casino         1e7       6_500             1538s     19_000          526s
 *   airport      2.5e8      32_000             7812s     75_000         3333s
 *   space_stn      3e9     240_000            12500s    430_000         6977s
 *   megayacht      3e10      2.0e6            15000s      2.9e6       10345s
 *   private_isl    3e11      1.6e7            18750s      2.0e7       15000s
 *   oil_empire     3e12      1.2e8            25000s      1.3e8       23077s
 *   tech_mega      3e13      8.0e8            37500s      8.0e8       37500s  (unchanged)
 *
 * Multipliers run 10× → 8× → 6× → 4.7× → 3.7× → 2.9× → 2.3× → 1.8× → 1.45× →
 * 1.25× → 1.08× → 1×: monotonically decreasing, so tier ORDER is preserved and
 * no tier ever pays back slower than the one below it. Prestige, contracts and
 * achievement thresholds keyed to the top of the curve are untouched.
 *
 * Keep this table in sync if you retune: a tier whose payback beats the tier
 * below it makes the cheaper tier strictly pointless.
 */
export const PROPERTY_CATALOG: PropertyDef[] = [
  // ── Core Tiers ────────────────────────────────────────────────────────────
  { id: 'apartment',     name: 'Apartment',        tier: 'apartment',     emoji: '🏠', image: require('../../assets/images/properties/icon_apartment.jpg'),     cost: 100,                  baseIncome: 1.0,           managerCost: 20_000,               color: '#4CAF50' },
  { id: 'office',        name: 'Office Building',  tier: 'office',        emoji: '🏢', image: require('../../assets/images/properties/icon_office.jpg'),        cost: 1_000,                baseIncome: 8,             managerCost: 200_000,              color: '#2196F3' },
  { id: 'mall',          name: 'Shopping Mall',    tier: 'mall',          emoji: '🏬', image: require('../../assets/images/properties/icon_mall.jpg'),          cost: 10_000,               baseIncome: 60,            managerCost: 2_000_000,            color: '#9C27B0' },
  { id: 'skyscraper',    name: 'Skyscraper',       tier: 'skyscraper',    emoji: '🏙️', image: require('../../assets/images/properties/icon_skyscraper.jpg'),    cost: 100_000,              baseIncome: 400,           managerCost: 20_000_000,           color: '#FF9800' },
  { id: 'hotel',         name: 'Luxury Hotel',     tier: 'hotel',         emoji: '🏨', image: require('../../assets/images/properties/icon_hotel.jpg'),         cost: 1_000_000,            baseIncome: 2_800,         managerCost: 200_000_000,          color: '#F44336' },
  { id: 'casino',        name: 'Casino',           tier: 'casino',        emoji: '🎰', image: require('../../assets/images/properties/icon_casino.jpg'),        cost: 10_000_000,           baseIncome: 19_000,        managerCost: 2_000_000_000,        color: '#E91E63' },
  { id: 'airport',       name: 'Airport',          tier: 'airport',       emoji: '✈️', image: require('../../assets/images/properties/icon_airport.jpg'),       cost: 250_000_000,          baseIncome: 75_000,        managerCost: 20_000_000_000,       color: '#00BCD4' },
  { id: 'space_station', name: 'Space Station',    tier: 'space_station', emoji: '🚀', image: require('../../assets/images/properties/icon_space_station.jpg'), cost: 3_000_000_000,        baseIncome: 430_000,       managerCost: 200_000_000_000,      color: '#00D97E' },

  // ── Ultra-Premium Tiers (costs tripled, income ~40% lower than original) ────
  { id: 'megayacht',     name: 'Megayacht Fleet',  tier: 'megayacht',     emoji: '🛥️', image: require('../../assets/images/properties/icon_megayacht.jpg'),     cost: 30_000_000_000,       baseIncome: 2_900_000,     managerCost: 2_000_000_000_000,    color: '#38BDF8' },
  { id: 'private_island',name: 'Private Island',   tier: 'private_island',emoji: '🏝️', image: require('../../assets/images/properties/icon_private_island.jpg'),cost: 300_000_000_000,      baseIncome: 20_000_000,    managerCost: 20_000_000_000_000,   color: '#34D399' },
  { id: 'oil_empire',    name: 'Oil Empire',       tier: 'oil_empire',    emoji: '🛢️', image: require('../../assets/images/properties/icon_oil_empire.jpg'),    cost: 3_000_000_000_000,    baseIncome: 130_000_000,   managerCost: 200_000_000_000_000,  color: '#FBBF24' },
  { id: 'tech_megacorp', name: 'Tech Megacorp',    tier: 'tech_megacorp', emoji: '💡', image: require('../../assets/images/properties/icon_tech_megacorp.jpg'), cost: 30_000_000_000_000,   baseIncome: 800_000_000,   managerCost: 2_000_000_000_000_000,color: '#A78BFA' },
];

// Premium tier sets (reused in incomePerSecond and maintenanceCostPerSecond)
export const PREMIUM_MEGA_TIERS  = new Set<PropertyTier>(['megayacht','private_island','oil_empire','tech_megacorp']);
export const PREMIUM_HIGH_TIERS  = new Set<PropertyTier>(['airport','space_station']);

// Flat maintenance rate for premium tiers; count-based for everything else
const TIER_MAINTENANCE_RATE: Partial<Record<PropertyTier, number>> = {
  airport:        0.10,
  space_station:  0.15,
  megayacht:      0.18,
  private_island: 0.20,
  oil_empire:     0.22,
  tech_megacorp:  0.25,
};
export function getMaintenanceRate(tier: PropertyTier, count: number): number {
  const flat = TIER_MAINTENANCE_RATE[tier];
  if (flat !== undefined) return flat;
  if (count <= 10) return 0;
  if (count <= 20) return 0.05;
  if (count <= 50) return 0.08;
  return 0.10;
}

// Count-based price multiplier per purchase.
// tierIndex 0-3 = apartment→skyscraper (starter), 4-7 = hotel→space_station (mid), 8+ = ultra-premium.
// Within each tier: ≤10 owned = gentle slope, 11-20 = dramatic jump, >20 = steep climb.
export function getPriceMult(tierIndex: number, currentCount: number): number {
  // base multiplier by tier group
  let base: number;
  if (tierIndex <= 3)      base = 1.45;   // starter
  else if (tierIndex <= 7) base = 1.65;   // mid-tier (hotel → space station)
  else                     base = 1.80;   // ultra-premium

  // count-based surcharge
  if (currentCount >= 20) return base * 1.80;  // brutal past 20
  if (currentCount >= 10) return base * 1.35;  // dramatic at 11-20
  return base;
}

// Milestone thresholds and their income multipliers (like AdVenture Capitalist)
const PROPERTY_MILESTONES = [10, 25, 50, 100, 200, 300, 400] as const;
const MILESTONE_MULTS      = [2,  4,  8,  16,  32,  64,  128] as const;
export function getMilestoneMultiplier(count: number): number {
  let mult = 1;
  for (let i = 0; i < PROPERTY_MILESTONES.length; i++) {
    if (count >= PROPERTY_MILESTONES[i]) mult = MILESTONE_MULTS[i];
    else break;
  }
  return mult;
}
export function nextMilestone(count: number): number | null {
  return PROPERTY_MILESTONES.find(m => m > count) ?? null;
}
