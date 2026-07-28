import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SUB_BUSINESS_CATALOG } from '../data/subBusinesses';
import { SYNERGIES } from '../data/synergies';
import { LOAN_TIERS, ActiveLoan } from '../data/loans';
import { ALL_GOALS, getActiveGoals, getGoalProgress, getDailyReward, GoalDef } from '../data/goals';
import { STOCK_CATALOG, nextStockPrice } from '../data/stocks';
import { CONTRACT_CATALOG, ActiveContract, getAvailableContracts, getContractProgress } from '../data/contracts';
import { ADVISOR_CATALOG, AdvisorDef } from '../data/advisors';
import { RESEARCH_CATALOG, ResearchDef, EconomicPhase, ECONOMIC_PHASES } from '../data/research';
import { REGION_CATALOG, RegionDef } from '../data/regions';
import { OPERATION_CATALOG, OperationDef } from '../data/operations';
import { PRESTIGE_UPGRADES, PrestigeUpgradeDef } from '../data/prestigeUpgrades';
import { VENTURE_CATALOG, ActiveVenture } from '../data/ventures';
import { BlackMarketDeal, generateBlackMarketDeals, DEAL_REFRESH_SEC } from '../data/blackMarket';
import { CONTRABAND_CATALOG, ContrabandDef, nextContrabandPrice } from '../data/contraband';
import { TERRITORY_CATALOG, TerritoryDef } from '../data/territories';
import { CRIME_CATALOG, CrimeDef, calcSuccessRate, CrimeTier } from '../data/crimes';
import { FLEET_CATALOG, ROUTE_CATALOG, TRANSPORT_DRIVERS, TRANSPORT_UPGRADES, DEMAND_EVENTS, FLEET_SUB_UPGRADES, calcFleetCost, calcFleetIncome } from '../data/transportation';
import { CRIME_ITEMS, CRAFTED_ITEMS, CONSUMABLES, getItemById, ConsumableDef } from '../data/crimeItems';
import { CREW_CATALOG, CrewMemberDef } from '../data/crewMembers';
import { TRAINING_CATALOG, TrainingCourse } from '../data/crimeTraining';
import { CORRUPT_OFFICIALS, CorruptOfficialDef } from '../data/corruptOfficials';
import { PowerCardDef, drawRandomCard, CARD_DRAW_INTERVAL_SEC } from '../data/powerCards';
import { FRONT_CATALOG, getTaxRate, getVaultInterestRate } from '../data/frontBusinesses';
import { CeoEventDef, drawCeoEvent, CEO_EVENTS, CEO_EVENT_MIN_INTERVAL_SEC, CEO_EVENT_FIRE_CHANCE } from '../data/ceoEvents';
import { ActiveAuction, generateAuction, AUCTION_COOLDOWN_MS } from '../data/auctions';
import { SAVE_VERSION, migrateSave, normalizeSaveFields } from './saveMigration';
import { Decimal, D, toNumberSafe } from '../lib/num';
import { track } from '../lib/analytics';
import {
  ChallengeDef, ActiveChallenge, CHALLENGE_POOL,
  generateDailyChallenges, getDayString,
} from '../data/challenges';
export { CHALLENGE_POOL } from '../data/challenges';
export type { ChallengeDef, ActiveChallenge } from '../data/challenges';
export { VENTURE_CATALOG } from '../data/ventures';
export type { VentureDef, ActiveVenture } from '../data/ventures';
export { RIVAL_CATALOG, getRivalNW } from '../data/rivals';
export type { RivalDef } from '../data/rivals';
export type { BlackMarketDeal, DealRarity } from '../data/blackMarket';
export { DEAL_REFRESH_SEC, DEAL_RARITY_COLOR, DEAL_RARITY_LABEL } from '../data/blackMarket';
export type { PowerCardDef } from '../data/powerCards';
export { POWER_CARDS, RARITY_COLOR, RARITY_GLOW, CARD_DRAW_INTERVAL_SEC } from '../data/powerCards';
export type { CeoEventDef } from '../data/ceoEvents';
export { CEO_EVENTS } from '../data/ceoEvents';
export type { ActiveAuction } from '../data/auctions';
export { AUCTION_COOLDOWN_MS, AUCTION_DURATION_MS } from '../data/auctions';
export type { AdvisorDef } from '../data/advisors';
export type { ResearchDef, EconomicPhase } from '../data/research';
export { ADVISOR_CATALOG } from '../data/advisors';
export { RESEARCH_CATALOG, ECONOMIC_PHASES } from '../data/research';
export { REGION_CATALOG } from '../data/regions';
export type { RegionDef } from '../data/regions';
export { OPERATION_CATALOG } from '../data/operations';
export type { OperationDef } from '../data/operations';
export { PRESTIGE_UPGRADES } from '../data/prestigeUpgrades';
export type { PrestigeUpgradeDef } from '../data/prestigeUpgrades';
export type { SubBusinessDef } from '../data/subBusinesses';
export { CONTRABAND_CATALOG, nextContrabandPrice } from '../data/contraband';
export type { ContrabandDef, RiskLevel } from '../data/contraband';
export { TERRITORY_CATALOG } from '../data/territories';
export type { TerritoryDef } from '../data/territories';
export { CRIME_CATALOG, calcSuccessRate, TIER_COLOR, TIER_LABEL } from '../data/crimes';
export type { CrimeDef, CrimeTier } from '../data/crimes';
export { CRIME_ITEMS, CRAFTED_ITEMS, CONSUMABLES, getItemById, RARITY_COLOR as ITEM_RARITY_COLOR, RARITY_GLOW as ITEM_RARITY_GLOW } from '../data/crimeItems';
export type { CrimeItem, CraftedItem, ConsumableDef, ItemRarity } from '../data/crimeItems';
export { CREW_CATALOG, ROLE_COLOR, ROLE_EMOJI } from '../data/crewMembers';
export type { CrewMemberDef, CrewRole } from '../data/crewMembers';
export { TRAINING_CATALOG, STAT_COLOR, STAT_EMOJI } from '../data/crimeTraining';
export type { TrainingCourse, TrainStat } from '../data/crimeTraining';
export { CORRUPT_OFFICIALS } from '../data/corruptOfficials';
export type { CorruptOfficialDef } from '../data/corruptOfficials';
export { SUB_BUSINESS_CATALOG, getSubsForProperty, getSubBusinessStars } from '../data/subBusinesses';
export { SYNERGIES } from '../data/synergies';
export { LOAN_TIERS } from '../data/loans';
export type { ActiveLoan } from '../data/loans';
export { ALL_GOALS, getActiveGoals, getGoalProgress, getDailyReward } from '../data/goals';
export type { GoalDef } from '../data/goals';
export { STOCK_CATALOG } from '../data/stocks';
export { CONTRACT_CATALOG, getAvailableContracts, getContractProgress } from '../data/contracts';
export type { ActiveContract } from '../data/contracts';

export function getPlayerLevel(xp: number): number {
  return Math.floor(xp / 500) + 1;
}

// Bail/lawyer costs scale with the crime committed + wanted level.
// Tier base rates (multiplied against crime's cashMax):
//   petty=0.5×  street=2×  organized=8×  elite=25×
// Wanted level adds +40% per level. Judge discount applies on top.
const TIER_BAIL_RATE: Record<string, number> = {
  petty: 0.5, street: 2, organized: 8, elite: 25,
};

export function calcBailCost(crimeId: string, wantedLevel: number, hasJudge: boolean): number {
  const def = CRIME_CATALOG.find(c => c.id === crimeId);
  const base = def ? def.cashMax * (TIER_BAIL_RATE[def.tier] ?? 2) : 5_000;
  const wantedMult = 1 + wantedLevel * 0.4;
  const judgeMult  = hasJudge ? 0.45 : 1;
  return Math.max(500, Math.round(base * wantedMult * judgeMult));
}

export function calcLawyerCost(crimeId: string, wantedLevel: number, hasJudge: boolean): number {
  // Lawyer costs 2.5× bail — instant release, premium price
  const def = CRIME_CATALOG.find(c => c.id === crimeId);
  const base = def ? def.cashMax * (TIER_BAIL_RATE[def.tier] ?? 2) * 2.5 : 12_500;
  const wantedMult = 1 + wantedLevel * 0.4;
  const judgeMult  = hasJudge ? 0.30 : 1;
  return Math.max(1_000, Math.round(base * wantedMult * judgeMult));
}

export interface OwnedSubBusiness {
  id: string;
  level: number;
  nextUpgradeCost: number;
}

export type PropertyTier =
  | 'apartment' | 'office' | 'mall' | 'skyscraper'
  | 'hotel' | 'casino' | 'airport' | 'space_station'
  | 'megayacht' | 'private_island' | 'oil_empire' | 'tech_megacorp';

export interface PropertyDef {
  id: string;
  name: string;
  tier: PropertyTier;
  emoji: string;
  image?: any;
  cost: number;
  baseIncome: number;
  managerCost: number;
  color: string;
}

export interface OwnedProperty {
  id: string;
  count: number;
  upgradeLevel: number;
  hasManager: boolean;
  upgradeCost: number;
  nextCost: number; // escalates +45% per purchase
}

// Milestone thresholds and their income multipliers (like AdVenture Capitalist)
const PROPERTY_MILESTONES = [10, 25, 50, 100, 200, 300, 400] as const;
const MILESTONE_MULTS      = [2,  4,  8,  16,  32,  64,  128] as const;
export function getMilestoneMultiplier(count: number): number {
  let mult = 1;
  for (let i = 0; i < PROPERTY_MILESTONES.length; i++) {
    if (count >= PROPERTY_MILESTONES[i]) mult = MILESTONE_MULTS[i];
    else break;
  }
  return mult;
}
export function nextMilestone(count: number): number | null {
  return PROPERTY_MILESTONES.find(m => m > count) ?? null;
}

export interface GlobalUpgradeDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  multiplier: number;
}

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

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  emoji: string;
  reward: number;
}

// ─── Catalogs ─────────────────────────────────────────────────────────────────

export const PROPERTY_CATALOG: PropertyDef[] = [
  // ── Core Tiers (~12% income reduction; big-tier costs increased 2.5–3×) ────────
  { id: 'apartment',     name: 'Apartment',        tier: 'apartment',     emoji: '🏠', image: require('../../assets/images/properties/icon_apartment.jpg'),     cost: 100,                  baseIncome: 0.10,          managerCost: 20_000,               color: '#4CAF50' },
  { id: 'office',        name: 'Office Building',  tier: 'office',        emoji: '🏢', image: require('../../assets/images/properties/icon_office.jpg'),        cost: 1_000,                baseIncome: 1.0,           managerCost: 200_000,              color: '#2196F3' },
  { id: 'mall',          name: 'Shopping Mall',    tier: 'mall',          emoji: '🏬', image: require('../../assets/images/properties/icon_mall.jpg'),          cost: 10_000,               baseIncome: 10,            managerCost: 2_000_000,            color: '#9C27B0' },
  { id: 'skyscraper',    name: 'Skyscraper',       tier: 'skyscraper',    emoji: '🏙️', image: require('../../assets/images/properties/icon_skyscraper.jpg'),    cost: 100_000,              baseIncome: 85,            managerCost: 20_000_000,           color: '#FF9800' },
  { id: 'hotel',         name: 'Luxury Hotel',     tier: 'hotel',         emoji: '🏨', image: require('../../assets/images/properties/icon_hotel.jpg'),         cost: 1_000_000,            baseIncome: 750,           managerCost: 200_000_000,          color: '#F44336' },
  { id: 'casino',        name: 'Casino',           tier: 'casino',        emoji: '🎰', image: require('../../assets/images/properties/icon_casino.jpg'),        cost: 10_000_000,           baseIncome: 6_500,         managerCost: 2_000_000_000,        color: '#E91E63' },
  { id: 'airport',       name: 'Airport',          tier: 'airport',       emoji: '✈️', image: require('../../assets/images/properties/icon_airport.jpg'),       cost: 250_000_000,          baseIncome: 32_000,        managerCost: 20_000_000_000,       color: '#00BCD4' },
  { id: 'space_station', name: 'Space Station',    tier: 'space_station', emoji: '🚀', image: require('../../assets/images/properties/icon_space_station.jpg'), cost: 3_000_000_000,        baseIncome: 240_000,       managerCost: 200_000_000_000,      color: '#00D97E' },

  // ── Ultra-Premium Tiers (costs tripled, income ~40% lower than original) ────
  { id: 'megayacht',     name: 'Megayacht Fleet',  tier: 'megayacht',     emoji: '🛥️', image: require('../../assets/images/properties/icon_megayacht.jpg'),     cost: 30_000_000_000,       baseIncome: 2_000_000,     managerCost: 2_000_000_000_000,    color: '#38BDF8' },
  { id: 'private_island',name: 'Private Island',   tier: 'private_island',emoji: '🏝️', image: require('../../assets/images/properties/icon_private_island.jpg'),cost: 300_000_000_000,      baseIncome: 16_000_000,    managerCost: 20_000_000_000_000,   color: '#34D399' },
  { id: 'oil_empire',    name: 'Oil Empire',       tier: 'oil_empire',    emoji: '🛢️', image: require('../../assets/images/properties/icon_oil_empire.jpg'),    cost: 3_000_000_000_000,    baseIncome: 120_000_000,   managerCost: 200_000_000_000_000,  color: '#FBBF24' },
  { id: 'tech_megacorp', name: 'Tech Megacorp',    tier: 'tech_megacorp', emoji: '💡', image: require('../../assets/images/properties/icon_tech_megacorp.jpg'), cost: 30_000_000_000_000,   baseIncome: 800_000_000,   managerCost: 2_000_000_000_000_000,color: '#A78BFA' },
];

// Premium tier sets (reused in incomePerSecond and maintenanceCostPerSecond)
export const PREMIUM_MEGA_TIERS  = new Set<PropertyTier>(['megayacht','private_island','oil_empire','tech_megacorp']);
export const PREMIUM_HIGH_TIERS  = new Set<PropertyTier>(['airport','space_station']);

// Flat maintenance rate for premium tiers; count-based for everything else
const TIER_MAINTENANCE_RATE: Partial<Record<PropertyTier, number>> = {
  airport:        0.10,
  space_station:  0.15,
  megayacht:      0.18,
  private_island: 0.20,
  oil_empire:     0.22,
  tech_megacorp:  0.25,
};
export function getMaintenanceRate(tier: PropertyTier, count: number): number {
  const flat = TIER_MAINTENANCE_RATE[tier];
  if (flat !== undefined) return flat;
  if (count <= 10) return 0;
  if (count <= 20) return 0.05;
  if (count <= 50) return 0.08;
  return 0.10;
}

// Count-based price multiplier per purchase.
// tierIndex 0-3 = apartment→skyscraper (starter), 4-7 = hotel→space_station (mid), 8+ = ultra-premium.
// Within each tier: ≤10 owned = gentle slope, 11-20 = dramatic jump, >20 = steep climb.
export function getPriceMult(tierIndex: number, currentCount: number): number {
  // base multiplier by tier group
  let base: number;
  if (tierIndex <= 3)      base = 1.45;   // starter
  else if (tierIndex <= 7) base = 1.65;   // mid-tier (hotel → space station)
  else                     base = 1.80;   // ultra-premium

  // count-based surcharge
  if (currentCount >= 20) return base * 1.80;  // brutal past 20
  if (currentCount >= 10) return base * 1.35;  // dramatic at 11-20
  return base;
}

export const GLOBAL_UPGRADES: GlobalUpgradeDef[] = [
  { id: 'better_contracts',   name: 'Better Contracts',     description: '+3% all income',   cost: 5_000,         multiplier: 1.03 },
  { id: 'efficient_ops',      name: 'Efficient Operations', description: '+5% all income',   cost: 75_000,        multiplier: 1.05 },
  { id: 'advanced_analytics', name: 'Advanced Analytics',   description: '+7% all income',   cost: 1_000_000,     multiplier: 1.07 },
  { id: 'ai_management',      name: 'AI Management',        description: '+9% all income',   cost: 15_000_000,    multiplier: 1.09 },
  { id: 'monopoly_power',     name: 'Monopoly Power',       description: '+12% all income',  cost: 250_000_000,   multiplier: 1.12 },
  { id: 'quantum_finance',    name: 'Quantum Finance',      description: '+15% all income',  cost: 5_000_000_000, multiplier: 1.15 },
];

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

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  { id: 'first_purchase', name: 'First Steps',        description: 'Buy your first property',           emoji: '🏠', reward: 100 },
  { id: 'earn_1k',        name: 'Getting Started',    description: 'Earn $1K total',                    emoji: '💰', reward: 500 },
  { id: 'earn_100k',      name: 'Hustler',            description: 'Earn $100K total',                  emoji: '💵', reward: 5_000 },
  { id: 'earn_1m',        name: 'Millionaire',        description: 'Earn $1M total',                    emoji: '🤑', reward: 50_000 },
  { id: 'earn_1b',        name: 'Billionaire',        description: 'Earn $1B total',                    emoji: '💎', reward: 10_000_000 },
  { id: 'earn_1t',        name: 'Trillionaire',       description: 'Earn $1T total',                    emoji: '🌟', reward: 10_000_000_000 },
  { id: 'own_5',          name: 'Portfolio Builder',  description: 'Own 5 properties total',            emoji: '🏗️', reward: 1_000 },
  { id: 'own_25',         name: 'Property Mogul',     description: 'Own 25 properties total',           emoji: '🏘️', reward: 25_000 },
  { id: 'own_100',        name: 'Real Estate Empire', description: 'Own 100 properties total',          emoji: '🌆', reward: 500_000 },
  { id: 'hire_manager',   name: 'Delegator',          description: 'Hire your first manager',           emoji: '👔', reward: 2_000 },
  { id: 'upgrade_5',      name: 'Upgrade Addict',     description: 'Upgrade properties 5 times total',  emoji: '⬆️', reward: 5_000 },
  { id: 'buy_upgrade',    name: 'Investor',           description: 'Purchase a global upgrade',         emoji: '📊', reward: 10_000 },
  { id: 'prestige_1',     name: 'Fresh Start',        description: 'Prestige for the first time',       emoji: '⭐', reward: 0 },
  { id: 'space_station',  name: 'To The Stars',       description: 'Buy a Space Station',               emoji: '🛸', reward: 100_000_000 },
  { id: 'megayacht',      name: 'Nautical Tycoon',    description: 'Own a Megayacht Fleet',             emoji: '🛥️', reward: 5_000_000_000 },
  { id: 'private_island', name: 'Island Lord',        description: 'Own a Private Island',             emoji: '🏝️', reward: 50_000_000_000 },
  { id: 'oil_empire',     name: 'Black Gold Baron',   description: 'Own an Oil Empire',                emoji: '🛢️', reward: 500_000_000_000 },
  { id: 'tech_megacorp',  name: 'Singularity CEO',    description: 'Own a Tech Megacorp',              emoji: '💡', reward: 5_000_000_000_000 },
  { id: 'tap_100',        name: 'Tap Master',         description: 'Tap to earn 100 times',            emoji: '👆', reward: 1_000 },
];

// ─── Store ────────────────────────────────────────────────────────────────────

export interface GameState {
  saveVersion: number;
  analyticsConsent: boolean;  // gates both Sentry and analytics; default true; toggled from Settings
  // User preferences (persist through restarts)
  musicEnabled:    boolean;
  sfxEnabled:      boolean;
  hapticsEnabled:  boolean;
  reducedMotion:   boolean;
  avatarId:        string;
  // Tutorial / coachmark progress (0 = not started, 1–3 = step completed, 99 = all done)
  tutorialStep:    number;
  notificationsEnabled: boolean;
  money: Decimal;
  totalEarned: Decimal;
  ownedProperties: Record<string, OwnedProperty>;
  lastTickTime: number;
  purchasedUpgrades: string[];
  unlockedAchievements: string[];
  totalUpgradesDone: number;
  prestigeMultiplier: number;
  prestigeCount: number;
  marketEvent: ActiveMarketEvent | null;
  pendingAchievement: AchievementDef | null;
  ownedSubBusinesses: Record<string, OwnedSubBusiness>;
  xp: number;
  loans: ActiveLoan[];
  dailyStreak: number;
  lastDailyBonus: number;
  claimedGoalIds: string[];
  _hasHydrated: boolean;
  offlineEarnings: number | null;
  offlineSeconds: number | null;

  // Stock market
  stockPrices: Record<string, { price: number; history: number[] }>;
  stockHoldings: Record<string, number>;
  stockAvgCost: Record<string, number>;   // average cost per share for each held stock
  totalStockProfit: number;
  lastStockTick: number;
  lastDividendTick: number;

  // Enterprise mergers
  enterprises: string[];

  // Contracts
  activeContracts: ActiveContract[];
  completedContractIds: string[];

  // Advisors
  hiredAdvisors: string[];
  lastSalaryTick: number;

  // Research
  completedResearch: string[];                   // ever completed — used for prerequisites only
  activeResearch: { id: string; completesAt: number } | null;
  activeBoosts: Record<string, number>;          // researchId → expiresAt — boost effects gated here
  activeSynergies: Record<string, number>;       // synergyId → expiresAt — time-limited synergy boosts

  // Economic cycle
  economicPhase: EconomicPhase;
  economicPhaseEndsAt: number;

  // Reputation (0–100)
  reputation: number;

  // Global expansion
  unlockedRegions: string[];

  // Special operations
  activeOperations: { id: string; completesAt: number; payout: number }[];

  // Prestige upgrades
  prestigeTokens: number;
  purchasedPrestigeUpgrades: string[];

  // Venture capital
  activeVentures: ActiveVenture[];
  totalVentureProfit: number;
  completedVentureCount: number;
  gameStartTime: number;
  empireNamee: string;
  playerBio: string;

  // Black market
  blackMarketDeals: BlackMarketDeal[];
  blackMarketRefreshAt: number;
  blackMarketSeed: number;
  bmRerollCount: number;   // paid re-rolls this cycle — cost doubles each time, resets on natural refresh
  propertyDiscountPct: number;
  propertyDiscountExpiry: number;
  // Income surges — stored as an array so multiple sources stack by taking the MAX active mult.
  activeSurges: { mult: number; expiresAt: number }[];
  // Legacy fields kept for backwards-compat with persisted saves; derived from activeSurges at runtime.
  incomeSurgeMult: number;
  incomeSurgeExpiry: number;

  // Power Cards
  lastPowerCardTime: number;
  powerCardActiveSec: number; // active-play seconds accumulated toward next card
  drawnCard: PowerCardDef | null;

  // CEO Events
  activeCeoEvent: CeoEventDef | null;
  lastCeoEventTime: number;
  completedCeoEventIds: string[];

  // Auction House
  activeAuction: ActiveAuction | null;
  lastAuctionEnd: number;
  auctionWonCount: number;

  // ── Crime system ─────────────────────────────────────────────────────────────
  crimeStats: { strength: number; iq: number; agility: number; charisma: number };
  crimeEnergy: number;
  crimeMaxEnergy: number;
  lastEnergyRegen: number;
  dirtyMoney: number;
  totalDirtyEarned: number;
  wantedLevel: number;         // 0–5
  lastWantedDecay: number;
  infamy: number;
  bustUntil: number;           // timestamp; 0 = free
  lastBustedCrimeId: string;   // crime that caused the current/last bust
  activeTraining: { courseId: string; completesAt: number; injuryRisk: boolean } | null;
  crimeInventory: { itemId: string; qty: number }[];
  hiredCrew: string[];
  crimeProficiency: Record<string, number>;    // crimeId → 0–1 normalised xp
  policeIntel: Record<string, number>;         // crimeId → how many times they've seen you
  crimeTimeline: { crimeId: string; success: boolean; payout: number; failCost?: number; t: number; emoji: string }[];
  witnessWindow: number;                       // timestamp by which to deal with witnesses (0 = none)
  witnessCount: number;
  bribedOfficials: string[];
  totalCrimeEarnings: number;
  statBoostExpiry: { strength: number; iq: number; agility: number; charisma: number };
  statBoostAmount: { strength: number; iq: number; agility: number; charisma: number };
  lastCrimeTick: number;

  // Street gear & infamy perk unlocks
  ownedStreetGear: string[];
  unlockedInfamyPerks: string[];

  // Crew automation
  assignedCrew: Record<string, string>;           // crewId → crimeId
  crewLastRun: Record<string, number>;            // crewId → last auto-run timestamp (ms)
  offlineCrimeReport: {
    runs: { crewId: string; crimeId: string; count: number; successes: number; payout: number }[];
    totalEarned: number;
    heatGained: number;
    gapSeconds: number;
  } | null;

  // Underground economy (Phase 1 & 2)
  heat: number;                        // 0-100, high = raid risk
  streetCred: number;                  // cumulative cred from contraband sales
  influence: number;                   // resource to buy territories
  contrabandInventory: Record<string, number>;   // id → units held
  contrabandPrices: Record<string, { price: number; history: number[] }>;
  ownedTerritories: string[];
  lastHeatDecay: number;
  lastContrabandPriceTick: number;
  lastInfluenceTick: number;
  lastRaidCheck: number;
  raidActive: boolean;
  raidLossAmt: number;                 // cash lost in last raid (show to user)
  totalContrabandProfit: number;

  // ── Transportation system ────────────────────────────────────────────────────
  ownedFleets: Record<string, { count: number; level: number; hasDriver: boolean }>;
  activeRoutes: string[];
  hiredTransportDrivers: string[];
  transportUpgrades: string[];
  fleetSubUpgrades: Record<string, string[]>;  // fleetId → purchased sub-upgrade ids
  activeSmugRoutes: string[];
  activeDemandEvent: { eventId: string; mult: number; category: string; expiresAt: number } | null;
  totalTransportEarned: number;
  lastTransportTick: number;
  lastTransportSalaryTick: number;
  lastDemandEventCheck: number;

  // Daily Challenges
  dailyChallenges: ChallengeDef[];
  activeChallenges: ActiveChallenge[];
  lastChallengeDay: string;
  completedChallengeIds: string[];

  // Net Worth History (snapshots for chart)
  netWorthHistory: { t: number; v: number }[];
  lastNetWorthSnap: number;

  // Transaction log (last 50)
  transactions: { id: string; type: string; label: string; amount: number; t: number }[];

  // ── Legal & Tax System ────────────────────────────────────────────────────────
  govTrust: number;               // 0–100
  taxDueAt: number;               // timestamp of next hourly tax bill
  taxBillAmount: number;          // current bill amount
  taxStreak: number;              // consecutive on-time payments (bonus trust)
  totalTaxPaid: number;
  auditActive: boolean;
  auditEndsAt: number;
  suspicionPoints: number;
  authorityInvestigationEndsAt: number;   // 0 = inactive; >0 = property income frozen until this ts
  nextAuthorityInvestigationAt: number;   // timestamp when the next investigation can trigger        // 0–100 lifestyle check accumulator
  legalVaultBalance: number;
  lastVaultInterestTick: number;
  ownedFronts: Record<string, { level: number; launderUsedToday: number; lastDayReset: number }>;
  legalNotifications: { id: string; type: string; title: string; body: string; t: number; read: boolean; severity: 'info' | 'warning' | 'danger' | 'success' }[];
  lastLifestyleCheck: number;
  lastSuspicionDecay: number;
  lastTrustPassiveTick: number;

  incomePerSecond: () => Decimal;
  maintenanceCostPerSecond: () => number;
  netWorth: () => number;
  stockPortfolioValue: () => number;
  canAfford: (cost: number) => boolean;

  tick: () => void;
  buyProperty: (id: string) => boolean;
  buyPropertyMultiple: (id: string, count: number) => number;
  upgradeProperty: (id: string) => boolean;
  hireManager: (id: string) => boolean;
  buyGlobalUpgrade: (id: string) => boolean;
  buySubBusiness: (id: string) => boolean;
  upgradeSubBusiness: (id: string) => boolean;
  takeLoan: (tierId: string) => boolean;
  repayLoan: (loanId: string) => boolean;
  claimDailyBonus: () => number;
  isDailyBonusReady: () => boolean;
  claimGoal: (goalId: string) => void;
  tryFireMarketEvent: () => void;
  prestige: () => void;
  addMoney: (amount: number) => void;
  setEmpireNamee: (name: string) => void;
  setAvatarId: (id: string) => void;
  setPlayerBio: (bio: string) => void;
  updateSettings: (settings: Partial<{ musicEnabled: boolean; sfxEnabled: boolean; hapticsEnabled: boolean; reducedMotion: boolean; notificationsEnabled: boolean; analyticsConsent: boolean; avatarId: string }>) => void;
  dismissAchievement: () => void;

  // Legal system actions
  payTax: (amount: number) => boolean;
  depositToVault: (amount: number) => boolean;
  withdrawFromVault: (amount: number) => boolean;
  buyFront: (id: string) => boolean;
  upgradeFront: (id: string) => boolean;
  makePRDonation: (amount: number) => boolean;
  dismissLegalNotification: (id: string) => void;
  tickAuthorityInvestigation: () => void;
  processLegalTick: () => void;
  bribeInspector: () => boolean;
  payAuditFine: () => boolean;
  launderViaFronts: (amount: number) => boolean;
  dismissOfflineEarnings: () => void;
  setHasHydrated: (v: boolean) => void;
  setAnalyticsConsent: (v: boolean) => void;
  setMusicEnabled:    (v: boolean) => void;
  setSfxEnabled:      (v: boolean) => void;
  setHapticsEnabled:  (v: boolean) => void;
  setReducedMotion:   (v: boolean) => void;
  advanceTutorial:    () => void;
  resetTutorial:      () => void;
  setNotificationsEnabled: (v: boolean) => void;
  _checkAchievements: () => void;

  // Stock actions
  buyStock: (stockId: string, shares: number) => boolean;
  sellStock: (stockId: string, shares: number) => boolean;
  sellAllStocks: () => { revenue: number; profit: number };
  tickStocks: () => void;
  claimDividends: () => number;

  // Merger actions
  mergeToEnterprise: (propertyId: string) => boolean;

  // Contract actions
  acceptContract: (contractId: string) => boolean;
  abandonContract: (contractId: string) => void;
  checkContracts: () => void;

  // Advisor actions
  hireAdvisor: (advisorId: string) => boolean;
  paySalaries: () => void;

  // Research actions
  startResearch: (researchId: string) => boolean;
  cancelResearch: () => void;
  checkResearchComplete: () => void;

  // Synergies
  activateSynergy: (id: string) => boolean;
  autoActivateSynergy: () => void;

  // Economic cycle
  advanceEconomicPhase: () => void;

  // Reputation
  donateToCharity: (amount: number) => void;
  runPRCampaign: () => boolean;
  tickReputation: () => void;

  // Global expansion
  unlockRegion: (id: string) => boolean;

  // Special operations
  startOperation: (id: string) => boolean;
  checkOperations: () => void;

  // Prestige upgrades
  buyPrestigeUpgrade: (id: string) => boolean;

  // Venture capital
  investInVenture: (ventureId: string, amount: number) => boolean;
  checkVentures: () => void;

  // Income surge helper — always use this instead of writing incomeSurgeMult directly
  addSurge: (mult: number, durationMs: number) => void;

  // Black market
  refreshBlackMarket: () => void;
  rerollBlackMarket: () => boolean;
  buyBlackMarketDeal: (dealId: string) => boolean;
  checkBlackMarketRefresh: () => void;

  // Power Cards
  checkPowerCardReady: () => void;
  claimPowerCard: () => void;
  dismissPowerCard: () => void;

  // CEO Events
  tryFireCeoEvent: () => void;
  respondToCeoEvent: (accept: boolean) => void;

  // Auction House
  tryStartAuction: () => void;
  placeBid: (amount: number) => boolean;
  checkAuction: () => void;

  // Daily Challenges
  refreshDailyChallenges: () => void;
  claimChallenge: (defId: string) => void;
  checkChallenges: () => void;

  // Crime system actions
  attemptCrime: (crimeId: string, deployedCrew: string[]) => { success: boolean; payout: number; loot: { itemId: string; qty: number }[]; message: string; cooldownMin: number; dirty: number; clean: number; xpGained: number; witnessed: boolean; witnessCount: number; finePaid: number; dirtyLost: number; repLost: number; heatGained: number; outcome: 'success' | 'busted' | 'slipped' | 'blocked' };
  launderMoney: (amount: number) => boolean;
  hireCrew: (crewId: string) => boolean;
  fireCrew: (crewId: string) => void;
  startCrimeTraining: (courseId: string) => boolean;
  checkCrimeTraining: () => void;
  dealWithWitness: (method: 'pay' | 'intimidate' | 'ignore') => void;
  bribeOfficial: (officialId: string) => boolean;
  sellLootItem: (itemId: string, qty: number) => boolean;
  craftItems: (itemId: string) => boolean;
  postBail: () => boolean;
  lawyerUp: () => boolean;
  useConsumable: (consumableId: string) => boolean;
  upgradeMaxEnergy: () => boolean;
  goDark: () => boolean;
  buyStreetGear: (gearId: string) => boolean;
  purchaseInfamyPerk: (perkId: string) => boolean;
  haggleLootItem: (itemId: string, qty: number) => { success: boolean; newPrice: number; bust: boolean };
  tickCrime: () => void;
  assignCrewToCrime: (crewId: string, crimeId: string) => void;
  unassignCrew: (crewId: string) => void;
  tickAssignedCrew: () => void;
  dismissOfflineCrimeReport: () => void;

  // Transportation actions
  buyFleet: (fleetId: string) => boolean;
  upgradeFleet: (fleetId: string) => boolean;
  hireTransportDriver: (driverId: string) => boolean;
  fireTransportDriver: (driverId: string) => void;
  activateRoute: (routeId: string) => boolean;
  deactivateRoute: (routeId: string) => void;
  buyTransportUpgrade: (upgradeId: string) => boolean;
  buyFleetSubUpgrade: (fleetId: string, upgradeId: string) => boolean;
  toggleSmugRoute: (routeId: string) => boolean;
  tickTransport: () => void;
  transportIncomePerSec: () => number;

  // Underground economy actions
  buyContraband: (id: string, qty: number) => boolean;
  sellContraband: (id: string, qty: number) => boolean;
  buyTerritory: (id: string) => boolean;
  tickUnderground: () => void;
  dismissRaid: () => void;

  // Transaction log helper
  _logTx: (type: string, label: string, amount: number) => void;
}

// ─── Offline earnings helper (pure, no store access) ──────────────────────────

export function calcOfflineIncome(
  ownedProperties: Record<string, OwnedProperty>,
  ownedSubBusinesses: Record<string, OwnedSubBusiness>,
  purchasedUpgrades: string[],
  prestigeMultiplier: number,
  seconds: number,
  enterprises: string[] = [],
  activeSynergies: Record<string, number> = {},
): number {
  const now = Date.now();
  let base = 0;
  for (const [id, owned] of Object.entries(ownedProperties)) {
    const def = PROPERTY_CATALOG.find(p => p.id === id);
    if (!def) continue;
    const enterpriseBonus = enterprises.includes(id) ? 2 : 1;
    base += def.baseIncome * owned.count * Math.pow(1.4, owned.upgradeLevel) * (owned.hasManager ? 2 : 1) * enterpriseBonus;
  }
  for (const [id, owned] of Object.entries(ownedSubBusinesses)) {
    const def = SUB_BUSINESS_CATALOG.find(s => s.id === id);
    if (!def) continue;
    base += def.baseIncome * Math.pow(1.4, owned.level - 1);
  }
  const globalMult = GLOBAL_UPGRADES
    .filter(u => purchasedUpgrades.includes(u.id))
    .reduce((acc, u) => acc * u.multiplier, 1);
  const synergyMult = SYNERGIES.reduce((acc, syn) => {
    const boosted = (activeSynergies[syn.id] ?? 0) > now;
    return boosted ? acc * syn.incomeMultiplier : acc;
  }, 1);
  return base * globalMult * prestigeMultiplier * synergyMult * seconds;
}

// ─────────────────────────────────────────────────────────────────────────────
// DERIVED-VALUE CACHE
//
// incomePerSecond() / netWorth() / stockPortfolioValue() / transportIncomePerSec()
// each walk the full catalogs. They were being called 15+ times a second across
// mounted screens — Portfolio alone calls them 6× per render — and every call
// recomputed from scratch.
//
// They depend on the entire state object plus wall-clock (boost, market-event
// and demand-event expiry), so the key is (state identity, short time bucket).
// Zustand allocates a new state object on every set(), so any real mutation
// busts the cache immediately; the TTL only bounds staleness from timers.
//
// Net effect: repeated calls within one render pass collapse to one walk.
// ─────────────────────────────────────────────────────────────────────────────
const DERIVED_TTL_MS = 200;

function memoDerived<T>(compute: (state: GameState) => T): (state: GameState) => T {
  let keyState: GameState | null = null;
  let keyAt = 0;
  let value: T;
  return (state: GameState): T => {
    const now = Date.now();
    if (state === keyState && now - keyAt < DERIVED_TTL_MS) return value;
    value = compute(state);
    keyState = state;
    keyAt = now;
    return value;
  };
}

/** Clears every derived cache. Call after bulk state replacement (prestige, reset, cloud pull). */
export function invalidateDerivedCaches() {
  _ipsCache = memoDerived(_computeIncomePerSecond);
  _nwCache = memoDerived(_computeNetWorth);
  _spvCache = memoDerived(_computeStockPortfolioValue);
  _transportCache = memoDerived(_computeTransportIncomePerSec);
}

function _computeIncomePerSecond(state: GameState): Decimal {
    const {
      ownedProperties, ownedSubBusinesses, marketEvent, purchasedUpgrades,
      prestigeMultiplier, enterprises, hiredAdvisors, completedResearch, activeBoosts,
      economicPhase, reputation, unlockedRegions, purchasedPrestigeUpgrades, heat,
    } = state;
    const _boostNow = Date.now();

    // ── Advisor bonuses ────────────────────────────────────────────────────
    const advisorIncomeMult = hiredAdvisors.reduce((acc, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return acc * (a?.incomeMult ?? 1);
    }, 1);
    const advisorSubMult = hiredAdvisors.reduce((acc, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return acc * (a?.subIncomeMult ?? 1);
    }, 1);
    const advisorEventShield = hiredAdvisors.reduce((acc, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return acc + (a?.eventShield ?? 0);
    }, 0);

    // ── Research bonuses (only while boost is active) ─────────────────────
    const researchIncomeMult = completedResearch.reduce((acc, id) => {
      if ((activeBoosts[id] ?? 0) <= _boostNow) return acc;
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return acc * (r?.incomeMult ?? 1);
    }, 1);
    const researchSubMult = completedResearch.reduce((acc, id) => {
      if ((activeBoosts[id] ?? 0) <= _boostNow) return acc;
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return acc * (r?.subIncomeMult ?? 1);
    }, 1);

    // ── Economic cycle multiplier ──────────────────────────────────────────
    const economicMult = ECONOMIC_PHASES[economicPhase].incomeMult;

    // ── Prestige upgrade bonuses ───────────────────────────────────────────
    const prestigeIncomeMult = purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc * (u?.incomeMult ?? 1);
    }, 1);
    const prestigeMilestoneMult = purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc * (u?.milestoneMult ?? 1);
    }, 1);

    // ── Reputation multiplier (0→0.5x, 50→1.0x, 100→1.5x) ────────────────
    const reputationMult = 0.5 + (reputation / 100);

    // ── Global region bonus (additive sum of unlocked region multipliers) ──
    const regionBonus = 1 + unlockedRegions.reduce((sum, id) => {
      const r = REGION_CATALOG.find(x => x.id === id);
      return sum + (r?.incomeMult ?? 0);
    }, 0);

    let propertyTotal = 0;

    for (const [id, owned] of Object.entries(ownedProperties) as [string, OwnedProperty][]) {
      const def = PROPERTY_CATALOG.find(p => p.id === id);
      if (!def) continue;
      // Premium tiers scale far more slowly per upgrade to prevent runaway income
      const upgBase = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.06 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.08 : 1.4;
      const upgradeMultiplier = Math.pow(upgBase, owned.upgradeLevel);
      const managerBonus = owned.hasManager ? 2 : 1;
      // Cap milestone bonus for premium tiers so buying 100+ doesn't explode income
      const rawMilestone = getMilestoneMultiplier(owned.count);
      const milestoneCap = PREMIUM_MEGA_TIERS.has(def.tier) ? 2 : PREMIUM_HIGH_TIERS.has(def.tier) ? 4 : Infinity;
      const milestoneBonus = Math.min(rawMilestone, milestoneCap) * prestigeMilestoneMult;
      let grossIncome = def.baseIncome * owned.count * upgradeMultiplier * managerBonus * milestoneBonus;
      // Deduct maintenance from gross property income
      const maintenanceRate = getMaintenanceRate(def.tier as PropertyTier, owned.count);
      let income = grossIncome * (1 - maintenanceRate);

      if (enterprises.includes(id)) income *= 2;

      if (marketEvent && Date.now() < marketEvent.expiresAt) {
        const ev = marketEvent.def;
        const isNegative = !ev.isPositive;
        if (ev.targetTier === 'all' || ev.targetTier === def.tier) {
          // Shield reduces severity of negative events
          const effectiveMult = isNegative
            ? 1 - (1 - ev.multiplier) * (1 - Math.min(advisorEventShield, 0.90))
            : ev.multiplier;
          income *= effectiveMult;
        }
      }
      propertyTotal += income;
    }

    let subTotal = 0;
    for (const [id, owned] of Object.entries(ownedSubBusinesses)) {
      const def = SUB_BUSINESS_CATALOG.find(s => s.id === id);
      if (!def) continue;
      subTotal += def.baseIncome * Math.pow(1.4, owned.level - 1);
    }

    const globalMult = GLOBAL_UPGRADES
      .filter(u => purchasedUpgrades.includes(u.id))
      .reduce((acc, u) => acc * u.multiplier, 1);

    const now = Date.now();
    const { activeSynergies: activeSynMap } = state;
    const synergyMult = SYNERGIES.reduce((acc, syn) => {
      const boosted = (activeSynMap[syn.id] ?? 0) > now;
      return boosted ? acc * syn.incomeMultiplier : acc;
    }, 1);
    const { activeSurges, incomeSurgeMult, incomeSurgeExpiry } = state;
    // Take the highest active surge multiplier (multiple surges don't stack additively)
    let surgeMult = activeSurges.reduce((best, s) => s.expiresAt > now ? Math.max(best, s.mult) : best, 1);
    // Backwards-compat: also check the legacy single-surge field from old saves
    if (incomeSurgeExpiry > now && incomeSurgeMult > surgeMult) surgeMult = incomeSurgeMult;

    // Heat penalty: police scrutiny above 20 heat erodes legitimate income.
    // At heat 20 = 0% penalty, heat 100 = -25% penalty (linear).
    const heatPenalty = 1 - Math.max(0, (heat - 20) / 80) * 0.25;

    // Authority investigation freezes all property income
    const { authorityInvestigationEndsAt } = state;
    const investigationActive = authorityInvestigationEndsAt > now;
    const effectivePropertyTotal = investigationActive ? 0 : propertyTotal;

    const propertyAndSubTotal = (
      effectivePropertyTotal * advisorIncomeMult * researchIncomeMult * globalMult * prestigeMultiplier * prestigeIncomeMult * synergyMult * economicMult
      + subTotal * advisorSubMult * researchSubMult * globalMult * prestigeMultiplier * prestigeIncomeMult * economicMult
    ) * regionBonus * reputationMult * surgeMult * heatPenalty;

    // Active contract 'all'-category boosts on property income
    const contractAllMult = (state.activeContracts ?? []).reduce((m: number, ac: ActiveContract) => {
      const cd = CONTRACT_CATALOG.find(x => x.id === ac.contractId);
      if (cd?.activeIncomeMult && (cd.activeIncomeCategory === 'all' || !cd.activeIncomeCategory)) return m * cd.activeIncomeMult;
      return m;
    }, 1);

    // Include transport income in the total IPS display
    const transportIPS = (state as any).transportIncomePerSec() as number;

    return D(propertyAndSubTotal * contractAllMult + transportIPS);
}

function _computeStockPortfolioValue(state: GameState): number {
    const { stockPrices, stockHoldings } = state;
    return Object.entries(stockHoldings).reduce((sum, [id, shares]) => {
      const p = stockPrices[id];
      return sum + (p ? p.price * shares : 0);
    }, 0);
}

function _computeNetWorth(state: GameState): number {
    const { money, ownedProperties } = state;
    const propValue = Object.entries(ownedProperties).reduce((sum, [id, owned]) => {
      const def = PROPERTY_CATALOG.find(p => p.id === id);
      return sum + (def ? def.cost * owned.count : 0);
    }, 0);
    const stockValue = state.stockPortfolioValue();
    return toNumberSafe(money) + propValue + stockValue;
}

function _computeTransportIncomePerSec(state: GameState): number {
    const activeRoutes    = state.activeRoutes ?? [];
    const hiredDrivers    = state.hiredTransportDrivers ?? [];
    const upgrades        = state.transportUpgrades ?? [];
    const demandEvent     = state.activeDemandEvent;
    const now             = Date.now();
    const demandActive    = demandEvent && demandEvent.expiresAt > now;

    // ── Transport-specific upgrade multipliers ─────────────────────────────
    const globalIncomeMult = upgrades.reduce((m: number, id: string) => {
      const u = TRANSPORT_UPGRADES.find(x => x.id === id);
      return u?.effect === 'global_income' && u.id !== 'gps_fleet' ? m * u.value : m;
    }, 1);
    const roadOnlyMult    = upgrades.includes('gps_fleet') ? 1.20 : 1;
    const routeBonusMult  = upgrades.includes('route_ai') ? 1.25 : 1;
    const driverBonusMult = upgrades.includes('driver_academy') ? 1.20 : 1;
    const networkMult     = 1 + activeRoutes.length * 0.10;

    // ── Advisor fleet bonuses ──────────────────────────────────────────────
    const advisorFleetMult = state.hiredAdvisors.reduce((m: number, id: string) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return a?.fleetIncomeMult ? m * a.fleetIncomeMult : m;
    }, 1);

    // ── Research fleet bonuses (only while boost active) ──────────────────
    const _boostNow = Date.now();
    const researchFleetMult = state.completedResearch.reduce((m: number, id: string) => {
      if ((state.activeBoosts[id] ?? 0) <= _boostNow) return m;
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return r?.fleetIncomeMult ? m * r.fleetIncomeMult : m;
    }, 1);

    // ── Synergy fleet multiplier ───────────────────────────────────────────
    const synergyFleetMult = SYNERGIES.reduce((m: number, syn) => {
      if ((state.activeSynergies[syn.id] ?? 0) <= now) return m;
      return syn.fleetMultiplier ? m * syn.fleetMultiplier : m;
    }, 1);

    // ── Global economy multipliers (same as incomePerSecond) ───────────────
    const economicMult      = ECONOMIC_PHASES[state.economicPhase as EconomicPhase].incomeMult;
    const reputationMult    = 0.5 + (state.reputation / 100);
    const regionBonus       = 1 + state.unlockedRegions.reduce((sum: number, id: string) => {
      const r = REGION_CATALOG.find(x => x.id === id);
      return sum + (r?.incomeMult ?? 0);
    }, 0);
    const prestigeMultiplier    = state.prestigeMultiplier ?? 1;
    const prestigeIncomeMult    = state.purchasedPrestigeUpgrades.reduce((m: number, id: string) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return m * (u?.incomeMult ?? 1);
    }, 1);
    let surgeMult = (state.activeSurges ?? []).reduce((best: number, s: any) =>
      s.expiresAt > now ? Math.max(best, s.mult) : best, 1);
    if ((state.incomeSurgeExpiry ?? 0) > now && (state.incomeSurgeMult ?? 1) > surgeMult)
      surgeMult = state.incomeSurgeMult;
    const heatPenalty = 1 - Math.max(0, ((state.heat ?? 0) - 20) / 80) * 0.25;

    // ── Per-fleet base income ──────────────────────────────────────────────
    type FleetEntry = { count: number; level: number };
    let total = 0;
    for (const [fleetId, rawEntry] of Object.entries(state.ownedFleets)) {
      const entry = rawEntry as FleetEntry;
      if (!entry || entry.count < 1) continue;
      const def = FLEET_CATALOG.find(f => f.id === fleetId);
      if (!def) continue;

      let bestDriver: (typeof TRANSPORT_DRIVERS)[number] | null = null;
      for (const did of hiredDrivers as string[]) {
        const d = TRANSPORT_DRIVERS.find(x => x.id === did);
        if (!d || d.specialty !== def.category) continue;
        if (!bestDriver || d.incomeMult > bestDriver.incomeMult) bestDriver = d;
      }
      const driverMult = bestDriver
        ? (bestDriver.incomeMult - 1) * driverBonusMult + 1
        : 1;

      const routeMult = activeRoutes.reduce((m: number, rid: string) => {
        const r = ROUTE_CATALOG.find(x => x.id === rid);
        if (!r) return m;
        if (r.fleetCategory === def.category || r.fleetCategory === 'all')
          return m * (1 + (r.fleetMult - 1) * routeBonusMult);
        return m;
      }, 1);

      const demandMult = demandActive && (demandEvent!.category === def.category || demandEvent!.category === 'all')
        ? demandEvent!.mult : 1;

      const categoryMult = def.category === 'road' ? roadOnlyMult : 1;
      const subUpgradeMult = (state.fleetSubUpgrades?.[fleetId] ?? []).reduce((m: number, uid: string) => {
        const su = FLEET_SUB_UPGRADES.find(x => x.id === uid);
        return su ? m * su.incomeMult : m;
      }, 1);

      total += calcFleetIncome(
        def, entry.count, entry.level, !!bestDriver,
        driverMult, routeMult,
        globalIncomeMult * categoryMult * networkMult * subUpgradeMult,
        demandMult,
      );
    }

    // Flat route income bonuses
    const flatTotal = activeRoutes.reduce((s: number, rid: string) => {
      const r = ROUTE_CATALOG.find(x => x.id === rid);
      return s + (r?.flatIncomeBonus ?? 0);
    }, 0);

    // Active contract boosts (fleet-specific or all-income)
    const contractFleetMult = (state.activeContracts ?? []).reduce((m: number, ac: ActiveContract) => {
      const cd = CONTRACT_CATALOG.find(x => x.id === ac.contractId);
      if (!cd?.activeIncomeMult) return m;
      if (cd.activeIncomeCategory === 'all' || cd.activeIncomeCategory === undefined) return m * cd.activeIncomeMult;
      // fleet-category specific — apply to all fleet income (not per-category here)
      return m * cd.activeIncomeMult;
    }, 1);

    // Apply all global multipliers to fleet income (flat bonuses excluded)
    return (total * advisorFleetMult * researchFleetMult * synergyFleetMult
      * economicMult * reputationMult * regionBonus
      * prestigeMultiplier * prestigeIncomeMult
      * surgeMult * heatPenalty * contractFleetMult)
      + flatTotal;
}

let _ipsCache = memoDerived(_computeIncomePerSecond);
let _spvCache = memoDerived(_computeStockPortfolioValue);
let _nwCache = memoDerived(_computeNetWorth);
let _transportCache = memoDerived(_computeTransportIncomePerSec);

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
  saveVersion: SAVE_VERSION,
  analyticsConsent: true,
  musicEnabled:    true,
  sfxEnabled:      true,
  hapticsEnabled:  true,
  reducedMotion:   false,
  tutorialStep:    0,
  notificationsEnabled: true,
  avatarId: 'avatar1',
  money: D(500),
  totalEarned: D(500),
  ownedProperties: {},
  lastTickTime: Date.now(),
  purchasedUpgrades: [],
  unlockedAchievements: [],
  totalUpgradesDone: 0,
  prestigeMultiplier: 1,
  prestigeCount: 0,
  marketEvent: null,
  pendingAchievement: null,
  ownedSubBusinesses: {},
  xp: 0,
  loans: [],
  dailyStreak: 0,
  lastDailyBonus: 0,
  claimedGoalIds: [],
  _hasHydrated: false,
  offlineEarnings: null,
  offlineSeconds: null,

  // Stock market
  stockPrices: Object.fromEntries(STOCK_CATALOG.map(s => [s.id, { price: s.basePrice, history: Array(20).fill(s.basePrice) }])),
  stockHoldings: {},
  stockAvgCost: {},
  totalStockProfit: 0,
  lastStockTick: Date.now(),
  lastDividendTick: Date.now(),

  // Enterprise mergers
  enterprises: [],

  // Contracts
  activeContracts: [],
  completedContractIds: [],

  // Advisors
  hiredAdvisors: [],
  lastSalaryTick: Date.now(),

  // Research
  completedResearch: [],
  activeResearch: null,
  activeBoosts: {},
  activeSynergies: {},

  // Economic cycle — start in expansion
  economicPhase: 'expansion' as EconomicPhase,
  economicPhaseEndsAt: Date.now() + 180_000,

  // Reputation (50 = neutral; higher = income bonus)
  reputation: 65,

  // Global expansion
  unlockedRegions: [],

  // Special operations
  activeOperations: [],

  // Prestige upgrades
  prestigeTokens: 0,
  purchasedPrestigeUpgrades: [],

  // Venture capital
  activeVentures: [],
  totalVentureProfit: 0,
  completedVentureCount: 0,
  gameStartTime: Date.now(),
  empireNamee: '',
  avatarId: 'don',
  playerBio: '',

  // Black market
  blackMarketDeals: [],
  blackMarketRefreshAt: 0,
  blackMarketSeed: Math.floor(Math.random() * 100_000),
  bmRerollCount: 0,
  propertyDiscountPct: 0,
  propertyDiscountExpiry: 0,
  activeSurges: [],
  incomeSurgeMult: 1,   // legacy — kept for old save compat
  incomeSurgeExpiry: 0, // legacy

  // Power Cards
  lastPowerCardTime: 0,
  powerCardActiveSec: 0,
  drawnCard: null,

  // CEO Events
  activeCeoEvent: null,
  lastCeoEventTime: 0,
  completedCeoEventIds: [],

  // Auction House
  activeAuction: null,
  lastAuctionEnd: 0,
  auctionWonCount: 0,

  // Crime system
  crimeStats: { strength: 0, iq: 0, agility: 0, charisma: 0 },
  crimeEnergy: 10,
  crimeMaxEnergy: 10,
  lastEnergyRegen: Date.now(),
  dirtyMoney: 0,
  totalDirtyEarned: 0,
  wantedLevel: 0,
  lastWantedDecay: Date.now(),
  infamy: 0,
  bustUntil: 0,
  lastBustedCrimeId: '',
  activeTraining: null,
  crimeInventory: [],
  hiredCrew: [],
  crimeProficiency: {},
  policeIntel: {},
  crimeTimeline: [],
  witnessWindow: 0,
  witnessCount: 0,
  bribedOfficials: [],
  totalCrimeEarnings: 0,
  statBoostExpiry: { strength: 0, iq: 0, agility: 0, charisma: 0 },
  statBoostAmount: { strength: 0, iq: 0, agility: 0, charisma: 0 },
  lastCrimeTick: Date.now(),

  // Street gear & infamy perks
  ownedStreetGear: [],
  unlockedInfamyPerks: [],

  // Crew automation
  assignedCrew: {},
  crewLastRun: {},
  offlineCrimeReport: null,

  // Transportation system
  ownedFleets: {},
  activeRoutes: [],
  hiredTransportDrivers: [],
  transportUpgrades: [],
  fleetSubUpgrades: {},
  activeSmugRoutes: [],
  activeDemandEvent: null,
  totalTransportEarned: 0,
  lastTransportTick: Date.now(),
  lastTransportSalaryTick: Date.now(),
  lastDemandEventCheck: Date.now(),

  // Underground economy
  heat: 0,
  streetCred: 0,
  influence: 0,
  contrabandInventory: {},
  contrabandPrices: Object.fromEntries(
    CONTRABAND_CATALOG.map(c => [c.id, { price: c.basePrice, history: Array(20).fill(c.basePrice) }])
  ),
  ownedTerritories: [],
  lastHeatDecay: Date.now(),
  lastContrabandPriceTick: Date.now(),
  lastInfluenceTick: Date.now(),
  lastRaidCheck: Date.now(),
  raidActive: false,
  raidLossAmt: 0,
  totalContrabandProfit: 0,

  // Daily Challenges
  dailyChallenges: [],
  activeChallenges: [],
  lastChallengeDay: '',
  completedChallengeIds: [],

  // Net Worth History
  netWorthHistory: [],
  lastNetWorthSnap: 0,

  // Transaction log
  transactions: [],

  // Legal & Tax System
  govTrust: 50,
  taxDueAt: Date.now() + 60 * 60 * 1000,
  taxBillAmount: 0,
  taxStreak: 0,
  totalTaxPaid: 0,
  auditActive: false,
  auditEndsAt: 0,
  suspicionPoints: 0,
  authorityInvestigationEndsAt: 0,
  nextAuthorityInvestigationAt: Date.now() + 60 * 60 * 1000, // first check after 1h
  legalVaultBalance: 0,
  lastVaultInterestTick: Date.now(),
  ownedFronts: {},
  legalNotifications: [],
  lastLifestyleCheck: Date.now(),
  lastSuspicionDecay: Date.now(),
  lastTrustPassiveTick: Date.now(),

  incomePerSecond: () => _ipsCache(get()),

  stockPortfolioValue: () => _spvCache(get()),

  netWorth: () => _nwCache(get()),

  canAfford: (cost) => get().money.gte(cost),

  maintenanceCostPerSecond: () => {
    const { ownedProperties } = get();
    let total = 0;
    for (const [id, owned] of Object.entries(ownedProperties) as [string, OwnedProperty][]) {
      const def = PROPERTY_CATALOG.find(p => p.id === id);
      if (!def) continue;
      const upgBase = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.06 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.08 : 1.4;
      const upgradeMultiplier = Math.pow(upgBase, owned.upgradeLevel);
      const managerBonus = owned.hasManager ? 2 : 1;
      const rawMilestone = getMilestoneMultiplier(owned.count);
      const milestoneCap = PREMIUM_MEGA_TIERS.has(def.tier) ? 2 : PREMIUM_HIGH_TIERS.has(def.tier) ? 4 : Infinity;
      const milestoneBonus = Math.min(rawMilestone, milestoneCap);
      const grossIncome = def.baseIncome * owned.count * upgradeMultiplier * managerBonus * milestoneBonus;
      const rate = getMaintenanceRate(def.tier as PropertyTier, owned.count);
      total += grossIncome * rate;
    }
    return total;
  },

  tick: () => {
    const now = Date.now();
    const { lastTickTime, incomePerSecond, drawnCard, lastNetWorthSnap, netWorthHistory, wantedLevel, bustUntil } = get();
    // Cap foreground-tick delta at 5s — anything larger belongs to offline earnings
    const elapsedMs  = Math.min(now - lastTickTime, 5_000);
    const elapsed    = elapsedMs / 1000;
    const earned     = incomePerSecond().toNumber() * elapsed;
    // Accumulate actual elapsed ms as active seconds (not a fixed integer per tick)
    const activeIncrement = drawnCard ? 0 : elapsed;

    // Wanted-level police pressure: active drain per second while not in custody.
    // Star 1-2 = $50/s, star 3-4 = $300/s, star 5 = $1 500/s (bodyguard bribes, safe houses, etc.)
    const wantedDrainRate = bustUntil > now ? 0
      : wantedLevel >= 5 ? 1_500
      : wantedLevel >= 3 ? 300
      : wantedLevel >= 1 ? 50
      : 0;
    const wantedDrain = wantedDrainRate * elapsed;

    // Net worth snapshot every 5 min (max 288 entries = 24h)
    const snapInterval = 5 * 60 * 1000;
    let nwUpdates: Partial<GameState> = {};
    if (now - lastNetWorthSnap >= snapInterval) {
      const nw = get().netWorth();
      const newHistory = [...netWorthHistory, { t: now, v: nw }].slice(-288);
      nwUpdates = { netWorthHistory: newHistory, lastNetWorthSnap: now };
    }

    set(s => ({
      money:              Decimal.max(D(0), s.money.add(earned).subtract(wantedDrain)),
      totalEarned:        s.totalEarned.add(earned),
      lastTickTime:       now,
      powerCardActiveSec: s.powerCardActiveSec + activeIncrement,
      ...nwUpdates,
    }));
  },

  buyProperty: (propertyId) => {
    const state = get();
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    if (!def) return false;

    const existing = state.ownedProperties[propertyId];
    const rawCost = existing ? existing.nextCost : def.cost;
    // Apply prestige upgrade cost discounts
    const prestigeDiscount = state.purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc + (u?.costDiscount ?? 0);
    }, 0);
    const bmDiscount = state.propertyDiscountExpiry > Date.now() ? state.propertyDiscountPct : 0;
    const totalDiscount = Math.min(prestigeDiscount + bmDiscount, 0.80);
    const buyCost = Math.ceil(rawCost * (1 - totalDiscount));
    if (!state.canAfford(buyCost)) {
      track('purchase_attempt_failed', { item: propertyId });
      return false;
    }
    // Consume the one-time black market discount
    if (bmDiscount > 0) set({ propertyDiscountPct: 0, propertyDiscountExpiry: 0 });

    const tierIndex = PROPERTY_CATALOG.indexOf(def);
    const currentCount = existing?.count ?? 0;
    const newCount  = currentCount + 1;
    const mult = getPriceMult(tierIndex, currentCount);
    const updated: OwnedProperty = existing
      ? { ...existing, count: newCount, nextCost: Math.ceil(existing.nextCost * mult) }
      : { id: propertyId, count: 1, upgradeLevel: 0, hasManager: false,
          upgradeCost: Math.floor(def.cost * 12),
          nextCost: Math.ceil(def.cost * getPriceMult(tierIndex, 0)) };

    const prevXp = state.xp;
    const prevLevel = getPlayerLevel(prevXp);
    const wasFirstEver = Object.keys(state.ownedProperties).length === 0;
    set(s => ({
      money: s.money.subtract(buyCost),
      xp: s.xp + (tierIndex + 1) * 10,
      ownedProperties: { ...s.ownedProperties, [propertyId]: updated },
    }));
    get()._checkAchievements();
    get()._logTx('buy_property', `Bought ${def.name}`, -buyCost);
    if (wasFirstEver) track('first_property_bought');
    const newLevel = getPlayerLevel(get().xp);
    if (newLevel > prevLevel) {
      track('level_up', { level: newLevel });
      if (newLevel === 10) track('crime_tab_unlocked');
    }
    return true;
  },

  buyPropertyMultiple: (propertyId, count) => {
    // Batch all purchases into a single set() call instead of N individual state updates
    const state = get();
    const def   = PROPERTY_CATALOG.find(p => p.id === propertyId);
    if (!def) return 0;

    const prestigeDiscount = state.purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc + (u?.costDiscount ?? 0);
    }, 0);
    const bmDiscount   = state.propertyDiscountExpiry > Date.now() ? state.propertyDiscountPct : 0;
    const totalDiscount = Math.min(prestigeDiscount + bmDiscount, 0.80);

    let existing       = state.ownedProperties[propertyId];
    let nextCost       = existing ? existing.nextCost : def.cost;
    let totalSpent     = 0;
    let bought         = 0;
    const tierIndex    = PROPERTY_CATALOG.indexOf(def);
    let countSoFar     = existing?.count ?? 0;

    for (let i = 0; i < count; i++) {
      const buyCost = Math.ceil(nextCost * (1 - totalDiscount));
      const availableMoney = state.money - totalSpent;
      if (availableMoney < buyCost) break;
      totalSpent += buyCost;
      nextCost   = Math.ceil(nextCost * getPriceMult(tierIndex, countSoFar));
      countSoFar++;
      bought++;
    }

    if (bought === 0) return 0;

    const newCount  = (existing?.count ?? 0) + bought;
    const updated: OwnedProperty = existing
      ? { ...existing, count: newCount, nextCost }
      : { id: propertyId, count: bought, upgradeLevel: 0, hasManager: false,
          upgradeCost: Math.floor(def.cost * 12), nextCost };

    if (bmDiscount > 0) {
      set(s => ({
        money: s.money.subtract(totalSpent),
        xp:    s.xp + (tierIndex + 1) * 10 * bought,
        ownedProperties: { ...s.ownedProperties, [propertyId]: updated },
        propertyDiscountPct: 0, propertyDiscountExpiry: 0,
      }));
    } else {
      set(s => ({
        money: s.money.subtract(totalSpent),
        xp:    s.xp + (tierIndex + 1) * 10 * bought,
        ownedProperties: { ...s.ownedProperties, [propertyId]: updated },
      }));
    }

    get()._checkAchievements();
    return bought;
  },

  upgradeProperty: (propertyId) => {
    const state = get();
    const owned = state.ownedProperties[propertyId];
    if (!owned || !state.canAfford(owned.upgradeCost)) return false;

    set(s => ({
      money: s.money.subtract(owned.upgradeCost),
      totalUpgradesDone: s.totalUpgradesDone + 1,
      xp: s.xp + 5,
      ownedProperties: {
        ...s.ownedProperties,
        [propertyId]: { ...owned, upgradeLevel: owned.upgradeLevel + 1, upgradeCost: Math.floor(owned.upgradeCost * 5) },
      },
    }));
    get()._checkAchievements();
    return true;
  },

  hireManager: (propertyId) => {
    const state = get();
    const owned = state.ownedProperties[propertyId];
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    if (!owned || !def || owned.hasManager || !state.canAfford(def.managerCost)) return false;

    set(s => ({
      money: s.money.subtract(def.managerCost),
      ownedProperties: { ...s.ownedProperties, [propertyId]: { ...owned, hasManager: true } },
    }));
    get()._checkAchievements();
    return true;
  },

  buyGlobalUpgrade: (upgradeId) => {
    const state = get();
    if (state.purchasedUpgrades.includes(upgradeId)) return false;
    const def = GLOBAL_UPGRADES.find(u => u.id === upgradeId);
    if (!def || !state.canAfford(def.cost)) return false;

    set(s => ({ money: s.money.subtract(def.cost), purchasedUpgrades: [...s.purchasedUpgrades, upgradeId] }));
    get()._checkAchievements();
    return true;
  },



  buySubBusiness: (subId) => {
    const state = get();
    const def = SUB_BUSINESS_CATALOG.find(s => s.id === subId);
    if (!def || state.ownedSubBusinesses[subId] || !state.canAfford(def.cost)) return false;
    const parentOwned = state.ownedProperties[def.propertyId];
    if (!parentOwned) return false;

    set(s => ({
      money: s.money.subtract(def.cost),
      xp: s.xp + 15,
      ownedSubBusinesses: {
        ...s.ownedSubBusinesses,
        [subId]: { id: subId, level: 1, nextUpgradeCost: def.upgradeCost },
      },
    }));
    get()._checkAchievements();
    return true;
  },

  upgradeSubBusiness: (subId) => {
    const state = get();
    const owned = state.ownedSubBusinesses[subId];
    const def = SUB_BUSINESS_CATALOG.find(s => s.id === subId);
    if (!owned || !def || owned.level >= def.maxLevel || !state.canAfford(owned.nextUpgradeCost)) return false;

    const newLevel = owned.level + 1;
    set(s => ({
      money: s.money.subtract(owned.nextUpgradeCost),
      xp: s.xp + 5,
      ownedSubBusinesses: {
        ...s.ownedSubBusinesses,
        [subId]: { ...owned, level: newLevel, nextUpgradeCost: Math.floor(def.upgradeCost * Math.pow(2, newLevel - 1)) },
      },
    }));
    return true;
  },

  takeLoan: (tierId) => {
    const state = get();
    const tier = LOAN_TIERS.find(t => t.id === tierId);
    if (!tier) return false;
    if (state.loans.length >= 5) return false; // max 5 active loans
    const nw = state.netWorth();
    if (nw <= 0) return false;
    const principal = Math.floor(nw * tier.netWorthRatio);
    if (principal <= 0) return false;
    const loan: ActiveLoan = {
      id: `${tierId}_${Date.now()}`,
      tierId,
      principal,
      totalDue: Math.floor(principal * (1 + tier.interestRate)),
      takenAt: Date.now(),
    };
    set(s => ({ money: s.money.add(principal), loans: [...s.loans, loan] }));
    return true;
  },

  repayLoan: (loanId) => {
    const state = get();
    const loan = state.loans.find(l => l.id === loanId);
    if (!loan || state.money.lt(loan.totalDue)) return false;
    set(s => ({
      money: s.money.subtract(loan.totalDue),
      loans: s.loans.filter(l => l.id !== loanId),
    }));
    return true;
  },

  isDailyBonusReady: () => {
    const { lastDailyBonus } = get();
    return Date.now() - lastDailyBonus >= 23 * 3600 * 1000;
  },

  claimDailyBonus: () => {
    const state = get();
    if (!state.isDailyBonusReady()) return 0;
    const isStreakBroken = Date.now() - state.lastDailyBonus >= 49 * 3600 * 1000;
    const newStreak = isStreakBroken ? 1 : state.dailyStreak + 1;
    const reward = getDailyReward(newStreak);
    set(s => ({
      money: s.money.add(reward.cash),
      totalEarned: s.totalEarned.add(reward.cash),
      xp: s.xp + 100 * newStreak,
      dailyStreak: newStreak,
      lastDailyBonus: Date.now(),
    }));
    get()._logTx('daily_bonus', `Daily Bonus (Day ${newStreak})`, reward.cash);
    return reward.cash;
  },

  claimGoal: (goalId) => {
    const state = get();
    if (state.claimedGoalIds.includes(goalId)) return;
    const goal = ALL_GOALS.find(g => g.id === goalId);
    if (!goal) return;
    const progressState = {
      totalEarned: toNumberSafe(state.totalEarned),
      incomePerSecond: toNumberSafe(state.incomePerSecond()),
      propertyCount: Object.values(state.ownedProperties).reduce((s, p) => s + p.count, 0),
      subCount: Object.keys(state.ownedSubBusinesses).length,
      upgradeCount: state.totalUpgradesDone,
      netWorth: state.netWorth(),
      stockProfit: state.totalStockProfit,
      stockValue: state.stockPortfolioValue(),
    };
    const progress = getGoalProgress(goal, progressState);
    if (progress < goal.targetValue) return;
    set(s => ({
      money: s.money.add(goal.rewardCash),
      totalEarned: s.totalEarned.add(goal.rewardCash),
      xp: s.xp + goal.rewardXP,
      claimedGoalIds: [...s.claimedGoalIds, goalId],
    }));
    get()._logTx('goal', `Goal: ${goal.title}`, goal.rewardCash);
  },

  tryFireMarketEvent: () => {
    const { marketEvent } = get();
    if (marketEvent) {
      if (Date.now() > marketEvent.expiresAt) set({ marketEvent: null });
      return;
    }
    // 2% chance per 5s check ≈ one event every ~4 minutes on average.
    // Old value (8%) was firing roughly every minute — too punishing.
    if (Math.random() > 0.02) return;
    const ev = MARKET_EVENTS[Math.floor(Math.random() * MARKET_EVENTS.length)];
    set({ marketEvent: { def: ev, expiresAt: Date.now() + ev.durationMs } });
  },

  prestige: () => {
    const state = get();
    if (state.netWorth() < 1_000_000_000) return; // require $1B net worth to prestige

    // Award prestige tokens (more each run)
    const tokensEarned = state.prestigeCount + 3;

    // Collect prestige upgrade bonuses
    const startingBonus = state.purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc + (u?.startingBonus ?? 0);
    }, 0);
    const reputationFloor = state.purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return Math.max(acc, u?.reputationFloor ?? 0);
    }, 0);

    set({
      money: D(500 + startingBonus),
      totalEarned: D(500 + startingBonus),
      reputation: Math.max(reputationFloor, 50),
      prestigeTokens: state.prestigeTokens + tokensEarned,
      ownedProperties: {},
      ownedSubBusinesses: {},
      purchasedUpgrades: [],
      // loans intentionally NOT reset — debt persists through prestige
      totalUpgradesDone: 0,
      marketEvent: null,
      prestigeMultiplier: state.prestigeMultiplier * 2,
      prestigeCount: state.prestigeCount + 1,
      lastTickTime: Date.now(),
      // Reset stocks
      stockPrices:      Object.fromEntries(STOCK_CATALOG.map(s => [s.id, { price: s.basePrice, history: Array(20).fill(s.basePrice) }])),
      stockHoldings:    {},
      stockAvgCost:     {},
      totalStockProfit: 0,
      lastStockTick:    Date.now(),
      lastDividendTick: Date.now(),
      // Reset mergers & contracts — loans are intentionally KEPT (debt survives prestige)
      enterprises: [],
      activeContracts: [],
      completedContractIds: [],
    });
    get()._checkAchievements();
    if (state.prestigeCount === 0) track('first_prestige');
  },

  addMoney: (amount) => set(s => ({ money: s.money.add(amount), totalEarned: s.totalEarned.add(amount) })),
  setEmpireNamee: (name: string) => set({ empireNamee: name }),
  setAvatarId: (id: string) => set({ avatarId: id }),
  setPlayerBio: (bio: string) => set({ playerBio: bio }),

  // ── Legal System ────────────────────────────────────────────────────────────

  payTax: (amount: number) => {
    const s = get();
    if (s.money < amount || amount <= 0) return false;
    const paying    = Math.min(amount, s.taxBillAmount);
    const onTime    = Date.now() <= s.taxDueAt;
    const streak    = onTime ? s.taxStreak + 1 : 0;
    const trustGain = onTime ? Math.min(5 + Math.floor(streak / 3), 12) : 2;
    const nextDue   = Date.now() + 60 * 60 * 1000;
    type FrontEntryPayTax = { level: number; launderUsedToday: number; lastDayReset: number };
    const newTrust = Math.min(100, s.govTrust + trustGain);
    const hourlyIncome = Math.floor(s.incomePerSecond() * 3600);
    const shielded = (Object.entries(s.ownedFronts) as [string, FrontEntryPayTax][]).reduce((sum: number, [id, f]) => {
      const def = FRONT_CATALOG.find((fd) => fd.id === id);
      return sum + (def ? def.taxShieldPerHour * f.level : 0);
    }, 0);
    const nextBill = Math.floor(Math.max(0, hourlyIncome - shielded) * getTaxRate(newTrust));
    const notif = { id: `tax_paid_${Date.now()}`, type: 'tax_paid', title: 'Tax payment received', body: `$${paying.toLocaleString()} paid. Trust +${trustGain}. Next bill in 1h.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(paying), totalTaxPaid: s.totalTaxPaid + paying, taxBillAmount: nextBill, taxDueAt: nextDue, taxStreak: streak, govTrust: newTrust, legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  depositToVault: (amount: number) => {
    const s = get();
    if (s.money < amount || amount <= 0 || s.auditActive) return false;
    set({ money: s.money.subtract(amount), legalVaultBalance: s.legalVaultBalance + amount });
    return true;
  },

  withdrawFromVault: (amount: number) => {
    const s = get();
    if (s.legalVaultBalance < amount || amount <= 0 || s.auditActive || s.govTrust < 15) return false;
    set({ legalVaultBalance: s.legalVaultBalance - amount, money: s.money.add(amount) });
    return true;
  },

  buyFront: (id: string) => {
    const s   = get();
    const def = FRONT_CATALOG.find((f) => f.id === id);
    if (!def || s.ownedFronts[id] || s.money < def.baseCost || s.govTrust < def.requiresTrust) return false;
    const notif = { id: `front_buy_${Date.now()}`, type: 'front_buy', title: `${def.name} acquired`, body: `Trust +${def.trustOnBuy}. Hourly tax shield +$${def.taxShieldPerHour.toLocaleString()}/hr.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(def.baseCost), govTrust: Math.min(100, s.govTrust + def.trustOnBuy), ownedFronts: { ...s.ownedFronts, [id]: { level: 1, launderUsedToday: 0, lastDayReset: Date.now() } }, legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  upgradeFront: (id: string) => {
    const s    = get();
    const def  = FRONT_CATALOG.find((f) => f.id === id);
    const curr = s.ownedFronts[id] as { level: number; launderUsedToday: number; lastDayReset: number } | undefined;
    if (!def || !curr || curr.level >= def.maxLevel) return false;
    const cost = Math.floor(def.baseCost * Math.pow(def.upgradeCostMult, curr.level));
    if (s.money < cost) return false;
    set({ money: s.money.subtract(cost), ownedFronts: { ...s.ownedFronts, [id]: { ...curr, level: curr.level + 1 } } });
    return true;
  },

  makePRDonation: (amount: number) => {
    const s = get();
    if (s.money < amount || amount <= 0) return false;
    const trustGain = Math.min(10, Math.floor(Math.log10(Math.max(1, amount))));
    const notif = { id: `pr_${Date.now()}`, type: 'pr_donation', title: 'PR Donation made', body: `$${amount.toLocaleString()} donated. Trust +${trustGain}.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(amount), govTrust: Math.min(100, s.govTrust + trustGain), legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  dismissLegalNotification: (id: string) => {
    const s = get();
    set({ legalNotifications: s.legalNotifications.filter((n: { id: string }) => n.id !== id) });
  },

  tickAuthorityInvestigation: () => {
    const { nextAuthorityInvestigationAt, authorityInvestigationEndsAt, ownedProperties } = get();
    const now = Date.now();
    // Only trigger if player owns at least one property tier >= airport
    const hasHighTier = ['airport','space_station','megayacht','private_island','oil_empire','tech_megacorp']
      .some(pid => ownedProperties[pid]);
    if (!hasHighTier) return;
    // Clear expired investigation
    if (authorityInvestigationEndsAt > 0 && now >= authorityInvestigationEndsAt) {
      // 1–2 hr until next investigation
      const nextIn = (60 + Math.random() * 60) * 60_000;
      set({ authorityInvestigationEndsAt: 0, nextAuthorityInvestigationAt: now + nextIn });
      return;
    }
    // Trigger new investigation
    if (authorityInvestigationEndsAt === 0 && now >= nextAuthorityInvestigationAt) {
      const durationMs = (1 + Math.random() * 4) * 60_000; // 1–5 min
      const nextIn = (60 + Math.random() * 60) * 60_000;   // next check 1–2 hr later
      set({
        authorityInvestigationEndsAt: now + durationMs,
        nextAuthorityInvestigationAt: now + nextIn,
      });
    }
  },

  processLegalTick: () => {
    const s   = get();
    const now = Date.now();
    const updates: Partial<GameState> = {};
    const newNotifs = [...s.legalNotifications];

    // ── 1. Vault interest (every 60 min) ────────────────────────────────────
    if (s.legalVaultBalance > 0 && now - s.lastVaultInterestTick >= 60 * 60 * 1000 && !s.auditActive) {
      const ticksMissed   = Math.floor((now - s.lastVaultInterestTick) / (60 * 60 * 1000));
      const hourlyRate    = getVaultInterestRate(s.govTrust) / 24;
      const interest      = Math.floor(s.legalVaultBalance * hourlyRate * ticksMissed);
      if (interest > 0) {
        updates.legalVaultBalance   = s.legalVaultBalance + interest;
        updates.money               = s.money.add(interest);
        updates.totalEarned         = s.totalEarned.add(interest);
        updates.lastVaultInterestTick = now - ((now - s.lastVaultInterestTick) % (60 * 60 * 1000));
        newNotifs.unshift({ id: `interest_${now}`, type: 'vault_interest', title: 'Vault interest credited', body: `$${interest.toLocaleString()} earned from Legal Vault.`, t: now, read: false, severity: 'info' });
      } else {
        updates.lastVaultInterestTick = now;
      }
    }

    // ── 2. Tax overdue check ─────────────────────────────────────────────────
    if (s.taxBillAmount > 0 && now > s.taxDueAt && !s.auditActive) {
      const penalty    = Math.floor(s.taxBillAmount * 0.35);
      const totalOwed  = s.taxBillAmount + penalty;
      const canAfford  = s.money >= totalOwed;
      if (canAfford) {
        // Auto-collect with penalty + heavy trust hit
        const alreadyHasNotif = newNotifs.some(n => n.type === 'tax_overdue_penalty' && now - n.t < 60_000);
        if (!alreadyHasNotif) {
          updates.money         = (updates.money ?? s.money).subtract(totalOwed);
          updates.totalTaxPaid  = s.totalTaxPaid + totalOwed;
          updates.govTrust      = Math.max(0, s.govTrust - 15);
          updates.taxStreak     = 0;
          updates.taxDueAt      = now + 60 * 60 * 1000;
          updates.suspicionPoints = Math.min(100, s.suspicionPoints + 20);
          newNotifs.unshift({ id: `overdue_${now}`, type: 'tax_overdue_penalty', title: 'TAX OVERDUE — Auto-collected', body: `$${totalOwed.toLocaleString()} seized with 35% penalty. Trust −15. Pay on time next cycle.`, t: now, read: false, severity: 'danger' });
        }
      } else {
        // Can't pay → immediate audit
        if (!s.auditActive) {
          updates.auditActive     = true;
          updates.auditEndsAt     = now + 8 * 60 * 60 * 1000;
          updates.govTrust        = Math.max(0, s.govTrust - 25);
          updates.taxStreak       = 0;
          updates.suspicionPoints = Math.min(100, s.suspicionPoints + 40);
          newNotifs.unshift({ id: `audit_tax_${now}`, type: 'audit_triggered', title: 'AUDIT TRIGGERED', body: 'Could not collect overdue taxes. Your accounts are under full audit for 8 hours.', t: now, read: false, severity: 'danger' });
        }
      }
    }

    // ── 3. Audit resolution ──────────────────────────────────────────────────
    if (s.auditActive && now >= s.auditEndsAt) {
      // Audit fine: 25% of vault balance
      const fine = Math.floor(s.legalVaultBalance * 0.25);
      updates.auditActive      = false;
      updates.legalVaultBalance = Math.max(0, s.legalVaultBalance - fine);
      updates.suspicionPoints   = Math.max(0, s.suspicionPoints - 30);
      newNotifs.unshift({ id: `audit_end_${now}`, type: 'audit_resolved', title: 'Audit complete', body: `Audit concluded. Vault fine: $${fine.toLocaleString()}. Accounts unfrozen.`, t: now, read: false, severity: 'warning' });
    }

    // ── 4. Lifestyle check (every 6 hours) ──────────────────────────────────
    if (now - s.lastLifestyleCheck >= 6 * 60 * 60 * 1000 && !s.auditActive) {
      updates.lastLifestyleCheck = now;
      type FrontEntry = { level: number; launderUsedToday: number; lastDayReset: number };
      const netWorthEst = toNumberSafe(s.money) + (Object.entries(s.ownedProperties ?? {}) as [string, OwnedProperty][]).reduce((sum, [id, own]) => {
        const def = PROPERTY_CATALOG.find(p => p.id === id);
        return sum + ((def?.cost ?? 0) * own.count);
      }, 0);
      const frontEarnedPerDay = (Object.entries(s.ownedFronts) as [string, FrontEntry][]).reduce((sum, [id, f]) => {
        const def = FRONT_CATALOG.find(fd => fd.id === id);
        return sum + (def ? def.earnedIncomePerDay * f.level : 0);
      }, 0);
      const frontEarnedPerYear = frontEarnedPerDay * 365;
      // If net worth is more than 8x what fronts legitimately earn annually → suspicious
      if (frontEarnedPerYear > 0 && netWorthEst > frontEarnedPerYear * 8) {
        const suspGain = Math.min(15, Math.floor(Math.log10(netWorthEst / Math.max(1, frontEarnedPerYear)) * 5));
        updates.suspicionPoints = Math.min(100, s.suspicionPoints + suspGain);
        if (suspGain >= 8) {
          newNotifs.unshift({ id: `lifestyle_${now}`, type: 'suspicious_transaction', title: 'Lifestyle check failed', body: `Your assets far exceed what your fronts legitimately earn. Suspicion +${suspGain}. Upgrade fronts or reduce exposure.`, t: now, read: false, severity: 'warning' });
        }
      } else if (Object.keys(s.ownedFronts).length === 0 && netWorthEst > 500_000) {
        // No fronts at all with significant wealth → big suspicion
        updates.suspicionPoints = Math.min(100, s.suspicionPoints + 12);
        newNotifs.unshift({ id: `nofronts_${now}`, type: 'suspicious_transaction', title: 'No legitimate businesses', body: 'You have wealth but no front businesses to justify it. Suspicion rising rapidly. Buy a front to cover your tracks.', t: now, read: false, severity: 'danger' });
      }
      // Audit trigger from high suspicion
      const newSusp = updates.suspicionPoints ?? s.suspicionPoints;
      const inspectorBribed = s.bribedOfficials.includes('tax_inspector');
      if (newSusp >= 85 && !s.auditActive && !inspectorBribed) {
        updates.auditActive   = true;
        updates.auditEndsAt   = now + 8 * 60 * 60 * 1000;
        updates.govTrust      = Math.max(0, s.govTrust - 20);
        newNotifs.unshift({ id: `audit_susp_${now}`, type: 'audit_triggered', title: 'AUDIT TRIGGERED', body: 'Lifestyle check raised critical suspicion. Accounts under audit for 8 hours. Vault frozen.', t: now, read: false, severity: 'danger' });
      }
    }

    // ── 5. Suspicion natural decay (every 4 hours when trust >= 40) ─────────
    if (s.govTrust >= 40 && now - s.lastSuspicionDecay >= 4 * 60 * 60 * 1000 && s.suspicionPoints > 0) {
      updates.suspicionPoints   = Math.max(0, s.suspicionPoints - 8);
      updates.lastSuspicionDecay = now;
    } else if (now - s.lastSuspicionDecay >= 4 * 60 * 60 * 1000) {
      updates.lastSuspicionDecay = now;
    }

    // ── 6. Passive trust drift (every 12 hours — high trust decays slightly, low trust recovers slightly) ─
    if (now - s.lastTrustPassiveTick >= 12 * 60 * 60 * 1000) {
      updates.lastTrustPassiveTick = now;
      if (s.govTrust > 60 && Object.keys(s.ownedFronts).length === 0) {
        // No fronts → can't maintain high trust indefinitely
        updates.govTrust = Math.max(50, s.govTrust - 2);
      } else if (s.govTrust < 30 && Object.keys(s.ownedFronts).length > 0) {
        // Fronts + no criminal activity rebuilds trust slowly
        updates.govTrust = Math.min(30, s.govTrust + 3);
      }
    }

    // ── 7. Front income generation (hourly) ──────────────────────────────────
    if (Object.keys(s.ownedFronts).length > 0) {
      const hourMs = 60 * 60 * 1000;
      let frontIncome = 0;
      type FrontEntry2 = { level: number; launderUsedToday: number; lastDayReset: number };
      const updatedFronts = { ...s.ownedFronts };
      (Object.entries(s.ownedFronts) as [string, FrontEntry2][]).forEach(([id, f]) => {
        const def = FRONT_CATALOG.find(fd => fd.id === id);
        if (!def) return;
        // Reset daily launder cap
        if (now - f.lastDayReset >= 24 * 60 * 60 * 1000) {
          updatedFronts[id] = { ...f, launderUsedToday: 0, lastDayReset: now };
        }
        // Accumulate income since last tick
        const hoursTicked = (now - s.lastTrustPassiveTick) / hourMs;
        if (hoursTicked > 0) {
          frontIncome += def.earnedIncomePerDay * f.level / 24 * Math.min(hoursTicked, 24);
        }
      });
      if (frontIncome > 0) {
        updates.money       = (updates.money ?? s.money).add(frontIncome);
        updates.totalEarned = (updates.totalEarned ?? s.totalEarned).add(frontIncome);
        updates.ownedFronts = updatedFronts;
      }
    }

    // ── 8. Update hourly tax bill (government auto-assesses your empire) ────
    {
      type FrontEntry3 = { level: number; launderUsedToday: number; lastDayReset: number };
      const hourlyIncome = Math.floor(s.incomePerSecond() * 3600);
      const shielded = (Object.entries(s.ownedFronts) as [string, FrontEntry3][]).reduce((sum, [id, f]) => {
        const def = FRONT_CATALOG.find(fd => fd.id === id);
        return sum + (def ? def.taxShieldPerHour * f.level : 0);
      }, 0);
      const taxable = Math.max(0, hourlyIncome - shielded);
      const bill = Math.floor(taxable * getTaxRate(updates.govTrust ?? s.govTrust));
      if (bill !== s.taxBillAmount) {
        updates.taxBillAmount = bill;
        // Fire an assessment notification when a new bill is generated (once per hour)
        const lastAssessNotif = newNotifs.find(n => n.type === 'tax_assessment');
        if (!lastAssessNotif && bill > 0 && now >= s.taxDueAt - 60 * 60 * 1000 + 5_000) {
          newNotifs.unshift({ id: `assess_${now}`, type: 'tax_assessment', title: 'Tax assessment issued', body: `Empire earning $${hourlyIncome.toLocaleString()}/hr — $${shielded.toLocaleString()} sheltered. Tax bill: $${bill.toLocaleString()}.`, t: now, read: false, severity: 'info' });
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      updates.legalNotifications = newNotifs.slice(0, 30);
      set(updates as any);
    } else if (newNotifs.length !== s.legalNotifications.length) {
      set({ legalNotifications: newNotifs.slice(0, 30) });
    }
  },

  dismissAchievement: () => set({ pendingAchievement: null }),

  dismissOfflineEarnings: () => set({ offlineEarnings: null, offlineSeconds: null }),

  setHasHydrated: (v) => set({ _hasHydrated: v }),
  setAnalyticsConsent: (v: boolean) => set({ analyticsConsent: v }),
  setMusicEnabled:    (v: boolean) => set({ musicEnabled: v }),
  setSfxEnabled:      (v: boolean) => set({ sfxEnabled: v }),
  setHapticsEnabled:  (v: boolean) => set({ hapticsEnabled: v }),
  setReducedMotion:   (v: boolean) => set({ reducedMotion: v }),
  advanceTutorial: () => set((s: GameState) => ({ tutorialStep: s.tutorialStep + 1 })),
  resetTutorial:   () => set({ tutorialStep: 0 }),
  setNotificationsEnabled: (v: boolean) => set({ notificationsEnabled: v }),

  _checkAchievements: () => {
    const s = get();
    const totalProps = Object.values(s.ownedProperties).reduce((n, p) => n + p.count, 0);
    const checks: Record<string, boolean> = {
      first_purchase: totalProps >= 1,
      earn_1k:        s.totalEarned.gte(1_000),
      earn_100k:      s.totalEarned.gte(100_000),
      earn_1m:        s.totalEarned.gte(1_000_000),
      earn_1b:        s.totalEarned.gte(1_000_000_000),
      earn_1t:        s.totalEarned.gte(1_000_000_000_000),
      own_5:          totalProps >= 5,
      own_25:         totalProps >= 25,
      own_100:        totalProps >= 100,
      hire_manager:   Object.values(s.ownedProperties).some(p => p.hasManager),
      upgrade_5:      s.totalUpgradesDone >= 5,
      buy_upgrade:    s.purchasedUpgrades.length >= 1,
      prestige_1:      s.prestigeCount >= 1,
      space_station:   !!s.ownedProperties['space_station'],
      megayacht:       !!s.ownedProperties['megayacht'],
      private_island:  !!s.ownedProperties['private_island'],
      oil_empire:      !!s.ownedProperties['oil_empire'],
      tech_megacorp:   !!s.ownedProperties['tech_megacorp'],
      tap_100:         false, // legacy — tap removed
    };
    // Collect ALL newly earned achievements in one batch (don't break after first)
    const newlyUnlocked: AchievementDef[] = [];
    for (const [id, met] of Object.entries(checks)) {
      if (met && !s.unlockedAchievements.includes(id)) {
        const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
        if (def) newlyUnlocked.push(def);
      }
    }
    if (newlyUnlocked.length === 0) return;

    const totalReward = newlyUnlocked.reduce((sum, d) => sum + d.reward, 0);
    const newIds      = newlyUnlocked.map(d => d.id);
    // Show the highest-reward achievement first in the toast queue
    const toastDef   = newlyUnlocked.reduce((best, d) => d.reward > best.reward ? d : best, newlyUnlocked[0]);

    set(prev => ({
      unlockedAchievements: [...prev.unlockedAchievements, ...newIds],
      // Decimal + number silently string-concatenates (Decimal.valueOf()
      // returns toString(), so `+` coerces to string addition) — this was
      // corrupting money/totalEarned into strings the moment the FIRST
      // achievement unlocked, which is why it crashed so early and so
      // consistently across totally unrelated test runs.
      money:                prev.money.add(totalReward),
      totalEarned:          prev.totalEarned.add(totalReward),
      pendingAchievement:   prev.pendingAchievement ?? toastDef,
    }));
  },

  // ─── Stock Market Actions ────────────────────────────────────────────────────

  buyStock: (stockId, shares) => {
    const state = get();
    const sp = state.stockPrices[stockId];
    if (!sp || shares <= 0) return false;
    const cost = sp.price * shares * 1.02; // 2% transaction fee
    if (state.money < cost) return false;

    // Update weighted average cost basis
    const prevHeld = state.stockHoldings[stockId] || 0;
    const prevAvg  = state.stockAvgCost[stockId]  || sp.price;
    const newHeld  = prevHeld + shares;
    const newAvg   = (prevAvg * prevHeld + sp.price * shares) / newHeld;

    const stockDef = STOCK_CATALOG.find(s => s.id === stockId);
    set(s => ({
      money: s.money.subtract(cost),
      stockHoldings: { ...s.stockHoldings, [stockId]: newHeld },
      stockAvgCost:  { ...s.stockAvgCost,  [stockId]: newAvg  },
    }));
    get()._logTx('stock_buy', `Bought ${shares}× ${stockDef?.name ?? stockId}`, -cost);
    return true;
  },

  sellStock: (stockId, shares) => {
    const state = get();
    const sp   = state.stockPrices[stockId];
    const held = state.stockHoldings[stockId] || 0;
    if (!sp || shares <= 0 || held < shares) return false;

    const revenue   = sp.price * shares * 0.98;                       // 2% fee
    const avgCost   = state.stockAvgCost[stockId] ?? sp.price;        // actual purchase price/share
    const costBasis = avgCost * shares;
    const profit    = revenue - costBasis;

    const newHeld    = held - shares;
    const newHoldings = { ...state.stockHoldings };
    const newAvgCost  = { ...state.stockAvgCost };
    if (newHeld <= 0) {
      delete newHoldings[stockId];
      delete newAvgCost[stockId];
    } else {
      newHoldings[stockId] = newHeld;
      // avg cost per share doesn't change on a partial sell
    }

    const stockDef2 = STOCK_CATALOG.find(s => s.id === stockId);
    set(s => ({
      money:            s.money.add(revenue),
      totalEarned:      s.totalEarned.add(Math.max(0, profit)),
      totalStockProfit: s.totalStockProfit + profit,
      stockHoldings:    newHoldings,
      stockAvgCost:     newAvgCost,
    }));
    get()._logTx('stock_sell', `Sold ${shares}× ${stockDef2?.name ?? stockId}`, revenue);
    return true;
  },

  sellAllStocks: () => {
    const state = get();
    let revenue = 0;
    let profit  = 0;
    for (const [id, shares] of Object.entries(state.stockHoldings) as [string, number][]) {
      const sp = state.stockPrices[id];
      if (!sp || shares <= 0) continue;
      const saleRevenue = sp.price * shares * 0.98; // 2% fee, same as sellStock
      const avgCost     = state.stockAvgCost[id] ?? sp.price;
      revenue += saleRevenue;
      profit  += saleRevenue - avgCost * shares;
    }
    if (revenue <= 0) return { revenue: 0, profit: 0 };

    set((s: GameState) => ({
      money:            s.money.add(revenue),
      totalEarned:      s.totalEarned.add(Math.max(0, profit)),
      totalStockProfit: s.totalStockProfit + profit,
      stockHoldings:    {},
      stockAvgCost:     {},
    }));
    get()._logTx('stock_sell', 'Liquidated entire portfolio', revenue);
    return { revenue, profit };
  },

  tickStocks: () => {
    const now = Date.now();
    const state = get();
    if (now - state.lastStockTick < 15_000) return; // every 15s
    const newPrices: typeof state.stockPrices = {};
    for (const stock of STOCK_CATALOG) {
      const cur = state.stockPrices[stock.id] || { price: stock.basePrice, history: Array(20).fill(stock.basePrice) };
      const newPrice = nextStockPrice(cur.price, stock.basePrice, stock.volatility);
      const newHistory = [...cur.history.slice(1), newPrice];
      newPrices[stock.id] = { price: newPrice, history: newHistory };
    }
    set({ stockPrices: newPrices, lastStockTick: now });
  },

  claimDividends: () => {
    const state = get();
    const now = Date.now();
    if (now - state.lastDividendTick < 600_000) return 0; // every 10 min
    let total = 0;
    for (const [id, shares] of Object.entries(state.stockHoldings)) {
      const def = STOCK_CATALOG.find(s => s.id === id);
      const sp = state.stockPrices[id];
      if (!def || !sp) continue;
      total += sp.price * shares * def.dividendPct;
    }
    if (total <= 0) return 0;
    set(s => ({
      money: s.money.add(total),
      totalEarned: s.totalEarned.add(total),
      totalStockProfit: s.totalStockProfit + total,
      lastDividendTick: now,
    }));
    return total;
  },

  // ─── Enterprise Merger Actions ───────────────────────────────────────────────

  mergeToEnterprise: (propertyId) => {
    const state = get();
    if (state.enterprises.includes(propertyId)) return false;
    const owned = state.ownedProperties[propertyId];
    if (!owned || owned.count < 10) return false;
    const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
    if (!def) return false;
    const mergeCost = def.cost * 5; // costs 5× base price
    if (state.money < mergeCost) return false;
    set(s => ({
      money: s.money.subtract(mergeCost),
      enterprises: [...s.enterprises, propertyId],
      xp: s.xp + 500,
    }));
    return true;
  },

  // ─── Contract Actions ────────────────────────────────────────────────────────

  acceptContract: (contractId) => {
    const state = get();
    if (state.activeContracts.length >= 3) return false;
    if (state.activeContracts.some(c => c.contractId === contractId)) return false;
    if (state.completedContractIds.includes(contractId)) return false;
    const def = CONTRACT_CATALOG.find(c => c.id === contractId);
    if (!def) return false;
    // Upfront cost gate
    if ((def.upfrontCost ?? 0) > 0 && state.money < def.upfrontCost!) return false;

    // Snapshot start value for delta-based tracking (delta types only)
    let startValue = 0;
    if      (def.requirementType === 'totalEarned')     startValue = state.totalEarned;
    else if (def.requirementType === 'transportEarned') startValue = state.totalTransportEarned ?? 0;
    // Current-state metrics (fleetCount, fleetIncome, activeRoutes, ips, etc.) snapshot at 0

    const upfront = def.upfrontCost ?? 0;
    set(s => ({
      money:           s.money.subtract(upfront),
      activeContracts: [...s.activeContracts, { contractId, acceptedAt: Date.now(), startValue }],
    }));
    return true;
  },

  abandonContract: (contractId) => {
    set(s => ({
      activeContracts: s.activeContracts.filter(c => c.contractId !== contractId),
    }));
  },

  checkContracts: () => {
    const state = get();
    const now = Date.now();
    let changed = false;
    const remaining: ActiveContract[] = [];
    const newCompleted = [...state.completedContractIds];
    let bonusCash = 0;
    let bonusXp = 0;


    for (const ac of (state.activeContracts ?? [])) {
      const def = CONTRACT_CATALOG.find(c => c.id === ac.contractId);
      if (!def) continue;

      // Expired — drop silently
      if (now - ac.acceptedAt > def.durationMs) { changed = true; continue; }

      // Compute current progress value
      let currentValue = 0;
      switch (def.requirementType) {
        case 'totalEarned':    currentValue = state.totalEarned; break;
        case 'transportEarned': currentValue = state.totalTransportEarned ?? 0; break;
        case 'ips':            currentValue = state.incomePerSecond(); break;
        case 'propertyCount':  currentValue = Object.values(state.ownedProperties).reduce((s, p) => s + p.count, 0); break;
        case 'netWorth':       currentValue = state.netWorth(); break;
        case 'stockValue':     currentValue = state.stockPortfolioValue(); break;
        case 'fleetIncome':    currentValue = state.transportIncomePerSec(); break;
        case 'activeRoutes':   currentValue = (state.activeRoutes ?? []).length; break;
        case 'fleetCount':
          if (def.requiresCategory) {
            currentValue = Object.entries(state.ownedFleets).reduce((s: number, [fid, e]: [string, any]) => {
              if (!e?.count) return s;
              const fd = FLEET_CATALOG.find(f => f.id === fid);
              return fd?.category === def.requiresCategory ? s + e.count : s;
            }, 0);
          } else {
            currentValue = Object.values(state.ownedFleets).reduce((s: number, e: any) => s + (e?.count ?? 0), 0);
          }
          break;
      }

      const progress = getContractProgress(def, currentValue, ac.startValue);
      if (progress >= def.requirementValue) {
        changed = true;
        newCompleted.push(ac.contractId);
        bonusCash += def.rewardCash;
        bonusXp += def.rewardXP;
      } else {
        remaining.push(ac);
      }
    }

    if (changed) {
      set(s => ({
        activeContracts:     remaining,
        completedContractIds: newCompleted,
        money:               s.money.add(bonusCash),
        totalEarned:         s.totalEarned.add(bonusCash),
        xp:                  s.xp + bonusXp,
      }));
      if (bonusCash > 0) get()._logTx('contract', 'Contract completed', bonusCash);
    }
  },

  // ─── Advisor Actions ──────────────────────────────────────────────────────────

  hireAdvisor: (advisorId) => {
    const state = get();
    if (state.hiredAdvisors.includes(advisorId)) return false;
    const def = ADVISOR_CATALOG.find(a => a.id === advisorId);
    if (!def || state.money < def.cost) return false;
    set(s => ({
      money: s.money.subtract(def.cost),
      hiredAdvisors: [...s.hiredAdvisors, advisorId],
    }));
    return true;
  },

  paySalaries: () => {
    const { hiredAdvisors, lastSalaryTick } = get();
    const now = Date.now();
    const ticksPassed = Math.floor((now - lastSalaryTick) / 60_000); // every 60s = "1 month"
    if (ticksPassed < 1) return;
    const totalSalary = hiredAdvisors.reduce((sum, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return sum + (a?.monthlySalary ?? 0) * ticksPassed;
    }, 0);
    set(s => ({
      money: Decimal.max(D(0), s.money.subtract(totalSalary)),
      lastSalaryTick: now,
    }));
  },

  // ─── Research Actions ─────────────────────────────────────────────────────────

  startResearch: (researchId) => {
    const state = get();
    if (state.activeResearch) return false; // one at a time
    const def = RESEARCH_CATALOG.find(r => r.id === researchId);
    if (!def) return false;
    // Prerequisites must have been completed at least once
    if (!def.requires.every(req => state.completedResearch.includes(req))) return false;

    // Apply advisor research discount
    const discount = state.hiredAdvisors.reduce((acc, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return acc + (a?.researchDiscount ?? 0);
    }, 0);
    // Also research nodes that give discount
    const researchDiscount = state.completedResearch.reduce((acc, id) => {
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return acc + (r?.costDiscount ?? 0);
    }, 0);
    const totalDiscount = Math.min(discount + researchDiscount, 0.80);
    const cost = Math.floor(def.cost * (1 - totalDiscount));
    if (state.money < cost) return false;

    // Apply prestige research speed bonus
    const prestigeSpeedMult = state.purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc * (u?.researchSpeedMult ?? 1);
    }, 1);
    const durationMs = Math.floor(def.durationSec * 1000 * prestigeSpeedMult);

    set(s => ({
      money: s.money.subtract(cost),
      activeResearch: { id: researchId, completesAt: Date.now() + durationMs },
    }));
    return true;
  },

  cancelResearch: () => {
    // Forfeit: no refund — the time and money already spent are gone
    set({ activeResearch: null });
  },

  checkResearchComplete: () => {
    const { activeResearch } = get();
    if (!activeResearch || Date.now() < activeResearch.completesAt) return;
    const def = RESEARCH_CATALOG.find(r => r.id === activeResearch.id);
    const BOOST_MS: Record<number, number> = { 1: 2 * 3_600_000, 2: 4 * 3_600_000, 3: 8 * 3_600_000 };
    const boostMs = BOOST_MS[def?.tier ?? 1] ?? 2 * 3_600_000;
    set(s => ({
      completedResearch: s.completedResearch.includes(activeResearch.id)
        ? s.completedResearch
        : [...s.completedResearch, activeResearch.id],
      activeBoosts: { ...s.activeBoosts, [activeResearch.id]: Date.now() + boostMs },
      activeResearch: null,
    }));
  },

  // ─── Synergy activation ───────────────────────────────────────────────────────

  activateSynergy: (id: string) => {
    const { ownedProperties, ownedFleets, activeSynergies } = get();
    const syn = SYNERGIES.find(s => s.id === id);
    if (!syn) return false;
    const propsOwned  = syn.requiredProperties.every(pid => ownedProperties[pid]);
    const fleetsOwned = (syn.requiredFleets ?? []).every(fid => (ownedFleets[fid] as any)?.count > 0);
    if (!propsOwned || !fleetsOwned) return false;
    const expiresAt = Date.now() + syn.durationMin * 60_000;
    set({ activeSynergies: { ...activeSynergies, [id]: expiresAt } });
    return true;
  },

  autoActivateSynergy: () => {
    const { ownedProperties, ownedFleets, activeSynergies } = get();
    const now = Date.now();
    const anyActive = SYNERGIES.some(s => (activeSynergies[s.id] ?? 0) > now);
    if (anyActive) return;
    const eligible = SYNERGIES.filter(s =>
      s.requiredProperties.every(pid => ownedProperties[pid]) &&
      (s.requiredFleets ?? []).every(fid => (ownedFleets[fid] as any)?.count > 0) &&
      (activeSynergies[s.id] ?? 0) <= now
    );
    if (eligible.length === 0) return;
    const syn = eligible[Math.floor(Math.random() * eligible.length)];
    const expiresAt = now + syn.durationMin * 60_000;
    set({ activeSynergies: { ...activeSynergies, [syn.id]: expiresAt } });
  },

  // ─── Economic Cycle ───────────────────────────────────────────────────────────

  advanceEconomicPhase: () => {
    const { economicPhase, economicPhaseEndsAt } = get();
    if (Date.now() < economicPhaseEndsAt) return;
    const next = ECONOMIC_PHASES[economicPhase].next;
    const dur  = ECONOMIC_PHASES[next].durationSec * 1000;
    set({ economicPhase: next, economicPhaseEndsAt: Date.now() + dur });
  },

  // ─── Reputation ───────────────────────────────────────────────────────────────

  tickReputation: () => {
    // Natural decay: -0.3 rep per tick (called every 60s)
    set(s => ({ reputation: Math.max(0, Math.min(100, s.reputation - 0.3)) }));
  },

  donateToCharity: (amount) => {
    const { money } = get();
    if (money < amount || amount <= 0) return;
    // +1 rep per $5K donated, capped at +20 per donation
    const repGain = Math.min(20, Math.floor(amount / 5_000));
    set(s => ({
      money: s.money.subtract(amount),
      reputation: Math.min(100, s.reputation + repGain),
    }));
  },

  runPRCampaign: () => {
    const PR_COST = 2_000_000;
    const { money } = get();
    if (money < PR_COST) return false;
    set(s => ({
      money: s.money.subtract(PR_COST),
      reputation: Math.min(100, s.reputation + 15),
    }));
    return true;
  },

  // ─── Global Expansion ─────────────────────────────────────────────────────────

  unlockRegion: (regionId) => {
    const state = get();
    if (state.unlockedRegions.includes(regionId)) return false;
    const def = REGION_CATALOG.find(r => r.id === regionId);
    if (!def) return false;

    // Apply prestige region discount
    const prestigeDiscount = state.purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc + (u?.regionDiscount ?? 0);
    }, 0);
    const cost = Math.ceil(def.unlockCost * (1 - Math.min(prestigeDiscount, 0.60)));
    if (state.money < cost) return false;

    set(s => ({
      money: s.money.subtract(cost),
      unlockedRegions: [...s.unlockedRegions, regionId],
    }));
    return true;
  },

  // ─── Special Operations ───────────────────────────────────────────────────────

  startOperation: (opId) => {
    const state = get();
    const def = OPERATION_CATALOG.find(o => o.id === opId);
    if (!def) return false;
    if (state.money < def.cost) return false;
    // Only 3 concurrent ops
    if (state.activeOperations.length >= 3) return false;
    if (state.activeOperations.some(o => o.id === opId)) return false;

    const payout = Math.floor(def.cost * def.payoutMult);
    set(s => ({
      money: s.money.subtract(def.cost),
      activeOperations: [
        ...s.activeOperations,
        { id: opId, completesAt: Date.now() + def.durationSec * 1000, payout },
      ],
    }));
    return true;
  },

  checkOperations: () => {
    const state = get();
    const now = Date.now();
    const remaining: typeof state.activeOperations = [];
    let moneyDelta = 0;
    let totalEarnedDelta = 0;
    let repDelta = 0;

    for (const op of (state.activeOperations ?? [])) {
      if (now < op.completesAt) { remaining.push(op); continue; }
      const def = OPERATION_CATALOG.find(o => o.id === op.id)!;
      const busted = Math.random() < def.riskPct;
      if (busted) {
        const penalty = Math.floor(op.payout / def.payoutMult * def.bustPenaltyMult);
        moneyDelta -= penalty;
        repDelta -= def.bustRepHit;
      } else {
        moneyDelta += op.payout;
        totalEarnedDelta += op.payout;
        repDelta -= def.reputationHit;
      }
    }

    if (remaining.length !== state.activeOperations.length || moneyDelta !== 0 || repDelta !== 0) {
      set(s => ({
        activeOperations: remaining,
        money: Decimal.max(D(0), s.money.add(moneyDelta)),
        totalEarned: s.totalEarned.add(Math.max(0, totalEarnedDelta)),
        reputation: Math.max(0, Math.min(100, s.reputation + repDelta)),
      }));
    }
  },

  // ─── Prestige Upgrades ────────────────────────────────────────────────────────

  buyPrestigeUpgrade: (upgradeId) => {
    const state = get();
    if (state.purchasedPrestigeUpgrades.includes(upgradeId)) return false;
    const def = PRESTIGE_UPGRADES.find(u => u.id === upgradeId);
    if (!def || state.prestigeTokens < def.tokenCost) return false;
    set(s => ({
      prestigeTokens: s.prestigeTokens - def.tokenCost,
      purchasedPrestigeUpgrades: [...s.purchasedPrestigeUpgrades, upgradeId],
    }));
    return true;
  },

  // ─── Venture Capital ──────────────────────────────────────────────────────────

  investInVenture: (ventureId, amount) => {
    const state = get();
    const def = VENTURE_CATALOG.find(v => v.id === ventureId);
    if (!def) return false;
    if (amount < def.minInvest || amount > def.maxInvest) return false;
    if (state.money < amount) return false;
    if (state.activeVentures.length >= 3) return false;
    if (state.activeVentures.some(v => v.ventureId === ventureId)) return false;

    const instance: ActiveVenture = {
      instanceId: `${ventureId}_${Date.now()}`,
      ventureId,
      investedAt: Date.now(),
      amount,
    };
    set(s => ({
      money: s.money.subtract(amount),
      activeVentures: [...s.activeVentures, instance],
    }));
    return true;
  },

  checkVentures: () => {
    const state = get();
    const now = Date.now();
    const remaining: ActiveVenture[] = [];
    let moneyDelta = 0;
    let totalEarnedDelta = 0;
    let profitDelta = 0;
    let resolved = 0;

    for (const av of (state.activeVentures ?? [])) {
      const def = VENTURE_CATALOG.find(v => v.id === av.ventureId);
      if (!def) continue;
      const doneAt = av.investedAt + def.durationHours * 3_600_000;
      if (now < doneAt) { remaining.push(av); continue; }

      resolved++;
      const success = Math.random() < def.successPct;
      if (success) {
        const returnMult = def.minReturn + Math.random() * (def.maxReturn - def.minReturn);
        const payout = Math.floor(av.amount * returnMult);
        const profit = payout - av.amount;
        moneyDelta += payout;
        totalEarnedDelta += profit;
        profitDelta += profit;
      }
      // On failure: money was already deducted, nothing added
    }

    if (resolved > 0) {
      set(s => ({
        activeVentures: remaining,
        money: s.money.add(moneyDelta),
        totalEarned: s.totalEarned.add(Math.max(0, totalEarnedDelta)),
        totalVentureProfit: s.totalVentureProfit + profitDelta,
        completedVentureCount: s.completedVentureCount + resolved,
      }));
    }
  },

  // ─── Income Surge Helper ──────────────────────────────────────────────────────

  addSurge: (mult, durationMs) => {
    const expiresAt = Date.now() + durationMs;
    set(s => ({
      // Prune expired surges and append the new one
      activeSurges: [
        ...s.activeSurges.filter(surge => surge.expiresAt > Date.now()),
        { mult, expiresAt },
      ],
    }));
  },

  // ─── Black Market ─────────────────────────────────────────────────────────────

  refreshBlackMarket: () => {
    const state = get();
    const seed = Math.floor(Math.random() * 100_000);
    // Running hot earns underworld trust: a 4th deal slot at heat >= 60
    const dealCount = (state.heat ?? 0) >= 60 ? 4 : 3;
    const deals = generateBlackMarketDeals(
      state.incomePerSecond(),
      state.money,
      state.stockPrices,
      seed,
      dealCount,
    );
    set({
      blackMarketDeals: deals,
      blackMarketRefreshAt: Date.now() + DEAL_REFRESH_SEC * 1000,
      blackMarketSeed: seed,
      bmRerollCount: 0,
    });
  },

  rerollBlackMarket: () => {
    const state = get();
    // Pay the fixer for a fresh slate — cost doubles per re-roll this cycle
    const cost = Math.max(5_000, state.incomePerSecond() * 60) * Math.pow(2, state.bmRerollCount ?? 0);
    if (state.money < cost) return false;

    const seed = Math.floor(Math.random() * 100_000);
    const dealCount = (state.heat ?? 0) >= 60 ? 4 : 3;
    const deals = generateBlackMarketDeals(
      state.incomePerSecond(),
      state.money,
      state.stockPrices,
      seed,
      dealCount,
    );
    set((s: GameState) => ({
      money: s.money.subtract(cost),
      blackMarketDeals: deals,
      blackMarketSeed: seed,
      bmRerollCount: (s.bmRerollCount ?? 0) + 1,
      // Natural refresh timer keeps running — re-rolls don't extend it
    }));
    get()._logTx('blackmarket', 'Paid off the fixer for new deals', -cost);
    return true;
  },

  checkBlackMarketRefresh: () => {
    const state = get();
    if (Date.now() >= state.blackMarketRefreshAt) {
      get().refreshBlackMarket();
    }
  },

  buyBlackMarketDeal: (dealId) => {
    const state = get();
    const deal = state.blackMarketDeals.find(d => d.id === dealId);
    if (!deal) return false;
    if (state.money < deal.cost) return false;

    let extra: Partial<GameState> = {};

    switch (deal.type) {
      case 'cash_drop': {
        extra = {
          money: state.money.subtract(deal.cost).add(deal.payload),
          totalEarned: state.totalEarned.add(deal.payload),
        };
        break;
      }
      case 'stock_dump': {
        if (!deal.stockId) return false;
        const sp = state.stockPrices[deal.stockId];
        if (!sp) return false;
        const shares = deal.payload;
        const prevHeld = state.stockHoldings[deal.stockId] || 0;
        const prevAvg  = state.stockAvgCost[deal.stockId] || 0;
        const paidPerShare = deal.cost / shares;
        const newAvg = prevHeld > 0
          ? (prevAvg * prevHeld + paidPerShare * shares) / (prevHeld + shares)
          : paidPerShare;
        extra = {
          money: state.money.subtract(deal.cost),
          stockHoldings: { ...state.stockHoldings, [deal.stockId]: prevHeld + shares },
          stockAvgCost:  { ...state.stockAvgCost,  [deal.stockId]: newAvg },
        };
        break;
      }
      case 'rep_boost': {
        extra = {
          money: state.money.subtract(deal.cost),
          reputation: Math.min(100, state.reputation + deal.payload),
        };
        break;
      }
      case 'research_skip': {
        if (!state.activeResearch) return false;
        const _skipDef1 = RESEARCH_CATALOG.find(r => r.id === state.activeResearch!.id);
        const _skipMs1: Record<number, number> = { 1: 2*3_600_000, 2: 4*3_600_000, 3: 8*3_600_000 };
        extra = {
          money: state.money.subtract(deal.cost),
          activeResearch: null,
          completedResearch: state.completedResearch.includes(state.activeResearch.id) ? state.completedResearch : [...state.completedResearch, state.activeResearch.id],
          activeBoosts: { ...state.activeBoosts, [state.activeResearch.id]: Date.now() + (_skipMs1[_skipDef1?.tier ?? 1] ?? 2*3_600_000) },
        };
        break;
      }
      case 'property_discount': {
        extra = {
          money: state.money.subtract(deal.cost),
          propertyDiscountPct: deal.payload,
          propertyDiscountExpiry: Date.now() + 120_000, // 2 min to use it
        };
        break;
      }
      case 'income_surge': {
        const mult    = deal.payload >> 16;
        const minutes = deal.payload & 0xFFFF;
        extra = { money: state.money.subtract(deal.cost) };
        // Apply surge after set() via addSurge
        setTimeout(() => get().addSurge(mult, minutes * 60_000), 0);
        break;
      }
      default: return false;
    }

    // Remove purchased deal, apply rep cost
    const repCost = deal.repCost ?? 0;
    set(s => ({
      ...extra,
      reputation: Math.max(0, (extra.reputation !== undefined ? extra.reputation as number : s.reputation) - repCost),
      blackMarketDeals: s.blackMarketDeals.filter(d => d.id !== dealId),
    }));
    return true;
  },

  // ─── Power Cards ──────────────────────────────────────────────────────────────

  checkPowerCardReady: () => {
    // No-op — readiness is purely derived from powerCardActiveSec >= CARD_DRAW_INTERVAL_SEC.
    // The tick() function accumulates active seconds; this check is a no-op kept for the
    // game-loop call site.
  },

  claimPowerCard: () => {
    const state = get();
    if (state.powerCardActiveSec < CARD_DRAW_INTERVAL_SEC) return;

    const card = drawRandomCard();
    const now  = Date.now();
    const ips  = state.incomePerSecond();

    // Apply effect immediately; reset the active-seconds counter for the next card
    let updates: Partial<GameState> = { drawnCard: card, lastPowerCardTime: now, powerCardActiveSec: 0 };

    const ef = card.effect;
    switch (ef.type) {
      case 'income_boost':
        // Use addSurge so multiple boost sources stack correctly
        get().addSurge(ef.mult, ef.durationMin * 60_000);
        break;
      case 'cash_bonus': {
        const cash = ips * 60 * ef.ipsMinutes;
        updates.money       = state.money.add(cash);
        updates.totalEarned = state.totalEarned.add(cash);
        break;
      }
      case 'rep_boost':
        updates.reputation = Math.min(100, state.reputation + ef.amount);
        break;
      case 'stock_pump': {
        const newPrices = { ...state.stockPrices };
        for (const [id, sp] of Object.entries(newPrices)) {
          const newPrice = Math.round(sp.price * (1 + ef.pct) * 100) / 100;
          newPrices[id] = { ...sp, price: newPrice, history: [...sp.history, newPrice].slice(-20) };
        }
        updates.stockPrices = newPrices;
        break;
      }
      case 'prestige_token':
        updates.prestigeTokens = state.prestigeTokens + ef.count;
        break;
      case 'research_skip':
        if (state.activeResearch) {
          const _skipDef2 = RESEARCH_CATALOG.find(r => r.id === state.activeResearch!.id);
          const _skipMs2: Record<number, number> = { 1: 2*3_600_000, 2: 4*3_600_000, 3: 8*3_600_000 };
          updates.activeResearch    = null;
          updates.completedResearch = state.completedResearch.includes(state.activeResearch.id) ? state.completedResearch : [...state.completedResearch, state.activeResearch.id];
          updates.activeBoosts      = { ...state.activeBoosts, [state.activeResearch.id]: Date.now() + (_skipMs2[_skipDef2?.tier ?? 1] ?? 2*3_600_000) };
        }
        break;
      case 'clear_debt':
        updates.loans = [];
        break;
      case 'venture_jackpot': {
        // Resolve all active ventures as max-return success
        let moneyDelta = 0;
        let earnedDelta = 0;
        let profitDelta = 0;
        for (const av of (state.activeVentures ?? [])) {
          const def = VENTURE_CATALOG.find(v => v.id === av.ventureId);
          if (!def) continue;
          const payout = Math.floor(av.amount * def.maxReturn);
          moneyDelta += payout;
          earnedDelta += payout - av.amount;
          profitDelta += payout - av.amount;
        }
        updates.activeVentures      = [];
        updates.money               = state.money.add(moneyDelta);
        updates.totalEarned         = state.totalEarned.add(Math.max(0, earnedDelta));
        updates.totalVentureProfit  = state.totalVentureProfit + profitDelta;
        updates.completedVentureCount = state.completedVentureCount + state.activeVentures.length;
        break;
      }
      case 'dividend_flood': {
        // Pay 10× the normal dividend payout
        let dividend = 0;
        for (const stock of STOCK_CATALOG) {
          const held  = state.stockHoldings[stock.id] || 0;
          const price = state.stockPrices[stock.id]?.price ?? stock.basePrice;
          dividend += held * price * stock.dividendPct * 10;
        }
        updates.money       = state.money.add(dividend);
        updates.totalEarned = state.totalEarned.add(dividend);
        break;
      }
      case 'xp_boost':
        updates.xp = state.xp + ef.amount;
        break;
    }

    set(updates as any);
  },

  dismissPowerCard: () => set({ drawnCard: null }),

  // ─── CEO Events ───────────────────────────────────────────────────────────────

  tryFireCeoEvent: () => {
    const state = get();
    if (state.activeCeoEvent) return; // one at a time
    const secsAgo = (Date.now() - state.lastCeoEventTime) / 1000;
    if (secsAgo < CEO_EVENT_MIN_INTERVAL_SEC) return;
    if (Math.random() > CEO_EVENT_FIRE_CHANCE) return;

    const event = drawCeoEvent(state.completedCeoEventIds);
    if (!event) return;
    set({ activeCeoEvent: event });
  },

  respondToCeoEvent: (accept) => {
    const state = get();
    if (!state.activeCeoEvent) return;
    const ev  = state.activeCeoEvent;
    const ips = state.incomePerSecond();
    const now = Date.now();
    const ef  = accept ? ev.acceptEffect : ev.declineEffect;

    let updates: Partial<GameState> = {
      activeCeoEvent:       null,
      lastCeoEventTime:     now,
      completedCeoEventIds: [...state.completedCeoEventIds, ev.id],
    };

    // Apply reputation cost for accepting shady deals
    if (accept && (ev.id === 'gov_contract' || ev.id === 'overseas_deal' || ev.id === 'ipo_rumor' || ev.id === 'whistleblower')) {
      const repHit = ev.id === 'overseas_deal' ? -18 : ev.id === 'gov_contract' ? -10 : ev.id === 'ipo_rumor' ? -8 : 0;
      updates.reputation = Math.max(0, state.reputation + repHit);
    }
    if (!accept && ev.id === 'whistleblower') {
      updates.reputation = Math.max(0, state.reputation - 20);
    }

    switch (ef.type) {
      case 'cash_mult_ips': {
        const cash = ips * 60 * ef.ipsMinutes;
        // Charity gala costs money on accept
        const isCost = accept && (ev.id === 'charity_gala');
        if (isCost) {
          updates.money       = Decimal.max(D(0), state.money.subtract(cash * 0.5));
        } else {
          updates.money       = state.money.add(cash);
          updates.totalEarned = state.totalEarned.add(cash);
        }
        // Settle whistleblower payout
        if (accept && ev.id === 'whistleblower') {
          const settleCost = ips * 60 * 15;
          updates.money = Decimal.max(D(0), state.money.subtract(settleCost));
          updates.reputation = state.reputation; // no rep hit
        }
        // Activist investor money
        if (accept && ev.id === 'activist_investor') {
          updates.money       = state.money.add(cash);
          updates.totalEarned = state.totalEarned.add(cash);
          updates.reputation  = Math.max(0, state.reputation - 15);
        }
        break;
      }
      case 'income_boost':
        get().addSurge(ef.mult, ef.durationMin * 60_000);
        break;
      case 'rep':
        updates.reputation = Math.max(0, Math.min(100, state.reputation + ef.amount));
        // Media deal also gives XP
        if (accept && ev.id === 'media_deal') updates.xp = state.xp + 1500;
        break;
      case 'prestige_token':
        updates.prestigeTokens = state.prestigeTokens + ef.count;
        break;
      case 'xp':
        updates.xp = state.xp + ef.amount;
        break;
      case 'nothing':
        break;
    }

    set(updates as any);
  },

  // ─── Auction House ────────────────────────────────────────────────────────────

  tryStartAuction: () => {
    const state = get();
    if (state.activeAuction) return;
    const msSinceLastEnd = Date.now() - state.lastAuctionEnd;
    if (msSinceLastEnd < AUCTION_COOLDOWN_MS && state.lastAuctionEnd > 0) return;

    const seed    = Math.floor(Math.random() * 1_000_000);
    const auction = generateAuction(state.incomePerSecond(), state.netWorth(), seed);
    set({ activeAuction: auction });
  },

  placeBid: (amount) => {
    const state = get();
    if (!state.activeAuction) return false;
    if (state.money < amount) return false;
    const auction = state.activeAuction;
    if (amount <= auction.currentBid) return false;
    if (Date.now() >= auction.endsAt) return false;

    set(s => ({
      activeAuction: s.activeAuction ? {
        ...s.activeAuction,
        currentBid: amount,
        playerBid:  amount,
        bidLeader:  'player',
        bidLog: [...s.activeAuction.bidLog, { who: 'player', amount }],
      } : null,
    }));
    return true;
  },

  checkAuction: () => {
    const state = get();
    const auction = state.activeAuction;
    if (!auction) {
      get().tryStartAuction();
      return;
    }

    const now = Date.now();

    // NPC counter-bid logic (runs every check)
    if (auction.bidLeader === 'player' && auction.currentBid < auction.npcMaxBid && now < auction.endsAt) {
      if (Math.random() < 0.35) { // 35% chance NPC bids each check
        const npcBid = Math.round(auction.currentBid * (1.12 + Math.random() * 0.13));
        if (npcBid <= auction.npcMaxBid) {
          set(s => ({
            activeAuction: s.activeAuction ? {
              ...s.activeAuction,
              currentBid: npcBid,
              bidLeader:  'npc',
              bidLog: [...s.activeAuction.bidLog, { who: 'npc', amount: npcBid }],
            } : null,
          }));
          return;
        }
      }
    }

    // Auction expired — resolve
    if (now >= auction.endsAt) {
      const won = auction.bidLeader === 'player';
      let updates: Partial<GameState> = {
        activeAuction: null,
        lastAuctionEnd: now,
        auctionWonCount: won ? state.auctionWonCount + 1 : state.auctionWonCount,
      };

      if (won) {
        updates.money = state.money.subtract(auction.playerBid);
        const ips = state.incomePerSecond();

        switch (auction.type) {
          case 'cash_package': {
            const cash = ips * 60 * auction.payload;
            updates.money = (updates.money ?? state.money).add(cash);
            updates.totalEarned = state.totalEarned.add(cash);
            break;
          }
          case 'income_surge': {
            const mult    = auction.payload >> 16;
            const minutes = auction.payload & 0xFFFF;
            get().addSurge(mult, minutes * 60_000);
            break;
          }
          case 'prestige_tokens':
            updates.prestigeTokens = state.prestigeTokens + auction.payload;
            break;
          case 'rep_mega':
            updates.reputation = Math.min(100, state.reputation + auction.payload);
            break;
          case 'research_data':
            if (state.activeResearch) {
              const _skipDef3 = RESEARCH_CATALOG.find(r => r.id === state.activeResearch!.id);
              const _skipMs3: Record<number, number> = { 1: 2*3_600_000, 2: 4*3_600_000, 3: 8*3_600_000 };
              updates.activeResearch    = null;
              updates.completedResearch = state.completedResearch.includes(state.activeResearch.id) ? state.completedResearch : [...state.completedResearch, state.activeResearch.id];
              updates.activeBoosts      = { ...state.activeBoosts, [state.activeResearch.id]: Date.now() + (_skipMs3[_skipDef3?.tier ?? 1] ?? 2*3_600_000) };
            }
            break;
          case 'global_rush': {
            const realMult = auction.payload / 10;
            get().addSurge(realMult, 2 * 3_600_000); // 2 hours
            break;
          }
          case 'income_asset': {
            // payload encodes: Math.round(ipsBoost * 100) * 1000 + hours
            const ipsBoost = Math.floor(auction.payload / 1000) / 100;
            const hours    = auction.payload % 1000;
            const cash     = ipsBoost * 3600 * hours;
            updates.money      = (updates.money ?? state.money).add(cash);
            updates.totalEarned = state.totalEarned.add(cash);
            break;
          }
          case 'stock_bundle': {
            // Award shares of the highest-priced stock
            const topStock = STOCK_CATALOG.reduce((a, b) =>
              (state.stockPrices[a.id]?.price ?? a.basePrice) > (state.stockPrices[b.id]?.price ?? b.basePrice) ? a : b
            );
            const held = state.stockHoldings[topStock.id] || 0;
            const price = state.stockPrices[topStock.id]?.price ?? topStock.basePrice;
            updates.stockHoldings = { ...state.stockHoldings, [topStock.id]: held + auction.payload };
            updates.stockAvgCost  = { ...state.stockAvgCost, [topStock.id]: price };
            break;
          }
        }
      }

      set(updates as any);
    }
  },

  // ─── Daily Challenges ─────────────────────────────────────────────────────────

  refreshDailyChallenges: () => {
    const today = getDayString();
    const state = get();
    if (state.lastChallengeDay === today) return; // already generated for today

    const defs = generateDailyChallenges();
    const { totalEarned, ownedProperties, totalUpgradesDone, completedContractIds, stockHoldings } = state;
    const totalProps = Object.values(ownedProperties).reduce((s: number, p: OwnedProperty) => s + p.count, 0);
    const totalShares = Object.values(stockHoldings).reduce((s: number, n: number) => s + n, 0);

    const active: ActiveChallenge[] = defs.map(def => {
      let startValue = 0;
      if (def.type === 'earn_cash')          startValue = totalEarned;
      if (def.type === 'buy_properties')     startValue = totalProps;
      if (def.type === 'upgrade_property')   startValue = totalUpgradesDone;
      if (def.type === 'complete_contract')  startValue = completedContractIds.length;
      if (def.type === 'buy_stocks')         startValue = totalShares;
      if (def.type === 'reach_ips')          startValue = 0; // absolute target
      if (def.type === 'reach_networth')     startValue = 0;
      if (def.type === 'collect_daily')      startValue = 0;
      return { defId: def.id, startValue, claimed: false };
    });

    set({
      dailyChallenges: defs,
      activeChallenges: active,
      lastChallengeDay: today,
      completedChallengeIds: [], // reset daily
    });
  },

  claimChallenge: (defId) => {
    const state = get();
    if (state.completedChallengeIds.includes(defId)) return;
    const def = state.dailyChallenges.find(d => d.id === defId);
    const ac  = state.activeChallenges.find(a => a.defId === defId);
    if (!def || !ac || ac.claimed) return;

    set(s => ({
      money: s.money.add(def.rewardCash),
      totalEarned: s.totalEarned.add(def.rewardCash),
      xp: s.xp + def.rewardXP,
      completedChallengeIds: [...s.completedChallengeIds, defId],
      activeChallenges: s.activeChallenges.map(a =>
        a.defId === defId ? { ...a, claimed: true } : a
      ),
    }));
    get()._logTx('challenge', `Challenge: ${def.title}`, def.rewardCash);
  },

  checkChallenges: () => {
    // Refresh if the day has rolled over; progress is computed in UI
    get().refreshDailyChallenges();
  },

  // ─── Crime System ─────────────────────────────────────────────────────────────

  attemptCrime: (crimeId, deployedCrew) => {
    const state = get();
    const now   = Date.now();
    const def   = CRIME_CATALOG.find(c => c.id === crimeId);
    const BLOCKED = (message: string) => ({ success: false, payout: 0, loot: [] as { itemId: string; qty: number }[], message, cooldownMin: 0, dirty: 0, clean: 0, xpGained: 0, witnessed: false, witnessCount: 0, finePaid: 0, dirtyLost: 0, repLost: 0, heatGained: 0, outcome: 'blocked' as const });
    if (!def) return BLOCKED('Crime not found.');

    // Busted check
    if (state.bustUntil > now) return BLOCKED('You\'re locked up!');

    // Energy check
    if (state.crimeEnergy < def.energyCost) return BLOCKED('Not enough energy.');

    // Stat requirement check
    const effectiveStats = {
      strength: state.crimeStats.strength + (state.statBoostExpiry.strength > now ? state.statBoostAmount.strength : 0),
      iq:       state.crimeStats.iq       + (state.statBoostExpiry.iq       > now ? state.statBoostAmount.iq       : 0),
      agility:  state.crimeStats.agility  + (state.statBoostExpiry.agility  > now ? state.statBoostAmount.agility  : 0),
      charisma: state.crimeStats.charisma + (state.statBoostExpiry.charisma > now ? state.statBoostAmount.charisma : 0),
    };
    if (effectiveStats.strength < def.minStrength || effectiveStats.iq < def.minIQ ||
        effectiveStats.agility < def.minAgility || effectiveStats.charisma < def.minCharisma) {
      return BLOCKED('Your stats aren\'t high enough.');
    }

    // Crew bonus — only crew deployed AND hired
    const validCrew = deployedCrew.filter(id => state.hiredCrew.includes(id));
    let crewBonus = 0;
    for (const crewId of validCrew) {
      const cm = CREW_CATALOG.find(c => c.id === crewId);
      if (!cm) continue;
      const isSpecial = cm.specialTiers.includes(def.tier);
      crewBonus += cm.successBonus * (isSpecial ? 2 : 1);
    }

    // Bribed officials: judge reduces lockout
    const hasDetective = state.bribedOfficials.includes('detective');

    // Proficiency: normalise crimes done → 0–1 (caps at 20 crimes = 1.0)
    const proficiency = Math.min((state.crimeProficiency[crimeId] ?? 0) / 20, 1);

    // Police intel penalty (resets if detective bribed)
    const rawIntel = hasDetective ? 0 : (state.policeIntel[crimeId] ?? 0);

    const successRate = calcSuccessRate(def, effectiveStats, proficiency, rawIntel, state.wantedLevel, crewBonus);
    const roll = Math.random();
    const success = roll < successRate;

    // Crew payout multiplier
    const crewPayoutMult = validCrew.reduce((acc, id) => {
      const cm = CREW_CATALOG.find(c => c.id === id);
      return acc * (cm?.payoutMult ?? 1);
    }, 1);

    // Build result
    const newEnergy = state.crimeEnergy - def.energyCost;
    const newProficiency = { ...state.crimeProficiency, [crimeId]: (state.crimeProficiency[crimeId] ?? 0) + 1 };
    const newIntel = { ...state.policeIntel, [crimeId]: (state.policeIntel[crimeId] ?? 0) + 1 };

    // Wanted level change
    const baseWanted = success ? def.wantedGain : def.wantedGain + def.wantedGainFail;
    const chiefBribed = state.bribedOfficials.includes('police_chief');
    const wantedCap   = chiefBribed ? 3 : 5;
    const newWanted   = Math.min(wantedCap, state.wantedLevel + baseWanted);

    const newTimeline = [
      { crimeId, success, payout: 0, failCost: 0, t: now, emoji: def.emoji },
      ...state.crimeTimeline,
    ].slice(0, 30);

    if (success) {
      // Payout — apply infamy perk multipliers
      const infamyPayoutMult = (state.unlockedInfamyPerks ?? []).reduce((m: number, id: string) => {
        if (id === 'street_rep')    return m * 1.15;
        if (id === 'enforcer_rep')  return m * 1.25;
        if (id === 'kingpin')       return m * 1.50;
        return m;
      }, 1);
      const rawPayout = Math.floor(def.cashMin + Math.random() * (def.cashMax - def.cashMin));
      const payout    = Math.floor(rawPayout * crewPayoutMult * infamyPayoutMult);
      const dirty     = Math.floor(payout * def.dirtyMoneyRatio);
      const clean     = payout - dirty;

      // Loot rolls
      const loot: { itemId: string; qty: number }[] = [];
      for (const entry of def.lootTable) {
        if (Math.random() < entry.chance) {
          loot.push({ itemId: entry.itemId, qty: 1 });
        }
      }

      // Merge loot into inventory
      const newInventory = [...state.crimeInventory];
      for (const l of loot) {
        const existing = newInventory.find(i => i.itemId === l.itemId);
        if (existing) existing.qty += l.qty;
        else newInventory.push({ ...l });
      }

      // Witnesses are a chance per tier, not a certainty — bigger jobs draw more eyes
      const WITNESS_BY_TIER: Record<string, { chance: number; maxWitnesses: number; windowMin: number }> = {
        petty:      { chance: 0.15, maxWitnesses: 1, windowMin: 20  },
        street:     { chance: 0.30, maxWitnesses: 2, windowMin: 45  },
        organized:  { chance: 0.45, maxWitnesses: 3, windowMin: 90  },
        elite:      { chance: 0.60, maxWitnesses: 3, windowMin: 120 },
      };
      const wt = WITNESS_BY_TIER[def.tier] ?? WITNESS_BY_TIER.petty;
      const spotted = Math.random() < wt.chance;
      const witnessCount  = spotted ? Math.floor(Math.random() * wt.maxWitnesses) + 1 : 0;
      const witnessWindow = spotted ? now + wt.windowMin * 60_000 : 0;

      newTimeline[0].payout = payout;
      set(s => ({
        crimeEnergy:        newEnergy,
        money:              s.money.add(clean),
        totalEarned:        s.totalEarned.add(payout),
        dirtyMoney:         s.dirtyMoney + dirty,
        totalDirtyEarned:   s.totalDirtyEarned + dirty,
        totalCrimeEarnings: s.totalCrimeEarnings + payout,
        infamy:             s.infamy + def.infamyGain,
        xp:                 s.xp + def.xpGain,
        wantedLevel:        newWanted,
        crimeProficiency:   newProficiency,
        policeIntel:        newIntel,
        crimeInventory:     newInventory,
        witnessWindow:      spotted ? witnessWindow : s.witnessWindow,
        witnessCount:       spotted ? witnessCount : s.witnessCount,
        crimeTimeline:      newTimeline,
        heat:               Math.min(100, s.heat + def.heatGain * ((state.unlockedInfamyPerks ?? []).includes('ghost_protocol') ? 0.75 : 1)),
      }));
      return { success: true, payout, loot, message: 'Success! You got away clean.', cooldownMin: 0, dirty, clean, xpGained: def.xpGain, witnessed: spotted, witnessCount, finePaid: 0, dirtyLost: 0, repLost: 0, heatGained: def.heatGain, outcome: 'success' as const };

    } else {
      // Fail: bust is a risk, not a certainty — heat from the botched job plus
      // your wanted level determine whether the cops actually grab you
      const bustChance = Math.min(0.85, 0.35 + state.wantedLevel * 0.10);
      const gotBusted  = Math.random() < bustChance;

      if (gotBusted) {
        const hasJudge    = state.bribedOfficials.includes('judge');
        const judgeMult   = hasJudge ? 0.5 : 1;
        const ironWillMult = (state.unlockedInfamyPerks ?? []).includes('iron_will') ? 0.6 : 1;
        const rawCoolMin  = def.failCooldownMin + Math.random() * (def.failCooldownMax - def.failCooldownMin);
        const cooldownMin = Math.floor(rawCoolMin * judgeMult * ironWillMult);
        const bustUntil   = now + cooldownMin * 60_000;

        // Fine: 5% of current clean money + 3× crime's max payout
        const bustFine         = Math.floor(state.money * 0.05 + def.cashMax * 3);
        // Confiscate 20% of dirty money on arrest
        const dirtyConfiscated = Math.floor(state.dirtyMoney * 0.20);
        // Reputation hit scales with crime tier
        const tierRepHit: Record<string, number> = { petty: 5, street: 10, syndicate: 18, cartel: 28 };
        const repHit           = tierRepHit[def.tier] ?? 8;

        const bustTimeline = [
          { crimeId, success: false, payout: 0, failCost: bustFine + dirtyConfiscated, t: now, emoji: def.emoji },
          ...state.crimeTimeline,
        ].slice(0, 30);
        set((s: GameState) => ({
          crimeEnergy:      newEnergy,
          bustUntil,
          lastBustedCrimeId: crimeId,
          wantedLevel:      newWanted,
          money:            Decimal.max(D(0), s.money.subtract(bustFine)),
          dirtyMoney:       Math.max(0, s.dirtyMoney - dirtyConfiscated),
          reputation:       Math.max(0, s.reputation - repHit),
          infamy:           s.infamy + Math.floor(def.infamyGain * 0.3),
          xp:               s.xp + Math.floor(def.xpGain * 0.2),
          crimeProficiency: newProficiency,
          policeIntel:      newIntel,
          crimeTimeline:    bustTimeline,
          heat:             Math.min(100, s.heat + def.heatGain * 1.5),
        }));
        return { success: false, payout: 0, loot: [], message: `Busted! Fined, ${cooldownMin}m lockout.`, cooldownMin, dirty: 0, clean: 0, xpGained: Math.floor(def.xpGain * 0.2), witnessed: false, witnessCount: 0, finePaid: bustFine, dirtyLost: dirtyConfiscated, repLost: repHit, heatGained: def.heatGain * 1.5, outcome: 'busted' as const };
      }

      // Slipped away — no lockout, but the botched job costs money (damages, bribes)
      // and some reputation damage from being spotted
      const slipFine  = Math.floor(def.cashMax * 0.75);
      const slipRepHit: Record<string, number> = { petty: 2, street: 4, organized: 8, elite: 14 };
      const slipRep   = slipRepHit[def.tier] ?? 3;

      const slipTimeline = [
        { crimeId, success: false, payout: 0, failCost: slipFine, t: now, emoji: def.emoji },
        ...state.crimeTimeline,
      ].slice(0, 30);
      set((s: GameState) => ({
        crimeEnergy:      newEnergy,
        wantedLevel:      newWanted,
        money:            Decimal.max(D(0), s.money.subtract(slipFine)),
        reputation:       Math.max(0, s.reputation - slipRep),
        infamy:           s.infamy + Math.floor(def.infamyGain * 0.3),
        xp:               s.xp + Math.floor(def.xpGain * 0.2),
        crimeProficiency: newProficiency,
        policeIntel:      newIntel,
        crimeTimeline:    slipTimeline,
        heat:             Math.min(100, s.heat + def.heatGain * 0.8),
      }));
      return { success: false, payout: 0, loot: [], message: 'Slipped away — but it cost you.', cooldownMin: 0, dirty: 0, clean: 0, xpGained: Math.floor(def.xpGain * 0.2), witnessed: false, witnessCount: 0, finePaid: slipFine, dirtyLost: 0, repLost: slipRep, heatGained: def.heatGain * 0.8, outcome: 'slipped' as const };
    }
  },

  launderMoney: (amount) => {
    const state = get();
    if (amount <= 0 || state.dirtyMoney < amount) return false;

    // Base fee: 20%, reduced by mayor's bribe and black market territories
    const mayorBribe = state.bribedOfficials.includes('city_mayor') ? 0.15 : 0;
    const baseFee    = 0.20 - mayorBribe;
    const fee        = Math.floor(amount * baseFee);
    const cleaned    = amount - fee;

    set(s => ({
      dirtyMoney: s.dirtyMoney - amount,
      money:      s.money.add(cleaned),
      totalEarned: s.totalEarned.add(cleaned),
    }));
    get()._logTx('launder', 'Money laundered', cleaned);
    return true;
  },

  launderViaFronts: (amount: number) => {
    const s = get();
    if (amount <= 0 || s.dirtyMoney < amount) return false;
    type FrontEntry = { level: number; launderUsedToday: number; lastDayReset: number };
    const now = Date.now();
    const newFronts = { ...s.ownedFronts } as Record<string, FrontEntry>;
    // Calculate total remaining cap across all owned fronts
    let remaining = 0;
    for (const [id, f] of Object.entries(newFronts) as [string, FrontEntry][]) {
      const def = FRONT_CATALOG.find(fd => fd.id === id);
      if (!def) continue;
      const reset = now - f.lastDayReset >= 24 * 60 * 60 * 1000;
      const used = reset ? 0 : f.launderUsedToday;
      const cap = def.launderCapPerDay * f.level;
      remaining += Math.max(0, cap - used);
    }
    if (remaining <= 0 || Object.keys(newFronts).length === 0) return false;
    const laundering = Math.min(amount, remaining);
    // Distribute usage across fronts proportionally
    let toDistribute = laundering;
    for (const [id, f] of Object.entries(newFronts) as [string, FrontEntry][]) {
      if (toDistribute <= 0) break;
      const def = FRONT_CATALOG.find(fd => fd.id === id);
      if (!def) continue;
      const reset = now - f.lastDayReset >= 24 * 60 * 60 * 1000;
      const used = reset ? 0 : f.launderUsedToday;
      const cap = def.launderCapPerDay * f.level;
      const avail = Math.max(0, cap - used);
      if (avail <= 0) continue;
      const take = Math.min(avail, toDistribute);
      newFronts[id] = { ...f, launderUsedToday: used + take, lastDayReset: reset ? now : f.lastDayReset };
      toDistribute -= take;
    }
    const mayorBribe = s.bribedOfficials.includes('city_mayor') ? 0.15 : 0;
    const fee = Math.floor(laundering * (0.20 - mayorBribe));
    const cleaned = laundering - fee;
    set({ dirtyMoney: s.dirtyMoney - laundering, money: s.money.add(cleaned), totalEarned: s.totalEarned.add(cleaned), ownedFronts: newFronts });
    get()._logTx('launder', 'Money laundered via fronts', cleaned);
    return true;
  },

  bribeInspector: () => {
    const s = get();
    if (s.suspicionPoints <= 0) return false;
    const cost = Math.floor(s.incomePerSecond() * 3600 * 0.5 + 10_000);
    if (s.money < cost) return false;
    const reduction = Math.min(s.suspicionPoints, 25);
    const notif = { id: `bribe_${Date.now()}`, type: 'bribe', title: 'Inspector Bribed', body: `Suspicion reduced by ${reduction} points. They won't talk.`, t: Date.now(), read: false, severity: 'warning' as const };
    set({ money: s.money.subtract(cost), suspicionPoints: Math.max(0, s.suspicionPoints - reduction), legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  payAuditFine: () => {
    const s = get();
    if (!s.auditActive) return false;
    const fine = Math.max(50_000, Math.floor(s.incomePerSecond() * 3600 * 2));
    if (s.money < fine) return false;
    const notif = { id: `audit_fine_${Date.now()}`, type: 'audit_resolved', title: 'Audit Resolved', body: `Paid a $${fine.toLocaleString()} settlement. Vault unfrozen.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(fine), auditActive: false, auditEndsAt: 0, suspicionPoints: Math.max(0, s.suspicionPoints - 20), legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  hireCrew: (crewId) => {
    const state = get();
    if (state.hiredCrew.includes(crewId)) return false;
    const def = CREW_CATALOG.find(c => c.id === crewId);
    if (!def || state.money < def.hiringCost) return false;
    set(s => ({
      money:     s.money.subtract(def.hiringCost),
      hiredCrew: [...s.hiredCrew, crewId],
    }));
    return true;
  },

  fireCrew: (crewId) => {
    set(s => {
      const assignedCrew = { ...s.assignedCrew };
      delete assignedCrew[crewId];
      const crewLastRun = { ...s.crewLastRun };
      delete crewLastRun[crewId];
      return { hiredCrew: s.hiredCrew.filter(id => id !== crewId), assignedCrew, crewLastRun };
    });
  },

  assignCrewToCrime: (crewId, crimeId) => {
    // Seed the run timer — without this the first tick treats epoch 0 as the
    // last run and simulates millions of missed intervals
    set(s => ({
      assignedCrew: { ...s.assignedCrew, [crewId]: crimeId },
      crewLastRun:  { ...s.crewLastRun, [crewId]: Date.now() },
    }));
  },

  unassignCrew: (crewId) => {
    set(s => {
      const assignedCrew = { ...s.assignedCrew };
      delete assignedCrew[crewId];
      return { assignedCrew };
    });
  },

  tickAssignedCrew: () => {
    const state = get();
    const now = Date.now();
    const assigned = state.assignedCrew ?? {};
    const crewLastRun = { ...state.crewLastRun };
    const entries = Object.entries(assigned);
    if (entries.length === 0) return;

    // Auto-run intervals by tier (ms)
    const TIER_INTERVAL_MS: Record<string, number> = {
      petty:      5  * 60_000,
      street:     12 * 60_000,
      organized:  25 * 60_000,
      elite:      60 * 60_000,
    };

    let moneyEarned = 0;
    let dirtyEarned = 0;
    let heatGained  = 0;
    const newTimeline = [...(state.crimeTimeline ?? [])];

    for (const [crewId, crimeId] of entries) {
      if (!state.hiredCrew.includes(crewId)) continue;
      const def = CRIME_CATALOG.find(c => c.id === crimeId);
      if (!def) continue;

      const intervalMs = TIER_INTERVAL_MS[def.tier] ?? 5 * 60_000;
      // Unseeded timer (old saves) starts now; cap missed runs at the 4h offline window
      const lastRun = crewLastRun[crewId] || now;
      const ticksMissed = Math.min(Math.floor((now - lastRun) / intervalMs), Math.ceil(4 * 3_600_000 / intervalMs));
      if (ticksMissed <= 0) { if (!crewLastRun[crewId]) crewLastRun[crewId] = now; continue; }

      crewLastRun[crewId] = lastRun + ticksMissed * intervalMs;

      const cm = CREW_CATALOG.find(c => c.id === crewId);
      const isSpecial = cm?.specialTiers.includes(def.tier) ?? false;
      const crewBonus = cm ? cm.successBonus * (isSpecial ? 2 : 1) : 0;

      const effectiveStats = {
        strength: state.crimeStats.strength + (state.statBoostExpiry.strength > now ? state.statBoostAmount.strength : 0),
        iq:       state.crimeStats.iq       + (state.statBoostExpiry.iq       > now ? state.statBoostAmount.iq       : 0),
        agility:  state.crimeStats.agility  + (state.statBoostExpiry.agility  > now ? state.statBoostAmount.agility  : 0),
        charisma: state.crimeStats.charisma + (state.statBoostExpiry.charisma > now ? state.statBoostAmount.charisma : 0),
      };
      const proficiency = Math.min((state.crimeProficiency[crimeId] ?? 0) / 20, 1);
      const successRate = calcSuccessRate(def, effectiveStats, proficiency, state.policeIntel[crimeId] ?? 0, state.wantedLevel, crewBonus);

      for (let i = 0; i < ticksMissed; i++) {
        const success = Math.random() < successRate;
        if (success) {
          const payout = def.cashMin + Math.random() * (def.cashMax - def.cashMin);
          const clean = payout * (1 - def.dirtyMoneyRatio);
          const dirty = payout * def.dirtyMoneyRatio;
          moneyEarned += clean;
          dirtyEarned += dirty;
          heatGained  += def.heatGain;
          newTimeline.push({ crimeId, success: true, payout, t: now - (ticksMissed - i) * intervalMs, emoji: def.emoji });
        }
      }
    }

    const totalEarned = moneyEarned + dirtyEarned;
    const trimmedTimeline = newTimeline.slice(-100);
    set({
      money:               state.money.add(moneyEarned),
      dirtyMoney:          state.dirtyMoney + dirtyEarned,
      totalEarned:         state.totalEarned.add(totalEarned),
      totalCrimeEarnings:  state.totalCrimeEarnings + totalEarned,
      totalDirtyEarned:    state.totalDirtyEarned + dirtyEarned,
      heat:                Math.min(100, state.heat + heatGained),
      crewLastRun,
      crimeTimeline:       trimmedTimeline,
    });
  },

  dismissOfflineCrimeReport: () => {
    set({ offlineCrimeReport: null });
  },

  startCrimeTraining: (courseId) => {
    const state = get();
    if (state.activeTraining) return false;
    if (state.bustUntil > Date.now()) return false;
    const course = TRAINING_CATALOG.find(c => c.id === courseId);
    if (!course) return false;
    const currentStat = state.crimeStats[course.stat];
    if (currentStat < course.requiresStat) return false;
    if (state.money < course.cost) return false;

    // Instant courses (fight club etc.)
    if (course.durationMin === 0) {
      const injured = course.riskInjury && Math.random() < course.injuryChance;
      if (injured) {
        // injury: can't do crimes for 2hrs
        set(s => ({
          money:      s.money.subtract(course.cost),
          bustUntil:  Date.now() + 2 * 3_600_000,
        }));
        return true;
      }
      set(s => ({
        money:       s.money.subtract(course.cost),
        crimeStats:  { ...s.crimeStats, [course.stat]: s.crimeStats[course.stat] + course.statGain },
      }));
      return true;
    }

    const completesAt = Date.now() + course.durationMin * 60_000;
    set(s => ({
      money:          s.money.subtract(course.cost),
      activeTraining: { courseId, completesAt, injuryRisk: course.riskInjury },
    }));
    return true;
  },

  checkCrimeTraining: () => {
    const state = get();
    if (!state.activeTraining || Date.now() < state.activeTraining.completesAt) return;
    const course = TRAINING_CATALOG.find(c => c.id === state.activeTraining!.courseId);
    if (!course) { set({ activeTraining: null }); return; }

    const injured = state.activeTraining.injuryRisk && Math.random() < (course.injuryChance ?? 0.10);
    if (injured) {
      set(s => ({
        activeTraining: null,
        bustUntil: Date.now() + 2 * 3_600_000,
      }));
      return;
    }
    set(s => ({
      activeTraining: null,
      crimeStats: { ...s.crimeStats, [course.stat]: s.crimeStats[course.stat] + course.statGain },
    }));
  },

  dealWithWitness: (method) => {
    const state = get();
    const now = Date.now();
    if (!state.witnessWindow || state.witnessWindow < now) {
      set({ witnessWindow: 0, witnessCount: 0 });
      return;
    }

    // Pay: cost scales with last crime payout (50% per witness, min $100K each)
    const lastPayout = state.crimeTimeline[0]?.payout ?? 0;
    const payPerWitness        = Math.max(100_000, Math.floor(lastPayout * 0.50));
    const intimidatePerWitness = Math.max(25_000,  Math.floor(lastPayout * 0.15));
    const cost = method === 'pay'
      ? state.witnessCount * payPerWitness
      : method === 'intimidate'
      ? state.witnessCount * intimidatePerWitness
      : 0;
    if ((method === 'pay' || method === 'intimidate') && state.money < cost) return;

    // Intimidate: costs money either way; success needs STR 8+
    if (method === 'intimidate') {
      const strengthCheck = state.crimeStats.strength >= 8;
      if (!strengthCheck) {
        // Failed — you attacked them but they still ran, and you still paid
        set(s => ({
          money:         Decimal.max(D(0), s.money.subtract(cost)),
          wantedLevel:   Math.min(5, s.wantedLevel + state.witnessCount * 0.8),
          heat:          Math.min(100, s.heat + 8 * state.witnessCount),
          reputation:    Math.max(0, s.reputation - state.witnessCount * 5),
          witnessWindow: 0,
          witnessCount:  0,
        }));
        return;
      }
      // Success: paid the cost, witnesses gone, minor heat from the confrontation
      set(s => ({
        money:         Decimal.max(D(0), s.money.subtract(cost)),
        heat:          Math.min(100, s.heat + 3 * state.witnessCount),
        witnessWindow: 0,
        witnessCount:  0,
      }));
      return;
    }

    // Ignore: wanted level and rep penalty
    const wantedGain = method === 'ignore' ? state.witnessCount * 0.5 : 0;
    const repLoss    = method === 'ignore' ? state.witnessCount * 3   : 0;

    set(s => ({
      money:         method === 'pay' ? s.money.subtract(cost) : s.money,
      wantedLevel:   Math.min(5, s.wantedLevel + wantedGain),
      reputation:    Math.max(0, s.reputation - repLoss),
      witnessWindow: 0,
      witnessCount:  0,
    }));
  },

  bribeOfficial: (officialId) => {
    const state = get();
    if (state.bribedOfficials.includes(officialId)) return false;
    const def = CORRUPT_OFFICIALS.find(o => o.id === officialId);
    if (!def) return false;
    if (state.infamy < def.minInfamy) return false;
    if (state.money < def.bribeCost) return false;
    set(s => ({
      money:          s.money.subtract(def.bribeCost),
      bribedOfficials: [...s.bribedOfficials, officialId],
    }));
    return true;
  },

  sellLootItem: (itemId, qty) => {
    const state = get();
    const slot  = state.crimeInventory.find(i => i.itemId === itemId);
    if (!slot || slot.qty < qty) return false;
    const def   = getItemById(itemId);
    if (!def) return false;

    // Fence price: 60–80% of base sell value (randomised)
    const fenceRate = 0.60 + Math.random() * 0.20;
    const revenue   = Math.floor(def.baseSellValue * qty * fenceRate);
    const newInventory = state.crimeInventory
      .map(i => i.itemId === itemId ? { ...i, qty: i.qty - qty } : i)
      .filter(i => i.qty > 0);

    set(s => ({
      money:       s.money.add(revenue),
      totalEarned: s.totalEarned.add(revenue),
      crimeInventory: newInventory,
    }));
    get()._logTx('loot_sell', `Sold ${qty}× ${def.name}`, revenue);
    return true;
  },

  craftItems: (itemId) => {
    const state = get();
    const item  = CRIME_ITEMS.find(i => i.id === itemId);
    if (!item?.combinePair || !item?.combinedResult) return false;

    const slotA = state.crimeInventory.find(i => i.itemId === itemId);
    const slotB = state.crimeInventory.find(i => i.itemId === item.combinePair);
    if (!slotA || slotA.qty < 1 || !slotB || slotB.qty < 1) return false;

    const newInventory = state.crimeInventory
      .map(i => {
        if (i.itemId === itemId || i.itemId === item.combinePair!) return { ...i, qty: i.qty - 1 };
        return i;
      })
      .filter(i => i.qty > 0);

    const existing = newInventory.find(i => i.itemId === item.combinedResult!);
    if (existing) existing.qty += 1;
    else newInventory.push({ itemId: item.combinedResult!, qty: 1 });

    set({ crimeInventory: newInventory });
    return true;
  },

  postBail: () => {
    const state = get();
    const now   = Date.now();
    if (state.bustUntil <= now) return false;
    const remainingMs = state.bustUntil - now;
    const hasJudge    = state.bribedOfficials.includes('judge');
    const bailCost    = calcBailCost(state.lastBustedCrimeId, state.wantedLevel, hasJudge);
    if (state.money < bailCost) return false;
    set(s => ({
      money:     s.money.subtract(bailCost),
      bustUntil: now + Math.floor(remainingMs / 2),
    }));
    return true;
  },

  lawyerUp: () => {
    const state = get();
    const now   = Date.now();
    if (state.bustUntil <= now) return false;
    const hasJudge   = state.bribedOfficials.includes('judge');
    const lawyerCost = calcLawyerCost(state.lastBustedCrimeId, state.wantedLevel, hasJudge);
    if (state.money < lawyerCost) return false;
    set(s => ({ money: s.money.subtract(lawyerCost), bustUntil: 0 }));
    return true;
  },

  useConsumable: (consumableId) => {
    const state = get();
    const def   = CONSUMABLES.find(c => c.id === consumableId);
    if (!def || state.money < def.cost) return false;
    const now = Date.now();

    const newEnergy = Math.min(state.crimeMaxEnergy, state.crimeEnergy + def.energyRestore);
    const updates: Partial<GameState> = {
      money:       state.money.subtract(def.cost),
      crimeEnergy: newEnergy,
    };

    if (def.statBoost) {
      const { stat, amount, durationMin } = def.statBoost;
      updates.statBoostExpiry = { ...state.statBoostExpiry, [stat]: now + durationMin * 60_000 };
      updates.statBoostAmount = { ...state.statBoostAmount, [stat]: amount };
    }
    set(updates as any);
    return true;
  },

  upgradeMaxEnergy: () => {
    const state = get();
    // Each upgrade costs 3× the previous: $2M, $6M, $18M, $54M, $162M, $486M
    const currentUpgrades = Math.round((state.crimeMaxEnergy - 10) / 5);
    const cost = 2_000_000 * Math.pow(3, currentUpgrades);
    const newMax = state.crimeMaxEnergy + 5;
    if (newMax > 40) return false; // cap at 40 energy
    if (state.money < cost) return false;
    set({ money: state.money.subtract(cost), crimeMaxEnergy: newMax });
    return true;
  },

  goDark: () => {
    const state = get();
    const cost = Math.max(500_000, Math.floor(state.heat * 80_000));
    if (state.money < cost) return false;
    if (state.heat <= 0) return false;
    const heatReduction = Math.min(state.heat, 30);
    const wantedReduction = Math.min(state.wantedLevel, 1);
    set({
      money:       state.money.subtract(cost),
      heat:        Math.max(0, state.heat - heatReduction),
      wantedLevel: Math.max(0, state.wantedLevel - wantedReduction),
    });
    return true;
  },

  buyStreetGear: (gearId: string) => {
    const state = get();
    if ((state.ownedStreetGear ?? []).includes(gearId)) return false;
    // Gear data lives in CrimeScreen — look up cost via a minimal inline table
    const GEAR_TABLE: Record<string, { cost: number; stat: 'strength' | 'iq' | 'agility' | 'charisma'; bonus: number }> = {
      brass_knuckles: { cost:   5_000, stat: 'strength', bonus: 2  },
      hacking_rig:    { cost:   8_000, stat: 'iq',       bonus: 2  },
      parkour_gear:   { cost:   6_000, stat: 'agility',  bonus: 2  },
      silk_suit:      { cost:   7_500, stat: 'charisma', bonus: 2  },
      steroid_cycle:  { cost:  30_000, stat: 'strength', bonus: 5  },
      neural_chip:    { cost:  50_000, stat: 'iq',       bonus: 5  },
      exo_legs:       { cost:  40_000, stat: 'agility',  bonus: 5  },
      voice_mod:      { cost:  35_000, stat: 'charisma', bonus: 5  },
      military_exo:   { cost: 150_000, stat: 'strength', bonus: 10 },
      quantum_brain:  { cost: 250_000, stat: 'iq',       bonus: 10 },
      reflex_mods:    { cost: 200_000, stat: 'agility',  bonus: 10 },
      charm_implant:  { cost: 175_000, stat: 'charisma', bonus: 10 },
    };
    const g = GEAR_TABLE[gearId];
    if (!g) return false;
    if (state.money < g.cost) return false;
    set(s => ({
      money:          s.money.subtract(g.cost),
      ownedStreetGear: [...(s.ownedStreetGear ?? []), gearId],
      crimeStats:     { ...s.crimeStats, [g.stat]: s.crimeStats[g.stat] + g.bonus },
    }));
    return true;
  },

  purchaseInfamyPerk: (perkId: string) => {
    const state = get();
    if ((state.unlockedInfamyPerks ?? []).includes(perkId)) return false;
    const PERK_COSTS: Record<string, number> = {
      street_rep: 10, ghost_protocol: 25, underground_network: 50,
      iron_will: 75, enforcer_rep: 100, kingpin: 200,
    };
    const cost = PERK_COSTS[perkId];
    if (!cost) return false;
    if (state.infamy < cost) return false;
    set(s => ({
      infamy:              s.infamy - cost,
      unlockedInfamyPerks: [...(s.unlockedInfamyPerks ?? []), perkId],
    }));
    return true;
  },

  haggleLootItem: (itemId: string) => {
    const state = get();
    const entry = state.crimeInventory.find((i: { itemId: string; qty: number }) => i.itemId === itemId);
    if (!entry || entry.qty < 1) return { success: false, newPrice: 0, bust: false };
    const allItems = [...CRIME_ITEMS, ...CRAFTED_ITEMS];
    const def = allItems.find(d => d.id === itemId);
    if (!def) return { success: false, newPrice: 0, bust: false };
    const base = Math.floor(def.baseSellValue * 0.7);
    const roll = Math.random();
    if (roll < 0.25) {
      const newInventory = state.crimeInventory
        .map((i: { itemId: string; qty: number }) => i.itemId === itemId ? { ...i, qty: i.qty - 1 } : i)
        .filter((i: { itemId: string; qty: number }) => i.qty > 0);
      set({ crimeInventory: newInventory });
      return { success: false, newPrice: 0, bust: true };
    }
    const bonusPct = 0.15 + Math.random() * 0.35;
    const newPrice = Math.floor(base * (1 + bonusPct));
    const newInventory = state.crimeInventory
      .map((i: { itemId: string; qty: number }) => i.itemId === itemId ? { ...i, qty: i.qty - 1 } : i)
      .filter((i: { itemId: string; qty: number }) => i.qty > 0);
    set(s => ({ money: s.money.add(newPrice), crimeInventory: newInventory }));
    return { success: true, newPrice, bust: false };
  },

  // ── Transportation actions ────────────────────────────────────────────────

  buyFleet: (fleetId: string) => {
    const state = get();
    const def = FLEET_CATALOG.find(f => f.id === fleetId);
    if (!def) return false;
    if ((state.unlockedRegions ?? []).length < def.requiresRegions) return false;
    const owned = state.ownedFleets[fleetId]?.count ?? 0;
    // Apply advisor + research fleet cost discounts
    const _boostNow = Date.now();
    const advisorDiscount  = state.hiredAdvisors.reduce((d: number, id: string) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return d + (a?.fleetCostDiscount ?? 0);
    }, 0);
    const researchDiscount = state.completedResearch.reduce((d: number, id: string) => {
      if ((state.activeBoosts[id] ?? 0) <= _boostNow) return d;
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return d + (r?.fleetCostDiscount ?? 0);
    }, 0);
    const discount = Math.min(advisorDiscount + researchDiscount, 0.80);
    const cost = calcFleetCost(def, owned) * (1 - discount);
    if (state.money < cost) return false;
    set(s => ({
      money:       s.money.subtract(cost),
      ownedFleets: {
        ...s.ownedFleets,
        [fleetId]: { count: owned + 1, level: s.ownedFleets[fleetId]?.level ?? 0, hasDriver: s.ownedFleets[fleetId]?.hasDriver ?? false },
      },
    }));
    return true;
  },

  upgradeFleet: (fleetId: string) => {
    const state = get();
    const def   = FLEET_CATALOG.find(f => f.id === fleetId);
    const entry = state.ownedFleets[fleetId];
    if (!def || !entry || entry.count < 1) return false;
    const currentLevel = entry.level;
    if (currentLevel >= def.maxLevel) return false;
    const _boostNow = Date.now();
    const advisorDiscount  = state.hiredAdvisors.reduce((d: number, id: string) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return d + (a?.fleetCostDiscount ?? 0);
    }, 0);
    const researchDiscount = state.completedResearch.reduce((d: number, id: string) => {
      if ((state.activeBoosts[id] ?? 0) <= _boostNow) return d;
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return d + (r?.fleetCostDiscount ?? 0);
    }, 0);
    const discount = Math.min(advisorDiscount + researchDiscount, 0.80);
    const cost = def.upgradeCosts[currentLevel] * (1 - discount);
    if (state.money < cost) return false;
    set(s => ({
      money:       s.money.subtract(cost),
      ownedFleets: { ...s.ownedFleets, [fleetId]: { ...entry, level: currentLevel + 1 } },
    }));
    return true;
  },

  hireTransportDriver: (driverId: string) => {
    const state = get();
    if ((state.hiredTransportDrivers ?? []).includes(driverId)) return false;
    const def = TRANSPORT_DRIVERS.find(d => d.id === driverId);
    if (!def) return false;
    if (state.money < def.hiringCost) return false;
    set(s => ({
      money:                  s.money.subtract(def.hiringCost),
      hiredTransportDrivers:  [...(s.hiredTransportDrivers ?? []), driverId],
    }));
    return true;
  },

  fireTransportDriver: (driverId: string) => {
    set(s => ({ hiredTransportDrivers: (s.hiredTransportDrivers ?? []).filter((id: string) => id !== driverId) }));
  },

  activateRoute: (routeId: string) => {
    const state = get();
    if ((state.activeRoutes ?? []).includes(routeId)) return false;
    const def = ROUTE_CATALOG.find(r => r.id === routeId);
    if (!def) return false;
    if ((state.unlockedRegions ?? []).length < def.requiresRegions) return false;
    if (def.requiresFleet && !(state.ownedFleets[def.requiresFleet]?.count > 0)) return false;
    if (state.money < def.activationCost) return false;
    set(s => ({
      money:        s.money.subtract(def.activationCost),
      activeRoutes: [...(s.activeRoutes ?? []), routeId],
    }));
    return true;
  },

  deactivateRoute: (routeId: string) => {
    set(s => ({
      activeRoutes:     (s.activeRoutes ?? []).filter((id: string) => id !== routeId),
      activeSmugRoutes: (s.activeSmugRoutes ?? []).filter((id: string) => id !== routeId),
    }));
  },

  buyTransportUpgrade: (upgradeId: string) => {
    const state = get();
    if ((state.transportUpgrades ?? []).includes(upgradeId)) return false;
    const def = TRANSPORT_UPGRADES.find(u => u.id === upgradeId);
    if (!def) return false;
    if (state.money < def.cost) return false;
    set(s => ({
      money:             s.money.subtract(def.cost),
      transportUpgrades: [...(s.transportUpgrades ?? []), upgradeId],
    }));
    return true;
  },

  buyFleetSubUpgrade: (fleetId: string, upgradeId: string) => {
    const state = get();
    if (!(state.ownedFleets[fleetId]?.count > 0)) return false;
    const existing = state.fleetSubUpgrades?.[fleetId] ?? [];
    if (existing.includes(upgradeId)) return false;
    const def = FLEET_SUB_UPGRADES.find(u => u.id === upgradeId && u.fleetId === fleetId);
    if (!def) return false;
    if (state.money < def.cost) return false;
    const subCost = def.cost;
    set((s: GameState) => ({
      money: s.money.subtract(subCost),
      fleetSubUpgrades: {
        ...(s.fleetSubUpgrades ?? {}),
        [fleetId]: [...(s.fleetSubUpgrades?.[fleetId] ?? []), upgradeId],
      },
    }));
    return true;
  },

  toggleSmugRoute: (routeId: string) => {
    const state = get();
    const def = ROUTE_CATALOG.find(r => r.id === routeId);
    if (!def || !def.smuggling) return false;
    if (!(state.activeRoutes ?? []).includes(routeId)) return false;
    const active = (state.activeSmugRoutes ?? []).includes(routeId);
    set(s => ({
      activeSmugRoutes: active
        ? (s.activeSmugRoutes ?? []).filter((id: string) => id !== routeId)
        : [...(s.activeSmugRoutes ?? []), routeId],
    }));
    return true;
  },

  transportIncomePerSec: () => _transportCache(get()),

  tickTransport: () => {
    const now   = Date.now();
    const state = get();
    const elapsed = (now - (state.lastTransportTick ?? now)) / 1000;
    if (elapsed < 1) return;

    const updates: Partial<typeof state> = { lastTransportTick: now };
    const ips = (get() as any).transportIncomePerSec() as number;

    let moneyDelta = 0;
    if (ips > 0) {
      const earned = ips * elapsed;
      moneyDelta += earned;
      updates.totalEarned        = state.totalEarned.add(earned);
      updates.totalTransportEarned = (state.totalTransportEarned ?? 0) + earned;
    }

    // Driver salaries — weeklySalary charged per 60s "week", same cadence as crew
    const hiredDrivers = state.hiredTransportDrivers ?? [];
    if (hiredDrivers.length > 0) {
      const salaryTicks = Math.floor((now - (state.lastTransportSalaryTick ?? now)) / 60_000);
      if (salaryTicks >= 1) {
        const totalSalary = hiredDrivers.reduce((sum: number, id: string) => {
          const d = TRANSPORT_DRIVERS.find(x => x.id === id);
          return sum + (d?.weeklySalary ?? 0) * Math.min(salaryTicks, 240);
        }, 0);
        moneyDelta -= totalSalary;
        updates.lastTransportSalaryTick = now;
      }
    } else if (!state.lastTransportSalaryTick) {
      updates.lastTransportSalaryTick = now;
    }

    // Smuggling passive dirty money — Ghost Sal moves contraband 40% faster
    const activeSmug = state.activeSmugRoutes ?? [];
    const ghostSalMult = hiredDrivers.includes('ghost_sal') ? 1.40 : 1;
    const smugMult   = (state.transportUpgrades ?? []).reduce((m: number, id: string) => {
      const u = TRANSPORT_UPGRADES.find(x => x.id === id);
      return u?.effect === 'smug_mult' ? m * u.value : m;
    }, 1) * ghostSalMult;
    if (activeSmug.length > 0) {
      const dirtyRate = activeSmug.reduce((s: number, rid: string) => {
        const r = ROUTE_CATALOG.find(x => x.id === rid);
        return s + (r?.smugDirtyPerSec ?? 0);
      }, 0) * smugMult;
      const dirtyEarned = dirtyRate * elapsed;
      updates.dirtyMoney       = (state.dirtyMoney ?? 0) + dirtyEarned;
      updates.totalDirtyEarned = (state.totalDirtyEarned ?? 0) + dirtyEarned;
      // Smuggling increases heat
      updates.heat = Math.min(100, (state.heat ?? 0) + 0.002 * activeSmug.length * elapsed);
    }

    // Demand event expiry
    if (state.activeDemandEvent && state.activeDemandEvent.expiresAt <= now) {
      updates.activeDemandEvent = null;
    }

    // Random demand event (check every 10 min)
    const timeSinceCheck = (now - (state.lastDemandEventCheck ?? 0)) / 1000;
    if (timeSinceCheck > 600 && !state.activeDemandEvent) {
      updates.lastDemandEventCheck = now;
      if (Math.random() < 0.35 && Object.keys(state.ownedFleets ?? {}).length > 0) {
        const totalWeight = DEMAND_EVENTS.reduce((s, e) => s + e.weight, 0);
        let r = Math.random() * totalWeight;
        for (const ev of DEMAND_EVENTS) {
          r -= ev.weight;
          if (r <= 0) {
            updates.activeDemandEvent = {
              eventId:   ev.id,
              mult:      ev.mult,
              category:  ev.category,
              expiresAt: now + ev.durationMin * 60_000,
            };
            break;
          }
        }
      }
    }

    set((s: GameState) => ({ ...(updates as any), money: Decimal.max(D(0), s.money.add(moneyDelta)) }));
  },

  tickCrime: () => {
    const now   = Date.now();
    const state = get();
    const updates: Partial<GameState> = {};

    // Energy regen: 1.5 min/point online, 5 min/point offline.
    // Offline = last tick was >60s ago (app was backgrounded/closed).
    const ONLINE_TICK_MS  = 1.5 * 60_000;
    const OFFLINE_TICK_MS = 5   * 60_000;
    const wasOffline = now - state.lastTickTime > 60_000;
    if (state.crimeEnergy < state.crimeMaxEnergy) {
      let energyGained = 0;
      let regenCursor  = state.lastEnergyRegen;
      if (wasOffline) {
        // offline portion: lastEnergyRegen → lastTickTime at slow rate
        const offlineMs    = Math.max(0, state.lastTickTime - state.lastEnergyRegen);
        const offlineTicks = Math.floor(offlineMs / OFFLINE_TICK_MS);
        if (offlineTicks > 0) {
          energyGained += offlineTicks;
          regenCursor  += offlineTicks * OFFLINE_TICK_MS;
        }
        // online portion: lastTickTime → now at fast rate
        const onlineMs    = Math.max(0, now - Math.max(regenCursor, state.lastTickTime));
        const onlineTicks = Math.floor(onlineMs / ONLINE_TICK_MS);
        if (onlineTicks > 0) {
          energyGained += onlineTicks;
          regenCursor  += onlineTicks * ONLINE_TICK_MS;
        }
      } else {
        const onlineTicks = Math.floor((now - regenCursor) / ONLINE_TICK_MS);
        if (onlineTicks > 0) {
          energyGained += onlineTicks;
          regenCursor  += onlineTicks * ONLINE_TICK_MS;
        }
      }
      if (energyGained > 0) {
        updates.crimeEnergy     = Math.min(state.crimeMaxEnergy, state.crimeEnergy + energyGained);
        updates.lastEnergyRegen = regenCursor;
      }
    }

    // Wanted level natural decay: -0.1 per 2 min, faster with bribed officers
    const wantedDecayMs = 2 * 60_000;
    const wantedTicks   = Math.floor((now - state.lastWantedDecay) / wantedDecayMs);
    const bribedOfficials = state.bribedOfficials ?? [];
    if (wantedTicks >= 1 && state.wantedLevel > 0) {
      const copMult   = bribedOfficials.includes('beat_cop')    ? 1.5 : 1;
      const chiefMult = bribedOfficials.includes('police_chief') ? 3.0 : 1;
      const decayAmt  = wantedTicks * 0.1 * copMult * chiefMult;
      updates.wantedLevel      = Math.max(0, state.wantedLevel - decayAmt);
      updates.lastWantedDecay  = state.lastWantedDecay + wantedTicks * wantedDecayMs;
    }

    // Crew salary (every 60s = "1 week")
    const hiredCrew = state.hiredCrew ?? [];
    const salaryTicks = Math.floor((now - state.lastCrimeTick) / 60_000);
    if (salaryTicks >= 1) {
      const totalSalary = hiredCrew.reduce((sum, id) => {
        const cm = CREW_CATALOG.find(c => c.id === id);
        return sum + (cm?.weeklySalary ?? 0) * salaryTicks;
      }, 0);
      if (totalSalary > 0) updates.money = Decimal.max(D(0), state.money.subtract(totalSalary));
      updates.lastCrimeTick = now;
    }

    // Check training completion
    if (state.activeTraining && now >= state.activeTraining.completesAt) {
      get().checkCrimeTraining();
    }

    // Witness window expired — auto-ignore (wanted level rise handled by dealWithWitness)
    if (state.witnessWindow > 0 && now > state.witnessWindow) {
      updates.wantedLevel  = Math.min(5, (updates.wantedLevel ?? state.wantedLevel) + state.witnessCount * 0.4);
      updates.witnessWindow = 0;
      updates.witnessCount  = 0;
    }

    // Mayor passive dirty income
    if (bribedOfficials.includes('city_mayor') && salaryTicks >= 1) {
      const passiveDirty = 10_000 * salaryTicks;
      updates.dirtyMoney     = state.dirtyMoney + passiveDirty;
      updates.totalDirtyEarned = state.totalDirtyEarned + passiveDirty;
    }

    if (Object.keys(updates).length > 0) set(updates as any);
  },

  // ─── Underground Economy ──────────────────────────────────────────────────────

  buyContraband: (id, qty) => {
    const state = get();
    const def = CONTRABAND_CATALOG.find(c => c.id === id);
    if (!def) return false;
    if (state.streetCred < def.minCred) return false;
    const price = state.contrabandPrices[id]?.price ?? def.basePrice;
    const totalCost = Math.ceil(price * qty);
    if (state.money < totalCost) return false;

    const prevQty = state.contrabandInventory[id] ?? 0;
    const heatGain = def.heatPerUnit * qty;
    const newHeat = Math.min(100, state.heat + heatGain);

    set(s => ({
      money: s.money.subtract(totalCost),
      heat: newHeat,
      contrabandInventory: { ...s.contrabandInventory, [id]: prevQty + qty },
    }));
    get()._logTx('contraband_buy', `Bought ${qty}× ${def.name}`, -totalCost);
    return true;
  },

  sellContraband: (id, qty) => {
    const state = get();
    const def = CONTRABAND_CATALOG.find(c => c.id === id);
    if (!def) return false;
    const held = state.contrabandInventory[id] ?? 0;
    if (held < qty) return false;

    // Territory bonus: dockyard gives +15% sell price, warehouse +25%, etc.
    let sellBonus = 1.0;
    if (state.ownedTerritories.includes('downtown_district')) sellBonus = 1.40;
    else if (state.ownedTerritories.includes('financial_quarter')) sellBonus = 1.30;
    else if (state.ownedTerritories.includes('warehouse_district')) sellBonus = 1.20;
    else if (state.ownedTerritories.includes('dockyard')) sellBonus = 1.12;

    const price = state.contrabandPrices[id]?.price ?? def.basePrice;
    const revenue = Math.ceil(price * qty * sellBonus);
    const credGain = def.credPerSale * qty;

    const newHeld = held - qty;
    const newInventory = { ...state.contrabandInventory };
    if (newHeld <= 0) delete newInventory[id];
    else newInventory[id] = newHeld;

    set(s => ({
      money: s.money.add(revenue),
      totalEarned: s.totalEarned.add(revenue),
      streetCred: s.streetCred + credGain,
      totalContrabandProfit: s.totalContrabandProfit + revenue,
      contrabandInventory: newInventory,
    }));
    get()._logTx('contraband_sell', `Sold ${qty}× ${def.name}`, revenue);
    return true;
  },

  buyTerritory: (id) => {
    const state = get();
    if (state.ownedTerritories.includes(id)) return false;
    const def = TERRITORY_CATALOG.find(t => t.id === id);
    if (!def) return false;
    if (state.streetCred < def.minStreetCred) return false;
    if (state.influence < def.cost) return false;

    set(s => ({
      influence: s.influence - def.cost,
      ownedTerritories: [...s.ownedTerritories, id],
    }));
    return true;
  },

  tickUnderground: () => {
    const now = Date.now();
    const state = get();
    const updates: Partial<GameState> = {};

    // ── Contraband price tick (every 45s) ────────────────────────────────────
    if (now - state.lastContrabandPriceTick >= 45_000) {
      const newPrices = { ...state.contrabandPrices };
      for (const def of CONTRABAND_CATALOG) {
        const cur = newPrices[def.id] ?? { price: def.basePrice, history: Array(20).fill(def.basePrice) };
        const newPrice = nextContrabandPrice(cur.price, def.basePrice, def.volatility);
        newPrices[def.id] = { price: newPrice, history: [...cur.history.slice(1), newPrice] };
      }
      updates.contrabandPrices = newPrices;
      updates.lastContrabandPriceTick = now;
    }

    // ── Influence tick (every 60s, from territories) ─────────────────────────
    if (now - state.lastInfluenceTick >= 60_000) {
      const ticksMissed = Math.floor((now - state.lastInfluenceTick) / 60_000);
      const influenceGain = state.ownedTerritories.reduce((sum, id) => {
        const t = TERRITORY_CATALOG.find(x => x.id === id);
        return sum + (t?.influencePerMin ?? 0) * ticksMissed;
      }, 0);
      // Territory passive income
      const passiveIncome = state.ownedTerritories.reduce((sum, id) => {
        const t = TERRITORY_CATALOG.find(x => x.id === id);
        return sum + (t?.passiveIncome ?? 0) * ticksMissed * 60;
      }, 0);
      if (influenceGain > 0 || passiveIncome > 0) {
        updates.influence = state.influence + influenceGain;
        if (passiveIncome > 0) {
          updates.money = (updates.money ?? state.money).add(passiveIncome);
          updates.totalEarned = state.totalEarned.add(passiveIncome);
        }
      }
      updates.lastInfluenceTick = now - ((now - state.lastInfluenceTick) % 60_000);
    }

    // ── Heat decay (every 60s, modified by territories) ──────────────────────
    if (now - state.lastHeatDecay >= 60_000) {
      const ticksMissed = Math.floor((now - state.lastHeatDecay) / 60_000);
      const baseDecay = 2.0; // heat points per minute naturally
      const territoryDecay = state.ownedTerritories.reduce((sum, id) => {
        const t = TERRITORY_CATALOG.find(x => x.id === id);
        return sum + (t?.heatDecayBonus ?? 0);
      }, 0);
      const totalDecay = (baseDecay + territoryDecay) * ticksMissed;
      updates.heat = Math.max(0, state.heat - totalDecay);
      updates.lastHeatDecay = now - ((now - state.lastHeatDecay) % 60_000);
    }

    // ── Raid check ────────────────────────────────────────────────────────────
    if (now - state.lastRaidCheck >= 30_000 && !state.raidActive) {
      const heat = updates.heat ?? state.heat;
      let raidChance = 0;
      if (heat >= 90) raidChance = 0.25;
      else if (heat >= 70) raidChance = 0.08;

      if (raidChance > 0 && Math.random() < raidChance) {
        // Major raid: lose 30-60% of contraband and a chunk of money
        const moneyLoss = Math.floor(toNumberSafe(updates.money ?? state.money) * (0.05 + Math.random() * 0.10));
        const newInventory = { ...state.contrabandInventory };
        for (const id of Object.keys(newInventory)) {
          newInventory[id] = Math.floor((newInventory[id] ?? 0) * (heat >= 90 ? 0.3 : 0.6));
          if (newInventory[id] <= 0) delete newInventory[id];
        }
        updates.raidActive = true;
        updates.raidLossAmt = moneyLoss;
        updates.money = Decimal.max(D(0), (updates.money ?? state.money).subtract(moneyLoss));
        updates.contrabandInventory = newInventory;
        updates.heat = Math.max(0, (updates.heat ?? state.heat) - 20); // raid clears some heat
      }
      updates.lastRaidCheck = now;
    }

    if (Object.keys(updates).length > 0) {
      set(updates as any);
    }
  },

  dismissRaid: () => set({ raidActive: false, raidLossAmt: 0 }),

  // ─── Transaction Log ──────────────────────────────────────────────────────────

  _logTx: (type, label, amount) => {
    const tx = { id: `${Date.now()}_${Math.random()}`, type, label, amount, t: Date.now() };
    set(s => ({ transactions: [tx, ...s.transactions].slice(0, 50) }));
  },

    }),
    {
      name: 'business-empire-v2',
      version: SAVE_VERSION,
      migrate: (persistedState: unknown, fromVersion: number) => {
        try {
          return migrateSave(persistedState as Record<string, unknown>, fromVersion);
        } catch {
          // Unrecoverable — return empty object; merge() will fill all defaults.
          return {};
        }
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        saveVersion:           state.saveVersion,
        analyticsConsent:      state.analyticsConsent,
        musicEnabled:          state.musicEnabled,
        sfxEnabled:            state.sfxEnabled,
        hapticsEnabled:        state.hapticsEnabled,
        reducedMotion:         state.reducedMotion,
        tutorialStep:          state.tutorialStep,
        notificationsEnabled:  state.notificationsEnabled,
        money:                 state.money.toString(),
        totalEarned:           state.totalEarned.toString(),
        ownedProperties:       state.ownedProperties,
        ownedSubBusinesses:    state.ownedSubBusinesses,
        lastTickTime:          state.lastTickTime,
        purchasedUpgrades:     state.purchasedUpgrades,
        unlockedAchievements:  state.unlockedAchievements,
        totalUpgradesDone:     state.totalUpgradesDone,
        prestigeMultiplier:    state.prestigeMultiplier,
        prestigeCount:         state.prestigeCount,
        xp:                    state.xp,
        loans:                 state.loans,
        dailyStreak:           state.dailyStreak,
        lastDailyBonus:        state.lastDailyBonus,
        claimedGoalIds:        state.claimedGoalIds,
        // Stock market
        stockPrices:           state.stockPrices,
        stockHoldings:         state.stockHoldings,
        stockAvgCost:          state.stockAvgCost,
        totalStockProfit:      state.totalStockProfit,
        lastStockTick:         state.lastStockTick,
        lastDividendTick:      state.lastDividendTick,
        // Mergers & contracts
        enterprises:           state.enterprises,
        activeContracts:       state.activeContracts,
        completedContractIds:  state.completedContractIds,
        // Advisors & research
        hiredAdvisors:         state.hiredAdvisors,
        lastSalaryTick:        state.lastSalaryTick,
        completedResearch:     state.completedResearch,
        activeResearch:        state.activeResearch,
        activeBoosts:          state.activeBoosts,
        activeSynergies:       state.activeSynergies,
        // Economic cycle
        economicPhase:              state.economicPhase,
        economicPhaseEndsAt:        state.economicPhaseEndsAt,
        // Reputation, regions, ops, prestige upgrades
        reputation:                 state.reputation,
        unlockedRegions:            state.unlockedRegions,
        activeOperations:           state.activeOperations,
        prestigeTokens:             state.prestigeTokens,
        purchasedPrestigeUpgrades:  state.purchasedPrestigeUpgrades,
        // Ventures
        activeVentures:             state.activeVentures,
        totalVentureProfit:         state.totalVentureProfit,
        completedVentureCount:      state.completedVentureCount,
        gameStartTime:              state.gameStartTime,
        empireNamee:                state.empireNamee,
        avatarId:                   state.avatarId,
        playerBio:                  state.playerBio,
        // Black market
        blackMarketDeals:           state.blackMarketDeals,
        blackMarketRefreshAt:       state.blackMarketRefreshAt,
        blackMarketSeed:            state.blackMarketSeed,
        propertyDiscountPct:        state.propertyDiscountPct,
        propertyDiscountExpiry:     state.propertyDiscountExpiry,
        activeSurges:               state.activeSurges,
        incomeSurgeMult:            state.incomeSurgeMult,
        incomeSurgeExpiry:          state.incomeSurgeExpiry,
        // Power Cards
        lastPowerCardTime:          state.lastPowerCardTime,
        powerCardActiveSec:         state.powerCardActiveSec,
        // CEO Events
        lastCeoEventTime:           state.lastCeoEventTime,
        completedCeoEventIds:       state.completedCeoEventIds,
        // Auction
        lastAuctionEnd:             state.lastAuctionEnd,
        auctionWonCount:            state.auctionWonCount,
        activeAuction:              state.activeAuction,
        // Daily Challenges
        dailyChallenges:            state.dailyChallenges,
        activeChallenges:           state.activeChallenges,
        lastChallengeDay:           state.lastChallengeDay,
        completedChallengeIds:      state.completedChallengeIds,
        // Net worth history
        netWorthHistory:            state.netWorthHistory,
        lastNetWorthSnap:           state.lastNetWorthSnap,
        // Transactions
        transactions:               state.transactions,
        // Underground economy
        heat:                       state.heat,
        streetCred:                 state.streetCred,
        influence:                  state.influence,
        contrabandInventory:        state.contrabandInventory,
        contrabandPrices:           state.contrabandPrices,
        ownedTerritories:           state.ownedTerritories,
        totalContrabandProfit:      state.totalContrabandProfit,
        // Crime system
        crimeStats:                 state.crimeStats,
        crimeEnergy:                state.crimeEnergy,
        crimeMaxEnergy:             state.crimeMaxEnergy,
        lastEnergyRegen:            state.lastEnergyRegen,
        dirtyMoney:                 state.dirtyMoney,
        totalDirtyEarned:           state.totalDirtyEarned,
        wantedLevel:                state.wantedLevel,
        lastWantedDecay:            state.lastWantedDecay,
        infamy:                     state.infamy,
        bustUntil:                  state.bustUntil,
        lastBustedCrimeId:          state.lastBustedCrimeId,
        activeTraining:             state.activeTraining,
        crimeInventory:             state.crimeInventory,
        hiredCrew:                  state.hiredCrew,
        crimeProficiency:           state.crimeProficiency,
        policeIntel:                state.policeIntel,
        crimeTimeline:              state.crimeTimeline,
        witnessWindow:              state.witnessWindow,
        witnessCount:               state.witnessCount,
        bribedOfficials:            state.bribedOfficials,
        totalCrimeEarnings:         state.totalCrimeEarnings,
        statBoostExpiry:            state.statBoostExpiry,
        statBoostAmount:            state.statBoostAmount,
        lastCrimeTick:              state.lastCrimeTick,
        ownedStreetGear:            state.ownedStreetGear,
        unlockedInfamyPerks:        state.unlockedInfamyPerks,
        assignedCrew:               state.assignedCrew,
        crewLastRun:                state.crewLastRun,
        // Transportation
        ownedFleets:                state.ownedFleets,
        activeRoutes:               state.activeRoutes,
        hiredTransportDrivers:      state.hiredTransportDrivers,
        transportUpgrades:          state.transportUpgrades,
        fleetSubUpgrades:           state.fleetSubUpgrades,
        activeSmugRoutes:           state.activeSmugRoutes,
        totalTransportEarned:       state.totalTransportEarned,
        // Legal & Tax System
        govTrust:                   state.govTrust,
        taxDueAt:                   state.taxDueAt,
        taxBillAmount:              state.taxBillAmount,
        taxStreak:                  state.taxStreak,
        totalTaxPaid:               state.totalTaxPaid,
        auditActive:                state.auditActive,
        auditEndsAt:                state.auditEndsAt,
        suspicionPoints:            state.suspicionPoints,
        legalVaultBalance:          state.legalVaultBalance,
        lastVaultInterestTick:      state.lastVaultInterestTick,
        ownedFronts:                state.ownedFronts,
        legalNotifications:               state.legalNotifications,
        authorityInvestigationEndsAt:     state.authorityInvestigationEndsAt,
        nextAuthorityInvestigationAt:     state.nextAuthorityInvestigationAt,
        lastLifestyleCheck:         state.lastLifestyleCheck,
        lastSuspicionDecay:         state.lastSuspicionDecay,
        lastTrustPassiveTick:       state.lastTrustPassiveTick,
      }),
      merge: (persisted: any, current: any) => {
        // Null-safety + Decimal round-trip live in normalizeSaveFields() so
        // this can't drift from the cloud-pull path in useCloudSync.ts, which
        // needs the exact same normalization applied to Supabase saves.
        // Cast back to `any` — normalizeSaveFields' Record<string, unknown>
        // return type otherwise leaks into this callback's inferred return,
        // which zustand's persist<S> generic unifies against every other
        // option here (partialize's `state` param included), widening it to
        // `unknown` project-wide.
        return normalizeSaveFields(persisted, current) as any;
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);

/**
 * Resets the store to a brand-new game — used when switching accounts on the
 * same device (sign out, delete account, guest erase) so the next account
 * never inherits whoever played here before.
 *
 * `getInitialState()` returns the literal object the store was created with,
 * captured once at module load — NOT the same as calling `persist.rehydrate()`
 * against empty storage, which leaves the current in-memory state untouched
 * (zustand's default `merge` spreads `{...current, ...undefined}`, a no-op).
 * The handful of fields below are re-stamped to the actual current time since
 * the captured initial state's timestamps are frozen at app boot, which could
 * otherwise misfire an "offline earnings" calc on the very first tick.
 */
export function resetGameToFresh(): void {
  const fresh = useGameStore.getInitialState();
  const now = Date.now();
  useGameStore.setState({
    ...fresh,
    // Rebuild these explicitly rather than trusting fresh.money/.totalEarned.
    // getInitialState() is captured once at module load and held in a closure
    // for the lifetime of the process — under Fast Refresh / Metro's module
    // re-evaluation that reference can end up stale relative to whatever
    // Decimal class identity the rest of the running app is using, so calls
    // like `.add()`/`.toNumber()` on the "reset" value fail even though it
    // looks like a Decimal. Constructing fresh ones with D() here sidesteps
    // that entirely.
    money: D(500),
    totalEarned: D(500),
    lastTickTime: now,
    lastStockTick: now,
    lastDividendTick: now,
    lastSalaryTick: now,
    economicPhaseEndsAt: now + 180_000,
    gameStartTime: now,
    lastEnergyRegen: now,
    lastWantedDecay: now,
    lastCrimeTick: now,
    lastTransportTick: now,
    lastTransportSalaryTick: now,
    lastDemandEventCheck: now,
    lastHeatDecay: now,
    lastContrabandPriceTick: now,
    lastInfluenceTick: now,
    lastRaidCheck: now,
    taxDueAt: now + 60 * 60 * 1000,
    nextAuthorityInvestigationAt: now + 60 * 60 * 1000,
    lastVaultInterestTick: now,
    lastLifestyleCheck: now,
    lastSuspicionDecay: now,
    lastTrustPassiveTick: now,
  }, true);
}
