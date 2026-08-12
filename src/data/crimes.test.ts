import { CRIME_CATALOG, calcSuccessRate, calcBailCost, calcLawyerCost } from './crimes';

const pickpocket = CRIME_CATALOG.find(c => c.id === 'pickpocket')!;
const zeroStats = { strength: 0, iq: 0, agility: 0, charisma: 0 };

describe('calcSuccessRate', () => {
  it('returns the crime base rate with no bonuses or penalties', () => {
    expect(calcSuccessRate(pickpocket, zeroStats, 0, 0, 0, 0)).toBeCloseTo(0.78, 5);
  });

  it('caps success rate at the crime tier ceiling (petty = 0.88)', () => {
    const boosted = { ...zeroStats, agility: 50 };
    expect(calcSuccessRate(pickpocket, boosted, 0, 0, 0, 0)).toBeCloseTo(0.88, 5);
  });

  it('caps the intel/wanted penalties rather than letting them stack unbounded', () => {
    // intelPenalty caps at 0.36 (policeIntel*0.06), wantedPenalty caps at 0.35
    // (wantedLevel*0.07) regardless of how far past the cap the inputs go —
    // 0.78 base - 0.36 - 0.35 = 0.07, still above the absolute 5% floor.
    expect(calcSuccessRate(pickpocket, zeroStats, 0, 100, 100, 0)).toBeCloseTo(0.07, 5);
    expect(calcSuccessRate(pickpocket, zeroStats, 0, 1000, 1000, 0)).toBeCloseTo(0.07, 5);
  });

  it('never drops below the absolute 5% floor', () => {
    // A crime whose base rate minus fully-capped penalties would go negative
    // must still clamp at 0.05, not go below it.
    const harshCrime = { ...pickpocket, baseSuccessRate: 0.5 };
    expect(calcSuccessRate(harshCrime, zeroStats, 0, 100, 100, 0)).toBeCloseTo(0.05, 5);
  });
});

describe('calcBailCost / calcLawyerCost', () => {
  // High enough wanted level that the raw formula clears the $5,000 floor —
  // otherwise every assertion below would just be re-testing the floor.
  it('scales bail with wanted level for a petty crime', () => {
    // base = cashMax(600) * pettyRate(3) = 1,800; wantedMult = 1 + 10*0.4 = 5.0
    expect(calcBailCost('pickpocket', 10, false)).toBe(9_000);
  });

  it('never lets a cheap crime\'s bail undercut the $5,000 floor', () => {
    // At low wanted, the raw formula (1,800 * 2.2 = 3,960) would sit below the
    // floor — bail must never be cheaper than the floor, only more expensive.
    expect(calcBailCost('pickpocket', 3, false)).toBe(5_000);
  });

  it('applies the judge discount', () => {
    expect(calcBailCost('pickpocket', 10, true)).toBeLessThan(calcBailCost('pickpocket', 10, false));
  });

  it('lawyer costs more than bail for the same situation', () => {
    expect(calcLawyerCost('pickpocket', 3, false)).toBeGreaterThan(calcBailCost('pickpocket', 3, false));
  });

  it('falls back to a flat cost for an unknown crime id', () => {
    expect(calcBailCost('not_a_real_crime', 0, false)).toBe(5_000);
    expect(calcLawyerCost('not_a_real_crime', 0, false)).toBe(12_500);
  });
});
