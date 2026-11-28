/**
 * Empire HQ — the ONE progression spine.
 *
 * Before this module the game had ~25 systems that each worked on their own and
 * nothing tied them together, so a player never knew what the game was FOR.
 * Every HQ level now asks for something from BOTH halves of the game — the
 * business (properties, net worth) and the army (troops, battles, districts,
 * Vale) — and each level opens the next systems. That single rule is what makes
 * business and troops one game instead of two.
 *
 * Rules (each one is asserted in empireHQ.test.ts):
 *  1. PURE and store-free. `store/hqSelector.ts` is the only file that knows
 *     where each number lives in GameState.
 *  2. Every level from 3 up needs at least one BUSINESS and one MILITARY
 *     requirement — never a level you can reach by ignoring half the game.
 *     Level 2 is the tutorial rung that OPENS the army, so it cannot ask for one.
 *  3. Costs are FLAT and anchored to the property ladder ($100 → $30T). They
 *     never scale with income (the money-printer shape ceoEvents/adBoosts
 *     document from the other side).
 *  4. A feature unlocks at exactly one level, and nothing a player already uses
 *     is ever taken away: `legacyAccess` (seeded by the save migration) keeps
 *     it open regardless of HQ level.
 */

export const HQ_MAX_LEVEL = 12;

/** Systems whose ACCESS is gated by HQ. Only gates that are really wired. */
export type HQFeature =
  | 'army'         // Army tab
  | 'crime'        // Crime tab
  | 'legal'        // Legal tab
  | 'ventures'     // Empire › Ventures
  | 'blackMarket'  // Empire › Black Market (+ the Floor auction tick)
  | 'auctions';    // Empire › Auctions

export type HQMetric =
  | 'properties'     // total property units owned
  | 'propertyTypes'  // distinct property types owned
  | 'netWorth'       // $ net worth
  | 'troops'         // total troops standing
  | 'battlesWon'     // lifetime battles won (attack or defense)
  | 'fleet'          // total vehicles owned
  | 'districts'      // map control sites held
  | 'valeChapter';   // Vale nemesis chapter reached (7 = defeated)

export type HQSide = 'business' | 'military';

export const METRIC_SIDE: Record<HQMetric, HQSide> = {
  properties: 'business', propertyTypes: 'business', netWorth: 'business', fleet: 'business',
  troops: 'military', battlesWon: 'military', districts: 'military', valeChapter: 'military',
};

/** Where a player goes to work on a requirement. Same ids the screens' focus system uses. */
export interface HQDestination {
  tab: 'Dashboard' | 'Empire' | 'Portfolio' | 'HQ' | 'Crime' | 'Army' | 'Legal';
  focus?: 'properties' | 'transport' | 'barracks' | 'war' | 'campaigns' | 'world_map';
}

export const METRIC_DESTINATION: Record<HQMetric, HQDestination> = {
  properties: { tab: 'Empire', focus: 'properties' },
  propertyTypes: { tab: 'Empire', focus: 'properties' },
  netWorth: { tab: 'Empire', focus: 'properties' },
  fleet: { tab: 'Empire', focus: 'transport' },
  troops: { tab: 'Army', focus: 'barracks' },
  battlesWon: { tab: 'Army', focus: 'war' },
  districts: { tab: 'Army', focus: 'campaigns' },
  valeChapter: { tab: 'Dashboard' },
};

export interface HQRequirement { metric: HQMetric; target: number; }

export interface HQLevelDef {
  level: number;
  title: string;
  /** Cash paid to move UP to this level (0 for level 1). */
  cost: number;
  requirements: readonly HQRequirement[];
  unlocks: readonly HQFeature[];
}

export const HQ_LEVELS: readonly HQLevelDef[] = [
  { level: 1, title: 'Street Office', cost: 0, requirements: [], unlocks: [] },
  { level: 2, title: 'Corner Office', cost: 500,
    requirements: [{ metric: 'properties', target: 3 }, { metric: 'netWorth', target: 1_000 }],
    unlocks: ['army'] },
  { level: 3, title: 'Local Firm', cost: 5_000,
    requirements: [{ metric: 'properties', target: 10 }, { metric: 'propertyTypes', target: 2 }, { metric: 'troops', target: 10 }],
    unlocks: ['crime', 'legal'] },
  { level: 4, title: 'Regional Company', cost: 50_000,
    requirements: [{ metric: 'netWorth', target: 100_000 }, { metric: 'fleet', target: 1 }, { metric: 'battlesWon', target: 1 }],
    unlocks: [] },
  { level: 5, title: 'City Syndicate', cost: 500_000,
    requirements: [{ metric: 'propertyTypes', target: 4 }, { metric: 'troops', target: 50 }, { metric: 'districts', target: 1 }],
    unlocks: ['ventures'] },
  { level: 6, title: 'State Holding', cost: 5_000_000,
    requirements: [{ metric: 'netWorth', target: 10_000_000 }, { metric: 'battlesWon', target: 5 }, { metric: 'valeChapter', target: 2 }],
    unlocks: ['blackMarket'] },
  { level: 7, title: 'National Group', cost: 50_000_000,
    requirements: [{ metric: 'propertyTypes', target: 6 }, { metric: 'troops', target: 200 }, { metric: 'districts', target: 2 }],
    unlocks: ['auctions'] },
  { level: 8, title: 'Conglomerate', cost: 500_000_000,
    requirements: [{ metric: 'netWorth', target: 1e9 }, { metric: 'battlesWon', target: 15 }, { metric: 'valeChapter', target: 3 }],
    unlocks: [] },
  { level: 9, title: 'Multinational', cost: 5e9,
    requirements: [{ metric: 'propertyTypes', target: 8 }, { metric: 'districts', target: 3 }, { metric: 'troops', target: 500 }],
    unlocks: [] },
  { level: 10, title: 'Global Empire', cost: 50e9,
    requirements: [{ metric: 'netWorth', target: 100e9 }, { metric: 'valeChapter', target: 4 }, { metric: 'battlesWon', target: 30 }],
    unlocks: [] },
  { level: 11, title: 'Titan', cost: 1e12,
    requirements: [{ metric: 'propertyTypes', target: 10 }, { metric: 'districts', target: 4 }, { metric: 'valeChapter', target: 5 }],
    unlocks: [] },
  { level: 12, title: 'Apex', cost: 10e12,
    requirements: [{ metric: 'netWorth', target: 10e12 }, { metric: 'valeChapter', target: 7 }, { metric: 'troops', target: 1_000 }],
    unlocks: [] },
];

export type HQSnapshot = Record<HQMetric, number>;

export const emptyHQSnapshot = (): HQSnapshot => ({
  properties: 0, propertyTypes: 0, netWorth: 0, troops: 0, battlesWon: 0, fleet: 0, districts: 0, valeChapter: 1,
});

/** Clamp to the ladder; a corrupt or missing save value reads as level 1. */
export function clampHQLevel(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 1;
  return Math.max(1, Math.min(HQ_MAX_LEVEL, n));
}

export function hqLevelDef(level: number): HQLevelDef {
  return HQ_LEVELS[clampHQLevel(level) - 1];
}

const FEATURE_LEVEL: Record<HQFeature, number> = (() => {
  const out = {} as Record<HQFeature, number>;
  for (const def of HQ_LEVELS) for (const f of def.unlocks) out[f] = def.level;
  return out;
})();

export const HQ_FEATURES = Object.keys(FEATURE_LEVEL) as HQFeature[];

export function featureUnlockLevel(feature: HQFeature): number { return FEATURE_LEVEL[feature]; }

export function isFeatureUnlocked(level: number, feature: HQFeature, legacy: readonly string[] = []): boolean {
  return clampHQLevel(level) >= FEATURE_LEVEL[feature] || legacy.includes(feature);
}

export function sanitizeLegacyAccess(value: unknown): HQFeature[] {
  if (!Array.isArray(value)) return [];
  return HQ_FEATURES.filter(f => value.includes(f));
}

export interface RequirementStatus extends HQRequirement { current: number; met: boolean; fraction: number; }

export function requirementStatus(req: HQRequirement, snap: HQSnapshot): RequirementStatus {
  const raw = snap[req.metric];
  const current = Number.isFinite(raw) ? raw : 0;
  const met = current >= req.target;
  return { ...req, current, met, fraction: met ? 1 : Math.max(0, Math.min(1, current / req.target)) };
}

export interface HQProgress {
  level: number;
  title: string;
  next: HQLevelDef | null;
  requirements: RequirementStatus[];
  allMet: boolean;
  affordable: boolean;
  /** Overall readiness 0..1 — mean requirement fraction, with cash as one more term. */
  fraction: number;
}

export function hqProgress(level: number, snap: HQSnapshot, cash: number): HQProgress {
  const current = hqLevelDef(level);
  const next = current.level < HQ_MAX_LEVEL ? HQ_LEVELS[current.level] : null;
  const requirements = next ? next.requirements.map(r => requirementStatus(r, snap)) : [];
  const allMet = requirements.every(r => r.met);
  const affordable = !!next && cash >= next.cost;
  const cashFraction = next ? (next.cost > 0 ? Math.min(1, Math.max(0, cash) / next.cost) : 1) : 1;
  const parts = [...requirements.map(r => r.fraction), cashFraction];
  return {
    level: current.level, title: current.title, next, requirements, allMet, affordable,
    fraction: next ? parts.reduce((a, b) => a + b, 0) / parts.length : 1,
  };
}

export type UpgradeVerdict = { ok: true; cost: number; to: number } | { ok: false; reason: string };

export function canUpgradeHQ(level: number, snap: HQSnapshot, cash: number): UpgradeVerdict {
  const p = hqProgress(level, snap, cash);
  if (!p.next) return { ok: false, reason: 'Your HQ is already at the top level' };
  const missing = p.requirements.find(r => !r.met);
  if (missing) return { ok: false, reason: 'Finish every requirement first' };
  if (!p.affordable) return { ok: false, reason: 'Not enough cash' };
  return { ok: true, cost: p.next.cost, to: p.next.level };
}

/**
 * Highest level whose requirements a save already meets (cash ignored).
 * Used ONCE by the save migration so a veteran opens at the level their empire
 * has earned instead of being sent back to the street office.
 */
export function earnedHQLevel(snap: HQSnapshot): number {
  let level = 1;
  for (const def of HQ_LEVELS.slice(1)) {
    if (!def.requirements.every(r => requirementStatus(r, snap).met)) break;
    level = def.level;
  }
  return level;
}
