import { migrateSave, ensureStateShape, SAVE_VERSION, migrateToEmpireHQ } from './saveMigration';
import { SAVE_KEYS } from './saveSchema';
import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { hqBuildSeconds } from '../data/cityBuilder';

describe('Empire HQ persistence and migration', () => {
  it('is persisted locally and to the cloud', () => {
    expect(SAVE_KEYS).toEqual(expect.arrayContaining(['hqLevel', 'hqLegacyAccess']));
  });

  it('a fresh save migrates to level 1 with nothing grandfathered', () => {
    const out = migrateToEmpireHQ({});
    expect(out).toEqual({ hqLevel: 1, hqLegacyAccess: [] });
  });

  it('a veteran keeps every system they could already reach and opens at the level they earned', () => {
    const veteran = {
      saveVersion: 43,
      xp: 700_000, // past the old level-50 auction gate
      totalEarned: '5e12',
      ownedProperties: Object.fromEntries(['apartment', 'office', 'mall', 'hotel', 'casino', 'airport', 'bank', 'stadium']
        .map(id => [id, { count: 40, upgradeLevel: 2 }])),
      ownedFleets: { van: { count: 5, level: 1, hasDriver: true } },
      troops: { enforcer: 600, sharpshooter: 100 },
      totalBattlesWon: 40,
      controlSites: { civic_quarter: {}, financial_hub: {}, leisure_coast: {} },
      nemesisChapter: 4, nemesisDefeated: false,
    };
    const migrated = migrateSave(veteran as never, 43) as Record<string, unknown>;
    expect(migrated.saveVersion).toBe(SAVE_VERSION);
    expect(migrated.hqLegacyAccess).toEqual(['army', 'crime', 'legal', 'ventures', 'blackMarket', 'auctions']);
    expect(migrated.hqLevel).toBeGreaterThanOrEqual(9);
    expect(migrateToEmpireHQ(veteran).hqLevel).toBe(migrated.hqLevel);
  });

  it('a corrupt blob is normalized instead of crashing', () => {
    const shaped = ensureStateShape({ hqLevel: 'banana', hqLegacyAccess: { a: 1 } } as never) as Record<string, unknown>;
    expect(shaped.hqLevel).toBe(1);
    expect(shaped.hqLegacyAccess).toEqual([]);
  });
});

describe('upgradeHQ', () => {
  beforeEach(() => useGameStore.setState({ hqLevel: 1, hqLegacyAccess: [], ownedProperties: {}, money: D(0) } as never));

  it('refuses without spending when requirements are not met', () => {
    useGameStore.setState({ money: D(1e9) } as never);
    const result = useGameStore.getState().upgradeHQ();
    expect(result.ok).toBe(false);
    expect(useGameStore.getState().money.toNumber()).toBe(1e9);
    expect(useGameStore.getState().hqLevel).toBe(1);
  });

  it('charges exactly the level cost and opens the next systems', () => {
    useGameStore.setState({ money: D(10_000),
      ownedProperties: { apartment: { count: 3, upgradeLevel: 0, hasManager: false, nextCost: 150, upgradeCost: 50 } } } as never);
    const before = useGameStore.getState();
    expect(before.hasFeature('army')).toBe(false);
    const result = useGameStore.getState().upgradeHQ();
    expect(result).toMatchObject({ ok: true, level: 2 });
    expect(useGameStore.getState().money.toNumber()).toBe(9_500);
    expect(useGameStore.getState().hqLevel).toBe(1);          // construction takes real time
    expect(useGameStore.getState().upgradeHQ().ok).toBe(false); // one HQ job at a time
    const endsAt = (result as { endsAt: number }).endsAt;
    expect(endsAt - Date.now()).toBeLessThanOrEqual(hqBuildSeconds(2) * 1000);
    useGameStore.getState().tickCityBuilds(endsAt);
    const after = useGameStore.getState();
    expect(after.hqLevel).toBe(2);
    expect(after.money.toNumber()).toBe(9_500);
    expect(after.hasFeature('army')).toBe(true);
  });

  it('refunds an HQ job that would skip a level instead of applying it', () => {
    useGameStore.setState({ hqLevel: 1, money: D(0), cityBuilds: [
      { id: 'x', kind: 'hq', building: 'hq', toLevel: 4, startedAt: 0, endsAt: 1, cost: 700 }] } as never);
    expect(useGameStore.getState().tickCityBuilds(10)).toEqual([]);
    expect(useGameStore.getState().hqLevel).toBe(1);
    expect(useGameStore.getState().money.toNumber()).toBe(700);
    expect(useGameStore.getState().cityBuilds).toHaveLength(0);
  });
});
