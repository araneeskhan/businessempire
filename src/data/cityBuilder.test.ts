import {
  CITY_PLOTS, builderCount, builderIssue, busyBuilds, canPlace, ensureWallPlaced, hqBuildSeconds, plotUnlockHQ,
  plotsUnlocked, sanitizeCityBuilds, sanitizeCityPlots, seedCityPlots, wallBuildSeconds, type CityBuild,
} from './cityBuilder';

const job = (over: Partial<CityBuild> = {}): CityBuild => ({
  id: 'j1', kind: 'place', building: 'market', plot: 'p2', startedAt: 0, endsAt: 1_000, cost: 0, ...over,
});
const base = { plot: 'p1', id: 'market' as const, hqLevel: 1, cash: 1e9, worldReady: true, plots: {}, builds: [] as CityBuild[] };

describe('plots', () => {
  it('opens two plots at HQ 1, one more per level, six at most', () => {
    expect(plotsUnlocked(1)).toBe(2);
    expect(plotsUnlocked(2)).toBe(3);
    expect(plotsUnlocked(5)).toBe(6);
    expect(plotsUnlocked(12)).toBe(6);
  });
  it('plotUnlockHQ agrees with plotsUnlocked for every HQ level', () => {
    for (let hq = 1; hq <= 12; hq++)
      CITY_PLOTS.forEach((_, i) => expect(i < plotsUnlocked(hq)).toBe(hq >= plotUnlockHQ(i)));
  });
});

describe('builders', () => {
  it('a second builder joins at HQ 6', () => {
    expect(builderCount(5)).toBe(1);
    expect(builderCount(6)).toBe(2);
    const one = [job()];
    expect(builderIssue(one, 5)).toBeTruthy();
    expect(builderIssue(one, 6)).toBeNull();
  });
  it('a finished job no longer holds a builder once `now` is given', () => {
    const done = [job({ endsAt: 500 })];
    expect(builderIssue(done, 1)).toBeTruthy();
    expect(builderIssue(done, 1, 1_000)).toBeNull();
    expect(busyBuilds(done, 400)).toHaveLength(1);
  });
});

describe('build times', () => {
  it('grow with the level', () => {
    expect(hqBuildSeconds(2)).toBe(45);
    expect(hqBuildSeconds(3)).toBeGreaterThan(hqBuildSeconds(2));
    expect(wallBuildSeconds(1)).toBe(60);
    expect(wallBuildSeconds(2)).toBeGreaterThan(wallBuildSeconds(1));
  });
});

describe('canPlace', () => {
  it('accepts a valid placement', () => expect(canPlace(base).ok).toBe(true));
  it('rejects each failure in order', () => {
    expect(canPlace({ ...base, plot: 'nope' }).reason).toBe('Unknown plot');
    expect(canPlace({ ...base, plot: 'p4' }).reason).toBe('Opens at HQ 3');
    expect(canPlace({ ...base, plots: { p1: 'barracks' } }).reason).toBe('This plot is taken');
    expect(canPlace({ ...base, plot: 'p2', plots: { p1: 'market' } }).reason).toBe('Already built');
    expect(canPlace({ ...base, id: 'hospital' }).reason).toBe('Needs HQ 2');
    expect(canPlace({ ...base, id: 'barracks', worldReady: false }).reason).toBe('Enter the World first');
    expect(canPlace({ ...base, builds: [job({ plot: 'p2', building: 'barracks' })] }).reason).toBe('Your builder is busy');
    expect(canPlace({ ...base, cash: 10 }).reason).toBe('Not enough cash');
  });
  it('places a wall that already has levels for free and without a builder', () => {
    const v = canPlace({ ...base, id: 'wall', hqLevel: 3, plot: 'p3', cash: 0, wallLevel: 2, builds: [job({ plot: 'p2', building: 'barracks' })] });
    expect(v.ok).toBe(true);
  });
});

describe('seeding and sanitising', () => {
  it('an unprogressed save opens on an empty field', () => expect(seedCityPlots(1, 0, false)).toEqual({}));
  it('a wall with levels is always seeded', () => {
    const plots = seedCityPlots(3, 2, true);
    expect(Object.values(plots)).toContain('wall');
    expect(Object.keys(plots).length).toBeLessThanOrEqual(plotsUnlocked(3));
  });
  it('ensureWallPlaced puts a levelled wall on a free plot and changes nothing otherwise', () => {
    const plots = { p1: 'barracks' as const };
    expect(ensureWallPlaced(plots, 0, 3)).toBe(plots);
    expect(ensureWallPlaced(plots, 2, 3)).toEqual({ p1: 'barracks', p2: 'wall' });
    const full = { p1: 'barracks' as const, p2: 'market' as const };
    expect(ensureWallPlaced(full, 2, 1)).toBe(full);
  });
  it('drops duplicates, unknown plots/buildings and extra jobs', () => {
    expect(sanitizeCityPlots({ p1: 'market', p2: 'market', p9: 'lab', p3: 'castle' })).toEqual({ p1: 'market' });
    const many = Array.from({ length: 6 }, (_, i) => job({ id: `j${i}` }));
    expect(sanitizeCityBuilds([...many, { kind: 'bogus' }, null])).toHaveLength(4);
  });
});
