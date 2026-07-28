// ─── Save Versioning & Migration ───────────────────────────────────────────────
//
// SAVE_VERSION is the single source of truth for the current save schema version.
// Bump it (and add a case below) whenever a new field is added to the persisted state.
//
// This function is used in two places:
//   1. Zustand persist middleware: `migrate(persistedState, fromVersion)`
//   2. useCloudSync.ts: before merging a cloud blob into local state
//
// Rules:
//   - Each case upgrades from version N to N+1.
//   - Never throw — always fill missing fields with safe defaults.
//   - Never change gameplay numbers; only add missing fields.
//   - Returning the state object at the end of every case falls through to the next.

import { deserializeDecimal } from '../lib/num';

export const SAVE_VERSION = 1;

export function migrateSave(
  persisted: Record<string, unknown>,
  fromVersion: number,
): Record<string, unknown> {
  let s = { ...persisted };
  let v = fromVersion;

  // Treat a completely missing version as version 0 (pre-versioning saves).
  if (typeof v !== 'number' || isNaN(v)) v = 0;

  // Step through every version in order.
  // Each case mutates `s` to bring it up one version, then falls through.
  switch (true) {
    case v < 1: {
      // v0 → v1: first versioned release.
      // Added: saveVersion, lastBustedCrimeId, activeSurges, fleetSubUpgrades,
      //        activeSmugRoutes, assignedCrew, crewLastRun, offlineCrimeReport
      s.saveVersion = 1;
      if (s.lastBustedCrimeId === undefined)    s.lastBustedCrimeId = '';
      if (!Array.isArray(s.activeSurges))       s.activeSurges = [];
      if (!s.fleetSubUpgrades || typeof s.fleetSubUpgrades !== 'object' || Array.isArray(s.fleetSubUpgrades))
        s.fleetSubUpgrades = {};
      if (!Array.isArray(s.activeSmugRoutes))   s.activeSmugRoutes = [];
      if (!s.assignedCrew || typeof s.assignedCrew !== 'object' || Array.isArray(s.assignedCrew))
        s.assignedCrew = {};
      if (!s.crewLastRun || typeof s.crewLastRun !== 'object' || Array.isArray(s.crewLastRun))
        s.crewLastRun = {};
      if (s.offlineCrimeReport === undefined)   s.offlineCrimeReport = null;
      if (s.analyticsConsent === undefined)     s.analyticsConsent = true;
      if (s.tutorialStep === undefined)         s.tutorialStep = 0;
      if (s.notificationsEnabled === undefined) s.notificationsEnabled = false;
      // v += 1 handled by setting saveVersion above
    }
    // eslint-disable-next-line no-fallthrough
    // case v < 2: {
    //   s.saveVersion = 2;
    //   // future: s.newField = defaultValue;
    // }
  }

  s.saveVersion = SAVE_VERSION;
  return s;
}

// ─── Field normalization (null-safety + Decimal round-trip) ───────────────────
//
// Both persistence paths (AsyncStorage and the Supabase cloud save) can hand
// back array/object fields as null — either from a save made before that
// field existed, or lost in a JSON round-trip — and Hermes throws on
// `Object.entries(null)` / `.forEach` on null, which is exactly the crash
// this used to cause on the Finance/Crime tabs. money/totalEarned round-trip
// as STRINGS (break_infinity's Decimal has a toJSON() that stringifies for
// exactly this reason) and must be turned back into real Decimal instances
// before anything calls `.toNumber()` on them.
//
// This was originally only applied on the AsyncStorage path (zustand's own
// `merge` option) — the cloud-pull path in useCloudSync.ts skipped it
// entirely, so an old or cross-device cloud save could crash the app the
// moment it loaded. Never duplicate this list — both paths call this one
// function so they can't drift apart again.

const ARRAY_FIELDS = [
  'loans', 'claimedGoalIds', 'activeContracts', 'completedContractIds',
  'enterprises', 'hiredAdvisors', 'completedResearch', 'unlockedRegions',
  'activeOperations', 'purchasedPrestigeUpgrades', 'activeVentures',
  'blackMarketDeals', 'activeSurges', 'completedCeoEventIds',
  'purchasedUpgrades', 'unlockedAchievements',
  'dailyChallenges', 'activeChallenges', 'completedChallengeIds',
  'netWorthHistory', 'transactions', 'ownedTerritories',
  'crimeInventory', 'hiredCrew', 'crimeTimeline', 'bribedOfficials',
  'ownedStreetGear', 'unlockedInfamyPerks',
  'activeRoutes', 'hiredTransportDrivers', 'transportUpgrades', 'activeSmugRoutes',
  'legalNotifications',
] as const;

const OBJECT_FIELDS = [
  'stockHoldings', 'stockPrices', 'stockAvgCost',
  'contrabandInventory', 'contrabandPrices',
  'crimeProficiency', 'policeIntel',
  'ownedProperties', 'ownedSubBusinesses',
  'assignedCrew', 'crewLastRun',
  'ownedFronts',
  'activeBoosts',
  'activeSynergies',
  'fleetSubUpgrades',
] as const;

export function normalizeSaveFields(
  persisted: Record<string, unknown>,
  current: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...current, ...persisted };

  for (const field of ARRAY_FIELDS) {
    if (!Array.isArray(merged[field])) merged[field] = (current[field] as unknown[]) ?? [];
  }
  for (const field of OBJECT_FIELDS) {
    const v = merged[field];
    if (v === null || v === undefined || typeof v !== 'object' || Array.isArray(v)) {
      merged[field] = current[field] ?? {};
    }
  }

  merged.money       = deserializeDecimal(merged.money,       500);
  merged.totalEarned = deserializeDecimal(merged.totalEarned, 500);

  return merged;
}
