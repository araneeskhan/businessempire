import {
  threatFromRatio, bestCounter, haulShortfall, haulFraction, suggestForce,
  THREAT_BANDS, THREAT_RANK, THREAT_LABEL, THREAT_BLURB, GARRISON_RESERVE,
  espionageForecast, spiesForTier, spyVerdictFromChance,
  SPY_VERDICT_LABEL, INTEL_TIER_UNLOCK, INTEL_TIER_FOR_VERDICT,
  type ThreatLevel,
} from './warRoom';
import {
  compositionPower, DEFENDER_HOME_DEFENSE,
  espionageScore, espionageSuccessChance,
  SPY_DEF_SCORE_FLOOR, SPY_SUCCESS_FLOOR, SPY_SUCCESS_CEIL,
  type ArmyComposition,
} from './combat';
import { COMBAT_CLASSES } from './troops';

const army = (o: Partial<ArmyComposition> = {}): ArmyComposition =>
  ({ infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0, ...o });

describe('threatFromRatio', () => {
  it('refuses to guess when the target has not been scouted', () => {
    // A verdict invented from no information is worse than none, because the
    // player will march on it.
    expect(threatFromRatio(1e9, 1, false)).toBe('unknown');
    expect(threatFromRatio(0, 1e9, false)).toBe('unknown');
  });

  it('never calls a hopeless fight anything but hopeless', () => {
    expect(threatFromRatio(10, 1000, true)).toBe('suicide');
    expect(threatFromRatio(0, 100, true)).toBe('suicide');
  });

  it('walks the ladder monotonically as the attacker grows', () => {
    const seen: ThreatLevel[] = [];
    for (const p of [10, 100, 500, 900, 1300, 2000, 5000]) {
      seen.push(threatFromRatio(p, 1000, true));
    }
    const ranks = seen.map(l => THREAT_RANK[l]);
    // Ranks go from worst (4) to best (0) — never backwards.
    for (let i = 1; i < ranks.length; i++) {
      expect(ranks[i]).toBeLessThanOrEqual(ranks[i - 1]);
    }
  });

  /**
   * The band that matters. `combat.ts` gives the DEFENDER a 1.20 home bonus,
   * so equal raw power is not an even fight — calling it one would send
   * players into a loss the screen had told them was a coin flip.
   */
  it('does not call raw parity an even fight, because the defender is dug in', () => {
    expect(threatFromRatio(1000, 1000, true)).toBe('hard');
    const evenBand = THREAT_BANDS.find(b => b.level === 'even')!;
    expect(evenBand.min).toBeGreaterThanOrEqual(DEFENDER_HOME_DEFENSE - 0.05);
  });

  it('treats an undefended target as a walkover', () => {
    expect(threatFromRatio(1, 0, true)).toBe('walkover');
  });

  it('has a label and a blurb for every level it can return', () => {
    const levels: ThreatLevel[] = ['suicide', 'hard', 'even', 'favoured', 'walkover', 'unknown'];
    for (const l of levels) {
      expect(THREAT_LABEL[l].length).toBeGreaterThan(0);
      expect(THREAT_BLURB[l].length).toBeGreaterThan(0);
    }
  });
});

describe('bestCounter', () => {
  it('picks the class that beats what the enemy actually fields', () => {
    // Enforcers (infantry) are beaten by Sharpshooters (ranged).
    expect(bestCounter(army({ infantry: 100 }))).toBe('ranged');
    // Sharpshooters are beaten by Raiders.
    expect(bestCounter(army({ ranged: 100 }))).toBe('raider');
    // Raiders are beaten by Enforcers.
    expect(bestCounter(army({ raider: 100 }))).toBe('infantry');
  });

  it('weights by how much of each class there is, not just presence', () => {
    // A token Raider force alongside a huge Sharpshooter block: the answer is
    // still the counter to Sharpshooters.
    expect(bestCounter(army({ ranged: 500, raider: 5 }))).toBe('raider');
  });

  it('always returns something, even against an empty army', () => {
    expect(bestCounter(army())).not.toBeNull();
  });
});

describe('the haul', () => {
  /**
   * You can win a raid and leave most of the money on the floor — the loot
   * pool is fixed but `carryCapacity` is per unit. The planner never said so,
   * so the only way to learn the rule was to win and wonder about the payout.
   */
  it('reports what a force cannot carry', () => {
    expect(haulShortfall(400, 1000)).toBe(600);
    expect(haulShortfall(1000, 1000)).toBe(0);
    expect(haulShortfall(5000, 1000)).toBe(0);
  });

  it('reports the carryable share as a fraction', () => {
    expect(haulFraction(250, 1000)).toBe(0.25);
    expect(haulFraction(5000, 1000)).toBe(1);
  });

  it('treats a worthless target as fully carryable rather than dividing by zero', () => {
    expect(haulFraction(0, 0)).toBe(1);
    expect(Number.isFinite(haulFraction(0, 0))).toBe(true);
  });
});

describe('suggestForce', () => {
  const held = { infantry: 1000, ranged: 1000, raider: 1000, guard: 1000, heavy: 0, air: 0 };

  it('leads with the counter to what the enemy fields', () => {
    const f = suggestForce(held, army({ infantry: 500 }), compositionPower, 1e9);
    // Ranged counters infantry, so it must be the largest contingent.
    const biggest = COMBAT_CLASSES.reduce((a, b) => (f[a] >= f[b] ? a : b));
    expect(biggest).toBe('ranged');
  });

  /**
   * An empty barracks is what turns a counter-raid from annoying into
   * catastrophic, so the suggestion always leaves a garrison behind.
   */
  it('never proposes marching the entire army', () => {
    const f = suggestForce(held, army({ infantry: 500 }), compositionPower, 1e12);
    for (const id of COMBAT_CLASSES) {
      expect(f[id]).toBeLessThanOrEqual(Math.floor(held[id] * (1 - GARRISON_RESERVE)));
    }
  });

  it('never proposes troops the player does not have', () => {
    const thin = { infantry: 7, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };
    const f = suggestForce(thin, army({ raider: 100 }), compositionPower, 1e9);
    for (const id of COMBAT_CLASSES) {
      expect(f[id]).toBeLessThanOrEqual(thin[id]);
    }
  });

  it('stays under the requested power budget when one exists', () => {
    const target = compositionPower(army({ infantry: 50 }));
    const f = suggestForce(held, army({ infantry: 500 }), compositionPower, target);
    // Within one unit of the budget — the search is integral, so it can land
    // just under but never wildly over.
    expect(compositionPower(f)).toBeLessThanOrEqual(target * 1.05);
  });

  it('proposes SOMETHING whenever the player has any troops at all', () => {
    const one = { infantry: 1, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };
    const f = suggestForce(one, army({ raider: 10 }), compositionPower, 1e9);
    expect(COMBAT_CLASSES.reduce((n, id) => n + f[id], 0)).toBeGreaterThan(0);
  });

  it('proposes nothing when the barracks is empty', () => {
    const none = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };
    const f = suggestForce(none, army({ raider: 10 }), compositionPower, 1e9);
    expect(COMBAT_CLASSES.reduce((n, id) => n + f[id], 0)).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// ESPIONAGE FORECAST
// ─────────────────────────────────────────────────────────────────────────────

describe('espionageForecast', () => {
  it('reports no plan when no team is assigned', () => {
    const f = espionageForecast(0, 0, 5);
    expect(f.verdict).toBe('none');
    expect(f.tier).toBe(0);
    expect(f.expectedLosses).toBe(0);
    expect(f.unlocksVerdict).toBe(false);
  });

  it('quotes the SAME odds resolveEspionage rolls against', () => {
    // The whole reason the constants were hoisted out of combat.ts. If this
    // drifts, the screen is lying to the player about a die it does not throw.
    for (const [spies, def] of [[1, 0], [4, 3], [20, 5], [3, 40]] as const) {
      const f = espionageForecast(spies, 0, def);
      const expected = espionageSuccessChance(
        espionageScore(spies, 0),
        Math.max(SPY_DEF_SCORE_FLOOR, espionageScore(def, 0)),
      );
      expect(f.successChance).toBeCloseTo(expected, 10);
    }
  });

  it('is monotonic — more operatives never lowers the odds or the tier', () => {
    let lastChance = -1;
    let lastTier = -1;
    for (let n = 1; n <= 120; n++) {
      const f = espionageForecast(n, 0, 12);
      expect(f.successChance).toBeGreaterThanOrEqual(lastChance);
      expect(f.tier).toBeGreaterThanOrEqual(lastTier);
      lastChance = f.successChance;
      lastTier = f.tier;
    }
  });

  it('never promises a certainty in either direction', () => {
    expect(espionageForecast(1, 0, 100_000).successChance).toBeGreaterThanOrEqual(SPY_SUCCESS_FLOOR);
    expect(espionageForecast(100_000, 0, 0).successChance).toBeLessThanOrEqual(SPY_SUCCESS_CEIL);
  });

  it('never predicts losing more operatives than were sent', () => {
    for (const n of [1, 2, 7, 50, 999]) {
      for (const def of [0, 1, 9, 500]) {
        const f = espionageForecast(n, 0, def);
        expect(f.expectedLosses).toBeLessThanOrEqual(n);
        expect(f.expectedLosses).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('predicts heavier losses against heavier counter-intelligence', () => {
    const easy = espionageForecast(20, 0, 1);
    const hard = espionageForecast(20, 0, 60);
    expect(hard.expectedLosses).toBeGreaterThan(easy.expectedLosses);
  });

  it('Tradecraft research makes the same team go further', () => {
    const raw = espionageForecast(10, 0, 10);
    const trained = espionageForecast(10, 5, 10);
    expect(trained.successChance).toBeGreaterThan(raw.successChance);
    expect(trained.tier).toBeGreaterThanOrEqual(raw.tier);
  });

  it('flags unlocksVerdict on exactly the tier TargetsTab gates on', () => {
    // ⚠️ The bug this whole module exists to surface: a SUCCESSFUL tier-1 run
    // leaves the target card reading "Unscouted", and nothing said so.
    for (const n of [1, 3, 8, 25, 90]) {
      const f = espionageForecast(n, 0, 10);
      expect(f.unlocksVerdict).toBe(f.tier >= INTEL_TIER_FOR_VERDICT);
    }
    expect(espionageForecast(1, 0, 40).unlocksVerdict).toBe(false);
    expect(espionageForecast(400, 0, 40).unlocksVerdict).toBe(true);
  });
});

describe('spiesForTier', () => {
  it('returns a team that actually reaches the tier it promises', () => {
    for (const def of [0, 1, 4, 17, 60, 250]) {
      for (const tier of [2, 3] as const) {
        for (const tc of [0, 3, 10]) {
          const n = spiesForTier(tier, tc, def);
          expect(espionageForecast(n, tc, def).tier).toBeGreaterThanOrEqual(tier);
        }
      }
    }
  });

  it('returns the MINIMUM such team — one fewer misses the tier', () => {
    for (const def of [1, 4, 17, 60]) {
      for (const tier of [2, 3] as const) {
        const n = spiesForTier(tier, 0, def);
        if (n > 1) {
          expect(espionageForecast(n - 1, 0, def).tier).toBeLessThan(tier);
        }
      }
    }
  });

  it('never proposes sending nobody', () => {
    expect(spiesForTier(2, 0, 0)).toBeGreaterThanOrEqual(1);
    expect(spiesForTier(3, 99, 0)).toBeGreaterThanOrEqual(1);
  });

  it('costs more against a better-defended target', () => {
    expect(spiesForTier(2, 0, 50)).toBeGreaterThan(spiesForTier(2, 0, 5));
    expect(spiesForTier(3, 0, 20)).toBeGreaterThan(spiesForTier(2, 0, 20));
  });
});

describe('spyVerdictFromChance', () => {
  it('is monotonic across the whole 0–1 range', () => {
    const rank: Record<string, number> = { blown: 0, risky: 1, even: 2, likely: 3, certain: 4 };
    let last = -1;
    for (let c = 0; c <= 1.0001; c += 0.01) {
      const r = rank[spyVerdictFromChance(c)];
      expect(r).toBeGreaterThanOrEqual(last);
      last = r;
    }
  });

  it('labels and unlock blurbs are exhaustive', () => {
    for (const v of ['none', 'blown', 'risky', 'even', 'likely', 'certain'] as const) {
      expect(SPY_VERDICT_LABEL[v]).toBeTruthy();
    }
    for (const t of [0, 1, 2, 3] as const) {
      expect(INTEL_TIER_UNLOCK[t]).toBeTruthy();
    }
  });
});
