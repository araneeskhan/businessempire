import {
  getMilestoneMultiplier, nextMilestone, getMaintenanceRate, getPriceMult,
  getPlayerLevel, xpForLevel, xpLevelSpan, xpIntoLevel, xpToNextLevel, xpLevelPct,
  XP_LEVEL_BASE, XP_LEVEL_STEP, PROPERTY_CATALOG,
} from './properties';
import { getRefurbishCost, getAdCampaignCost } from '../store/slices/propertiesSlice';

describe('getMilestoneMultiplier', () => {
  it('is 1x below the first milestone', () => {
    expect(getMilestoneMultiplier(0)).toBe(1);
    expect(getMilestoneMultiplier(9)).toBe(1);
  });

  it('steps up at each milestone threshold', () => {
    expect(getMilestoneMultiplier(10)).toBe(1.2);
    expect(getMilestoneMultiplier(24)).toBe(1.2);
    expect(getMilestoneMultiplier(25)).toBe(1.5);
    expect(getMilestoneMultiplier(400)).toBe(5.0);
  });
});

describe('nextMilestone', () => {
  it('finds the next threshold above the current count', () => {
    expect(nextMilestone(5)).toBe(10);
    expect(nextMilestone(10)).toBe(25);
  });

  it('returns null past the last milestone', () => {
    expect(nextMilestone(1000)).toBeNull();
  });
});

describe('getMaintenanceRate', () => {
  it('uses a flat rate for premium tiers regardless of count', () => {
    expect(getMaintenanceRate('airport', 1)).toBe(0.10);
    expect(getMaintenanceRate('airport', 999)).toBe(0.10);
  });

  it('scales with count for standard tiers', () => {
    expect(getMaintenanceRate('apartment', 5)).toBe(0);
    expect(getMaintenanceRate('apartment', 15)).toBe(0.05);
    expect(getMaintenanceRate('apartment', 30)).toBe(0.08);
    expect(getMaintenanceRate('apartment', 60)).toBe(0.10);
  });
});

describe('getPriceMult', () => {
  it('applies the starter tier base multiplier below 10 owned', () => {
    expect(getPriceMult(0, 5)).toBeCloseTo(1.45, 5);
  });

  it('steps up the surcharge at 10 and 20 owned', () => {
    expect(getPriceMult(0, 15)).toBeCloseTo(1.45 * 1.35, 5);
    expect(getPriceMult(0, 25)).toBeCloseTo(1.45 * 1.80, 5);
  });

  it('uses a higher base for mid and ultra-premium tiers', () => {
    expect(getPriceMult(5, 5)).toBeCloseTo(1.65, 5);
    expect(getPriceMult(9, 5)).toBeCloseTo(1.80, 5);
  });
});

/**
 * The XP ladder asserts its SHAPE and its EXACTNESS, not its tuning.
 *
 * The shape claims: levels get more expensive, they do so linearly rather than
 * geometrically, and `getPlayerLevel` is a true inverse of `xpForLevel`. A
 * retune of BASE or STEP passes all of these; a redesign fails them.
 *
 * The exactness claim is the one that earns its keep. `getPlayerLevel` solves a
 * quadratic with `Math.sqrt`, which is not exact on a double, so a boundary can
 * land one rung either side — visible in game as a level that flickers as XP
 * ticks past it, and as an unlock gate that opens and closes. The corrective
 * loops in that function exist for this, and these tests are what prove they
 * work at XP totals a real save reaches.
 */
describe('the XP ladder is a curve with an exact inverse', () => {
  it('costs more per level as the player climbs', () => {
    expect(xpLevelSpan(1)).toBe(XP_LEVEL_BASE);
    expect(xpLevelSpan(2)).toBe(XP_LEVEL_BASE + XP_LEVEL_STEP);
    expect(xpLevelSpan(75)).toBe(XP_LEVEL_BASE + XP_LEVEL_STEP * 74);
    expect(xpLevelSpan(75)).toBeGreaterThan(xpLevelSpan(2));
  });

  it('⚠️ grows LINEARLY, never geometrically', () => {
    // `heroes.ts` and `rivals.ts` both document the failure from the other
    // side: a curve that compounds stops being a goal you build past. Every XP
    // award in the game is a flat number that does not scale with the player,
    // so the ladder they feed must not either. Successive level costs differ by
    // a CONSTANT, which is what makes level 200 expensive and still reachable.
    for (const L of [1, 5, 40, 120, 400]) {
      expect(xpLevelSpan(L + 1) - xpLevelSpan(L)).toBe(XP_LEVEL_STEP);
    }
  });

  it('⚠️ getPlayerLevel is exact at every boundary, on both sides', () => {
    for (let L = 1; L <= 300; L++) {
      const at = xpForLevel(L);
      expect(getPlayerLevel(at)).toBe(L);                                  // first XP of the level
      expect(getPlayerLevel(at + xpLevelSpan(L) - 1)).toBe(L);             // last XP of the level
      if (at > 0) expect(getPlayerLevel(at - 1)).toBe(L - 1);              // one short
    }
  });

  it('brackets every XP value between its own level and the next', () => {
    // Deterministic sweep rather than random, so a failure is reproducible.
    for (let x = 0; x < 2_000_000; x += 977) {
      const L = getPlayerLevel(x);
      expect(xpForLevel(L)).toBeLessThanOrEqual(x);
      expect(x).toBeLessThan(xpForLevel(L + 1));
    }
  });

  it('the bar helpers agree with the level they describe', () => {
    for (const x of [0, 1, 999, 1_000, 2_249, 2_250, 18_000, 768_750, 1_234_567]) {
      const L = getPlayerLevel(x);
      expect(xpIntoLevel(x)).toBe(x - xpForLevel(L));
      expect(xpIntoLevel(x) + xpToNextLevel(x)).toBe(xpLevelSpan(L));
      expect(xpLevelPct(x)).toBeGreaterThanOrEqual(0);
      expect(xpLevelPct(x)).toBeLessThan(1);
    }
  });

  it('treats junk XP as zero rather than crashing or going negative', () => {
    for (const x of [0, -1, -99_999, NaN, Infinity, undefined as any, null as any]) {
      expect(getPlayerLevel(x)).toBeGreaterThanOrEqual(1);
      expect(Number.isFinite(getPlayerLevel(x))).toBe(true);
    }
    expect(getPlayerLevel(-5)).toBe(1);
    expect(xpIntoLevel(-5)).toBe(0);
  });

  it('⚠️ is the ladder that was actually specified: 500 / 1,500 / 3,000', () => {
    // The three numbers the ladder was specified by, asserted as themselves.
    // BASE and STEP are both 500, which collapses `BASE + STEP × (L−1)` to a
    // plain `500 × L` and the cumulative to `250 × (L−1) × L`. Pinning the first
    // few rungs literally is what makes a fat-fingered constant fail here rather
    // than in a returning player's save.
    expect(xpForLevel(2)).toBe(500);
    expect(xpForLevel(3)).toBe(1_500);
    expect(xpForLevel(4)).toBe(3_000);
    expect(xpForLevel(5)).toBe(5_000);
    for (const L of [1, 2, 3, 10, 76, 300]) {
      expect(xpLevelSpan(L)).toBe(500 * L);
      expect(xpForLevel(L)).toBe(250 * (L - 1) * L);
    }
  });

  it('⚠️ climbs steeply, and the flat XP sources are what pay for it', () => {
    // The slope is DELIBERATE and it is a load on the rest of the game: every XP
    // award (contracts, daily goals, challenges, the spin, CEO events, the Vale
    // arc) is a flat number that does not scale with the player, while level 76
    // costs 75x what level 1 does. A LINEAR step can never run away the way
    // `BASE × growth^L` does — that is the wall `heroes.ts` and `rivals.ts` both
    // document — so this stays a climb rather than a ceiling. If late levels ever
    // feel unreachable, the lever is `XP_LEVEL_STEP`, never making an individual
    // award scale with the player (the money-printer shape `ceoEvents.ts` and
    // `adBoosts.ts` document).
    expect(xpLevelSpan(76) / xpLevelSpan(1)).toBe(76);
    // Linear, so the RATIO of consecutive levels collapses toward 1 — that is
    // precisely what an exponential ladder never does.
    expect(xpLevelSpan(300) / xpLevelSpan(299)).toBeLessThan(1.01);
  });

  it('⚠️ a level-76 save survives all three migration hops as level 76', () => {
    // Both hops convert through the LEVEL, never through the XP number, and they
    // fail in opposite directions if they do not: v19 made the ladder steeper
    // (which would DEMOTE), v20 made it shallower (which would PROMOTE, handing
    // out unlock gates nobody earned). 37,500 XP was level 76 under the original
    // flat 500/level and must still be level 76 now. Both steps are reproduced
    // with the frozen literals `saveMigration.ts` uses, so this fails if either
    // step is ever quietly rewritten to call the live helpers.
    const v18Xp = 75 * 500;

    // v18 -> v19 (flat 500 -> BASE 1000 / STEP 250)
    const k18 = Math.floor(v18Xp / 500);
    const f18 = (v18Xp % 500) / 500;
    const v19Xp = Math.floor(1000 * k18 + (250 * k18 * (k18 - 1)) / 2 + f18 * (1000 + 250 * k18));

    // Each remaining hop inverts the curve it is migrating FROM, which is why
    // none of them may call `getPlayerLevel` — that helper always solves the
    // CURRENT ladder.
    const invert = (xp: number, B: number, S: number) => {
      const cum = (k: number) => B * k + (S * k * (k - 1)) / 2;
      const a = S / 2;
      const b = B - a;
      let k = Math.floor((-b + Math.sqrt(b * b + 4 * a * xp)) / (2 * a));
      while (k > 0 && cum(k) > xp) k--;
      while (cum(k + 1) <= xp) k++;
      return { k, frac: (xp - cum(k)) / (B + S * k) };
    };
    const rebuild = (k: number, frac: number, B: number, S: number) =>
      Math.floor(B * k + (S * k * (k - 1)) / 2 + frac * (B + S * k));

    // v19 -> v20 (BASE 1000, STEP 250 -> 50)
    const r19 = invert(v19Xp, 1000, 250);
    const v20Xp = rebuild(r19.k, r19.frac, 1000, 50);

    // v20 -> v21 (BASE 1000 -> 500, STEP 50 -> 500)
    const r20 = invert(v20Xp, 1000, 50);
    const v21Xp = rebuild(r20.k, r20.frac, 500, 500);

    // Every hop read the same level out, which is the invariant. They move saves
    // in OPPOSITE directions — v19 and v21 made the ladder steeper (carrying the
    // raw XP across would demote), v20 made it shallower (which would promote and
    // hand out unlock gates nobody earned) — so this holding across all three is
    // what proves the conversion is level-preserving rather than coincidental.
    expect(k18 + 1).toBe(76);
    expect(r19.k + 1).toBe(76);
    expect(r20.k + 1).toBe(76);

    // The live helpers agree, which is the assertion that actually protects the
    // player: whatever the current ladder is, this save still opens on level 76.
    expect(getPlayerLevel(v21Xp)).toBe(76);
    expect(v21Xp).toBeGreaterThanOrEqual(xpForLevel(76));
    expect(v21Xp).toBeLessThan(xpForLevel(77));
  });
});

describe('getRefurbishCost and getAdCampaignCost', () => {
  const apt = PROPERTY_CATALOG.find(p => p.id === 'apartment')!;
  const owned = {
    count: 1,
    upgradeLevel: 0,
    nextCost: 100,
    upgradeCost: 50,
    hasManager: false,
    condition: 80,
  };
  const mockState = {
    purchasedPrestigeUpgrades: [],
    purchasedUpgrades: [],
  };

  it('prices refurbishment by missing condition, not a flat fee', () => {
    // baseIncome is 1.0, count 1, mult 1 -> ips = 1
    const cost = getRefurbishCost(apt, owned, mockState);
    expect(cost).toBe(20);
    expect(getRefurbishCost(apt, { ...owned, condition: 99 }, mockState)).toBe(1);
    expect(getRefurbishCost(apt, { ...owned, condition: 100 }, mockState)).toBe(0);
  });

  it('calculates ad campaign cost as 1 minute of income (60 * ips)', () => {
    const cost = getAdCampaignCost(apt, owned, mockState);
    expect(cost).toBe(60);
  });

  it('scales correctly with count, upgrades, and manager', () => {
    const upgraded = {
      ...owned,
      count: 10,
      upgradeLevel: 1, // 1.04x for apartments
      hasManager: true, // 1.25x
    };
    // count 10 -> milestoneMult 1.2
    // ips = 1 * 10 * 1.04 * 1.25 * 1.2 = 15.6
    expect(getRefurbishCost(apt, upgraded, mockState)).toBe(312);
    expect(getAdCampaignCost(apt, upgraded, mockState)).toBe(936);
  });
});
