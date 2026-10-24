/** Deterministic scenery: the settlement stays flat; the surrounding valley rises gently. */
export function townTerrainHeight(x: number, z: number): number {
  const outside = Math.max(Math.abs(x) - 11, Math.abs(z) - 20, 0);
  const blend = Math.min(1, outside / 12);
  const bank = Math.max(0, 1 - Math.abs(x - townRiverX(z)) / 1.6) * .4;
  return -.12 + blend * (1.6 + Math.sin(x * .14 + z * .09) * 1.1 + Math.cos(z * .18) * .9) - bank;
}

export function townRiverX(z: number): number { return -7.6 + Math.sin(z * .18) * .85; }
export function townRoadX(z: number): number { return Math.sin(z * .24) * .55; }
export function townNoise(index: number): number {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}
