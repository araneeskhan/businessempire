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
  image?: any;
  rarity: HeroRarity;
  description: string;
  /** Stats at Level 1, Star 0 — see heroStatsAt() for how they grow. */
  baseAttack: number;
  baseDefense: number;
  baseHealth: number;
}

export const HERO_IMAGES: Record<string, any> = {
  twotime:   require('../../assets/images/heroes/hero_twotime.jpg'),
  okafor:    require('../../assets/images/heroes/hero_okafor.jpg'),
  volkov:    require('../../assets/images/heroes/hero_volkov.jpg'),
  wraith:    require('../../assets/images/heroes/hero_wraith.jpg'),
  ironmarta: require('../../assets/images/heroes/hero_ironmarta.jpg'),
  vega:      require('../../assets/images/heroes/hero_vega.jpg'),
  colossus:  require('../../assets/images/heroes/hero_colossus.jpg'),
  whisper:   require('../../assets/images/heroes/hero_whisper.jpg'),
};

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
    icon: 'troopEnforcer', image: HERO_IMAGES.twotime, rarity: 'rare',
    description: 'Started as muscle, now the guy every crew wants running point.',
    baseAttack: 16, baseDefense: 12, baseHealth: 130,
  },
  {
    id: 'okafor', name: 'Ren Okafor', title: 'Quartermaster',
    icon: 'box', image: HERO_IMAGES.okafor, rarity: 'rare',
    description: 'Nobody asks where the kit comes from. Nobody wants to know.',
    baseAttack: 11, baseDefense: 17, baseHealth: 150,
  },
  {
    id: 'volkov', name: 'Dana Volkov', title: 'Field Medic',
    icon: 'pill', image: HERO_IMAGES.volkov, rarity: 'rare',
    description: 'Patched up more bullet wounds than most hospitals see in a year.',
    baseAttack: 10, baseDefense: 13, baseHealth: 180,
  },
  // ── Epic ─────────────────────────────────────────────────────────────────
  {
    id: 'wraith', name: 'The Wraith', title: 'Ghost Operative',
    icon: 'stealth', image: HERO_IMAGES.wraith, rarity: 'epic',
    description: "Nobody's seen her face. Everybody's seen her work.",
    baseAttack: 30, baseDefense: 16, baseHealth: 190,
  },
  {
    id: 'ironmarta', name: 'Iron Marta Kessler', title: 'Convoy Commander',
    icon: 'resilience', image: HERO_IMAGES.ironmarta, rarity: 'epic',
    description: 'Never lost a shipment. Never lost a fight, either.',
    baseAttack: 18, baseDefense: 30, baseHealth: 260,
  },
  {
    id: 'vega', name: 'Vega Castellano', title: 'Cartel Fixer',
    icon: 'crosshair', image: HERO_IMAGES.vega, rarity: 'epic',
    description: 'One phone call and the problem stops being a problem.',
    baseAttack: 24, baseDefense: 22, baseHealth: 230,
  },
  // ── Legendary ────────────────────────────────────────────────────────────
  {
    id: 'colossus', name: 'Colossus', title: 'The Wall',
    icon: 'swords', image: HERO_IMAGES.colossus, rarity: 'legendary',
    description: "Real name's classified. What he does to the opposition isn't.",
    baseAttack: 32, baseDefense: 46, baseHealth: 460,
  },
  {
    id: 'whisper', name: 'Whisper', title: "The Don's Strategist",
    icon: 'crown', image: HERO_IMAGES.whisper, rarity: 'legendary',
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
//
// ⚠️ PRICED AGAINST THE PROPERTY LADDER, not against nothing.
//
// These shipped at 80K / 350K / 1.5M with 1.30 growth, which put the total cost
// of maxing a LEGENDARY hero 1→20 at ~$726M. For scale, on the same economy a
// Casino manager is $2B, an Airport is $250M and the ladder tops out at a $30T
// Tech Megacorp — so the game's single largest combat multiplier (up to +75%
// attack AND defense AND health, army-wide, at home and marching) cost less
// than one mid-tier property manager. Player report: "leveling up heros level
// is cheap … it should be expensive".
//
// Re-anchored so maxing one hero is a genuine late-game project, in the band the
// top property tiers occupy rather than three tiers below them:
//
//   rare      1→20  ~$7.5B    (a couple of Space Stations)
//   epic      1→20  ~$44.7B   (a Megayacht Fleet)
//   legendary 1→20  ~$223.7B  (most of a Private Island)
//
// Growth went 1.30 → 1.40 as well as the base, deliberately. Raising only the
// base shifts the whole curve up and leaves the LAST levels — the ones that
// actually reach the +75% cap — as cheap relative to the first as they were.
// The exponent is what makes level 19 feel different from level 2.
//
// The free pull is what keeps this from gating the system shut early: a new
// Army player collects for free on a cooldown, and cash only ever ACCELERATES.
// ─────────────────────────────────────────────────────────────────────────────
export const HERO_LEVEL_BASE_COST: Record<HeroRarity, number> = {
  rare: 5_000_000, epic: 30_000_000, legendary: 150_000_000,
};
export const HERO_LEVEL_COST_GROWTH = 1.40;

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

export function heroVeterancy(xp: number): number {
  return Number.isFinite(xp) ? Math.min(0.25, Math.floor(Math.max(0, xp) / 100) * 0.01) : 0;
}

function activeStatTotal(
  activeHeroIds: string[],
  owned: Record<string, HeroOwned>,
  pick: (s: HeroStats) => number,
  xp: Record<string, number> = {},
): number {
  let total = 0;
  for (const id of activeHeroIds) {
    const def = HERO_BY_ID[id];
    const o = owned[id];
    if (!def || !o) continue;
    total += pick(heroStatsAt(def, o.level, o.star)) * (1 + heroVeterancy(xp[id] ?? 0));
  }
  return total;
}

export function heroAttackBonus(activeHeroIds: string[], owned: Record<string, HeroOwned>, xp: Record<string, number> = {}): number {
  return Math.min(HERO_BONUS_CAP, activeStatTotal(activeHeroIds, owned, s => s.attack, xp) / HERO_ATTACK_BASELINE);
}

export function heroDefenseBonus(activeHeroIds: string[], owned: Record<string, HeroOwned>, xp: Record<string, number> = {}): number {
  return Math.min(HERO_BONUS_CAP, activeStatTotal(activeHeroIds, owned, s => s.defense, xp) / HERO_DEFENSE_BASELINE);
}

export function heroHealthBonus(activeHeroIds: string[], owned: Record<string, HeroOwned>, xp: Record<string, number> = {}): number {
  return Math.min(HERO_BONUS_CAP, activeStatTotal(activeHeroIds, owned, s => s.health, xp) / HERO_HEALTH_BASELINE);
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

/**
 * ⚠️ Priced off the SHARD MATH, not off one pull.
 *
 * A pull is 3 shards of ONE rolled hero and it takes 10 shards of a SPECIFIC
 * hero to recruit them, so the number that matters is the expected cash to land
 * a given hero — not the sticker price. At the old 1.5M/6M that was:
 *
 *   standard → a specific rare        ~$26M
 *   premium  → a specific legendary   ~$160M
 *
 * i.e. an entire legendary chase cost two thirds of a single Airport. Now:
 *
 *   standard → a specific rare        ~$857M
 *   premium  → a specific legendary   ~$10.7B
 *
 * ⚠️ Premium is NOT the cheap way to farm rares, and that is intentional, not a
 * misprice: its 15% rare weight splits across three rares (5% each) while its
 * 30% legendary weight splits across two (15% each), so a specific rare is
 * genuinely rarer in premium than a specific legendary is. Standard is the pool
 * for rares. `poolOdds` publishes the weights, so this is visible before paying.
 */
export const RECRUIT_COST: Record<RecruitPool, number> = {
  standard: 50_000_000, premium: 400_000_000,
};

export const RECRUIT_FREE_INTERVAL_SEC: Record<RecruitPool, number> = {
  standard: 3 * 3600, premium: 20 * 3600,
};

const POOL_WEIGHTS: Record<RecruitPool, Record<HeroRarity, number>> = {
  standard: { rare: 70, epic: 27, legendary: 3 },
  premium:  { rare: 15, epic: 55, legendary: 30 },
};

/**
 * Published odds, as fractions summing to 1.
 *
 * The pools were described on screen as "weighted toward Epic & Legendary",
 * which is a vibe, not a number — and it is the single number that decides
 * whether a 6M pull is worth making. Derived from POOL_WEIGHTS rather than
 * authored beside it, so a balance change can never leave the displayed odds
 * behind (the identical failure mode `STAT_MAX` exists to prevent on the
 * Barracks recruit cards).
 */
export function poolOdds(pool: RecruitPool): Record<HeroRarity, number> {
  const w = POOL_WEIGHTS[pool];
  const total = w.rare + w.epic + w.legendary;
  return {
    rare: w.rare / total,
    epic: w.epic / total,
    legendary: w.legendary / total,
  };
}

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
