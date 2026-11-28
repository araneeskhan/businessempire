/** Deterministic scenery: the settlement stays flat; the surrounding valley rises gently. */
export function townPositions(wide: boolean): [number, number][] {
  // Keep the square central and stagger the other landmarks around its paths.
  return wide ? [[-9,-10],[-2.5,-10],[6,-10],[0,0],[-9,1],[9,1],[0,9],[-9,10],[9,10],[6,-4.5]]
    : [[0,-16],[-6.2,-12.2],[6.2,-12.2],[.3,0],[-6.2,-5.2],[6.2,-5.2],[.2,6],[-6.2,12],[6.2,12],[0,17]];
}

export function dashboardTownPoint([x, z]: [number, number], wide: boolean): [number, number] {
  return [x * (wide ? 1.68 : 1.16), z * (wide ? .98 : 1.21)];
}

export function dashboardTownPositions(wide: boolean): [number, number][] {
  const plots: [number, number][] = [
    [0, -15.4], [-4.65, 3.8], [4.8, -10.4], [-.8, -3.6], [-5.9, 11.7],
    [5.5, -2.55], [4.3, 14.4], [4.95, 6.35], [-5.9, -5.2], [-5.6, -12.5],
  ];
  return plots.map(plot => dashboardTownPoint(plot, wide));
}

export function townCameraFrustum(width: number, height: number, top: number, bottom: number, zoom = 1) {
  const topInset = Math.min(Math.max(0, top), height * .5);
  const bottomInset = Math.min(Math.max(0, bottom), Math.max(0, height - topInset - 96));
  const contentHeight = Math.max(1, height - topInset - bottomInset);
  const wide = width / Math.max(1, height - topInset) > 1.15;
  const aspect = width / contentHeight;
  // Leave vertical breathing room for the tall buildings as well as their labels.
  const usableHeight = Math.max(96, height - Math.max(0, topInset - 60) - Math.max(0, bottomInset - 95));
  const shortScreenFit = Math.max(1, width * 1.1 / usableHeight);
  const half = (wide ? Math.max(7, 16 / aspect) * 1.1 : 9.2 / aspect * 1.54 * shortScreenFit) / Math.max(.01, zoom);
  return { wide, left: -half * aspect, right: half * aspect,
    top: half + 2 * half * topInset / contentHeight,
    bottom: -half - 2 * half * bottomInset / contentHeight };
}

export function townTerrainHeight(x: number, z: number, wide = false, dashboard = false): number {
  const outside = Math.max(Math.abs(x) - (wide ? 16 : 11) - (dashboard ? 2 : 0), Math.abs(z) - (dashboard ? 25 : 20), 0);
  const blend = Math.min(1, outside / 12);
  const bank = Math.max(0, 1 - Math.abs(x - townRiverX(z, wide, dashboard)) / 1.6) * .4;
  return -.12 + blend * (1.6 + Math.sin(x * .14 + z * .09) * 1.1 + Math.cos(z * .18) * .9) - bank;
}

export function townRiverX(z: number, wide = false, dashboard = false): number {
  return (wide ? -14.4 : -9.8) * (dashboard ? 1.15 : 1) + Math.sin(z * .18) * .85;
}
export function townRoadX(z: number): number { return Math.sin(z * .24) * .55; }
export function townNoise(index: number): number {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}
