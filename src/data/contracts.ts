export type FleetCategory = 'road' | 'rail' | 'sea' | 'air';

export interface ContractDef {
  id: string;
  name: string;
  clientName: string;         // contracting company name
  clientEmoji: string;        // company identity emoji
  emoji: string;              // contract icon
  description: string;
  contractType: 'supply' | 'transport' | 'government' | 'exclusive' | 'milestone';
  industryTag: string;        // "Retail", "Freight", "Government", etc.
  requirementType:
    | 'totalEarned'
    | 'ips'
    | 'propertyCount'
    | 'stockValue'
    | 'netWorth'
    | 'fleetCount'          // total fleet units owned (optionally in a category)
    | 'fleetIncome'         // transport income/s
    | 'activeRoutes'        // number of active routes
    | 'transportEarned';    // total transport lifetime earnings
  requirementValue: number;
  requiresCategory?: FleetCategory; // for fleetCount / fleetIncome — scope to one category
  durationMs: number;
  rewardCash: number;
  rewardXP: number;
  difficulty: 'bronze' | 'silver' | 'gold' | 'platinum';
  color: string;
  // Benefits while the contract is actively running
  activeIncomeMult?: number;          // multiplier on income (e.g. 1.10 = +10%)
  activeIncomeCategory?: 'all' | FleetCategory; // which stream gets boosted
  upfrontCost?: number;               // advance investment required to accept
}

export interface ActiveContract {
  contractId: string;
  acceptedAt: number;
  startValue: number;       // snapshot of the tracked metric at acceptance
}

export const CONTRACT_CATALOG: ContractDef[] = [

  // ──────────────────────────────────────────────────────────────────────────
  // BRONZE — Early game, affordable, quick wins
  // ──────────────────────────────────────────────────────────────────────────
  {
    id: 'bz_earn_10k',
    name: 'Quick Cash',
    clientName: 'Local Investor',
    clientEmoji: '🧑‍💼',
    emoji: '💵',
    description: 'Earn $10K total to prove you\'re a viable business.',
    contractType: 'milestone',
    industryTag: 'Finance',
    requirementType: 'totalEarned',
    requirementValue: 10_000,
    durationMs: 5 * 60_000,
    rewardCash: 500,
    rewardXP: 50,
    difficulty: 'bronze',
    color: '#CD7F32',
  },
  {
    id: 'bz_props_3',
    name: 'Starter Portfolio',
    clientName: 'Regional Bank',
    clientEmoji: '🏦',
    emoji: '🏠',
    description: 'Own 3 properties to qualify for our development grant.',
    contractType: 'milestone',
    industryTag: 'Real Estate',
    requirementType: 'propertyCount',
    requirementValue: 3,
    durationMs: 10 * 60_000,
    rewardCash: 300,
    rewardXP: 40,
    difficulty: 'bronze',
    color: '#CD7F32',
  },
  {
    id: 'bz_ips_10',
    name: 'Passive Start',
    clientName: 'Angel Syndicate',
    clientEmoji: '👼',
    emoji: '📈',
    description: 'Hit $10/s passive income — show us your business is generating.',
    contractType: 'milestone',
    industryTag: 'Finance',
    requirementType: 'ips',
    requirementValue: 10,
    durationMs: 8 * 60_000,
    rewardCash: 400,
    rewardXP: 45,
    difficulty: 'bronze',
    color: '#CD7F32',
  },
  {
    id: 'bz_fleet_first',
    name: 'First Mile Freight',
    clientName: 'CityShop Retail',
    clientEmoji: '🏪',
    emoji: '🚚',
    description: 'CityShop needs proof of road delivery capability. Own 2 road units.',
    contractType: 'supply',
    industryTag: 'Retail',
    requirementType: 'fleetCount',
    requiresCategory: 'road',
    requirementValue: 2,
    durationMs: 10 * 60_000,
    rewardCash: 800,
    rewardXP: 60,
    difficulty: 'bronze',
    color: '#CD7F32',
    activeIncomeMult: 1.08,
    activeIncomeCategory: 'road',
  },
  {
    id: 'bz_route_1',
    name: 'Urban Shuttle Deal',
    clientName: 'Metro Transit Co.',
    clientEmoji: '🚌',
    emoji: '🗺️',
    description: 'Activate your first transport route for Metro Transit.',
    contractType: 'transport',
    industryTag: 'Transit',
    requirementType: 'activeRoutes',
    requirementValue: 1,
    durationMs: 8 * 60_000,
    rewardCash: 600,
    rewardXP: 55,
    difficulty: 'bronze',
    color: '#CD7F32',
    activeIncomeMult: 1.05,
    activeIncomeCategory: 'all',
  },
  {
    id: 'bz_sea_entry',
    name: 'Harbor Entry Permit',
    clientName: 'Port Authority',
    clientEmoji: '⚓',
    emoji: '🌊',
    description: 'Port Authority requires 1 sea fleet unit to issue a cargo permit.',
    contractType: 'supply',
    industryTag: 'Maritime',
    requirementType: 'fleetCount',
    requiresCategory: 'sea',
    requirementValue: 1,
    durationMs: 10 * 60_000,
    rewardCash: 750,
    rewardXP: 65,
    difficulty: 'bronze',
    color: '#CD7F32',
    activeIncomeMult: 1.10,
    activeIncomeCategory: 'sea',
  },

  // ──────────────────────────────────────────────────────────────────────────
  // SILVER — Mid game, real transport requirements
  // ──────────────────────────────────────────────────────────────────────────
  {
    id: 'sv_earn_500k',
    name: 'Growth Spurt',
    clientName: 'Venture Capital Group',
    clientEmoji: '💼',
    emoji: '💰',
    description: 'Earn $500K to qualify for Series A funding consideration.',
    contractType: 'milestone',
    industryTag: 'Finance',
    requirementType: 'totalEarned',
    requirementValue: 500_000,
    durationMs: 15 * 60_000,
    rewardCash: 10_000,
    rewardXP: 150,
    difficulty: 'silver',
    color: '#C0C0C0',
  },
  {
    id: 'sv_national_express',
    name: 'National Express Contract',
    clientName: 'National Express',
    clientEmoji: '🚛',
    emoji: '📦',
    description: 'Scale road operations to 8 units. We\'ll route national parcels through your fleet.',
    contractType: 'supply',
    industryTag: 'Freight',
    requirementType: 'fleetCount',
    requiresCategory: 'road',
    requirementValue: 8,
    durationMs: 20 * 60_000,
    rewardCash: 25_000,
    rewardXP: 180,
    difficulty: 'silver',
    color: '#C0C0C0',
    activeIncomeMult: 1.15,
    activeIncomeCategory: 'road',
  },
  {
    id: 'sv_rail_express',
    name: 'Rail Express Agreement',
    clientName: 'Continental Rail',
    clientEmoji: '🚆',
    emoji: '🛤️',
    description: 'Continental Rail needs 3 active routes to finalize the intercity freight deal.',
    contractType: 'transport',
    industryTag: 'Freight',
    requirementType: 'activeRoutes',
    requirementValue: 3,
    durationMs: 20 * 60_000,
    rewardCash: 18_000,
    rewardXP: 160,
    difficulty: 'silver',
    color: '#C0C0C0',
    activeIncomeMult: 1.12,
    activeIncomeCategory: 'rail',
  },
  {
    id: 'sv_pacific_shipping',
    name: 'Pacific Shipping Partnership',
    clientName: 'Pacific Cargo Ltd.',
    clientEmoji: '🚢',
    emoji: '⛴️',
    description: 'Expand sea fleet to 4 units. We\'ll co-load containers and split the freight margin.',
    contractType: 'supply',
    industryTag: 'Maritime',
    requirementType: 'fleetCount',
    requiresCategory: 'sea',
    requirementValue: 4,
    durationMs: 25 * 60_000,
    rewardCash: 30_000,
    rewardXP: 200,
    difficulty: 'silver',
    color: '#C0C0C0',
    activeIncomeMult: 1.18,
    activeIncomeCategory: 'sea',
  },
  {
    id: 'sv_air_initiative',
    name: 'Air Freight Initiative',
    clientName: 'SkyBridge Logistics',
    clientEmoji: '✈️',
    emoji: '🛫',
    description: 'SkyBridge needs 2 air units operational to open the express parcel lane.',
    contractType: 'supply',
    industryTag: 'Aviation',
    requirementType: 'fleetCount',
    requiresCategory: 'air',
    requirementValue: 2,
    durationMs: 20 * 60_000,
    rewardCash: 22_000,
    rewardXP: 175,
    difficulty: 'silver',
    color: '#C0C0C0',
    activeIncomeMult: 1.15,
    activeIncomeCategory: 'air',
  },
  {
    id: 'sv_transport_earn',
    name: 'Logistics Revenue Proof',
    clientName: 'BancFirst Commercial',
    clientEmoji: '🏛️',
    emoji: '📊',
    description: 'Demonstrate $100K in transport earnings to unlock our logistics credit line.',
    contractType: 'transport',
    industryTag: 'Finance',
    requirementType: 'transportEarned',
    requirementValue: 100_000,
    durationMs: 25 * 60_000,
    rewardCash: 20_000,
    rewardXP: 180,
    difficulty: 'silver',
    color: '#C0C0C0',
    activeIncomeMult: 1.08,
    activeIncomeCategory: 'all',
  },
  {
    id: 'sv_fleet_total_15',
    name: 'Multi-Modal Operator',
    clientName: 'Global Freight Index',
    clientEmoji: '🌐',
    emoji: '🏭',
    description: 'Own 15 total fleet units across any category to join the certified operator index.',
    contractType: 'supply',
    industryTag: 'Freight',
    requirementType: 'fleetCount',
    requirementValue: 15,
    durationMs: 20 * 60_000,
    rewardCash: 28_000,
    rewardXP: 200,
    difficulty: 'silver',
    color: '#C0C0C0',
    activeIncomeMult: 1.10,
    activeIncomeCategory: 'all',
  },

  // ──────────────────────────────────────────────────────────────────────────
  // GOLD — Late game, requires fleet income thresholds
  // ──────────────────────────────────────────────────────────────────────────
  {
    id: 'gd_earn_50m',
    name: 'Mega Deal',
    clientName: 'Sovereign Wealth Fund',
    clientEmoji: '🏆',
    emoji: '🏆',
    description: 'Earn $50M total. You\'re now in the same league as institutional investors.',
    contractType: 'milestone',
    industryTag: 'Finance',
    requirementType: 'totalEarned',
    requirementValue: 50_000_000,
    durationMs: 45 * 60_000,
    rewardCash: 900_000,
    rewardXP: 500,
    difficulty: 'gold',
    color: '#FFD700',
  },
  {
    id: 'gd_amazon_warehouse',
    name: 'E-Commerce Warehouse Deal',
    clientName: 'OmniShop Corp.',
    clientEmoji: '📦',
    emoji: '🏬',
    description: 'OmniShop needs 25 fleet units for their warehouse distribution network.',
    contractType: 'government',
    industryTag: 'E-Commerce',
    requirementType: 'fleetCount',
    requirementValue: 25,
    durationMs: 60 * 60_000,
    rewardCash: 800_000,
    rewardXP: 450,
    difficulty: 'gold',
    color: '#FFD700',
    activeIncomeMult: 1.12,
    activeIncomeCategory: 'all',
  },
  {
    id: 'gd_transcorp_exclusive',
    name: 'TransCorp Exclusive Agreement',
    clientName: 'TransCorp Industries',
    clientEmoji: '🏢',
    emoji: '🤝',
    description: 'Reach $5K/s fleet income. TransCorp signs you as their exclusive logistics arm.',
    contractType: 'exclusive',
    industryTag: 'Industrial',
    requirementType: 'fleetIncome',
    requirementValue: 5_000,
    durationMs: 60 * 60_000,
    rewardCash: 1_200_000,
    rewardXP: 600,
    difficulty: 'gold',
    color: '#FFD700',
    activeIncomeMult: 1.20,
    activeIncomeCategory: 'all',
  },
  {
    id: 'gd_federal_logistics',
    name: 'Federal Logistics Contract',
    clientName: 'Dept. of Commerce',
    clientEmoji: '🏛️',
    emoji: '📜',
    description: 'The government needs your network active across 6+ routes for disaster relief ops.',
    contractType: 'government',
    industryTag: 'Government',
    requirementType: 'activeRoutes',
    requirementValue: 6,
    durationMs: 90 * 60_000,
    rewardCash: 1_500_000,
    rewardXP: 700,
    difficulty: 'gold',
    color: '#FFD700',
    activeIncomeMult: 1.15,
    activeIncomeCategory: 'all',
    upfrontCost: 100_000,
  },
  {
    id: 'gd_sea_dominance',
    name: 'Ocean Freight Monopoly',
    clientName: 'Pacific Trade Alliance',
    clientEmoji: '🌊',
    emoji: '🛳️',
    description: 'PTA awards exclusive sea routes to operators with 10+ sea units.',
    contractType: 'exclusive',
    industryTag: 'Maritime',
    requirementType: 'fleetCount',
    requiresCategory: 'sea',
    requirementValue: 10,
    durationMs: 60 * 60_000,
    rewardCash: 1_100_000,
    rewardXP: 550,
    difficulty: 'gold',
    color: '#FFD700',
    activeIncomeMult: 1.25,
    activeIncomeCategory: 'sea',
  },
  {
    id: 'gd_air_dominance',
    name: 'Airspace Authority Deal',
    clientName: 'SkyControl Ltd.',
    clientEmoji: '🛩️',
    emoji: '✈️',
    description: 'Own 8 air fleet units. SkyControl allocates premium cargo slots to qualified operators.',
    contractType: 'government',
    industryTag: 'Aviation',
    requirementType: 'fleetCount',
    requiresCategory: 'air',
    requirementValue: 8,
    durationMs: 60 * 60_000,
    rewardCash: 1_300_000,
    rewardXP: 600,
    difficulty: 'gold',
    color: '#FFD700',
    activeIncomeMult: 1.22,
    activeIncomeCategory: 'air',
  },
  {
    id: 'gd_nw_100m',
    name: 'Magnate Contract',
    clientName: 'Elite Investment Circle',
    clientEmoji: '💎',
    emoji: '🏛️',
    description: 'Reach $100M net worth — the minimum bar to join the Magnate\'s Circle.',
    contractType: 'milestone',
    industryTag: 'Finance',
    requirementType: 'netWorth',
    requirementValue: 100_000_000,
    durationMs: 90 * 60_000,
    rewardCash: 1_800_000,
    rewardXP: 750,
    difficulty: 'gold',
    color: '#FFD700',
  },

  // ──────────────────────────────────────────────────────────────────────────
  // PLATINUM — Endgame, fleet income and massive fleet counts
  // ──────────────────────────────────────────────────────────────────────────
  {
    id: 'pt_earn_5b',
    name: 'Titan Deal',
    clientName: 'Galactic Capital Group',
    clientEmoji: '👑',
    emoji: '👑',
    description: 'Earn $5B total. You operate at a scale that redefines entire industries.',
    contractType: 'milestone',
    industryTag: 'Finance',
    requirementType: 'totalEarned',
    requirementValue: 5_000_000_000,
    durationMs: 120 * 60_000,
    rewardCash: 90_000_000,
    rewardXP: 2000,
    difficulty: 'platinum',
    color: '#E5E4E2',
  },
  {
    id: 'pt_global_supply_chain',
    name: 'Global Supply Chain Mandate',
    clientName: 'World Trade Organization',
    clientEmoji: '🌐',
    emoji: '⚡',
    description: 'WTO designates you a certified global operator at $100K/s fleet income.',
    contractType: 'government',
    industryTag: 'Global Trade',
    requirementType: 'fleetIncome',
    requirementValue: 100_000,
    durationMs: 120 * 60_000,
    rewardCash: 50_000_000,
    rewardXP: 2500,
    difficulty: 'platinum',
    color: '#E5E4E2',
    activeIncomeMult: 1.25,
    activeIncomeCategory: 'all',
    upfrontCost: 5_000_000,
  },
  {
    id: 'pt_mega_fleet',
    name: 'Mega Fleet Operator',
    clientName: 'International Freight Consortium',
    clientEmoji: '🏭',
    emoji: '🚀',
    description: 'IFC requires 50 total fleet units to certify you as a Tier-1 global carrier.',
    contractType: 'supply',
    industryTag: 'Freight',
    requirementType: 'fleetCount',
    requirementValue: 50,
    durationMs: 180 * 60_000,
    rewardCash: 45_000_000,
    rewardXP: 1800,
    difficulty: 'platinum',
    color: '#E5E4E2',
    activeIncomeMult: 1.20,
    activeIncomeCategory: 'all',
  },
  {
    id: 'pt_full_routes',
    name: 'Total Route Domination',
    clientName: 'Omninet Infrastructure',
    clientEmoji: '🛸',
    emoji: '🌍',
    description: 'Activate 10+ routes. Omninet co-brands your network as a global transit backbone.',
    contractType: 'exclusive',
    industryTag: 'Infrastructure',
    requirementType: 'activeRoutes',
    requirementValue: 10,
    durationMs: 150 * 60_000,
    rewardCash: 80_000_000,
    rewardXP: 3000,
    difficulty: 'platinum',
    color: '#E5E4E2',
    activeIncomeMult: 1.30,
    activeIncomeCategory: 'all',
    upfrontCost: 10_000_000,
  },
  {
    id: 'pt_nw_10b',
    name: 'Oligarch Pact',
    clientName: 'Elysium Sovereign Fund',
    clientEmoji: '🛸',
    emoji: '🏛️',
    description: 'Reach $10B net worth. The Pact opens channels to markets most can\'t access.',
    contractType: 'milestone',
    industryTag: 'Finance',
    requirementType: 'netWorth',
    requirementValue: 10_000_000_000,
    durationMs: 180 * 60_000,
    rewardCash: 270_000_000,
    rewardXP: 5000,
    difficulty: 'platinum',
    color: '#E5E4E2',
  },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

const DIFFICULTY_ORDER: ContractDef['difficulty'][] = ['bronze', 'silver', 'gold', 'platinum'];

export function getAvailableContracts(
  completedIds: string[],
  activeContractIds: string[],
): ContractDef[] {
  const busy = new Set([...completedIds, ...activeContractIds]);
  return CONTRACT_CATALOG
    .filter(c => !busy.has(c.id))
    .sort((a, b) => {
      const da = DIFFICULTY_ORDER.indexOf(a.difficulty);
      const db = DIFFICULTY_ORDER.indexOf(b.difficulty);
      return da !== db ? da - db : a.rewardCash - b.rewardCash;
    });
}

export function getContractProgress(
  contract: ContractDef,
  currentValue: number,
  startValue: number,
): number {
  // Delta-based: totalEarned and transportEarned measure progress since acceptance
  if (contract.requirementType === 'totalEarned' || contract.requirementType === 'transportEarned') {
    return currentValue - startValue;
  }
  return currentValue;
}

export const CONTRACT_TYPE_LABEL: Record<ContractDef['contractType'], string> = {
  supply:      'SUPPLY',
  transport:   'TRANSPORT',
  government:  'GOVERNMENT',
  exclusive:   'EXCLUSIVE',
  milestone:   'MILESTONE',
};

export const CONTRACT_TYPE_COLOR: Record<ContractDef['contractType'], string> = {
  supply:      '#F59E0B',
  transport:   '#06B6D4',
  government:  '#8B5CF6',
  exclusive:   '#EC4899',
  milestone:   '#6B7280',
};
