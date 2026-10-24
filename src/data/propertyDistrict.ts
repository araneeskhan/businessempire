import type { PropertyTier } from './properties';

export interface PropertyLot {
  id: string; name: string; tier: PropertyTier; count: number; level: number;
  condition: number; cost: number; income: number;
  work: 'none' | 'purchase' | 'upgrade' | 'refurbish';
  startedAt?: number; completesAt?: number;
}
export function filterPropertyLots(lots: PropertyLot[], query: string, owned: boolean, name = (lot: PropertyLot) => lot.name) {
  const text = query.trim().toLocaleLowerCase();
  return lots.filter(lot => (!owned || lot.count > 0 || lot.work !== 'none') && (!text || `${name(lot)} ${lot.name}`.toLocaleLowerCase().includes(text)));
}
export function propertyWorkProgress(lot: PropertyLot, now: number) {
  const end = Number.isFinite(lot.completesAt) ? lot.completesAt! : 0, start = Number.isFinite(lot.startedAt) ? lot.startedAt! : end;
  const remaining = Math.max(0, Math.ceil((end - now) / 1000));
  return { remaining, progress: end > start ? Math.max(0, Math.min(1, (now - start) / (end - start))) : 0,
    time: `${remaining >= 3600 ? `${Math.floor(remaining / 3600)}:${String(Math.floor(remaining / 60) % 60).padStart(2, '0')}` : Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}` };
}
export function lotAppearance(lot: PropertyLot) {
  const finite = (value: number, fallback: number) => Number.isFinite(value) ? value : fallback;
  return { owned: lot.count > 0, floors: 3 + Math.min(5, Math.max(0, Math.floor(finite(lot.level, 0)))),
    condition: Math.max(0, Math.min(100, finite(lot.condition, 100))), work: lot.work };
}
export function districtAppearanceKey(lots: PropertyLot[]) {
  return lots.map(lot => {
    const visual = lotAppearance(lot);
    return `${lot.id}:${lot.tier}:${visual.owned}:${visual.floors}:${Math.floor(visual.condition / 20)}:${visual.work}`;
  }).join('|');
}
export const PROPERTY_NEIGHBORHOOD: readonly PropertyTier[] = ['skyscraper', 'office', 'apartment', 'mall', 'hotel', 'casino', 'airport', 'space_station', 'megayacht', 'private_island', 'oil_empire', 'tech_megacorp'];
const ESTATE_POSITIONS: readonly [number, number][] = [[-7,-18],[4,-10],[-12,-1],[9,1],[-3,10],[13,14],[-13,18],[2,24],[20,-8],[23,5],[-20,-11],[13,-20]];
export function propertyLotPosition(index: number, _wide = false, _total = 12): [number, number] {
  const point = ESTATE_POSITIONS[index % ESTATE_POSITIONS.length];
  return [point[0], point[1]];
}
export function propertyPosition(tier: PropertyTier): [number, number] {
  return propertyLotPosition(Math.max(0, PROPERTY_NEIGHBORHOOD.indexOf(tier)));
}
