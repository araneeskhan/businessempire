import {
  HQ_LEVELS, HQ_MAX_LEVEL, HQ_FEATURES, METRIC_SIDE, canUpgradeHQ, clampHQLevel, earnedHQLevel, emptyHQSnapshot,
  featureUnlockLevel, hqProgress, isFeatureUnlocked, sanitizeLegacyAccess, type HQSnapshot,
} from './empireHQ';
import { PROPERTY_CATALOG } from './properties';

const maxed = (): HQSnapshot => ({ properties: 1e6, propertyTypes: PROPERTY_CATALOG.length, netWorth: 1e15,
  troops: 1e6, battlesWon: 1e4, fleet: 1e4, districts: 4, valeChapter: 7 });

describe('Empire HQ ladder — design rules', () => {
  it('is a contiguous 1..max ladder starting free', () => {
    expect(HQ_LEVELS.map(l => l.level)).toEqual(Array.from({ length: HQ_MAX_LEVEL }, (_, i) => i + 1));
    expect(HQ_LEVELS[0].cost).toBe(0);
    expect(HQ_LEVELS[0].requirements).toHaveLength(0);
  });

  it('asks for BOTH the business and the army on every level from 3 up (level 2 is what opens the army)', () => {
    expect(HQ_LEVELS[1].unlocks).toContain('army');
    for (const def of HQ_LEVELS.slice(2)) {
      const sides = new Set(def.requirements.map(r => METRIC_SIDE[r.metric]));
      expect([def.level, sides.has('business'), sides.has('military')]).toEqual([def.level, true, true]);
    }
  });

  it('costs strictly rise and stay flat numbers inside the property ladder', () => {
    const costs = HQ_LEVELS.map(l => l.cost);
    for (let i = 1; i < costs.length; i++) expect(costs[i]).toBeGreaterThan(costs[i - 1]);
    const topProperty = Math.max(...PROPERTY_CATALOG.map(p => p.cost));
    expect(costs[costs.length - 1]).toBeLessThanOrEqual(topProperty);
  });

  it('never asks for more districts than exist or more property types than the catalogue has', () => {
    for (const def of HQ_LEVELS) for (const r of def.requirements) {
      if (r.metric === 'districts') expect(r.target).toBeLessThanOrEqual(4);
      if (r.metric === 'propertyTypes') expect(r.target).toBeLessThanOrEqual(PROPERTY_CATALOG.length);
      if (r.metric === 'valeChapter') expect(r.target).toBeLessThanOrEqual(7);
    }
  });

  it('unlocks each gated feature exactly once, Army first so the military half is met early', () => {
    const all = HQ_LEVELS.flatMap(l => l.unlocks);
    expect(new Set(all).size).toBe(all.length);
    expect(featureUnlockLevel('army')).toBe(2);
    // Every level that asks for troops must come after the Army unlock.
    for (const def of HQ_LEVELS) if (def.requirements.some(r => METRIC_SIDE[r.metric] === 'military'))
      expect(def.level).toBeGreaterThanOrEqual(featureUnlockLevel('army'));
  });

  it('a maxed empire can climb every level; an empty one cannot leave level 1', () => {
    expect(earnedHQLevel(maxed())).toBe(HQ_MAX_LEVEL);
    expect(earnedHQLevel(emptyHQSnapshot())).toBe(1);
  });
});

describe('progress and upgrade verdicts', () => {
  it('refuses until every requirement is met, then until cash covers the cost', () => {
    const snap = emptyHQSnapshot();
    expect(canUpgradeHQ(1, snap, 1e9)).toEqual({ ok: false, reason: 'Finish every requirement first' });
    snap.properties = 3; snap.netWorth = 1_000;
    expect(canUpgradeHQ(1, snap, 499)).toEqual({ ok: false, reason: 'Not enough cash' });
    expect(canUpgradeHQ(1, snap, 500)).toEqual({ ok: true, cost: 500, to: 2 });
  });

  it('reports a top-level HQ honestly instead of inventing a next level', () => {
    const p = hqProgress(HQ_MAX_LEVEL, maxed(), 1e20);
    expect(p.next).toBeNull();
    expect(p.fraction).toBe(1);
    expect(canUpgradeHQ(HQ_MAX_LEVEL, maxed(), 1e20).ok).toBe(false);
  });

  it('fraction is bounded and moves with each requirement', () => {
    const empty = hqProgress(1, emptyHQSnapshot(), 0).fraction;
    const half = hqProgress(1, { ...emptyHQSnapshot(), properties: 3 }, 0).fraction;
    expect(empty).toBeGreaterThanOrEqual(0);
    expect(half).toBeGreaterThan(empty);
    expect(hqProgress(1, { ...emptyHQSnapshot(), properties: 1e9, netWorth: 1e9 }, 1e9).fraction).toBe(1);
  });

  it('treats NaN or corrupt metrics as zero, never as met', () => {
    const snap = { ...emptyHQSnapshot(), properties: NaN, netWorth: Infinity };
    const p = hqProgress(1, snap, 0);
    expect(p.requirements.find(r => r.metric === 'properties')?.met).toBe(false);
  });
});

describe('feature access', () => {
  it('opens by level, and legacy access keeps a pre-HQ player\'s systems open', () => {
    expect(isFeatureUnlocked(1, 'crime')).toBe(false);
    expect(isFeatureUnlocked(featureUnlockLevel('crime'), 'crime')).toBe(true);
    expect(isFeatureUnlocked(1, 'crime', ['crime'])).toBe(true);
  });

  it('clamps and sanitizes whatever a save hands back', () => {
    expect(clampHQLevel(undefined)).toBe(1);
    expect(clampHQLevel(99)).toBe(HQ_MAX_LEVEL);
    expect(clampHQLevel(3.7)).toBe(3);
    expect(sanitizeLegacyAccess(['army', 'bogus', 7, 'crime'])).toEqual(['army', 'crime']);
    expect(sanitizeLegacyAccess(null)).toEqual([]);
    expect(HQ_FEATURES.length).toBeGreaterThan(0);
  });
});
