/**
 * These tests assert the DESIGN of the premium currency, not its numbers.
 *
 * The prices are meant to be tunable; the rule that a video can never become
 * income is not. Everything here is written so that a retune passes and a
 * redesign fails.
 */
import {
  COIN_SINKS, COINS_PER_AD, DAILY_AD_CAP, DAILY_FREE_COINS, ANALYST_UNLOCK_COST,
  sinkById, isSameLocalDay, adsRemaining, canWatchAd, canClaimFree, msUntilReset,
  unlockProgress,
  type AdState, type CoinGrant,
} from './goldCoins';

const ad = (o: Partial<AdState> = {}): AdState => ({
  adsWatchedToday: 0, adDayStamp: 0, lastFreeClaimAt: 0, ...o,
});

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime();

// ── the rule ─────────────────────────────────────────────────────────────────

describe('coins buy access and cosmetics, never income', () => {
  /**
   * ⚠️ THE TEST THIS FILE EXISTS FOR.
   *
   * If someone adds a sink that hands out cash, a multiplier or a boost, it has
   * to declare a `grants` outside this pair — which does not compile — or lie
   * about itself, which this assertion is here to make an obvious thing to have
   * done rather than an easy one.
   */
  it('every sink in the catalogue grants access or a cosmetic', () => {
    const allowed: CoinGrant[] = ['access', 'cosmetic'];
    expect(COIN_SINKS.length).toBeGreaterThan(0);
    for (const s of COIN_SINKS) {
      expect(allowed).toContain(s.grants);
    }
  });

  it('no sink is free, and no sink is priced out of reach of the free path', () => {
    for (const s of COIN_SINKS) {
      expect(s.cost).toBeGreaterThan(0);
      // A price the free trickle could not clear inside a season is a paywall.
      expect(s.cost / DAILY_FREE_COINS).toBeLessThanOrEqual(60);
    }
  });

  it('every sink names what it gives, not what it is', () => {
    for (const s of COIN_SINKS) {
      expect(s.name.length).toBeGreaterThan(0);
      expect(s.pitch.length).toBeGreaterThan(10);
    }
  });

  it('sink ids are unique', () => {
    expect(new Set(COIN_SINKS.map(s => s.id)).size).toBe(COIN_SINKS.length);
  });

  it('sinkById throws rather than inventing a sink', () => {
    expect(() => sinkById('nope' as never)).toThrow();
    expect(sinkById('analyst').cost).toBe(ANALYST_UNLOCK_COST);
  });
});

/**
 * ⚠️ ADS ACCELERATE, THEY NEVER GATE — asserted against the actual constants,
 * so tuning the reward or the cap cannot quietly turn the shortcut into a wall.
 */
describe('the free path always exists', () => {
  it('a player who never watches an ad can still afford everything', () => {
    expect(DAILY_FREE_COINS).toBeGreaterThan(0);
    for (const s of COIN_SINKS) {
      expect(unlockProgress(0, s.cost).freeDaysToGo).toBeLessThan(Infinity);
    }
  });

  it('watching ads is meaningfully faster than waiting, or there is no offer', () => {
    const p = unlockProgress(0, ANALYST_UNLOCK_COST);
    expect(p.adsToGo).toBeLessThan(p.freeDaysToGo);
  });

  it('a day of ads cannot be worth more than a fortnight of patience', () => {
    // The whole daily allowance against the free trickle: a ratio far past this
    // means the free path is decorative and the thing is really an ad wall.
    expect((COINS_PER_AD * DAILY_AD_CAP) / DAILY_FREE_COINS).toBeLessThanOrEqual(40);
  });
});

// ── the daily clocks ─────────────────────────────────────────────────────────

describe('the daily allowance', () => {
  it('a fresh player has the whole cap', () => {
    expect(adsRemaining(ad(), Date.now())).toBe(DAILY_AD_CAP);
    expect(canWatchAd(ad(), Date.now())).toBe(true);
  });

  it('counts down within a day and refuses at the cap', () => {
    const now = at(2026, 5, 10);
    const s = ad({ adsWatchedToday: DAILY_AD_CAP, adDayStamp: now });
    expect(adsRemaining(s, now)).toBe(0);
    expect(canWatchAd(s, now)).toBe(false);
  });

  it('rolls over on the local DATE, not on a 24h timer', () => {
    // 23:30 then 00:30 is 1 hour later and a different day: the allowance is back.
    const late = new Date(2026, 5, 10, 23, 30).getTime();
    const early = new Date(2026, 5, 11, 0, 30).getTime();
    const s = ad({ adsWatchedToday: DAILY_AD_CAP, adDayStamp: late });
    expect(canWatchAd(s, late)).toBe(false);
    expect(adsRemaining(s, early)).toBe(DAILY_AD_CAP);
  });

  it('never reports a negative remainder', () => {
    const now = at(2026, 5, 10);
    expect(adsRemaining(ad({ adsWatchedToday: 999, adDayStamp: now }), now)).toBe(0);
  });

  it('the free claim is once per local day', () => {
    const now = at(2026, 5, 10);
    expect(canClaimFree(ad(), now)).toBe(true);
    expect(canClaimFree(ad({ lastFreeClaimAt: now }), now)).toBe(false);
    expect(canClaimFree(ad({ lastFreeClaimAt: now }), at(2026, 5, 11))).toBe(true);
  });

  it('same-day comparison is local and does not confuse months or years', () => {
    expect(isSameLocalDay(at(2026, 5, 10, 1), at(2026, 5, 10, 23))).toBe(true);
    expect(isSameLocalDay(at(2026, 5, 10), at(2026, 6, 10))).toBe(false);
    expect(isSameLocalDay(at(2026, 5, 10), at(2027, 5, 10))).toBe(false);
  });

  it('the reset countdown lands on the next local midnight', () => {
    const now = new Date(2026, 5, 10, 23, 0, 0).getTime();
    expect(msUntilReset(now)).toBe(60 * 60 * 1000);
    expect(msUntilReset(now)).toBeGreaterThan(0);
  });
});

// ── the offer ────────────────────────────────────────────────────────────────

describe('unlockProgress', () => {
  it('quotes both paths, always', () => {
    const p = unlockProgress(0, 50);
    expect(p.adsToGo).toBeGreaterThan(0);
    expect(p.freeDaysToGo).toBeGreaterThan(0);
  });

  it('rounds UP, so the quoted count actually covers the gap', () => {
    const p = unlockProgress(0, COINS_PER_AD + 1);
    expect(p.adsToGo * COINS_PER_AD).toBeGreaterThanOrEqual(p.short);
    expect(p.adsToGo).toBe(2);
  });

  it('goes flat at zero once affordable rather than reporting a negative', () => {
    const p = unlockProgress(80, 50);
    expect(p.affordable).toBe(true);
    expect(p.short).toBe(0);
    expect(p.adsToGo).toBe(0);
    expect(p.freeDaysToGo).toBe(0);
  });

  it('is exactly affordable at the price', () => {
    expect(unlockProgress(50, 50).affordable).toBe(true);
    expect(unlockProgress(49, 50).affordable).toBe(false);
  });
});
