export type DealType = 'cash_drop' | 'stock_dump' | 'rep_boost' | 'research_skip' | 'property_discount' | 'income_surge';
export type DealRarity = 'common' | 'rare' | 'legendary';

export interface BlackMarketDeal {
  id: string;          // unique per refresh
  type: DealType;
  rarity: DealRarity;
  emoji: string;
  name: string;
  description: string;
  cost: number;
  repCost: number;     // reputation penalty (0 if none)
  payload: number;     // meaning depends on type
  stockId?: string;    // for stock_dump deals
}

export const DEAL_REFRESH_SEC = 300; // 5 minutes

export const DEAL_RARITY_COLOR: Record<DealRarity, string> = {
  common:    '#94A3B8',
  rare:      '#A78BFA',
  legendary: '#FBBF24',
};

export const DEAL_RARITY_LABEL: Record<DealRarity, string> = {
  common:    'COMMON',
  rare:      'RARE',
  legendary: 'LEGENDARY',
};

/** Roll rarity: 70% common, 25% rare, 5% legendary */
function rollRarity(r: number): DealRarity {
  if (r < 0.05) return 'legendary';
  if (r < 0.30) return 'rare';
  return 'common';
}

export function generateBlackMarketDeals(
  ips: number,
  money: number,
  stockPrices: Record<string, { price: number; history: number[] }>,
  seed: number,
  dealCount: number = 3,
): BlackMarketDeal[] {
  const rng = (n: number) => {
    const x = Math.sin(seed + n) * 10_000;
    return x - Math.floor(x);
  };

  const deals: BlackMarketDeal[] = [];
  const types: DealType[] = ['cash_drop', 'stock_dump', 'rep_boost', 'research_skip', 'property_discount', 'income_surge'];
  const picked = new Set<DealType>();

  let attempt = 0;
  while (deals.length < dealCount && attempt < 30) {
    attempt++;
    const typeIdx = Math.floor(rng(attempt * 7) * types.length);
    const type = types[typeIdx];
    if (picked.has(type)) continue;
    picked.add(type);

    const r1 = rng(attempt * 13);
    const r2 = rng(attempt * 17);
    const rarity = rollRarity(rng(attempt * 23));
    // Higher rarity = better value: bigger payload AND cheaper relative cost
    const payloadMult = rarity === 'legendary' ? 2.5 : rarity === 'rare' ? 1.5 : 1;
    const costFactor  = rarity === 'legendary' ? 0.8 : rarity === 'rare' ? 0.9 : 1;
    const idSuffix    = `${seed}_${attempt}`;

    switch (type) {
      case 'cash_drop': {
        // Instant cash = minutes of income at a fraction of its value
        const minutesIncome = Math.round((2 + Math.floor(r1 * 4)) * payloadMult);
        const payload = ips * 60 * minutesIncome;
        const cost = payload * 0.4 * costFactor;
        deals.push({
          id: `cash_drop_${idSuffix}`,
          type, rarity, emoji: '💵', name: 'Cash Drop',
          description: `Receive ${minutesIncome} minutes of income instantly.`,
          cost: Math.max(1_000, cost), repCost: 0, payload,
        });
        break;
      }
      case 'stock_dump': {
        const stockIds = Object.keys(stockPrices);
        const sIdx = Math.floor(r1 * stockIds.length);
        const stockId = stockIds[sIdx] || 'BIZX';
        const sp = stockPrices[stockId]?.price ?? 100;
        const shares = Math.max(1, Math.round((10 + r2 * 40) * payloadMult));
        const normalCost = shares * sp * 1.02;
        const discount = Math.min(0.75, 0.45 + r1 * 0.15 + (rarity === 'legendary' ? 0.12 : rarity === 'rare' ? 0.05 : 0));
        deals.push({
          id: `stock_dump_${idSuffix}`,
          type, rarity, emoji: '📉', name: 'Insider Block Trade',
          description: `${shares} shares at ${Math.round((1 - discount) * 100)}% of market price.`,
          cost: normalCost * (1 - discount),
          repCost: 8,
          payload: shares,
          stockId,
        });
        break;
      }
      case 'rep_boost': {
        const boost = Math.min(40, Math.round((10 + Math.floor(r1 * 15)) * payloadMult));
        const cost = money * (0.01 + r2 * 0.02) * costFactor;
        deals.push({
          id: `rep_boost_${idSuffix}`,
          type, rarity, emoji: '🌟', name: 'PR Whitewash',
          description: `Scrub your record. Gain +${boost} reputation instantly.`,
          cost: Math.max(5_000, cost), repCost: 0, payload: boost,
        });
        break;
      }
      case 'research_skip': {
        const cost = ips * 120 * costFactor;
        deals.push({
          id: `research_skip_${idSuffix}`,
          type, rarity, emoji: '⚗️', name: 'Stolen Research',
          description: 'Complete your current research project immediately.',
          cost: Math.max(10_000, cost), repCost: 12, payload: 1,
        });
        break;
      }
      case 'property_discount': {
        const discount = Math.min(55, 20 + Math.floor(r1 * 20) + (rarity === 'legendary' ? 18 : rarity === 'rare' ? 8 : 0));
        const cost = ips * 180 * costFactor;
        deals.push({
          id: `property_discount_${idSuffix}`,
          type, rarity, emoji: '🏷️', name: 'Off-Market Deal',
          description: `Your NEXT property purchase is ${discount}% cheaper.`,
          cost: Math.max(5_000, cost), repCost: 5, payload: discount / 100,
        });
        break;
      }
      case 'income_surge': {
        const minutes = Math.round((3 + Math.floor(r1 * 7)) * (rarity === 'legendary' ? 1.8 : rarity === 'rare' ? 1.4 : 1));
        const mult    = Math.min(5, 2 + Math.floor(r2 * 3) + (rarity === 'legendary' ? 1 : 0));
        const cost = ips * 60 * minutes * 0.6 * costFactor;
        deals.push({
          id: `income_surge_${idSuffix}`,
          type, rarity, emoji: '⚡', name: 'Market Manipulation',
          description: `${mult}× income for ${minutes} minutes.`,
          cost: Math.max(10_000, cost), repCost: 10,
          payload: (mult << 16) | minutes, // pack mult + minutes
        });
        break;
      }
    }
  }
  return deals;
}
