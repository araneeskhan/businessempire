// ─────────────────────────────────────────────────────────────────────────────
// COMBAT RESOLUTION — pure, deterministic, store-free.
//
// Deliberately imports nothing but troop data: no zustand, no Date.now(), no
// Math.random() except as an injectable default. Three reasons:
//
//   1. It's unit-testable (see combat.test.ts). A damage-allocation or rounding
//      bug here would be silently wrong in a way tsc can never catch — the
//      battle would just resolve incorrectly, forever.
//   2. Balance lives in data (troops.ts COUNTER_MATRIX) and in the constants at
//      the top of this file, not scattered through branching logic.
//   3. Phase-2 server-authoritative PvP has to run this exact function inside a
//      Deno edge function. Anything it touched from the store would have to be
//      re-implemented there and would drift.
// ─────────────────────────────────────────────────────────────────────────────
import {
  COMBAT_CLASSES, COUNTER_MATRIX, TROOP_BY_ID,
  unitPower, type CombatClassId,
} from './troops';

export type ArmyComposition = Record<CombatClassId, number>;

export interface SideMods {
  attackMult: number;
  healthMult: number;
  defenseMult: number;
  speedMult: number;
  rangeMult: number;
  /** Per-class attack/defense/health multiplier — troop tiers (data/troopTiers.ts). Absent = 1. */
  classMult?: Partial<Record<CombatClassId, number>>;
}

export const NO_MODS: SideMods = {
  attackMult: 1, healthMult: 1, defenseMult: 1, speedMult: 1, rangeMult: 1,
};

export interface BattleRound {
  phase: 'volley' | 'melee';
  index: number;
  /** Units still standing on each side at the END of this round. */
  attacker: ArmyComposition;
  defender: ArmyComposition;
  /** Human-readable blow-by-blow for the Reports tab. */
  events: string[];
}

export interface BattleResult {
  outcome: 'attacker_win' | 'defender_win';
  rounds: BattleRound[];
  attackerLosses: ArmyComposition;
  defenderLosses: ArmyComposition;
  attackerSurvivors: ArmyComposition;
  defenderSurvivors: ArmyComposition;
  /** 0–1: surviving attacker power ÷ initial attacker power. Drives loot size. */
  marginOfVictory: number;
  /** Σ surviving attacker units × carryCapacity — the hard cap on loot. */
  lootCapacity: number;
}

// ── Tuning constants ────────────────────────────────────────────────────────
/** Higher = defense matters less. mitigation = 1 − def/(def + DEF_K). */
export const DEF_K = 50;
/** Evasion saturates here, so a very fast stack is never untouchable. */
export const MAX_EVADE = 0.30;
export const EVADE_K = 40;
/** Melee rounds after the volley phase. */
export const MAX_MELEE_ROUNDS = 3;
/** Per-attack damage jitter: ±this fraction. The only use of rng in a battle. */
export const DAMAGE_VARIANCE = 0.10;
/**
 * Home-ground bonus to the DEFENDER's defense stat.
 *
 * Attacking has to carry the risk, or the optimal play is to raid constantly and
 * never garrison. Activation order can't deliver that on its own: within a speed
 * tier the defender acts first, but the stack that kills you is never the stack
 * you're racing (raider→ranged→infantry→raider is a cycle, not a mirror pair), so
 * striking first buys no protection. Measured over 200 seeded mirror matches,
 * defender-first ordering alone produced an exact 50/50 split.
 *
 * So the edge is an explicit, tunable stat bonus instead of an emergent one.
 */
export const DEFENDER_HOME_DEFENSE = 1.20;

/**
 * Extra DEF for WARDENS specifically, and only when defending your own empire.
 *
 * Wardens sit outside the counter triangle (troops.ts) — they neither counter
 * nor are countered. This is what pays for that: they are the only class whose
 * value is strictly higher at home than abroad, which makes "garrison or raid?"
 * a composition question rather than a quantity one. Stacks multiplicatively
 * with DEFENDER_HOME_DEFENSE, so a defending Warden line is genuinely hard.
 */
export const WARDEN_HOME_DEFENSE = 1.30;

/**
 * Minimum `range` to fire in the pre-melee volley.
 *
 * Every class has range ≥ 1 (a rifle has *some* reach), so a bare `range > 0`
 * test would put all four classes in the volley and delete the phase's meaning.
 * The threshold is what makes Sharpshooters — and only Sharpshooters — the
 * class that shoots before contact.
 */
export const VOLLEY_RANGE_MIN = 2;

// ── Composition helpers ─────────────────────────────────────────────────────
export function emptyComposition(): ArmyComposition {
  return { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };
}

export function compositionTotal(c: ArmyComposition): number {
  return COMBAT_CLASSES.reduce((sum, id) => sum + (c[id] ?? 0), 0);
}

export function compositionPower(c: ArmyComposition): number {
  return COMBAT_CLASSES.reduce((sum, id) => sum + (c[id] ?? 0) * unitPower(TROOP_BY_ID[id]), 0);
}

export function compositionCarry(c: ArmyComposition): number {
  return COMBAT_CLASSES.reduce((sum, id) => sum + (c[id] ?? 0) * TROOP_BY_ID[id].carryCapacity, 0);
}

/** Element-wise a − b, floored at 0. */
export function subtractComposition(a: ArmyComposition, b: ArmyComposition): ArmyComposition {
  const out = emptyComposition();
  for (const id of COMBAT_CLASSES) out[id] = Math.max(0, (a[id] ?? 0) - (b[id] ?? 0));
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// SEEDED RNG
//
// Every battle must be reproducible from its id. Two things depend on it:
//   · a stored report can be replayed and will resolve identically, so the
//     blow-by-blow log is never a lie about what happened;
//   · the War Room's Monte Carlo win% is stable — re-opening the planner with
//     the same force must not show a different number each time.
//
// Math.random() gives neither. It is kept only as resolveBattle's default so
// ad-hoc calls still work.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * FNV-1a. Chosen over a naive `hash = hash * 31 + c` because that variant
 * leaves the low bits of short, similar strings ("atk_1", "atk_2") almost
 * identical — and splitmix32's first output is dominated by exactly those bits,
 * so consecutive attack ids would produce near-identical battles.
 */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * splitmix32 — a counter-based generator whose output is well-mixed from the
 * very first call, unlike a plain LCG (whose first value barely varies by seed;
 * that bug once made an entire seeded test suite pass while testing nothing).
 */
export function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    return ((z ^ (z >>> 15)) >>> 0) / 4294967296;
  };
}

/** Convenience: a deterministic generator keyed by any battle identifier. */
export function rngForBattle(battleId: string): () => number {
  return makeRng(hashSeed(battleId));
}

// ── Internal battle state ───────────────────────────────────────────────────
interface Stack {
  classId: CombatClassId;
  initialCount: number;
  /** Total HP pool for the stack. Casualties are derived from what's left. */
  hp: number;
  unitHealth: number;   // already mod-adjusted
  attack: number;       // per-unit, already mod-adjusted
  defense: number;      // already mod-adjusted
  speed: number;        // already mod-adjusted
  range: number;        // already mod-adjusted
}

function buildStacks(c: ArmyComposition, mods: SideMods, homeGround = false): Stack[] {
  const stacks: Stack[] = [];
  for (const id of COMBAT_CLASSES) {
    const count = Math.max(0, Math.floor(c[id] ?? 0));
    if (count <= 0) continue;
    const def = TROOP_BY_ID[id];
    const tierMult = mods.classMult?.[id] ?? 1;
    const unitHealth = Math.max(1, def.health * mods.healthMult * tierMult);
    const wardenBonus = homeGround && id === 'guard' ? WARDEN_HOME_DEFENSE : 1;
    stacks.push({
      classId: id,
      initialCount: count,
      hp: count * unitHealth,
      unitHealth,
      attack:  def.attack  * mods.attackMult * tierMult,
      defense: def.defense * mods.defenseMult * wardenBonus * tierMult,
      speed:   def.speed   * mods.speedMult,
      range:   def.range   * mods.rangeMult,
    });
  }
  return stacks;
}

/**
 * Units still standing. A partially-damaged unit is still a unit, so this
 * rounds UP — which also guarantees a stack with any HP left has ≥1 survivor
 * and can never "vanish" without being counted as a casualty.
 */
function aliveCount(s: Stack): number {
  if (s.hp <= 0) return 0;
  return Math.min(s.initialCount, Math.ceil(s.hp / s.unitHealth));
}

function sideAlive(stacks: Stack[]): boolean {
  return stacks.some(s => s.hp > 0);
}

function snapshot(stacks: Stack[]): ArmyComposition {
  const out = emptyComposition();
  for (const s of stacks) out[s.classId] = aliveCount(s);
  return out;
}

function evasionOf(s: Stack): number {
  return Math.min(MAX_EVADE, s.speed / (s.speed + EVADE_K));
}

function mitigationOf(s: Stack): number {
  return 1 - s.defense / (s.defense + DEF_K);
}

/**
 * One stack attacks the opposing side.
 *
 * Damage is a POOL distributed in threat-priority order (the class this stack
 * counters hardest goes first). If the pool would overkill a target, only the
 * fraction actually needed is consumed and the rest spills to the next target —
 * so wiping a small stack never wastes the rest of the volley.
 */
function attackWithStack(
  attacker: Stack,
  enemies: Stack[],
  rng: () => number,
  events: string[],
  sideLabel: string,
): void {
  const count = aliveCount(attacker);
  if (count <= 0) return;

  const jitter = 1 + (rng() * 2 - 1) * DAMAGE_VARIANCE;
  let pool = count * attacker.attack * jitter;
  if (pool <= 0) return;

  // Threat priority: hit what we counter best first.
  const targets = enemies
    .filter(e => e.hp > 0)
    .sort((a, b) => COUNTER_MATRIX[attacker.classId][b.classId] - COUNTER_MATRIX[attacker.classId][a.classId]);

  for (const target of targets) {
    if (pool <= 0) break;

    const counter    = COUNTER_MATRIX[attacker.classId][target.classId];
    const multiplier = counter * (1 - evasionOf(target)) * mitigationOf(target);
    if (multiplier <= 0) continue;

    const effective = pool * multiplier;
    const hpLost    = Math.min(effective, target.hp);

    const before = aliveCount(target);
    target.hp -= hpLost;
    const killed = before - aliveCount(target);

    // Consume only the share of the pool that landed.
    pool -= hpLost / multiplier;

    if (killed > 0) {
      const aName = TROOP_BY_ID[attacker.classId].name;
      const tName = TROOP_BY_ID[target.classId].name;
      const tag = counter > 1 ? ' (counter!)' : '';
      events.push(`${sideLabel} ${aName} → ${killed.toLocaleString()} ${tName} down${tag}`);
    }
  }
}

/** One entry in an activation order. `sideRank` 0 = defender, 1 = attacker. */
interface OrderEntry {
  stack: Stack;
  enemies: Stack[];
  label: string;
  sideRank: 0 | 1;
}

const atkEntry = (stack: Stack, enemies: Stack[]): OrderEntry =>
  ({ stack, enemies, label: 'Your', sideRank: 1 });

const defEntry = (stack: Stack, enemies: Stack[]): OrderEntry =>
  ({ stack, enemies, label: 'Enemy', sideRank: 0 });

/**
 * Resolve a full battle.
 *
 * Phases, so that all five stats matter:
 *   1. VOLLEY — every stack with range > 0 fires before contact, in descending
 *      range order (both sides interleaved). This is why `range` exists and why
 *      an all-melee army bleeds before it ever swings.
 *   2. MELEE  — up to MAX_MELEE_ROUNDS. Within a round every stack acts in
 *      descending `speed` order, and `speed` also grants evasion.
 *
 * A stalemate (both sides alive after the melee rounds) is decided on remaining
 * power, with ties going to the DEFENDER — attacking should carry the risk.
 */
export function resolveBattle(
  attacker: ArmyComposition,
  attackerMods: SideMods,
  defender: ArmyComposition,
  defenderMods: SideMods,
  rng: () => number = Math.random,
): BattleResult {
  const atkStacks = buildStacks(attacker, attackerMods);
  const defStacks = buildStacks(defender, {
    ...defenderMods,
    defenseMult: defenderMods.defenseMult * DEFENDER_HOME_DEFENSE,
  }, true);

  const initialAtkPower = compositionPower(snapshot(atkStacks));
  const rounds: BattleRound[] = [];

  const finish = (): BattleResult => {
    const attackerSurvivors = snapshot(atkStacks);
    const defenderSurvivors = snapshot(defStacks);
    const atkAlive = sideAlive(atkStacks);
    const defAlive = sideAlive(defStacks);

    let outcome: BattleResult['outcome'];
    if (!atkAlive)      outcome = 'defender_win';
    else if (!defAlive) outcome = 'attacker_win';
    else {
      // Stalemate — ties favour the defender.
      outcome = compositionPower(attackerSurvivors) > compositionPower(defenderSurvivors)
        ? 'attacker_win'
        : 'defender_win';
    }

    return {
      outcome,
      rounds,
      attackerLosses:   subtractComposition(attacker, attackerSurvivors),
      defenderLosses:   subtractComposition(defender, defenderSurvivors),
      attackerSurvivors,
      defenderSurvivors,
      marginOfVictory: initialAtkPower > 0
        ? Math.max(0, Math.min(1, compositionPower(attackerSurvivors) / initialAtkPower))
        : 0,
      lootCapacity: outcome === 'attacker_win' ? compositionCarry(attackerSurvivors) : 0,
    };
  };

  // An empty attacking force never even arrives.
  if (!sideAlive(atkStacks) || !sideAlive(defStacks)) return finish();

  // ── Phase 1: volley ───────────────────────────────────────────────────────
  // Ties break toward the DEFENDER (sideRank 0 acts first). Without this the
  // sort is stable and whichever side is listed first strikes first, which in a
  // mirror match hands the attacker a free round — making attacking strictly
  // better and defeating the whole "attacking carries the risk" design.
  const volleyOrder: OrderEntry[] = [
    ...atkStacks.filter(s => s.range >= VOLLEY_RANGE_MIN).map(s => atkEntry(s, defStacks)),
    ...defStacks.filter(s => s.range >= VOLLEY_RANGE_MIN).map(s => defEntry(s, atkStacks)),
  ].sort((a, b) => (b.stack.range - a.stack.range) || (a.sideRank - b.sideRank));

  if (volleyOrder.length > 0) {
    const events: string[] = [];
    for (const { stack, enemies, label } of volleyOrder) {
      if (!sideAlive(atkStacks) || !sideAlive(defStacks)) break;
      attackWithStack(stack, enemies, rng, events, label);
    }
    if (events.length === 0) events.push('Opening volley — no losses.');
    rounds.push({ phase: 'volley', index: 0, attacker: snapshot(atkStacks), defender: snapshot(defStacks), events });
    if (!sideAlive(atkStacks) || !sideAlive(defStacks)) return finish();
  }

  // ── Phase 2: melee ────────────────────────────────────────────────────────
  for (let r = 1; r <= MAX_MELEE_ROUNDS; r++) {
    const order: OrderEntry[] = [
      ...atkStacks.map(s => atkEntry(s, defStacks)),
      ...defStacks.map(s => defEntry(s, atkStacks)),
    ].sort((a, b) => (b.stack.speed - a.stack.speed) || (a.sideRank - b.sideRank));

    const events: string[] = [];
    for (const { stack, enemies, label } of order) {
      if (!sideAlive(atkStacks) || !sideAlive(defStacks)) break;
      attackWithStack(stack, enemies, rng, events, label);
    }
    if (events.length === 0) events.push('Both lines hold — no losses.');
    rounds.push({ phase: 'melee', index: r, attacker: snapshot(atkStacks), defender: snapshot(defStacks), events });

    if (!sideAlive(atkStacks) || !sideAlive(defStacks)) break;
  }

  return finish();
}

// ─────────────────────────────────────────────────────────────────────────────
// ESPIONAGE — deliberately separate from resolveBattle.
//
// Spies are never in COUNTER_MATRIX and never appear in an ArmyComposition, so
// a normal attack cannot touch them on either side. Spies are only ever killed
// by other spies, which is the whole point of keeping a home garrison of them.
// ─────────────────────────────────────────────────────────────────────────────
export type IntelTier = 0 | 1 | 2 | 3;

export interface EspionageResult {
  success: boolean;
  intelTier: IntelTier;
  atkSpiesLost: number;
  defSpiesLost: number;
  /** Whether the target noticed the intrusion (always true on a failure). */
  detected: boolean;
}

export const TRADECRAFT_PER_LEVEL = 0.10;

/**
 * ── The espionage dials, as named constants ──────────────────────────────────
 *
 * These were literals inside `resolveEspionage`. They are exported now because
 * `data/warRoom.ts` FORECASTS this function for the player before they commit
 * operatives, and a forecast computed from a copy of the numbers is a forecast
 * that silently stops matching the moment either copy is retuned. Same rule the
 * War Room already follows for `DEFENDER_HOME_DEFENSE`: the advice imports the
 * combat constant rather than restating it.
 */

/** Attacker : defender score ratio needed for each intel tier. */
export const INTEL_TIER_RATIO: Record<2 | 3, number> = { 2: 2, 3: 4 };

/** A run is never a certainty in either direction. */
export const SPY_SUCCESS_FLOOR = 0.05;
export const SPY_SUCCESS_CEIL  = 0.95;

/**
 * Floor on the defender's score, so an undefended target is very easy but never
 * a divide-by-zero certainty.
 */
export const SPY_DEF_SCORE_FLOOR = 0.5;

/** Attacker losses: a capped share of the contest on a win, flat on a blown run. */
export const SPY_LOSS_WIN_CAP  = 0.50;
export const SPY_LOSS_WIN_K    = 0.6;
export const SPY_LOSS_ON_FAIL  = 0.70;

/** Defender losses. */
export const SPY_DEF_LOSS_WIN  = 0.50;
export const SPY_DEF_LOSS_FAIL = 0.20;

export function espionageScore(spies: number, tradecraftLevel: number): number {
  return Math.max(0, spies) * (1 + Math.max(0, tradecraftLevel) * TRADECRAFT_PER_LEVEL);
}

/**
 * The odds of a run succeeding — split out of `resolveEspionage` so the War
 * Room can quote them without rolling a die.
 */
export function espionageSuccessChance(atkScore: number, defScore: number): number {
  const ratio = atkScore / Math.max(SPY_DEF_SCORE_FLOOR, defScore);
  return Math.max(SPY_SUCCESS_FLOOR, Math.min(SPY_SUCCESS_CEIL, ratio / (ratio + 1)));
}

/** The tier a SUCCESSFUL run at this ratio returns. */
export function intelTierForRatio(ratio: number): IntelTier {
  if (ratio >= INTEL_TIER_RATIO[3]) return 3;
  if (ratio >= INTEL_TIER_RATIO[2]) return 2;
  return 1;
}

export function resolveEspionage(
  atkSpies: number,
  atkTradecraft: number,
  defSpies: number,
  defTradecraft: number,
  rng: () => number = Math.random,
): EspionageResult {
  if (atkSpies <= 0) {
    return { success: false, intelTier: 0, atkSpiesLost: 0, defSpiesLost: 0, detected: false };
  }

  const atkScore = espionageScore(atkSpies, atkTradecraft);
  const defScore = Math.max(SPY_DEF_SCORE_FLOOR, espionageScore(defSpies, defTradecraft));
  const ratio    = atkScore / defScore;

  const successChance = espionageSuccessChance(atkScore, defScore);
  const success = rng() < successChance;

  const intelTier: IntelTier = success ? intelTierForRatio(ratio) : 0;

  // Losses fall ONLY on spies, both sides.
  const variance = 0.8 + rng() * 0.4;
  const atkLossRate = success
    ? Math.min(SPY_LOSS_WIN_CAP, (defScore / (atkScore + defScore)) * SPY_LOSS_WIN_K) * variance
    : SPY_LOSS_ON_FAIL * variance;
  const defLossRate = (success ? SPY_DEF_LOSS_WIN : SPY_DEF_LOSS_FAIL) * variance;

  const atkSpiesLost = Math.min(atkSpies, Math.ceil(atkSpies * Math.max(0, atkLossRate)));
  const defSpiesLost = Math.min(defSpies, Math.ceil(defSpies * Math.max(0, defLossRate)));

  return {
    success,
    intelTier,
    atkSpiesLost,
    defSpiesLost,
    detected: !success || defSpies > 0,
  };
}
