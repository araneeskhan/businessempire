import { getMilestoneMultiplier, nextMilestone, getMaintenanceRate, getPriceMult } from './properties';

describe('getMilestoneMultiplier', () => {
  it('is 1x below the first milestone', () => {
    expect(getMilestoneMultiplier(0)).toBe(1);
    expect(getMilestoneMultiplier(9)).toBe(1);
  });

  it('steps up at each milestone threshold', () => {
    expect(getMilestoneMultiplier(10)).toBe(2);
    expect(getMilestoneMultiplier(24)).toBe(2);
    expect(getMilestoneMultiplier(25)).toBe(4);
    expect(getMilestoneMultiplier(400)).toBe(128);
  });
});

describe('nextMilestone', () => {
  it('finds the next threshold above the current count', () => {
    expect(nextMilestone(5)).toBe(10);
    expect(nextMilestone(10)).toBe(25);
  });

  it('returns null past the last milestone', () => {
    expect(nextMilestone(500)).toBeNull();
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
