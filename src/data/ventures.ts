export type RiskLevel = 'low' | 'medium' | 'high' | 'extreme';

export interface VentureDef {
  id: string;
  name: string;
  emoji: string;
  sector: string;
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

export interface ActiveVenture {
  instanceId: string;
  ventureId: string;
  investedAt: number;
  amount: number;
}

export const VENTURE_CATALOG: VentureDef[] = [
  {
    id: 'food_truck',   name: 'Food Truck Fleet',     emoji: '🚚', sector: 'Food & Bev',
    description: 'Mobile food fleet in urban centers.',
    minInvest: 10_000,         maxInvest: 100_000,
    durationHours: 0.25,       successPct: 0.80,
    minReturn: 1.4,            maxReturn: 2.2,
    riskLevel: 'low',          color: '#FF6B35',
  },
  {
    id: 'app_startup',  name: 'Mobile App Startup',   emoji: '📱', sector: 'Tech',
    description: 'Consumer app targeting Gen Z.',
    minInvest: 50_000,         maxInvest: 500_000,
    durationHours: 0.5,        successPct: 0.60,
    minReturn: 2.0,            maxReturn: 5.0,
    riskLevel: 'medium',       color: '#6C63FF',
  },
  {
    id: 'solar_farm',   name: 'Solar Farm Project',   emoji: '☀️', sector: 'Energy',
    description: 'Renewable energy infrastructure in emerging markets.',
    minInvest: 500_000,        maxInvest: 5_000_000,
    durationHours: 1,          successPct: 0.72,
    minReturn: 1.8,            maxReturn: 3.5,
    riskLevel: 'low',          color: '#FFD700',
  },
  {
    id: 'biotech',      name: 'Biotech Lab',           emoji: '🧬', sector: 'Healthcare',
    description: 'Gene therapy research — breakthrough or bust.',
    minInvest: 200_000,        maxInvest: 2_000_000,
    durationHours: 1,          successPct: 0.45,
    minReturn: 3.0,            maxReturn: 9.0,
    riskLevel: 'high',         color: '#00D4AA',
  },
  {
    id: 'crypto_fund',  name: 'Crypto Hedge Fund',    emoji: '₿',  sector: 'Finance',
    description: 'Algorithmic crypto trading. Volatile but potentially massive.',
    minInvest: 1_000_000,      maxInvest: 10_000_000,
    durationHours: 0.5,        successPct: 0.38,
    minReturn: 2.0,            maxReturn: 15.0,
    riskLevel: 'extreme',      color: '#F97316',
  },
  {
    id: 'ev_company',   name: 'EV Manufacturer',      emoji: '⚡', sector: 'Automotive',
    description: 'Electric vehicle startup racing to capture market share.',
    minInvest: 10_000_000,     maxInvest: 100_000_000,
    durationHours: 2,          successPct: 0.52,
    minReturn: 3.0,            maxReturn: 10.0,
    riskLevel: 'high',         color: '#34D399',
  },
  {
    id: 'ai_platform',  name: 'AI Platform',          emoji: '🤖', sector: 'Tech',
    description: 'Enterprise AI SaaS — could be the next trillion-dollar company.',
    minInvest: 50_000_000,     maxInvest: 500_000_000,
    durationHours: 3,          successPct: 0.55,
    minReturn: 2.5,            maxReturn: 8.0,
    riskLevel: 'high',         color: '#6C63FF',
  },
  {
    id: 'space_mining', name: 'Asteroid Mining',      emoji: '🪨', sector: 'Aerospace',
    description: 'Mine rare minerals from near-Earth asteroids.',
    minInvest: 100_000_000,    maxInvest: 1_000_000_000,
    durationHours: 6,          successPct: 0.30,
    minReturn: 5.0,            maxReturn: 25.0,
    riskLevel: 'extreme',      color: '#A78BFA',
  },
  {
    id: 'pharma',       name: 'Pharma Patent Play',   emoji: '💊', sector: 'Healthcare',
    description: 'Acquire and monetize pharmaceutical patents globally.',
    minInvest: 500_000_000,    maxInvest: 5_000_000_000,
    durationHours: 4,          successPct: 0.62,
    minReturn: 2.0,            maxReturn: 5.0,
    riskLevel: 'medium',       color: '#FF4757',
  },
  {
    id: 'quantum_tech', name: 'Quantum Computing',    emoji: '⚛️', sector: 'Deep Tech',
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
