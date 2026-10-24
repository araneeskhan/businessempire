import { townTerrainHeight, townRiverX, townRoadX, townNoise } from './townLandscape';

it('keeps the settlement flat and carves a lower river bed', () => {
  for(const z of [-13,-6.5,0,6.5,13]) {
    expect(townTerrainHeight(0,z)).toBeCloseTo(-.12);
    expect(townTerrainHeight(5.1,z)).toBeCloseTo(-.12);
    expect(townTerrainHeight(townRiverX(z),z)).toBeLessThan(-.4);
  }
});
it('keeps paths, terrain and seeded vegetation finite and repeatable', () => {
  for(let i=0;i<250;i++) {
    expect(townNoise(i)).toBeGreaterThanOrEqual(0);expect(townNoise(i)).toBeLessThan(1);
    expect(townNoise(i)).toBe(townNoise(i));
    expect(Math.abs(townRoadX(i-125))).toBeLessThanOrEqual(.55);
    expect(Math.abs(townRiverX(i-125)+7.6)).toBeLessThanOrEqual(.85);
    expect(Number.isFinite(townTerrainHeight(i-125,i/3))).toBe(true);
  }
});
