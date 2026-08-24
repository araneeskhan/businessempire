/**
 * The ad boosts assert their DESIGN, not their numbers.
 *
 * Every ceiling in `adBoosts.ts` exists because this codebase has already
 * shipped the failure it prevents once — an uncapped surge that was permanent in
 * practice, a CEO payout budget worth 250% of baseline income, hero prices three
 * tiers below the ladder they sat on. So the tests hold the SHAPE (a cap exists,
 * it is finite, stacking terminates, a failure costs nothing) rather than the
 * exact value, and a retune passes while a redesign fails.
 */
import {
  AD_BOOSTS, boostById, levelUpCash, levelTitle, unlocksAtLevel,
  LEVEL_UNLOCKS, LEVELUP_CASH_BASE,
  TURBO_MULT, TURBO_GRANT_MS, TURBO_MAX_MS,
  extendBoost, boostRemainingMs, isBoostActive, canExtend,
  turboMultiplier, formatCountdown,
  usesRemaining, canUse, recordUse, isSameLocalDay,
  failureMessage, TAX_EXTENSION_MS, RESEARCH_RUSH_MS,
  type BoostUseState, type BoostId, type BoostFailure,
} from './adBoosts';

const T0 = new Date('2026-08-19T12:00:00').getTime();
const empty: BoostUseState = { used: {}, dayStamp: 0 };

describe('every boost declares its own ceiling', () => {
  it('has a finite, positive daily cap', () => {
    for (const b of AD_BOOSTS) {
      expect(Number.isFinite(b.dailyCap)).toBe(true);
      expect(b.dailyCap).toBeGreaterThan(0);
    }
  });

  it('caps the total number of videos a day at something a person could watch', () => {
    // Not a balance lever — a smell test. If the catalog ever totals hundreds of
    // videos a day, some boost has become farmable and the cap on it is decorative.
    const total = AD_BOOSTS.reduce((n, b) => n + b.dailyCap, 0);
    expect(total).toBeLessThanOrEqual(120);
  });

  it('a timed boost declares BOTH a grant and a hard stack ceiling', () => {
    for (const b of AD_BOOSTS) {
      if (b.kind !== 'timed') continue;
      expect(b.grantMs).toBeGreaterThan(0);
      expect(Number.isFinite(b.maxStackMs)).toBe(true);
      expect(b.maxStackMs).toBeGreaterThanOrEqual(b.grantMs);
    }
  });

  it('the hero pull is the tightest cap in the catalog', () => {
    // Heroes are the largest combat multiplier in the game and were deliberately
    // re-priced against the property ladder. A farmable pull undoes that pass.
    const shard = boostById('heroShard');
    expect(shard.dailyCap).toBe(1);
    for (const b of AD_BOOSTS) expect(b.dailyCap).toBeGreaterThanOrEqual(shard.dailyCap);
  });

  it('only the level-up flow uses the un-requested interstitial format', () => {
    const interstitials = AD_BOOSTS.filter(b => b.format === 'rewardedInterstitial');
    expect(interstitials.map(b => b.id)).toEqual(['levelUp']);
  });

  it('no two boosts share an id', () => {
    const ids = AD_BOOSTS.map(b => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every boost says what the player GETS, never "watch an ad"', () => {
    for (const b of AD_BOOSTS) {
      expect(b.label.length).toBeGreaterThan(0);
      expect(b.label.toLowerCase()).not.toContain('watch');
      expect(b.label.toLowerCase()).not.toContain(' ad');
      expect(b.blurb.length).toBeGreaterThan(0);
    }
  });
});

describe('turbo stacking terminates', () => {
  it('one video grants exactly the advertised time', () => {
    expect(extendBoost(0, T0, 'turbo') - T0).toBe(TURBO_GRANT_MS);
  });

  it('stacking accumulates', () => {
    const once = extendBoost(0, T0, 'turbo');
    expect(extendBoost(once, T0, 'turbo') - T0).toBe(TURBO_GRANT_MS * 2);
  });

  it('⚠️ stacking is CLAMPED — a "temporary" boost cannot become permanent', () => {
    // The CEO-event defect, restated: a boost that outlasts the gap between
    // top-ups is a permanent multiplier spelled as a temporary one.
    let exp = 0;
    for (let i = 0; i < 500; i++) exp = extendBoost(exp, T0, 'turbo');
    expect(exp - T0).toBe(TURBO_MAX_MS);
    expect(exp - T0).toBeLessThan(60 * 60_000);
  });

  it('a lapsed boost restarts from now, never crediting time that ran out', () => {
    const stale = T0 - 60_000;             // expired a minute ago
    expect(extendBoost(stale, T0, 'turbo') - T0).toBe(TURBO_GRANT_MS);
  });

  it('the button goes away at the ceiling and comes back as it drains', () => {
    let exp = 0;
    for (let i = 0; i < 10; i++) exp = extendBoost(exp, T0, 'turbo');
    expect(canExtend(exp, T0, 'turbo')).toBe(false);
    // one grant's worth later there is room again
    expect(canExtend(exp, T0 + TURBO_GRANT_MS + 1, 'turbo')).toBe(true);
  });

  it('the multiplier is exactly 1 when it is not running, and never partial', () => {
    expect(turboMultiplier(0, T0)).toBe(1);
    expect(turboMultiplier(T0 - 1, T0)).toBe(1);
    expect(turboMultiplier(T0 + 1, T0)).toBe(TURBO_MULT);
  });

  it('remaining time never goes negative', () => {
    expect(boostRemainingMs(T0 - 999_999, T0)).toBe(0);
    expect(isBoostActive(T0 - 1, T0)).toBe(false);
  });

  it('tolerates garbage without producing NaN', () => {
    expect(boostRemainingMs(NaN as any, T0)).toBe(0);
    expect(boostRemainingMs(undefined as any, T0)).toBe(0);
    expect(Number.isFinite(extendBoost(NaN as any, T0, 'turbo'))).toBe(true);
  });
});

describe('daily caps', () => {
  it('a fresh state has the full allowance', () => {
    for (const b of AD_BOOSTS) expect(usesRemaining(empty, b.id, T0)).toBe(b.dailyCap);
  });

  it('spends down and then blocks', () => {
    let s = empty;
    const cap = boostById('heatWipe').dailyCap;
    for (let i = 0; i < cap; i++) {
      expect(canUse(s, 'heatWipe', T0)).toBe(true);
      s = recordUse(s, 'heatWipe', T0);
    }
    expect(canUse(s, 'heatWipe', T0)).toBe(false);
    expect(usesRemaining(s, 'heatWipe', T0)).toBe(0);
  });

  it('one boost does not spend another\'s allowance', () => {
    const s = recordUse(empty, 'heatWipe', T0);
    expect(usesRemaining(s, 'energy', T0)).toBe(boostById('energy').dailyCap);
  });

  it('⚠️ resets at the player\'s OWN midnight, not UTC', () => {
    // The opposite of `season.ts`, deliberately: a ladder must give everyone the
    // same week, an allowance must reset at your midnight.
    let s = empty;
    for (let i = 0; i < 99; i++) s = recordUse(s, 'energy', T0);
    expect(canUse(s, 'energy', T0)).toBe(false);
    const tomorrow = new Date('2026-08-20T00:30:00').getTime();
    expect(canUse(s, 'energy', tomorrow)).toBe(true);
    expect(usesRemaining(s, 'energy', tomorrow)).toBe(boostById('energy').dailyCap);
  });

  it('a new day clears the whole map, not just the boost being asked about', () => {
    let s = recordUse(empty, 'energy', T0);
    s = recordUse(s, 'heatWipe', T0);
    const tomorrow = new Date('2026-08-20T09:00:00').getTime();
    s = recordUse(s, 'energy', tomorrow);
    expect(s.used.heatWipe).toBeUndefined();
    expect(s.used.energy).toBe(1);
  });

  it('recordUse is pure', () => {
    const s = { used: { energy: 1 }, dayStamp: T0 };
    const next = recordUse(s, 'energy', T0);
    expect(s.used.energy).toBe(1);
    expect(next.used.energy).toBe(2);
    expect(next).not.toBe(s);
  });

  it('isSameLocalDay is a calendar-day test, not a 24h window', () => {
    expect(isSameLocalDay(
      new Date('2026-08-19T00:01:00').getTime(),
      new Date('2026-08-19T23:59:00').getTime())).toBe(true);
    expect(isSameLocalDay(
      new Date('2026-08-19T23:59:00').getTime(),
      new Date('2026-08-20T00:01:00').getTime())).toBe(false);
  });
});

describe('the level-up reward is a FLAT table and never tracks income', () => {
  it('pays exactly the advertised ladder', () => {
    expect(levelUpCash(2)).toBe(5_000);
    expect(levelUpCash(3)).toBe(10_000);
    expect(levelUpCash(4)).toBe(15_000);
    expect(levelUpCash(5)).toBe(20_000);
    expect(levelUpCash(10)).toBe(45_000);
  });

  it('⚠️ takes no income argument at all', () => {
    // The regression this guards is a single dialog that paid +$367.70M at
    // level 76, because the grant was `max(flat, 10 minutes of income)` and by
    // then ten minutes of income was nine figures. A payout the player cannot
    // skip and cannot lose must not scale with the economy — see `levelUpCash`.
    // `length` is the arity of the function, so re-adding the parameter fails
    // here rather than silently restoring the behaviour.
    expect(levelUpCash.length).toBe(1);
    expect((levelUpCash as (l: number, ips?: number) => number)(76, 1e9)).toBe(levelUpCash(76));
  });

  it('⚠️ stays far under the CEO-event payout budget at every level', () => {
    // `ceoEvents.ts` budgets a flat grant at <= 6 minutes of income. A level is
    // rarer than a CEO event, so it is allowed to be bigger — the point of this
    // assertion is that it is now dramatically SMALLER, which is what makes the
    // celebration a celebration rather than an income source.
    const ips = 5_000_000; // a mid-game empire
    const seconds = levelUpCash(76) / ips;
    expect(seconds).toBeLessThan(1);
  });

  it('never returns a negative or fractional amount', () => {
    expect(levelUpCash(2)).toBe(LEVELUP_CASH_BASE);
    expect(levelUpCash(1)).toBe(LEVELUP_CASH_BASE);   // clamped to level 2
    expect(levelUpCash(-9)).toBe(LEVELUP_CASH_BASE);
    expect(levelUpCash(NaN as any)).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(levelUpCash(7))).toBe(true);
  });
});

describe('the perks list is derived from real gates', () => {
  it('⚠️ a level with no real unlock reports NO perks rather than inventing one', () => {
    // The `warRoom.ts` rule — "`unknown` is a real verdict, never a guess" —
    // applied to a celebration screen. A fake "New Tier Unlocked!" is
    // unfalsifiable from the player's side until they go looking.
    expect(unlocksAtLevel(3)).toEqual([]);
    expect(unlocksAtLevel(11)).toEqual([]);
  });

  it('reports the genuine ones', () => {
    expect(unlocksAtLevel(20).map(u => u.label)).toEqual(['Ventures']);
    expect(unlocksAtLevel(35).map(u => u.label)).toEqual(['Black Market', 'The Floor']);
    expect(unlocksAtLevel(50).map(u => u.label)).toEqual(['Auction House']);
  });

  it('⚠️ does NOT claim the Crime or Army tabs — they are no longer gated', () => {
    // `TAB_UNLOCK_LEVEL` in `TabBar3D.tsx` is `{}`. The 10 and 15 that CLAUDE.md
    // still quotes are stale, and a celebration handing a new player a tab they
    // have had open since level 1 is the worst version of the invented-perk
    // failure: it is the FIRST level-up they ever see.
    expect(unlocksAtLevel(10)).toEqual([]);
    expect(unlocksAtLevel(15)).toEqual([]);
    const labels = LEVEL_UNLOCKS.map(u => u.label.toLowerCase()).join(' ');
    expect(labels).not.toContain('crime');
    expect(labels).not.toContain('army');
  });

  it('every unlock names a level and a place to go', () => {
    for (const u of LEVEL_UNLOCKS) {
      expect(u.level).toBeGreaterThan(1);
      expect(u.where.length).toBeGreaterThan(0);
      expect(u.label.length).toBeGreaterThan(0);
    }
  });

  it('unlocks are listed in ascending level order', () => {
    const levels = LEVEL_UNLOCKS.map(u => u.level);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
  });
});

describe('titles', () => {
  it('level 2 is the one a player sees first and it sounds like a promotion', () => {
    expect(levelTitle(2)).toBe('Tycoon Operator');
  });

  it('never runs out, at any level', () => {
    for (const lv of [1, 2, 9, 10, 34, 50, 99, 500, 10_000]) {
      expect(typeof levelTitle(lv)).toBe('string');
      expect(levelTitle(lv).length).toBeGreaterThan(0);
    }
  });

  it('never goes backwards as level rises', () => {
    const seen: string[] = [];
    for (let lv = 1; lv <= 120; lv++) {
      const t = levelTitle(lv);
      if (seen[seen.length - 1] !== t) seen.push(t);
    }
    expect(new Set(seen).size).toBe(seen.length);
  });
});

describe('failure wording', () => {
  const all: BoostFailure[] = ['unavailable', 'dismissed', 'error', 'capped', 'maxed'];

  it('every branch has its own sentence', () => {
    const subs = all.map(f => failureMessage(f).subtitle);
    expect(new Set(subs).size).toBe(all.length);
    for (const f of all) {
      const m = failureMessage(f);
      expect(m.title.length).toBeGreaterThan(0);
      expect(m.subtitle.length).toBeGreaterThan(0);
    }
  });

  it('⚠️ never blames the player for a network problem, and never scolds a dismiss', () => {
    for (const f of all) {
      const text = `${failureMessage(f).title} ${failureMessage(f).subtitle}`.toLowerCase();
      expect(text).not.toContain('error');
      expect(text).not.toContain('failed');
      expect(text).not.toContain('you must');
    }
  });

  it('says nothing was lost when the ad broke', () => {
    expect(failureMessage('error').subtitle.toLowerCase()).toContain('nothing was lost');
  });
});

describe('the delaying boosts delay and do not forgive', () => {
  it('a tax extension is a whole day and nothing more', () => {
    expect(TAX_EXTENSION_MS).toBe(24 * 60 * 60_000);
  });

  it('a research rush is a fixed block of time, not a fraction of the project', () => {
    // A percentage would make the boost worth more the longer the project, which
    // is backwards: the long projects are the ones the pacing depends on.
    expect(RESEARCH_RUSH_MS).toBe(30 * 60_000);
  });
});

describe('countdown formatting', () => {
  it('is mm:ss and zero-padded so the label does not jitter in width', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(9_000)).toBe('00:09');
    expect(formatCountdown(4 * 60_000 + 42_000)).toBe('04:42');
    expect(formatCountdown(TURBO_MAX_MS)).toBe('30:00');
  });

  it('never shows a negative clock', () => {
    expect(formatCountdown(-5_000)).toBe('00:00');
    expect(formatCountdown(NaN as any)).toBe('00:00');
  });
});
