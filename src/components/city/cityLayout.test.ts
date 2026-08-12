import {
  planCity, allocateSlots, rand01, hashKey,
  CITY_W, CITY_H, MAX_LOTS, MAX_LOTS_PER_TIER, TIER_SPEC, ZONES,
} from './cityLayout';
import { PROPERTY_CATALOG, type OwnedProperty, type PropertyTier } from '../../data/properties';

const CATALOG = PROPERTY_CATALOG.map(p => ({ id: p.id, tier: p.tier }));

function own(spec: Record<string, number | Partial<OwnedProperty>>): Record<string, OwnedProperty> {
  const out: Record<string, OwnedProperty> = {};
  for (const [id, v] of Object.entries(spec)) {
    const base: OwnedProperty = {
      id, count: 1, upgradeLevel: 0, hasManager: false, upgradeCost: 0, nextCost: 0,
    };
    out[id] = typeof v === 'number' ? { ...base, count: v } : { ...base, ...v };
  }
  return out;
}

describe('rand01', () => {
  it('is deterministic for the same seed and salt', () => {
    expect(rand01(12345, 3)).toBe(rand01(12345, 3));
  });

  it('decorrelates salts drawn from one seed', () => {
    expect(rand01(12345, 0)).not.toBe(rand01(12345, 1));
  });

  it('stays inside [0, 1)', () => {
    for (let i = 0; i < 500; i++) {
      const v = rand01(hashKey(`lot#${i}`), i);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('allocateSlots', () => {
  const counts = (o: Record<string, number>) =>
    Object.entries(o).map(([propId, count], order) => ({ propId, count, order }));

  it('never exceeds the budget', () => {
    const got = allocateSlots(counts({ a: 9000, b: 400, c: 12, d: 3, e: 1 }));
    const total = [...got.values()].reduce((s, n) => s + n, 0);
    expect(total).toBeLessThanOrEqual(MAX_LOTS);
  });

  it('gives every owned tier at least one lot', () => {
    const got = allocateSlots(counts({ a: 50_000, b: 1 }));
    expect(got.get('b')).toBeGreaterThanOrEqual(1);
  });

  it('caps any single tier so it cannot eat the skyline', () => {
    const got = allocateSlots(counts({ a: 100_000, b: 1 }));
    expect(got.get('a')).toBeLessThanOrEqual(MAX_LOTS_PER_TIER);
  });

  it('weights by sqrt, not linearly — 10000:1 must not read as 24:0', () => {
    // Linear weighting would give the rare tier round(24 * 1/10001) = 0 slots.
    const got = allocateSlots(counts({ common: 10_000, rare: 1 }));
    expect(got.get('rare')).toBeGreaterThanOrEqual(1);
    expect(got.get('common')).toBeLessThanOrEqual(MAX_LOTS_PER_TIER);
  });

  it('returns nothing when nothing is owned', () => {
    expect(allocateSlots(counts({ a: 0, b: 0 })).size).toBe(0);
  });

  // The city may show fewer buildings than you own; never more.
  it('never allocates more lots than the tier is actually owned', () => {
    const got = allocateSlots(counts({ a: 1, b: 2, c: 3 }));
    expect(got.get('a')).toBe(1);
    expect(got.get('b')).toBeLessThanOrEqual(2);
    expect(got.get('c')).toBeLessThanOrEqual(3);
  });
});

describe('planCity', () => {
  it('plans an empty city before the first purchase', () => {
    const plan = planCity({}, CATALOG);
    expect(plan.lots).toHaveLength(0);
    expect(plan.totalOwned).toBe(0);
    expect(plan.density).toBe(0);
  });

  it('puts a building on screen for the very first property', () => {
    const plan = planCity(own({ apartment: 1 }), CATALOG);
    expect(plan.lots).toHaveLength(1);
    expect(plan.lots[0].tier).toBe('apartment');
    expect(plan.totalOwned).toBe(1);
  });

  it('respects the render budget with a fully built-out save', () => {
    const everything = own(
      Object.fromEntries(PROPERTY_CATALOG.map(p => [p.id, 5_000])),
    );
    const plan = planCity(everything, CATALOG);
    expect(plan.lots.length).toBeLessThanOrEqual(MAX_LOTS);
    expect(plan.totalOwned).toBe(5_000 * PROPERTY_CATALOG.length);
  });

  it('is deterministic — the same save always draws the same city', () => {
    const saved = own({ apartment: 340, office: 40, skyscraper: 6, casino: 2 });
    const a = planCity(saved, CATALOG);
    const b = planCity(saved, CATALOG);
    expect(b.lots).toEqual(a.lots);
  });

  // The whole reason positions are hashed rather than random: a purchase must
  // not reshuffle the buildings the player already recognises.
  it('leaves existing lots untouched when a new one is added', () => {
    const before = planCity(own({ apartment: 4, skyscraper: 2 }), CATALOG);
    const after = planCity(own({ apartment: 5, skyscraper: 2 }), CATALOG);

    const skyBefore = before.lots.filter(l => l.tier === 'skyscraper');
    const skyAfter = after.lots.filter(l => l.tier === 'skyscraper');
    expect(skyAfter.map(l => l.key)).toEqual(skyBefore.map(l => l.key));
    expect(skyAfter.map(l => [l.x, l.baseY])).toEqual(skyBefore.map(l => [l.x, l.baseY]));
  });

  it('keeps every lot inside the canvas', () => {
    const plan = planCity(
      own(Object.fromEntries(PROPERTY_CATALOG.map(p => [p.id, 30]))),
      CATALOG,
    );
    for (const lot of plan.lots) {
      expect(lot.x - lot.w / 2).toBeGreaterThan(-lot.w);
      expect(lot.x + lot.w / 2).toBeLessThan(CITY_W + lot.w);
      expect(lot.baseY).toBeLessThanOrEqual(CITY_H);
      expect(lot.baseY - lot.h).toBeGreaterThan(-lot.h);
    }
  });

  it('zones each tier where its spec says', () => {
    const plan = planCity(
      own(Object.fromEntries(PROPERTY_CATALOG.map(p => [p.id, 4]))),
      CATALOG,
    );
    for (const lot of plan.lots) {
      expect(lot.zone).toBe(TIER_SPEC[lot.tier].zone);
      expect(lot.baseY).toBe(ZONES[lot.zone].baseY);
    }
  });

  it('draws far zones before near ones so overlap reads as depth', () => {
    const plan = planCity(
      own({ skyscraper: 3, office: 3, apartment: 3, megayacht: 2, space_station: 1 }),
      CATALOG,
    );
    const order = ['sky', 'back', 'mid', 'front', 'water'];
    const indices = plan.lots.map(l => order.indexOf(l.zone));
    expect(indices).toEqual([...indices].sort((a, b) => a - b));
  });

  it('grows a building with its upgrade level', () => {
    const plain = planCity(own({ office: { count: 1, upgradeLevel: 0 } }), CATALOG);
    const upgraded = planCity(own({ office: { count: 1, upgradeLevel: 10 } }), CATALOG);
    expect(upgraded.lots[0].h).toBeGreaterThan(plain.lots[0].h);
  });

  it('caps upgrade growth so a maxed tower cannot punch through the canvas', () => {
    const maxed = planCity(own({ skyscraper: { count: 1, upgradeLevel: 999 } }), CATALOG);
    expect(maxed.lots[0].baseY - maxed.lots[0].h).toBeGreaterThan(0);
  });

  it('never draws more buildings of a tier than the player owns', () => {
    const plan = planCity(own({ apartment: 2, office: 1, casino: 3 }), CATALOG);
    const drawn = (id: string) => plan.lots.filter(l => l.propId === id).length;
    expect(drawn('apartment')).toBeLessThanOrEqual(2);
    expect(drawn('office')).toBe(1);
    expect(drawn('casino')).toBeLessThanOrEqual(3);
  });

  it('carries the real owned count onto every sampled lot', () => {
    const plan = planCity(own({ apartment: 8_421 }), CATALOG);
    expect(plan.lots.length).toBeLessThanOrEqual(MAX_LOTS_PER_TIER);
    for (const lot of plan.lots) expect(lot.ownedCount).toBe(8_421);
    expect(plan.totalOwned).toBe(8_421);
  });

  it('ignores catalog entries with no zoning spec', () => {
    const rogue = [...CATALOG, { id: 'ghost', tier: 'not_a_tier' as PropertyTier }];
    const plan = planCity(own({ apartment: 2, ghost: 5 }), rogue);
    expect(plan.lots.every(l => l.propId !== 'ghost')).toBe(true);
  });
});
