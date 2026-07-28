export interface ResearchDef {
  id: string;
  name: string;
  description: string;
  emoji: string;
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
    description: 'Streamline financial reporting for +10% all income',
    emoji: '📒',
    cost: 500_000,
    durationSec: 20 * 60,       // 20 min
    tier: 1,
    requires: [],
    incomeMult: 1.10,
  },
  {
    id: 'market_research',
    name: 'Market Research',
    description: 'Identify demand gaps, -15% property buy costs',
    emoji: '🔍',
    cost: 800_000,
    durationSec: 22 * 60,       // 22 min
    tier: 1,
    requires: [],
    costDiscount: 0.15,
  },
  {
    id: 'hr_training',
    name: 'Staff Training Program',
    description: 'Skilled teams generate +20% sub-business income',
    emoji: '🎓',
    cost: 1_200_000,
    durationSec: 25 * 60,       // 25 min
    tier: 1,
    requires: [],
    subIncomeMult: 1.20,
  },
  {
    id: 'lean_ops',
    name: 'Lean Operations',
    description: 'Cut wasteful processes, -15% upgrade costs',
    emoji: '⚙️',
    cost: 1_800_000,
    durationSec: 28 * 60,       // 28 min
    tier: 1,
    requires: [],
    upgradeDiscount: 0.15,
  },

  // ── Tier 2 — 35–45 min, mid-game investment ───────────────────────────────
  {
    id: 'ai_analytics',
    name: 'AI-Driven Analytics',
    description: 'Machine learning finds hidden revenue, +25% all income',
    emoji: '🤖',
    cost: 15_000_000,
    durationSec: 35 * 60,       // 35 min
    tier: 2,
    requires: ['accounting', 'market_research'],
    incomeMult: 1.25,
  },
  {
    id: 'automation',
    name: 'Process Automation',
    description: 'Robotic workflows boost every property, +15% income & -20% buy costs',
    emoji: '🦾',
    cost: 35_000_000,
    durationSec: 40 * 60,       // 40 min
    tier: 2,
    requires: ['lean_ops', 'hr_training'],
    incomeMult: 1.15,
    costDiscount: 0.20,
  },
  {
    id: 'market_algorithms',
    name: 'Algorithmic Trading',
    description: 'Automated stock strategies, +50% stock portfolio returns',
    emoji: '📊',
    cost: 60_000_000,
    durationSec: 42 * 60,       // 42 min
    tier: 2,
    requires: ['ai_analytics'],
    stockMult: 1.50,
  },
  {
    id: 'supply_chain',
    name: 'Supply Chain Mastery',
    description: 'Optimized logistics unlocks hidden milestone bonus +50%',
    emoji: '🚢',
    cost: 45_000_000,
    durationSec: 38 * 60,       // 38 min
    tier: 2,
    requires: ['lean_ops', 'market_research'],
    milestoneBoost: 0.50,
  },

  // ── Transport research — parallel track, unlocks from lean_ops / supply_chain ──
  {
    id: 'fleet_telematics',
    name: 'Fleet Telematics',
    description: 'GPS tracking and real-time diagnostics boost fleet efficiency +25%',
    emoji: '📡',
    cost: 2_500_000,
    durationSec: 26 * 60,
    tier: 1,
    requires: [],
    fleetIncomeMult: 1.25,
  },
  {
    id: 'route_optimization',
    name: 'Route Optimization AI',
    description: 'Machine-learning dispatch cuts deadhead miles — +40% fleet income',
    emoji: '🗺️',
    cost: 20_000_000,
    durationSec: 36 * 60,
    tier: 2,
    requires: ['fleet_telematics', 'lean_ops'],
    fleetIncomeMult: 1.40,
  },
  {
    id: 'autonomous_fleet',
    name: 'Autonomous Fleet Program',
    description: 'Self-driving vehicles eliminate driver overhead — +25% fleet income, -20% fleet buy costs',
    emoji: '🤖',
    cost: 80_000_000,
    durationSec: 44 * 60,
    tier: 2,
    requires: ['route_optimization', 'automation'],
    fleetIncomeMult: 1.25,
    fleetCostDiscount: 0.20,
  },
  {
    id: 'hyperlogistics',
    name: 'Hyperlogistics',
    description: 'Hyperloop + drone networks redefine transport. +100% all fleet income, -30% fleet costs',
    emoji: '⚡',
    cost: 2_000_000_000,
    durationSec: 56 * 60,
    tier: 3,
    requires: ['autonomous_fleet', 'supply_chain'],
    fleetIncomeMult: 2.00,
    fleetCostDiscount: 0.30,
  },

  // ── Tier 3 — 50–60 min, endgame money sinks ──────────────────────────────
  {
    id: 'quantum_computing',
    name: 'Quantum Computing',
    description: 'Parallel processing of financial models, +100% all income',
    emoji: '⚛️',
    cost: 500_000_000,
    durationSec: 50 * 60,       // 50 min
    tier: 3,
    requires: ['ai_analytics', 'automation'],
    incomeMult: 2.00,
  },
  {
    id: 'global_network',
    name: 'Global Synergy Network',
    description: 'Cross-border synergies and deals, +60% sub-business income & -30% all costs',
    emoji: '🌐',
    cost: 1_200_000_000,
    durationSec: 55 * 60,       // 55 min
    tier: 3,
    requires: ['supply_chain', 'automation'],
    subIncomeMult: 1.60,
    costDiscount: 0.30,
  },
  {
    id: 'dark_pool',
    name: 'Dark Pool Access',
    description: 'Institutional-grade trading infrastructure, +200% stock returns',
    emoji: '🌑',
    cost: 3_000_000_000,
    durationSec: 58 * 60,       // 58 min
    tier: 3,
    requires: ['market_algorithms', 'quantum_computing'],
    stockMult: 3.00,
  },
  {
    id: 'singularity',
    name: 'Economic Singularity',
    description: 'Beyond human financial understanding. +150% all income, -50% all costs',
    emoji: '🔮',
    cost: 10_000_000_000,
    durationSec: 60 * 60,       // 60 min
    tier: 3,
    requires: ['quantum_computing', 'global_network'],
    incomeMult: 2.50,
    costDiscount: 0.50,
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
}

export const ECONOMIC_PHASES: Record<EconomicPhase, EconomicPhaseDef> = {
  expansion: {
    id: 'expansion', label: 'Expansion', emoji: '📈', next: 'peak',
    description: 'Economy growing steadily. Markets are bullish.',
    incomeMult: 1.10, color: '#4ADE80', durationSec: 180,
  },
  peak: {
    id: 'peak', label: 'Market Peak', emoji: '🚀', next: 'contraction',
    description: 'Euphoric highs. Maximum income — but the turn is coming.',
    incomeMult: 1.20, color: '#FACC15', durationSec: 60,
  },
  contraction: {
    id: 'contraction', label: 'Contraction', emoji: '⚠️', next: 'trough',
    description: 'Growth slowing. Brace for downturn — diversify now.',
    incomeMult: 0.85, color: '#FBBF24', durationSec: 120,
  },
  trough: {
    id: 'trough', label: 'Recession', emoji: '📉', next: 'recovery',
    description: 'Deep recession. Income suppressed — ideal time to buy cheap.',
    incomeMult: 0.55, color: '#F87171', durationSec: 120,
  },
  recovery: {
    id: 'recovery', label: 'Recovery', emoji: '🌱', next: 'expansion',
    description: 'Markets stabilising. Strong time to invest for the next peak.',
    incomeMult: 1.05, color: '#2DD4BF', durationSec: 150,
  },
};
