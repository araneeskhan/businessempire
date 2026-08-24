/**
 * The glyphs this catalogue is allowed to name — a local literal union rather
 * than importing `GlyphName`, so the data layer never points at a component
 * (same shape as `AdvisorGlyph` / `ResearchGlyph`).
 *
 * ⚠️ `HQScreen` drew these six from a private `UPGRADE_META` table of
 * `createImageGameIcon` BITMAPS (`Icons.bribe`, `Icons.cpu`, …) at
 * `size={20} color="#FFFFFF"` — a bitmap is fitted with `resizeMode: contain`,
 * so its on-screen size is a function of its own aspect ratio and baked-in
 * transparent margin, and the `color` prop is ignored outright. The six are a
 * single numbered ladder read top to bottom, which is the compare-them-in-a-row
 * case CLAUDE.md's nav-icon note documents. No two may share a silhouette.
 */
export type GlobalUpgradeGlyph =
  | 'contract' | 'gear' | 'brain' | 'terminal' | 'crown' | 'gem';

export interface GlobalUpgradeDef {
  id: string;
  name: string;
  description: string;
  glyph: GlobalUpgradeGlyph;
  cost: number;
  multiplier: number;
}

export const GLOBAL_UPGRADES: GlobalUpgradeDef[] = [
  { id: 'better_contracts',   name: 'Better Contracts',     description: '+3% all income',   glyph: 'contract', cost: 5_000,         multiplier: 1.03 },
  { id: 'efficient_ops',      name: 'Efficient Operations', description: '+5% all income',   glyph: 'gear',     cost: 75_000,        multiplier: 1.05 },
  { id: 'advanced_analytics', name: 'Advanced Analytics',   description: '+7% all income',   glyph: 'brain',    cost: 1_000_000,     multiplier: 1.07 },
  { id: 'ai_management',      name: 'AI Management',        description: '+9% all income',   glyph: 'terminal', cost: 15_000_000,    multiplier: 1.09 },
  { id: 'monopoly_power',     name: 'Monopoly Power',       description: '+12% all income',  glyph: 'crown',    cost: 250_000_000,   multiplier: 1.12 },
  { id: 'quantum_finance',    name: 'Quantum Finance',      description: '+15% all income',  glyph: 'gem',      cost: 5_000_000_000, multiplier: 1.15 },
];
