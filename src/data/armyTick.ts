// ─────────────────────────────────────────────────────────────────────────────
// ARMY TICK — pure, closed-form, store-free.
//
// Same contract as combat.ts: no zustand, no Date.now(), RNG injected. The slice
// computes `now` and the derived rates, hands them here, and writes back what
// comes out. That keeps the parts that are easy to get subtly wrong — supply
// accrual, starvation, casualty admission — testable headlessly.
//
// ── Why closed-form ────────────────────────────────────────────────────────
// This function is called both by the once-per-second game loop AND on app
// foreground with the whole elapsed gap. There is deliberately no separate
// "offline" branch: a second code path is a second thing to keep in sync, and
// the bug it produces (offline and online disagreeing) is invisible until a
// player complains. So the same call must handle dt = 1s and dt = 1h without
// looping 3,600 times.
//
// Supply accrual is genuinely closed-form. Starvation is not — desertion lowers
// upkeep, which changes the rate of further desertion — so that one case falls
// back to bounded, adaptive buckets. Everything else resolves in one step.
// ─────────────────────────────────────────────────────────────────────────────
import {
  TROOP_CATALOG, TROOP_BY_ID, COMBAT_CLASSES,
  type TroopClassId, type CombatClassId,
} from './troops';
import { survivalChance } from './facilities';
import type { ArmyComposition } from './combat';

export type TroopRoster = Record<TroopClassId, number>;

/** Fraction of the roster that walks per minute once the stockpile is dry. */
export const DESERTION_RATE_PER_MIN = 0.02;

/**
 * Starvation is solved in buckets because desertion is self-damping. 60s is the
 * finest bucket; a gap longer than MAX_DESERTION_BUCKETS × 60s widens the bucket
 * instead of running more iterations, so a player returning after a month costs
 * the same bounded work as one returning after an hour.
 *
 * 1,440 buckets is exactly 24h at 60s, which is what makes the closed-form
 * result match a stepped one-minute-at-a-time simulation over a full day — see
 * the equivalence test.
 */
export const DESERTION_BUCKET_SEC = 60;
export const MAX_DESERTION_BUCKETS = 1_440;

const emptyRoster = (): TroopRoster =>
  ({ infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 });

/**
 * Classes in desertion order — cheapest to replace walks first.
 *
 * Losing your $25,000 Operatives before your $2,500 Enforcers would make
 * starvation punish investment rather than excess, which is backwards: the
 * player who over-recruited cheap bodies is the one who should feel it.
 * Computed from the catalog, so retuning a price reorders this automatically.
 */
export const DESERTION_ORDER: TroopClassId[] = [...TROOP_CATALOG]
  .sort((a, b) => a.trainCostMoney - b.trainCostMoney)
  .map(d => d.id);

/** Supplies eaten per second by a roster, after Ration Efficiency. */
export function upkeepPerSec(troops: TroopRoster, upkeepMult = 1): number {
  let total = 0;
  for (const def of TROOP_CATALOG) {
    total += (troops[def.id] ?? 0) * def.upkeepSuppliesPerSec;
  }
  return total * upkeepMult;
}

export interface SupplyInputs {
  troops: TroopRoster;
  supplies: number;
  suppliesCap: number;
  productionPerSec: number;
  /** 1 − Ration Efficiency. Always > 0 (see REDUCER_CAP_MAX). */
  upkeepMult: number;
}

export interface SupplyOutcome {
  troops: TroopRoster;
  supplies: number;
  desertedByClass: TroopRoster;
  deserted: number;
}

/**
 * Advance supplies and starvation over `dtSec`.
 *
 * Three regimes, checked in order:
 *   1. net ≥ 0            → fill toward the cap. One step, exact.
 *   2. net < 0, survives  → drain. One step, exact.
 *   3. net < 0, runs dry  → drain to zero, then bucketed desertion.
 *
 * Only regime 3 iterates, and only for as long as the roster is still starving.
 */
export function resolveSupplyWindow(input: SupplyInputs, dtSec: number): SupplyOutcome {
  const troops = { ...input.troops };
  const desertedByClass = emptyRoster();
  let supplies = Math.max(0, input.supplies);
  let deserted = 0;

  // A non-positive window must be a no-op. This is what makes the whole tick
  // idempotent: calling it twice with the same `now` yields dt = 0 the second
  // time, so nothing accrues, nothing deserts, and nothing double-counts.
  if (!(dtSec > 0)) {
    return { troops, supplies: Math.min(supplies, input.suppliesCap), desertedByClass, deserted };
  }

  let elapsed = 0;
  let buckets = 0;

  // Widen the bucket rather than iterate more when the gap is very long.
  const bucketSec = Math.max(
    DESERTION_BUCKET_SEC,
    dtSec / MAX_DESERTION_BUCKETS,
  );

  while (elapsed < dtSec && buckets < MAX_DESERTION_BUCKETS) {
    const remaining = dtSec - elapsed;
    const net = input.productionPerSec - upkeepPerSec(troops, input.upkeepMult);

    // ── 1. Fed. Nothing below can change any more — finish in one step. ────
    if (net >= 0) {
      supplies = Math.min(input.suppliesCap, supplies + net * remaining);
      elapsed = dtSec;
      break;
    }

    // ── 2. Draining, but the stockpile outlasts the window. ────────────────
    const secondsToEmpty = supplies / -net;
    if (secondsToEmpty >= remaining) {
      supplies = Math.max(0, supplies + net * remaining);
      elapsed = dtSec;
      break;
    }

    // ── 3. Runs dry mid-window. Consume to zero, then troops start walking. ─
    supplies = 0;
    elapsed += secondsToEmpty;
    const bucket = Math.min(bucketSec, dtSec - elapsed);
    if (bucket <= 0) break;

    const totalTroops = TROOP_CATALOG.reduce((sum, d) => sum + (troops[d.id] ?? 0), 0);
    if (totalTroops <= 0) { elapsed = dtSec; break; }

    // Always at least one body, or a small starving roster never shrinks and
    // the loop burns every bucket achieving nothing.
    let quota = Math.max(1, Math.ceil(totalTroops * DESERTION_RATE_PER_MIN * (bucket / 60)));

    for (const id of DESERTION_ORDER) {
      if (quota <= 0) break;
      const have = troops[id] ?? 0;
      if (have <= 0) continue;
      const gone = Math.min(have, quota);
      troops[id] = have - gone;
      desertedByClass[id] += gone;
      deserted += gone;
      quota -= gone;
    }

    elapsed += bucket;
    buckets++;
  }

  return {
    troops,
    supplies: Math.min(supplies, input.suppliesCap),
    desertedByClass,
    deserted,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// CASUALTY ADMISSION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Binomial draw. Loops for realistic army sizes (exact), and falls back to
 * expectation plus a single Bernoulli for the fractional remainder above the
 * loop cap — a battle with 50,000 casualties per class does not need 50,000
 * rng calls to be statistically indistinguishable.
 */
export function sampleBinomial(n: number, p: number, rng: () => number): number {
  const count = Math.max(0, Math.floor(n));
  if (count === 0) return 0;
  const prob = Math.max(0, Math.min(1, p));

  if (count > 5_000) {
    const expected = count * prob;
    const whole = Math.floor(expected);
    return whole + (rng() < expected - whole ? 1 : 0);
  }

  let hits = 0;
  for (let i = 0; i < count; i++) if (rng() < prob) hits++;
  return hits;
}

export interface AdmissionInputs {
  losses: ArmyComposition;
  hospitalLevel: number;
  /** Triage Protocols — raises the chance a casualty survives at all. */
  triageBonus: number;
  /** Rapid Evac — chance a survivor is saved even with no bed free. */
  evacChance: number;
  freeBeds: number;
}

export interface AdmissionOutcome {
  /** Admitted to the ward, by class. */
  wounded: ArmyComposition;
  /** Killed outright — never reached a bed. */
  dead: number;
  /**
   * Survived the battle but found no bed and lost the evac roll.
   *
   * Reported separately and explicitly, because "you lost 6 more troops than you
   * needed to, because your hospital is too small" is the single most actionable
   * sentence the report can contain. Folding these into `dead` hides the exact
   * signal that should make the player upgrade.
   */
  bledOut: number;
}

/**
 * Decide the fate of a battle's casualties, in the order the design specifies:
 * survive the wound → find a bed → otherwise bleed out.
 *
 * Order matters. Checking beds first would let a full ward "kill" troops who
 * were never going to survive anyway, inflating the bled-out figure and making
 * the hospital look worse than it is.
 */
export function admitCasualties(
  input: AdmissionInputs,
  rng: () => number = Math.random,
): AdmissionOutcome {
  const wounded: ArmyComposition = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };
  let dead = 0;
  let bledOut = 0;
  let bedsLeft = Math.max(0, Math.floor(input.freeBeds));

  for (const id of COMBAT_CLASSES) {
    const fallen = Math.max(0, Math.floor(input.losses[id] ?? 0));
    if (fallen === 0) continue;

    const p = survivalChance(id as CombatClassId, input.hospitalLevel, input.triageBonus);
    const survived = sampleBinomial(fallen, p, rng);
    dead += fallen - survived;

    const admitted = Math.min(survived, bedsLeft);
    bedsLeft -= admitted;

    // Anyone who survived but found the ward full gets one evac roll.
    const overflow = survived - admitted;
    const evacuated = overflow > 0 ? sampleBinomial(overflow, input.evacChance, rng) : 0;
    bledOut += overflow - evacuated;

    wounded[id] = admitted + evacuated;
  }

  return { wounded, dead, bledOut };
}

// ─────────────────────────────────────────────────────────────────────────────
// CLOCK
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Seconds of progress to award, given the last anchor and a claimed `now`.
 *
 * Returns 0 — never a negative, never a bonus — if the device clock has moved
 * backwards. Rolling the clock back must not rewind the army, and rolling it
 * forward past the cap must not pay out more than the cap. The caller
 * unconditionally re-anchors to `nowMs` either way.
 */
export function elapsedSeconds(lastTickMs: number, nowMs: number, capSec: number): number {
  if (!Number.isFinite(lastTickMs) || !Number.isFinite(nowMs)) return 0;
  const raw = (nowMs - lastTickMs) / 1000;
  if (!(raw > 0)) return 0;
  return Math.min(raw, capSec);
}
