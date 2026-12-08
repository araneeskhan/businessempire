/**
 * goalSelector — the single builder for goal progress.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * Four separate call sites (`useTabBadges`, `DashboardScreen`,
 * `PortfolioScreen` ×2, `dailyGoalsSlice`) each hand-built their own progress
 * object. That is why the Goals tab never grew past Loop 1 and stocks: adding
 * a goal type meant editing five files, so nobody did, and most of the game
 * had nothing to work toward.
 *
 * One producer, one shape. A new goal type is now a one-line addition here and
 * every consumer picks it up.
 *
 * Same reference-identity caveat as `ledgerSelector`: this builds a fresh
 * object per call, so never pass it straight to `useGameStore(...)`.
 */
import { TROOP_CATALOG } from '../data/troops';
import { toNumberSafe } from '../lib/num';
import type { GoalProgressState } from '../data/goals';
import type { GameState } from './types';

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

export function goalProgressState(s: GameState): GoalProgressState {
  const ownedFleets = s.ownedFleets ?? {};
  return {
    totalEarned: toNumberSafe(s.totalEarned),
    incomePerSecond: toNumberSafe(s.incomePerSecond()),
    netWorth: s.netWorth(),
    propertyCount: Object.values(s.ownedProperties ?? {})
      .reduce((t, p) => t + num(p?.count), 0),
    subCount: Object.keys(s.ownedSubBusinesses ?? {}).length,
    upgradeCount: num(s.totalUpgradesDone),
    stockProfit: num(s.totalStockProfit),
    stockValue: num(s.stockPortfolioValue?.()),
    contractsCompleted: num(s.contractsCompleted),

    fleetCount: Object.values(ownedFleets)
      .reduce((t, f) => t + num((f as { count?: number })?.count), 0),
    routeCount: (s.activeRoutes ?? []).length,

    // One online army: World troops and wins count, plus anything left at home.
    troopCount: TROOP_CATALOG.reduce((t, d) => t + num(s.troops?.[d.id]), 0) + num(s.worldArmy?.troops),
    battlesWon: num(s.totalBattlesWon) + num(s.worldArmy?.wins),
    wildTiles: Object.keys(s.wildTiles ?? {}).length,

    crimeEarnings: num(s.totalCrimeEarnings),
    infamy: num(s.infamy),
    territoryCount: (s.ownedTerritories ?? []).length,

    vaultBalance: num(s.legalVaultBalance),
    researchCount: (s.completedResearch ?? []).length,
    prestigeCount: num(s.prestigeCount),
  };
}
