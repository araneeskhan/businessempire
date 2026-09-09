export interface StockDef {
  id: string;
  name: string;
  ticker: string;
  sector: string;
  emoji: string;
  basePrice: number;
  volatility: number;      // 0–0.5: how wild price swings are
  dividendPct: number;     // % of held value paid per minute as passive income
  color: string;
}

export const STOCK_CATALOG: StockDef[] = [
  { id: 'BIZX', name: 'BizCorp',       ticker: 'BIZX', sector: 'Business',    emoji: '🏛️', basePrice: 50,    volatility: 0.05, dividendPct: 0.00015, color: '#00D97E' },
  { id: 'REAI', name: 'RealCo',        ticker: 'REAI', sector: 'Real Estate', emoji: '🏘️', basePrice: 120,   volatility: 0.03, dividendPct: 0.00020, color: '#3DC8FF' },
  { id: 'FINX', name: 'FinBank',       ticker: 'FINX', sector: 'Finance',     emoji: '🏦', basePrice: 200,   volatility: 0.04, dividendPct: 0.00025, color: '#FFD700' },
  { id: 'LUXE', name: 'LuxuryGroup',   ticker: 'LUXE', sector: 'Consumer',    emoji: '💎', basePrice: 350,   volatility: 0.09, dividendPct: 0.00012, color: '#FF4DB8' },
  { id: 'MEGA', name: 'MegaCorp',      ticker: 'MEGA', sector: 'Industrial',  emoji: '🏭', basePrice: 800,   volatility: 0.07, dividendPct: 0.00018, color: '#FFAA33' },
  { id: 'TECH', name: 'TechVenture',   ticker: 'TECH', sector: 'Technology',  emoji: '💻', basePrice: 1500,  volatility: 0.13, dividendPct: 0.00010, color: '#00D4FF' },
  { id: 'GOLD', name: 'GoldMine Co',   ticker: 'GOLD', sector: 'Mining',      emoji: '⛏️', basePrice: 450,   volatility: 0.10, dividendPct: 0.00020, color: '#FFD700' },
  { id: 'SKYH', name: 'SkyHigh Air',   ticker: 'SKYH', sector: 'Aviation',    emoji: '✈️', basePrice: 600,   volatility: 0.11, dividendPct: 0.00012, color: '#00E5C4' },
  { id: 'STRS', name: 'StarSpace',     ticker: 'STRS', sector: 'Aerospace',   emoji: '🚀', basePrice: 2500,  volatility: 0.14, dividendPct: 0.00010, color: '#A78BFA' },
  { id: 'XBIT', name: 'CryptoBit',     ticker: 'XBIT', sector: 'Crypto',      emoji: '₿',  basePrice: 80,    volatility: 0.15, dividendPct: 0.00005, color: '#F97316' },
];

// Next price from current using volatility-based random walk + mean reversion
export function nextStockPrice(current: number, base: number, vol: number): number {
  const drift = (Math.random() - 0.5) * 2 * vol;
  
  // Stronger reversion (0.06) so high-vol stocks don't drift to infinity
  const revert  = 0.06 * ((base - current) / base);
  const raw     = current * (1 + drift + revert);
  // Floor at 10% of base, ceiling at 10× base
  return Math.min(Math.max(base * 0.10, raw), base * 10);
}

// Market-event sector multipliers
export const SECTOR_EVENT_MAP: Record<string, string> = {
  apartment:     'Real Estate',
  office:        'Business',
  mall:          'Consumer',
  skyscraper:    'Industrial',
  hotel:         'Consumer',
  casino:        'Business',
  airport:       'Aviation',
  space_station: 'Aerospace',
};
