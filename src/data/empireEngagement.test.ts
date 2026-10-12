import { fitoutOccupancy, normalizeEngagement, supplyOffers, venueBookingQuote } from './empireEngagement';
import { leaseOccupancy, normalizeOperations, storyChapter } from './empireOperations';
import { emptyWorldArmy, type WorldAccount, type WorldReport } from './world';
import { objectiveFormationIssue, objectivePower } from './worldObjectives';
import { battleDebrief, intelFreshness } from './battleDebrief';

describe('connected activity rules', () => {
  it('exposes venue downside and trades enhanced support for cost and lower risk', () => {
    const standard = venueBookingQuote('stadium', 'championship', 1, undefined, 10, 'market', 'standard', false, false)!;
    const enhanced = venueBookingQuote('stadium', 'championship', 1, undefined, 10, 'market', 'enhanced', false, true)!;
    expect(enhanced.cost).toBeGreaterThan(standard.cost);
    expect(enhanced.risk).toBeLessThan(standard.risk);
    expect(enhanced.attendance).toBeGreaterThan(standard.attendance);
    expect(standard.downside).toBeLessThan(standard.cost);
    expect(venueBookingQuote('laboratory', 'housing', 1, undefined, 10, 'market', 'standard', false, false)?.revenue).toBe(0);
  });
  it('keeps a supply offer stable within its half-hour window', () => {
    const a = supplyOffers(1_800_001), b = supplyOffers(1_900_000), next = supplyOffers(3_600_001);
    expect(a).toEqual(b);
    expect(a[0].id).not.toBe(next[0].id);
    expect(a.every(o => o.deadline === 3_600_000 && o.reward > 0)).toBe(true);
  });
  it('matches tenant fit-outs to the chosen audience and caps occupancy', () => {
    expect(fitoutOccupancy('accessibility', 'families')).toBeGreaterThan(fitoutOccupancy('accessibility', 'corporate'));
    expect(fitoutOccupancy('premium', 'corporate')).toBeGreaterThan(fitoutOccupancy('premium', 'families'));
    const property = { id: 'apartment', count: 1, upgradeLevel: 0, hasManager: false, nextCost: 500, upgradeCost: 500, condition: 100 };
    expect(leaseOccupancy(property, 'families', 0.85, 1, fitoutOccupancy('accessibility', 'families', 3))).toBe(0.98);
  });
  it('repairs corrupt saves without inventing bookings or research', () => {
    expect(normalizeEngagement({ venueBookings: [{ cost: -1 }], venueResearch: { efficiency: Infinity, housing: 99 },
      propertyFitouts: { nonexistent: 'premium' }, fitoutJobs: null })).toMatchObject({ venueBookings: [], propertyFitouts: {}, fitoutJobs: [], venueResearch: { efficiency: 0, housing: 0 } });
  });
  it('rejects incomplete advanced story saves and branches on earlier choices', () => {
    const arc = { id: 'story', kind: 'supplier' as const, stage: 2 as const, choice: 'pressure' as const, openedAt: 100, dueAt: 1000, quote: 100 };
    expect(normalizeOperations({ storyArc: arc }).storyArc).toBeNull();
    const hardLine = { ...arc, choices: ['pressure' as const, 'pressure' as const], spent: 80 };
    expect(normalizeOperations({ storyArc: hardLine }).storyArc).toEqual(hardLine);
    expect(storyChapter(hardLine).text).not.toBe(storyChapter({ ...arc, choices: ['transparent', 'transparent'] }).text);
  });
});

describe('verified operational explanations', () => {
  it('uses objective-specific composition instead of generic combat power', () => {
    const army = { infantry: 10, armor: 5, artillery: 2, spy: 0 };
    const account = { weapons_level: 3, logistics_level: 2 } as WorldAccount;
    expect(objectivePower('escort', army, account)).toBe(Math.floor(104 * 1.1));
    expect(objectiveFormationIssue('sabotage', army)).not.toBeNull();
    const sabotage = { ...emptyWorldArmy(), infantry: 4, spy: 6 };
    expect(objectiveFormationIssue('sabotage', sabotage)).toBeNull();
    expect(objectivePower('sabotage', sabotage, account)).toBe(56);
  });
  it('derives debrief values from the recorded result, including admitted versus lost troops', () => {
    const report = { kind: 'raid', attack_power: 120, defense_power: 100, army: { ...emptyWorldArmy(), infantry: 6 },
      wounded: { ...emptyWorldArmy(), infantry: 4 }, killed: { ...emptyWorldArmy(), infantry: 2 } } as WorldReport;
    expect(battleDebrief(report)).toMatchObject({ attack: 120, defense: 100, casualties: 6, wounded: 4, killed: 2 });
    expect(battleDebrief(report)?.summary).toContain('20% above');
  });
  it('expires intelligence at its server timestamp', () => {
    const report = { created_at: new Date(1000).toISOString(), expires_at: new Date(301000).toISOString() } as WorldReport;
    expect(intelFreshness(report, 31000).label).toBe('Fresh');
    expect(intelFreshness(report, 101000).label).toBe('Aging');
    expect(intelFreshness(report, 301000).label).toBe('Expired');
  });
});
