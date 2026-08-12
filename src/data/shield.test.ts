import { isShielded, shieldUntil, isShieldedUntil, SHIELD_DURATION_MS } from './shield';

const HOUR = 60 * 60 * 1000;

describe('shieldUntil', () => {
  it('is exactly 72 hours after gameStartTime when not broken', () => {
    expect(shieldUntil(1_000, false)).toBe(1_000 + SHIELD_DURATION_MS);
    expect(SHIELD_DURATION_MS).toBe(72 * HOUR);
  });

  it('is null once broken, regardless of how much time is left', () => {
    expect(shieldUntil(Date.now(), true)).toBeNull();
  });

  it('is null for a corrupt or missing gameStartTime', () => {
    expect(shieldUntil(NaN, false)).toBeNull();
  });

  it('can be a timestamp in the past — that is not the same as broken', () => {
    const longAgo = Date.now() - 365 * 24 * HOUR;
    const until = shieldUntil(longAgo, false);
    expect(until).not.toBeNull();
    expect(until!).toBeLessThan(Date.now());
  });
});

describe('isShieldedUntil', () => {
  const now = 1_000_000;
  it('is shielded while the timestamp is still in the future', () => {
    expect(isShieldedUntil(now + 1, now)).toBe(true);
  });

  it('is not shielded once the timestamp has passed, or at the exact instant', () => {
    expect(isShieldedUntil(now - 1, now)).toBe(false);
    expect(isShieldedUntil(now, now)).toBe(false);
  });

  it('is not shielded when there is no timestamp at all', () => {
    expect(isShieldedUntil(null, now)).toBe(false);
    expect(isShieldedUntil(undefined, now)).toBe(false);
  });
});

describe('isShielded — end to end', () => {
  it('shields a brand-new account', () => {
    const now = Date.now();
    expect(isShielded(now, false, now)).toBe(true);
  });

  it('un-shields exactly at the 72h boundary', () => {
    const start = 0;
    expect(isShielded(start, false, SHIELD_DURATION_MS - 1)).toBe(true);
    expect(isShielded(start, false, SHIELD_DURATION_MS)).toBe(false);
  });

  it('stays broken even seconds after account creation', () => {
    const now = Date.now();
    expect(isShielded(now, true, now + 1)).toBe(false);
  });

  it('breaking wins even if the 72h window has not elapsed', () => {
    const now = Date.now();
    expect(isShielded(now, false, now + HOUR)).toBe(true);
    expect(isShielded(now, true, now + HOUR)).toBe(false);
  });
});
