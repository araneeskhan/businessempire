// ─────────────────────────────────────────────────────────────────────────────
// HEROES — collectible commanders that buff the whole army.
//
// Shard-and-star progression, same shape as the reference gacha games this was
// requested from: pull for shards → 10 shards of the same hero recruits them at
// Star 0 (level cap 5) → more shards of that hero evolve the star, raising the
// cap (Star 1 → 10, Star 2 → 15, Star 3/max → 20). Levelling itself only costs
// money — the shard grind is the gate, not a second currency on top of it.
//
// Heroes do NOT fight as their own unit in resolveBattle (combat.ts stays pure
// and untouched). Instead, up to MAX_ACTIVE_HEROES "active" heroes have their
// Attack/Defense/Health stats converted into army-wide percentage bonuses —
// see heroAttackBonus/heroDefenseBonus/heroHealthBonus below, consumed by
// armySlice.ownSideMods() alongside the military-research bonuses they stack
// with. Zero store imports here, same discipline as troops.ts and combat.ts.
// ─────────────────────────────────────────────────────────────────────────────
import type { MaterialName } from '../theme/skin';
import type { IconName } from '../theme/icons';

export type HeroRarity = 'rare' | 'epic' | 'legendary';

export interface HeroDef {
  id: string;
  name: string;
  title: string;
  icon: IconName;
  rarity: HeroRarity;
  description: string;
  /** Stats at Level 1, Star 0 — see heroStatsAt() for how they grow. */
  baseAttack: number;
  baseDefense: number;
  baseHealth: number;
}

export const RARITY_MATERIAL: Record<HeroRarity, MaterialName> = {
  rare: 'slate', epic: 'purple', legendary: 'gold',
};

export const RARITY_LABEL: Record<HeroRarity, string> = {
  rare: 'Rare', epic: 'Epic', legendary: 'Legendary',
};

export const HERO_CATALOG: HeroDef[] = [
  // ── Rare ─────────────────────────────────────────────────────────────────
  {
    id: 'twotime', name: "Nico “Two-Time” Ruiz", title: 'Street Boss',
    icon: 'troopEnforcer', rarity: 'rare',
    description: 'Started as muscle, now the guy every crew wants running point.',
    baseAttack: 16, baseDefense: 12, baseHealth: 130,
  },
  {
    id: 'okafor', name: 'Ren Okafor', title: 'Quartermaster',
    icon: 'box', rarity: 'rare',
    description: 'Nobody asks where the kit comes from. Nobody wants to know.',
    baseAttack: 11, baseDefense: 17, baseHealth: 150,
  },
  {
    id: 'volkov', name: 'Dana Volkov', title: 'Field Medic',
    icon: 'pill', rarity: 'rare',
    description: 'Patched up more bullet wounds than most hospitals see in a year.',
    baseAttack: 10, baseDefense: 13, baseHealth: 180,
  },
  // ── Epic ─────────────────────────────────────────────────────────────────
  {
    id: 'wraith', name: 'The Wraith', title: 'Ghost Operative',
    icon: 'stealth', rarity: 'epic',
    description: "Nobody's seen her face. Everybody's seen her work.",
    baseAttack: 30, baseDefense: 16, baseHealth: 190,
  },
  {
    id: 'ironmarta', name: 'Iron Marta Kessler', title: 'Convoy Commander',
    icon: 'resilience', rarity: 'epic',
    description: 'Never lost a shipment. Never lost a fight, either.',
    baseAttack: 18, baseDefense: 30, baseHealth: 260,
  },
  {
    id: 'vega', name: 'Vega Castellano', title: 'Cartel Fixer',
    icon: 'crosshair', rarity: 'epic',
    description: 'One phone call and the problem stops being a problem.',
    baseAttack: 24, baseDefense: 22, baseHealth: 230,
  },
  // ── Legendary ────────────────────────────────────────────────────────────
  {
    id: 'colossus', name: 'Colossus', title: 'The Wall',
    icon: 'swords', rarity: 'legendary',
    description: "Real name's classified. What he does to the opposition isn't.",
    baseAttack: 32, baseDefense: 46, baseHealth: 460,
  },
  {
    id: 'whisper', name: 'Whisper', title: "The Don's Strategist",
    icon: 'crown', rarity: 'legendary',
    description: 'Every empire needs someone who sees six moves ahead. This is her.',
    baseAttack: 48, baseDefense: 30, baseHealth: 360,
  },
];

export const HERO_BY_ID: Record<string, HeroDef> = HERO_CATALOG.reduce(
  (acc, def) => { acc[def.id] = def; return acc; },
  {} as Record<string, HeroDef>,
);

// ─────────────────────────────────────────────────────────────────────────────
// STARS & LEVELS
// ─────────────────────────────────────────────────────────────────────────────
export const MAX_STAR = 3;
/** Level cap at Star 0/1/2/3 — recruiting lands at Star 0, capped at 5. */
export const LEVEL_CAP_BY_STAR = [5, 10, 15, 20];
export const MAX_HERO_LEVEL = LEVEL_CAP_BY_STAR[MAX_STAR];

/** Shards of the SAME hero needed to recruit them in the first place. */
export const RECRUIT_SHARD_COST = 10;
/** Shards needed to evolve FROM star index N to N+1 — index 0 = Star 0→1. */
export const EVOLVE_SHARD_COST = [20, 40, 80];

function clampStar(star: number): number {
  return Math.max(0, Math.min(MAX_STAR, Math.floor(star)));
}

export function levelCapForStar(star: number): number {
  return LEVEL_CAP_BY_STAR[clampStar(star)];
}

export interface HeroOwned {
  level: number;
  star: number;
}

export interface HeroStats {
  attack: number;
  defense: number;
  health: number;
}

/**
 * Stats at a given level/star. Star gives a flat +25% per tier (it raises the
 * ceiling, so it earns a real jump of its own); level gives +15% per level on
 * top of that, unbounded within whatever the current star allows.
 */
export function heroStatsAt(def: HeroDef, level: number, star: number): HeroStats {
  const starMult = 1 + clampStar(star) * 0.25;
  const lvl = Math.max(1, Math.floor(level));
  const levelMult = 1 + (lvl - 1) * 0.15;
  return {
    attack:  Math.round(def.baseAttack  * starMult * levelMult),
    defense: Math.round(def.baseDefense * starMult * levelMult),
    health:  Math.round(def.baseHealth  * starMult * levelMult),
  };
}

/** Single "power" figure for display — same relative weights as unitPower() in troops.ts. */
export function heroPowerOf(stats: HeroStats): number {
  return Math.round(stats.attack * 2 + stats.defense * 1.5 + stats.health * 0.5);
}

// ─────────────────────────────────────────────────────────────────────────────
// LEVELLING ECONOMY — money only. The shard grind is the real gate.
// ─────────────────────────────────────────────────────────────────────────────
export const HERO_LEVEL_BASE_COST: Record<HeroRarity, number> = {
  rare: 80_000, epic: 350_000, legendary: 1_500_000,
};
export const HERO_LEVEL_COST_GROWTH = 1.30;

/** Cash for the single next level, given levels already completed. */
export function heroLevelUpCost(rarity: HeroRarity, fromLevel: number): number {
  return Math.round(HERO_LEVEL_BASE_COST[rarity] * Math.pow(HERO_LEVEL_COST_GROWTH, Math.max(1, fromLevel) - 1));
}

/** Cash to go from `fromLevel` to `toLevel` in one purchase. */
export function heroLevelUpCostRange(rarity: HeroRarity, fromLevel: number, toLevel: number): number {
  let total = 0;
  for (let l = fromLevel; l < toLevel; l++) total += heroLevelUpCost(rarity, l);
  return total;
}

// ─────────────────────────────────────────────────────────────────────────────
// ACTIVE ROSTER — equipped heroes buff the whole army, at home and marching.
// ─────────────────────────────────────────────────────────────────────────────
/** Fixed for now — a bigger roster is a natural future research/facility hook. */
export const MAX_ACTIVE_HEROES = 3;

/**
 * Baselines the active roster's summed stat is divided by to get a percentage
 * bonus. Health's baseline is 10× the others because hero health numbers run
 * roughly 10× hero attack/defense numbers (matching the stat ratios authored
 * on HERO_CATALOG) — this keeps all three bonuses landing in the same rough
 * percentage range for an equally-invested roster instead of one dwarfing the
 * others just because its raw numbers are bigger.
 */
export const HERO_ATTACK_BASELINE = 1_800;
export const HERO_DEFENSE_BASELINE = 1_800;
export const HERO_HEALTH_BASELINE = 18_000;
/** Safety ceiling — should rarely bind given the baselines above, but a
 *  percentage bonus that keeps climbing forever is a bug waiting to happen. */
export const HERO_BONUS_CAP = 0.75;

function activeStatTotal(
  activeHeroIds: string[],
  owned: Record<string, HeroOwned>,
  pick: (s: HeroStats) => number,
): number {
  let total = 0;
  for (const id of activeHeroIds) {
    const def = HERO_BY_ID[id];
    const o = owned[id];
    if (!def || !o) continue;
    total += pick(heroStatsAt(def, o.level, o.star));
  }
  return total;
}

export function heroAttackBonus(activeHeroIds: string[], owned: Record<string, HeroOwned>): number {
  return Math.min(HERO_BONUS_CAP, activeStatTotal(activeHeroIds, owned, s => s.attack) / HERO_ATTACK_BASELINE);
}

export function heroDefenseBonus(activeHeroIds: string[], owned: Record<string, HeroOwned>): number {
  return Math.min(HERO_BONUS_CAP, activeStatTotal(activeHeroIds, owned, s => s.defense) / HERO_DEFENSE_BASELINE);
}

export function heroHealthBonus(activeHeroIds: string[], owned: Record<string, HeroOwned>): number {
  return Math.min(HERO_BONUS_CAP, activeStatTotal(activeHeroIds, owned, s => s.health) / HERO_HEALTH_BASELINE);
}

// ─────────────────────────────────────────────────────────────────────────────
// RECRUITMENT — the only source of shards. Two pools, weighted toward rarer
// heroes in the premium pool, each with its own free-pull cooldown and a paid
// price in money (this game's only truly universal currency).
// ─────────────────────────────────────────────────────────────────────────────
export type RecruitPool = 'standard' | 'premium';

export const POOL_LABEL: Record<RecruitPool, string> = {
  standard: 'Standard Recruitment', premium: 'Premium Recruitment',
};

export const SHARDS_PER_PULL = 3;

export const RECRUIT_COST: Record<RecruitPool, number> = {
  standard: 1_500_000, premium: 6_000_000,
};

export const RECRUIT_FREE_INTERVAL_SEC: Record<RecruitPool, number> = {
  standard: 3 * 3600, premium: 20 * 3600,
};

const POOL_WEIGHTS: Record<RecruitPool, Record<HeroRarity, number>> = {
  standard: { rare: 70, epic: 27, legendary: 3 },
  premium:  { rare: 15, epic: 55, legendary: 30 },
};

/**
 * Rolls one hero id from a pool. Weight is spread evenly across every hero of
 * a rarity, so POOL_WEIGHTS' numbers describe the rarity's TOTAL share (e.g.
 * standard's 3 legendary-tier heroes never crowd out its 3 rares) regardless
 * of how many heroes exist at each tier.
 */
export function rollHeroId(pool: RecruitPool, rng: () => number = Math.random): string {
  const weights = POOL_WEIGHTS[pool];
  const countByRarity: Record<HeroRarity, number> = { rare: 0, epic: 0, legendary: 0 };
  for (const h of HERO_CATALOG) countByRarity[h.rarity]++;

  const table = HERO_CATALOG.map(h => ({
    id: h.id,
    weight: weights[h.rarity] / Math.max(1, countByRarity[h.rarity]),
  }));
  const total = table.reduce((sum, t) => sum + t.weight, 0);

  let r = rng() * total;
  for (const t of table) {
    r -= t.weight;
    if (r <= 0) return t.id;
  }
  return table[table.length - 1].id;
}
