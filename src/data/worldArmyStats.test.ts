import { EMPTY_WORLD_ARMY, mergeWorldArmy, sanitizeWorldArmy, worldArmyFromSnapshot } from './worldArmyStats';
import { hqSnapshotOf } from '../store/hqSelector';

const snap = (over: Record<string, unknown> = {}) => ({
  server_now: '2026-12-08T10:00:00Z',
  account: { troops: { infantry: 30, armor: 0, artillery: 5, spy: 2, raider: 0, warden: 0 }, wounded: { infantry: 3 }, wins: 7, power: 900 },
  jobs: [{ id: 'j1', kind: 'raid', status: 'outbound', army: { infantry: 10 } }],
  ...over,
}) as never;

describe('worldArmyStats', () => {
  it('counts living troops (ready, marching, wounded) and copies wins and power', () => {
    expect(worldArmyFromSnapshot(snap())).toEqual({ troops: 50, wins: 7, power: 900, at: Date.parse('2026-12-08T10:00:00Z') });
  });
  it('returns null without an account', () => {
    expect(worldArmyFromSnapshot({ server_now: '2026-12-08T10:00:00Z', account: null, jobs: [] } as never)).toBeNull();
  });
  it('ignores older snapshots and never lowers wins', () => {
    const now = { troops: 50, wins: 7, power: 900, at: 2000 };
    expect(mergeWorldArmy(now, { troops: 1, wins: 1, power: 1, at: 1000 })).toBe(now);
    expect(mergeWorldArmy(now, { troops: 40, wins: 3, power: 800, at: 3000 })).toEqual({ troops: 40, wins: 7, power: 800, at: 3000 });
    expect(mergeWorldArmy(now, { ...now })).toBe(now);
    expect(mergeWorldArmy(now, null)).toBe(now);
  });
  it('sanitizes junk to zeros', () => {
    expect(sanitizeWorldArmy({ troops: -4, wins: 'x', power: NaN })).toEqual(EMPTY_WORLD_ARMY);
    expect(sanitizeWorldArmy(null)).toEqual(EMPTY_WORLD_ARMY);
  });
  it('feeds the Empire HQ troops and battles-won requirements, adding to anything left on the old home army', () => {
    const base = { ownedProperties: {}, ownedFleets: {}, controlSites: {}, nemesisChapter: 1, nemesisDefeated: false } as never;
    const h = hqSnapshotOf({ ...(base as object), troops: { infantry: 4 }, totalBattlesWon: 2, worldArmy: { troops: 50, wins: 7, power: 900, at: 1 } } as never, 0);
    expect(h.troops).toBe(54);
    expect(h.battlesWon).toBe(9);
  });
});
