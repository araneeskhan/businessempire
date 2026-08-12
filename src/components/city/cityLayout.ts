/**
 * cityLayout — turns `ownedProperties` into a placed diorama.
 *
 * ── Why this is a separate, pure module ────────────────────────────────────
 * Same reasoning as `data/combat.ts`: no zustand, no `Date.now()`, no React.
 * State in, placements out. That makes the layout unit-testable (the two
 * properties that actually matter — DETERMINISM and the render BUDGET — are
 * exactly the two that are invisible to the eye until they break in front of
 * a player) and keeps the SVG components dumb.
 *
 * ── The two rules ──────────────────────────────────────────────────────────
 *
 * 1. DETERMINISTIC. A player can own 40 000 apartments; we render a sample.
 *    If that sample were drawn with `Math.random()`, every re-render would
 *    reshuffle the skyline and the city would visibly twitch on each income
 *    tick. So every position, size and lit window comes from a hash of a
 *    STABLE key (`${propId}#${instanceIndex}`) — the same save always draws
 *    the same city, and buying your 41st apartment leaves the first 40 exactly
 *    where they were.
 *
 * 2. BUDGETED. `MAX_LOTS` is a hard ceiling on rendered buildings. Counts map
 *    to slots through `sqrt`, not linearly: 10 000 apartments should read as
 *    "a lot of apartments", not as a wall that hides the one skyscraper you
 *    just saved three sessions for. sqrt keeps the small stuff visible while
 *    still letting a single new tier announce itself.
 */
import type { OwnedProperty, PropertyTier } from '../../data/properties';

/** Authoring grid. Every coordinate in this module is in these units. */
export const CITY_W = 340;
export const CITY_H = 200;

/** Hard ceiling on rendered buildings. See rule 2. */
export const MAX_LOTS = 24;
/** No single tier may eat the whole skyline. */
export const MAX_LOTS_PER_TIER = 6;

export type CityZone = 'sky' | 'back' | 'mid' | 'front' | 'water';

/**
 * Ground line each zone stands on, and the horizontal margin it keeps.
 *
 * Back rows sit higher on the canvas and are drawn first, so mid/front
 * overlap them — that overlap IS the depth cue; there is no perspective
 * projection anywhere in this file.
 */
export const ZONES: Record<CityZone, { baseY: number; margin: number; depthScale: number }> = {
  sky:   { baseY: 52,  margin: 40, depthScale: 1 },
  back:  { baseY: 134, margin: 10, depthScale: 0.86 },
  mid:   { baseY: 148, margin: 14, depthScale: 0.94 },
  front: { baseY: 161, margin: 18, depthScale: 1 },
  water: { baseY: 186, margin: 16, depthScale: 1 },
};

/** Where the land ends and the water starts. Used by the scene, not the layout. */
export const HORIZON_Y = 134;
export const SHORE_Y = 166;

export interface TierSpec {
  zone: CityZone;
  /** Footprint at depthScale 1, in grid units. */
  w: number;
  h: number;
  /** Draw order within a zone — bigger sits further back inside the same row. */
  bulk: number;
}

/**
 * Not every property is a building on a street, and pretending otherwise is
 * what makes these scenes look like clip art. A megayacht belongs on water, a
 * space station belongs in the sky, an oil field belongs on the far ridge.
 * Zoning them is what turns a skyline into a diorama you own.
 */
export const TIER_SPEC: Record<PropertyTier, TierSpec> = {
  apartment:     { zone: 'front', w: 26, h: 32, bulk: 1 },
  office:        { zone: 'mid',   w: 26, h: 50, bulk: 3 },
  mall:          { zone: 'front', w: 44, h: 26, bulk: 2 },
  skyscraper:    { zone: 'back',  w: 24, h: 86, bulk: 6 },
  hotel:         { zone: 'mid',   w: 30, h: 46, bulk: 4 },
  casino:        { zone: 'front', w: 36, h: 32, bulk: 3 },
  airport:       { zone: 'mid',   w: 48, h: 30, bulk: 5 },
  space_station: { zone: 'sky',   w: 44, h: 24, bulk: 1 },
  megayacht:     { zone: 'water', w: 54, h: 20, bulk: 2 },
  private_island:{ zone: 'water', w: 48, h: 24, bulk: 3 },
  oil_empire:    { zone: 'back',  w: 34, h: 64, bulk: 5 },
  tech_megacorp: { zone: 'back',  w: 42, h: 72, bulk: 7 },
};

export interface CityLot {
  /** Stable across renders and across purchases. Also the React key. */
  key: string;
  propId: string;
  tier: PropertyTier;
  zone: CityZone;
  /** Centre of the footprint, grid units. */
  x: number;
  /** Ground line this building stands on, grid units. */
  baseY: number;
  w: number;
  h: number;
  /** Deterministic per-lot randomness — window patterns, sign flicker, trim. */
  seed: number;
  /** How many of this property the player actually owns (for the tap label). */
  ownedCount: number;
  upgradeLevel: number;
  hasManager: boolean;
}

export interface CityPlan {
  lots: CityLot[];
  /** Total properties owned, across every tier. */
  totalOwned: number;
  distinctTiers: number;
  /** Drives how built-up the painted backdrop is, 0..1. */
  density: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic noise
//
// FNV-1a for the string→seed step, mulberry32 for seed→[0,1). Both are chosen
// for being short, dependency-free and STABLE — the layout must not shift when
// a JS engine changes its `Math.random`, and it must be identical on every
// device so a screenshot of a save matches the save.
// ─────────────────────────────────────────────────────────────────────────────

export function hashKey(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Seed → [0,1). Pass an `salt` to draw more than one number from one seed. */
export function rand01(seed: number, salt = 0): number {
  let t = (seed + Math.imul(salt + 1, 0x6d2b79f5)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Deterministic integer in [lo, hi]. */
export function randInt(seed: number, salt: number, lo: number, hi: number): number {
  return lo + Math.floor(rand01(seed, salt) * (hi - lo + 1));
}

// ─────────────────────────────────────────────────────────────────────────────
// Slot allocation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Split MAX_LOTS across the owned tiers.
 *
 * Every owned tier is guaranteed at least one lot — buying your first casino
 * must put a casino on screen, however many apartments it is competing with.
 * That guarantee is why the budget can be exceeded before the trim pass: with
 * more owned tiers than MAX_LOTS the floor wins and we clamp by dropping the
 * cheapest tiers, never by dropping a tier's only building.
 */
export function allocateSlots(
  counts: { propId: string; count: number; order: number }[],
  budget: number = MAX_LOTS,
): Map<string, number> {
  const out = new Map<string, number>();
  const live = counts.filter(c => c.count > 0);
  if (live.length === 0) return out;

  // Most-valuable tiers first, so a clamp drops apartments before skyscrapers.
  const ranked = [...live].sort((a, b) => b.order - a.order);
  const capped = ranked.slice(0, budget);

  const totalWeight = capped.reduce((s, c) => s + Math.sqrt(c.count), 0);
  let used = 0;
  for (const c of capped) {
    const share = Math.sqrt(c.count) / totalWeight;
    // `c.count` is a ceiling, not a suggestion: the city may show FEWER
    // buildings than you own (that is the whole budget), but never MORE.
    // Without this clamp a save holding a single apartment spent the entire
    // budget on it and drew six — six buildings for one purchase, which reads
    // as a bug the moment the player counts them.
    const slots = Math.max(1, Math.min(MAX_LOTS_PER_TIER, c.count, Math.round(share * budget)));
    out.set(c.propId, slots);
    used += slots;
  }

  // Rounding + the per-tier floor can overshoot. Trim from whoever has the
  // most, never below one, lowest-value tier first.
  while (used > budget) {
    let victim: string | null = null;
    let best = 1;
    for (const c of [...capped].reverse()) {
      const n = out.get(c.propId) ?? 0;
      if (n > best) { best = n; victim = c.propId; break; }
    }
    if (!victim) break;
    out.set(victim, (out.get(victim) ?? 0) - 1);
    used--;
  }

  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// The plan
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `catalogOrder` is the index of each property in PROPERTY_CATALOG — passed in
 * rather than imported so this module stays free of the data layer and the
 * tests can build tiny synthetic catalogs.
 */
export function planCity(
  ownedProperties: Record<string, OwnedProperty>,
  catalog: { id: string; tier: PropertyTier }[],
  budget: number = MAX_LOTS,
): CityPlan {
  const counts = catalog
    .map((def, order) => ({
      propId: def.id,
      tier: def.tier,
      order,
      count: ownedProperties[def.id]?.count ?? 0,
    }))
    .filter(c => c.count > 0 && TIER_SPEC[c.tier] != null);

  const totalOwned = counts.reduce((s, c) => s + c.count, 0);
  if (counts.length === 0) {
    return { lots: [], totalOwned: 0, distinctTiers: 0, density: 0 };
  }

  const slots = allocateSlots(counts, budget);

  // 1. Materialise one lot per slot, still unplaced.
  const unplaced: Omit<CityLot, 'x' | 'baseY'>[] = [];
  for (const c of counts) {
    const n = slots.get(c.propId) ?? 0;
    const owned = ownedProperties[c.propId]!;
    const spec = TIER_SPEC[c.tier];
    for (let i = 0; i < n; i++) {
      const key = `${c.propId}#${i}`;
      const seed = hashKey(key);
      // Upgrades visibly grow the building — a level-10 tower is ~30% taller
      // than a fresh one, so spending on upgrades has a silhouette, not just a
      // number. Capped so the late game does not punch through the canvas.
      const upg = 1 + Math.min(owned.upgradeLevel, 12) * 0.025;
      // ±8% per-instance variation so six identical apartments do not read as
      // a repeated stamp.
      const jitter = 0.92 + rand01(seed, 1) * 0.16;
      unplaced.push({
        key,
        propId: c.propId,
        tier: c.tier,
        zone: spec.zone,
        w: spec.w * jitter,
        h: spec.h * upg * jitter,
        seed,
        ownedCount: owned.count,
        upgradeLevel: owned.upgradeLevel,
        hasManager: owned.hasManager,
      });
    }
  }

  // 2. Place each zone independently across the full width. Spreading by
  //    `(i + 0.5) / n` rather than a fixed lot grid means a row looks
  //    deliberate whether it holds one building or nine.
  const lots: CityLot[] = [];
  const byZone = new Map<CityZone, typeof unplaced>();
  for (const u of unplaced) {
    const arr = byZone.get(u.zone) ?? [];
    arr.push(u);
    byZone.set(u.zone, arr);
  }

  for (const [zone, group] of byZone) {
    const { baseY, margin, depthScale } = ZONES[zone];
    // Stable shuffle: sort by the lot's own hash so tiers interleave (a row of
    // all-offices-then-all-hotels looks sorted, which looks fake) but the
    // result is identical on every render.
    const ordered = [...group].sort((a, b) => rand01(a.seed, 7) - rand01(b.seed, 7));

    const usable = CITY_W - margin * 2;
    const step = usable / ordered.length;
    ordered.forEach((u, i) => {
      const centre = margin + step * (i + 0.5);
      // Jitter is a fraction of the SPACING, so dense rows jitter less and
      // never cross each other.
      const wobble = (rand01(u.seed, 2) - 0.5) * step * 0.34;
      lots.push({
        ...u,
        w: u.w * depthScale,
        h: u.h * depthScale,
        x: centre + wobble,
        baseY,
      });
    });
  }

  // 3. Painter's order: far zones first, and within a zone the bulkiest first
  //    so smaller neighbours overlap in front of it.
  const zoneOrder: CityZone[] = ['sky', 'back', 'mid', 'front', 'water'];
  lots.sort((a, b) => {
    const dz = zoneOrder.indexOf(a.zone) - zoneOrder.indexOf(b.zone);
    if (dz !== 0) return dz;
    return TIER_SPEC[b.tier].bulk - TIER_SPEC[a.tier].bulk;
  });

  return {
    lots,
    totalOwned,
    distinctTiers: counts.length,
    density: Math.min(1, lots.length / MAX_LOTS),
  };
}
