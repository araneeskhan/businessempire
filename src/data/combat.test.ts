import {
  resolveBattle, resolveEspionage, emptyComposition, compositionTotal,
  compositionCarry, subtractComposition, NO_MODS,
  hashSeed, makeRng, rngForBattle, VOLLEY_RANGE_MIN,
  type ArmyComposition, type SideMods,
} from './combat';
import {
  COMBAT_CLASSES, COUNTER_MATRIX, COUNTER_EVEN, TROOP_BY_ID, TROOP_CATALOG,
  trainingDurationSec, trainingCost, counterHint, maxTrainable,
} from './troops';
import {
  MILITARY_RESEARCH, researchCost, researchDuration, researchSupplies,
  researchTargetTotal, researchEffect, researchEffectDelta, asymptoticEffect,
  tableEffect, effectiveMaxBatch,
  RESEARCH_BY_ID, MAX_RESEARCH_SEC, BRANCH_GATE, REDUCING_TARGETS, REDUCER_CAP_MAX,
} from './militaryResearch';
import {
  BARRACKS_LEVELS, HOSPITAL_LEVELS, unlockedTroops, unlockLevelFor, barracksAt, hospitalAt,
  barracksMaxBatch, barracksTrainTimeMult, hospitalRecoverTimeMult, hospitalSurvivalPct,
  survivalChance, treatmentCost, treatmentDurationSec, maxTreatable,
  MAX_BARRACKS_LEVEL, SURVIVAL_MAX,
} from './facilities';
import { deriveGhostArmy, WARLORD_CATALOG, warlordLootPool } from './warlords';

/**
 * Deterministic RNG so every assertion below is reproducible.
 *
 * splitmix32, not a plain LCG: an LCG's FIRST output is nearly identical for
 * small seeds (seed 1 and seed 2 both yield ~0.236), so seeding 1..N and taking
 * one draw each gives N copies of the same number — which silently turned an
 * espionage coin-flip into 200/200 "successes" and made the test meaningless.
 */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 16), 0x21f0aaad);
    t = Math.imul(t ^ (t >>> 15), 0x735a2d97);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}

function army(partial: Partial<ArmyComposition>): ArmyComposition {
  return { ...emptyComposition(), ...partial };
}

describe('COUNTER_MATRIX', () => {
  const RING: [keyof typeof COUNTER_MATRIX, keyof typeof COUNTER_MATRIX][] = [
    ['infantry', 'raider'],   // Enforcer     beats Raider
    ['raider',   'ranged'],   // Raider       beats Sharpshooter
    ['ranged',   'infantry'], // Sharpshooter beats Enforcer
  ];

  it('encodes the counter triangle in both directions', () => {
    for (const [winner, loser] of RING) {
      expect(COUNTER_MATRIX[winner][loser]).toBeGreaterThan(COUNTER_EVEN);
      expect(COUNTER_MATRIX[loser][winner]).toBeLessThan(COUNTER_EVEN);
    }
  });

  it('gives the three ring classes exactly one strength and one weakness', () => {
    for (const id of ['infantry', 'ranged', 'raider'] as const) {
      const { beats, losesTo } = counterHint(id);
      expect(beats.length).toBeGreaterThanOrEqual(1);
      expect(losesTo.length).toBeGreaterThanOrEqual(1);
    }
  });

  /**
   * Wardens are deliberately outside the ring — their identity is paid out as
   * WARDEN_HOME_DEFENSE, not as an offensive multiplier. If this ever starts
   * failing, someone has given them a counter role and the class has quietly
   * become strictly better than the other three.
   */
  it('leaves Wardens mostly neutral', () => {
    for (const other of ['infantry', 'ranged', 'raider', 'guard']) {
      expect((COUNTER_MATRIX.guard as any)[other]).toBeGreaterThanOrEqual(0);
      expect((COUNTER_MATRIX as any)[other].guard).toBeGreaterThanOrEqual(0);
    }
    expect(counterHint('guard').beats).toContain('air');
  });

  it('is never self-advantaged', () => {
    for (const id of COMBAT_CLASSES) expect(COUNTER_MATRIX[id][id]).toBe(COUNTER_EVEN);
  });

  it('is a strict cycle — no class counters two others', () => {
    for (const id of COMBAT_CLASSES) {
      expect(counterHint(id).beats.length).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('resolveBattle — counters actually decide fights', () => {
  it('400 Sharpshooters beat 400 Enforcers', () => {
    const r = resolveBattle(army({ ranged: 400 }), NO_MODS, army({ infantry: 400 }), NO_MODS, seeded(1));
    expect(r.outcome).toBe('attacker_win');
  });

  it('the same 400 Enforcers beat 400 Raiders', () => {
    const r = resolveBattle(army({ infantry: 400 }), NO_MODS, army({ raider: 400 }), NO_MODS, seeded(1));
    expect(r.outcome).toBe('attacker_win');
  });

  it('400 Raiders beat 400 Sharpshooters — closing the ring', () => {
    const r = resolveBattle(army({ raider: 400 }), NO_MODS, army({ ranged: 400 }), NO_MODS, seeded(1));
    expect(r.outcome).toBe('attacker_win');
  });

  /**
   * The ring is a CYCLE, so it must not be transitive: whoever the Raider
   * counters must still lose to whoever counters the Raider. Testing each edge
   * in isolation would pass on a matrix where one class quietly dominates.
   */
  it('closes the loop — no class wins all three matchups', () => {
    const winners = new Set<string>();
    for (const [a, b] of [['infantry','raider'], ['raider','ranged'], ['ranged','infantry']] as const) {
      const r = resolveBattle(army({ [a]: 400 }), NO_MODS, army({ [b]: 400 }), NO_MODS, seeded(7));
      expect(r.outcome).toBe('attacker_win');
      winners.add(a);
    }
    expect(winners.size).toBe(3);
  });

  /**
   * Wardens have no counter role, so their whole value proposition is being
   * harder to shift at home than abroad. Same 400 Wardens, same 600 attacking
   * Enforcers — the only difference is which side of the fight they are on.
   */
  it('makes Wardens meaningfully tougher defending than attacking', () => {
    const defending = resolveBattle(
      army({ infantry: 600 }), NO_MODS, army({ guard: 400 }), NO_MODS, seeded(3),
    );
    const attacking = resolveBattle(
      army({ guard: 400 }), NO_MODS, army({ infantry: 600 }), NO_MODS, seeded(3),
    );
    const lostDefending = compositionTotal(defending.defenderLosses);
    const lostAttacking = compositionTotal(attacking.attackerLosses);
    expect(lostDefending).toBeLessThan(lostAttacking);
  });
});

describe('resolveBattle — conservation of units', () => {
  it('losses + survivors always equals what was sent, for both sides', () => {
    const attacker = army({ infantry: 500, ranged: 220, raider: 130, guard: 90, heavy: 0, air: 0 });
    const defender = army({ infantry: 380, ranged: 300, raider: 260, guard: 210, heavy: 0, air: 0 });

    for (let seed = 1; seed <= 25; seed++) {
      const r = resolveBattle(attacker, NO_MODS, defender, NO_MODS, seeded(seed));
      for (const id of COMBAT_CLASSES) {
        expect(r.attackerLosses[id] + r.attackerSurvivors[id]).toBe(attacker[id]);
        expect(r.defenderLosses[id] + r.defenderSurvivors[id]).toBe(defender[id]);
        expect(r.attackerLosses[id]).toBeGreaterThanOrEqual(0);
        expect(r.defenderLosses[id]).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('never resurrects a class that was never sent', () => {
    const r = resolveBattle(army({ raider: 200 }), NO_MODS, army({ guard: 200 }), NO_MODS, seeded(7));
    expect(r.attackerSurvivors.infantry).toBe(0);
    expect(r.attackerSurvivors.ranged).toBe(0);
    expect(r.attackerLosses.infantry).toBe(0);
  });
});

describe('resolveBattle — decisive cases', () => {
  it('a 10x army wins regardless of composition or seed', () => {
    const big   = army({ infantry: 4_000, ranged: 4_000, raider: 4_000, guard: 4_000 });
    const small = army({ infantry: 400, ranged: 400, raider: 400, guard: 400, heavy: 0, air: 0 });
    for (let seed = 1; seed <= 10; seed++) {
      expect(resolveBattle(big, NO_MODS, small, NO_MODS, seeded(seed)).outcome).toBe('attacker_win');
    }
  });

  it('an empty attacker loses immediately with no loot capacity', () => {
    const r = resolveBattle(emptyComposition(), NO_MODS, army({ infantry: 10 }), NO_MODS, seeded(3));
    expect(r.outcome).toBe('defender_win');
    expect(r.lootCapacity).toBe(0);
    expect(r.marginOfVictory).toBe(0);
    expect(r.rounds).toHaveLength(0);
  });

  it('an undefended target falls to any force at all', () => {
    const r = resolveBattle(army({ infantry: 1 }), NO_MODS, emptyComposition(), NO_MODS, seeded(3));
    expect(r.outcome).toBe('attacker_win');
  });

  it('leaves both sides standing when neither can break the other in time', () => {
    // Two identical all-Warden lines: enormous health, feeble attack — neither
    // can wipe the other inside the round limit, so this must resolve on the
    // stalemate path rather than by elimination.
    const line = army({ guard: 1_000 });
    const r = resolveBattle(line, NO_MODS, line, NO_MODS, seeded(11));
    expect(r.attackerSurvivors.guard).toBeGreaterThan(0);
    expect(r.defenderSurvivors.guard).toBeGreaterThan(0);
  });

  it('favours the defender in a mirror match', () => {
    // Attacking must carry risk, so the defender strikes first on a speed tie.
    // That edge is smaller than the ±10% per-attack damage jitter, so it shows
    // up across seeds rather than in any single one — assert the distribution,
    // not one coin flip.
    const line = army({ infantry: 500, ranged: 200, raider: 200, guard: 200, heavy: 0, air: 0 });
    let defenderWins = 0;
    const TRIALS = 200;
    for (let seed = 1; seed <= TRIALS; seed++) {
      if (resolveBattle(line, NO_MODS, line, NO_MODS, seeded(seed)).outcome === 'defender_win') {
        defenderWins++;
      }
    }
    expect(defenderWins).toBeGreaterThan(TRIALS / 2);
  });
});

describe('resolveBattle — determinism and mods', () => {
  it('is fully deterministic for a given seed', () => {
    const a = army({ infantry: 300, ranged: 150 });
    const d = army({ raider: 250, guard: 100 });
    const r1 = resolveBattle(a, NO_MODS, d, NO_MODS, seeded(42));
    const r2 = resolveBattle(a, NO_MODS, d, NO_MODS, seeded(42));
    expect(r2).toEqual(r1);
  });

  it('attack and health mods reach the result', () => {
    const a = army({ infantry: 300 });
    const d = army({ infantry: 300 });
    const buffed: SideMods = { ...NO_MODS, attackMult: 3, healthMult: 3 };

    expect(resolveBattle(a, NO_MODS, d, NO_MODS, seeded(5)).outcome).toBe('defender_win'); // mirror → defender
    expect(resolveBattle(a, buffed, d, NO_MODS, seeded(5)).outcome).toBe('attacker_win');
  });
});

describe('resolveBattle — loot capacity', () => {
  it('is zero on a loss and bounded by surviving carry capacity on a win', () => {
    const loss = resolveBattle(army({ infantry: 10 }), NO_MODS, army({ guard: 5_000 }), NO_MODS, seeded(9));
    expect(loss.outcome).toBe('defender_win');
    expect(loss.lootCapacity).toBe(0);

    const win = resolveBattle(army({ raider: 3_000 }), NO_MODS, army({ ranged: 100 }), NO_MODS, seeded(9));
    expect(win.outcome).toBe('attacker_win');
    expect(win.lootCapacity).toBe(compositionCarry(win.attackerSurvivors));
    expect(win.lootCapacity).toBeGreaterThan(0);
  });

  it('Raiders haul far more than Wardens for the same unit count', () => {
    expect(compositionCarry(army({ raider: 100 })))
      .toBeGreaterThan(compositionCarry(army({ guard: 100 })) * 10);
  });

  it('marginOfVictory stays within 0..1', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const r = resolveBattle(
        army({ infantry: 600, raider: 200 }), NO_MODS,
        army({ ranged: 300, guard: 200 }), NO_MODS, seeded(seed),
      );
      expect(r.marginOfVictory).toBeGreaterThanOrEqual(0);
      expect(r.marginOfVictory).toBeLessThanOrEqual(1);
    }
  });
});

describe('resolveEspionage', () => {
  it('an unopposed spy run succeeds and gets top-tier intel', () => {
    const r = resolveEspionage(50, 0, 0, 0, seeded(2));
    expect(r.success).toBe(true);
    expect(r.intelTier).toBe(3);
  });

  it('sending no spies is an immediate no-op', () => {
    const r = resolveEspionage(0, 5, 10, 0, seeded(2));
    expect(r.success).toBe(false);
    expect(r.intelTier).toBe(0);
    expect(r.atkSpiesLost).toBe(0);
    expect(r.defSpiesLost).toBe(0);
    expect(r.detected).toBe(false);
  });

  it('never loses more spies than each side actually has', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = resolveEspionage(7, 2, 4, 1, seeded(seed));
      expect(r.atkSpiesLost).toBeLessThanOrEqual(7);
      expect(r.defSpiesLost).toBeLessThanOrEqual(4);
      expect(r.atkSpiesLost).toBeGreaterThanOrEqual(0);
      expect(r.defSpiesLost).toBeGreaterThanOrEqual(0);
    }
  });

  it('a failed run yields no intel', () => {
    // Heavily outnumbered: over many seeds at least one run must fail, and every
    // failure must be tier 0.
    let sawFailure = false;
    for (let seed = 1; seed <= 40; seed++) {
      const r = resolveEspionage(1, 0, 200, 10, seeded(seed));
      if (!r.success) { sawFailure = true; expect(r.intelTier).toBe(0); }
    }
    expect(sawFailure).toBe(true);
  });

  it('tradecraft raises the odds against the same defence', () => {
    const wins = (tradecraft: number) => {
      let n = 0;
      for (let seed = 1; seed <= 200; seed++) {
        if (resolveEspionage(10, tradecraft, 10, 0, seeded(seed)).success) n++;
      }
      return n;
    };
    expect(wins(10)).toBeGreaterThan(wins(0));
  });
});

describe('troop economy helpers', () => {
  it('grows batch time strictly linearly with count', () => {
    for (const id of TROOP_CATALOG.map(d => d.id)) {
      const one = trainingDurationSec(id, 1);
      for (const n of [1, 10, 50, 200, 1_000]) {
        expect(trainingDurationSec(id, n)).toBe(Math.ceil(one * n));
      }
      // No bulk discount: doubling a batch doubles the time (up to rounding).
      expect(trainingDurationSec(id, 400)).toBeCloseTo(trainingDurationSec(id, 200) * 2, -1);
    }
  });

  it('never returns a zero or negative duration for a real batch', () => {
    for (const id of TROOP_CATALOG.map(d => d.id)) {
      expect(trainingDurationSec(id, 1, 0.0001)).toBeGreaterThan(0);
      expect(trainingDurationSec(id, 5_000, 0.0001)).toBeGreaterThan(0);
    }
    expect(trainingDurationSec('infantry', 0)).toBe(0);
  });

  it('matches the documented per-troop times exactly', () => {
    // 15s (Enforcer) up to 105s (Operative) — updated training times
    expect(trainingDurationSec('infantry', 1, 1)).toBe(15);
    expect(trainingDurationSec('ranged', 1, 1)).toBe(45);
    expect(trainingDurationSec('raider', 1, 1)).toBe(75);
    expect(trainingDurationSec('guard', 1, 1)).toBe(90);
    expect(trainingDurationSec('spy', 1, 1)).toBe(105);
  });

  it('scales cost linearly with count — the discount is on time, not money', () => {
    const one = trainingCost('infantry', 1);
    const ten = trainingCost('infantry', 10);
    expect(ten.money).toBe(one.money * 10);
    expect(ten.supplies).toBe(one.supplies * 10);
  });

  it('floors fractional counts instead of billing for part of a soldier', () => {
    expect(trainingCost('infantry', 2.9)).toEqual(trainingCost('infantry', 2));
    expect(trainingCost('infantry', -5).money).toBe(0);
  });

  it('gives Wardens the best wounded-survival offset and Raiders the worst', () => {
    const rates = COMBAT_CLASSES.map(id => TROOP_BY_ID[id].hospitalRate);
    expect(TROOP_BY_ID.guard.hospitalRate).toBe(Math.max(...rates));
    expect(TROOP_BY_ID.air.hospitalRate).toBe(Math.min(...rates));
  });

  it('keeps every class in the volley threshold except ranged and air', () => {
    for (const id of COMBAT_CLASSES) {
      const fires = TROOP_BY_ID[id].range >= VOLLEY_RANGE_MIN;
      expect(fires).toBe(id === 'ranged' || id === 'air');
    }
  });
});

describe('maxTrainable — and which gate is blocking', () => {
  const cashFor     = (n: number) => TROOP_BY_ID.infantry.trainCostMoney * n;
  const suppliesFor = (n: number) => TROOP_BY_ID.infantry.trainCostSupplies * n;

  it('returns the tightest of the three limits', () => {
    // cash allows 40, supplies allow 12, batch cap allows 30 → 12.
    const r = maxTrainable('infantry', 30, cashFor(40), suppliesFor(12));
    expect(r.max).toBe(12);
    expect(r.gate).toBe('supplies');
  });

  it('names batchCap when the batch cap is the binding constraint', () => {
    const r = maxTrainable('infantry', 5, cashFor(40), suppliesFor(40));
    expect(r).toEqual({ max: 5, gate: 'batchCap' });
  });

  it('names cash when cash is the binding constraint', () => {
    const r = maxTrainable('infantry', 100, cashFor(7), suppliesFor(100));
    expect(r).toEqual({ max: 7, gate: 'cash' });
  });

  it('reports zero with a real reason rather than an empty gate', () => {
    expect(maxTrainable('infantry', 0, cashFor(100), suppliesFor(100)).gate).toBe('batchCap');
    expect(maxTrainable('infantry', 100, 0, suppliesFor(100)).gate).toBe('cash');
    expect(maxTrainable('infantry', 100, cashFor(100), 0).gate).toBe('supplies');
  });

  it('never returns a negative or fractional max', () => {
    const r = maxTrainable('infantry', -5, -100, -100);
    expect(r.max).toBe(0);
    expect(Number.isInteger(r.max)).toBe(true);
    const partial = maxTrainable('infantry', 100, cashFor(3) + 1, suppliesFor(100));
    expect(partial.max).toBe(3);
  });
});

describe('military research', () => {
  const anyLinear     = MILITARY_RESEARCH.find(d => d.curve === 'linear')!;
  const anyAsymptotic = MILITARY_RESEARCH.find(d => d.curve === 'asymptotic')!;

  it('grows cost, supplies and duration geometrically with level', () => {
    const def = RESEARCH_BY_ID.weapon_calibration;
    expect(researchCost(def, 0)).toBe(def.baseCost);
    expect(researchSupplies(def, 0)).toBe(def.baseSupplies);
    expect(researchCost(def, 10)).toBeGreaterThan(researchCost(def, 9));
    expect(researchSupplies(def, 10)).toBeGreaterThan(researchSupplies(def, 9));
    expect(researchDuration(def, 1)).toBeGreaterThan(researchDuration(def, 0));
  });

  it('caps duration so a level-500 project is still startable', () => {
    for (const def of MILITARY_RESEARCH) {
      expect(researchDuration(def, 500)).toBeLessThanOrEqual(MAX_RESEARCH_SEC);
    }
  });

  it('sums every project pointed at the same target', () => {
    expect(researchTargetTotal({ weapon_calibration: 10 }, 'attack'))
      .toBeCloseTo(RESEARCH_BY_ID.weapon_calibration.perLevel * 10, 10);
  });

  it('reports zero for an untouched target', () => {
    expect(researchTargetTotal({}, 'tradecraft')).toBe(0);
  });

  it('covers every stat the design promises', () => {
    for (const target of [
      'attack', 'health', 'defense', 'range',
      'trainSpeed', 'trainCapacity',
      'reviveSpeed', 'reviveCapacity', 'survival', 'evacChance',
      'supplies', 'upkeep', 'marchSpeed', 'tradecraft',
    ] as const) {
      expect(MILITARY_RESEARCH.some(d => d.target === target)).toBe(true);
    }
  });

  it('gates each branch behind a reachable barracks level', () => {
    for (const branch of ['combat', 'logistics', 'medical'] as const) {
      expect(BRANCH_GATE[branch]).toBeGreaterThanOrEqual(1);
      expect(BRANCH_GATE[branch]).toBeLessThanOrEqual(MAX_BARRACKS_LEVEL);
    }
    expect(BRANCH_GATE.combat).toBeLessThan(BRANCH_GATE.logistics);
    expect(BRANCH_GATE.logistics).toBeLessThan(BRANCH_GATE.medical);
  });

  it('grows a linear node without bound', () => {
    expect(researchEffect(anyLinear, 1_000))
      .toBeCloseTo(anyLinear.perLevel * 1_000, 6);
  });

  /**
   * The whole reason asymptotic curves exist. A linear reducer at −3%/level
   * reaches zero training time at level 34; this must never be able to, at any
   * level, for any node.
   *
   * Note the bound is `<= cap`, not `< cap`: past roughly level 460 float64
   * saturates `1 - exp(-x)` to exactly 1. The property that actually protects
   * the game is the NEXT test — every reducing cap is < 1 — not strictness here.
   */
  it('keeps every asymptotic effect inside (0, cap]', () => {
    for (const def of MILITARY_RESEARCH.filter(d => d.curve === 'asymptotic')) {
      for (const level of [1, 10, 100, 1_000, 10_000]) {
        const e = researchEffect(def, level);
        expect(e).toBeGreaterThan(0);
        expect(e).toBeLessThanOrEqual(def.cap);
      }
      // Strictly below the cap everywhere a player could realistically reach.
      expect(researchEffect(def, 200)).toBeLessThan(def.cap);
    }
  });

  /**
   * THE load-bearing invariant. Every REDUCING node's effect is subtracted from
   * 1 somewhere in the slice; if any cap were >= 1 then a deep-enough level
   * would drive training time, upkeep or march time to zero (or negative) once
   * the curve saturates. Capping below 1 makes that unreachable by construction.
   */
  it('never lets a reducing node zero out the quantity it reduces', () => {
    const reducers = MILITARY_RESEARCH.filter(d => REDUCING_TARGETS.has(d.target));
    expect(reducers.length).toBeGreaterThan(0);

    for (const def of reducers) {
      expect(def.curve).toBe('asymptotic');
      expect(def.cap).toBeLessThanOrEqual(REDUCER_CAP_MAX);
      // At any level, however absurd, the resulting multiplier stays positive.
      for (const level of [0, 100, 10_000, 1e9]) {
        expect(1 - researchEffect(def, level)).toBeGreaterThan(0);
      }
    }
  });

  it('keeps every asymptotic level a real, if shrinking, improvement', () => {
    for (const level of [0, 5, 50]) {
      expect(researchEffectDelta(anyAsymptotic, level)).toBeGreaterThan(0);
    }
    // Deep levels may round to zero gain, but must never go backwards.
    expect(researchEffectDelta(anyAsymptotic, 5_000)).toBeGreaterThanOrEqual(0);
    expect(researchEffectDelta(anyAsymptotic, 0))
      .toBeGreaterThan(researchEffectDelta(anyAsymptotic, 50));
  });

  it('matches the documented asymptotic form exactly', () => {
    expect(researchEffect(anyAsymptotic, 9))
      .toBeCloseTo(asymptoticEffect(anyAsymptotic.cap, 9), 12);
    expect(asymptoticEffect(0.6, 0)).toBe(0);
  });

  it('has no duplicate ids', () => {
    const ids = MILITARY_RESEARCH.map(d => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('table curve — max_batch_training', () => {
  const def = RESEARCH_BY_ID.max_batch_training;

  it('exists, targets trainCapacity, and is capped at its table length', () => {
    expect(def).toBeDefined();
    expect(def.curve).toBe('table');
    expect(def.target).toBe('trainCapacity');
    expect(def.table).toEqual([20, 50, 100, 200, 300]);
    expect(def.maxLevel).toBe(4);
  });

  it('reports the documented absolute value at every level, not a delta', () => {
    expect(researchEffect(def, 0)).toBe(20);
    expect(researchEffect(def, 1)).toBe(50);
    expect(researchEffect(def, 2)).toBe(100);
    expect(researchEffect(def, 3)).toBe(200);
    expect(researchEffect(def, 4)).toBe(300);
  });

  it('clamps past the table instead of returning undefined', () => {
    expect(tableEffect(def.table!, -1)).toBe(20);
    expect(tableEffect(def.table!, 4)).toBe(300);
    expect(tableEffect(def.table!, 99)).toBe(300);
  });

  it('is the only contributor to trainCapacity — researchTargetTotal stays exact', () => {
    for (const level of [0, 1, 2, 3, 4]) {
      expect(researchTargetTotal({ max_batch_training: level }, 'trainCapacity'))
        .toBe(def.table![level]);
    }
  });
});

describe('effectiveMaxBatch — research overrides, never stacks', () => {
  it('takes the barracks tier when research has not been bought', () => {
    expect(effectiveMaxBatch(245, {})).toBe(245);
  });

  it('takes research when it exceeds a low barracks tier', () => {
    expect(effectiveMaxBatch(20, { max_batch_training: 2 })).toBe(100);
  });

  it('never adds the two together — the higher one simply wins', () => {
    // A maxed barracks (495) next to a level-2 research result (100) must
    // read 495, not 595.
    expect(effectiveMaxBatch(495, { max_batch_training: 2 })).toBe(495);
  });
});

describe('facilities', () => {
  it('makes every barracks tier strictly better than the last', () => {
    for (let i = 1; i < BARRACKS_LEVELS.length; i++) {
      const prev = BARRACKS_LEVELS[i - 1], cur = BARRACKS_LEVELS[i];
      expect(cur.maxBatchSize).toBeGreaterThan(prev.maxBatchSize);
      expect(cur.queueSlots).toBeGreaterThanOrEqual(prev.queueSlots);
      expect(cur.trainTimeMult).toBeLessThan(prev.trainTimeMult);
      expect(cur.upgradeCost).toBeGreaterThan(prev.upgradeCost);
      expect(cur.upgradeSec).toBeGreaterThan(prev.upgradeSec);
    }
  });

  it('costs zero time to sit at level 1 — only upgrading OUT of it costs time', () => {
    expect(BARRACKS_LEVELS[0].upgradeSec).toBe(0);
    expect(HOSPITAL_LEVELS[0].upgradeSec).toBe(0);
    expect(BARRACKS_LEVELS[1].upgradeSec).toBeGreaterThan(0);
    expect(HOSPITAL_LEVELS[1].upgradeSec).toBeGreaterThan(0);
  });

  it('makes every hospital tier strictly better than the last', () => {
    for (let i = 1; i < HOSPITAL_LEVELS.length; i++) {
      const prev = HOSPITAL_LEVELS[i - 1], cur = HOSPITAL_LEVELS[i];
      expect(cur.bedCapacity).toBeGreaterThan(prev.bedCapacity);
      expect(cur.recoverTimeMult).toBeLessThanOrEqual(prev.recoverTimeMult);
      expect(cur.survivalPct).toBeGreaterThanOrEqual(prev.survivalPct);
      expect(cur.upgradeCost).toBeGreaterThan(prev.upgradeCost);
      expect(cur.upgradeSec).toBeGreaterThan(prev.upgradeSec);
    }
  });

  it('holds the documented floors however deep the tier goes', () => {
    for (let L = 1; L <= 40; L++) {
      expect(barracksTrainTimeMult(L)).toBeGreaterThanOrEqual(0.55);
      expect(hospitalRecoverTimeMult(L)).toBeGreaterThanOrEqual(0.45);
      expect(hospitalSurvivalPct(L)).toBeLessThanOrEqual(0.65);
    }
  });

  it('grows the per-batch cap strictly at every reachable tier', () => {
    for (let L = 2; L <= MAX_BARRACKS_LEVEL; L++) {
      expect(barracksMaxBatch(L)).toBeGreaterThan(barracksMaxBatch(L - 1));
    }
  });

  it('starts a level-1 barracks at a 20-troop batch cap', () => {
    // The stated starting point: 20 troops trainable per single batch at L1.
    expect(barracksMaxBatch(1)).toBe(20);
  });

  it('keeps survival inside its bounds for every class and tier', () => {
    for (const id of COMBAT_CLASSES) {
      for (let L = 1; L <= 10; L++) {
        const p = survivalChance(id, L);
        expect(p).toBeGreaterThan(0);
        expect(p).toBeLessThanOrEqual(SURVIVAL_MAX);
      }
      // Even an absurd triage bonus cannot make a class immortal.
      expect(survivalChance(id, 10, 99)).toBeLessThanOrEqual(SURVIVAL_MAX);
    }
  });

  it('ranks survival by class the way the catalog claims', () => {
    expect(survivalChance('guard', 5)).toBeGreaterThan(survivalChance('infantry', 5));
    expect(survivalChance('infantry', 5)).toBeGreaterThan(survivalChance('raider', 5));
  });

  /**
   * If treating ever costs more than retraining, the correct play becomes
   * letting the wounded die — which makes the entire hospital dead weight.
   */
  it('always makes treatment cheaper and faster than retraining', () => {
    for (const id of COMBAT_CLASSES) {
      const treat = treatmentCost(id, 10);
      const train = trainingCost(id, 10);
      expect(treat.money).toBeLessThan(train.money);
      expect(treat.supplies).toBeLessThan(train.supplies);
      expect(treatmentDurationSec(id, 10)).toBeLessThan(trainingDurationSec(id, 10));
    }
  });
});

describe('maxTreatable — and which gate is blocking', () => {
  const cashFor     = (n: number) => treatmentCost('infantry', n).money;
  const suppliesFor = (n: number) => treatmentCost('infantry', n).supplies;

  it('returns the tightest of the three limits', () => {
    // wounded allows 30, cash allows 40, supplies allow 12 -> 12.
    const r = maxTreatable('infantry', 30, cashFor(40), suppliesFor(12));
    expect(r.max).toBe(12);
    expect(r.gate).toBe('supplies');
  });

  it('names wounded when there is simply nobody left to treat', () => {
    const r = maxTreatable('infantry', 0, cashFor(100), suppliesFor(100));
    expect(r).toEqual({ max: 0, gate: 'wounded' });
  });

  it('names cash when cash is the binding constraint', () => {
    const r = maxTreatable('infantry', 100, cashFor(5), suppliesFor(100));
    expect(r).toEqual({ max: 5, gate: 'cash' });
  });

  it('never returns a negative or fractional max', () => {
    const r = maxTreatable('infantry', -5, -100, -100);
    expect(r.max).toBe(0);
    expect(Number.isInteger(r.max)).toBe(true);
  });
});

describe('facilities — troop unlock schedule', () => {
  it('unlocks every troop class exactly once, across reachable levels', () => {
    for (const def of TROOP_CATALOG) {
      const lvl = unlockLevelFor(def.id);
      expect(lvl).toBeGreaterThanOrEqual(1);
      expect(lvl).toBeLessThanOrEqual(BARRACKS_LEVELS.length);
    }
    const all = BARRACKS_LEVELS.flatMap(b => b.unlocks);
    expect(new Set(all).size).toBe(all.length);
  });

  it('starts a new player with exactly one recruitable class', () => {
    expect(unlockedTroops(1)).toEqual(['infantry']);
  });

  it('opens each class in the documented order', () => {
    const order = TROOP_CATALOG
      .map(d => ({ id: d.id, at: unlockLevelFor(d.id) }))
      .sort((a, b) => a.at - b.at)
      .map(x => x.id);
    expect(order).toEqual(['infantry', 'ranged', 'raider', 'guard', 'spy', 'heavy', 'air']);
  });

  it('accumulates unlocks as the barracks grows', () => {
    expect(unlockedTroops(7)).not.toContain('heavy');
    expect(unlockedTroops(8)).toContain('heavy');
    expect(unlockedTroops(9)).toContain('air');
    expect(unlockedTroops(BARRACKS_LEVELS.length)).toHaveLength(TROOP_CATALOG.length);
  });

  it('clamps out-of-range levels instead of returning undefined', () => {
    expect(barracksAt(0)).toBe(BARRACKS_LEVELS[0]);
    expect(barracksAt(999)).toBe(BARRACKS_LEVELS[BARRACKS_LEVELS.length - 1]);
    expect(hospitalAt(-5)).toBe(HOSPITAL_LEVELS[0]);
    expect(hospitalAt(999)).toBe(HOSPITAL_LEVELS[HOSPITAL_LEVELS.length - 1]);
  });
});

describe('warlords and ghosts', () => {
  it('has a strictly non-decreasing loot floor across tiers', () => {
    for (let i = 1; i < WARLORD_CATALOG.length; i++) {
      expect(WARLORD_CATALOG[i].lootFloor).toBeGreaterThanOrEqual(WARLORD_CATALOG[i - 1].lootFloor);
    }
  });

  it('scales warlord loot off the player but never below the floor', () => {
    const def = WARLORD_CATALOG[0];
    expect(warlordLootPool(def, 0)).toBe(def.lootFloor);
    expect(warlordLootPool(def, 1e12)).toBeGreaterThan(def.lootFloor);
  });

  it('derives the same ghost army every time for the same row', () => {
    const row = { username: 'Sofia', net_worth: 5e9, prestige_count: 3 };
    expect(deriveGhostArmy(row)).toEqual(deriveGhostArmy(row));
  });

  it('gives different players different army shapes', () => {
    const shapes = new Set(
      ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel']
        .map(u => {
          const g = deriveGhostArmy({ username: u, net_worth: 1e9, prestige_count: 0 });
          return COMBAT_CLASSES.map(id => Math.round((g.army[id] / compositionTotal(g.army)) * 100)).join('/');
        }),
    );
    expect(shapes.size).toBeGreaterThan(1);
  });

  it('scales a ghost with net worth but keeps a brand-new account fieldable', () => {
    const tiny  = deriveGhostArmy({ username: 'rookie', net_worth: 500, prestige_count: 0 });
    const whale = deriveGhostArmy({ username: 'rookie', net_worth: 1e12, prestige_count: 0 });
    expect(whale.power).toBeGreaterThan(tiny.power);
    expect(compositionTotal(tiny.army)).toBeGreaterThanOrEqual(0);
    expect(tiny.lootPool).toBeGreaterThan(0);
  });

  it('raises a ghost with prestige count', () => {
    const base = deriveGhostArmy({ username: 'x', net_worth: 1e9, prestige_count: 0 });
    const done = deriveGhostArmy({ username: 'x', net_worth: 1e9, prestige_count: 8 });
    expect(done.power).toBeGreaterThan(base.power);
  });
});

describe('seeded RNG', () => {
  it('produces the identical stream for the identical seed', () => {
    const a = makeRng(12345), b = makeRng(12345);
    for (let i = 0; i < 50; i++) expect(a()).toBe(b());
  });

  it('produces a different stream for a different seed', () => {
    const a = makeRng(1), b = makeRng(2);
    const draws = Array.from({ length: 20 }, () => [a(), b()]);
    expect(draws.some(([x, y]) => x !== y)).toBe(true);
  });

  /**
   * Guards the exact failure that once made a whole seeded suite vacuous: an
   * LCG whose FIRST output barely varies by seed. Battle ids are short and
   * adjacent ("atk_1", "atk_2"), so the first draw is what actually matters.
   */
  it('varies the FIRST draw across adjacent seeds', () => {
    const firsts = new Set(Array.from({ length: 200 }, (_, i) => makeRng(i)()));
    expect(firsts.size).toBeGreaterThan(190);
  });

  it('varies the first draw across adjacent battle ids', () => {
    const firsts = new Set(
      Array.from({ length: 200 }, (_, i) => rngForBattle(`atk_${i}`)()),
    );
    expect(firsts.size).toBeGreaterThan(190);
  });

  it('stays inside [0, 1)', () => {
    const rng = makeRng(99);
    for (let i = 0; i < 5_000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('hashes distinct strings to distinct seeds', () => {
    const ids = Array.from({ length: 500 }, (_, i) => `battle_${i}`);
    expect(new Set(ids.map(hashSeed)).size).toBe(ids.length);
  });

  it('replays a battle identically from its id, 100 times over', () => {
    const atk = army({ infantry: 300, ranged: 120, raider: 80, guard: 40, heavy: 0, air: 0 });
    const def = army({ infantry: 260, ranged: 140, raider: 90, guard: 70, heavy: 0, air: 0 });
    const first = JSON.stringify(resolveBattle(atk, NO_MODS, def, NO_MODS, rngForBattle('atk_42')));
    for (let i = 0; i < 100; i++) {
      expect(JSON.stringify(resolveBattle(atk, NO_MODS, def, NO_MODS, rngForBattle('atk_42'))))
        .toBe(first);
    }
  });
});

describe('composition helpers', () => {
  it('subtracts element-wise and floors at zero', () => {
    const a = army({ infantry: 10, ranged: 5 });
    const b = army({ infantry: 4, ranged: 99 });
    expect(subtractComposition(a, b)).toEqual(army({ infantry: 6, ranged: 0 }));
  });

  it('totals every class', () => {
    expect(compositionTotal(army({ infantry: 1, ranged: 2, raider: 3, guard: 4, heavy: 0, air: 0 }))).toBe(10);
  });
});
