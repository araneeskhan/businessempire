import type { GlyphName, MaterialName } from '../components/ui3d';

export type RawMaterialId = 'iron_ore' | 'crude_oil' | 'silicon' | 'botanicals';
export type FinishedGoodId = 'steel' | 'refined_fuel' | 'microchips' | 'pharmaceuticals' | 'munitions';
export type OutputRoute = 'export' | 'domestic' | 'military';

export interface RawMaterialDef {
  id: RawMaterialId;
  name: string;
  glyph: GlyphName;
  material: MaterialName;
  costPerUnit: number;
}

export interface FinishedGoodDef {
  id: FinishedGoodId;
  name: string;
  glyph: GlyphName;
  material: MaterialName;
  baseExportValue: number; // Modest cash when exported
}

export interface FacilityDef {
  id: string;
  name: string;
  glyph: GlyphName;
  material: MaterialName;
  desc: string;
  unlockLevel: number;
  baseCost: number;
  costMult: number;
  inputMaterial: RawMaterialId;
  inputQtyPerTick: number;
  outputGood: FinishedGoodId;
  outputQtyPerTick: number;
  supportedRoutes: OutputRoute[];
  tickDurationMs: number;
  domesticBuffDesc: string;
}

export const RAW_MATERIALS: Record<RawMaterialId, RawMaterialDef> = {
  iron_ore: {
    id: 'iron_ore',
    name: 'Iron Ore',
    glyph: 'gear',
    material: 'slate',
    costPerUnit: 25,
  },
  crude_oil: {
    id: 'crude_oil',
    name: 'Crude Oil',
    glyph: 'bolt',
    material: 'orange',
    costPerUnit: 50,
  },
  silicon: {
    id: 'silicon',
    name: 'Silicon Wafers',
    glyph: 'terminal',
    material: 'blue',
    costPerUnit: 120,
  },
  botanicals: {
    id: 'botanicals',
    name: 'Rare Botanicals',
    glyph: 'star',
    material: 'green',
    costPerUnit: 200,
  },
};

export const FINISHED_GOODS: Record<FinishedGoodId, FinishedGoodDef> = {
  steel: {
    id: 'steel',
    name: 'Structural Steel',
    glyph: 'shield',
    material: 'steel',
    baseExportValue: 65, // ~2.6x raw cost margin, tightly controlled
  },
  refined_fuel: {
    id: 'refined_fuel',
    name: 'Synthetic Fuel',
    glyph: 'bolt',
    material: 'gold',
    baseExportValue: 125,
  },
  microchips: {
    id: 'microchips',
    name: 'Microchips',
    glyph: 'terminal',
    material: 'blue',
    baseExportValue: 280,
  },
  pharmaceuticals: {
    id: 'pharmaceuticals',
    name: 'Pharmaceuticals',
    glyph: 'gem',
    material: 'teal',
    baseExportValue: 460,
  },
  munitions: {
    id: 'munitions',
    name: 'Defense Munitions',
    glyph: 'crosshair',
    material: 'red',
    baseExportValue: 320,
  },
};

export const INDUSTRY_FACILITIES: FacilityDef[] = [
  {
    id: 'foundry',
    name: 'Smelting Foundry',
    glyph: 'gear',
    material: 'steel',
    desc: 'Refines raw iron into heavy structural beams.',
    unlockLevel: 2,
    baseCost: 25_000,
    costMult: 1.45,
    inputMaterial: 'iron_ore',
    inputQtyPerTick: 2,
    outputGood: 'steel',
    outputQtyPerTick: 2,
    supportedRoutes: ['export', 'domestic', 'military'],
    tickDurationMs: 10000,
    domesticBuffDesc: '+6% Office & Construction revenue',
  },
  {
    id: 'refinery',
    name: 'Refinery Complex',
    glyph: 'bolt',
    material: 'orange',
    desc: 'Distills crude hydrocarbons into high-grade synthetic fuels.',
    unlockLevel: 4,
    baseCost: 150_000,
    costMult: 1.5,
    inputMaterial: 'crude_oil',
    inputQtyPerTick: 2,
    outputGood: 'refined_fuel',
    outputQtyPerTick: 2,
    supportedRoutes: ['export', 'domestic', 'military'],
    tickDurationMs: 15000,
    domesticBuffDesc: '-12% Fleet route maintenance cost',
  },
  {
    id: 'semiconductor',
    name: 'Semiconductor Fab',
    glyph: 'terminal',
    material: 'blue',
    desc: 'Etches advanced silicon chips in an ultra-clean vacuum lab.',
    unlockLevel: 6,
    baseCost: 850_000,
    costMult: 1.55,
    inputMaterial: 'silicon',
    inputQtyPerTick: 1,
    outputGood: 'microchips',
    outputQtyPerTick: 1,
    supportedRoutes: ['export', 'domestic'],
    tickDurationMs: 25000,
    domesticBuffDesc: '+7% Tech & Mall retail revenue',
  },
  {
    id: 'biolab',
    name: 'Biomedical Lab',
    glyph: 'gem',
    material: 'teal',
    desc: 'Synthesizes pure medical compounds from rare botanical extracts.',
    unlockLevel: 8,
    baseCost: 4_500_000,
    costMult: 1.6,
    inputMaterial: 'botanicals',
    inputQtyPerTick: 1,
    outputGood: 'pharmaceuticals',
    outputQtyPerTick: 1,
    supportedRoutes: ['export', 'domestic', 'military'],
    tickDurationMs: 40000,
    domesticBuffDesc: '+15% Hospital troop recovery speed',
  },
  {
    id: 'arsenal',
    name: 'Defense Arsenal',
    glyph: 'crosshair',
    material: 'red',
    desc: 'Assembles heavy ballistic munitions and military hardware.',
    unlockLevel: 10,
    baseCost: 20_000_000,
    costMult: 1.65,
    inputMaterial: 'iron_ore',
    inputQtyPerTick: 3,
    outputGood: 'munitions',
    outputQtyPerTick: 2,
    supportedRoutes: ['export', 'military'],
    tickDurationMs: 30000,
    domesticBuffDesc: 'Produces Army Supplies directly',
  },
];

export const WAREHOUSE_TIERS = [
  { tier: 1, capacity: 150, cost: 0 },
  { tier: 2, capacity: 400, cost: 75_000 },
  { tier: 3, capacity: 1_000, cost: 500_000 },
  { tier: 4, capacity: 2_500, cost: 3_000_000 },
  { tier: 5, capacity: 6_000, cost: 15_000_000 },
];
