export type RiskLevel = 'low' | 'medium' | 'high' | 'extreme';

/**
 * ⚠️ A UNION, not a bare `string`.
 *
 * FinanceScreen keys its `VENTURE_GLYPH` off this, and a free string means a
 * new sector silently falls through to whatever the fallback happens to be —
 * the exact failure `SECTOR_GLYPH` and `CONTRABAND_GLYPH` were tightened to
 * stop. Adding a sector is now a compile error until it has a mark.
 *
 * The `emoji` field went with it. It was rendered through `EmojiIcon`, which
 * resolves an emoji to a `theme/icons` key — and most of those keys are
 * `createImageGameIcon` BITMAPS, drawn at 2.4× the requested size in their own
 * baked-in palettes. A list of ten ventures rendered as ten unrelated pictures
 * at ten effective sizes, spilling out of the 42px slots holding them.
 */
export type VentureSector =
  | 'Food & Bev' | 'Tech' | 'Energy' | 'Healthcare'
  | 'Finance' | 'Automotive' | 'Aerospace' | 'Deep Tech';

export interface VentureDef {
  id: string;
  name: string;
  sector: VentureSector;
  image?: any;
  description: string;
  minInvest: number;
  maxInvest: number;
  durationHours: number;
  successPct: number;
  minReturn: number;
  maxReturn: number;
  riskLevel: RiskLevel;
  color: string;
}

export const VENTURE_IMAGES: Record<string, any> = {
  ai_platform: require('../../assets/images/ventures/venture_ai_corp.jpeg'),
  biotech:     require('../../assets/images/ventures/venture_biotech.jpeg'),
};

export interface ActiveVenture {
  instanceId: string;
  ventureId: string;
  investedAt: number;
  amount: number;
}

export const VENTURE_CATALOG: VentureDef[] = [
  {
    id: 'food_truck',   name: 'Food Truck Fleet', sector: 'Food & Bev',
    description: 'Mobile food fleet in urban centers.',
    minInvest: 10_000,         maxInvest: 100_000,
    durationHours: 0.25,       successPct: 0.80,
    minReturn: 1.4,            maxReturn: 2.2,
    riskLevel: 'low',          color: '#FF6B35',
  },
  {
    id: 'app_startup',  name: 'Mobile App Startup', sector: 'Tech',
    description: 'Consumer app targeting Gen Z.',
    minInvest: 50_000,         maxInvest: 500_000,
    durationHours: 0.5,        successPct: 0.60,
    minReturn: 2.0,            maxReturn: 5.0,
    riskLevel: 'medium',       color: '#6C63FF',
  },
  {
    id: 'solar_farm',   name: 'Solar Farm Project', sector: 'Energy',
    description: 'Renewable energy infrastructure in emerging markets.',
    minInvest: 500_000,        maxInvest: 5_000_000,
    durationHours: 1,          successPct: 0.72,
    minReturn: 1.8,            maxReturn: 3.5,
    riskLevel: 'low',          color: '#FFD700',
  },
  {
    id: 'biotech',      name: 'Biotech Lab', sector: 'Healthcare',
    image: VENTURE_IMAGES.biotech,
    description: 'Gene therapy research — breakthrough or bust.',
    minInvest: 200_000,        maxInvest: 2_000_000,
    durationHours: 1,          successPct: 0.45,
    minReturn: 3.0,            maxReturn: 9.0,
    riskLevel: 'high',         color: '#00D4AA',
  },
  {
    id: 'crypto_fund',  name: 'Crypto Hedge Fund', sector: 'Finance',
    description: 'Algorithmic crypto trading. Volatile but potentially massive.',
    minInvest: 1_000_000,      maxInvest: 10_000_000,
    durationHours: 0.5,        successPct: 0.38,
    minReturn: 2.0,            maxReturn: 15.0,
    riskLevel: 'extreme',      color: '#F97316',
  },
  {
    id: 'ev_company',   name: 'EV Manufacturer', sector: 'Automotive',
    description: 'Electric vehicle startup racing to capture market share.',
    minInvest: 10_000_000,     maxInvest: 100_000_000,
    durationHours: 2,          successPct: 0.52,
    minReturn: 3.0,            maxReturn: 10.0,
    riskLevel: 'high',         color: '#34D399',
  },
  {
    id: 'ai_platform',  name: 'AI Platform', sector: 'Tech',
    image: VENTURE_IMAGES.ai_platform,
    description: 'Enterprise AI SaaS — could be the next trillion-dollar company.',
    minInvest: 50_000_000,     maxInvest: 500_000_000,
    durationHours: 3,          successPct: 0.55,
    minReturn: 2.5,            maxReturn: 8.0,
    riskLevel: 'high',         color: '#6C63FF',
  },
  {
    id: 'space_mining', name: 'Asteroid Mining', sector: 'Aerospace',
    description: 'Mine rare minerals from near-Earth asteroids.',
    minInvest: 100_000_000,    maxInvest: 1_000_000_000,
    durationHours: 6,          successPct: 0.30,
    minReturn: 5.0,            maxReturn: 25.0,
    riskLevel: 'extreme',      color: '#A78BFA',
  },
  {
    id: 'pharma',       name: 'Pharma Patent Play', sector: 'Healthcare',
    description: 'Acquire and monetize pharmaceutical patents globally.',
    minInvest: 500_000_000,    maxInvest: 5_000_000_000,
    durationHours: 4,          successPct: 0.62,
    minReturn: 2.0,            maxReturn: 5.0,
    riskLevel: 'medium',       color: '#FF4757',
  },
  {
    id: 'quantum_tech', name: 'Quantum Computing', sector: 'Deep Tech',
    description: 'Quantum supremacy race. Winner takes the future.',
    minInvest: 1_000_000_000, maxInvest: 20_000_000_000,
    durationHours: 12,         successPct: 0.22,
    minReturn: 10.0,           maxReturn: 60.0,
    riskLevel: 'extreme',      color: '#38BDF8',
  },
];

export const RISK_COLOR: Record<RiskLevel, string> = {
  low:     '#00C896',
  medium:  '#FFA502',
  high:    '#FF6B35',
  extreme: '#FF4757',
};
