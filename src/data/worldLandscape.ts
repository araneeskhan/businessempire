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

export const ATLAS_RIVERS = [24, 64] as const;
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
  const start = hash(column, row) - .5, end = hash(column + 1, row) - .5;
  return row + 3.9 + start + (end - start) * fraction * fraction * (3 - 2 * fraction);
}

export function atlasRoadPath(x: number, row: number) {
  const start = (atlasRoadY(x, row) - row) * UNIT;
  const end = (atlasRoadY(x + ATLAS_SECTOR_SIZE, row) - row) * UNIT;
  return `M0 ${start}C192 ${start} 384 ${end} 576 ${end}`;
}

export function atlasRiverX(center: number, y: number) {
  return center + .42 * Math.sin(y * Math.PI / 8) + .18 * Math.sin(y * Math.PI / 16);
}

/** Hermite segments share both position and tangent, without visible tile joins. */
export function atlasRiverPath(center: number, row: number, length = ATLAS_SECTOR_SIZE) {
  const slope = (y: number) => .42 * Math.PI / 8 * Math.cos(y * Math.PI / 8)
    + .18 * Math.PI / 16 * Math.cos(y * Math.PI / 16);
  let path = `M${(atlasRiverX(center, row) - center) * UNIT} 0`;
  for (let start = row; start < row + length; start += 2) {
    const end = Math.min(start + 2, row + length), third = (end - start) / 3;
    path += `C${(atlasRiverX(center, start) - center + slope(start) * third) * UNIT} ${(start - row + third) * UNIT}`
      + ` ${(atlasRiverX(center, end) - center - slope(end) * third) * UNIT} ${(end - row - third) * UNIT}`
      + ` ${(atlasRiverX(center, end) - center) * UNIT} ${(end - row) * UNIT}`;
  }
  return path;
}

export type AtlasFeature = { x: number; y: number; size: number; kind: 'grove' | 'ridge' | 'hamlet' | 'field' | 'pond' };
export function landscapeFeatures(sector: ReturnType<typeof landscapeSectors>[number]): AtlasFeature[] {
  return Array.from({ length: 20 }, (_, index) => {
    const x = .5 + hash(sector.x * 23 + index, sector.y) * 7;
    const y = .65 + hash(sector.x, sector.y * 29 + index) * 6.7;
    const kind: AtlasFeature['kind'] = sector.terrain === 'highlands' && index % 3 !== 0 ? 'ridge'
      : sector.terrain === 'urban' && index % 6 === 0 ? 'hamlet'
        : sector.terrain === 'plains' && index === 0 ? 'pond' : index % 7 === 0 ? 'field' : 'grove';
    return { x, y, kind, size: .75 + hash(sector.x + index, sector.y + 73) * .55 };
  }).filter(point => Math.abs(atlasRoadY(sector.x + point.x, sector.y) - sector.y - point.y) > .55
    && ATLAS_RIVERS.every(center => Math.abs(atlasRiverX(center, sector.y + point.y) - sector.x - point.x) > .9));
}
