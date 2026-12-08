/**
 * GameState — the composed shape of the whole game store.
 *
 * This is a plain type-only module: every slice file (`src/store/slices/*`)
 * and `src/store/derived.ts` imports `GameState` from here via `import type`,
 * which is fully erased at compile time. That's what lets every slice type
 * its `StateCreator<GameState, [], [], XxxSlice>` against the FULL composed
 * state (so cross-slice reads/writes like `crimeSlice` touching `heat` or
 * `legalTaxSlice`'s fields type-check normally) without any slice file ever
 * importing the executable `gameStore.ts` module itself — there's no runtime
 * circular dependency here, unlike the real one between gameStore.ts and
 * lib/analytics.ts.
 */
import type { Decimal } from '../lib/num';
import type { OwnedProperty, PropertyCarePolicy, PropertyCampaignGoal } from '../data/properties';
import type { ActiveMarketEvent } from '../data/marketEvents';
import type { AchievementDef } from '../data/achievements';
import type { OwnedSubBusiness } from '../data/subBusinesses';
import type { ActiveLoan } from '../data/loans';
import type { FleetUpgradeJob, FleetUpgradeReport } from '../data/fleetWork';
import type { RouteCampaign, RouteCampaignStrategy } from '../data/transportOperations';
import type { ActiveContract, ContractOffer, ContractResult } from '../data/contracts';
import type { SpinRewardDef } from '../data/dailySpin';
import type { EconomicPhase } from '../data/research';
import type { ForeclosureDeal } from './slices/economyReputationSlice';
import type { StockShortPosition, StockWhisper, StockTradeWindow } from '../data/stocks';
import type { Affinity as AnalystAffinity, MoveCategory as AnalystCategory } from '../data/analyst';
import type { CoinSinkId } from '../data/goldCoins';
import type { BoostId, BoostUseState, BoostContext } from '../data/adBoosts';
import type { ActiveVenture } from '../data/ventures';
import type { BlackMarketDeal } from '../data/blackMarket';
import type { AuctionLot, Listing } from '../data/blackMarketFloor';
import type { FloorResult } from './slices/blackMarketFloorSlice';
import type { PowerCardDef } from '../data/powerCards';
import type { NemesisMessage, GateSnapshot, GateProgress } from '../data/nemesis';
import type { SeasonTierId, SeasonHistoryEntry, SeasonMutator, DivisionLeaderboardEntry } from '../data/season';
import type { TaxPeriod, TaxReceipt } from '../data/taxFiling';
import type { CeoEventDef } from '../data/ceoEvents';
import type { ChronicleSlice } from './slices/chronicleSlice';
import type { ActiveAuction } from '../data/auctions';
import type { ChallengeDef, ActiveChallenge } from '../data/challenges';
import type { TroopClassId, CombatClassId } from '../data/troops';
import type { TroopTiers } from '../data/troopTiers';
import type { ArmyComposition, SideMods, BattleResult } from '../data/combat';
import type { AttackStance, DefensePosture } from '../data/armyDoctrine';
import type { GhostSource } from '../data/warlords';
import type {
  TrainingBatch, HealingBatch, SpyMission, ActiveMarch,
  IntelDossier, BattleReport, OfflineArmyReport, ActiveMilitaryResearch,
  ActiveFacilityUpgrade,
} from './slices/armySlice';
import type { HeroOwned, RecruitPool } from '../data/heroes';
import type { HeroRecruitResult } from './slices/heroesSlice';
import type { IndustrySlice } from './slices/industrySlice';
import type { BoardroomSlice } from './slices/boardroomSlice';
import type { PoliticsSlice } from './slices/politicsSlice';
import type { MegaProjectsSlice } from './slices/megaProjectsSlice';
import type { OffshoreSlice } from './slices/offshoreSlice';
import type { CollectiblesSlice } from './slices/collectiblesSlice';
import type { ExecutiveSlice } from './slices/executiveSlice';
import type { LivingDistrictsSlice } from './slices/livingDistrictsSlice';
import type { RiskDeskSlice } from './slices/riskDeskSlice';
import type { PropertyWorkSlice } from './slices/propertyWorkSlice';
import type { EmpireOperationsSlice } from './slices/empireOperationsSlice';
import type { ControlNetworkSlice } from './slices/controlNetworkSlice';
import type { WorldVenuesSlice } from './slices/worldVenuesSlice';
import type { EmpireEngagementSlice } from './slices/empireEngagementSlice';
import type { RivalStrategySlice } from './slices/rivalStrategySlice';
import type { CityLifeSlice } from './slices/cityLifeSlice';
import type { CitySlice } from './slices/citySlice';
import type { EmpireHQSlice } from './slices/empireHQSlice';
import type { CeoEventsSlice } from './slices/ceoEventsSlice';

export interface GameState extends
  ChronicleSlice, IndustrySlice, BoardroomSlice, PoliticsSlice, MegaProjectsSlice, OffshoreSlice, CollectiblesSlice, ExecutiveSlice, LivingDistrictsSlice, RiskDeskSlice, PropertyWorkSlice, CeoEventsSlice, EmpireOperationsSlice, ControlNetworkSlice, WorldVenuesSlice, EmpireEngagementSlice, RivalStrategySlice, CityLifeSlice, EmpireHQSlice, CitySlice {
  saveVersion: number;
  saveOwnerId: string | null;
  lastFrontIncomeAt: number;
  analyticsConsent: boolean;  // gates both Sentry and analytics; default true; toggled from Settings
  // User preferences (persist through restarts)
  musicEnabled:    boolean;
  sfxEnabled:      boolean;
  hapticsEnabled:  boolean;
  reducedMotion:   boolean;
  graphicsQuality: import('../data/sceneMotion').GraphicsQuality;
  avatarId:        string;
  // Tutorial / coachmark progress (0 = not started, 1–3 = step completed, 99 = all done)
  tutorialStep:    number;
  notificationsEnabled: boolean;
  money: Decimal;
  totalEarned: Decimal;
  ownedProperties: Record<string, OwnedProperty>;
  activeAdCampaigns: Record<string, number>;
  lastTickTime: number;
  purchasedUpgrades: string[];
  unlockedAchievements: string[];
  totalUpgradesDone: number;
  prestigeMultiplier: number;
  prestigeCount: number;
  lastPrestigeAt: number;
  marketEvent: ActiveMarketEvent | null;
  pendingAchievement: AchievementDef | null;
  ownedSubBusinesses: Record<string, OwnedSubBusiness>;
  xp: number;
  loans: ActiveLoan[];
  recentLoanTimestamps: number[];
  dailyStreak: number;
  lastDailyBonus: number;
  lastDailySpinAt: number;
  rewardedSpinTickets: number;
  lastSpinPromptAt: number;
  claimedGoalIds: string[];
  _hasHydrated: boolean;
  offlineEarnings: number | null;
  offlineSeconds: number | null;

  // Stock market
  stockPrices: Record<string, { price: number; history: number[] }>;
  stockHoldings: Record<string, number>;
  stockAvgCost: Record<string, number>;   // average cost per share for each held stock
  shortHoldings: Record<string, StockShortPosition>;
  whispers: StockWhisper[];
  lastWhisperRefresh: number;
  totalStockProfit: number;
  lastStockTick: number;
  lastDividendTick: number;
  stockTradeWindows: Record<string, StockTradeWindow>;

  // Enterprise mergers
  enterprises: string[];

  // Contracts
  activeContracts: ActiveContract[];
  contractBoard: ContractOffer[];
  contractBoardRefreshAt: number;
  contractRerollAt: number;
  contractsCompleted: number;
  contractsFailed: number;
  factionReputation: Record<string, number>;
  contractStreak: number;
  contractBestStreak: number;
  totalContractEarnings: number;
  contractResults: ContractResult[];

  // Advisors
  hiredAdvisors: string[];
  lastSalaryTick: number;

  // Research
  completedResearch: string[];                   // ever completed — used for prerequisites only
  activeResearch: { id: string; completesAt: number; durationMs?: number } | null;
  activeBoosts: Record<string, number>;          // researchId → expiresAt — boost effects gated here
  activeSynergies: Record<string, number>;       // synergyId → expiresAt — time-limited synergy boosts

  // Economic cycle
  economicPhase: EconomicPhase;
  economicPhaseEndsAt: number;
  foreclosureDeals: ForeclosureDeal[];

  // Reputation (0–100)
  reputation: number;
  lastDonationAt: number;
  lastPRCampaignAt: number;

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
  witnessPayout: number;                       // payout of the crime that spotted these witnesses
  lastFreeWitnessPay: number;                  // timestamp of last Master Manipulator free witness payoff (0 = never used)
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
  streetCred: number;
  contrabandAvgCost: Record<string, number>;                  // cumulative cred from contraband sales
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
  fleetUpgradeJobs: Record<string, FleetUpgradeJob>;
  fleetUpgradeReports: FleetUpgradeReport[];
  workshopRushCreditMs: number;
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
  /** Notification id → when it becomes visible again. See data/notifications.ts. */
  notifSnoozes: Record<string, number>;
  /** The Analyst's learned preference model. See data/analyst.ts. */
  analystAffinity: AnalystAffinity;

  // ── Gold Coins (premium currency) ─────────────────────────────────────────────
  /** ⚠️ Buys ACCESS and COSMETICS only, never income. See data/goldCoins.ts. */
  goldCoins: number;
  goldCoinsEarnedTotal: number;
  adsWatchedToday: number;
  adDayStamp: number;
  lastFreeClaimAt: number;
  unlockedSinks: CoinSinkId[];

  // ── Ad boosts (rewarded video → temporary, capped power) ────────────────────
  /** ⚠️ A DIFFERENT promise from coins: capped and temporary. data/adBoosts.ts. */
  turboBoostUntil: number;
  boostUses: BoostUseState;
  boostsWatchedTotal: number;
  lastSeenLevel: number;
  pendingLevelUp: number;

  // ── Legal & Tax System ────────────────────────────────────────────────────────
  govTrust: number;               // 0–100
  taxDueAt: number;               // fixed deadline for the open filing
  taxBillAmount: number;          // unpaid tax accrued from credited operating profit
  taxStreak: number;              // consecutive compliant closed filings
  totalTaxPaid: number;
  taxPeriod: TaxPeriod | null;
  taxAutoPay: boolean;
  taxReceipts: TaxReceipt[];
  /** Unpaid tax being garnished out of income. See `data/tax.ts`. */
  taxArrears: number;
  lastTaxGarnishAt: number;       // last credited withholding, not a paydown clock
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

  // ── Army & warfare ────────────────────────────────────────────────────────
  troops: Record<TroopClassId, number>;
  trainingQueue: TrainingBatch[];
  supplies: number;
  materials: number;
  fuel: number;
  lastSupplyTick: number;
  hospital: Record<CombatClassId, number>;
  activeHealing: HealingBatch[];
  activeMarch: ActiveMarch | null;
  additionalMarches: ActiveMarch[];
  spyMissions: SpyMission[];
  intelDossiers: Record<string, IntelDossier>;
  barracksLevel: number;
  hospitalLevel: number;
  /** City wall level, 0 = none (data/cityWall.ts). */
  wallLevel: number;
  /** Combat classes promoted above T1 (data/troopTiers.ts). */
  troopTiers: TroopTiers;
  wildTiles: Record<string, import('../data/wilderness').WildHolding>;
  /** The one (online) army's cached headline numbers — see data/worldArmyStats.ts. */
  worldArmy: import('../data/worldArmyStats').WorldArmyStats;
  setWorldArmy: (next: import('../data/worldArmyStats').WorldArmyStats | null) => void;
  activeBarracksUpgrade: ActiveFacilityUpgrade | null;
  activeHospitalUpgrade: ActiveFacilityUpgrade | null;
  militaryResearchLevels: Record<string, number>;
  activeMilitaryResearch: ActiveMilitaryResearch | null;
  battleReports: BattleReport[];
  targetCooldowns: Record<string, number>;
  totalBattlesWon: number;
  totalBattlesLost: number;
  totalLooted: number;
  troopsLostTotal: number;
  armyPresets: Record<string, ArmyComposition>;
  armyDefensePosture: DefensePosture;
  armyCampaignWins: Record<string, number>;
  setArmyDefensePosture: (posture: DefensePosture) => boolean;
  lastArmyRaidCheck: number;
  offlineArmyReport: OfflineArmyReport | null;
  armyShieldBroken: boolean;
  armyIntroSeen: boolean;

  suppliesPerSec: () => number;
  armyResourceRates: () => Record<'materials' | 'fuel', number>;
  armyUpkeepPerSec: () => number;
  armyPower: () => number;
  maxBatchSize: () => number;
  hospitalCapacity: () => number;
  suppliesCap: () => number;
  queueSlots: () => number;
  trainSpeedMult: () => number;
  healSpeedMult: () => number;
  isTroopUnlocked: (classId: TroopClassId) => boolean;
  troopsInBarracks: () => number;
  garrison: () => ArmyComposition;
  ownSideMods: (defending: boolean) => SideMods;
  isShielded: () => boolean;
  shieldUntil: () => number | null;

  trainTroops: (classId: TroopClassId, count: number) => boolean;
  cancelTraining: (index: number) => boolean;
  dismissTroops: (classId: TroopClassId, count: number) => boolean;
  launchAttack: (targetId: string, kind: 'npc' | 'ghost' | 'wild', army: ArmyComposition, ghost?: GhostSource, stance?: AttackStance) => boolean;
  recallMarch: (targetId: string) => boolean;
  abandonWildTile: (tileId: string) => boolean;
  healTroops: (classId: CombatClassId, count: number) => boolean;
  healAllWounded: () => boolean;
  saveArmyPreset: (name: string, army: ArmyComposition) => void;
  deleteArmyPreset: (name: string) => void;
  launchSpyMission: (targetId: string, spies: number, kind: 'npc' | 'ghost', ghost?: GhostSource) => boolean;
  upgradeBarracks: () => boolean;
  /** Build the next city wall level; re-checks HQ level and cash. */
  buildWall: () => boolean;
  /** Promote a combat class one troop tier; re-checks HQ level, unlock and costs. */
  promoteTroopClass: (classId: CombatClassId) => boolean;
  /** Take troops out of the home army to send to the World (data/worldTransfer.ts). */
  releaseTroopsForWorld: (classId: TroopClassId, count: number) => boolean;
  /** Put back troops whose World transfer the server refused. */
  restoreTroopsFromWorld: (classId: TroopClassId, count: number) => void;
  upgradeHospital: () => boolean;
  cancelBarracksUpgrade: () => boolean;
  cancelHospitalUpgrade: () => boolean;
  startMilitaryResearch: (id: string) => boolean;
  cancelMilitaryResearch: () => boolean;
  tickArmy: () => void;
  _resolveArmyAt: (now: number, resolveRaid: boolean) => void;
  processOfflineArmy: (gapSeconds: number) => void;
  clearOfflineArmyReport: () => void;
  markReportsRead: () => void;
  dismissArmyIntro: () => void;

  // ── Heroes ──────────────────────────────────────────────────────────────
  heroShards: Record<string, number>;
  heroXp: Record<string, number>;
  ownedHeroes: Record<string, HeroOwned>;
  activeHeroIds: string[];
  nextFreeRecruitAt: Record<RecruitPool, number>;
  lastHeroRecruitResult: HeroRecruitResult | null;

  heroAttackBonus: () => number;
  heroDefenseBonus: () => number;
  heroHealthBonus: () => number;
  heroPower: (heroId: string) => number;
  totalActiveHeroPower: () => number;

  recruitDraw: (pool: RecruitPool, count: number, free: boolean) => boolean;
  recruitHeroFromShards: (heroId: string) => boolean;
  evolveHero: (heroId: string) => boolean;
  levelUpHero: (heroId: string, levels?: number) => boolean;
  setHeroActive: (heroId: string, active: boolean) => boolean;
  clearHeroRecruitResult: () => void;

  incomePerSecond: () => Decimal;
  maintenanceCostPerSecond: () => number;
  totalHourlyMaintenance: () => number;
  netWorth: () => number;
  /** netWorth() split into named asset buckets — never re-derive these by subtraction. */
  netWorthParts: () => import('./derived').NetWorthParts;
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
  refurbishProperty: (id: string) => boolean;
  setPropertyCarePolicy: (id: string, policy: PropertyCarePolicy) => boolean;
  buyRenovation: (id: string, renovationId: string) => boolean;
  runAdCampaign: (id: string, goal?: PropertyCampaignGoal) => boolean;
  sellProperty: (id: string, qty: number) => boolean;
  tickPropertyCondition: () => void;
  takeLoan: (tierId: string) => boolean;
  repayLoan: (loanId: string) => boolean;
  claimDailyBonus: () => number;
  isDailyBonusReady: () => boolean;
  claimGoal: (goalId: string) => void;
  claimAllGoals: () => { claimedCount: number; totalCash: number; totalXP: number };
  isDailySpinReady: () => boolean;
  shouldPromptDailySpin: () => boolean;
  markDailySpinPrompted: () => void;
  spinDailyWheel: () => SpinRewardDef | null;
  tryFireMarketEvent: () => void;
  prestige: () => void;
  addMoney: (amount: number) => void;
  setEmpireNamee: (name: string) => void;
  setAvatarId: (id: string) => void;
  setPlayerBio: (bio: string) => void;
  dismissAchievement: () => void;

  // Legal system actions
  payTax: (amount: number) => boolean;
  tickTaxOffice: () => void;
  setTaxAutoPay: (enabled: boolean) => void;
  startTaxReview: () => { ok: boolean; reason?: string };
  /** Clear some or all of the garnished debt early. Returns what was paid. */
  payTaxArrears: (amount: number) => number;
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
  snoozeNotification: (id: string, until: number) => void;
  setNotifSnoozes: (next: Record<string, number>) => void;
  recordAnalystOutcome: (taken: AnalystCategory | null, shown: AnalystCategory[]) => void;
  grantAdReward: () => number;
  claimFreeCoins: () => number;
  unlockSink: (id: CoinSinkId) => boolean;
  hasUnlocked: (id: CoinSinkId) => boolean;
  adsLeftToday: () => number;

  grantBoost: (id: BoostId, context?: BoostContext) => boolean;
  boostUsesLeft: (id: BoostId) => number;
  canUseBoost: (id: BoostId) => boolean;
  checkLevelUp: () => void;
  claimLevelUp: () => number;
  canClaimFreeCoins: () => boolean;
  setHasHydrated: (v: boolean) => void;
  setAnalyticsConsent: (v: boolean) => void;
  setMusicEnabled:    (v: boolean) => void;
  setSfxEnabled:      (v: boolean) => void;
  setHapticsEnabled:  (v: boolean) => void;
  setReducedMotion:   (v: boolean) => void;
  setGraphicsQuality: (v: import('../data/sceneMotion').GraphicsQuality) => void;
  chatMutedCodes: string[];
  toggleChatMute: (code: string) => void;
  advanceTutorial:    () => void;
  resetTutorial:      () => void;
  setNotificationsEnabled: (v: boolean) => void;
  _checkAchievements: () => void;

  // Stock actions
  buyStock: (stockId: string, shares: number) => boolean;
  sellStock: (stockId: string, shares: number) => boolean;
  sellAllStocks: () => { revenue: number; profit: number };
  shortStock: (stockId: string, shares: number) => boolean;
  coverShort: (stockId: string, shares?: number) => { pnl: number; returnedCash: number } | null;
  tickStocks: () => void;
  tickShorts: () => void;
  claimDividends: () => number;

  // Merger actions
  mergeToEnterprise: (propertyId: string) => boolean;

  // Contract actions
  refreshContractBoard: (force?: boolean) => boolean;
  acceptContract: (offerId: string) => boolean;
  abandonContract: (offerId: string) => void;
  checkContracts: () => void;
  claimAllContracts: () => number;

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
  buyForeclosureDeal: (dealId: string) => boolean;

  // Reputation
  donateToCharity: (amount: number) => boolean;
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
  respondToCeoEvent: (choice: import('../data/empireEvents').EventChoice, expectedEventId?: string) => boolean;

  // Auction House
  tryStartAuction: () => void;
  placeBid: (amount: number) => boolean;
  checkAuction: () => void;

  // Daily Challenges
  refreshDailyChallenges: () => void;
  claimChallenge: (defId: string) => boolean;
  checkChallenges: () => void;

  // Crime system actions
  attemptCrime: (crimeId: string, deployedCrew: string[]) => { success: boolean; payout: number; loot: { itemId: string; qty: number }[]; message: string; cooldownMin: number; dirty: number; clean: number; xpGained: number; witnessed: boolean; witnessCount: number; finePaid: number; dirtyLost: number; repLost: number; heatGained: number; outcome: 'success' | 'busted' | 'slipped' | 'blocked'; materialsGained?: number; fuelGained?: number };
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
  haggleLootItem: (itemId: string) => { success: boolean; newPrice: number; bust: boolean };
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
  tickFleetUpgrades: (now?: number) => FleetUpgradeReport[];
  toggleSmugRoute: (routeId: string) => boolean;
  
  routeMarketShare: Record<string, number>;
  routeCampaigns: Record<string, RouteCampaign>;
  builtHubs: string[];
  seizedFleets: string[];
  fightPriceWar: (id: string, strategy?: RouteCampaignStrategy) => boolean;
  buildHub: (id: string) => boolean;
  replaceSeizedFleet: (id: string) => boolean;

  // Fuel System
  fuelReserve: number;
  fuelCapacity: number;
  currentFuelPrice: number;
  buyFuel: (gallons: number | 'max') => boolean;
  upgradeFuelCapacity: () => boolean;

  // Ambush System
  activeAmbush: { routeId: string; expiresAt: number } | null;
  resolveAmbush: (choice: 'bribe' | 'mercenaries' | 'abandon') => void;

  tickTransport: () => void;
  transportIncomePerSec: () => number;

  // Underground economy actions
  buyContraband: (id: string, qty: number) => boolean;
  sellContraband: (id: string, qty: number) => boolean;
  buyTerritory: (id: string) => boolean;
  tickUnderground: () => void;
  dismissRaid: () => void;

  // ── The Floor and the Stash ───────────────────────────────────────────────
  // The Black Market's buy and sell sides. See slices/blackMarketFloorSlice.ts
  // for the three rules (bids are escrowed; won goods land in
  // `contrabandInventory`; listed goods are still raidable).
  floorLot: AuctionLot | null;
  floorEscrow: number;
  floorCooldownUntil: number;
  floorSeed: number;
  floorResults: FloorResult[];
  sellListings: Listing[];

  tickBlackMarketFloor: () => void;
  placeFloorBid: (amount: number) => boolean;
  dismissFloorResult: (id: string) => void;
  listForSale: (goodId: string, qty: number, askPerUnit: number) => boolean;
  unlistSale: (listingId: string) => boolean;
  acceptOffer: (listingId: string, offerId: string) => boolean;
  rejectOffer: (listingId: string, offerId: string) => boolean;

  // ── Nemesis (Cassian Vale) ────────────────────────────────────────────────
  // The one antagonist who actually takes from you. See data/nemesis.ts for
  // the two rules that govern him (the vault is never lootable; the skim is a
  // capped multiplier, never a subtraction).
  nemesisIntroduced: boolean;
  nemesisChapter: number;
  nemesisGrudge: number;
  nemesisDefeated: boolean;
  nemesisInbox: NemesisMessage[];
  nemesisLastRaidAt: number;
  nemesisLastTickAt: number;
  nemesisBattleWon: boolean;
  nemesisSeq: number;
  nemesisStolen: number;
  nemesisLastGatePct: number;
  nemesisLastGateMetLogged: boolean;
  valePactEndsAt: number | null;

  tickNemesis: () => void;
  nemesisGateSnapshot: () => GateSnapshot;
  nemesisGate: () => GateProgress | null;
  nemesisSkimMult: () => number;
  nemesisSkimPct: () => number;
  advanceNemesisChapter: () => boolean;
  fightVale: () => BattleResult | null;
  markNemesisInboxRead: () => void;
  nemesisUnreadCount: () => number;

  // ── Weekly season ladder ──────────────────────────────────────────────────
  // Rewards are COSMETIC ONLY, by design — see the rule in data/season.ts.
  seasonId: number;
  seasonAnchorEarned: number;
  seasonClaimedTiers: SeasonTierId[];
  seasonBestRank: number | null;
  seasonHistory: SeasonHistoryEntry[];
  seasonTitles: string[];
  seasonLastSubmitAt: number;

  tickSeason: () => void;
  seasonScoreNow: () => number;
  seasonTierId: () => SeasonTierId;
  claimSeasonTier: (tier: SeasonTierId) => boolean;
  seasonClaimable: () => SeasonTierId[];
  noteSeasonRank: (rank: number) => void;
  getSeasonMutator: () => SeasonMutator;
  getDivisionLeaderboard: () => DivisionLeaderboardEntry[];

  // Transaction log helper
  _logTx: (type: string, label: string, amount: number) => void;
}
