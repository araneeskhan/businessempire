export interface PrestigeUpgradeDef {
  id: string;
  name: string;
  emoji: string;
  description: string;
  tokenCost: number;
  tier: 1 | 2 | 3 | 4;
  requires: string[];        // prerequisite upgrade ids — empty = tier-1 root
  repeatable?: boolean;      // true only for the infinite capstone node
  costGrowth?: number;       // cost multiplier per level, repeatable nodes only
  // Permanent effects (survive prestige resets)
  incomeMult?: number;       // multiplicative income bonus
  costDiscount?: number;     // fraction off all property buy costs
  researchSpeedMult?: number;// multiplied on research duration (0.75 = 25% faster)
  startingBonus?: number;    // extra cash at prestige start (stacks)
  reputationFloor?: number;  // minimum reputation after any prestige reset
  regionDiscount?: number;   // fraction off region unlock costs
  milestoneMult?: number;    // multiplier on milestone income bonuses
}

// A branching tree, not a flat shopping list — three tier-1 roots (Income,
// Research, Cost) fan out through tier 2, converge into cross-branch tier-3
// nodes, and meet at the tier-4 pinnacle. The final node is INFINITE and
// REPEATABLE: prestigeTokens earned per run grow forever (prestigeCount + 3),
// so without a bottomless sink, tokens eventually pile up with nothing left
// to spend them on. Every other node is a one-time purchase.
export const PRESTIGE_UPGRADES: PrestigeUpgradeDef[] = [
  // ── Tier 1 — roots, no prerequisites ─────────────────────────────────────
  {
    id: 'golden_touch',
    name: 'Golden Touch',
    emoji: '✨',
    description: 'Every asset generates +15% more income permanently across all runs.',
    tokenCost: 1,
    tier: 1,
    requires: [],
    incomeMult: 1.15,
  },
  {
    id: 'scientific_legacy',
    name: 'Scientific Legacy',
    emoji: '⚡',
    description: 'Prior research accelerates future breakthroughs. −25% research duration.',
    tokenCost: 1,
    tier: 1,
    requires: [],
    researchSpeedMult: 0.75,
  },
  {
    id: 'bulk_buyer',
    name: 'Bulk Buyer',
    emoji: '🏷️',
    description: "Your volume reputation earns −15% on all property purchase costs.",
    tokenCost: 2,
    tier: 1,
    requires: [],
    costDiscount: 0.15,
  },

  // ── Tier 2 — one branch each ──────────────────────────────────────────────
  {
    id: 'respected_name',
    name: 'Respected Name',
    emoji: '🌟',
    description: "Your empire's legacy ensures reputation never falls below 70 after reset.",
    tokenCost: 2,
    tier: 2,
    requires: ['golden_touch'],
    reputationFloor: 70,
  },
  {
    id: 'milestone_mastery',
    name: 'Milestone Mastery',
    emoji: '🎯',
    description: 'Milestone income bonuses are 50% more powerful across all properties.',
    tokenCost: 4,
    tier: 2,
    requires: ['scientific_legacy'],
    milestoneMult: 1.50,
  },
  {
    id: 'dynasty_seed',
    name: 'Dynasty Seed',
    emoji: '💰',
    description: 'Begin each run with far more starting capital — the head start grows bigger with every prestige.',
    tokenCost: 2,
    tier: 2,
    requires: ['bulk_buyer'],
    startingBonus: 49_500,
  },
  {
    id: 'diplomatic_network',
    name: 'Diplomatic Network',
    emoji: '🤝',
    description: 'Global connections reduce world region unlock costs by 30%.',
    tokenCost: 3,
    tier: 2,
    requires: ['bulk_buyer'],
    regionDiscount: 0.30,
  },

  // ── Tier 3 — cross-branch convergence ─────────────────────────────────────
  {
    id: 'dynasty_legacy',
    name: 'Dynasty Legacy',
    emoji: '👑',
    description: "Your empire's legend adds +30% to every income stream. Requires Respected Name and Dynasty Seed.",
    tokenCost: 5,
    tier: 3,
    requires: ['respected_name', 'dynasty_seed'],
    incomeMult: 1.30,
  },
  {
    id: 'quantum_mastery',
    name: 'Quantum Mastery',
    emoji: '⚛️',
    description: '+50% income from all sources. Requires Milestone Mastery and Diplomatic Network.',
    tokenCost: 8,
    tier: 3,
    requires: ['milestone_mastery', 'diplomatic_network'],
    incomeMult: 1.50,
  },

  // ── Tier 4 — pinnacle + infinite capstone ─────────────────────────────────
  {
    id: 'empire_eternal',
    name: 'Empire Eternal',
    emoji: '♾️',
    description: 'The pinnacle. ×2 income, −25% costs, ×1.5 milestones. Requires Dynasty Legacy and Quantum Mastery.',
    tokenCost: 15,
    tier: 4,
    requires: ['dynasty_legacy', 'quantum_mastery'],
    incomeMult: 2.00,
    costDiscount: 0.25,
    milestoneMult: 1.50,
  },
  {
    id: 'endless_legacy',
    name: 'Endless Legacy',
    emoji: '🌠',
    description: '+2% income per level, forever. No cap — every extra token you ever earn has somewhere to go.',
    tokenCost: 10,
    tier: 4,
    requires: ['empire_eternal'],
    repeatable: true,
    costGrowth: 1.20,
    incomeMult: 1.02,
  },
];
