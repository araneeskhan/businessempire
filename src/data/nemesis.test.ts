import {
  CHAPTERS, FINAL_CHAPTER, chapterFor, gateProgress, clampGrudge,
  skimFraction, skimMultiplier, nextRaidAt, raidTake, deriveValeArmy,
  grudgeAfterElapsed, grudgeAfterProgress, tauntFor, pushMessage, makeMessage,
  raidMessage, MAX_SKIM, MAX_CASH_TAKE, MAX_DIRTY_TAKE, MAX_GRUDGE, MAX_INBOX,
  type GateSnapshot,
} from './nemesis';
import { COMBAT_CLASSES } from './troops';
import { resolveBattle, NO_MODS, rngForBattle } from './combat';

const snap = (over: Partial<GateSnapshot> = {}): GateSnapshot => ({
  properties: 0, netWorth: 0, laundered: 0, infamy: 0,
  officials: 0, fleet: 0, troops: 0, battle: 0, ...over,
});

describe('chapters', () => {
  it('is a six-chapter arc, indexed 1..6 with no gaps', () => {
    expect(CHAPTERS).toHaveLength(6);
    expect(CHAPTERS.map(c => c.index)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(FINAL_CHAPTER).toBe(6);
  });

  it('escalates pressure monotonically across the arc', () => {
    const floors = CHAPTERS.map(c => c.pressure.skimBase);
    expect(floors).toEqual([...floors].sort((a, b) => a - b));
  });

  it('gates every chapter on a system that already exists', () => {
    const known = new Set(['properties', 'netWorth', 'laundered', 'infamy', 'officials', 'fleet', 'troops', 'battle']);
    for (const c of CHAPTERS) expect(known.has(c.gate.kind)).toBe(true);
  });

  it('ends on a battle', () => {
    expect(CHAPTERS[5].gate.kind).toBe('battle');
  });

  it('returns null for an out-of-range chapter', () => {
    expect(chapterFor(0)).toBeNull();
    expect(chapterFor(7)).toBeNull();
  });
});

describe('gateProgress', () => {
  it('reports progress against the chapter objective', () => {
    const g = gateProgress(CHAPTERS[0].gate, snap({ properties: 5 }));
    expect(g).toEqual({ current: 5, target: 25, pct: 0.2, met: false });
  });

  it('is met on reaching the target and clamps past it', () => {
    const g = gateProgress(CHAPTERS[0].gate, snap({ properties: 900 }));
    expect(g.met).toBe(true);
    expect(g.pct).toBe(1);
  });

  it('treats a missing stat as zero rather than NaN', () => {
    const g = gateProgress(CHAPTERS[0].gate, {} as GateSnapshot);
    expect(g.current).toBe(0);
    expect(g.pct).toBe(0);
  });
});

describe('skim', () => {
  // Rule 2: an uncapped drain can take income to zero and soft-lock the run.
  it('never exceeds the cap, at any chapter or grudge', () => {
    for (const c of CHAPTERS) {
      for (const g of [0, 25, 50, 75, 100, 1e6, -50, NaN]) {
        const f = skimFraction(c.index, g, false);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(MAX_SKIM);
      }
    }
  });

  it('is a multiplier that always leaves income positive', () => {
    for (const c of CHAPTERS) {
      const m = skimMultiplier(c.index, MAX_GRUDGE, false);
      expect(m).toBeGreaterThan(0);
      expect(m).toBeLessThanOrEqual(1);
    }
  });

  it('stops completely once Vale is dead', () => {
    expect(skimFraction(6, MAX_GRUDGE, true)).toBe(0);
    expect(skimMultiplier(6, MAX_GRUDGE, true)).toBe(1);
  });

  it('eases as grudge falls, so fighting back is legible', () => {
    expect(skimFraction(3, 0, false)).toBeLessThan(skimFraction(3, 100, false));
  });
});

describe('raidTake', () => {
  it('takes nothing once Vale is dead', () => {
    expect(raidTake(6, 100, 1e9, 1e9, true)).toEqual({ cash: 0, dirty: 0, empty: true });
  });

  it('takes nothing in a chapter that has no raids', () => {
    expect(CHAPTERS[0].pressure.raidEverySec).toBe(0);
    expect(raidTake(1, 100, 1e9, 1e9, false).empty).toBe(true);
  });

  it('never exceeds the per-raid ceilings', () => {
    for (const c of CHAPTERS) {
      const t = raidTake(c.index, MAX_GRUDGE, 1_000_000, 1_000_000, false);
      expect(t.cash).toBeLessThanOrEqual(1_000_000 * MAX_CASH_TAKE);
      expect(t.dirty).toBeLessThanOrEqual(1_000_000 * MAX_DIRTY_TAKE);
    }
  });

  // Rule 1. The signature is the guarantee: there is no vault parameter, so a
  // banked player must be able to reduce a raid to literally nothing.
  it('cannot touch banked money — an empty till yields an empty raid', () => {
    const t = raidTake(6, MAX_GRUDGE, 0, 0, false);
    expect(t).toEqual({ cash: 0, dirty: 0, empty: true });
  });

  it('hurts more the longer he is ignored', () => {
    const calm = raidTake(5, 0, 1e6, 1e6, false);
    const furious = raidTake(5, 100, 1e6, 1e6, false);
    expect(furious.cash).toBeGreaterThan(calm.cash);
  });

  it('never returns a negative or fractional take', () => {
    const t = raidTake(4, 60, -500, -500, false);
    expect(t.cash).toBe(0);
    expect(t.dirty).toBe(0);
    const u = raidTake(4, 60, 12_345.67, 8_910.11, false);
    expect(Number.isInteger(u.cash)).toBe(true);
    expect(Number.isInteger(u.dirty)).toBe(true);
  });
});

describe('nextRaidAt', () => {
  it('is null when he is dead or the chapter has no raids', () => {
    expect(nextRaidAt(5, 1000, true)).toBeNull();
    expect(nextRaidAt(1, 1000, false)).toBeNull();
  });

  it('shortens as the arc escalates', () => {
    const early = nextRaidAt(2, 0, false)!;
    const late = nextRaidAt(6, 0, false)!;
    expect(late).toBeLessThan(early);
  });
});

describe('grudge', () => {
  it('clamps to 0..100 and survives garbage', () => {
    expect(clampGrudge(-10)).toBe(0);
    expect(clampGrudge(1e9)).toBe(MAX_GRUDGE);
    expect(clampGrudge(NaN)).toBe(0);
  });

  it('compounds while he is ignored', () => {
    expect(grudgeAfterElapsed(0, 60_000)).toBeGreaterThan(0);
    expect(grudgeAfterElapsed(0, 60 * 60_000)).toBeLessThanOrEqual(MAX_GRUDGE);
  });

  it('falls when the player advances the objective', () => {
    expect(grudgeAfterProgress(50, 0.5)).toBeLessThan(50);
    expect(grudgeAfterProgress(5, 1)).toBe(0);
  });
});

describe('deriveValeArmy', () => {
  it('is deterministic — backing out and returning cannot re-roll him', () => {
    expect(deriveValeArmy(6, 1234)).toEqual(deriveValeArmy(6, 1234));
  });

  it('fields every combat class, so the counter ring cannot be solved once', () => {
    const a = deriveValeArmy(6, 5000);
    for (const id of ['infantry', 'ranged', 'raider', 'guard', 'heavy', 'air']) expect((a as any)[id]).toBeGreaterThanOrEqual(0);
  });

  it('never fields spies — they are excluded from every composition', () => {
    expect((deriveValeArmy(6, 5000) as Record<string, number>).spy).toBeUndefined();
  });

  it('scales with the player but keeps a floor for the under-strength', () => {
    const small = deriveValeArmy(6, 0);
    const large = deriveValeArmy(6, 20_000);
    expect(Object.values(small).reduce((s, n) => s + n, 0)).toBeGreaterThan(0);
    expect(Object.values(large).reduce((s, n) => s + n, 0))
      .toBeGreaterThan(Object.values(small).reduce((s, n) => s + n, 0));
  });

  it('fields a bigger force in the finale than in the siege', () => {
    const siege = Object.values(deriveValeArmy(5, 1000)).reduce((s, n) => s + n, 0);
    const finale = Object.values(deriveValeArmy(6, 1000)).reduce((s, n) => s + n, 0);
    expect(finale).toBeGreaterThan(siege);
  });

  // ── The bug this file exists to prevent ────────────────────────────────────
  // The first version derived his force as `playerTroops × 1.85`, which makes
  // him permanently 85% larger than whatever you bring — the finale was
  // unwinnable at ANY army size, and the arc had no ending. `rivals.ts`
  // documents the identical failure for net worth.
  // The wall is ~1.2k troops, so 1,000 is deliberately NOT in this list — being
  // out-numbered right up to the wall is the point of it. What must hold is
  // that building past it actually works.
  it('does not scale 1:1 with the player — you must be able to out-build him', () => {
    for (const troops of [2_000, 10_000, 100_000]) {
      const size = Object.values(deriveValeArmy(6, troops)).reduce((s, n) => s + n, 0);
      expect(size).toBeLessThan(troops);
    }
  });

  it('grows slower than the player does, so the gap widens as you build', () => {
    const ratio = (t: number) =>
      Object.values(deriveValeArmy(6, t)).reduce((s, n) => s + n, 0) / t;
    expect(ratio(100_000)).toBeLessThan(ratio(2_000));
  });

  it('is still a real wall for a player who only just met the gate', () => {
    // Chapter 5 asks for 200 troops; arriving with exactly that must not be a
    // walkover, or the objective is decoration.
    const size = Object.values(deriveValeArmy(5, 200)).reduce((s, n) => s + n, 0);
    expect(size).toBeGreaterThan(200);
  });

  it('is actually beatable once the player has built past the wall', () => {
    const attacker = { infantry: 1600, ranged: 1200, raider: 800, guard: 800, heavy: 0, air: 0 };
    const troops = Object.values(attacker).reduce((s, n) => s + n, 0);
    const defender = deriveValeArmy(6, troops);
    // Seeded, so this is a fact about the tuning rather than a flaky roll.
    const result = resolveBattle(attacker, NO_MODS, defender, NO_MODS, rngForBattle('vale-finale-tuning'));
    expect(result.outcome).toBe('attacker_win');
  });
});

describe('inbox', () => {
  it('picks taunts deterministically and stays in range', () => {
    for (let i = 0; i < 50; i++) {
      const t = tauntFor(3, i);
      expect(typeof t).toBe('string');
      expect(t.length).toBeGreaterThan(0);
      expect(tauntFor(3, i)).toBe(t);
    }
  });

  it('falls back rather than crashing on an unknown chapter', () => {
    expect(typeof tauntFor(99, 0)).toBe('string');
  });

  it('de-duplicates by id so one tick cannot spam the inbox', () => {
    const m = makeMessage('taunt', 1000, 2, 'hello', 1);
    const once = pushMessage([], m);
    expect(pushMessage(once, m)).toBe(once);
  });

  it('caps the inbox so a long save cannot grow it without bound', () => {
    let box: ReturnType<typeof pushMessage> = [];
    for (let i = 0; i < MAX_INBOX * 3; i++) {
      box = pushMessage(box, makeMessage('taunt', i, 1, 'x', i));
    }
    expect(box).toHaveLength(MAX_INBOX);
    // Newest first.
    expect(box[0].at).toBeGreaterThan(box[box.length - 1].at);
  });

  it('says so explicitly when banking defeated the raid', () => {
    const msg = raidMessage({ cash: 0, dirty: 0, empty: true }, n => `$${n}`);
    expect(msg).toMatch(/Banked money/i);
  });

  it('reports what was taken and reassures about the vault', () => {
    const msg = raidMessage({ cash: 500, dirty: 200, empty: false }, n => `$${n}`);
    expect(msg).toContain('$500');
    expect(msg).toContain('$200');
    expect(msg).toMatch(/vault held/i);
  });
});
