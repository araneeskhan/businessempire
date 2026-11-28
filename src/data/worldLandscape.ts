import { WORLD_SIZE, type WorldBounds } from './world';
import { worldTerrain } from './worldTactics';

export const ATLAS_SECTOR_SIZE = 8;
/** Shared fictional geography depends on coordinates, never on the viewer's home. */
export function landscapeSectors(bounds: WorldBounds) {
  if (!Object.values(bounds).every(Number.isFinite)) return [];
  const lower = (n: number) => Math.floor(Math.max(0,Math.min(WORLD_SIZE-1,n))/ATLAS_SECTOR_SIZE)*ATLAS_SECTOR_SIZE;
  const sectors: { x: number; y: number; seed: number; terrain: ReturnType<typeof worldTerrain> }[] = [];
  for (let y=lower(bounds.min_y); y<=lower(bounds.max_y); y+=ATLAS_SECTOR_SIZE) {
    for (let x=lower(bounds.min_x); x<=lower(bounds.max_x); x+=ATLAS_SECTOR_SIZE) {
      sectors.push({ x,y,seed: ((x*73856093)^(y*19349663)^0x5f3759df)>>>0,terrain: worldTerrain(x,y) });
    }
  }
  return sectors;
}

export const ATLAS_RIVERS = [24, 43, 64] as const;
export const ATLAS_REGIONS = [
  { id: 'western-desert', kind: 'desert', x: 16, y: 25, rx: 21, ry: 17 },
  { id: 'southern-desert', kind: 'desert', x: 80, y: 78, rx: 17, ry: 14 },
  { id: 'lake-country', kind: 'lakes', x: 43, y: 67, rx: 19, ry: 16 },
  { id: 'northern-lakes', kind: 'lakes', x: 75, y: 19, rx: 15, ry: 12 },
] as const;
export type AtlasBiome = 'countryside' | 'desert' | 'lakes';
/** Decorative geography only: battle terrain and player positions remain unchanged. */
export function atlasBiome(x: number, y: number): AtlasBiome {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 'countryside';
  let biome: AtlasBiome = 'countryside', best = .16;
  for (const region of ATLAS_REGIONS) {
    const distance = Math.hypot((x - region.x) / region.rx, (y - region.y) / region.ry);
    const strength = Math.max(0, 1 - distance);
    if (strength > best) { best = strength; biome = region.kind; }
  }
  return biome;
}
const UNIT = 72;
const hash = (x: number, y: number) => {
  let value = Math.imul(x + 17, 73856093) ^ Math.imul(y + 31, 19349663);
  value = Math.imul(value ^ value >>> 16, 0x7feb352d);
  value = Math.imul(value ^ value >>> 15, 0x846ca68b);
  return ((value ^ value >>> 16) >>> 0) / 0xffffffff;
};

/** Shared edge heights keep roads connected when a neighboring sector loads. */
export function atlasRoadY(x: number, row: number) {
  const column = Math.floor(x / ATLAS_SECTOR_SIZE);
  const fraction = x / ATLAS_SECTOR_SIZE - column;
  const start = 2.65 * (hash(column, row) - .5), end = 2.65 * (hash(column + 1, row) - .5);
  return row + 3.9 + start + (end - start) * fraction * fraction * (3 - 2 * fraction);
}

export function atlasRoadPath(x: number, row: number) {
  const start = (atlasRoadY(x, row) - row) * UNIT;
  const end = (atlasRoadY(x + ATLAS_SECTOR_SIZE, row) - row) * UNIT;
  return `M0 ${start}C192 ${start} 384 ${end} 576 ${end}`;
}

export function atlasRiverX(center: number, y: number) {
  return center + .94 * Math.sin(y * Math.PI / 8) + .38 * Math.sin(y * Math.PI / 16);
}

/** Hermite segments share both position and tangent, without visible tile joins. */
export function atlasRiverPath(center: number, row: number, length = ATLAS_SECTOR_SIZE) {
  const slope = (y: number) => .94 * Math.PI / 8 * Math.cos(y * Math.PI / 8)
    + .38 * Math.PI / 16 * Math.cos(y * Math.PI / 16);
  let path = `M${(atlasRiverX(center, row) - center) * UNIT} 0`;
  for (let start = row; start < row + length; start += 2) {
    const end = Math.min(start + 2, row + length), third = (end - start) / 3;
    path += `C${(atlasRiverX(center, start) - center + slope(start) * third) * UNIT} ${(start - row + third) * UNIT}`
      + ` ${(atlasRiverX(center, end) - center - slope(end) * third) * UNIT} ${(end - row - third) * UNIT}`
      + ` ${(atlasRiverX(center, end) - center) * UNIT} ${(end - row) * UNIT}`;
  }
  return path;
}

export type AtlasFeature = { x: number; y: number; size: number; kind: 'grove' | 'ridge' | 'hamlet' | 'field' | 'pond' | 'dunes' | 'desert_rocks' };
export function landscapeFeatures(sector: ReturnType<typeof landscapeSectors>[number]): AtlasFeature[] {
  return Array.from({ length: 20 }, (_, index) => {
    const x = .5 + hash(sector.x * 23 + index, sector.y) * 7;
    const y = .65 + hash(sector.x, sector.y * 29 + index) * 6.7;
    const biome = atlasBiome(sector.x + x, sector.y + y);
    const kind: AtlasFeature['kind'] = biome === 'desert' ? (index % 3 === 0 ? 'desert_rocks' : 'dunes')
      : biome === 'lakes' && index % 5 === 0 ? 'pond'
      : sector.terrain === 'highlands' && index % 3 !== 0 ? 'ridge'
      : sector.terrain === 'urban' && index % 6 === 0 ? 'hamlet'
        : sector.terrain === 'plains' && index === 0 ? 'pond' : index % 7 === 0 ? 'field' : 'grove';
    const size = .75 + hash(sector.x + index, sector.y + 73) * .55;
    return { x, y, kind, size: kind === 'pond' && biome === 'lakes' ? Math.min(1.4, size * 1.25) : size };
  }).filter(point => Math.abs(atlasRoadY(sector.x + point.x, sector.y) - sector.y - point.y) > .55
    && ATLAS_RIVERS.every(center => Math.abs(atlasRiverX(center, sector.y + point.y) - sector.x - point.x) > .9));
}
