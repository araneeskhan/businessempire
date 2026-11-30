import type { FleetCategory } from './transportation';

export interface TransportLot {
  id: string; name: string; category: FleetCategory; count: number; level: number;
  locked: boolean; seized: boolean; working: boolean; completesAt?: number;
}
export const TRANSPORT_ZONES: { id: FleetCategory; name: string }[] = [
  { id: 'road', name: 'Road depot' }, { id: 'rail', name: 'Rail yard' },
  { id: 'air', name: 'Airport terminal' }, { id: 'sea', name: 'Cargo harbor' },
];
const POSITIONS: Record<string, [number, number]> = {
  taxi: [-18,8], rideshare: [-10,12], delivery: [-20,17], longhaultrucks: [-9,21],
  commuter_rail: [-21,-12], freight_rail: [-12,-17], highspeed_rail: [-3,-21],
  charter: [10,-12], airline: [22,-16], cargo_airline: [13,-25],
  ferry: [11,13], cargo_ship: [22,25], supertanker: [30,12],
};
export function transportPosition(id: string): [number, number] {
  const point = POSITIONS[id] ?? [0,0]; return [point[0], point[1]];
}
export function transportAppearanceKey(lots: TransportLot[]) {
  return lots.map(lot => `${lot.id}:${lot.category}:${Math.min(3,Math.max(0,lot.count))}:${Math.min(3,Math.max(0,lot.level))}:${lot.locked}:${lot.seized}:${lot.working}`).join('|');
}

/**
 * The one fleet step the Transportation map suggests. Fuel warnings are shown
 * elsewhere, so this only covers growth: an empty fleet gets its cheapest
 * open vehicle; otherwise the cheapest affordable vehicle type not yet owned.
 * `costOf` must not understate the real price (pass the undiscounted cost), so
 * "affordable" here is never a promise the buy screen breaks. Pure.
 */
export type TransportStepKind = 'first' | 'new';
export function nextTransportStep(lots: readonly TransportLot[], cash: number, costOf: (lot: TransportLot) => number): { lot: TransportLot; kind: TransportStepKind } | null {
  const open = lots.filter(lot => !lot.locked && !lot.seized && !lot.working && Number.isFinite(costOf(lot)));
  if (!open.length) return null;
  const cheapest = (list: TransportLot[]) => list.reduce((best, lot) => costOf(lot) < costOf(best) ? lot : best);
  if (!lots.some(lot => lot.count > 0)) return { lot: cheapest(open), kind: 'first' };
  const money = Number.isFinite(cash) ? cash : 0;
  const fresh = open.filter(lot => lot.count <= 0 && costOf(lot) <= money);
  return fresh.length ? { lot: cheapest(fresh), kind: 'new' } : null;
}
