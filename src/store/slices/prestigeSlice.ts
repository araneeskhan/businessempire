import type { StateCreator } from 'zustand';
import { D } from '../../lib/num';
import { track } from '../../lib/analytics';
import { STOCK_CATALOG } from '../../data/stocks';
import { PRESTIGE_UPGRADES } from '../../data/prestigeUpgrades';
import { invalidateDerivedCaches } from '../derived';
import type { GameState } from '../types';

export interface PrestigeSlice {
  prestigeMultiplier: number;
  prestigeCount: number;
  prestigeTokens: number;
  purchasedPrestigeUpgrades: string[];
  lastPrestigeAt: number;      // timestamp of the last prestige (or gameStartTime if none yet) — anchors the Rivals race so it resets fairly each run
  prestige: () => void;
  buyPrestigeUpgrade: (id: string) => boolean;
}

export const createPrestigeSlice: StateCreator<GameState, [], [], PrestigeSlice> = (set, get) => ({
  prestigeMultiplier: 1,
  prestigeCount: 0,
  prestigeTokens: 0,
  purchasedPrestigeUpgrades: [],
  lastPrestigeAt: Date.now(),

  // IMPORTANT: this is a PARTIAL reset, not a full wipe. The exact field list
  // below (money/totalEarned/reputation/prestige counters/properties/
  // sub-businesses/purchased upgrades/market event/stocks/enterprises/
  // contracts) must stay exactly this list — crime, transportation,
  // underground, legal/tax, research, advisors, ventures, black market, power
  // cards, CEO events, auctions, and daily challenges are all deliberately
  // left untouched by prestige, and loans are intentionally NOT reset (debt
  // persists through prestige). Do not "helpfully" expand this to a full
  // reset, and do not let future slices assume prestige clears their state.
  //
  // Accrued filing tax and arrears are real earned liabilities, not income
  // forecasts. Both survive prestige, alongside the other legal consequences.
  prestige: () => {
    get().tickSeason();
    get().tickTaxOffice();
    const state = get();
    if (state.netWorth() < 1_000_000_000_000) return; // require $1T net worth to prestige

    // Award prestige tokens (more each run)
    const tokensEarned = (state.prestigeCount + 1) * 5 + 5;

    // Collect prestige upgrade bonuses
    const baseStartingBonus = state.purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc + (u?.startingBonus ?? 0);
    }, 0);
    const reputationFloor = state.purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return Math.max(acc, u?.reputationFloor ?? 0);
    }, 0);

    // With a $1T prestige threshold, award +1.0x (+100%) permanent global
    // income multiplier per prestige reset (1.0x base -> 2.0x -> 3.0x -> 4.0x...).
    const newPrestigeCount = state.prestigeCount + 1;
    const newPrestigeMultiplier = 1 + newPrestigeCount * 1.0;

    // Dynasty Seed's starting bonus scales with the prestige multiplier
    const startingBonus = baseStartingBonus * (1 + newPrestigeCount * 1.0);

    set({
      money: D(5000 + startingBonus),
      totalEarned: D(5000 + startingBonus),
      // Prestige resets run earnings, not the current week's earned progress.
      seasonAnchorEarned: 5000 + startingBonus - state.seasonScoreNow(),
      reputation: Math.max(reputationFloor, 50),
      prestigeTokens: state.prestigeTokens + tokensEarned,
      activeCeoEvent: null, ceoEventOpenedAt: 0, ceoEventExpiresAt: 0, ceoEventIncomeSnapshot: 0,
      ownedProperties: {},
      pendingPropertyPurchases: {}, propertyRefurbishments: {}, propertyUpgrades: {},
      propertyFitouts: {}, fitoutJobs: [],
      activeAdCampaigns: {},
      livingDistricts: {}, tenantLeases: {}, leaseCampaigns: {}, storyArc: null, storyNextAt: Date.now() + 8 * 60_000,
      rivalStrategy: { plan: null, nextAt: 0, sequence: 0, pressure: {}, reports: [] },
      plannedOperation: null,
      // Legal cases, evidence and debt survive prestige; it is not an amnesty.
      districtReports: [],
      lastDistrictTickAt: Date.now(),
      ownedSubBusinesses: {},
      purchasedUpgrades: [],
      // loans intentionally NOT reset — debt persists through prestige
      totalUpgradesDone: 0,
      marketEvent: null,
      prestigeMultiplier: newPrestigeMultiplier,
      prestigeCount: newPrestigeCount,
      lastPrestigeAt: Date.now(),
      lastTickTime: Date.now(),
      // Accrued tax, arrears and the filing schedule survive the run reset.
      // Reset stocks
      stockPrices:      Object.fromEntries(STOCK_CATALOG.map(s => [s.id, { price: s.basePrice, history: Array(20).fill(s.basePrice) }])),
      stockHoldings:    {},
      stockAvgCost:     {},
      totalStockProfit: 0,
      lastStockTick:    Date.now(),
      lastDividendTick: Date.now(),
      // Reset mergers & contracts — loans are intentionally KEPT (debt survives prestige)
      enterprises: [],
      // In-flight contracts and the board go with the empire that generated
      // them — every target was scaled to an income that no longer exists.
      // The streak is standing with clients you no longer serve, so it resets
      // too; the lifetime counters (completed/failed/best streak/earnings)
      // survive, exactly like totalEarned-style stats do everywhere else.
      activeContracts: [],
      contractBoard: [],
      contractBoardRefreshAt: 0,
      contractRerollAt: 0,
      contractStreak: 0,
      // Reset the army. Troops, supplies, the wounded, and everything in flight
      // are tied to the empire that fed them, so they go with it.
      //
      // militaryResearchLevels and facility LEVELS are deliberately NOT reset —
      // they are the military equivalent of completedResearch, which already
      // survives prestige (see its absence from this block). Lifetime war stats
      // stay too, for the same reason totalEarned-style counters do. But an
      // IN-PROGRESS timed action (a project in the lab, a building mid-upgrade)
      // is cleared just like activeMilitaryResearch already was — the level
      // you've reached carries over, the thing you happened to be doing when
      // you prestiged does not.
      troops: { infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 },
      hospital: { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 },
      trainingQueue: [],
      activeHealing: [],
      activeMarch: null,
      additionalMarches: [],
      spyMissions: [],
      intelDossiers: {},
      controlSites: {},
      controlConvoys: [],
      controlIntel: null,
      controlRivals: Object.fromEntries(Object.entries(state.controlRivals).map(([id, rival]) => [id,
        { ...rival, pressure: null, truceUntil: 0, intelUntil: 0, nextMoveAt: Date.now() + 10 * 60_000 }])) as typeof state.controlRivals,
      lastControlTickAt: 0,
      targetCooldowns: {},
      supplies: 0,
      lastSupplyTick: Date.now(),
      lastArmyRaidCheck: Date.now(),
      activeMilitaryResearch: null,
      activeBarracksUpgrade: null,
      activeHospitalUpgrade: null,
      // Clear offline earnings so they don't carry over to the new empire
      offlineEarnings: null,
      offlineSeconds: null,
      offlineCrimeReport: null,
      offlineArmyReport: null,
    });
    get()._checkAchievements();
    invalidateDerivedCaches();
    if (state.prestigeCount === 0) track('first_prestige');
  },

  buyPrestigeUpgrade: (upgradeId) => {
    const state = get();
    const def = PRESTIGE_UPGRADES.find(u => u.id === upgradeId);
    if (!def) return false;

    const level = state.purchasedPrestigeUpgrades.filter(id => id === upgradeId).length;
    if (!def.repeatable && level >= 1) return false; // already owned, one-time node

    // Prerequisites must all be owned (at least once) before this node unlocks.
    if (!def.requires.every(req => state.purchasedPrestigeUpgrades.includes(req))) return false;

    const cost = def.repeatable
      ? Math.floor(def.tokenCost * Math.pow(def.costGrowth ?? 1, level))
      : def.tokenCost;
    if (state.prestigeTokens < cost) return false;

    set(s => ({
      prestigeTokens: s.prestigeTokens - cost,
      // Repeatable nodes are allowed to appear more than once — every effect
      // consumer already reduces over this array by id, so a duplicate entry
      // naturally reapplies that node's effect once per occurrence (no other
      // file needs to change for level-scaling to work).
      purchasedPrestigeUpgrades: [...s.purchasedPrestigeUpgrades, upgradeId],
    }));
    return true;
  },
});
