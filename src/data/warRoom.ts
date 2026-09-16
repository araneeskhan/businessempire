/**
 * War Room decision support — "can I take them, and what should I bring?"
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * The Targets list showed two numbers per warlord: estimated loot, and a
 * strength that read `???` until you had paid for intel. So the only question
 * the screen could answer was "how rich are they", and the one the player
 * actually has — *is this fight winnable* — had no answer anywhere, at any
 * point, even with full intel. You picked a target, opened the planner, and
 * found out by losing an army.
 *
 * Everything here is pure: numbers in, verdict out. No store, no clock, no
 * RNG — which is what lets `warRoom.test.ts` assert the ladder is monotonic
 * and that "certain defeat" can never be reported as "even fight".
 */
import { COMBAT_CLASSES, COUNTER_MATRIX, type CombatClassId } from './troops';
import {
  espionageScore, espionageSuccessChance, intelTierForRatio,
  INTEL_TIER_RATIO, SPY_DEF_SCORE_FLOOR, SPY_LOSS_WIN_CAP, SPY_LOSS_WIN_K,
  SPY_LOSS_ON_FAIL, TRADECRAFT_PER_LEVEL,
  type ArmyComposition, type IntelTier,
} from './combat';

/** How a fight looks before it starts, worst to best. */
export type ThreatLevel = 'suicide' | 'hard' | 'even' | 'favoured' | 'walkover' | 'unknown';

export const THREAT_LABEL: Record<ThreatLevel, string> = {
  suicide:   'Certain defeat',
  hard:      'Uphill fight',
  even:      'Even fight',
  favoured:  'You have the edge',
  walkover:  'Overwhelming',
  unknown:   'Unscouted',
};

/** One line saying what the verdict MEANS, so it is advice and not a label. */
export const THREAT_BLURB: Record<ThreatLevel, string> = {
  suicide:  'You would lose the army and take nothing.',
  hard:     'Winnable, but expect heavy losses.',
  even:     'Could go either way — composition will decide it.',
  favoured: 'Should win with moderate casualties.',
  walkover: 'Little resistance expected.',
  unknown:  'Send Operatives to reveal their strength.',
};

/**
 * Power ratio boundaries.
 *
 * Deliberately asymmetric around 1.0: the defender gets `DEFENDER_HOME_DEFENSE`
 * (1.20) in `combat.ts`, so parity on raw power is genuinely NOT an even fight
 * — you need roughly a fifth more to break even. `even` therefore starts at
 * 1.15 rather than 1.0, and anything under 0.6 is reported as what it is.
 */
export const THREAT_BANDS: { min: number; level: ThreatLevel }[] = [
  { min: 2.5,  level: 'walkover' },
  { min: 1.6,  level: 'favoured' },
  { min: 1.15, level: 'even' },
  { min: 0.6,  level: 'hard' },
  { min: 0,    level: 'suicide' },
];

/**
 * Verdict from a power ratio.
 *
 * `unknown` when the defender's strength has not been scouted — a guess
 * dressed as a verdict is worse than admitting there is no information,
 * because the player will act on it.
 */
export function threatFromRatio(attackerPower: number, defenderPower: number, scouted: boolean): ThreatLevel {
  if (!scouted) return 'unknown';
  if (defenderPower <= 0) return 'walkover';
  if (attackerPower <= 0) return 'suicide';
  const ratio = attackerPower / defenderPower;
  for (const band of THREAT_BANDS) {
    if (ratio >= band.min) return band.level;
  }
  return 'suicide';
}

/** Ordering for sorting a target list by how dangerous it is. */
export const THREAT_RANK: Record<ThreatLevel, number> = {
  walkover: 0, favoured: 1, even: 2, hard: 3, suicide: 4, unknown: 5,
};

/**
 * The best single class to bring against a KNOWN enemy composition, weighted
 * by how much of each enemy class there is.
 *
 * Moved out of the planner component so it can be tested and so the TARGET
 * CARD can show it too — the whole point of paying for intel is that it
 * changes what you bring, and that advice was previously buried one modal deep.
 */
export function bestCounter(enemy: ArmyComposition): CombatClassId | null {
  let best: CombatClassId | null = null;
  let bestScore = -Infinity;
  for (const c of COMBAT_CLASSES) {
    const score = COMBAT_CLASSES.reduce(
      (sum, t) => sum + (enemy[t] ?? 0) * COUNTER_MATRIX[c][t], 0,
    );
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}

/**
 * Can this force carry the loot home?
 *
 * `carryCapacity` is per-unit and the loot pool is fixed, so it is entirely
 * possible to win a battle and leave most of the money on the floor. The
 * planner never mentioned it, so the only way to discover the rule was to win
 * a raid and wonder why the payout was a third of the estimate.
 */
export function haulShortfall(capacity: number, lootPool: number): number {
  return Math.max(0, lootPool - capacity);
}

/** 0–1 share of the pool this force could actually carry. */
export function haulFraction(capacity: number, lootPool: number): number {
  if (lootPool <= 0) return 1;
  return Math.min(1, capacity / lootPool);
}

/**
 * A suggested force: send the counter class first, then fill with whatever
 * else is available, up to `targetPower` worth of army.
 *
 * Exists so the planner can offer one tap instead of four steppers. Never
 * sends more than the player holds, and never sends everything — `RESERVE`
 * keeps a garrison at home, because an empty barracks is what makes a
 * counter-raid catastrophic rather than annoying.
 */
export const GARRISON_RESERVE = 0.2;

/**
 * The smallest share of its pool a fully-countered class still contributes.
 *
 * Not zero: a class the enemy hard-counters still soaks damage and still
 * carries loot, and a suggestion that sends one class only is trivially beaten
 * by the enemy fielding its counter. It just should not lead.
 */
export const SUGGEST_FLOOR = 0.35;

export function suggestForce(
  available: Record<string, number>,
  enemy: ArmyComposition,
  powerOf: (army: ArmyComposition) => number,
  targetPower: number,
): ArmyComposition {
  const out: ArmyComposition = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };

  // ── Weight the MIX, don't just order it ──────────────────────────────────
  // Filling the counter class first and then topping up with everything else
  // produces an identical army whatever the enemy fields, whenever the player
  // has the troops — which is exactly no advice at all. Each class instead
  // contributes a share of its pool proportional to how well it scores against
  // this specific composition, so the counter genuinely dominates the march.
  const enemyTotal = COMBAT_CLASSES.reduce((n, t) => n + (enemy[t] ?? 0), 0);
  const score = (c: CombatClassId) => (enemyTotal > 0
    ? COMBAT_CLASSES.reduce((s, t) => s + (enemy[t] ?? 0) * COUNTER_MATRIX[c][t], 0) / enemyTotal
    : 1);

  const scores = new Map(COMBAT_CLASSES.map(c => [c, score(c)] as const));
  const best = Math.max(...scores.values());

  for (const c of COMBAT_CLASSES) {
    const pool = Math.floor((available[c] ?? 0) * (1 - GARRISON_RESERVE));
    const share = best > 0 ? Math.max(SUGGEST_FLOOR, (scores.get(c) ?? 0) / best) : 1;
    out[c] = Math.floor(pool * share);
  }

  // Trim to the power budget, preserving the mix.
  const p = powerOf(out);
  if (targetPower > 0 && p > targetPower) {
    const k = targetPower / p;
    for (const c of COMBAT_CLASSES) out[c] = Math.floor(out[c] * k);
  }

  // Never propose an empty march when the player actually has troops — a
  // thin roster rounds every share to zero otherwise.
  if (COMBAT_CLASSES.every(id => out[id] === 0)) {
    const fallback = [...COMBAT_CLASSES].sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0));
    for (const id of fallback) {
      if ((available[id] ?? 0) > 0) { out[id] = 1; break; }
    }
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// ESPIONAGE FORECAST
//
// ⚠️ Espionage was the blind spot the Targets tab's own verdict created.
// `threatFromRatio` gave every target card an answer to "is this winnable" —
// but that answer is gated on `intel.tier >= 2`, and the tab that BUYS intel
// was a bare stepper from 0 to N with no odds, no tier, and no losses on it.
//
// Two rules were therefore invisible, both of them expensive:
//
//   1. TIER 1 INTEL DOES NOT UNLOCK THE VERDICT. `TargetsTab` requires tier 2.
//      A player could send a small team, SUCCEED, spend the operatives and the
//      influence, and watch the target card still read "Unscouted" — with
//      nothing anywhere explaining why. That is the single worst failure state
//      in the War Room, because the run reported success.
//   2. Tier is decided by the RATIO against their counter-intelligence, not by
//      how many operatives you happen to own. Eight spies is a deep sweep of
//      one target and a blown run on another, and the card showed the same
//      stepper for both.
//
// Every input is public and every formula is pure, so all of it can be quoted
// before the player commits. Nothing here rolls a die — it reports the odds
// `resolveEspionage` will use, importing that function's own constants rather
// than restating them, so retuning combat moves the advice with it.
// ─────────────────────────────────────────────────────────────────────────────

/** How a run looks before it is launched, worst to best. */
export type SpyVerdict = 'none' | 'blown' | 'risky' | 'even' | 'likely' | 'certain';

export const SPY_VERDICT_LABEL: Record<SpyVerdict, string> = {
  none:    'No team assigned',
  blown:   'Almost certainly blown',
  risky:   'Long odds',
  even:    'Coin flip',
  likely:  'Should get in',
  certain: 'Barely contested',
};

/**
 * Success-chance boundaries. `espionageSuccessChance` is clamped to [0.05,
 * 0.95], so neither end is ever a promise — `certain` is named "Barely
 * contested" rather than "Guaranteed" for exactly that reason.
 */
export const SPY_VERDICT_BANDS: { min: number; level: SpyVerdict }[] = [
  { min: 0.80, level: 'certain' },
  { min: 0.60, level: 'likely' },
  { min: 0.45, level: 'even' },
  { min: 0.25, level: 'risky' },
  { min: 0,    level: 'blown' },
];

export function spyVerdictFromChance(chance: number): SpyVerdict {
  for (const band of SPY_VERDICT_BANDS) if (chance >= band.min) return band.level;
  return 'blown';
}

/** What each intel tier actually BUYS, so the number is a promise and not a rank. */
export const INTEL_TIER_UNLOCK: Record<IntelTier, string> = {
  0: 'Nothing — the run was blown',
  1: 'Their unprotected cash',
  2: 'Their full force + win estimate',
  3: 'Everything, plus whether the army is away',
};

/**
 * ⚠️ The tier the Targets tab requires before it will show a threat verdict.
 * Stated here as a constant so the Espionage screen can mark that rung and
 * `TargetsTab`'s own `intel.tier >= 2` gate can be asserted against it.
 */
export const INTEL_TIER_FOR_VERDICT: IntelTier = 2;

export interface SpyForecast {
  /** Operatives this forecast is for. */
  spies: number;
  /** 0–1 chance the run succeeds at all. */
  successChance: number;
  verdict: SpyVerdict;
  /** The tier a SUCCESSFUL run returns. 0 only when no team is assigned. */
  tier: IntelTier;
  /** Expected operatives lost, averaged over success and failure. */
  expectedLosses: number;
  /** True once `tier` clears the rung the Targets verdict needs. */
  unlocksVerdict: boolean;
}

/**
 * The odds, the tier and the cost of sending `spies` against `defSpies`.
 *
 * Losses average the two branches rather than reporting the worse one: a blown
 * run costs `SPY_LOSS_ON_FAIL`, a clean one costs a capped share of the
 * contest, and quoting only the failure figure would make every run look
 * ruinous. `variance` in `resolveEspionage` is symmetric (0.8–1.2), so its mean
 * is 1 and it drops out.
 */
export function espionageForecast(
  spies: number,
  tradecraft: number,
  defSpies: number,
  defTradecraft = 0,
): SpyForecast {
  const n = Math.max(0, Math.floor(spies));
  if (n <= 0) {
    return { spies: 0, successChance: 0, verdict: 'none', tier: 0, expectedLosses: 0, unlocksVerdict: false };
  }

  const atkScore = espionageScore(n, tradecraft);
  const defScore = Math.max(SPY_DEF_SCORE_FLOOR, espionageScore(defSpies, defTradecraft));
  const ratio    = atkScore / defScore;

  const successChance = espionageSuccessChance(atkScore, defScore);
  const tier          = intelTierForRatio(ratio);

  const winLoss  = Math.min(SPY_LOSS_WIN_CAP, (defScore / (atkScore + defScore)) * SPY_LOSS_WIN_K);
  const lossRate = successChance * winLoss + (1 - successChance) * SPY_LOSS_ON_FAIL;

  return {
    spies: n,
    successChance,
    verdict: spyVerdictFromChance(successChance),
    tier,
    expectedLosses: Math.min(n, Math.ceil(n * lossRate)),
    unlocksVerdict: tier >= INTEL_TIER_FOR_VERDICT,
  };
}

/**
 * The fewest operatives whose ratio reaches `tier`.
 *
 * This is what turns the stepper into a decision. `INTEL_TIER_RATIO` is a
 * threshold on attacker:defender SCORE, so the answer moves with the target's
 * counter-intelligence and with your own Tradecraft research — which is
 * precisely why the player cannot work it out from the numbers on screen, and
 * why every preset button on the card is generated from this rather than from
 * a fraction of the operatives they happen to own.
 *
 * Returns 1 for a tier that a single operative already clears, and never
 * returns 0 — sending nobody is not a plan.
 */
export function spiesForTier(
  tier: 2 | 3,
  tradecraft: number,
  defSpies: number,
  defTradecraft = 0,
): number {
  const defScore = Math.max(SPY_DEF_SCORE_FLOOR, espionageScore(defSpies, defTradecraft));
  const perSpy   = 1 + Math.max(0, tradecraft) * TRADECRAFT_PER_LEVEL;
  return Math.max(1, Math.ceil((INTEL_TIER_RATIO[tier] * defScore) / perSpy));
}
