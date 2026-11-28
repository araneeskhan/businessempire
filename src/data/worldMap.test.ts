import { estateArchitecture, estateMatchesLayer, mapEstates, mapLayerCounts, marchMapProgress, publishedWealth, recentlyActive } from './worldMap';
import { WORLD_VIEW_LIMIT, emptyWorldArmy, type WorldEstate, type WorldJob } from './world';

it('starts recalled formations at their actual turning point and returns them home', () => {
  const start = Date.parse('2026-11-22T10:00:00Z');
  const job: WorldJob = { id: 'recall', kind: 'raid', status: 'returning', recall_progress: 0.25, target_code: 'BE-RIVAL',
    target_name: 'Rival', started_at: new Date(start).toISOString(), due_at: new Date(start + 20_000).toISOString(),
    army: emptyWorldArmy(), from_x: 0, from_y: 0, to_x: 10, to_y: 0 };
  expect(marchMapProgress(job, start)).toBe(0.25);
  expect(marchMapProgress(job, start + 10_000)).toBe(0.125);
  expect(marchMapProgress(job, start + 20_000)).toBe(0);
  expect(marchMapProgress({ ...job, recall_progress: null }, start)).toBe(1);
});

const estate = (code: string, patch: Partial<WorldEstate> = {}): WorldEstate => ({
  player_code: code, username: code, empire_name: code, avatar_id: 'don', world_id: 1,
  x: 48, y: 48, power: 20, wealth_tier: 'Growing', properties: [], mine: false,
  friend: false, raids: false, duels: false, shield_until: '', ...patch,
});

describe('estate buildings and public details', () => {
  it('uses actual architecture instead of property thumbnails or avatars', () => {
    expect(estateArchitecture([])).toBe('headquarters');
    expect(estateArchitecture(['office', 'apartment'])).toBe('headquarters');
    expect(estateArchitecture(['skyscraper', 'office'])).toBe('tower');
    expect(estateArchitecture(['hotel', 'casino'])).toBe('resort');
    expect(estateArchitecture(['oil_empire', 'airport'])).toBe('industrial');
    expect(estateArchitecture(['tech_megacorp', 'skyscraper'])).toBe('campus');
    expect(estateArchitecture(['space_station'])).toBe('orbital');
    expect(estateArchitecture(['megayacht'])).toBe('harbor');
    expect(estateArchitecture(['not-in-catalog'])).toBe('headquarters');
  });
  it('does not confuse missing published wealth with zero or overflow large empires', () => {
    expect(publishedWealth(null)).toBe('Not synced');
    expect(publishedWealth(undefined)).toBe('Not synced');
    expect(publishedWealth('0')).not.toBe('Not synced');
    expect(publishedWealth('1e400')).toBe('$1.00e400');
    for (const bad of ['NaN', 'Infinity', '-15', '10junk', '1eInfinity']) expect(publishedWealth(bad)).toBe('Not synced');
  });
  it('only labels recently observed server activity, not old cloud saves or future timestamps', () => {
    const now = Date.UTC(2026, 9, 3, 12);
    expect(recentlyActive(estate('player'), now)).toBe(false);
    expect(recentlyActive(estate('player', { last_active_at: new Date(now - 60_000).toISOString() }), now)).toBe(true);
    expect(recentlyActive(estate('player', { last_active_at: new Date(now - 180_000).toISOString() }), now)).toBe(false);
    expect(recentlyActive(estate('player', { last_active_at: new Date(now + 60_000).toISOString() }), now)).toBe(false);
  });
});

describe('bounded estate layers', () => {
  it('counts real matches, not retained home or selected context markers', () => {
    const home = estate('home', { mine: true, raids: true, ally: true });
    const friend = estate('friend', { friend: true, raids: true });
    const rival = estate('rival', { raids: true });
    expect(mapLayerCounts([home, friend, rival, estate('neutral')])).toEqual({ all: 4, allies: 1, contested: 1 });
    expect(estateMatchesLayer(home, 'allies')).toBe(false);
    expect(estateMatchesLayer(home, 'contested')).toBe(false);
    expect(mapLayerCounts([home])).toEqual({ all: 1, allies: 0, contested: 0 });
    expect(mapLayerCounts([])).toEqual({ all: 0, allies: 0, contested: 0 });
  });
  it('uses the latest classification once when counting duplicate server rows', () => {
    expect(mapLayerCounts([estate('same', { raids: true }), estate('same', { friend: true })]))
      .toEqual({ all: 1, allies: 1, contested: 0 });
  });
  it('includes alliance members and excludes friendly estates from contested territory', () => {
    const ally = estate('ally', { ally: true, raids: true });
    const friend = estate('friend', { friend: true, raids: true });
    const rival = estate('rival', { raids: true });
    expect(mapEstates([ally, friend, rival], 'allies', null)).toEqual([ally, friend]);
    expect(mapEstates([ally, friend, rival], 'contested', null)).toEqual([rival]);
  });
  const home = estate('home', { mine: true });
  const friend = estate('friend', { friend: true });
  const rival = estate('rival', { raids: true });
  const other = estate('other');
  it('keeps home and a selected player visible in filtered layers', () => {
    expect(mapEstates([rival, other, friend, home], 'allies', 'rival').map(e => e.player_code)).toEqual(['home', 'rival', 'friend']);
    expect(mapEstates([other, home, friend, rival], 'contested', null).map(e => e.player_code)).toEqual(['home', 'rival']);
  });
  it('deduplicates region and search results using the latest supplied row', () => {
    const updated = estate('rival', { power: 100 });
    expect(mapEstates([rival, updated], 'all', null)).toEqual([updated]);
  });
  it('retains home and selection even at the render budget', () => {
    const crowded = Array.from({ length: 300 }, (_, i) => estate(String(i)));
    const rows = mapEstates([...crowded, home, other], 'all', 'other');
    expect(rows).toHaveLength(WORLD_VIEW_LIMIT);
    expect(rows.slice(0, 2)).toEqual([home, other]);
  });
  it('does not mutate server rows or the input order', () => {
    const rows = [other, home, rival];
    mapEstates(rows, 'all', 'rival');
    expect(rows).toEqual([other, home, rival]);
  });
});
