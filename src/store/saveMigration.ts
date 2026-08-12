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

export const SAVE_VERSION = 13;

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
    case v < 2: {
      // v1 → v2: the Army & warfare system.
      //
      // Every field below is new, so any save written before this release is
      // missing all of them. Defaults are the "no army yet" state — a returning
      // player simply hasn't recruited anyone, which is exactly right.
      s.saveVersion = 2;
      if (!s.troops || typeof s.troops !== 'object' || Array.isArray(s.troops))
        s.troops = { infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0 };
      if (!s.hospital || typeof s.hospital !== 'object' || Array.isArray(s.hospital))
        s.hospital = { infantry: 0, ranged: 0, raider: 0, guard: 0 };
      if (!Array.isArray(s.trainingQueue))  s.trainingQueue = [];
      if (!Array.isArray(s.activeHealing))  s.activeHealing = [];
      if (!Array.isArray(s.spyMissions))    s.spyMissions = [];
      if (!Array.isArray(s.battleReports))  s.battleReports = [];
      if (!s.intelDossiers || typeof s.intelDossiers !== 'object' || Array.isArray(s.intelDossiers))
        s.intelDossiers = {};
      if (!s.targetCooldowns || typeof s.targetCooldowns !== 'object' || Array.isArray(s.targetCooldowns))
        s.targetCooldowns = {};
      // Facilities & military research. `doctrineLevels` was the pre-release
      // name for militaryResearchLevels — carried over rather than dropped so
      // an in-development save doesn't silently lose its progress.
      if (!s.militaryResearchLevels || typeof s.militaryResearchLevels !== 'object' || Array.isArray(s.militaryResearchLevels)) {
        s.militaryResearchLevels =
          (s.doctrineLevels && typeof s.doctrineLevels === 'object' && !Array.isArray(s.doctrineLevels))
            ? s.doctrineLevels
            : {};
      }
      delete s.doctrineLevels;
      if (typeof s.barracksLevel !== 'number' || s.barracksLevel < 1) s.barracksLevel = 1;
      if (typeof s.hospitalLevel !== 'number' || s.hospitalLevel < 1) s.hospitalLevel = 1;
      if (s.activeMilitaryResearch === undefined) s.activeMilitaryResearch = null;
      if (typeof s.supplies !== 'number')          s.supplies = 0;
      if (typeof s.lastSupplyTick !== 'number')    s.lastSupplyTick = Date.now();
      if (typeof s.totalBattlesWon !== 'number')   s.totalBattlesWon = 0;
      if (typeof s.totalBattlesLost !== 'number')  s.totalBattlesLost = 0;
      if (typeof s.totalLooted !== 'number')       s.totalLooted = 0;
      if (typeof s.troopsLostTotal !== 'number')   s.troopsLostTotal = 0;
      if (typeof s.lastArmyRaidCheck !== 'number') s.lastArmyRaidCheck = Date.now();
      if (s.activeMarch === undefined)             s.activeMarch = null;
      if (s.offlineArmyReport === undefined)       s.offlineArmyReport = null;
    }
    // eslint-disable-next-line no-fallthrough
    case v < 3: {
      // v2 → v3: army rebalance — the counter triangle, ten facility tiers, and
      // the recruitment gates.
      s.saveVersion = 3;

      // NEW FIELD. Treated troops with no free bunk wait here instead of being
      // silently dropped, so every save needs the bucket to exist.
      if (!s.readyToReturn || typeof s.readyToReturn !== 'object' || Array.isArray(s.readyToReturn))
        s.readyToReturn = { infantry: 0, ranged: 0, raider: 0, guard: 0 };

      // RENAMED RESEARCH NODES. The old ids are gone from MILITARY_RESEARCH, so
      // a level stored under one would be unreachable — the player would have
      // paid for it and see nothing. Remap rather than drop.
      const RENAMED: Record<string, string> = {
        offensive_drill:       'weapon_calibration',
        combat_conditioning:   'ballistic_vests',
        fortification:         'entrenchment',
        accelerated_training:  'drill_instructors',
        mass_conscription:     'expanded_bunks',
        logistics_corps:       'quartermaster',
        field_medicine:        'field_surgery',
      };
      if (s.militaryResearchLevels && typeof s.militaryResearchLevels === 'object') {
        const levels = s.militaryResearchLevels as Record<string, number>;
        for (const [oldId, newId] of Object.entries(RENAMED)) {
          if (typeof levels[oldId] === 'number') {
            levels[newId] = Math.max(levels[newId] ?? 0, levels[oldId]);
            delete levels[oldId];
          }
        }
        // `triage_protocols` kept its id but changed meaning (bed capacity →
        // survival chance). The level is still a fair thing to own, so it stays.
      }

      // An in-flight project pointing at a removed id can never complete —
      // tickArmy would look it up, find nothing, and leave it stuck forever.
      if (s.activeMilitaryResearch && typeof s.activeMilitaryResearch === 'object') {
        const active = s.activeMilitaryResearch as { id?: string };
        if (typeof active.id === 'string' && RENAMED[active.id]) active.id = RENAMED[active.id];
      }

      // Facility tiers went from 7/6 levels to 10/10, and capacities dropped
      // sharply (barracks L1 is 20 bunks, not 250). A roster saved under the old
      // curve can therefore exceed the new cap; trim it rather than leave the
      // player permanently unable to train. Overflow is dismissed, not killed.
      if (s.troops && typeof s.troops === 'object') {
        const troops = s.troops as Record<string, number>;
        for (const k of Object.keys(troops)) {
          if (typeof troops[k] !== 'number' || !isFinite(troops[k]) || troops[k] < 0) troops[k] = 0;
          else troops[k] = Math.floor(troops[k]);
        }
      }
    }
    // eslint-disable-next-line no-fallthrough
    case v < 4: {
      // v3 → v4: new-player shield.
      //
      // Default `false` (unbroken) is safe for an EXISTING save, not just a
      // new one: the shield is derived from `gameStartTime + 72h`
      // (src/data/shield.ts), and an existing account's gameStartTime is
      // already well over 72h in the past, so isShielded() naturally
      // evaluates to false the moment this loads. No account gets a
      // surprise 3-day immunity window just because the field was missing.
      s.saveVersion = 4;
      if (typeof s.armyShieldBroken !== 'boolean') s.armyShieldBroken = false;
    }
    // eslint-disable-next-line no-fallthrough
    case v < 5: {
      // v4 → v5: barracks/hospital pacing rebalance.
      //
      // Buildings now cost real time, not just money — add the two
      // in-progress-upgrade slots (both start empty; nobody has an upgrade
      // queued from before this system existed).
      s.saveVersion = 5;
      if (s.activeBarracksUpgrade === undefined) s.activeBarracksUpgrade = null;
      if (s.activeHospitalUpgrade === undefined) s.activeHospitalUpgrade = null;

      // `readyToReturn` no longer exists — bunks stopped being a roster cap,
      // so there is nothing left for a treated troop to wait on. Delete
      // rather than leave a stale field the app never reads again.
      delete s.readyToReturn;

      // `expanded_bunks` was a %-based node; it's now `max_batch_training`, a
      // 5-level absolute table (20/50/100/200/300). Its OLD level doesn't
      // translate to a meaningful level on the new table (the effect isn't
      // the same shape), so rather than silently keep a level that now means
      // something totally different, drop it — the player re-researches it
      // under the new id, same as any other renamed node, but starting fresh
      // rather than carrying over a percentage-era level onto a table it was
      // never priced against.
      //
      // Both ids are cleared, not just the old one: a save reaching this step
      // is by definition pre-v5 (the `case v < 5` guard), and this rework is
      // what INTRODUCES `max_batch_training` — so any save that somehow
      // already has a level under the new id got there from something other
      // than normal play (a corrupted saveVersion stamp, manual editing), and
      // the same "don't trust a pre-rework level" reasoning applies to it too.
      if (s.militaryResearchLevels && typeof s.militaryResearchLevels === 'object') {
        const levels = s.militaryResearchLevels as Record<string, number>;
        delete levels.expanded_bunks;
        delete levels.max_batch_training;
      }
      if (s.activeMilitaryResearch && typeof s.activeMilitaryResearch === 'object') {
        const active = s.activeMilitaryResearch as { id?: string };
        if (active.id === 'expanded_bunks' || active.id === 'max_batch_training') {
          s.activeMilitaryResearch = null;
        }
      }
    }
    // eslint-disable-next-line no-fallthrough
    case v < 6: {
      // v5 → v6: Heroes — collectible commanders that buff the army.
      //
      // Every field below is new, so any save written before this release is
      // missing all of them. Defaults are "no heroes recruited yet, both free
      // draws available right now" — exactly what a brand-new save would get
      // from createHeroesSlice's own initial state.
      s.saveVersion = 6;
      if (!s.heroShards || typeof s.heroShards !== 'object' || Array.isArray(s.heroShards))
        s.heroShards = {};
      if (!s.ownedHeroes || typeof s.ownedHeroes !== 'object' || Array.isArray(s.ownedHeroes))
        s.ownedHeroes = {};
      if (!Array.isArray(s.activeHeroIds)) s.activeHeroIds = [];
      if (!s.nextFreeRecruitAt || typeof s.nextFreeRecruitAt !== 'object' || Array.isArray(s.nextFreeRecruitAt))
        s.nextFreeRecruitAt = { standard: Date.now(), premium: Date.now() };
    }
    // eslint-disable-next-line no-fallthrough
    case v < 7: {
      // v6 → v7: Army first-visit welcome banner.
      //
      // Default `true` (already seen), not `false` — this field only exists
      // to gate a ONE-TIME intro modal, and every account reaching this
      // migration already has an Army tab full of real state (troops,
      // barracks level, battle history) from before the banner existed.
      // Defaulting to `false` here would surface "Welcome to the Army" to
      // players who have been training troops for weeks. `false` only ever
      // comes from createArmySlice's own initial state, i.e. a save that
      // never existed before this version.
      s.saveVersion = 7;
      if (typeof s.armyIntroSeen !== 'boolean') s.armyIntroSeen = true;
    }
    // eslint-disable-next-line no-fallthrough
    case v < 8: {
      // v7 → v8: Contracts rebuilt as a rotating, player-scaled board.
      //
      // This is the one migration in the ladder that DISCARDS live state, and
      // it has to. Old `ActiveContract` was `{ contractId, acceptedAt,
      // startValue }` pointing into a fixed catalogue that no longer exists;
      // the new shape stores the whole generated offer inline. There is no
      // mapping between them — a carried-over row would be an active contract
      // with no title, no target and no deadline, which would either render
      // blank forever or never resolve.
      //
      // Progress is NOT thrown away: `completedContractIds.length` becomes the
      // lifetime completion count, which is what every consumer (goals, daily
      // challenges, the Empire card) actually read the array for. The board is
      // left empty and regenerates on the first `checkContracts()` tick, so a
      // returning player lands on a full board of fresh offers.
      s.saveVersion = 8;
      const priorCompleted = Array.isArray(s.completedContractIds) ? s.completedContractIds.length : 0;
      if (typeof s.contractsCompleted !== 'number') s.contractsCompleted = priorCompleted;
      delete s.completedContractIds;

      s.activeContracts = [];
      if (!Array.isArray(s.contractBoard)) s.contractBoard = [];
      if (!Array.isArray(s.contractResults)) s.contractResults = [];
      if (typeof s.contractBoardRefreshAt !== 'number') s.contractBoardRefreshAt = 0;
      if (typeof s.contractRerollAt !== 'number') s.contractRerollAt = 0;
      if (typeof s.contractsFailed !== 'number') s.contractsFailed = 0;
      if (typeof s.contractStreak !== 'number') s.contractStreak = 0;
      if (typeof s.contractBestStreak !== 'number') s.contractBestStreak = 0;
      if (typeof s.totalContractEarnings !== 'number') s.totalContractEarnings = 0;
    }

    case v < 9: {
      // v8 → v9: Cassian Vale, the nemesis arc.
      //
      // Purely additive — no existing field changes meaning, so a returning
      // player keeps everything. `nemesisIntroduced` deliberately starts FALSE
      // even for a maxed save: the arc opens itself on the next tick once the
      // player owns NEMESIS_INTRO_PROPERTIES, and its chapter-1 message reframes
      // the $500 they started with. Seeding them mid-arc instead would drop
      // them into an escalated skim with no idea who is taking it.
      s.saveVersion = 9;
      if (typeof s.nemesisIntroduced !== 'boolean') s.nemesisIntroduced = false;
      if (typeof s.nemesisChapter !== 'number') s.nemesisChapter = 1;
      if (typeof s.nemesisGrudge !== 'number') s.nemesisGrudge = 0;
      if (typeof s.nemesisDefeated !== 'boolean') s.nemesisDefeated = false;
      if (!Array.isArray(s.nemesisInbox)) s.nemesisInbox = [];
      if (typeof s.nemesisLastRaidAt !== 'number') s.nemesisLastRaidAt = 0;
      if (typeof s.nemesisLastTickAt !== 'number') s.nemesisLastTickAt = 0;
      if (typeof s.nemesisBattleWon !== 'boolean') s.nemesisBattleWon = false;
      if (typeof s.nemesisSeq !== 'number') s.nemesisSeq = 0;
      if (typeof s.nemesisStolen !== 'number') s.nemesisStolen = 0;
      if (typeof s.nemesisLastGatePct !== 'number') s.nemesisLastGatePct = 0;
      if (typeof s.nemesisLastGateMetLogged !== 'boolean') s.nemesisLastGateMetLogged = false;
    }

    case v < 10: {
      // v9 → v10: the weekly season ladder.
      //
      // `seasonId` starts at 0, which `tickSeason()` reads as "never
      // initialised" and uses to adopt the live season while anchoring the
      // score at the player's CURRENT `totalEarned`. That anchoring is the
      // whole point of not seeding a real season id here: a veteran with $1e15
      // lifetime earnings would otherwise be handed Diamond on their first
      // tick of their first season, having played none of it.
      s.saveVersion = 10;
      if (typeof s.seasonId !== 'number') s.seasonId = 0;
      if (typeof s.seasonAnchorEarned !== 'number') s.seasonAnchorEarned = 0;
      if (!Array.isArray(s.seasonClaimedTiers)) s.seasonClaimedTiers = [];
      if (typeof s.seasonBestRank !== 'number') s.seasonBestRank = null;
      if (!Array.isArray(s.seasonHistory)) s.seasonHistory = [];
      if (!Array.isArray(s.seasonTitles)) s.seasonTitles = [];
      if (typeof s.seasonLastSubmitAt !== 'number') s.seasonLastSubmitAt = 0;
    }

    // eslint-disable-next-line no-fallthrough
    case v < 11: {
      // v10 → v11: the daily spin now presents itself once a day.
      //
      // `lastSpinPromptAt` is deliberately 0, not `Date.now()`. A returning
      // player whose spin is already off cooldown should be shown the wheel on
      // their next visit — seeding "prompted just now" would silently swallow
      // the first one and make the feature look broken to exactly the players
      // who have a spin waiting.
      s.saveVersion = 11;
      if (typeof s.lastSpinPromptAt !== 'number') s.lastSpinPromptAt = 0;
    }

    // eslint-disable-next-line no-fallthrough
    case v < 12: {
      // v11 → v12: notification snoozes.
      //
      // Empty by design. A snooze is a 15-minute-to-24-hour "not now", so there
      // is nothing meaningful to carry forward from a save written before the
      // feature existed — and seeding anything here would silence a returning
      // player's first look at the bell.
      s.saveVersion = 12;
      if (!s.notifSnoozes || typeof s.notifSnoozes !== 'object' || Array.isArray(s.notifSnoozes))
        s.notifSnoozes = {};
    }

    // eslint-disable-next-line no-fallthrough
    case v < 13: {
      // v12 → v13: the contraband market gained a bid-ask spread and a cost
      // basis.
      //
      // Existing stock is seeded at the CURRENT mid price rather than left at
      // zero. Zero would report every legacy holding as pure profit the moment
      // it sold — a player who bought at a loss would be told they had won.
      // Mid price is the honest "we do not know what you paid" answer: it
      // reports the position as flat, which is the only claim the save
      // actually supports.
      s.saveVersion = 13;
      if (!s.contrabandAvgCost || typeof s.contrabandAvgCost !== 'object' || Array.isArray(s.contrabandAvgCost))
        s.contrabandAvgCost = {};
      const inv = (s.contrabandInventory ?? {}) as Record<string, number>;
      const prices = (s.contrabandPrices ?? {}) as Record<string, { price?: number }>;
      const avg = s.contrabandAvgCost as Record<string, number>;
      for (const id of Object.keys(inv)) {
        if (typeof avg[id] !== 'number' && (inv[id] ?? 0) > 0) {
          avg[id] = prices[id]?.price ?? 0;
        }
      }
    }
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
  'loans', 'claimedGoalIds', 'activeContracts', 'contractBoard', 'contractResults',
  'enterprises', 'hiredAdvisors', 'completedResearch', 'unlockedRegions',
  'activeOperations', 'purchasedPrestigeUpgrades', 'activeVentures',
  'blackMarketDeals', 'activeSurges', 'completedCeoEventIds',
  'purchasedUpgrades', 'unlockedAchievements',
  'dailyChallenges', 'activeChallenges', 'completedChallengeIds',
  'netWorthHistory', 'transactions', 'ownedTerritories',
  'crimeInventory', 'hiredCrew', 'crimeTimeline', 'bribedOfficials',
  'ownedStreetGear', 'unlockedInfamyPerks',
  'activeRoutes', 'hiredTransportDrivers', 'transportUpgrades', 'activeSmugRoutes',
  'legalNotifications', 'activeHeroIds',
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
  'heroShards', 'ownedHeroes', 'nextFreeRecruitAt',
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
