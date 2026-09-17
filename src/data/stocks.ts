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
  { id: 'BIZX', name: 'BizCorp',       ticker: 'BIZX', sector: 'Business',    emoji: '🏢', basePrice: 1500,    volatility: 0.05, dividendPct: 0.0015, color: '#00D97E' },
  { id: 'REAI', name: 'RealCo',        ticker: 'REAI', sector: 'Real Estate', emoji: '🏗️', basePrice: 4000,   volatility: 0.03, dividendPct: 0.0020, color: '#3DC8FF' },
  { id: 'FINX', name: 'FinBank',       ticker: 'FINX', sector: 'Finance',     emoji: '🏛', basePrice: 7500,   volatility: 0.04, dividendPct: 0.0030, color: '#FFD700' },
  { id: 'LUXE', name: 'LuxuryGroup',   ticker: 'LUXE', sector: 'Consumer',    emoji: '🛍', basePrice: 12000,  volatility: 0.09, dividendPct: 0.0015, color: '#FF4DB8' },
  { id: 'MEGA', name: 'MegaCorp',      ticker: 'MEGA', sector: 'Industrial',  emoji: '🏭', basePrice: 25000,  volatility: 0.07, dividendPct: 0.0025, color: '#FFAA33' },
  { id: 'TECH', name: 'TechVenture',   ticker: 'TECH', sector: 'Technology',  emoji: '💻', basePrice: 50000,  volatility: 0.13, dividendPct: 0.0012, color: '#00D4FF' },
  { id: 'GOLD', name: 'GoldMine Co',   ticker: 'GOLD', sector: 'Mining',      emoji: '⛏️', basePrice: 15000,  volatility: 0.10, dividendPct: 0.0025, color: '#FFD700' },
  { id: 'SKYH', name: 'SkyHigh Air',   ticker: 'SKYH', sector: 'Aviation',    emoji: '✈️', basePrice: 22500,  volatility: 0.11, dividendPct: 0.0015, color: '#00E5C4' },
  { id: 'STRS', name: 'StarSpace',     ticker: 'STRS', sector: 'Aerospace',   emoji: '🚀', basePrice: 100000, volatility: 0.14, dividendPct: 0.0010, color: '#A78BFA' },
  { id: 'XBIT', name: 'CryptoBit',     ticker: 'XBIT', sector: 'Crypto',      emoji: '🪙', basePrice: 2500,   volatility: 0.15, dividendPct: 0.0005, color: '#F97316' },
];

export interface StockShortPosition {
  stockId: string;
  shares: number;
  entryPrice: number;
  collateral: number;          // Cash locked in margin escrow (50% of position value at open)
  borrowFeePaid: number;       // 2% borrow fee paid on open
  openedAt: number;
  marginCallWarning: boolean;  // True if price moved > 40% against position
}

export interface StockWhisper {
  id: string;
  ticker: string;
  headline: string;
  sentiment: 'bullish' | 'bearish';
  driftBias: number;            // -0.04 to +0.04 bias
  expiresAt: number;
  source: string;
}

export interface StockTradeWindow {
  buyWindowStart: number;   // timestamp (ms) when 60s buy window started
  boughtInWindow: number;   // shares bought in the current 60s window
  sellWindowStart: number;  // timestamp (ms) when 60s sell window started
  soldInWindow: number;     // shares sold in the current 60s window
}

export const WHISPER_CATALOG: Omit<StockWhisper, 'id' | 'expiresAt'>[] = [
  { ticker: 'TECH', headline: 'Next-Gen AI architecture patent filed; institutional desks accumulating', sentiment: 'bullish', driftBias: 0.035, source: 'Silicon Wire' },
  { ticker: 'TECH', headline: 'Microchip fabrication bottleneck delays flagship enterprise shipments', sentiment: 'bearish', driftBias: -0.035, source: 'Semiconductor Daily' },
  { ticker: 'FINX', headline: 'Offshore wealth fiduciary expansion clears international regulatory hurdles', sentiment: 'bullish', driftBias: 0.030, source: 'Wall St Journal' },
  { ticker: 'FINX', headline: 'Senate Banking Sub-Committee opens inquest into leveraged commercial loan books', sentiment: 'bearish', driftBias: -0.030, source: 'Capitol Hill Leak' },
  { ticker: 'MEGA', headline: 'Infrastructure mega-concession contract awarded for heavy structural steel', sentiment: 'bullish', driftBias: 0.030, source: 'Industrial Insider' },
  { ticker: 'MEGA', headline: 'Smelting plant equipment overhaul forces temporary production curtailment', sentiment: 'bearish', driftBias: -0.025, source: 'Metals Weekly' },
  { ticker: 'GOLD', headline: 'Sovereign central banks accelerate bullion reserve purchases amidst inflation', sentiment: 'bullish', driftBias: 0.040, source: 'Precious Metals Bulletin' },
  { ticker: 'GOLD', headline: 'Strengthening dollar index dampens institutional commodities demand', sentiment: 'bearish', driftBias: -0.025, source: 'Commodities Desk' },
  { ticker: 'LUXE', headline: 'Ultra-wealth luxury auction demand shatters European vintage records', sentiment: 'bullish', driftBias: 0.030, source: 'Geneva Luxury Times' },
  { ticker: 'LUXE', headline: 'Supply chain audit detects gray-market distribution flaws in flagship boutiques', sentiment: 'bearish', driftBias: -0.025, source: 'Retail Watch' },
  { ticker: 'SKYH', headline: 'International jet fuel prices drop, widening airline operating margins', sentiment: 'bullish', driftBias: 0.030, source: 'Aviation Herald' },
  { ticker: 'SKYH', headline: 'Air traffic controller labor dispute triggers widespread flight groundings', sentiment: 'bearish', driftBias: -0.030, source: 'Aero Brief' },
  { ticker: 'STRS', headline: 'Deep-space telecommunications orbital payload deployment successful', sentiment: 'bullish', driftBias: 0.040, source: 'Orbital Gazette' },
  { ticker: 'STRS', headline: 'Booster recovery test aborts prematurely; mission manifest delayed 90 days', sentiment: 'bearish', driftBias: -0.035, source: 'Space Defense Wire' },
  { ticker: 'XBIT', headline: 'Whale syndicate moves 10,000 cold wallet assets into private fiduciary custody', sentiment: 'bullish', driftBias: 0.045, source: 'On-Chain Ledger' },
  { ticker: 'XBIT', headline: 'Global regulatory taskforce drafts strict cross-border crypto reserve mandates', sentiment: 'bearish', driftBias: -0.045, source: 'FinTech Pulse' },
];

// Next price from current using volatility-based random walk + mean reversion + macro/whisper drift
export function nextStockPrice(
  current: number,
  base: number,
  vol: number,
  driftBias: number = 0,
  safeHavenBonus: number = 1.0,
  isGoldStock: boolean = false
): number {
  let extraDrift = driftBias;
  // If Gold stock and safeHavenBonus > 1 (e.g. recession), apply safe-haven flight surge
  if (isGoldStock && safeHavenBonus > 1.0) {
    extraDrift += (safeHavenBonus - 1.0) * 0.03;
  }

  const drift = (Math.random() - 0.5) * 2 * vol + extraDrift;
  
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
