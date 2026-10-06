import { estateArchitecture, mapEstates, publishedWealth, recentlyActive } from './worldMap';
import { WORLD_VIEW_LIMIT, type WorldEstate } from './world';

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
