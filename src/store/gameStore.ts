import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { throttledStorage } from './throttledStorage';
import { SUB_BUSINESS_CATALOG, type OwnedSubBusiness } from '../data/subBusinesses';
import { SYNERGIES } from '../data/synergies';
import { SAVE_VERSION, migrateSave, normalizeSaveFields, ensureStateShape } from './saveMigration';
import { D } from '../lib/num';
export { invalidateDerivedCaches } from './derived';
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
  PROPERTY_CATALOG, PREMIUM_MEGA_TIERS, PREMIUM_HIGH_TIERS,
  getMaintenanceRate, getMilestoneMultiplier,
  type OwnedProperty, type PropertyTier,
} from '../data/properties';
import { GLOBAL_UPGRADES } from '../data/globalUpgrades';
import type { GameState } from './types';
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
): number {
  const now = Date.now();
  let base = 0;
  for (const [id, owned] of Object.entries(ownedProperties)) {
    const def = PROPERTY_CATALOG.find(p => p.id === id);
    if (!def) continue;
    const upgBase = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.03 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.05 : 1.08;
    const upgradeMultiplier = Math.pow(upgBase, owned.upgradeLevel);
    const enterpriseBonus = enterprises.includes(id) ? 2 : 1;
    const rawMilestone = getMilestoneMultiplier(owned.count);
    const milestoneCap = PREMIUM_MEGA_TIERS.has(def.tier) ? 2 : PREMIUM_HIGH_TIERS.has(def.tier) ? 4 : Infinity;
    const milestoneBonus = Math.min(rawMilestone, milestoneCap);
    const grossIncome = def.baseIncome * owned.count * upgradeMultiplier * (owned.hasManager ? 1.5 : 1) * enterpriseBonus * milestoneBonus;
    const maintenanceRate = getMaintenanceRate(def.tier as PropertyTier, owned.count);
    base += grossIncome * (1 - maintenanceRate);
  }
  for (const [id, owned] of Object.entries(ownedSubBusinesses)) {
    const def = SUB_BUSINESS_CATALOG.find(s => s.id === id);
    if (!def) continue;
    // Kept in sync with derived.ts's online formula: scale with the parent
    // property's owned count so this doesn't flatline late-game.
    const parentOwned = ownedProperties[def.propertyId];
    const parentCount = parentOwned?.count ?? 1;
    const parentTier  = PROPERTY_CATALOG.find(p => p.id === def.propertyId)?.tier;
    const rawMilestone = getMilestoneMultiplier(parentCount);
    const milestoneCap = parentTier && PREMIUM_HIGH_TIERS.has(parentTier) ? 4 : Infinity;
    const milestoneBonus = Math.min(rawMilestone, milestoneCap);
    base += def.baseIncome * Math.pow(1.08, owned.level - 1) * parentCount * milestoneBonus;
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

export const useGameStore = create<GameState>()(
  persist(
    (set, get, api) => ({
  ...createMetaSlice(set, get, api),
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
          // Unrecoverable — return empty object; merge() will fill all defaults.
          return {};
        }
      },
      storage: createJSONStorage(() => throttledStorage),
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
        activeAdCampaigns:     state.activeAdCampaigns,
        lastTickTime:          state.lastTickTime,
        purchasedUpgrades:     state.purchasedUpgrades,
        unlockedAchievements:  state.unlockedAchievements,
        totalUpgradesDone:     state.totalUpgradesDone,
        prestigeMultiplier:    state.prestigeMultiplier,
        prestigeCount:         state.prestigeCount,
        lastPrestigeAt:        state.lastPrestigeAt,
        xp:                    state.xp,
        loans:                 state.loans,
        recentLoanTimestamps:  state.recentLoanTimestamps,
        dailyStreak:           state.dailyStreak,
        lastDailyBonus:        state.lastDailyBonus,
        lastDailySpinAt:       state.lastDailySpinAt,
        lastSpinPromptAt:      state.lastSpinPromptAt,
        notifSnoozes:          state.notifSnoozes,
        analystAffinity:       state.analystAffinity,

        // Gold coins. `unlockedSinks` is ACCESS the player paid for, so it is
        // persisted like `seasonTitles` and deliberately NOT reset by prestige.
        goldCoins:             state.goldCoins,
        goldCoinsEarnedTotal:  state.goldCoinsEarnedTotal,
        adsWatchedToday:       state.adsWatchedToday,
        adDayStamp:            state.adDayStamp,
        lastFreeClaimAt:       state.lastFreeClaimAt,
        unlockedSinks:         state.unlockedSinks,

        // ⚠️ AD BOOSTS. THESE WERE DECLARED IN `types.ts`, SEEDED BY THE v18
        // MIGRATION, AND THEN NEVER LISTED HERE — so none of them survived a
        // cold start. Three separate defects came out of that one omission:
        //
        //  · `lastSeenLevel` reset to 1 on every launch, so `checkLevelUp`
        //    immediately fired `pendingLevelUp = <current level>` and the
        //    celebration modal — WITH ITS CASH GRANT — paid out again on every
        //    single app start. Reported from a live save as a repeatable
        //    +$367.70M dialog at level 76. Capping the grant (see `levelUpCash`)
        //    fixed the SIZE of that payout; this is what stops it repeating.
        //  · `boostUses` reset, so every daily ad cap in `AD_BOOSTS` could be
        //    refilled by force-quitting the app. The caps are the entire
        //    "capped every day" half of the boost promise.
        //  · `turboBoostUntil` reset, so a 30-minute turbo the player had just
        //    watched up to six videos for vanished if the app was backgrounded
        //    long enough to be killed.
        //
        // A field being in `types.ts` and in a migration is NOT persistence.
        // Adding one means three lists: `types.ts`, this `partialize`, and
        // `SAVE_KEYS` in `useCloudSync.ts`.
        turboBoostUntil:       state.turboBoostUntil,
        boostUses:             state.boostUses,
        boostsWatchedTotal:    state.boostsWatchedTotal,
        lastSeenLevel:         state.lastSeenLevel,

        // ⚠️ `pendingLevelUp` is deliberately NOT persisted. It is a "show this
        // modal now" flag, not progress: `lastSeenLevel` is the durable record
        // of what has been celebrated, and `checkLevelUp` re-derives the flag on
        // the next XP gain. Persisting it would re-open the dialog on launch for
        // a level already claimed.

        claimedGoalIds:        state.claimedGoalIds,
        // Stock market
        stockPrices:           state.stockPrices,
        stockHoldings:         state.stockHoldings,
        stockAvgCost:          state.stockAvgCost,
        shortHoldings:         state.shortHoldings,
        totalStockProfit:      state.totalStockProfit,
        lastStockTick:         state.lastStockTick,
        lastDividendTick:      state.lastDividendTick,
        stockTradeWindows:     state.stockTradeWindows,
        // Mergers & contracts
        enterprises:            state.enterprises,
        activeContracts:        state.activeContracts,
        contractBoard:          state.contractBoard,
        contractBoardRefreshAt: state.contractBoardRefreshAt,
        contractRerollAt:       state.contractRerollAt,
        contractsCompleted:     state.contractsCompleted,
        contractsFailed:        state.contractsFailed,
        contractStreak:         state.contractStreak,
        contractBestStreak:     state.contractBestStreak,
        totalContractEarnings:  state.totalContractEarnings,
        contractResults:        state.contractResults,
        factionReputation:      state.factionReputation,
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
        foreclosureDeals:           state.foreclosureDeals,
        // Reputation, regions, ops, prestige upgrades
        reputation:                 state.reputation,
        lastDonationAt:             state.lastDonationAt,
        lastPRCampaignAt:           state.lastPRCampaignAt,
        unlockedRegions:            state.unlockedRegions,
        activeOperations:           state.activeOperations,
        prestigeTokens:             state.prestigeTokens,
        purchasedPrestigeUpgrades:  state.purchasedPrestigeUpgrades,
        // Ventures
        activeVentures:             state.activeVentures,
        totalVentureProfit:         state.totalVentureProfit,
        completedVentureCount:      state.completedVentureCount,
        gameStartTime:              state.gameStartTime,
        earlyBirdDiscountExpiry:    state.earlyBirdDiscountExpiry,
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
        contrabandAvgCost:          state.contrabandAvgCost,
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
        witnessPayout:              state.witnessPayout,
        lastFreeWitnessPay:         state.lastFreeWitnessPay,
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
        // Army & warfare
        troops:                     state.troops,
        trainingQueue:              state.trainingQueue,
        supplies:                   state.supplies,
        lastSupplyTick:             state.lastSupplyTick,
        hospital:                   state.hospital,
        activeHealing:              state.activeHealing,
        activeMarch:                state.activeMarch,
        spyMissions:                state.spyMissions,
        intelDossiers:              state.intelDossiers,
        barracksLevel:              state.barracksLevel,
        hospitalLevel:              state.hospitalLevel,
        activeBarracksUpgrade:      state.activeBarracksUpgrade,
        activeHospitalUpgrade:      state.activeHospitalUpgrade,
        militaryResearchLevels:     state.militaryResearchLevels,
        activeMilitaryResearch:     state.activeMilitaryResearch,
        battleReports:              state.battleReports,
        targetCooldowns:            state.targetCooldowns,
        totalBattlesWon:            state.totalBattlesWon,
        totalBattlesLost:           state.totalBattlesLost,
        totalLooted:                state.totalLooted,
        troopsLostTotal:            state.troopsLostTotal,
        lastArmyRaidCheck:          state.lastArmyRaidCheck,
        armyShieldBroken:           state.armyShieldBroken,
        armyIntroSeen:              state.armyIntroSeen,
        armyPresets:                state.armyPresets,
        // Heroes
        heroShards:                 state.heroShards,
        heroXp:                     state.heroXp,
        ownedHeroes:                state.ownedHeroes,
        activeHeroIds:              state.activeHeroIds,
        nextFreeRecruitAt:          state.nextFreeRecruitAt,
        // Industry & Supply Chain
        warehouseStock:             state.warehouseStock,
        warehouseTier:              state.warehouseTier,
        facilities:                 state.facilities,
        totalIndustryEarned:        state.totalIndustryEarned,
        // Boardrooms
        boardrooms:                 state.boardrooms,
        // Politics & Lobbying
        activeElection:             state.activeElection,
        enactedBills:               state.enactedBills,
        lastElectionResult:         state.lastElectionResult,
        politicalCapital:           state.politicalCapital,
        exposure:                   state.exposure,
        activeWaivers:              state.activeWaivers,
        ownedWaivers:               state.ownedWaivers,
        scandalCooldownEnd:         state.scandalCooldownEnd,
        politicalFaction:           state.politicalFaction,
        // Mega-Projects & City Concessions
        megaProjects:               state.megaProjects,
        // C-Suite Executives
        hiredExecs:                 state.hiredExecs,
        chronicle:                  state.chronicle,
        valePactEndsAt:             state.valePactEndsAt,
        activeDisagreement:         state.activeDisagreement,
        // Offshore Havens & Shell Companies
        incorporatedHavens:         state.incorporatedHavens,
        globalSuspicion:            state.globalSuspicion,
        interpolInvestigationEndsAt: state.interpolInvestigationEndsAt,
        // Collectibles & Alternative Assets
        ownedCollectibles:          state.ownedCollectibles,
        activeVipAuction:           state.activeVipAuction,
        lastVipAuctionEnd:          state.lastVipAuctionEnd,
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
        if (state) {
          useGameStore.setState(ensureStateShape(state as any));
        }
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
    money: D(5000),
    totalEarned: D(5000),
    lastTickTime: now,
    lastStockTick: now,
    lastDividendTick: now,
    lastSalaryTick: now,
    economicPhaseEndsAt: now + 180_000,
    gameStartTime: now,
    earlyBirdDiscountExpiry: now + 2 * 60 * 60 * 1000,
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
  }, true);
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
