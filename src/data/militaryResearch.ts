// ─────────────────────────────────────────────────────────────────────────────
// MILITARY RESEARCH — the slow half of army progression.
//
// Costs money, supplies AND real time, and unlike the lab projects in
// RESEARCH_CATALOG it has NO LEVEL CAP: each level costs more and takes longer
// than the last, so it stays a sink forever. That is the piece a one-shot
// boolean research node cannot express, which is why this is its own system.
//
// One project runs at a time (`activeMilitaryResearch` in armySlice) — the
// scarcity is what makes choosing between attack and logistics an actual
// decision rather than a shopping list.
//
// Facilities (facilities.ts) are the instant, money-only counterpart: they set
// the hard structural limits, research multiplies on top of them.
// ─────────────────────────────────────────────────────────────────────────────
import type { MaterialName } from '../theme/skin';
import type { IconName } from '../theme/icons';

export type ResearchTarget =
  // Troop combat stats
  | 'attack' | 'health' | 'defense' | 'range'
  // Barracks-side
  | 'trainSpeed' | 'trainCapacity'
  // Hospital-side
  | 'reviveSpeed' | 'reviveCapacity' | 'survival' | 'evacChance'
  // Logistics & intelligence
  | 'supplies' | 'upkeep' | 'marchSpeed' | 'tradecraft';

export type ResearchBranch = 'combat' | 'logistics' | 'medical';

/**
 * How a node's effect grows with level.
 *
 *   'linear'     — effect = perLevel × level. Unbounded. Correct for anything
 *                  ADDITIVE (+2.5% attack, +2 beds): the cost curve is what
 *                  holds it back, and a stat that keeps climbing is the point.
 *
 *   'asymptotic' — effect = cap × (1 − e^(−K × level)). Approaches `cap` but
 *                  never reaches it. MANDATORY for anything that REDUCES a
 *                  quantity (training time, upkeep, treatment time).
 *
 * ⚠️ Do NOT "simplify" an asymptotic reducer back to linear. A naive
 * `1 − 0.03 × level` reaches zero training time at level 34 — free instant
 * armies, game over. The exponential form cannot reach zero at any finite
 * level, which is a structural guarantee rather than a clamp someone can
 * later delete without noticing.
 *
 *   'table'      — effect = table[level], an explicit lookup. For a node whose
 *                  levels are a handful of hand-picked absolute values (not a
 *                  formula) rather than a growing delta — e.g. the max-batch
 *                  node's 20→50→100→200→300. Always paired with `maxLevel`
 *                  (table.length − 1), since there is nothing to compute past
 *                  the table's last entry.
 */
export type CurveKind = 'linear' | 'asymptotic' | 'table';

/** Shapes every asymptotic curve. Lower = slower approach to the cap. */
export const ASYMPTOTE_K = 0.08;

export interface MilitaryResearchDef {
  id: string;
  name: string;
  icon: IconName;
  description: string;
  target: ResearchTarget;
  material: MaterialName;
  branch: ResearchBranch;

  curve: CurveKind;
  /** 'linear' only — effect added per level. Ignored otherwise. */
  perLevel: number;
  /** 'asymptotic' only — the ceiling the effect approaches. Ignored otherwise. */
  cap: number;
  /** 'table' only — table[level] is the absolute effect at that level. */
  table?: number[];
  /** Hard ceiling on level, for a 'table' node (table.length − 1). Every other
   *  node is unbounded — this is the exception, not a general-purpose field. */
  maxLevel?: number;
  display: 'percent' | 'flat';

  baseCost: number;
  baseSupplies: number;
  baseDurationSec: number;
}

/**
 * Duration never runs away past this, however many levels deep you go — a full
 * day, so the single most expensive nodes (the ones that most deserve to feel
 * like a real commitment) top out there rather than climbing forever.
 */
export const MAX_RESEARCH_SEC = 24 * 3600;

/** Cost/duration growth per level — see researchCost / researchDuration. */
export const RESEARCH_COST_GROWTH     = 1.32;
export const RESEARCH_SUPPLIES_GROWTH = 1.25;
/**
 * Steep enough that a node's OWN duration climbs from its base (1–8h,
 * depending on the node's impact) toward the 24h ceiling within single-digit
 * levels — research is meant to be a real time commitment at every tier, not
 * just a late-game one.
 */
export const RESEARCH_TIME_GROWTH     = 1.4;

/** Barracks level each branch opens at — the buildings interlock on purpose. */
export const BRANCH_GATE: Record<ResearchBranch, number> = {
  combat: 1,
  logistics: 4,
  medical: 6,
};

export const MILITARY_RESEARCH: MilitaryResearchDef[] = [
  // ── Combat ───────────────────────────────────────────────────────────────
  {
    id: 'weapon_calibration',
    name: 'Weapon Calibration',
    icon: 'strength',
    description: 'Tighter tolerances and live-fire zeroing. Every unit hits harder.',
    target: 'attack', material: 'red', branch: 'combat',
    curve: 'linear', perLevel: 0.025, cap: 0, display: 'percent',
    baseCost: 250_000, baseSupplies: 120, baseDurationSec: 3600,
  },
  {
    id: 'ballistic_vests',
    name: 'Ballistic Vests',
    icon: 'resilience',
    description: 'Plate carriers issued down to the squad. Troops take more punishment.',
    target: 'health', material: 'green', branch: 'combat',
    curve: 'linear', perLevel: 0.025, cap: 0, display: 'percent',
    baseCost: 260_000, baseSupplies: 130, baseDurationSec: 3600,
  },
  {
    id: 'entrenchment',
    name: 'Entrenchment',
    icon: 'landmark',
    description: 'Hardened positions and dug-in firing lines. Harder to dislodge.',
    target: 'defense', material: 'indigo', branch: 'combat',
    curve: 'linear', perLevel: 0.020, cap: 0, display: 'percent',
    baseCost: 280_000, baseSupplies: 140, baseDurationSec: 3600,
  },
  {
    id: 'marksmanship',
    name: 'Marksmanship',
    icon: 'crosshair',
    description: 'Longer effective reach — your volley lands before theirs does.',
    target: 'range', material: 'teal', branch: 'combat',
    curve: 'linear', perLevel: 0.025, cap: 0, display: 'percent',
    baseCost: 270_000, baseSupplies: 130, baseDurationSec: 3600,
  },
  {
    id: 'forced_march',
    name: 'Forced March',
    icon: 'agility',
    description: 'Punishing march discipline. Cuts the time an army spends on the road.',
    target: 'marchSpeed', material: 'orange', branch: 'combat',
    curve: 'asymptotic', perLevel: 0, cap: 0.45, display: 'percent',
    baseCost: 240_000, baseSupplies: 110, baseDurationSec: 7200,
  },

  // ── Logistics ────────────────────────────────────────────────────────────
  {
    id: 'drill_instructors',
    name: 'Drill Instructors',
    icon: 'timer',
    description: 'Compressed curriculum, round-the-clock cadre. Recruits are ready sooner.',
    target: 'trainSpeed', material: 'gold', branch: 'logistics',
    curve: 'asymptotic', perLevel: 0, cap: 0.60, display: 'percent',
    baseCost: 400_000, baseSupplies: 180, baseDurationSec: 14400,
  },
  {
    id: 'ration_efficiency',
    name: 'Ration Efficiency',
    icon: 'box',
    description: 'Less waste in the supply chain. Every troop eats less to stay fielded.',
    target: 'upkeep', material: 'gold', branch: 'logistics',
    curve: 'asymptotic', perLevel: 0, cap: 0.50, display: 'percent',
    baseCost: 380_000, baseSupplies: 200, baseDurationSec: 7200,
  },
  {
    id: 'max_batch_training',
    name: 'Mass Training Doctrine',
    icon: 'card',
    description: 'Parallel drill lines and mass-production kit. Train far more at once.',
    target: 'trainCapacity', material: 'slate', branch: 'logistics',
    // An explicit 5-entry table (levels 0–4), not a formula — these are four
    // hand-picked jumps (20→50→100→200→300), not a growing delta. maxLevel
    // stops the store selling a 6th level nothing would read.
    curve: 'table', perLevel: 0, cap: 0, table: [20, 50, 100, 200, 300], maxLevel: 4,
    display: 'flat',
    baseCost: 600_000, baseSupplies: 260, baseDurationSec: 28_800,
  },
  {
    id: 'quartermaster',
    name: 'Quartermaster Corps',
    icon: 'warehouse',
    description: 'Dedicated logistics officers. Your empire yields more supplies per second.',
    target: 'supplies', material: 'gold', branch: 'logistics',
    curve: 'linear', perLevel: 0.05, cap: 0, display: 'percent',
    baseCost: 350_000, baseSupplies: 160, baseDurationSec: 10800,
  },
  {
    id: 'spy_tradecraft',
    name: 'Spy Tradecraft',
    icon: 'stealth',
    description: 'Dead drops, legends, clean exfiltration. Better intel, fewer operatives burned.',
    target: 'tradecraft', material: 'purple', branch: 'logistics',
    curve: 'linear', perLevel: 0.10, cap: 0, display: 'percent',
    baseCost: 500_000, baseSupplies: 150, baseDurationSec: 10800,
  },

  // ── Medical ──────────────────────────────────────────────────────────────
  {
    id: 'triage_protocols',
    name: 'Triage Protocols',
    icon: 'list',
    description: 'Ruthless prioritisation at the casualty collection point. More of the fallen live.',
    target: 'survival', material: 'green', branch: 'medical',
    curve: 'asymptotic', perLevel: 0, cap: 0.30, display: 'percent',
    baseCost: 320_000, baseSupplies: 170, baseDurationSec: 10800,
  },
  {
    id: 'field_surgery',
    name: 'Field Surgery',
    icon: 'hourglass',
    description: 'Operating theatres at the front. The wounded are back on duty far sooner.',
    target: 'reviveSpeed', material: 'teal', branch: 'medical',
    curve: 'asymptotic', perLevel: 0, cap: 0.60, display: 'percent',
    baseCost: 340_000, baseSupplies: 180, baseDurationSec: 14400,
  },
  {
    id: 'blood_bank',
    name: 'Blood Bank',
    icon: 'pill',
    description: 'Deep cold storage and a donor register. Two more beds, every level, forever.',
    target: 'reviveCapacity', material: 'red', branch: 'medical',
    curve: 'linear', perLevel: 2, cap: 0, display: 'flat',
    baseCost: 380_000, baseSupplies: 200, baseDurationSec: 7200,
  },
  {
    id: 'rapid_evac',
    name: 'Rapid Evac',
    icon: 'plane',
    description: 'Casualties flown out to whoever has a bed. Some survive a full ward.',
    target: 'evacChance', material: 'orange', branch: 'medical',
    curve: 'asymptotic', perLevel: 0, cap: 0.40, display: 'percent',
    baseCost: 420_000, baseSupplies: 210, baseDurationSec: 10800,
  },
];

export const RESEARCH_BY_ID: Record<string, MilitaryResearchDef> =
  MILITARY_RESEARCH.reduce((acc, d) => { acc[d.id] = d; return acc; }, {} as Record<string, MilitaryResearchDef>);

export const BRANCH_LABEL: Record<ResearchBranch, string> = {
  combat:    'Combat Doctrine',
  logistics: 'Logistics & Intelligence',
  medical:   'Medical Corps',
};

export const BRANCH_BLURB: Record<ResearchBranch, string> = {
  combat:    'Multiplies the stats that decide a battle',
  logistics: 'Recruit faster, hold more, and eat less',
  medical:   'Get the wounded back on their feet',
};

// ─────────────────────────────────────────────────────────────────────────────
// CURVES
// ─────────────────────────────────────────────────────────────────────────────

/** Unbounded additive growth. Held in check by the cost curve, not by a clamp. */
export function linearEffect(perLevel: number, level: number): number {
  return perLevel * Math.max(0, level);
}

/**
 * Bounded growth that approaches `cap`.
 *
 * At K = 0.08 a node is roughly half-way to its cap by level 9, 80% by level 20,
 * and 95% by level 37 — steep enough that early levels feel worth buying, flat
 * enough that level 200 is still a (small) improvement rather than a no-op. The
 * clamped-linear alternative this replaced went completely dead past its clamp:
 * every level beyond it cost more and did literally nothing.
 *
 * ⚠️ In exact arithmetic this never reaches `cap`. In float64 it does: once
 * `K × level > ~36.7`, `exp(-x)` falls below machine epsilon and `1 - exp(-x)`
 * rounds to exactly 1 — around level 460. So the safety property this function
 * provides is `effect <= cap`, NOT `effect < cap`.
 *
 * That is why REDUCER_CAP_MAX exists and is enforced by test: what actually
 * protects the game is every reducing cap being < 1, so `1 - effect` stays
 * strictly positive no matter how deep the level goes. Do not rely on the
 * strict inequality; rely on the cap.
 */
export function asymptoticEffect(cap: number, level: number): number {
  return cap * (1 - Math.exp(-ASYMPTOTE_K * Math.max(0, level)));
}

/**
 * Hard ceiling on any cap belonging to a REDUCING target (training time, upkeep,
 * march time, treatment time). A cap of 1.0 would let a fully-researched node
 * zero the quantity out once float64 saturates. Anything below 1 cannot.
 */
export const REDUCER_CAP_MAX = 0.95;

/** Targets whose effect is SUBTRACTED from a multiplier rather than added. */
export const REDUCING_TARGETS: ReadonlySet<ResearchTarget> = new Set<ResearchTarget>([
  'trainSpeed', 'reviveSpeed', 'upkeep', 'marchSpeed',
]);

/** table[level], clamped into range — level 0 is always the base/no-research value. */
export function tableEffect(table: number[], level: number): number {
  const i = Math.max(0, Math.min(table.length - 1, Math.floor(level)));
  return table[i];
}

/** Total effect at a given level, dispatched on the node's curve. */
export function researchEffect(def: MilitaryResearchDef, level: number): number {
  switch (def.curve) {
    case 'linear':     return linearEffect(def.perLevel, level);
    case 'asymptotic': return asymptoticEffect(def.cap, level);
    case 'table':      return tableEffect(def.table ?? [0], level);
    default: {
      const _never: never = def.curve;
      return _never;
    }
  }
}

/** Effect gained by buying exactly the next level — what the UI previews. */
export function researchEffectDelta(def: MilitaryResearchDef, currentLevel: number): number {
  return researchEffect(def, currentLevel + 1) - researchEffect(def, currentLevel);
}

// ─────────────────────────────────────────────────────────────────────────────
// COSTS
// ─────────────────────────────────────────────────────────────────────────────

/** Cash for the NEXT level, given levels already completed. */
export function researchCost(def: MilitaryResearchDef, currentLevel: number): number {
  return Math.round(def.baseCost * Math.pow(RESEARCH_COST_GROWTH, Math.max(0, currentLevel)));
}

/** Supplies for the NEXT level. */
export function researchSupplies(def: MilitaryResearchDef, currentLevel: number): number {
  return Math.round(def.baseSupplies * Math.pow(RESEARCH_SUPPLIES_GROWTH, Math.max(0, currentLevel)));
}

/** Real seconds the NEXT level takes, capped so late levels stay startable. */
export function researchDuration(def: MilitaryResearchDef, currentLevel: number): number {
  const raw = def.baseDurationSec * Math.pow(RESEARCH_TIME_GROWTH, Math.max(0, currentLevel));
  return Math.round(Math.min(MAX_RESEARCH_SEC, raw));
}

/**
 * Summed effect of every project pointed at one target.
 *
 * Correct for every additive (linear/asymptotic) target. `trainCapacity` is
 * the one exception — `max_batch_training` is a 'table' node reporting an
 * ABSOLUTE value, not a delta, and happens to be the target's only
 * contributor, so "summing" one term is harmless today. If a second node ever
 * targets `trainCapacity`, this stops being correct and `effectiveMaxBatch`
 * below needs to change from `researchTargetTotal` to reading
 * `max_batch_training` by id directly.
 */
export function researchTargetTotal(
  levels: Record<string, number>,
  target: ResearchTarget,
): number {
  return MILITARY_RESEARCH.reduce((sum, def) => (
    def.target === target ? sum + researchEffect(def, levels[def.id] ?? 0) : sum
  ), 0);
}

/**
 * The per-batch training ceiling actually in effect — the higher of the
 * barracks tier's own value and whatever Mass Training Doctrine has reached.
 * Never additive: a level-2 research result (100) sitting next to an L6
 * barracks (245) should not add up to 345, it should just be 245 — research
 * is an EARLY-GAME OVERRIDE, not a permanent bonus on top of a maxed barracks.
 */
export function effectiveMaxBatch(barracksTierBatch: number, levels: Record<string, number>): number {
  return Math.max(barracksTierBatch, researchTargetTotal(levels, 'trainCapacity'));
}
