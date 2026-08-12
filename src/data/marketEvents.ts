import type { PropertyTier } from './properties';

export interface MarketEventDef {
  id: string;
  name: string;
  description: string;
  emoji: string;
  multiplier: number;
  targetTier: PropertyTier | 'all';
  isPositive: boolean;
  durationMs: number;
}

export interface ActiveMarketEvent {
  def: MarketEventDef;
  expiresAt: number;
}

export const MARKET_EVENTS: MarketEventDef[] = [
  { id: 'housing_boom',    name: 'Housing Boom!',      description: 'Apartments earn 2x',    emoji: '📈', multiplier: 2.0, targetTier: 'apartment', isPositive: true,  durationMs: 45_000 },
  { id: 'tech_surge',      name: 'Tech Surge!',        description: 'Offices earn 2.5x',     emoji: '💻', multiplier: 2.5, targetTier: 'office',    isPositive: true,  durationMs: 40_000 },
  { id: 'consumer_frenzy', name: 'Consumer Frenzy!',   description: 'Malls earn 3x',         emoji: '🛍️', multiplier: 3.0, targetTier: 'mall',      isPositive: true,  durationMs: 35_000 },
  { id: 'tourism_boom',    name: 'Tourism Boom!',      description: 'Hotels earn 2x',        emoji: '🌴', multiplier: 2.0, targetTier: 'hotel',     isPositive: true,  durationMs: 45_000 },
  { id: 'golden_age',      name: 'Golden Age!',        description: 'All properties 1.5x',   emoji: '✨', multiplier: 1.5, targetTier: 'all',       isPositive: true,  durationMs: 60_000 },
  { id: 'economic_boom',   name: 'Economic Boom!',     description: 'All properties 2x',     emoji: '🚀', multiplier: 2.0, targetTier: 'all',       isPositive: true,  durationMs: 30_000 },
  { id: 'recession',       name: 'Market Recession',   description: 'All income −70%',       emoji: '📉', multiplier: 0.3, targetTier: 'all',       isPositive: false, durationMs: 45_000 },
  { id: 'govt_tax',        name: 'Government Audit',   description: 'Office income −60%',    emoji: '🏛️', multiplier: 0.4, targetTier: 'office',    isPositive: false, durationMs: 35_000 },
  { id: 'mall_fire',       name: 'Mall Incident',      description: 'Mall income −80%',      emoji: '🚨', multiplier: 0.2, targetTier: 'mall',      isPositive: false, durationMs: 30_000 },
];
