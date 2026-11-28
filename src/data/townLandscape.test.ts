import * as THREE from 'three';
import { townTerrainHeight, townRiverX, townRoadX, townNoise, townPositions, dashboardTownPositions, townCameraFrustum } from './townLandscape';

it('keeps the settlement flat and carves a lower river bed', () => {
  for(const z of [-13,-6.5,0,6.5,13]) {
    expect(townTerrainHeight(0,z)).toBeCloseTo(-.12);
    expect(townTerrainHeight(5.1,z)).toBeCloseTo(-.12);
    expect(townTerrainHeight(townRiverX(z),z)).toBeLessThan(-.4);
  }
});
it.each([false, true])('keeps the town square central and landmarks separated on wide=%s layouts', wide => {
  const positions = townPositions(wide);
  expect(positions).toHaveLength(10);
  expect(Math.hypot(...positions[3])).toBeLessThan(1);
  for (let i = 0; i < positions.length; i++) for (let j = i + 1; j < positions.length; j++) {
    expect(Math.hypot(positions[i][0] - positions[j][0], positions[i][1] - positions[j][1])).toBeGreaterThan(5.4);
  }
});
it.each([false, true])('leaves open space and keeps expanded dashboard plots away from the river on wide=%s', wide => {
  const plots = dashboardTownPositions(wide);
  expect(plots).toHaveLength(10);
  for (let i = 0; i < plots.length; i++) {
    const [x, z] = plots[i];
    expect(Math.abs(x - townRiverX(z, wide, true))).toBeGreaterThan(3.3);
    expect(townTerrainHeight(x, z, wide, true)).toBeCloseTo(-.12);
    for (const [otherX, otherZ] of plots.slice(i + 1)) {
      expect(Math.hypot(x - otherX, z - otherZ)).toBeGreaterThan(5.8);
    }
  }
});
it.each([[320,480],[320,600],[360,720],[768,600]])('keeps landmark labels clear of the dashboard overlays at %i × %i', (width,height) => {
  const header = 140, dock = 82;
  const frame = townCameraFrustum(width, height, header + 60, dock + 95);
  const camera = new THREE.OrthographicCamera(frame.left, frame.right, frame.top, frame.bottom, .1, 150);
  camera.position.set(0,32,34); camera.lookAt(0,1,0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  for (const [x,z] of townPositions(frame.wide)) {
    const projected = new THREE.Vector3(x,2.8,z).project(camera);
    const screenY = (1 - projected.y) * height / 2;
    expect(screenY).toBeGreaterThanOrEqual(header - 8);
    expect(screenY).toBeLessThanOrEqual(height - dock - 40);
  }
  if (!frame.wide) {
    const hqRoof = new THREE.Vector3(0, 6, townPositions(false)[0][1]).project(camera);
    expect((1 - hqRoof.y) * height / 2).toBeGreaterThanOrEqual(header - 10);
  }
});
it('keeps paths, terrain and seeded vegetation finite and repeatable', () => {
  for(let i=0;i<250;i++) {
    expect(townNoise(i)).toBeGreaterThanOrEqual(0);expect(townNoise(i)).toBeLessThan(1);
    expect(townNoise(i)).toBe(townNoise(i));
    expect(Math.abs(townRoadX(i-125))).toBeLessThanOrEqual(.55);
    expect(Math.abs(townRiverX(i-125)+9.8)).toBeLessThanOrEqual(.85);
    expect(Number.isFinite(townTerrainHeight(i-125,i/3))).toBe(true);
  }
});
