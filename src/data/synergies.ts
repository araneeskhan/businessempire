/**
 * The glyphs this catalogue is allowed to name — a local literal union rather
 * than importing `GlyphName`, so the data layer never points at a component.
 */
export type SynergyGlyph =
  | 'home' | 'store' | 'dice' | 'plane' | 'empire' | 'rocket' | 'crown'
  | 'truck' | 'globe' | 'wheel' | 'factory';

/**
 * ⚠️ `glyph`, not `emoji` — see the note on `GoalDef` for the
 * `createImageGameIcon` defect that removed the old field.
 *
 * Per-ITEM, because the Synergies tab is one scrolling column of eleven and the
 * combination is the whole identity of each row; no two may share a glyph. The
 * mark names the COMBINATION (`home` for apartments-feed-offices, `plane` for
 * airport-feeds-hotel), not one of its two ingredients — the pip row underneath
 * already draws each required property with its own `TIER_GLYPH`.
 */
export interface SynergyDef {
  id: string;
  name: string;
  description: string;
  glyph: SynergyGlyph;
  requiredProperties: string[];   // property IDs that must be owned
  requiredFleets?: string[];       // fleet IDs that must be owned (any count > 0)
  incomeMultiplier: number;        // applies to property income when active
  fleetMultiplier?: number;        // applies to fleet/transport income when active
  color: string;
  durationMin: number;
}

export const SYNERGIES: SynergyDef[] = [
  {
    id: 'urban_growth',
    name: 'Urban Growth',
    description: 'Apartments house your office workforce',
    glyph: 'home',
    requiredProperties: ['apartment', 'office'],
    incomeMultiplier: 1.10,
    color: '#4CAF50',
    durationMin: 10,
  },
  {
    id: 'commercial_hub',
    name: 'Commercial Hub',
    description: 'Mall & Skyscraper create a shopping district',
    glyph: 'store',
    requiredProperties: ['mall', 'skyscraper'],
    incomeMultiplier: 1.20,
    color: '#9C27B0',
    durationMin: 10,
  },
  {
    id: 'resort_complex',
    name: 'Resort Complex',
    description: 'Hotel & Casino attract high-rollers worldwide',
    glyph: 'dice',
    requiredProperties: ['hotel', 'casino'],
    incomeMultiplier: 1.35,
    color: '#E91E63',
    durationMin: 15,
  },
  {
    id: 'travel_hub',
    name: 'Global Travel Hub',
    description: 'Airport feeds guests directly to your Hotel',
    glyph: 'plane',
    requiredProperties: ['hotel', 'airport'],
    incomeMultiplier: 1.30,
    color: '#00BCD4',
    durationMin: 15,
  },
  {
    id: 'megacity',
    name: 'Mega City',
    description: 'Apartment to Skyscraper: a complete city',
    glyph: 'empire',
    requiredProperties: ['apartment', 'office', 'mall', 'skyscraper'],
    incomeMultiplier: 1.50,
    color: '#FF9800',
    durationMin: 20,
  },
  {
    id: 'intergalactic_empire',
    name: 'Intergalactic Empire',
    description: 'Airport launches you to Space Station dominance',
    glyph: 'rocket',
    requiredProperties: ['airport', 'space_station'],
    incomeMultiplier: 1.60,
    color: '#00D97E',
    durationMin: 20,
  },
  {
    id: 'total_domination',
    name: 'Total Domination',
    description: 'Own all 8 property types — absolute monopoly',
    glyph: 'crown',
    requiredProperties: ['apartment','office','mall','skyscraper','hotel','casino','airport','space_station'],
    incomeMultiplier: 1.5,
    color: '#FFD700',
    durationMin: 30,
  },

  // ── Transport synergies ────────────────────────────────────────────────────
  {
    id: 'logistics_network',
    name: 'Logistics Network',
    description: 'Road + rail fleet working in tandem unlocks premium freight rates',
    glyph: 'truck',
    requiredProperties: [],
    requiredFleets: ['taxi', 'commuter_rail'],
    incomeMultiplier: 1.0,
    fleetMultiplier: 1.20,
    color: '#F59E0B',
    durationMin: 12,
  },
  {
    id: 'trade_empire',
    name: 'Trade Empire',
    description: 'Sea + air cargo network dominates international freight — +30% fleet income',
    glyph: 'globe',
    requiredProperties: [],
    requiredFleets: ['cargo_ship', 'cargo_airline'],
    incomeMultiplier: 1.0,
    fleetMultiplier: 1.30,
    color: '#06B6D4',
    durationMin: 15,
  },
  {
    id: 'urban_mobility',
    name: 'Urban Mobility',
    description: 'Airport + taxi fleet creates a seamless city transit ecosystem',
    glyph: 'wheel',
    requiredProperties: ['airport'],
    requiredFleets: ['taxi'],
    incomeMultiplier: 1.10,
    fleetMultiplier: 1.25,
    color: '#8B5CF6',
    durationMin: 15,
  },
  {
    id: 'mega_logistics',
    name: 'Mega Logistics Conglomerate',
    description: 'All four transport categories operating simultaneously — total supply chain dominance',
    glyph: 'factory',
    requiredProperties: [],
    requiredFleets: ['taxi', 'commuter_rail', 'ferry', 'charter'],
    incomeMultiplier: 1.0,
    fleetMultiplier: 1.60,
    color: '#10B981',
    durationMin: 25,
  },
];
