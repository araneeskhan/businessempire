/**
 * The glyphs this catalogue is allowed to name — a local literal union rather
 * than importing `GlyphName`, so the data layer never points at a component
 * (same shape as `AvatarGlyph`).
 */
export type ResearchGlyph =
  | 'ledger' | 'eye' | 'user' | 'gear' | 'brain'
  | 'factory' | 'trending' | 'store' | 'pin' | 'target'
  | 'wheel' | 'truck' | 'terminal' | 'globe' | 'mask'
  | 'sparkle';

/**
 * ⚠️ `glyph`, not `emoji` — see the note on `GoalDef` in `data/goals.ts` for the
 * `createImageGameIcon` defect that removed the old field: a bitmap fitted at 2.4×
 * the requested size inside an unclipped box, ignoring the `color` prop, with
 * unmapped emoji collapsing onto one shared fallback.
 *
 * Per-ITEM: the research tree draws every node of a tier side by side, so a
 * shared tier mark would make a whole row identical. No two may share a glyph.
 */
export interface ResearchDef {
  id: string;
  name: string;
  description: string;
  glyph: ResearchGlyph;
  cost: number;
  durationSec: number;    // real-time seconds to complete after paying
  tier: 1 | 2 | 3;
  requires: string[];     // prerequisite research IDs
  // Effects
  incomeMult?: number;          // multiplier on ALL property income
  costDiscount?: number;        // fraction reduction on property buy cost
  subIncomeMult?: number;       // multiplier on sub-business income
  upgradeDiscount?: number;     // fraction reduction on upgrade costs
  milestoneBoost?: number;      // adds flat bonus to milestone multiplier
  stockMult?: number;           // multiplier on stock returns
  fleetIncomeMult?: number;     // multiplier on all fleet / transport income
  fleetCostDiscount?: number;   // fraction reduction on fleet buy costs
}

// Tier 1 — no prerequisites, affordable early game
// Tier 2 — requires 2 tier-1 nodes
// Tier 3 — requires 2 tier-2 nodes, very expensive

export const RESEARCH_CATALOG: ResearchDef[] = [
  // ── Tier 1 — 20–28 min, early-mid game cost ──────────────────────────────
  {
    id: 'accounting',
    name: 'Advanced Accounting',
    description: 'Streamline financial reporting for +3% all income',
    glyph: 'ledger',
    cost: 500_000,
    durationSec: 20 * 60,       // 20 min
    tier: 1,
    requires: [],
    incomeMult: 1.03,
  },
  {
    id: 'market_research',
    name: 'Market Research',
    description: 'Identify demand gaps, -8% property buy costs',
    glyph: 'eye',
    cost: 800_000,
    durationSec: 22 * 60,       // 22 min
    tier: 1,
    requires: [],
    costDiscount: 0.08,
  },
  {
    id: 'hr_training',
    name: 'Staff Training Program',
    description: 'Skilled teams generate +5% sub-business income',
    glyph: 'user',
    cost: 1_200_000,
    durationSec: 25 * 60,       // 25 min
    tier: 1,
    requires: [],
    subIncomeMult: 1.05,
  },
  {
    id: 'lean_ops',
    name: 'Lean Operations',
    description: 'Cut wasteful processes, -8% upgrade costs',
    glyph: 'gear',
    cost: 1_800_000,
    durationSec: 28 * 60,       // 28 min
    tier: 1,
    requires: [],
    upgradeDiscount: 0.08,
  },

  // ── Tier 2 — 35–45 min, mid-game investment ───────────────────────────────
  {
    id: 'ai_analytics',
    name: 'AI-Driven Analytics',
    description: 'Machine learning finds hidden revenue, +5% all income',
    glyph: 'brain',
    cost: 15_000_000,
    durationSec: 35 * 60,       // 35 min
    tier: 2,
    requires: ['accounting', 'market_research'],
    incomeMult: 1.05,
  },
  {
    id: 'automation',
    name: 'Process Automation',
    description: 'Robotic workflows boost every property, +4% income & -10% buy costs',
    glyph: 'factory',
    cost: 35_000_000,
    durationSec: 40 * 60,       // 40 min
    tier: 2,
    requires: ['lean_ops', 'hr_training'],
    incomeMult: 1.04,
    costDiscount: 0.10,
  },
  {
    id: 'market_algorithms',
    name: 'Algorithmic Trading',
    description: 'Automated stock strategies, +10% stock portfolio returns',
    glyph: 'trending',
    cost: 60_000_000,
    durationSec: 42 * 60,       // 42 min
    tier: 2,
    requires: ['ai_analytics'],
    stockMult: 1.10,
  },
  {
    id: 'supply_chain',
    name: 'Supply Chain Mastery',
    description: 'Optimized logistics unlocks hidden milestone bonus +10%',
    glyph: 'store',
    cost: 45_000_000,
    durationSec: 38 * 60,       // 38 min
    tier: 2,
    requires: ['lean_ops', 'market_research'],
    milestoneBoost: 0.10,
  },

  // ── Transport research — parallel track, unlocks from lean_ops / supply_chain ──
  {
    id: 'fleet_telematics',
    name: 'Fleet Telematics',
    description: 'GPS tracking and real-time diagnostics boost fleet efficiency +5%',
    glyph: 'pin',
    cost: 2_500_000,
    durationSec: 26 * 60,
    tier: 1,
    requires: [],
    fleetIncomeMult: 1.05,
  },
  {
    id: 'route_optimization',
    name: 'Route Optimization AI',
    description: 'Machine-learning dispatch cuts deadhead miles — +8% fleet income',
    glyph: 'target',
    cost: 20_000_000,
    durationSec: 36 * 60,
    tier: 2,
    requires: ['fleet_telematics', 'lean_ops'],
    fleetIncomeMult: 1.08,
  },
  {
    id: 'autonomous_fleet',
    name: 'Autonomous Fleet Program',
    description: 'Self-driving vehicles eliminate driver overhead — +5% fleet income, -10% fleet buy costs',
    glyph: 'wheel',
    cost: 80_000_000,
    durationSec: 44 * 60,
    tier: 2,
    requires: ['route_optimization', 'automation'],
    fleetIncomeMult: 1.05,
    fleetCostDiscount: 0.10,
  },
  {
    id: 'hyperlogistics',
    name: 'Hyperlogistics',
    description: 'Hyperloop + drone networks redefine transport. +15% all fleet income, -15% fleet costs',
    glyph: 'truck',
    cost: 2_000_000_000,
    durationSec: 56 * 60,
    tier: 3,
    requires: ['autonomous_fleet', 'supply_chain'],
    fleetIncomeMult: 1.15,
    fleetCostDiscount: 0.15,
  },

  // ── Tier 3 — 50–60 min, endgame money sinks ──────────────────────────────
  {
    id: 'quantum_computing',
    name: 'Quantum Computing',
    description: 'Parallel processing of financial models, +12% all income',
    glyph: 'terminal',
    cost: 500_000_000,
    durationSec: 50 * 60,       // 50 min
    tier: 3,
    requires: ['ai_analytics', 'automation'],
    incomeMult: 1.12,
  },
  {
    id: 'global_network',
    name: 'Global Synergy Network',
    description: 'Cross-border synergies and deals, +10% sub-business income & -12% all costs',
    glyph: 'globe',
    cost: 1_200_000_000,
    durationSec: 55 * 60,       // 55 min
    tier: 3,
    requires: ['supply_chain', 'automation'],
    subIncomeMult: 1.10,
    costDiscount: 0.12,
  },
  {
    id: 'dark_pool',
    name: 'Dark Pool Access',
    description: 'Institutional-grade trading infrastructure, +20% stock returns',
    glyph: 'mask',
    cost: 3_000_000_000,
    durationSec: 58 * 60,       // 58 min
    tier: 3,
    requires: ['market_algorithms', 'quantum_computing'],
    stockMult: 1.20,
  },
  {
    id: 'singularity',
    name: 'Economic Singularity',
    description: 'Beyond human financial understanding. +15% all income, -20% all costs',
    glyph: 'sparkle',
    cost: 10_000_000_000,
    durationSec: 60 * 60,       // 60 min
    tier: 3,
    requires: ['quantum_computing', 'global_network'],
    incomeMult: 1.15,
    costDiscount: 0.20,
  },
];

export type EconomicPhase = 'expansion' | 'peak' | 'contraction' | 'trough' | 'recovery';

export interface EconomicPhaseDef {
  id: EconomicPhase;
  label: string;
  emoji: string;
  description: string;
  incomeMult: number;
  color: string;
  durationSec: number;
  next: EconomicPhase;
  fedRate: number;            // Benchmark central bank interest rate (e.g. 0.045 = 4.5%)
  propertyDiscount: number;   // Base property purchase discount during recession
  stockDriftBias: number;     // Macro drift bias on stock prices (+0.02 = bullish, -0.02 = bearish)
  safeHavenBonus: number;     // Multiplier for Gold mining stock and safe haven yields
}

export const ECONOMIC_PHASES: Record<EconomicPhase, EconomicPhaseDef> = {
  expansion: {
    id: 'expansion', label: 'Expansion', emoji: '📈', next: 'peak',
    description: 'Economy growing steadily. Markets are bullish, capital is moving.',
    incomeMult: 1.05, color: '#4ADE80', durationSec: 480, // 8 min
    fedRate: 0.045, propertyDiscount: 0, stockDriftBias: 0.015, safeHavenBonus: 1.0,
  },
  peak: {
    id: 'peak', label: 'Market Peak', emoji: '🚀', next: 'contraction',
    description: 'Euphoric highs. Maximum income, high benchmark rates, peak valuations.',
    incomeMult: 1.10, color: '#FACC15', durationSec: 240, // 4 min
    fedRate: 0.075, propertyDiscount: 0, stockDriftBias: 0.025, safeHavenBonus: 0.9,
  },
  contraction: {
    id: 'contraction', label: 'Contraction', emoji: '⚠️', next: 'trough',
    description: 'Growth slowing. Credit tightens and earnings cool — diversify now.',
    incomeMult: 0.80, color: '#FBBF24', durationSec: 360, // 6 min
    fedRate: 0.050, propertyDiscount: 0.05, stockDriftBias: -0.015, safeHavenBonus: 1.25,
  },
  trough: {
    id: 'trough', label: 'Recession', emoji: '📉', next: 'recovery',
    description: 'Deep recession. Slashed interest rates — distressed asset fire-sales spawn!',
    incomeMult: 0.50, color: '#F87171', durationSec: 300, // 5 min
    fedRate: 0.010, propertyDiscount: 0.20, stockDriftBias: -0.030, safeHavenBonus: 1.60,
  },
  recovery: {
    id: 'recovery', label: 'Recovery', emoji: '🌱', next: 'expansion',
    description: 'Markets stabilising with low rates. Strong time to invest before the next boom.',
    incomeMult: 1.02, color: '#2DD4BF', durationSec: 300, // 5 min
    fedRate: 0.025, propertyDiscount: 0.05, stockDriftBias: 0.010, safeHavenBonus: 1.10,
  },
};
