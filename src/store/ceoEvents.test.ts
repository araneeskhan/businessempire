import { applyCeoEffects } from './slices/ceoEventsSlice';
import {
  CEO_EVENTS, CEO_EFFECT_BOUNDS, CEO_EVENT_RECENT_MEMORY,
  describeCeoEffect, summarizeCeoOutcome, drawCeoEvent,
  CEO_EVENT_MIN_INTERVAL_SEC, CEO_EVENT_FIRE_CHANCE,
  type CeoEffect,
} from '../data/ceoEvents';
import { D } from '../lib/num';
import type { GameState } from './types';

/** Minimal fixture — only the fields applyCeoEffects actually reads. */
function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    money: D(0),
    totalEarned: D(0),
    dirtyMoney: 0,
    xp: 0,
    prestigeTokens: 0,
    influence: 0,
    reputation: 50,
    govTrust: 50,
    suspicionPoints: 0,
    heat: 0,
    wantedLevel: 0,
    ...overrides,
  } as unknown as GameState;
}

/** $1/sec keeps "minutes of income" arithmetic readable: 1 min === $60. */
const IPS = 1;

describe('applyCeoEffects — economy', () => {
  it('applies a crisis across property, transport, and army resources with bounds', () => {
    const state = makeState({
      ownedProperties: { apartment: { id: 'apartment', count: 1, upgradeLevel: 0, hasManager: false, upgradeCost: 10, nextCost: 10, condition: 95 } },
      fuelCapacity: 1000, fuelReserve: 100,
      supplies: 90, suppliesCap: () => 100,
    });
    const { updates } = applyCeoEffects(state, [
      { kind: 'propertyCondition', amount: 20 },
      { kind: 'fleetFuelPercent', percent: -20 },
      { kind: 'armySuppliesPercent', percent: 20 },
    ], IPS);
    expect(updates.ownedProperties?.apartment.condition).toBe(100);
    expect(updates.fuelReserve).toBe(0);
    expect(updates.supplies).toBe(100);
  });
  it('pays cashMinutes as income × 60 × minutes, and credits lifetime earnings', () => {
    const { updates } = applyCeoEffects(makeState(), [{ kind: 'cashMinutes', minutes: 25 }], IPS);
    expect((updates.money as any).toNumber()).toBeCloseTo(1500, 5);
    expect((updates.totalEarned as any).toNumber()).toBeCloseTo(1500, 5);
  });

  /**
   * Regression for the whole point of this rewrite: costs used to live in an
   * unreachable branch and never ran. A negative cashMinutes must actually
   * remove money.
   */
  it('charges a negative cashMinutes instead of silently ignoring it', () => {
    const state = makeState({ money: D(10_000) });
    const { updates } = applyCeoEffects(state, [{ kind: 'cashMinutes', minutes: -15 }], IPS);
    expect((updates.money as any).toNumber()).toBeCloseTo(10_000 - 900, 5);
  });

  it('never rewinds totalEarned when charging a cost', () => {
    const state = makeState({ money: D(10_000), totalEarned: D(50_000) });
    const { updates } = applyCeoEffects(state, [{ kind: 'cashMinutes', minutes: -15 }], IPS);
    expect((updates.totalEarned as any).toNumber()).toBeCloseTo(50_000, 5);
  });

  it('clamps a cost at zero rather than pushing the balance negative', () => {
    const state = makeState({ money: D(100) });
    const { updates } = applyCeoEffects(state, [{ kind: 'cashMinutes', minutes: -60 }], IPS);
    expect((updates.money as any).toNumber()).toBe(0);
  });

  it('routes incomeSurge through the surge list, never a direct state write', () => {
    const { updates, surges } = applyCeoEffects(
      makeState(), [{ kind: 'incomeSurge', mult: 1.5, minutes: 20 }], IPS,
    );
    expect(surges).toEqual([{ mult: 1.5, durationMs: 20 * 60_000 }]);
    expect(updates).not.toHaveProperty('incomeSurgeMult');
    expect(updates).not.toHaveProperty('activeSurges');
  });

  it('adds dirty money separately from clean money', () => {
    const { updates } = applyCeoEffects(makeState(), [{ kind: 'dirtyMinutes', minutes: 40 }], IPS);
    expect(updates.dirtyMoney).toBeCloseTo(2400, 5);
    expect(updates).not.toHaveProperty('money');
  });
});

describe('applyCeoEffects — standing, clamping and accumulation', () => {
  it.each([
    ['reputation', 'reputation'],
    ['govTrust',   'govTrust'],
    ['suspicion',  'suspicionPoints'],
    ['heat',       'heat'],
    ['wanted',     'wantedLevel'],
  ] as const)('routes %s to the %s field', (kind, field) => {
    const { updates } = applyCeoEffects(makeState(), [{ kind, amount: 1 } as CeoEffect], IPS);
    expect(updates).toHaveProperty(field);
  });

  it('clamps every standing stat to its declared bounds', () => {
    const hi = applyCeoEffects(makeState({ reputation: 95, govTrust: 95, suspicionPoints: 95, heat: 95, wantedLevel: 4 }), [
      { kind: 'reputation', amount: 50 }, { kind: 'govTrust', amount: 50 },
      { kind: 'suspicion',  amount: 50 }, { kind: 'heat',     amount: 50 },
      { kind: 'wanted',     amount: 50 },
    ], IPS).updates;
    expect(hi.reputation).toBe(CEO_EFFECT_BOUNDS.reputation.max);
    expect(hi.govTrust).toBe(CEO_EFFECT_BOUNDS.govTrust.max);
    expect(hi.suspicionPoints).toBe(CEO_EFFECT_BOUNDS.suspicion.max);
    expect(hi.heat).toBe(CEO_EFFECT_BOUNDS.heat.max);
    expect(hi.wantedLevel).toBe(CEO_EFFECT_BOUNDS.wanted.max);

    const lo = applyCeoEffects(makeState({ reputation: 2, govTrust: 2, suspicionPoints: 2, heat: 2, wantedLevel: 1 }), [
      { kind: 'reputation', amount: -50 }, { kind: 'govTrust', amount: -50 },
      { kind: 'suspicion',  amount: -50 }, { kind: 'heat',     amount: -50 },
      { kind: 'wanted',     amount: -50 },
    ], IPS).updates;
    expect(lo.reputation).toBe(0);
    expect(lo.govTrust).toBe(0);
    expect(lo.suspicionPoints).toBe(0);
    expect(lo.heat).toBe(0);
    expect(lo.wantedLevel).toBe(0);
  });

  /** Clamping per-effect would let +50/−50 from 95 land at 50 instead of 95. */
  it('accumulates repeats on one stat before clamping, not after each', () => {
    const { updates } = applyCeoEffects(makeState({ reputation: 95 }), [
      { kind: 'reputation', amount: 50 },
      { kind: 'reputation', amount: -50 },
    ], IPS);
    expect(updates.reputation).toBe(95);
  });

  it('leaves untouched stats out of the patch entirely', () => {
    const { updates } = applyCeoEffects(makeState(), [{ kind: 'heat', amount: 5 }], IPS);
    expect(updates).toHaveProperty('heat');
    expect(updates).not.toHaveProperty('reputation');
    expect(updates).not.toHaveProperty('govTrust');
    expect(updates).not.toHaveProperty('money');
  });

  it('applies a mixed gain-and-cost outcome in full', () => {
    const { updates } = applyCeoEffects(makeState({ money: D(0) }), [
      { kind: 'cashMinutes', minutes: 25 },
      { kind: 'suspicion',   amount: 15 },
      { kind: 'reputation',  amount: -8 },
    ], IPS);
    expect((updates.money as any).toNumber()).toBeCloseTo(1500, 5);
    expect(updates.suspicionPoints).toBe(15);
    expect(updates.reputation).toBe(42);
  });
});

describe('describeCeoEffect — tone', () => {
  it('treats gaining suspicion, heat and wanted level as BAD, losing them as GOOD', () => {
    expect(describeCeoEffect({ kind: 'suspicion', amount: 20 }).tone).toBe('bad');
    expect(describeCeoEffect({ kind: 'suspicion', amount: -20 }).tone).toBe('good');
    expect(describeCeoEffect({ kind: 'heat', amount: 20 }).tone).toBe('bad');
    expect(describeCeoEffect({ kind: 'heat', amount: -20 }).tone).toBe('good');
    expect(describeCeoEffect({ kind: 'wanted', amount: 1 }).tone).toBe('bad');
    expect(describeCeoEffect({ kind: 'wanted', amount: -1 }).tone).toBe('good');
  });

  it('treats gaining reputation and trust as GOOD, losing them as BAD', () => {
    expect(describeCeoEffect({ kind: 'reputation', amount: 8 }).tone).toBe('good');
    expect(describeCeoEffect({ kind: 'reputation', amount: -8 }).tone).toBe('bad');
    expect(describeCeoEffect({ kind: 'govTrust', amount: 6 }).tone).toBe('good');
    expect(describeCeoEffect({ kind: 'govTrust', amount: -6 }).tone).toBe('bad');
  });

  it('signs every numeric effect so a cost never reads as a gain', () => {
    expect(describeCeoEffect({ kind: 'cashMinutes', minutes: -10 }).text).toContain('-10');
    expect(describeCeoEffect({ kind: 'cashMinutes', minutes: 10 }).text).toContain('+10');
  });
});

describe('CEO_EVENTS catalogue integrity', () => {
  it('has unique ids and valid weights, with a scripted introductory briefing', () => {
    const ids = CEO_EVENTS.map(e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of CEO_EVENTS) {
      if (e.id === 'empire_debut') expect(e.weight).toBe(0);
      else expect(e.weight).toBeGreaterThan(0);
    }
  });

  /**
   * The whole reason the old model broke: an outcome must be able to express
   * "gain X, pay Y". If no event actually uses a multi-effect outcome, the
   * dilemmas have quietly decayed back into freebies.
   */
  it('has real tradeoffs — most accepts carry at least one cost', () => {
    const withCost = CEO_EVENTS.filter(e =>
      e.accept.effects.some(x => describeCeoEffect(x).tone === 'bad'));
    expect(withCost.length).toBeGreaterThanOrEqual(CEO_EVENTS.length / 2);
  });

  it('never leaves both sides of a dilemma empty', () => {
    for (const e of CEO_EVENTS) {
      expect(e.accept.effects.length + e.decline.effects.length).toBeGreaterThan(0);
    }
  });

  it('summarises an empty outcome without producing a bare or misleading string', () => {
    expect(summarizeCeoOutcome({ label: 'x', effects: [] })).toBe('Nothing changes.');
  });

  it('only spends standing stats that have declared bounds', () => {
    const bounded = new Set(Object.keys(CEO_EFFECT_BOUNDS));
    const standingKinds = ['reputation', 'govTrust', 'suspicion', 'heat', 'wanted'];
    for (const e of CEO_EVENTS) {
      for (const eff of [...e.accept.effects, ...e.decline.effects]) {
        if (standingKinds.includes(eff.kind)) expect(bounded.has(eff.kind)).toBe(true);
      }
    }
  });
});

describe('drawCeoEvent', () => {
  it('excludes recently-seen events', () => {
    const recent = CEO_EVENTS.slice(0, 3).map(e => e.id);
    for (let i = 0; i < 40; i++) {
      const drawn = drawCeoEvent(recent, () => i / 40);
      expect(recent).not.toContain(drawn!.id);
    }
  });

  /**
   * Regression: exclusion used to be permanent and nothing ever cleared it —
   * not prestige, not a full reset — so once a player had seen every event the
   * draw returned null on every roll and CEO events stopped firing FOREVER.
   * A save carrying a fully-exhausted list must recover on the next draw.
   */
  it('falls back to the full catalogue instead of dying when everything is excluded', () => {
    const everything = CEO_EVENTS.map(e => e.id);
    const drawn = drawCeoEvent(everything, () => 0.5);
    expect(drawn).not.toBeNull();
  });

  it('keeps the recent window smaller than the catalogue so the pool can never empty', () => {
    expect(CEO_EVENT_RECENT_MEMORY).toBeLessThan(CEO_EVENTS.length);
  });
});

/**
 * ⚠️ THE PAYOUT BUDGET.
 *
 * `cashMinutes` pays `ips × 60 × minutes` — N minutes of the player's CURRENT
 * income, instantly, at any empire size. Events fire roughly every 12 minutes,
 * so the catalogue's original 18–45 minute grants paid about 250% of baseline
 * income as free cash and made every other earner in the game irrelevant.
 *
 * These assert the CEILING, not the exact numbers, so the catalogue stays
 * tunable while the ceiling can only be raised deliberately.
 */
describe('catalogue payout budget', () => {
  const effectsOf = (pick: (e: typeof CEO_EVENTS[number]) => CeoEffect[]) =>
    CEO_EVENTS.flatMap(pick);
  const allEffects: CeoEffect[] = effectsOf(e => [...e.accept.effects, ...e.decline.effects, ...(e.alternate?.effects ?? [])]);

  it('never grants more than 6 minutes of income from one effect', () => {
    for (const e of allEffects) {
      if (e.kind === 'cashMinutes' || e.kind === 'dirtyMinutes') {
        expect(e.minutes).toBeLessThanOrEqual(6);
      }
    }
  });

  it('keeps every surge shorter than the MINIMUM gap between events', () => {
    // Bounded by the minimum, not the mean: a surge outlasting the cooldown can
    // be re-upped before it lapses, and addSurge stacks by MAX — so the player
    // would simply never be un-surged. That is a permanent multiplier spelled
    // as a temporary one. (Caught the 1.1x/60min and 1.06x/20min entries.)
    const minGapMin = CEO_EVENT_MIN_INTERVAL_SEC / 60;
    for (const e of allEffects) {
      if (e.kind === 'incomeSurge') expect(e.minutes).toBeLessThanOrEqual(minGapMin);
    }
  });

  it('caps a surge at 1.1x and at 0.8 minutes of income in total', () => {
    for (const e of allEffects) {
      if (e.kind === 'incomeSurge') {
        expect(e.mult).toBeLessThanOrEqual(1.1);
        expect((e.mult - 1) * e.minutes).toBeLessThanOrEqual(0.8 + 1e-9);
      }
    }
  });

  it('never grants more than 400 XP — 500 XP is a whole level', () => {
    for (const e of allEffects) {
      if (e.kind === 'xp') expect(e.amount).toBeLessThanOrEqual(400);
    }
  });

  /**
   * The whole system, valued at its BEST branch per event, must stay a bonus
   * rather than the main faucet. Measured against the cadence: mean grant per
   * event ÷ mean minutes between events.
   */
  it('contributes well under half of baseline income overall', () => {
    const bestMinutes = CEO_EVENTS.map(ev => {
      const value = (fx: CeoEffect[]) => fx.reduce((sum, e) => {
        if (e.kind === 'cashMinutes' || e.kind === 'dirtyMinutes') return sum + e.minutes;
        if (e.kind === 'incomeSurge') return sum + (e.mult - 1) * e.minutes;
        return sum;
      }, 0);
      return Math.max(value(ev.accept.effects), value(ev.decline.effects), value(ev.alternate?.effects ?? []), 0);
    });
    const meanGrant = bestMinutes.reduce((a, b) => a + b, 0) / bestMinutes.length;
    // Cooldown plus the expected wait at CEO_EVENT_FIRE_CHANCE (checked every 10s).
    const meanGapMin = (CEO_EVENT_MIN_INTERVAL_SEC + 10 / CEO_EVENT_FIRE_CHANCE) / 60;
    expect(meanGrant / meanGapMin).toBeLessThan(0.5);
  });
});
