export type AuctionItemType =
  | 'cash_package'
  | 'income_surge'
  | 'stock_bundle'
  | 'prestige_tokens'
  | 'rep_mega'
  | 'research_data'
  | 'venture_slot'
  | 'global_rush'
  | 'income_asset';   // passive income generator for a fixed duration

export const NPC_BIDDER_NAMES = [
  'Viktor M.', 'Chen Corp.', 'Rival Inc.', 'Anonymous', 'The Cartel',
  'DarkHorse LLC', 'Sovereign Fund', 'Ghost Bidder', 'Iron Capital', 'RedLine Co.',
  'OmniCorp', 'Nexus Capital', 'The Syndicate', 'BlackRock LLC', 'Phantom Bid',
];

export interface ActiveAuction {
  id: string;
  type: AuctionItemType;
  name: string;
  emoji: string;
  description: string;
  payload: number;        // type-dependent encoded value
  startBid: number;
  currentBid: number;
  playerBid: number;
  bidLeader: 'player' | 'npc' | 'none';
  npcMaxBid: number;
  endsAt: number;
  bidLog: { who: 'player' | 'npc'; amount: number }[];
}

export const AUCTION_DURATION_MS = 5 * 60 * 1000;   // 5 minutes
export const AUCTION_COOLDOWN_MS = 10 * 60 * 1000;  // 10 min between auctions

export function generateAuction(
  ips: number,
  nw: number,
  seed: number,
): ActiveAuction {
  const rng = (n: number) => { const x = Math.sin(seed + n) * 10000; return x - Math.floor(x); };

  const types: AuctionItemType[] = [
    'cash_package', 'income_surge', 'stock_bundle',
    'prestige_tokens', 'rep_mega', 'research_data', 'global_rush',
    'income_asset',
  ];
  const type = types[Math.floor(rng(1) * types.length)];

  let name = '', emoji = '', description = '', payload = 0, trueValue = 0;

  switch (type) {
    case 'cash_package': {
      const minutes = 20 + Math.floor(rng(2) * 40); // 20-60 min income
      payload = minutes;
      trueValue = ips * 60 * minutes;
      name = `${minutes}-Minute Income Package`;
      emoji = '💰';
      description = `Instantly receive ${minutes} minutes worth of income.`;
      break;
    }
    case 'income_surge': {
      const mult = 3 + Math.floor(rng(3) * 3);  // 3x-5x
      const hours = 1 + Math.floor(rng(4) * 2); // 1-2 hours
      payload = (mult << 16) | (hours * 60);     // pack mult + minutes
      trueValue = ips * 3600 * hours * (mult - 1);
      name = `${mult}× Income Surge — ${hours}h`;
      emoji = '⚡';
      description = `${mult}× all income for ${hours} hour${hours > 1 ? 's' : ''}.`;
      break;
    }
    case 'stock_bundle': {
      const shares = 50 + Math.floor(rng(5) * 100); // 50-150 shares
      payload = shares;
      trueValue = nw * 0.05;
      name = `Premium Stock Bundle`;
      emoji = '📦';
      description = `${shares} shares of top-performing stocks at below-market price.`;
      break;
    }
    case 'prestige_tokens': {
      const count = 2 + Math.floor(rng(6) * 2); // 2-3 tokens
      payload = count;
      trueValue = ips * 3600 * 24; // 1 day income equivalent
      name = `${count} Prestige Tokens`;
      emoji = '⭐';
      description = `${count} Prestige Tokens — skip the grind.`;
      break;
    }
    case 'rep_mega': {
      const boost = 25 + Math.floor(rng(7) * 20); // +25 to +45 rep
      payload = boost;
      trueValue = ips * 60 * 30;
      name = 'Reputation Masterclass';
      emoji = '🌟';
      description = `Reputation +${boost} instantly. Dominate the leaderboard.`;
      break;
    }
    case 'research_data': {
      payload = 1;
      trueValue = ips * 60 * 60; // 1 hour income
      name = 'Stolen Research Data';
      emoji = '🔬';
      description = 'Complete your active research project instantly.';
      break;
    }
    case 'global_rush': {
      const mult10 = 15 + Math.floor(rng(8) * 10); // 1.5x-2.5x (stored as ×10)
      payload = mult10;
      const realMult = mult10 / 10;
      const hours = 2 + Math.floor(rng(9) * 3);
      trueValue = ips * 3600 * hours * (realMult - 1);
      name = `Global Rush ×${realMult.toFixed(1)}`;
      emoji = '🌍';
      description = `${realMult.toFixed(1)}× income boost for ${hours} hours across all regions.`;
      break;
    }
    case 'income_asset': {
      const ipsBoost = Math.max(Math.round(ips * 0.01), 50); // 1% of IPS or $50/s min
      const hours = 12 + Math.floor(rng(12) * 61); // 12-72 hours
      payload = Math.round(ipsBoost * 100) * 1000 + hours;
      trueValue = ipsBoost * 3600 * hours;
      const assetNames = ['Logistics Hub', 'Data Center Lease', 'Warehouse Contract', 'Port License', 'Rail Siding Rights'];
      const assetEmojis = ['🏭', '💻', '📦', '⚓', '🚆'];
      const idx = Math.floor(rng(13) * 5);
      name = assetNames[idx];
      emoji = assetEmojis[idx];
      description = `Generates +$${ipsBoost}/s passive income for ${hours}h. Paid as cash on claim.`;
      break;
    }
  }

  const startBid = Math.max(1000, trueValue * (0.35 + rng(10) * 0.20)); // 35-55% of value
  const npcMaxBid = trueValue * (0.65 + rng(11) * 0.20); // NPC will bid up to 65-85% of value

  return {
    id: `auction_${seed}`,
    type, name, emoji, description, payload,
    startBid: Math.round(startBid),
    currentBid: Math.round(startBid),
    playerBid: 0,
    bidLeader: 'none',
    npcMaxBid: Math.round(npcMaxBid),
    endsAt: Date.now() + AUCTION_DURATION_MS,
    bidLog: [],
  };
}
