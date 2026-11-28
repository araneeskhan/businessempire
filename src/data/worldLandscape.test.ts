import { ATLAS_REGIONS, ATLAS_RIVERS, atlasBiome, atlasRiverPath, atlasRiverX, atlasRoadPath, atlasRoadY, landscapeFeatures, landscapeSectors } from './worldLandscape';
it('places the same connected decorative regions for every viewer', () => {
  for (const region of ATLAS_REGIONS) expect(atlasBiome(region.x, region.y)).toBe(region.kind);
  expect(atlasBiome(48, 42)).toBe('countryside');
  expect(atlasBiome(NaN, 3)).toBe('countryside');
});
it('uses the same geography for overlapping views, independent of player location',()=>{
  const a=landscapeSectors({min_x:0,min_y:0,max_x:24,max_y:24});
  const b=landscapeSectors({min_x:8,min_y:8,max_x:32,max_y:32});
  for(const sector of a.filter(s=>s.x>=8&&s.y>=8)) expect(b.find(s=>s.x===sector.x&&s.y===sector.y)).toEqual(sector);
  expect(a.some(s=>s.terrain==='highlands')).toBe(true);
});
it('bounds geography to the finite shared world and rejects nonfinite views',()=>{
  const all=landscapeSectors({min_x:-999,min_y:-999,max_x:999,max_y:999});
  expect(all).toHaveLength(144); expect(new Set(all.map(s=>s.x+':'+s.y)).size).toBe(144);
  expect(landscapeSectors({min_x:NaN,min_y:0,max_x:10,max_y:10})).toEqual([]);
});

it('connects every road edge and matches the height used for bridge placement', () => {
  const numbers = (path: string) => path.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)!.map(Number);
  for (let y = 0; y < 96; y += 8) {
    for (let x = 0; x < 88; x += 8) {
      const left = numbers(atlasRoadPath(x, y)), right = numbers(atlasRoadPath(x + 8, y));
      expect(left.at(-1)).toBeCloseTo(right[1], 9);
      expect(left.at(-1)! / 72 + y).toBeCloseTo(atlasRoadY(x + 8, y), 9);
      expect(left[1]).toBe(left[3]);
      expect(left[5]).toBe(left[7]);
    }
  }
});

it('joins river positions and tangents across every sector boundary', () => {
  const numbers = (path: string) => path.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)!.map(Number);
  for (const center of ATLAS_RIVERS) {
    for (let y = 0; y < 88; y += 8) {
      const before = numbers(atlasRiverPath(center, y)), after = numbers(atlasRiverPath(center, y + 8));
      expect(before.at(-2)).toBeCloseTo(after[0], 9);
      expect(before.at(-1)).toBe(576);
      const arriving = (before.at(-2)! - before.at(-4)!) / (before.at(-1)! - before.at(-3)!);
      const departing = (after[2] - after[0]) / (after[3] - after[1]);
      expect(arriving).toBeCloseTo(departing, 9);
      expect(before.at(-2)! / 72 + center).toBeCloseTo(atlasRiverX(center, y + 8), 9);
    }
  }
});

it('generates bounded deterministic scenery, keeping river and road corridors clear', () => {
  const sectors = landscapeSectors({ min_x: 0, min_y: 0, max_x: 95, max_y: 95 });
  const kinds = new Set<string>();
  for (const sector of sectors) {
    const features = landscapeFeatures(sector);
    expect(features).toEqual(landscapeFeatures({ ...sector }));
    expect(features.length).toBeLessThanOrEqual(20);
    for (const feature of features) {
      kinds.add(feature.kind);
      expect(feature.x).toBeGreaterThan(0);
      expect(feature.x).toBeLessThan(8);
      expect(feature.y).toBeGreaterThan(0);
      expect(feature.y).toBeLessThan(8);
      expect(Math.abs(atlasRoadY(sector.x + feature.x, sector.y) - sector.y - feature.y)).toBeGreaterThan(.55);
      for (const river of ATLAS_RIVERS) expect(Math.abs(atlasRiverX(river, sector.y + feature.y) - sector.x - feature.x)).toBeGreaterThan(.9);
    }
  }
  expect([...kinds].sort()).toEqual(['desert_rocks', 'dunes', 'field', 'grove', 'hamlet', 'pond', 'ridge']);
  const home = landscapeFeatures(sectors.find(sector => sector.x === 48 && sector.y === 48)!);
  expect(Math.max(...home.map(point => point.x)) - Math.min(...home.map(point => point.x))).toBeGreaterThan(4);
  expect(Math.max(...home.map(point => point.y)) - Math.min(...home.map(point => point.y))).toBeGreaterThan(4);
});
