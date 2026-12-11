import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { throttledJSONStorage } from './throttledStorage';
import { SUB_BUSINESS_CATALOG, getSubBusinessBaseGrossPerSecond, type OwnedSubBusiness } from '../data/subBusinesses';
import { SYNERGIES } from '../data/synergies';
import { SAVE_VERSION, migrateSave, normalizeSaveFields, ensureStateShape } from './saveMigration';
import { extractGameSave } from './saveSchema';
import { D } from '../lib/num';
export { invalidateDerivedCaches } from './derived';
import { createEmpireOperationsSlice } from './slices/empireOperationsSlice';
import { createControlNetworkSlice } from './slices/controlNetworkSlice';
import { createWorldVenuesSlice } from './slices/worldVenuesSlice';
import { createEmpireEngagementSlice } from './slices/empireEngagementSlice';
import { createRivalStrategySlice } from './slices/rivalStrategySlice';
import { createCityLifeSlice } from './slices/cityLifeSlice';
import { createEmpireHQSlice } from './slices/empireHQSlice';
import { createCitySlice } from './slices/citySlice';
import { leaseIncomeMultiplier, type TenantLease } from '../data/empireOperations';
import { createMetaSlice } from './slices/metaSlice';
import { createLoansSlice } from './slices/loansSlice';
import { createAdvisorsSlice } from './slices/advisorsSlice';
import { createResearchSlice } from './slices/researchSlice';
import { createSynergiesSlice } from './slices/synergiesSlice';
import { createEconomyReputationSlice } from './slices/economyReputationSlice';
import { createRegionsOperationsSlice } from './slices/regionsOperationsSlice';
import { createVenturesSlice } from './slices/venturesSlice';
import { createBlackMarketSlice } from './slices/blackMarketSlice';
import { createPowerCardsSlice } from './slices/powerCardsSlice';
import { createCeoEventsSlice } from './slices/ceoEventsSlice';
import { createAuctionsSlice } from './slices/auctionsSlice';
import { createDailyGoalsSlice } from './slices/dailyGoalsSlice';
import { createAchievementsSlice } from './slices/achievementsSlice';
import { createDailyChallengesSlice } from './slices/dailyChallengesSlice';
import { createStocksSlice } from './slices/stocksSlice';
import { createMergersContractsSlice } from './slices/mergersContractsSlice';
import { createPropertiesSlice } from './slices/propertiesSlice';
import { createSubBusinessesSlice } from './slices/subBusinessesSlice';
import { createPrestigeSlice } from './slices/prestigeSlice';
import { createLegalTaxSlice } from './slices/legalTaxSlice';
import { createCrimeSlice } from './slices/crimeSlice';
import { createTransportationSlice } from './slices/transportationSlice';
import { createUndergroundSlice } from './slices/undergroundSlice';
import { createBlackMarketFloorSlice } from './slices/blackMarketFloorSlice';
import { createArmySlice } from './slices/armySlice';
import { createHeroesSlice } from './slices/heroesSlice';
import { createNemesisSlice } from './slices/nemesisSlice';
import { createSeasonSlice } from './slices/seasonSlice';
import { createGoldSlice } from './slices/goldSlice';
import { createAdBoostSlice } from './slices/adBoostSlice';
import { createIndustrySlice } from './slices/industrySlice';
import { createBoardroomSlice } from './slices/boardroomSlice';
import { createChronicleSlice } from './slices/chronicleSlice';
import { createPoliticsSlice } from './slices/politicsSlice';
import { createMegaProjectsSlice } from './slices/megaProjectsSlice';
import { createOffshoreSlice } from './slices/offshoreSlice';
import { createCollectiblesSlice } from './slices/collectiblesSlice';
import { createExecutiveSlice } from './slices/executiveSlice';
import { createLivingDistrictsSlice } from './slices/livingDistrictsSlice';
import { createRiskDeskSlice } from './slices/riskDeskSlice';
import { createPropertyWorkSlice } from './slices/propertyWorkSlice';
import { districtForProperty, districtIncomeMultiplier, type DistrictId, type DistrictState } from '../data/livingDistricts';
import { controlIncomeMultiplier, type ControlSite } from '../data/controlNetwork';

export { COLLECTIBLES_CATALOG, COLLECTIBLES_LIST, CLOUT_TIERS, VIP_RIVAL_BIDDERS, getCloutTier, BROKERAGE_BUY_PREMIUM, LIQUIDATION_DISCOUNT } from '../data/collectibles';
export type { CollectibleCategory, CollectibleDef, CloutTierDef, VipAuctionLot, VipRivalBidder } from '../data/collectibles';
export { OFFSHORE_HAVENS_CATALOG, OFFSHORE_HAVENS_LIST, COUNSEL_RETAINER_COST, NOMINEE_DIRECTORS_COST, INVESTIGATION_DURATION_MS } from '../data/offshoreHavens';
export type { HavenId, OffshoreHavenDef } from '../data/offshoreHavens';
export { MEGA_PROJECTS_CATALOG, MEGA_PROJECTS_LIST } from '../data/megaProjects';
export type { MegaProjectDef, ProjectStageDef, MegaProjectBuffsDef } from '../data/megaProjects';
export { INDUSTRY_FACILITIES, RAW_MATERIALS, FINISHED_GOODS, WAREHOUSE_TIERS } from '../data/industry';
export type { RawMaterialId, FinishedGoodId, OutputRoute, FacilityDef } from '../data/industry';
export { BOARDROOM_CATALOG, DIVIDEND_POLICIES } from '../data/boardrooms';
export type { DividendPolicy, BoardroomDef } from '../data/boardrooms';
export { LEGISLATIVE_BILLS, CANDIDATE_PAIRS, CAMPAIGN_DONATION_TIERS, ELECTION_CYCLE_MS } from '../data/politics';
export type { LegislativeBillDef, CandidateDef } from '../data/politics';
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
export type { SubBusinessDef, OwnedSubBusiness } from '../data/subBusinesses';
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
export { SUB_BUSINESS_CATALOG, getSubsForProperty } from '../data/subBusinesses';
export { SYNERGIES } from '../data/synergies';
export { LOAN_TIERS } from '../data/loans';
export type { ActiveLoan } from '../data/loans';
export { ALL_GOALS, getActiveGoals, getGoalProgress, getDailyReward } from '../data/goals';
export type { GoalDef } from '../data/goals';
export { STOCK_CATALOG } from '../data/stocks';
export {
  CONTRACT_TEMPLATES, CONTRACT_TIERS, CONTRACT_SLOTS, TIER_ORDER, METRIC_INFO,
  BOARD_REFRESH_MS, BOARD_REROLL_COOLDOWN_MS, STREAK_MAX, STREAK_STEP,
  contractProgress, requirementLabel, formatContractAmount,
  streakMultiplier, contractPayout, generateContractBoard,
} from '../data/contracts';
export type { ActiveContract, ContractOffer, ContractResult, ContractTier } from '../data/contracts';

// ─── Catalogs (moved to src/data/* — re-exported here so existing imports of
// `from '../store/gameStore'` keep working unchanged) ──────────────────────────
export {
  PROPERTY_CATALOG, PREMIUM_MEGA_TIERS, PREMIUM_HIGH_TIERS,
  getMaintenanceRate, getPriceMult, getMilestoneMultiplier, nextMilestone, getPlayerLevel,
} from '../data/properties';
export type { PropertyTier, PropertyDef, OwnedProperty } from '../data/properties';
export { GLOBAL_UPGRADES } from '../data/globalUpgrades';
export type { GlobalUpgradeDef } from '../data/globalUpgrades';
export { MARKET_EVENTS } from '../data/marketEvents';
export type { MarketEventDef, ActiveMarketEvent } from '../data/marketEvents';
export { ACHIEVEMENT_DEFS } from '../data/achievements';
export type { AchievementDef } from '../data/achievements';
export { calcBailCost, calcLawyerCost } from '../data/crimes';
export { getRefurbishCost, getAdCampaignCost, estimatePropertyIncome } from './slices/propertiesSlice';

import {
  PROPERTY_CATALOG, getPropertyBaseNetPerSecond,
  type OwnedProperty,
} from '../data/properties';
import { GLOBAL_UPGRADES } from '../data/globalUpgrades';
import type { GameState } from './types';
import { userMessage } from '../lib/userMessage';
export type { GameState } from './types';

// ─── Store ────────────────────────────────────────────────────────────────────

// ─── Offline earnings helper (pure, no store access) ──────────────────────────

export function calcOfflineIncome(
  ownedProperties: Record<string, OwnedProperty>,
  ownedSubBusinesses: Record<string, OwnedSubBusiness>,
  purchasedUpgrades: string[],
  prestigeMultiplier: number,
  seconds: number,
  enterprises: string[] = [],
  activeSynergies: Record<string, number> = {},
  livingDistricts: Partial<Record<DistrictId, DistrictState>> = {},
  tenantLeases: Record<string, TenantLease> = {},
  at = Date.now(),
  controlSites: Partial<Record<DistrictId, ControlSite>> = {},
): number {
  const now = at;
  let base = 0;
  for (const [id, owned] of Object.entries(ownedProperties)) {
    const def = PROPERTY_CATALOG.find(p => p.id === id);
    if (!def) continue;
    const districtId = districtForProperty(id);
    base += getPropertyBaseNetPerSecond(def, owned, enterprises.includes(id))
      * (districtId ? districtIncomeMultiplier(livingDistricts[districtId]) : 1)
      * controlIncomeMultiplier(controlSites, districtId, now)
      * leaseIncomeMultiplier(tenantLeases[id], owned, now);
  }
  for (const [id, owned] of Object.entries(ownedSubBusinesses)) {
    const def = SUB_BUSINESS_CATALOG.find(s => s.id === id);
    if (!def) continue;
    // Scale with the parent property exactly as live income does.
    const parentOwned = ownedProperties[def.propertyId];
    const parentCount = parentOwned?.count ?? 1;
    const parentTier  = PROPERTY_CATALOG.find(p => p.id === def.propertyId)?.tier;
    base += getSubBusinessBaseGrossPerSecond(def, owned.level, parentCount, parentTier);
  }
  const globalMult = GLOBAL_UPGRADES
    .filter(u => purchasedUpgrades.includes(u.id))
    .reduce((acc, u) => acc * u.multiplier, 1);
  const rawSynergyMult = SYNERGIES.reduce((acc, syn) => {
    const boosted = (activeSynergies[syn.id] ?? 0) > now;
    return boosted ? acc * syn.incomeMultiplier : acc;
  }, 1);
  const synergyMult = Math.min(rawSynergyMult, 2.5);
  return base * globalMult * prestigeMultiplier * synergyMult * seconds;
}

export const useHydrationStore = create<{ error: string | null }>(() => ({ error: null }));

export const useGameStore = create<GameState>()(
  persist(
    (set, get, api) => ({
  ...createMetaSlice(set, get, api),
  ...createEmpireOperationsSlice(set, get, api),
  ...createControlNetworkSlice(set, get, api),
  ...createWorldVenuesSlice(set, get, api),
  ...createEmpireEngagementSlice(set, get, api),
  ...createRivalStrategySlice(set, get, api),
  ...createCityLifeSlice(set, get, api),
  ...createEmpireHQSlice(set, get, api),
  ...createCitySlice(set, get, api),
  ...createGoldSlice(set, get, api),
  ...createAdBoostSlice(set, get, api),
  ...createLoansSlice(set, get, api),
  ...createAdvisorsSlice(set, get, api),
  ...createResearchSlice(set, get, api),
  ...createSynergiesSlice(set, get, api),
  ...createEconomyReputationSlice(set, get, api),
  ...createRegionsOperationsSlice(set, get, api),
  ...createVenturesSlice(set, get, api),
  ...createBlackMarketSlice(set, get, api),
  ...createPowerCardsSlice(set, get, api),
  ...createCeoEventsSlice(set, get, api),
  ...createAuctionsSlice(set, get, api),
  ...createDailyGoalsSlice(set, get, api),
  ...createAchievementsSlice(set, get, api),
  ...createDailyChallengesSlice(set, get, api),
  ...createStocksSlice(set, get, api),
  ...createMergersContractsSlice(set, get, api),
  ...createPropertiesSlice(set, get, api),
  ...createPropertyWorkSlice(set, get, api),
  ...createLivingDistrictsSlice(set, get, api),
  ...createRiskDeskSlice(set, get, api),
  ...createSubBusinessesSlice(set, get, api),
  ...createPrestigeSlice(set, get, api),
  ...createLegalTaxSlice(set, get, api),
  ...createCrimeSlice(set, get, api),
  ...createTransportationSlice(set, get, api),
  ...createUndergroundSlice(set, get, api),
  ...createBlackMarketFloorSlice(set, get, api),
  ...createArmySlice(set, get, api),
  ...createHeroesSlice(set, get, api),
  ...createNemesisSlice(set, get, api),
  ...createSeasonSlice(set, get, api),
  ...createIndustrySlice(set, get, api),
  ...createBoardroomSlice(set, get, api),
    ...createChronicleSlice(set, get, api),
  ...createPoliticsSlice(set, get, api),
  ...createMegaProjectsSlice(set, get, api),
  ...createOffshoreSlice(set, get, api),
  ...createCollectiblesSlice(set, get, api),
  ...createExecutiveSlice(set, get, api),
  saveVersion: SAVE_VERSION,
  saveOwnerId: null,

  // Meta/settings — see slices/metaSlice.ts
  // Crime system — see slices/crimeSlice.ts
  // Transportation system — see slices/transportationSlice.ts
  // Underground economy — see slices/undergroundSlice.ts
    }),
    {
      name: 'business-empire-v2',
      version: SAVE_VERSION,
      migrate: (persistedState: unknown, fromVersion: number) => {
        try {
          return migrateSave(persistedState as Record<string, unknown>, fromVersion);
        } catch {
          throw new Error('The saved game could not be migrated. The original copy has been kept.');
        }
      },
      storage: throttledJSONStorage,
      partialize: extractGameSave,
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
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          useHydrationStore.setState({ error: userMessage(error, 'Saved progress could not be read.') });
          return;
        }
        if (state) {
          useGameStore.setState(ensureStateShape(state as any));
        }
        state?.setHasHydrated(true);
        useHydrationStore.setState({ error: null });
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
export function getFreshGameState(): GameState {
  const fresh = useGameStore.getInitialState();
  const now = Date.now();
  return {
    ...fresh,
    // Rebuild these explicitly rather than trusting fresh.money/.totalEarned.
    // getInitialState() is captured once at module load and held in a closure
    // for the lifetime of the process — under Fast Refresh / Metro's module
    // re-evaluation that reference can end up stale relative to whatever
    // Decimal class identity the rest of the running app is using, so calls
    // like `.add()`/`.toNumber()` on the "reset" value fail even though it
    // looks like a Decimal. Constructing fresh ones with D() here sidesteps
    // that entirely.
    money: D(5000),
    totalEarned: D(5000),
    lastTickTime: now,
    lastStockTick: now,
    lastDividendTick: now,
    lastSalaryTick: now,
    economicPhaseEndsAt: now + 180_000,
    gameStartTime: now,
    lastPrestigeAt: now,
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
    lastFrontIncomeAt: now,
    lastDistrictTickAt: now,
    lastIndustryTick: now, lastOperationsAt: now,
  };
}

export function resetGameToFresh(): void {
  useGameStore.setState({ ...getFreshGameState(), _hasHydrated: true }, true);
}

/**
 * Device preferences a restart must never touch. They describe the PHONE, not
 * the empire — a player who restarts has not asked for their sound back on or
 * their 3D detail reset. Both restart buttons (Profile and Settings) go through
 * `restartEmpire`, so a new device setting is added here once.
 */
export const DEVICE_SETTING_KEYS = [
  'musicEnabled', 'sfxEnabled', 'hapticsEnabled', 'reducedMotion', 'graphicsQuality', 'chatMutedCodes',
  'analyticsConsent', 'notificationsEnabled',
] as const satisfies readonly (keyof GameState)[];

/** Fresh empire, keeping device settings plus any listed profile fields. */
export function restartEmpire(keep: readonly (keyof GameState)[] = [], extra: Partial<GameState> = {}): void {
  const before = useGameStore.getState();
  const kept: Partial<GameState> = {};
  for (const key of [...DEVICE_SETTING_KEYS, ...keep]) (kept as Record<string, unknown>)[key] = before[key];
  resetGameToFresh();
  useGameStore.setState({ ...kept, ...extra });
}

// ─────────────────────────────────────────────────────────────────────────────
// DEV-ONLY store handle.
//
// Stripped from release builds by the __DEV__ guard. Exists so the store can be
// driven from a debugger or an automated browser session — seeding XP, cash or
// an army to exercise late-game systems that would otherwise take hours of real
// play to reach. Never referenced by app code.
//
//   __GAME_STORE__.getState().trainTroops('infantry', 50)
// ─────────────────────────────────────────────────────────────────────────────
if (__DEV__) {
  (globalThis as unknown as Record<string, unknown>).__GAME_STORE__ = useGameStore;
}
