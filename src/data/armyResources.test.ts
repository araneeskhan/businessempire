import { resourceRates, accrue, MATERIALS_RATE, FUEL_RATE, RESOURCE_START, stockpileCap, hqStorageMult, HQ_STORAGE_STEP } from './armyResources';
import { TROOP_CATALOG, trainingCost, maxTrainable } from './troops';
import { BARRACKS_LEVELS, unlockLevelFor } from './facilities';

describe('materials and fuel come from what you own', () => {
  it('nothing owned makes nothing', () => {
    expect(resourceRates({ tierCounts: {}, fleetUnits: 0 })).toEqual({ materials: 0, fuel: 0 });
  });
  it('scales with counts, not with income', () => {
    const one = resourceRates({ tierCounts: { office: 1, airport: 1 }, fleetUnits: 2 });
    const two = resourceRates({ tierCounts: { office: 2, airport: 2 }, fleetUnits: 4 });
    expect(two.materials).toBeCloseTo(one.materials * 2);
    expect(two.fuel).toBeCloseTo(one.fuel * 2);
  });
  it('every tier makes at least one of the two only if it is not a starter tier', () => {
    expect(MATERIALS_RATE.apartment + FUEL_RATE.apartment).toBe(0);
    expect(MATERIALS_RATE.office).toBeGreaterThan(0);
  });
  it('accrues to the cap and never cuts a stock above a lowered cap', () => {
    expect(accrue(0, 1, 50, 100)).toBe(50);
    expect(accrue(90, 1, 50, 100)).toBe(100);
    expect(accrue(150, 1, 50, 100)).toBe(150);
    expect(accrue(NaN, 1, 10, 100)).toBe(10);
  });
});

describe('troop costs', () => {
  it('the starter class needs neither, so nobody is blocked on day one', () => {
    const first = BARRACKS_LEVELS[0].unlocks[0];
    const cost = trainingCost(first, 10);
    expect(cost.materials + cost.fuel).toBe(0);
  });
  it('a first batch of every geared class fits in the opening stock', () => {
    for (const def of TROOP_CATALOG) {
      expect(def.trainCostMaterials).toBeLessThanOrEqual(RESOURCE_START);
      expect(def.trainCostFuel).toBeLessThanOrEqual(RESOURCE_START);
    }
  });
  it('heavier classes need more gear than earlier ones', () => {
    const geared = (id: Parameters<typeof unlockLevelFor>[0]) => trainingCost(id, 1).materials + trainingCost(id, 1).fuel;
    expect(geared('heavy')).toBeGreaterThan(geared('ranged'));
    expect(geared('air')).toBeGreaterThan(geared('raider'));
  });
  it('maxTrainable names materials or fuel when that is the binding limit', () => {
    expect(maxTrainable('guard', 100, 1e12, 1e9, 24, 1e9).gate).toBe('materials');
    expect(maxTrainable('air', 100, 1e12, 1e9, 1e9, 40).gate).toBe('fuel');
    expect(maxTrainable('infantry', 100, 1e12, 1e9, 0, 0).max).toBe(100); // infantry ignores both
  });
});

describe('crime gear drops', () => {
  const { CRIME_RESOURCE_DROP, addCapped } = require('./armyResources');
  it('climb with the job tier, petty brings none', () => {
    expect(CRIME_RESOURCE_DROP.petty.materials + CRIME_RESOURCE_DROP.petty.fuel).toBe(0);
    expect(CRIME_RESOURCE_DROP.elite.materials).toBeGreaterThan(CRIME_RESOURCE_DROP.organized.materials);
    expect(CRIME_RESOURCE_DROP.organized.fuel).toBeGreaterThan(CRIME_RESOURCE_DROP.street.fuel);
  });
  it('fill to the cap and never cut a stock above it', () => {
    expect(addCapped(90, 30, 100)).toBe(100);
    expect(addCapped(150, 30, 100)).toBe(150);
  });
});

describe('the HQ storehouse widens the stockpile', () => {
  it('is exactly the barracks cap at HQ 1, so no save loses room', () => {
    for (const b of BARRACKS_LEVELS) {
      expect(stockpileCap(b.supplyCap, 1, 0)).toBe(b.supplyCap);
      expect(stockpileCap(b.supplyCap, 1, 0.2)).toBe(Math.floor(b.supplyCap * 1.2));
    }
  });
  it('grows by a flat step per HQ level and never shrinks', () => {
    let prev = 0;
    for (let hq = 1; hq <= 12; hq++) {
      expect(hqStorageMult(hq)).toBeCloseTo(1 + HQ_STORAGE_STEP * (hq - 1));
      const cap = stockpileCap(800, hq, 0);
      expect(cap).toBeGreaterThanOrEqual(prev);
      prev = cap;
    }
    expect(hqStorageMult(0)).toBe(1);
    expect(hqStorageMult(NaN)).toBe(1);
    expect(hqStorageMult(99)).toBe(hqStorageMult(12));
  });
});
