import { localCampaignSites, siteDistanceTiles, MIN_SITE_TILES } from './localCampaignSites';
import { ARMY_CAMPAIGNS, WARLORD_CATALOG } from './warlords';
import { WORLD_SIZE } from './world';

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('local campaign sites on the World map', () => {
  const home = { x: 48, y: 48 };
  it('places every campaign chapter and street warlord once', () => {
    const sites = localCampaignSites(home);
    const expected = ARMY_CAMPAIGNS.length + WARLORD_CATALOG.filter(d => !d.campaign).length;
    expect(sites).toHaveLength(expected);
    expect(new Set(sites.map(s => s.id)).size).toBe(expected);
  });
  it('is deterministic', () => {
    expect(localCampaignSites(home)).toEqual(localCampaignSites(home));
  });
  it('puts a site at least as far as its march, within a tile or two of it', () => {
    for (const s of localCampaignSites(home)) {
      const want = siteDistanceTiles(s.marchSec);
      expect(dist(s, home)).toBeGreaterThanOrEqual(want - 0.75);
      expect(dist(s, home)).toBeLessThanOrEqual(want + 8);
    }
    expect(siteDistanceTiles(0)).toBe(MIN_SITE_TILES);
  });
  it('never shares a tile with an estate, home or another site, and stays on the map', () => {
    const occupied = [{ x: 53, y: 48 }, { x: 43, y: 48 }, { x: 48, y: 53 }, { x: 48, y: 43 }];
    const sites = localCampaignSites(home, occupied);
    const keys = new Set([...occupied, home].map(p => `${p.x},${p.y}`));
    for (const s of sites) {
      expect(keys.has(`${s.x},${s.y}`)).toBe(false);
      keys.add(`${s.x},${s.y}`);
      expect(s.x).toBeGreaterThanOrEqual(0); expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThan(WORLD_SIZE); expect(s.y).toBeLessThan(WORLD_SIZE);
    }
  });
  it('still fits for an estate in a corner', () => {
    const sites = localCampaignSites({ x: 1, y: 1 });
    expect(sites.length).toBeGreaterThan(0);
    for (const s of sites) { expect(s.x).toBeGreaterThanOrEqual(0); expect(s.y).toBeGreaterThanOrEqual(0); }
  });
});
