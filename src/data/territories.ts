/**
 * ⚠️ A UNION, not a bare `string` — FinanceScreen's `TERRITORY_GLYPH` is keyed
 * off it, so a new territory is a compile error until it has a mark. Same
 * tightening `VentureSector` got, for the same reason.
 *
 * The `emoji` field is gone with it: it was rendered through `EmojiIcon`, which
 * resolves an emoji to a `theme/icons` key, and most of those are
 * `createImageGameIcon` BITMAPS drawn at 2.4× the size asked for.
 */
export type TerritoryId =
  | 'street_corner' | 'back_alley' | 'dockyard'
  | 'warehouse_district' | 'financial_quarter' | 'downtown_district';

export interface TerritoryDef {
  id: TerritoryId;
  name: string;
  description: string;
  cost: number;         // influence cost to claim
  minStreetCred: number;
  heatDecayBonus: number;  // extra heat decay per minute (stacks)
  influencePerMin: number; // influence generated per minute
  passiveIncome: number;   // $ per second from territory
  color: string;
}

export const TERRITORY_CATALOG: TerritoryDef[] = [
  {
    id: 'street_corner',
    name: 'Street Corner',
    description: 'A humble corner. Scouts report foot traffic. Your first piece of turf.',
    cost: 10,
    minStreetCred: 0,
    heatDecayBonus: 0.5,
    influencePerMin: 0.3,
    passiveIncome: 0,
    color: '#6B7280',
  },
  {
    id: 'back_alley',
    name: 'Back Alley Network',
    description: 'A maze of alleys where deals vanish without a trace. Cops avoid it.',
    cost: 40,
    minStreetCred: 10,
    heatDecayBonus: 1.2,
    influencePerMin: 0.8,
    passiveIncome: 50,
    color: '#8B5CF6',
  },
  {
    id: 'dockyard',
    name: 'Dockyard',
    description: 'Shipping containers, no questions asked. Contraband prices here are favorable.',
    cost: 120,
    minStreetCred: 25,
    heatDecayBonus: 2.5,
    influencePerMin: 2.0,
    passiveIncome: 500,
    color: '#0EA5E9',
  },
  {
    id: 'warehouse_district',
    name: 'Warehouse District',
    description: 'Industrial zone. Bulk storage, off-the-books logistics, paid-off inspectors.',
    cost: 400,
    minStreetCred: 45,
    heatDecayBonus: 5.0,
    influencePerMin: 5.0,
    passiveIncome: 3_000,
    color: '#F59E0B',
  },
  {
    id: 'financial_quarter',
    name: 'Financial Quarter',
    description: 'Money laundering done right. Heat barely sticks when you own the banks.',
    cost: 1_500,
    minStreetCred: 65,
    heatDecayBonus: 10.0,
    influencePerMin: 12.0,
    passiveIncome: 15_000,
    color: '#10B981',
  },
  {
    id: 'downtown_district',
    name: 'Downtown District',
    description: 'You own the city. Police are on the payroll. Maximum territory control.',
    cost: 6_000,
    minStreetCred: 80,
    heatDecayBonus: 20.0,
    influencePerMin: 30.0,
    passiveIncome: 80_000,
    color: '#7C3AED',
  },
];
