import {
  resolveSupplyWindow, upkeepPerSec, admitCasualties, sampleBinomial,
  elapsedSeconds, DESERTION_ORDER, DESERTION_RATE_PER_MIN,
  type SupplyInputs, type TroopRoster,
} from './armyTick';
import { TROOP_BY_ID, TROOP_CATALOG, COMBAT_CLASSES } from './troops';
import { makeRng } from './combat';
import { survivalChance, hospitalBeds } from './facilities';

const roster = (p: Partial<TroopRoster> = {}): TroopRoster =>
  ({ infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0, spy: 0, ...p });

const total = (r: TroopRoster) => TROOP_CATALOG.reduce((s, d) => s + (r[d.id] ?? 0), 0);

const inputs = (over: Partial<SupplyInputs> = {}): SupplyInputs => ({
  troops: roster({ infantry: 100 }),
  supplies: 500,
  suppliesCap: 5_000,
  productionPerSec: 1,
  upkeepMult: 1,
  ...over,
});

describe('upkeepPerSec', () => {
  it('is zero for an empty roster', () => {
    expect(upkeepPerSec(roster())).toBe(0);
  });

  it('scales linearly with headcount', () => {
    const one = upkeepPerSec(roster({ infantry: 1 }));
    expect(upkeepPerSec(roster({ infantry: 50 }))).toBeCloseTo(one * 50, 10);
  });

  it('is reduced, but never zeroed, by Ration Efficiency', () => {
    const base = upkeepPerSec(roster({ infantry: 100 }), 1);
    const fed  = upkeepPerSec(roster({ infantry: 100 }), 0.5);
    expect(fed).toBeCloseTo(base * 0.5, 10);
    expect(fed).toBeGreaterThan(0);
  });
});

describe('resolveSupplyWindow — accrual', () => {
  it('is a no-op for a zero or negative window', () => {
    const before = inputs();
    for (const dt of [0, -1, -9999, NaN]) {
      const out = resolveSupplyWindow(before, dt);
      expect(out.supplies).toBe(before.supplies);
      expect(out.troops).toEqual(before.troops);
      expect(out.deserted).toBe(0);
    }
  });

  it('accrues the net surplus over the window', () => {
    const inp = inputs({ troops: roster(), productionPerSec: 2, supplies: 0 });
    expect(resolveSupplyWindow(inp, 100).supplies).toBeCloseTo(200, 6);
  });

  it('never exceeds the stockpile cap', () => {
    const inp = inputs({ troops: roster(), productionPerSec: 10, supplies: 0, suppliesCap: 300 });
    expect(resolveSupplyWindow(inp, 10_000).supplies).toBe(300);
  });

  it('clamps a stockpile that already sits above a lowered cap', () => {
    const inp = inputs({ troops: roster(), supplies: 9_999, suppliesCap: 800, productionPerSec: 0 });
    expect(resolveSupplyWindow(inp, 5).supplies).toBe(800);
  });

  it('drains without deserting while the stockpile lasts', () => {
    // 100 Enforcers eat more than production supplies.
    const inp = inputs({ troops: roster({ infantry: 100 }), productionPerSec: 0, supplies: 1_000 });
    const out = resolveSupplyWindow(inp, 60);
    expect(out.supplies).toBeLessThan(1_000);
    expect(out.supplies).toBeGreaterThan(0);
    expect(out.deserted).toBe(0);
    expect(total(out.troops)).toBe(100);
  });
});

describe('resolveSupplyWindow — starvation', () => {
  const starving = inputs({
    troops: roster({ infantry: 200, ranged: 50, guard: 20, spy: 5 }),
    supplies: 0,
    productionPerSec: 0,
  });

  it('deserts nobody when supplies are exactly zero but net is exactly zero', () => {
    const fed = inputs({ troops: roster({ infantry: 100 }), supplies: 0, productionPerSec: 0, upkeepMult: 0 });
    const out = resolveSupplyWindow(fed, 3_600);
    expect(out.deserted).toBe(0);
    expect(total(out.troops)).toBe(100);
  });

  it('deserts once the stockpile is dry and upkeep exceeds production', () => {
    const out = resolveSupplyWindow(starving, 600);
    expect(out.deserted).toBeGreaterThan(0);
    expect(out.supplies).toBe(0);
  });

  it('takes the cheapest class first', () => {
    // Enforcers are the cheapest, so they must be the ones walking.
    expect(DESERTION_ORDER[0]).toBe('infantry');
    expect(DESERTION_ORDER[DESERTION_ORDER.length - 1]).toBeTruthy();

    const out = resolveSupplyWindow(starving, 600);
    expect(out.desertedByClass.infantry).toBeGreaterThan(0);
    // Operatives are the most expensive — they should be untouched while
    // there are still cheap bodies to lose.
    expect(out.desertedByClass.spy).toBe(0);
    expect(out.troops.spy).toBe(5);
  });

  it('never drives any class below zero, however long the gap', () => {
    const out = resolveSupplyWindow(starving, 86_400 * 30);
    for (const d of TROOP_CATALOG) {
      expect(out.troops[d.id]).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(out.troops[d.id])).toBe(true);
    }
  });

  it('conserves headcount — everyone lost is accounted for as deserted', () => {
    const out = resolveSupplyWindow(starving, 7_200);
    expect(total(starving.troops) - total(out.troops)).toBe(out.deserted);
    expect(total(out.desertedByClass)).toBe(out.deserted);
  });

  it('stops deserting once the surviving roster can be fed again', () => {
    // Production supports a small force; a big one starves down to it.
    const inp = inputs({
      troops: roster({ infantry: 500 }),
      supplies: 0,
      productionPerSec: upkeepPerSec(roster({ infantry: 50 })),
    });
    const out = resolveSupplyWindow(inp, 86_400);
    expect(total(out.troops)).toBeGreaterThan(0);
    expect(upkeepPerSec(out.troops)).toBeLessThanOrEqual(inp.productionPerSec + 1e-9);
  });

  it('handles a roster starving all the way to zero without dividing by zero', () => {
    const inp = inputs({ troops: roster({ infantry: 3 }), supplies: 0, productionPerSec: 0 });
    const out = resolveSupplyWindow(inp, 86_400);
    expect(total(out.troops)).toBe(0);
    expect(out.deserted).toBe(3);
    expect(Number.isFinite(out.supplies)).toBe(true);
  });

  /**
   * The load-bearing test for the closed-form claim: one 24-hour call must land
   * in the same place as 1,440 one-minute calls. If desertion is ever made
   * rate-dependent in a way the bucket loop doesn't capture, this diverges.
   */
  it('matches a stepped one-minute-at-a-time simulation over 24 hours', () => {
    const start = inputs({
      troops: roster({ infantry: 400, ranged: 120, raider: 60, guard: 30, spy: 10 }),
      supplies: 2_000,
      suppliesCap: 16_000,
      productionPerSec: 0.9,
    });

    const closed = resolveSupplyWindow(start, 86_400);

    let stepped = { troops: { ...start.troops }, supplies: start.supplies };
    for (let i = 0; i < 1_440; i++) {
      const out = resolveSupplyWindow({ ...start, ...stepped }, 60);
      stepped = { troops: out.troops, supplies: out.supplies };
    }

    for (const d of TROOP_CATALOG) {
      expect(Math.abs(closed.troops[d.id] - stepped.troops[d.id])).toBeLessThanOrEqual(1);
    }
    expect(Math.abs(closed.supplies - stepped.supplies)).toBeLessThanOrEqual(1);
  });

  it('costs bounded work for an absurdly long gap', () => {
    const t0 = Date.now();
    resolveSupplyWindow(starving, 86_400 * 365);
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it('deserts at roughly the documented rate in the first minute', () => {
    const inp = inputs({ troops: roster({ infantry: 1_000 }), supplies: 0, productionPerSec: 0 });
    const out = resolveSupplyWindow(inp, 60);
    // 2% of 1,000 per minute.
    expect(out.deserted).toBe(Math.ceil(1_000 * DESERTION_RATE_PER_MIN));
  });
});

describe('sampleBinomial', () => {
  it('returns 0 and n at the degenerate probabilities', () => {
    const rng = makeRng(1);
    expect(sampleBinomial(100, 0, rng)).toBe(0);
    expect(sampleBinomial(100, 1, rng)).toBe(100);
  });

  it('never exceeds n or goes negative', () => {
    const rng = makeRng(5);
    for (const n of [0, 1, 7, 250, 10_000]) {
      const got = sampleBinomial(n, 0.5, rng);
      expect(got).toBeGreaterThanOrEqual(0);
      expect(got).toBeLessThanOrEqual(n);
    }
  });

  it('lands near the expectation over many trials', () => {
    const rng = makeRng(7);
    const draws = Array.from({ length: 200 }, () => sampleBinomial(100, 0.3, rng));
    const mean = draws.reduce((a, b) => a + b, 0) / draws.length;
    expect(mean).toBeGreaterThan(25);
    expect(mean).toBeLessThan(35);
  });

  it('is deterministic under a seeded rng', () => {
    expect(sampleBinomial(500, 0.4, makeRng(11))).toBe(sampleBinomial(500, 0.4, makeRng(11)));
  });
});

describe('admitCasualties', () => {
  const losses = { infantry: 40, ranged: 20, raider: 10, guard: 5, heavy: 0, air: 0 };

  it('accounts for every casualty exactly once', () => {
    for (let seed = 0; seed < 30; seed++) {
      const out = admitCasualties(
        { losses, hospitalLevel: 5, triageBonus: 0, evacChance: 0, freeBeds: 100 },
        makeRng(seed),
      );
      const admitted = COMBAT_CLASSES.reduce((s, id) => s + out.wounded[id], 0);
      const fallen = COMBAT_CLASSES.reduce((s, id) => s + losses[id], 0);
      expect(admitted + out.dead + out.bledOut).toBe(fallen);
    }
  });

  it('admits nobody when there are no beds, and reports them as bled out', () => {
    const out = admitCasualties(
      { losses, hospitalLevel: 9, triageBonus: 0, evacChance: 0, freeBeds: 0 },
      makeRng(3),
    );
    expect(COMBAT_CLASSES.reduce((s, id) => s + out.wounded[id], 0)).toBe(0);
    expect(out.bledOut).toBeGreaterThan(0);
  });

  it('never admits more than the free beds without an evac roll', () => {
    const out = admitCasualties(
      { losses, hospitalLevel: 10, triageBonus: 0.3, evacChance: 0, freeBeds: 7 },
      makeRng(4),
    );
    expect(COMBAT_CLASSES.reduce((s, id) => s + out.wounded[id], 0)).toBeLessThanOrEqual(7);
  });

  it('lets Rapid Evac save people a full ward otherwise would not', () => {
    const args = { losses, hospitalLevel: 10, triageBonus: 0.3, freeBeds: 0 };
    const without = admitCasualties({ ...args, evacChance: 0 }, makeRng(9));
    const with100 = admitCasualties({ ...args, evacChance: 1 }, makeRng(9));
    expect(COMBAT_CLASSES.reduce((s, id) => s + with100.wounded[id], 0))
      .toBeGreaterThan(COMBAT_CLASSES.reduce((s, id) => s + without.wounded[id], 0));
    expect(with100.bledOut).toBe(0);
  });

  it('separates the dead from the bled-out — they are different failures', () => {
    // A big ward and a terrible hospital: everyone who survives gets a bed,
    // so bledOut must be zero while dead is not.
    const out = admitCasualties(
      { losses, hospitalLevel: 1, triageBonus: 0, evacChance: 0, freeBeds: 1_000 },
      makeRng(2),
    );
    expect(out.bledOut).toBe(0);
    expect(out.dead).toBeGreaterThan(0);
  });

  it('saves more people at a better hospital', () => {
    const args = { losses: { infantry: 400, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 }, triageBonus: 0, evacChance: 0, freeBeds: 1_000 };
    const poor = admitCasualties({ ...args, hospitalLevel: 1 }, makeRng(6));
    const rich = admitCasualties({ ...args, hospitalLevel: 10 }, makeRng(6));
    expect(rich.wounded.infantry).toBeGreaterThan(poor.wounded.infantry);
    expect(survivalChance('infantry', 10)).toBeGreaterThan(survivalChance('infantry', 1));
  });

  it('is a no-op for a battle with no losses', () => {
    const out = admitCasualties(
      { losses: { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 }, hospitalLevel: 3, triageBonus: 0, evacChance: 0, freeBeds: hospitalBeds(3) },
      makeRng(1),
    );
    expect(out).toEqual({ wounded: { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 }, dead: 0, bledOut: 0 });
  });
});

describe('elapsedSeconds', () => {
  it('awards the real gap when the clock behaves', () => {
    expect(elapsedSeconds(1_000, 61_000, 3_600)).toBe(60);
  });

  it('awards nothing when the device clock moves backwards', () => {
    expect(elapsedSeconds(90_000, 1_000, 3_600)).toBe(0);
  });

  it('awards nothing for a zero gap, which is what makes the tick idempotent', () => {
    expect(elapsedSeconds(5_000, 5_000, 3_600)).toBe(0);
  });

  it('clamps a forward jump to the offline cap', () => {
    expect(elapsedSeconds(0, 86_400_000, 3_600)).toBe(3_600);
  });

  it('survives a corrupt or missing anchor', () => {
    expect(elapsedSeconds(NaN, 1_000, 3_600)).toBe(0);
    expect(elapsedSeconds(0, NaN, 3_600)).toBe(0);
  });
});
