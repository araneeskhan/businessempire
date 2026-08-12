export interface OperationDef {
  id: string;
  name: string;
  emoji: string;
  category: string;
  description: string;
  cost: number;
  durationSec: number;
  payoutMult: number;      // payout = cost * payoutMult (net gain = cost * (payoutMult-1))
  riskPct: number;         // 0–1 probability of failure
  bustPenaltyMult: number; // extra penalty deducted on bust = cost * bustPenaltyMult
  reputationHit: number;   // rep deducted on success (ethically grey)
  bustRepHit: number;      // rep deducted on bust (public scandal)
}

// Expected value = (1-riskPct)*(payoutMult-1) - riskPct*(1+bustPenaltyMult), as a
// fraction of stake. The first 3 tiers are reliably profitable (a safe, steady
// use of spare cash); shell_network is a genuine coin flip; everything past it
// has real NEGATIVE expected value — a deliberate high-stakes gamble with an
// escalating jackpot payoutMult, not "risk" that's secretly always worth taking.

export const OPERATION_CATALOG: OperationDef[] = [
  {
    id: 'shadow_fund',
    name: 'Shadow Fund',
    emoji: '💼',
    category: 'Finance',
    description: 'Route revenue through offshore structures for silent tax optimization.',
    cost: 1_000_000,
    durationSec: 120,
    payoutMult: 2.0,
    riskPct: 0.12,
    bustPenaltyMult: 0.5,
    reputationHit: 2,
    bustRepHit: 12,
  },
  {
    id: 'market_whispers',
    name: 'Market Intelligence',
    emoji: '👂',
    category: 'Stocks',
    description: 'Acquire non-public market signals for superior trading positioning.',
    cost: 5_000_000,
    durationSec: 180,
    payoutMult: 2.0,
    riskPct: 0.18,
    bustPenaltyMult: 0.8,
    reputationHit: 3,
    bustRepHit: 16,
  },
  {
    id: 'corporate_mole',
    name: 'Corporate Mole',
    emoji: '🕵️',
    category: 'Intelligence',
    description: 'Plant an operative inside a rival firm. Intercept their next contract.',
    cost: 20_000_000,
    durationSec: 360,
    payoutMult: 1.9,
    riskPct: 0.22,
    bustPenaltyMult: 1.0,
    reputationHit: 5,
    bustRepHit: 20,
  },
  {
    id: 'shell_network',
    name: 'Shell Network',
    emoji: '🐚',
    category: 'Finance',
    description: 'Build a labyrinthine network of shell companies to shield assets.',
    cost: 100_000_000,
    durationSec: 600,
    payoutMult: 1.8,
    riskPct: 0.26,
    bustPenaltyMult: 1.3,
    reputationHit: 6,
    bustRepHit: 22,
  },
  {
    id: 'hostile_acquisition',
    name: 'Hostile Acquisition',
    emoji: '⚔️',
    category: 'M&A',
    description: 'Aggressively acquire a competitor below market value using pressure tactics.',
    cost: 500_000_000,
    durationSec: 900,
    payoutMult: 1.8,
    riskPct: 0.30,
    bustPenaltyMult: 1.6,
    reputationHit: 8,
    bustRepHit: 25,
  },
  {
    id: 'regulatory_influence',
    name: 'Regulatory Influence',
    emoji: '🏛️',
    category: 'Political',
    description: 'Lobby key officials for favorable rules that create a permanent moat.',
    cost: 2_000_000_000,
    durationSec: 1_200,
    payoutMult: 2.0,
    riskPct: 0.35,
    bustPenaltyMult: 1.9,
    reputationHit: 10,
    bustRepHit: 30,
  },
  {
    id: 'market_control',
    name: 'Market Control',
    emoji: '🎮',
    category: 'Finance',
    description: 'Coordinate massive buy/sell pressure to move entire sectors in your favour.',
    cost: 10_000_000_000,
    durationSec: 1_800,
    payoutMult: 2.5,
    riskPct: 0.40,
    bustPenaltyMult: 2.2,
    reputationHit: 12,
    bustRepHit: 35,
  },
  {
    id: 'ghost_corporation',
    name: 'Ghost Corporation',
    emoji: '👻',
    category: 'Finance',
    description: 'A fully untraceable corporate entity generating shadow revenue at scale.',
    cost: 50_000_000_000,
    durationSec: 3_600,
    payoutMult: 3.0,
    riskPct: 0.45,
    bustPenaltyMult: 2.5,
    reputationHit: 15,
    bustRepHit: 40,
  },
];
