import type { GlyphName, MaterialName } from '../components/ui3d';

export type RawMaterialId = 'iron_ore' | 'crude_oil' | 'silicon' | 'botanicals' | 'titanium' | 'lithium' | 'uranium' | 'luxury_materials';
export type FinishedGoodId = 'steel' | 'refined_fuel' | 'microchips' | 'pharmaceuticals' | 'munitions' | 'aerospace_parts' | 'power_cells' | 'nuclear_fuel' | 'luxury_vehicles';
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
    costPerUnit: 100,
  },
  crude_oil: {
    id: 'crude_oil',
    name: 'Crude Oil',
    glyph: 'bolt',
    material: 'orange',
    costPerUnit: 250,
  },
  silicon: {
    id: 'silicon',
    name: 'Silicon Wafers',
    glyph: 'terminal',
    material: 'blue',
    costPerUnit: 600,
  },
  botanicals: {
    id: 'botanicals',
    name: 'Rare Botanicals',
    glyph: 'star',
    material: 'green',
    costPerUnit: 1200,
  },
  titanium: {
    id: 'titanium',
    name: 'Titanium',
    glyph: 'shield',
    material: 'steel',
    costPerUnit: 3000,
  },
  lithium: {
    id: 'lithium',
    name: 'Lithium Salts',
    glyph: 'bolt',
    material: 'orange',
    costPerUnit: 6000,
  },
  uranium: {
    id: 'uranium',
    name: 'Uranium Ore',
    glyph: 'warning',
    material: 'green',
    costPerUnit: 15000,
  },
  luxury_materials: {
    id: 'luxury_materials',
    name: 'Luxury Materials',
    glyph: 'gem',
    material: 'gold',
    costPerUnit: 25000,
  },
};

export const FINISHED_GOODS: Record<FinishedGoodId, FinishedGoodDef> = {
  steel: {
    id: 'steel',
    name: 'Structural Steel',
    glyph: 'shield',
    material: 'steel',
    baseExportValue: 300, 
  },
  refined_fuel: {
    id: 'refined_fuel',
    name: 'Synthetic Fuel',
    glyph: 'bolt',
    material: 'gold',
    baseExportValue: 700,
  },
  microchips: {
    id: 'microchips',
    name: 'Microchips',
    glyph: 'terminal',
    material: 'blue',
    baseExportValue: 1600,
  },
  pharmaceuticals: {
    id: 'pharmaceuticals',
    name: 'Pharmaceuticals',
    glyph: 'gem',
    material: 'teal',
    baseExportValue: 3000,
  },
  munitions: {
    id: 'munitions',
    name: 'Heavy Munitions',
    glyph: 'crosshair',
    material: 'red',
    baseExportValue: 2000,
  },
  aerospace_parts: {
    id: 'aerospace_parts',
    name: 'Aerospace Parts',
    glyph: 'star',
    material: 'slate',
    baseExportValue: 8000,
  },
  power_cells: {
    id: 'power_cells',
    name: 'High-Cap Power Cells',
    glyph: 'bolt',
    material: 'blue',
    baseExportValue: 16000,
  },
  nuclear_fuel: {
    id: 'nuclear_fuel',
    name: 'Enriched Nuclear Fuel',
    glyph: 'warning',
    material: 'green',
    baseExportValue: 45000,
  },
  luxury_vehicles: {
    id: 'luxury_vehicles',
    name: 'Luxury Vehicles',
    glyph: 'crown',
    material: 'gold',
    baseExportValue: 75000,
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
    baseCost: 75_000,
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
    baseCost: 350_000,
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
    baseCost: 1_250_000,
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
    baseCost: 8_500_000,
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
    baseCost: 40_000_000,
    costMult: 1.65,
    inputMaterial: 'iron_ore',
    inputQtyPerTick: 3,
    outputGood: 'munitions',
    outputQtyPerTick: 2,
    supportedRoutes: ['export', 'domestic', 'military'],
    tickDurationMs: 30000,
    domesticBuffDesc: 'Produces Army Supplies directly',
  },
  {
    id: 'aerospace',
    name: 'Aerospace Plant',
    glyph: 'star',
    material: 'slate',
    desc: 'Manufactures precision aerospace components from titanium.',
    unlockLevel: 12,
    baseCost: 120_000_000,
    costMult: 1.7,
    inputMaterial: 'titanium',
    inputQtyPerTick: 2,
    outputGood: 'aerospace_parts',
    outputQtyPerTick: 1,
    supportedRoutes: ['export', 'domestic', 'military'],
    tickDurationMs: 45000,
    domesticBuffDesc: '+10% Fleet Revenue',
  },
  {
    id: 'gigafactory',
    name: 'Battery Gigafactory',
    glyph: 'bolt',
    material: 'blue',
    desc: 'Produces high-capacity power cells using lithium salts.',
    unlockLevel: 14,
    baseCost: 350_000_000,
    costMult: 1.75,
    inputMaterial: 'lithium',
    inputQtyPerTick: 2,
    outputGood: 'power_cells',
    outputQtyPerTick: 1,
    supportedRoutes: ['export', 'domestic'],
    tickDurationMs: 50000,
    domesticBuffDesc: '-20% Tech Research Cost',
  },
  {
    id: 'nuclear',
    name: 'Enrichment Facility',
    glyph: 'warning',
    material: 'green',
    desc: 'Enriches raw uranium into weapons-grade or reactor-grade material.',
    unlockLevel: 16,
    baseCost: 850_000_000,
    costMult: 1.8,
    inputMaterial: 'uranium',
    inputQtyPerTick: 1,
    outputGood: 'nuclear_fuel',
    outputQtyPerTick: 1,
    supportedRoutes: ['export', 'military'],
    tickDurationMs: 80000,
    domesticBuffDesc: 'Boosts Army Attack Power by 5%',
  },
  {
    id: 'motorworks',
    name: 'Luxury Motor Works',
    glyph: 'crown',
    material: 'gold',
    desc: 'Assembles bespoke luxury vehicles for billionaires.',
    unlockLevel: 18,
    baseCost: 2_000_000_000,
    costMult: 1.85,
    inputMaterial: 'luxury_materials',
    inputQtyPerTick: 2,
    outputGood: 'luxury_vehicles',
    outputQtyPerTick: 1,
    supportedRoutes: ['export', 'domestic'],
    tickDurationMs: 120000,
    domesticBuffDesc: '+10% All Revenue',
  },
];

export const WAREHOUSE_TIERS = [
  { tier: 1, capacity: 150, cost: 0 },
  { tier: 2, capacity: 500, cost: 250_000 },
  { tier: 3, capacity: 1_500, cost: 1_500_000 },
  { tier: 4, capacity: 4_000, cost: 10_000_000 },
  { tier: 5, capacity: 10_000, cost: 50_000_000 },
  { tier: 6, capacity: 25_000, cost: 250_000_000 },
  { tier: 7, capacity: 75_000, cost: 1_500_000_000 },
  { tier: 8, capacity: 200_000, cost: 10_000_000_000 },
];
