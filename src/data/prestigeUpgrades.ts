export interface PrestigeUpgradeDef {
  id: string;
  name: string;
  emoji: string;
  description: string;
  tokenCost: number;
  // Permanent effects (survive prestige resets)
  incomeMult?: number;       // multiplicative income bonus
  costDiscount?: number;     // fraction off all property buy costs
  researchSpeedMult?: number;// multiplied on research duration (0.75 = 25% faster)
  startingBonus?: number;    // extra cash at prestige start (stacks)
  reputationFloor?: number;  // minimum reputation after any prestige reset
  regionDiscount?: number;   // fraction off region unlock costs
  milestoneMult?: number;    // multiplier on milestone income bonuses
}

export const PRESTIGE_UPGRADES: PrestigeUpgradeDef[] = [
  {
    id: 'golden_touch',
    name: 'Golden Touch',
    emoji: '✨',
    description: 'Every asset generates +15% more income permanently across all runs.',
    tokenCost: 1,
    incomeMult: 1.15,
  },
  {
    id: 'scientific_legacy',
    name: 'Scientific Legacy',
    emoji: '⚡',
    description: 'Prior research accelerates future breakthroughs. −25% research duration.',
    tokenCost: 1,
    researchSpeedMult: 0.75,
  },
  {
    id: 'bulk_buyer',
    name: 'Bulk Buyer',
    emoji: '🏷️',
    description: "Your volume reputation earns −15% on all property purchase costs.",
    tokenCost: 2,
    costDiscount: 0.15,
  },
  {
    id: 'dynasty_seed',
    name: 'Dynasty Seed',
    emoji: '💰',
    description: 'Begin each run with $50,000 head-start capital instead of $500.',
    tokenCost: 2,
    startingBonus: 49_500,
  },
  {
    id: 'respected_name',
    name: 'Respected Name',
    emoji: '🌟',
    description: "Your empire's legacy ensures reputation never falls below 40 after reset.",
    tokenCost: 2,
    reputationFloor: 40,
  },
  {
    id: 'diplomatic_network',
    name: 'Diplomatic Network',
    emoji: '🤝',
    description: 'Global connections reduce world region unlock costs by 30%.',
    tokenCost: 3,
    regionDiscount: 0.30,
  },
  {
    id: 'milestone_mastery',
    name: 'Milestone Mastery',
    emoji: '🎯',
    description: 'Milestone income bonuses are 50% more powerful across all properties.',
    tokenCost: 4,
    milestoneMult: 1.50,
  },
  {
    id: 'dynasty_legacy',
    name: 'Dynasty Legacy',
    emoji: '👑',
    description: "Your empire's legend adds +30% to every income stream. Permanently.",
    tokenCost: 5,
    incomeMult: 1.30,
  },
  {
    id: 'quantum_mastery',
    name: 'Quantum Mastery',
    emoji: '⚛️',
    description: '+50% income from all sources. The ultimate economic legacy.',
    tokenCost: 8,
    incomeMult: 1.50,
  },
  {
    id: 'empire_eternal',
    name: 'Empire Eternal',
    emoji: '♾️',
    description: 'The pinnacle. ×2 income, −25% costs, ×1.5 milestones. The world bows.',
    tokenCost: 15,
    incomeMult: 2.00,
    costDiscount: 0.25,
    milestoneMult: 1.50,
  },
];
