/**
 * The XP ladder. THE ONE PLACE THESE NUMBERS LIVE.
 *
 * ⚠️ LEVELLING IS A CURVE, NOT A FIXED PRICE. It shipped as a flat
 * `floor(xp / 500) + 1` — every level cost exactly the same, so level 76 was no
 * harder to reach than level 3 and the number stopped meaning anything about
 * how far the player had come. A ladder whose rungs are evenly spaced is a
 * counter, not a progression.
 *
 * Cost of the level that takes you from L to L+1:
 *
 *   span(L) = XP_LEVEL_BASE + XP_LEVEL_STEP × (L − 1)
 *
 * With BASE and STEP both 500 that collapses to a clean `500 × L`: the first
 * level costs 500, the second 1,000, the third 1,500. Cumulative XP to REACH
 * level L is the sum of those — `250 × (L−1) × L` — which is a plain quadratic,
 * and that matters: it gives `getPlayerLevel` an exact closed-form inverse
 * rather than a loop that gets slower the further a player progresses.
 *
 *   Level  2 →        500        Level 20 →     95,000
 *   Level  3 →      1,500        Level 40 →    390,000
 *   Level  5 →      5,000        Level 76 →  1,425,000
 *   Level 10 →     22,500        Level 100 →  2,475,000
 *
 * ⚠️ LINEAR STEP, NOT GEOMETRIC. `BASE × growth^L` is the obvious reach and is
 * the trap `heroes.ts` and `rivals.ts` both document from the other direction:
 * an exponential wall stops being a goal you build past and becomes a ceiling,
 * because the XP awards feeding it (contracts, goals, challenges, the spin, the
 * Vale arc) are FLAT numbers that do not grow with the player. A linear step
 * keeps late levels meaningfully expensive while staying reachable by the same
 * activities that got the player there.
 *
 * ⚠️ BASE AND STEP ARE TWO DIFFERENT DIALS AND ARE OFTEN CONFUSED. `BASE` is
 * what the FIRST level costs — it is the tutorial, and raising it to fix the
 * endgame punishes a brand-new player for a problem they will not meet for
 * weeks. `STEP` is the slope, i.e. how much harder each level is than the one
 * before, and it is the only one that touches the endgame. This ladder has been
 * through both mistakes in order: the original flat 500 had no slope at all,
 * then BASE 1000 / STEP 250 doubled the first level while making the 76th cost
 * 19,500. Holding both at 500 is the deliberate answer — a cheaper start than
 * either previous version AND a steeper climb than either.
 *
 * ⚠️ THE SLOPE IS DELIBERATELY STEEP, AND THAT IS A LOAD ON THE XP SOURCES.
 * Every XP award in the game (contracts, daily goals, challenges, the spin, CEO
 * events, the Vale arc) is a FLAT number that does not scale with the player,
 * while level 76 here costs 37,500 — seventy-five times the first level. A
 * linear step can never run away the way `BASE × growth^L` does, so this stays a
 * wall you climb rather than one you hit; but it does mean late levels are paced
 * by how often those flat sources fire. If high levels ever feel unreachable
 * rather than merely slow, the fix is to move `XP_LEVEL_STEP` down — NOT to make
 * any individual award scale with the player, which is the money-printer shape
 * `ceoEvents.ts` and `adBoosts.ts` both document.
 *
 * ⚠️ RETUNING EITHER CONSTANT REQUIRES A MIGRATION. Level is not cosmetic — it
 * gates Ventures (20), the Black Market and the Floor (35) and the Auction (50)
 * — so reading an existing save under a new ladder silently demotes players and
 * takes back content they already had. `saveMigration` v19, v20 and v21 are the
 * worked examples, and all three convert through the LEVEL rather than through
 * the XP number, so every returning player keeps their exact level AND their
 * exact position within it. Note they do not all move saves the same way — a
 * steeper ladder would DEMOTE on load, a shallower one would PROMOTE and hand
 * out unlock gates nobody earned. Converting through the level pins it in both
 * directions, which is why the rule is the same step every time.
 *
 * ⚠️ These were the literal `500`, hand-copied into ten files — plus `xp % 500`
 * and `(level - 1) * 500` spelled out by hand in several of them. A rate that
 * lives in ten places desyncs the level PRINTED on the Dashboard from the level
 * the unlock GATES read, which the player experiences as the game lying. Every
 * caller now goes through the helpers below.
 */
export const XP_LEVEL_BASE = 500;
export const XP_LEVEL_STEP = 500;

/** Total XP required to REACH `level`. The inverse of `getPlayerLevel`. */
export function xpForLevel(level: number): number {
  return cumulative(Math.max(0, Math.floor(finiteOr(level, 1)) - 1));
}

/** XP the level `level` costs on its own, i.e. the width of one bar. */
export function xpLevelSpan(level: number): number {
  return XP_LEVEL_BASE + XP_LEVEL_STEP * Math.max(0, Math.floor(finiteOr(level, 1)) - 1);
}

export function getPlayerLevel(xp: number): number {
  const x = safeXp(xp);
  // Closed-form inverse of `cumulative`: (S/2)k² + (B − S/2)k − x = 0.
  const a = XP_LEVEL_STEP / 2;
  const b = XP_LEVEL_BASE - a;
  let k = Math.floor((-b + Math.sqrt(b * b + 4 * a * x)) / (2 * a));
  // ⚠️ The algebra is exact; `Math.sqrt` on a double is not. At the XP totals a
  // long-running save reaches, rounding can land one rung either side of a
  // boundary — which would show as a level that flickers as XP ticks past it.
  // These two loops settle onto the true rung and run at most once in practice.
  if (!Number.isFinite(k) || k < 0) k = 0;
  while (k > 0 && cumulative(k) > x) k--;
  while (cumulative(k + 1) <= x) k++;
  return k + 1;
}

/** XP earned INSIDE the current level, i.e. the numerator of the bar. */
export function xpIntoLevel(xp: number): number {
  const x = safeXp(xp);
  return x - xpForLevel(getPlayerLevel(x));
}

/** How much more XP the next level needs. Never 0 — at a boundary it is a full level. */
export function xpToNextLevel(xp: number): number {
  const x = safeXp(xp);
  return xpLevelSpan(getPlayerLevel(x)) - xpIntoLevel(x);
}

/** Progress through the current level, 0..1. The `Bar3D` value. */
export function xpLevelPct(xp: number): number {
  const x = safeXp(xp);
  return xpIntoLevel(x) / xpLevelSpan(getPlayerLevel(x));
}

/** Cumulative XP for `k` completed levels. `k = level - 1`. */
function cumulative(k: number): number {
  return XP_LEVEL_BASE * k + (XP_LEVEL_STEP * k * (k - 1)) / 2;
}

function finiteOr(v: number, fallback: number): number {
  return Number.isFinite(v) ? v : fallback;
}
/** NaN/negative/undefined all mean "no XP" rather than a crash or a negative level. */
function safeXp(xp: number): number {
  return Number.isFinite(xp) && xp > 0 ? xp : 0;
}

export type PropertyTier =
  | 'apartment' | 'office' | 'mall' | 'skyscraper'
  | 'hotel' | 'casino' | 'airport' | 'space_station'
  | 'megayacht' | 'private_island' | 'oil_empire' | 'tech_megacorp';

/**
 * ⚠️ No `emoji`. It was drawn through `EmojiIcon`, which resolves an emoji to a
 * `theme/icons` key — mostly `createImageGameIcon` BITMAPS, which fit their source
 * at 2.4× the requested size inside an unclipped box and ignore the `color` prop.
 * So the detail sheet's 20px title mark painted a 48px picture in its own palette,
 * straddling the header band it sits in.
 *
 * The tier carries the mark instead (`TIER_GLYPH` in `components/glyphs.ts`), which
 * is the "carry the CATEGORY, never the item" rule — and here the category IS the
 * item, since every property is its own tier. Twelve of the twelve entries also
 * carry a real `image`, so the emoji was already dead art on the list screen.
 */
export interface PropertyDef {
  id: string;
  name: string;
  tier: PropertyTier;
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
  condition?: number; // 0-100
  carePolicy?: PropertyCarePolicy;
  campaignGoal?: PropertyCampaignGoal;
  renovationIds?: string[];
}

export type PropertyCarePolicy = 'reactive' | 'preventive' | 'full_service';
export type PropertyCampaignGoal = 'flash' | 'brand';

export const PROPERTY_CAMPAIGNS: Record<PropertyCampaignGoal, {
  label: string; durationMs: number; incomeMultiplier: number; costSeconds: number; reputation: number;
}> = {
  flash: { label: 'Flash sale', durationMs: 60_000, incomeMultiplier: 3, costSeconds: 60, reputation: 0 },
  brand: { label: 'Brand campaign', durationMs: 300_000, incomeMultiplier: 1.5, costSeconds: 120, reputation: 2 },
};

export const PROPERTY_CARE: Record<PropertyCarePolicy, {
  label: string; incomeCostRate: number; decayMultiplier: number;
}> = {
  reactive: { label: 'Reactive', incomeCostRate: 0, decayMultiplier: 1 },
  preventive: { label: 'Preventive', incomeCostRate: 0.03, decayMultiplier: 0.4 },
  full_service: { label: 'Full service', incomeCostRate: 0.08, decayMultiplier: 0.1 },
};

export function propertyConditionMultiplier(condition: number | undefined): number {
  const safeCondition = Number.isFinite(condition) ? Math.min(100, Math.max(0, condition!)) : 100;
  return 1 - (100 - safeCondition) * 0.003;
}

export function getPropertyCare(policy: PropertyCarePolicy | undefined) {
  return PROPERTY_CARE[policy ?? 'reactive'] ?? PROPERTY_CARE.reactive;
}

export function getPropertyCampaign(goal: PropertyCampaignGoal | undefined) {
  return PROPERTY_CAMPAIGNS[goal ?? 'flash'] ?? PROPERTY_CAMPAIGNS.flash;
}

export interface DistrictDef {
  id: string;
  name: string;
  requiredProperties: Partial<Record<PropertyTier, number>>;
  synergyBonusPct: number;
}

export interface RenovationDef {
  id: string;
  name: string;
  propertyTier: PropertyTier;
  cost: number;
  incomeBonusPct: number;
}

export const DISTRICTS: DistrictDef[] = [
  { id: 'financial_hub', name: 'Financial Hub', requiredProperties: { office: 25, skyscraper: 5 }, synergyBonusPct: 0.15 },
  { id: 'luxury_coast', name: 'Luxury Coast', requiredProperties: { hotel: 10, casino: 2, megayacht: 1 }, synergyBonusPct: 0.20 },
  { id: 'tech_corridor', name: 'Tech Corridor', requiredProperties: { office: 50, tech_megacorp: 1 }, synergyBonusPct: 0.25 },
];

export const RENOVATIONS: RenovationDef[] = [
  { id: 'luxury_amenities', name: 'Luxury Amenities', propertyTier: 'apartment', cost: 1_000_000, incomeBonusPct: 0.05 },
  { id: 'fiber_optic_network', name: 'Fiber Optic Network', propertyTier: 'office', cost: 10_000_000, incomeBonusPct: 0.07 },
  { id: 'arcade_expansion', name: 'VR Arcade Expansion', propertyTier: 'mall', cost: 25_000_000, incomeBonusPct: 0.08 },
  { id: 'rooftop_helipad', name: 'Rooftop Helipad', propertyTier: 'skyscraper', cost: 50_000_000, incomeBonusPct: 0.20 },
  { id: 'high_roller_suites', name: 'High-Roller Suites', propertyTier: 'casino', cost: 5_000_000_000, incomeBonusPct: 0.25 },
  { id: 'orbital_dock', name: 'Orbital Docking Bay', propertyTier: 'space_station', cost: 500_000_000_000, incomeBonusPct: 0.15 },
];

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
 *   hotel          1e6         750             1333s      3_200          313s
 *   casino         1e7       6_500             1538s     16_000          625s
 *   airport      2.5e8      32_000             7812s    100_000         2500s
 *   space_stn      3e9     240_000            12500s    500_000         6000s
 *   megayacht      3e10      2.0e6            15000s    2.5e6          12000s
 *   private_isl    3e11      1.6e7            18750s     1.2e7         25000s
 *   oil_empire     3e12      1.2e8            25000s     6.0e7         50000s
 *   tech_mega      3e13      8.0e8            37500s     3.0e8        100000s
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
  { id: 'apartment',     name: 'Apartment',        tier: 'apartment',     image: require('../../assets/images/properties/icon_apartment.jpg'),     cost: 100,                  baseIncome: 1.0,           managerCost: 20_000,               color: '#4CAF50' },
  { id: 'office',        name: 'Office Building',  tier: 'office',        image: require('../../assets/images/properties/icon_office.jpg'),        cost: 1_000,                baseIncome: 8,             managerCost: 200_000,              color: '#2196F3' },
  { id: 'mall',          name: 'Shopping Mall',    tier: 'mall',          image: require('../../assets/images/properties/icon_mall.jpg'),          cost: 10_000,               baseIncome: 60,            managerCost: 2_000_000,            color: '#9C27B0' },
  { id: 'skyscraper',    name: 'Skyscraper',       tier: 'skyscraper',    image: require('../../assets/images/properties/icon_skyscraper.jpg'),    cost: 100_000,              baseIncome: 400,           managerCost: 20_000_000,           color: '#FF9800' },
  { id: 'hotel',         name: 'Luxury Hotel',     tier: 'hotel',         image: require('../../assets/images/properties/icon_hotel.jpg'),         cost: 1_000_000,            baseIncome: 3_200,         managerCost: 200_000_000,          color: '#F44336' },
  { id: 'casino',        name: 'Casino',           tier: 'casino',        image: require('../../assets/images/properties/icon_casino.jpg'),        cost: 10_000_000,           baseIncome: 16_000,        managerCost: 2_000_000_000,        color: '#E91E63' },
  { id: 'airport',       name: 'Airport',          tier: 'airport',       image: require('../../assets/images/properties/icon_airport.jpg'),       cost: 250_000_000,          baseIncome: 100_000,       managerCost: 20_000_000_000,       color: '#00BCD4' },
  { id: 'space_station', name: 'Space Station',    tier: 'space_station', image: require('../../assets/images/properties/icon_space_station.jpg'), cost: 3_000_000_000,        baseIncome: 500_000,       managerCost: 200_000_000_000,      color: '#00D97E' },

  // ── Ultra-Premium Tiers (costs tripled, income ~40% lower than original) ────
  { id: 'megayacht',     name: 'Megayacht Fleet',  tier: 'megayacht',     image: require('../../assets/images/properties/icon_megayacht.jpg'),     cost: 30_000_000_000,       baseIncome: 2_500_000,     managerCost: 2_000_000_000_000,    color: '#38BDF8' },
  { id: 'private_island',name: 'Private Island',   tier: 'private_island',image: require('../../assets/images/properties/icon_private_island.jpg'),cost: 300_000_000_000,      baseIncome: 12_000_000,    managerCost: 20_000_000_000_000,   color: '#34D399' },
  { id: 'oil_empire',    name: 'Oil Empire',       tier: 'oil_empire',    image: require('../../assets/images/properties/icon_oil_empire.jpg'),    cost: 3_000_000_000_000,    baseIncome: 60_000_000,    managerCost: 200_000_000_000_000,  color: '#FBBF24' },
  { id: 'tech_megacorp', name: 'Tech Megacorp',    tier: 'tech_megacorp', image: require('../../assets/images/properties/icon_tech_megacorp.jpg'), cost: 30_000_000_000_000,   baseIncome: 300_000_000,   managerCost: 2_000_000_000_000_000,color: '#A78BFA' },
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

export function getPropertyBaseGrossPerSecond(
  def: PropertyDef,
  count: number,
  upgradeLevel: number = 0,
  hasManager: boolean = false,
): number {
  if (count <= 0) return 0;
  const upgBase = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.01 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.02 : 1.04;
  return def.baseIncome * count * Math.pow(upgBase, upgradeLevel)
    * (hasManager ? 1.25 : 1) * getPropertyMilestoneMultiplier(def, count);
}

export function getPropertyMilestoneMultiplier(def: PropertyDef, count: number): number {
  const cap = PREMIUM_MEGA_TIERS.has(def.tier) ? 2 : PREMIUM_HIGH_TIERS.has(def.tier) ? 4 : Infinity;
  return Math.min(getMilestoneMultiplier(count), cap);
}

/** Baseline net yield before global, timed, and reputation modifiers. */
export function getPropertyBaseNetPerSecond(
  def: PropertyDef,
  owned: Pick<OwnedProperty, 'count' | 'upgradeLevel' | 'hasManager'> & Pick<OwnedProperty, 'condition' | 'carePolicy'>,
  isEnterprise: boolean = false,
): number {
  return getPropertyBaseGrossPerSecond(def, owned.count, owned.upgradeLevel, owned.hasManager)
    * (isEnterprise ? 2 : 1)
    * (1 - getMaintenanceRate(def.tier, owned.count))
    * propertyConditionMultiplier(owned.condition)
    * (1 - getPropertyCare(owned.carePolicy).incomeCostRate);
}

/** Returns the exact property maintenance cost per hour ($/hr). */
export function getPropertyHourlyMaintenance(
  def: PropertyDef,
  count: number,
  upgradeLevel: number = 0,
  hasManager: boolean = false,
  megaBuffDiscountPct: number = 0
): number {
  const grossHourlyIncome = getPropertyBaseGrossPerSecond(def, count, upgradeLevel, hasManager) * 3600;

  const rawRate = getMaintenanceRate(def.tier, count);
  const effectiveRate = megaBuffDiscountPct > 0 ? rawRate * (1 - megaBuffDiscountPct) : rawRate;
  return Math.round(grossHourlyIncome * effectiveRate);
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
const PROPERTY_MILESTONES = [10, 25, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000] as const;
const MILESTONE_MULTS      = [1.2, 1.5, 1.8, 2.0, 2.3, 2.6, 3.0, 3.5, 4.0, 5.0, 5.6, 6.0, 6.6, 7.0, 7.7, 8.0] as const;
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
