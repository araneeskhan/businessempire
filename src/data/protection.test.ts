import { MAX_RAID_COVER, coveredTake, protectionStatus, raidCover } from './protection';

describe('raid cover', () => {
  it('an empty garrison covers nothing', () => {
    expect(raidCover(0, 1000)).toBe(0);
    expect(raidCover(NaN, 1000)).toBe(0);
  });

  it('grows with strength and is capped below 100% — banking stays the only full counterplay', () => {
    expect(raidCover(500, 1000)).toBeCloseTo(MAX_RAID_COVER / 2);
    expect(raidCover(1000, 1000)).toBe(MAX_RAID_COVER);
    expect(raidCover(1e9, 1)).toBe(MAX_RAID_COVER);
    expect(MAX_RAID_COVER).toBeLessThan(1);
  });

  it('never makes a raid take more, or less than zero', () => {
    expect(coveredTake(1000, 0)).toBe(1000);
    expect(coveredTake(1000, MAX_RAID_COVER)).toBe(250);
    expect(coveredTake(1000, 5)).toBe(250); // a corrupt cover is clamped to the cap
    expect(coveredTake(-5, 0.5)).toBe(0);
  });
});

describe('protection status', () => {
  it('names the verdict from the cover', () => {
    expect(protectionStatus({ cashOnHand: 100, vault: 0, garrisonPower: 0, threatPower: 10 }).verdict).toBe('exposed');
    expect(protectionStatus({ cashOnHand: 100, vault: 0, garrisonPower: 3, threatPower: 10 }).verdict).toBe('partial');
    expect(protectionStatus({ cashOnHand: 100, vault: 50, garrisonPower: 20, threatPower: 10 })).toMatchObject({ verdict: 'guarded', banked: 50, atRisk: 100 });
  });
});
