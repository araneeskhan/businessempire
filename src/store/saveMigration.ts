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

import { sanitizeWorldArmy } from '../data/worldArmyStats';
import { ensureWallPlaced, sanitizeCityBuilds, sanitizeCityPlots, seedCityPlots } from '../data/cityBuilder';
import { migrateCrimeEnergyCap } from '../data/crimePlanning';
import { RESOURCE_START } from '../data/armyResources';
import { clampWallLevel } from '../data/cityWall';
import { sanitizeTroopTiers } from '../data/troopTiers';
import { sanitizeWildTiles } from '../data/wilderness';
import { normalizeOperations } from '../data/empireOperations';
import { normalizeControlNetwork } from '../data/controlNetwork';
import { normalizeWorldVenues } from '../data/worldVenues';
import { normalizeEngagement } from '../data/empireEngagement';
import { normalizeRivalStrategy } from '../data/rivalStrategies';
import { ARMY_CAMPAIGNS } from '../data/warlords';
import { SAVE_KEYS } from './saveSchema';
import { normalizePropertyPurchases, normalizePropertyRefurbishments, normalizePropertyUpgrades } from '../data/propertyWork';
import { CEO_EVENT_BY_ID } from '../data/ceoEvents';
import { freshEventCareer, normalizeEventCareer, normalizeEventReports, EVENT_RESPONSE_MS } from '../data/empireEvents';
import { deserializeDecimal } from '../lib/num';
import { freshRiskCareer, normalizeRiskCareer, isLegalCase, isPlannedOperation } from '../data/riskDesk';
import { CANDIDATE_PAIRS, ELECTION_CYCLE_MS } from '../data/politics';
import { normalizeTaxOffice } from '../data/taxFiling';
import { TAX_PERIOD_MS } from '../data/tax';
import { normalizeFleetUpgradeJobs, normalizeFleetUpgradeReports } from '../data/fleetWork';
import { normalizeRouteCampaigns, normalizeRouteShares } from '../data/transportOperations';
import { normalizeCityLife } from '../data/cityLife';
import { clampHQLevel, earnedHQLevel, sanitizeLegacyAccess, type HQFeature } from '../data/empireHQ';
import { sanitizeGraphics } from '../data/sceneMotion';
import { hqSnapshotOf } from './hqSelector';
import { validateSaveRecords } from './saveValidation';

function defaultElection(): Record<string, unknown> {
  const pair = CANDIDATE_PAIRS[0];
  return {
    candidateA: pair[0],
    candidateB: pair[1],
    endsAt: Date.now() + ELECTION_CYCLE_MS,
    playerDonationsA: 0,
    playerDonationsB: 0,
  };
}

export const SAVE_VERSION = 53;

export function migrateSave(
  persisted: Record<string, unknown>,
  fromVersion: number,
): Record<string, unknown> {
  if (!persisted || typeof persisted !== 'object' || Array.isArray(persisted)) {
    throw new Error('The saved game is not a valid object. The original copy has been kept.');
  }
  let s = { ...persisted };
  let v = fromVersion;
  if (typeof fromVersion === 'number' && fromVersion > SAVE_VERSION) {
    throw new Error('This save was created by a newer app version. Update the app before loading it.');
  }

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
        s.troops = { infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 };
      if (!s.hospital || typeof s.hospital !== 'object' || Array.isArray(s.hospital))
        s.hospital = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };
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
      s.wallLevel = clampWallLevel(s.wallLevel);
      if (s.activeMilitaryResearch === undefined) s.activeMilitaryResearch = null;
      if (typeof s.supplies !== 'number')          s.supplies = 0;
      if (typeof s.materials !== 'number' || !Number.isFinite(s.materials)) s.materials = 0;
      if (typeof s.fuel !== 'number' || !Number.isFinite(s.fuel)) s.fuel = 0;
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
        s.readyToReturn = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };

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

    // falls through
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

    // falls through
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
    // eslint-disable-next-line no-fallthrough
    case v < 14: {
      // v13 → v14: automatic tax collection with income garnishment.
      //
      // Both fields open at the "nothing owed" state. Seeding `taxArrears`
      // from anything in the old save would be inventing a debt: the previous
      // system had no concept of one — an unpayable bill went straight to an
      // audit — so there is no historical figure to carry over, and a
      // returning player must never load into a garnishment they never
      // incurred. `lastTaxGarnishAt` is stamped NOW rather than left at 0, or
      // the first tick would bill the entire epoch against a debt of zero.
      s.saveVersion = 14;
      if (typeof s.taxArrears !== 'number' || !Number.isFinite(s.taxArrears)) s.taxArrears = 0;
      if (typeof s.lastTaxGarnishAt !== 'number' || !Number.isFinite(s.lastTaxGarnishAt)) {
        s.lastTaxGarnishAt = Date.now();
      }
    }
    // eslint-disable-next-line no-fallthrough
    case v < 15: {
      // v14 → v15: the Black Market's Floor (auctions) and Stash (sell desk).
      //
      // Everything opens EMPTY, including `floorEscrow`. A returning player has
      // no lot in flight and nothing on the desk, so there is no state to carry
      // over — and seeding an escrow would hand out cash the old save never
      // held. `contrabandInventory` is deliberately untouched: the auction
      // changed how contraband is ACQUIRED, not what it is, so goods bought
      // under the old ticker are listable on the new desk with the cost basis
      // `contrabandAvgCost` already carries.
      //
      // `floorCooldownUntil` stays 0 so the first lot appears on the first tick
      // after the tab is opened rather than 45 seconds into an empty screen.
      s.saveVersion = 15;
      if (!Array.isArray(s.sellListings)) s.sellListings = [];
      if (!Array.isArray(s.floorResults)) s.floorResults = [];
      s.floorLot = null;
      if (typeof s.floorEscrow !== 'number' || !Number.isFinite(s.floorEscrow)) s.floorEscrow = 0;
      if (typeof s.floorCooldownUntil !== 'number' || !Number.isFinite(s.floorCooldownUntil)) {
        s.floorCooldownUntil = 0;
      }
      if (typeof s.floorSeed !== 'number' || !Number.isFinite(s.floorSeed)) s.floorSeed = 1;
    }
    // eslint-disable-next-line no-fallthrough
    case v < 16: {
      // v15 → v16: the Analyst's learned preference model.
      //
      // Opens EMPTY, and an empty map is not a missing one — `affinityOf()`
      // reads a missing key as `AFFINITY_START` (dead neutral), which is
      // exactly the right state for a player the model has never observed.
      //
      // ⚠️ Seeding it from the existing save would be inventing evidence. It
      // is tempting to look at a returning player's 400 apartments and preload
      // a taste for property, but owning a lot of something is not the same
      // signal as CHOOSING it over an alternative that was offered alongside —
      // it mostly records which screen they happened to be on in 2024. A model
      // that starts with a fabricated prior is a model whose first
      // recommendations cannot be trusted, and the whole board is worthless
      // the moment its numbers stop being checkable. Same reasoning as v14's
      // refusal to seed `taxArrears` from a system that had no concept of one.
      s.saveVersion = 16;
      if (!s.analystAffinity || typeof s.analystAffinity !== 'object' || Array.isArray(s.analystAffinity)) {
        s.analystAffinity = {};
      }
    }
    // eslint-disable-next-line no-fallthrough
    case v < 17: {
      // v16 → v17: gold coins, the premium currency.
      //
      // Opens at ZERO for everybody, including a maxed save. It is tempting to
      // hand a returning player a starting balance as a goodwill gesture, but
      // a premium currency granted for free at migration is a currency whose
      // price list was written for a different amount of it — and the balance
      // it seeds is indistinguishable, afterwards, from one bought with ads.
      // The free daily trickle (`DAILY_FREE_COINS`) is the goodwill, and it is
      // one every player gets on the same terms.
      //
      // `unlockedSinks` is likewise empty: nothing was purchasable before this
      // version, so there is nothing anyone could have bought.
      s.saveVersion = 17;
      if (typeof s.goldCoins !== 'number' || !Number.isFinite(s.goldCoins)) s.goldCoins = 0;
      if (typeof s.goldCoinsEarnedTotal !== 'number' || !Number.isFinite(s.goldCoinsEarnedTotal)) s.goldCoinsEarnedTotal = 0;
      if (typeof s.adsWatchedToday !== 'number' || !Number.isFinite(s.adsWatchedToday)) s.adsWatchedToday = 0;
      if (typeof s.adDayStamp !== 'number' || !Number.isFinite(s.adDayStamp)) s.adDayStamp = 0;
      if (typeof s.lastFreeClaimAt !== 'number' || !Number.isFinite(s.lastFreeClaimAt)) s.lastFreeClaimAt = 0;
      if (!Array.isArray(s.unlockedSinks)) s.unlockedSinks = [];
    }

    // falls through
    case v < 18: {
      // v17 -> v18: ad boosts.
      //
      // Everything opens EMPTY: no turbo running, no allowances spent. There is
      // no equivalent of a goodwill grant here because a boost is temporary by
      // construction, so seeding one would just expire unnoticed.
      //
      // ⚠️ `lastSeenLevel` is seeded to the CURRENT level, NOT to 1. Seeding it
      // at 1 would leave a returning level-40 save owing 39 celebrations, and
      // `checkLevelUp` would fire the modal on the very next XP gain for a
      // level reached months ago. The player has already seen the game unlock
      // those things; the modal exists to announce a NEW one.
      s.saveVersion = 18;
      if (typeof s.turboBoostUntil !== 'number' || !Number.isFinite(s.turboBoostUntil)) s.turboBoostUntil = 0;
      if (typeof s.boostsWatchedTotal !== 'number' || !Number.isFinite(s.boostsWatchedTotal)) s.boostsWatchedTotal = 0;
      if (typeof s.pendingLevelUp !== 'number' || !Number.isFinite(s.pendingLevelUp)) s.pendingLevelUp = 0;
      {
        const b = s.boostUses as { used?: unknown; dayStamp?: unknown } | undefined;
        if (!b || typeof b !== 'object' || Array.isArray(b)
            || typeof b.used !== 'object' || b.used === null
            || typeof b.dayStamp !== 'number') {
          s.boostUses = { used: {}, dayStamp: 0 };
        }
      }
      if (typeof s.lastSeenLevel !== 'number' || !Number.isFinite(s.lastSeenLevel)) {
        const xp = typeof s.xp === 'number' && Number.isFinite(s.xp) ? s.xp : 0;
        // ⚠️ The literal 500 is CORRECT and frozen. A migration step reads the
        // save in the units of the version it is migrating FROM, and at v17 the
        // rate was 500. Swapping this for `XP_PER_LEVEL` would make an old
        // step silently change meaning every time that constant is retuned.
        s.lastSeenLevel = Math.floor(xp / 500) + 1;
      }
    }

    // falls through
    case v < 19: {
      // v18 -> v19: levelling went from a flat 500 XP per level to a curve.
      //
      // ⚠️ STORED XP IS RE-EXPRESSED SO THAT NOBODY IS DEMOTED. Reading an old
      // save under the new curve would collapse every returning player's level
      // — a level-76 empire, worth 37,500 XP at the flat rate, would open at
      // level 9 — and level is not cosmetic: it gates Ventures (20), the Black
      // Market and the Floor (35) and the Auction (50). Content the player had
      // yesterday would be locked today, which is the one migration outcome that
      // is worse than not shipping the change at all.
      //
      // So the conversion goes through the LEVEL, not through the XP number:
      // read the old level and the old fraction through it, then write whatever
      // XP the new curve needs to land on exactly that spot. Level and bar
      // position are preserved to the pixel; nothing else in the game reads
      // `xp` (it is only ever displayed as a level and a within-level
      // fraction), so there is no second meaning to corrupt.
      //
      // ⚠️ EVERY CONSTANT HERE IS A FROZEN LITERAL, NOT AN IMPORT. A migration
      // step reads and writes in the units of the versions it sits between. If
      // this called `xpForLevel()` and someone later retuned the ladder, this
      // step would silently start producing different output for the same input
      // save — the identical trap the v18 note above describes for `500`.
      //
      // `lastSeenLevel` is deliberately untouched: the level it names is
      // unchanged by a conversion that preserves levels exactly.
      s.saveVersion = 19;
      {
        const OLD_PER_LEVEL = 500;   // frozen: the v18 flat rate
        const B = 1000;              // frozen: v19 XP_LEVEL_BASE
        const S = 250;               // frozen: v19 XP_LEVEL_STEP
        const oldXp = typeof s.xp === 'number' && Number.isFinite(s.xp) && s.xp > 0 ? s.xp : 0;
        const k = Math.floor(oldXp / OLD_PER_LEVEL);          // completed levels
        const frac = (oldXp % OLD_PER_LEVEL) / OLD_PER_LEVEL; // progress through the current one
        const cumulative = B * k + (S * k * (k - 1)) / 2;     // XP to reach level k+1
        const span = B + S * k;                               // what level k+1 costs
        s.xp = Math.floor(cumulative + frac * span);
      }
    }

    // eslint-disable-next-line no-fallthrough
    case v < 20: {
      // v19 -> v20: the XP curve got SHALLOWER. `XP_LEVEL_STEP` went 250 -> 50.
      //
      // At 250 the level from 75 to 76 cost 19,500 XP — twenty times what level
      // 2 costs — while every XP award in the game (contracts, daily goals,
      // challenges, the spin, CEO events, the Vale arc) is a FLAT number that
      // does not scale with the player. A slope that steep is the geometric
      // failure arriving by another route: it does not compound, but the
      // activities feeding it never catch up, so late levels stop being a goal
      // and become a ceiling. At 50 the same level costs 4,700 — still ~5x the
      // first, which is what a progression is supposed to feel like.
      //
      // ⚠️ THIS DIRECTION PROMOTES, WHICH IS WHY IT STILL NEEDS A STEP. v19
      // existed to stop a steeper ladder DEMOTING players; a shallower one has
      // the mirror problem — the same stored XP buys more levels, so a v19 save
      // would jump several levels on load and hand out unlock gates (Ventures
      // 20, Black Market / the Floor 35, the Auction 50) that were never earned.
      // Converting through the LEVEL pins it either way: read the old level and
      // the old fraction on the v19 curve, write whatever XP the v20 curve needs
      // to land on exactly that spot.
      //
      // ⚠️ EVERY CONSTANT HERE IS A FROZEN LITERAL, NOT AN IMPORT — same rule as
      // v19 above. The inverse is inlined for the same reason: `getPlayerLevel`
      // solves the CURRENT curve, and this step needs the one it is migrating
      // FROM. The corrective loops are not optional; `Math.sqrt` is not exact on
      // a double, and landing one rung either side of a boundary here is a
      // permanent off-by-one written into the save.
      //
      // `lastSeenLevel` is deliberately untouched: level is preserved exactly.
      s.saveVersion = 20;
      {
        const OB = 1000, OS = 250;   // frozen: the v19 ladder
        const NB = 1000, NS = 50;    // frozen: the v20 ladder
        const oldXp = typeof s.xp === 'number' && Number.isFinite(s.xp) && s.xp > 0 ? s.xp : 0;

        const oldCum = (k: number) => OB * k + (OS * k * (k - 1)) / 2;
        const a = OS / 2;
        const b = OB - a;
        let k = Math.floor((-b + Math.sqrt(b * b + 4 * a * oldXp)) / (2 * a));
        if (!Number.isFinite(k) || k < 0) k = 0;
        while (k > 0 && oldCum(k) > oldXp) k--;
        while (oldCum(k + 1) <= oldXp) k++;

        const frac = (oldXp - oldCum(k)) / (OB + OS * k);     // position within level k+1
        const newCum = NB * k + (NS * k * (k - 1)) / 2;       // XP to reach level k+1
        const newSpan = NB + NS * k;                          // what level k+1 costs
        s.xp = Math.floor(newCum + frac * newSpan);
      }
    }

    // eslint-disable-next-line no-fallthrough
    case v < 21: {
      // v20 -> v21: the ladder settled on `500 × L`. BASE 1000 -> 500 and
      // STEP 50 -> 500, i.e. the first level got CHEAPER and the slope got much
      // steeper: 500 to reach level 2, 1,500 for level 3, 3,000 for level 4.
      //
      // v19 and v20 were two halves of the same misread — v19 raised the base
      // (which only ever taxes a new player) and v20 flattened the slope (which
      // only ever affects the endgame), so between them they made the start
      // expensive and the finish trivial, which is the exact inverse of what a
      // progression is for. This step moves both dials at once and in opposite
      // directions, which is why it is a third migration rather than a retune of
      // the second: v20 is already stamped into saves that have been opened.
      //
      // ⚠️ THE CONVERSION IS THE SAME SHAPE AS v19 AND v20 AND FOR THE SAME
      // REASON. Level is not cosmetic — it gates Ventures (20), the Black Market
      // and the Floor (35) and the Auction (50) — so the stored XP is re-expressed
      // through the LEVEL, never carried across as a raw number. Carrying it
      // across would DEMOTE every long save here (the same XP buys far fewer
      // levels on a steeper ladder), taking back content the player already had.
      //
      // ⚠️ EVERY CONSTANT HERE IS A FROZEN LITERAL, NOT AN IMPORT, and the
      // inverse is inlined rather than calling `getPlayerLevel` — that helper
      // solves the CURRENT ladder, and this step needs the one it is migrating
      // FROM. The corrective loops are not optional: `Math.sqrt` is not exact on
      // a double, and landing one rung either side of a boundary here writes a
      // permanent off-by-one into the save.
      //
      // `lastSeenLevel` is deliberately untouched: level is preserved exactly.
      s.saveVersion = 21;
      {
        const OB = 1000, OS = 50;    // frozen: the v20 ladder
        const NB = 500, NS = 500;    // frozen: the v21 ladder
        const oldXp = typeof s.xp === 'number' && Number.isFinite(s.xp) && s.xp > 0 ? s.xp : 0;

        const oldCum = (k: number) => OB * k + (OS * k * (k - 1)) / 2;
        const a = OS / 2;
        const b = OB - a;
        let k = Math.floor((-b + Math.sqrt(b * b + 4 * a * oldXp)) / (2 * a));
        if (!Number.isFinite(k) || k < 0) k = 0;
        while (k > 0 && oldCum(k) > oldXp) k--;
        while (oldCum(k + 1) <= oldXp) k++;

        const frac = (oldXp - oldCum(k)) / (OB + OS * k);     // position within level k+1
        const newCum = NB * k + (NS * k * (k - 1)) / 2;       // XP to reach level k+1
        const newSpan = NB + NS * k;                          // what level k+1 costs
        s.xp = Math.floor(newCum + frac * newSpan);
      }
    }

    // eslint-disable-next-line no-fallthrough
    case v < 22: {
      s.saveVersion = 22;
      if (typeof s.politicalCapital !== 'number') s.politicalCapital = 0;
      if (typeof s.exposure !== 'number') s.exposure = 0;
      if (!Array.isArray(s.activeWaivers)) s.activeWaivers = [];
      if (!Array.isArray(s.ownedWaivers)) s.ownedWaivers = [];
      if (s.scandalCooldownEnd === undefined) s.scandalCooldownEnd = null;
      if (s.politicalFaction === undefined) s.politicalFaction = null;
    }

    // eslint-disable-next-line no-fallthrough
    case v < 23: {
      s.saveVersion = 23;
      if (!s.megaProjects) s.megaProjects = {};
      if (!s.hiredExecs) s.hiredExecs = {};
      if (s.activeDisagreement === undefined) s.activeDisagreement = null;
      if (s.valePactEndsAt === undefined) s.valePactEndsAt = null;
      if (!s.chronicle) s.chronicle = [];
    }

    // eslint-disable-next-line no-fallthrough
    case v < 24: {
      s.saveVersion = 24;
      if (!s.troops || typeof s.troops !== 'object' || Array.isArray(s.troops))
        s.troops = { infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 };
      if (!s.hospital || typeof s.hospital !== 'object' || Array.isArray(s.hospital))
        s.hospital = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };
      if (!s.armyPresets || typeof s.armyPresets !== 'object' || Array.isArray(s.armyPresets))
        s.armyPresets = {};
      if (!s.heroXp || typeof s.heroXp !== 'object' || Array.isArray(s.heroXp))
        s.heroXp = {};
      if (!s.notifSnoozes || typeof s.notifSnoozes !== 'object' || Array.isArray(s.notifSnoozes))
        s.notifSnoozes = {};
      if (!s.stockTradeWindows || typeof s.stockTradeWindows !== 'object' || Array.isArray(s.stockTradeWindows))
        s.stockTradeWindows = {};
    }

    // eslint-disable-next-line no-fallthrough
    case v < 25: {
      s.saveVersion = 25;

    }

    // eslint-disable-next-line no-fallthrough
    case v < 26: {
      s.saveVersion = 26;
      if (!Array.isArray(s.recentLoanTimestamps)) {
        s.recentLoanTimestamps = Array.isArray(s.loans)
          ? s.loans.map((l: any) => l.takenAt).filter((t: any) => typeof t === 'number')
          : [];
      }
    }

    // eslint-disable-next-line no-fallthrough
    case v < 27: {
      s.saveVersion = 27;
      if (!Array.isArray(s.additionalMarches)) s.additionalMarches = [];
    }
    // eslint-disable-next-line no-fallthrough
    case v < 28: {
      s.saveVersion = 28;
      if (!s.livingDistricts || typeof s.livingDistricts !== 'object' || Array.isArray(s.livingDistricts)) s.livingDistricts = {};
      if (!Array.isArray(s.districtReports)) s.districtReports = [];
      if (typeof s.lastDistrictTickAt !== 'number') s.lastDistrictTickAt = Date.now();
    }
    // eslint-disable-next-line no-fallthrough
    case v < 29: {
      s.saveVersion = 29;
      s.plannedOperation = null;
      s.operationCooldownAt = 0;
      s.caseExposure = 0;
      s.activeLegalCase = null;
      s.legalDebt = 0;
      s.riskReports = [];
      s.riskCareer = freshRiskCareer();
      s.lastFrontIncomeAt = Date.now();
      s.complianceReview = null;
      s.complianceCooldownAt = 0;
    }
    // eslint-disable-next-line no-fallthrough
    case v < 30: {
      s.saveVersion = 30;
      s.pendingPropertyPurchases = {};
      s.propertyRefurbishments = {};
      delete s.earlyBirdDiscountExpiry;
    }
    // eslint-disable-next-line no-fallthrough
    case v < 31: {
      s.saveVersion = 31;
      s.eventReports = [];
      s.eventCareer = freshEventCareer();
      s.ceoEventOpenedAt = s.activeCeoEvent ? Date.now() : 0;
      s.ceoEventExpiresAt = s.activeCeoEvent ? Date.now() + EVENT_RESPONSE_MS : 0;
      s.ceoEventIncomeSnapshot = 0;
    }
  }
  if (v < 32) {
    const now = Date.now();
    // Old cloud copies omitted these fields; never inherit them from another local empire.
    const missingDefaults: Record<string, unknown> = {
      saveOwnerId: null, taxArrears: 0, lastTaxGarnishAt: now,
      builtHubs: [], routeMarketShare: {}, seizedFleets: [],
      fuelReserve: 100_000, fuelCapacity: 100_000, currentFuelPrice: 1.5,
      activeAmbush: null, activeDemandEvent: null, lastTransportTick: now,
      lastTransportSalaryTick: now, lastDemandEventCheck: now, lastIndustryTick: now,
      floorLot: null, floorEscrow: 0, floorCooldownUntil: 0, floorSeed: 1, floorResults: [], sellListings: [],
      nemesisIntroduced: false, nemesisChapter: 1, nemesisGrudge: 0, nemesisDefeated: false,
      nemesisInbox: [], nemesisLastRaidAt: 0, nemesisLastTickAt: 0, nemesisBattleWon: false,
      nemesisSeq: 0, nemesisStolen: 0, nemesisLastGatePct: 0, nemesisLastGateMetLogged: false,
      seasonId: 0, seasonAnchorEarned: 0, seasonClaimedTiers: [], seasonBestRank: null,
      seasonHistory: [], seasonTitles: [], seasonLastSubmitAt: 0,
    };
    for (const [key, fallback] of Object.entries(missingDefaults)) if (s[key] == null) s[key] = fallback;
    Object.assign(s, normalizeOperations(s));
  }
  delete s.earlyBirdDiscountExpiry;
  if (v < 33) {
    s.armyDefensePosture = 'balanced';
    s.armyCampaignWins = {};
  }
  if (v < 34) Object.assign(s, normalizeControlNetwork({}));
  if (v < 35) Object.assign(s, normalizeWorldVenues({}));
  if (v < 36) s.propertyUpgrades = normalizePropertyUpgrades(s.propertyUpgrades);
  if (v < 37) Object.assign(s, normalizeTaxOffice({ ...s, taxPeriod: null, taxAutoPay: true, taxReceipts: [] }, Date.now()));
  if (v < 38) { s.fleetUpgradeJobs = {}; s.fleetUpgradeReports = []; }
  if (v < 39) Object.assign(s, normalizeEngagement(s));
  if (v < 40) Object.assign(s, normalizeOperations(s));
  if (v < 41) s.rivalStrategy = normalizeRivalStrategy(s.rivalStrategy);
  if (v < 42) s.routeCampaigns = normalizeRouteCampaigns(s.routeCampaigns);
  if (v < 43) s.cityLife = normalizeCityLife(s.cityLife);
  if (v < 44) Object.assign(s, migrateToEmpireHQ(s));
  // v45: 3D motion budget. Every existing save starts on the lighter default.
  if (v < 45) s.graphicsQuality = sanitizeGraphics(s.graphicsQuality);
  if (v < 46) s.crimeMaxEnergy = migrateCrimeEnergyCap(s.crimeMaxEnergy);
  // v47: materials and fuel open at a small flat stock — nothing to take, nothing income-scaled.
  if (v < 47) { s.materials = RESOURCE_START; s.fuel = RESOURCE_START; }
  // v48: the city wall starts unbuilt; nothing to take.
  if (v < 48) s.wallLevel = 0;
  // v49: every class starts at troop tier 1 (stored as absent).
  if (v < 49) s.troopTiers = {};
  // v50: world chat opens with nobody muted.
  if (v < 50) s.chatMutedCodes = [];
  if (v < 51) s.wildTiles = {};
  // v52: one online army — the cached World-army figures start empty and fill on the first World snapshot.
  if (v < 52) s.worldArmy = { troops: 0, wins: 0, power: 0, at: 0 };
  // v53: the city builder. A save that has already played opens with the buildings it
  // already has standing on its plots (never an empty field); a fresh save starts empty.
  if (v < 53) {
    const hq = typeof s.hqLevel === 'number' ? s.hqLevel : 1;
    const owned = s.ownedProperties && typeof s.ownedProperties === 'object' ? Object.keys(s.ownedProperties).length : 0;
    s.cityPlots = seedCityPlots(hq, typeof s.wallLevel === 'number' ? s.wallLevel : 0, hq > 1 || owned > 0);
    s.cityBuilds = [];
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

export const ARRAY_FIELDS = [
  'cityBuilds',
  'chatMutedCodes',
  'venueBookings', 'fitoutJobs', 'engagementReports', 'acceptedSupplyOffers',
  'purchasedUpgrades', 'unlockedAchievements', 'loans', 'recentLoanTimestamps', 'claimedGoalIds',
  'whispers', 'enterprises', 'activeContracts', 'contractBoard', 'contractResults',
  'hiredAdvisors', 'completedResearch', 'foreclosureDeals', 'unlockedRegions',
  'purchasedPrestigeUpgrades', 'activeVentures', 'blackMarketDeals', 'completedCeoEventIds',
  'hiredCrew', 'bribedOfficials', 'ownedStreetGear', 'unlockedInfamyPerks',
  'ownedTerritories', 'activeRoutes', 'hiredTransportDrivers', 'transportUpgrades',
  'activeSmugRoutes', 'dailyChallenges', 'activeChallenges', 'completedChallengeIds',
  'unlockedSinks', 'trainingQueue', 'activeHealing', 'additionalMarches', 'spyMissions', 'battleReports',
  'activeHeroIds', 'builtHubs', 'seizedFleets', 'floorResults', 'sellListings',
  'nemesisInbox', 'seasonClaimedTiers', 'seasonHistory', 'seasonTitles',
  'activeWaivers', 'ownedWaivers', 'chronicle', 'activeSurges', 'netWorthHistory',
  'transactions', 'crimeInventory', 'crimeTimeline', 'activeOperations',
  'legalNotifications', 'taxReceipts', 'enactedBills', 'districtReports', 'riskReports', 'eventReports',
  'deliveryJobs', 'deliveryResults', 'storyHistory', 'controlConvoys', 'controlReports', 'venueReports',
  'fleetUpgradeReports', 'hqLegacyAccess',
] as const;

export const OBJECT_FIELDS = [
  'cityLife',
  'venueDayUses', 'venueResearch', 'propertyFitouts', 'engagementCareer', 'storyRelationships', 'rivalStrategy', 'routeCampaigns',
  'stockHoldings', 'stockPrices', 'stockAvgCost', 'shortHoldings', 'stockTradeWindows',
  'contrabandInventory', 'contrabandPrices', 'contrabandAvgCost',
  'crimeProficiency', 'policeIntel', 'statBoostExpiry', 'statBoostAmount', 'crimeStats',
  'ownedProperties', 'ownedSubBusinesses', 'pendingPropertyPurchases', 'propertyRefurbishments', 'propertyUpgrades',
  'assignedCrew', 'crewLastRun', 'runs',
  'ownedFronts', 'activeBoosts', 'activeSynergies',
  'ownedFleets', 'fleetSubUpgrades', 'fleetUpgradeJobs',
  'troops', 'hospital', 'intelDossiers', 'militaryResearchLevels', 'targetCooldowns', 'armyPresets', 'armyCampaignWins', 'troopTiers', 'wildTiles', 'worldArmy', 'cityPlots',
  'heroShards', 'heroXp', 'ownedHeroes', 'nextFreeRecruitAt',
  'boostUses', 'warehouseStock', 'facilities', 'industryUpgradeJobs', 'boardrooms', 'analystAffinity',
  'megaProjects', 'incorporatedHavens', 'ownedCollectibles', 'hiredExecs',
  'eventCareer', 'notifSnoozes', 'factionReputation', 'routeMarketShare', 'activeAdCampaigns', 'livingDistricts',
  'tenantLeases', 'leaseCampaigns', 'operationsCareer', 'riskCareer', 'controlSites', 'controlRivals', 'worldVenues',
] as const;

/**
 * ⚠️ STRUCTURAL GUARANTEE: Never let any object map, array, or record be undefined.
 *
 * Hermes throws "TypeError: Cannot convert undefined value to object" whenever
 * Object.keys/values/entries is invoked on an undefined field.
 *
 * `ensureStateShape` guarantees that every record, map, and array declared on
 * GameState is populated with a valid non-null object or array, defaulting to
 * safe empty objects `{}` or arrays `[]`.
 */
export function ensureStateShape<T extends Record<string, unknown>>(state: T): T {
  if (!state || typeof state !== 'object') return state;
  const out: Record<string, unknown> = { ...state };
  out.rewardedSpinTickets = out.rewardedSpinTickets === 1 ? 1 : 0;
  out.workshopRushCreditMs = typeof out.workshopRushCreditMs === 'number' && Number.isFinite(out.workshopRushCreditMs)
    ? Math.max(0, Math.min(30_000, Math.floor(out.workshopRushCreditMs))) : 0;
  Object.assign(out, normalizeTaxOffice(out, Date.now()));
  Object.assign(out, normalizeOperations(out));
  Object.assign(out, normalizeControlNetwork(out));
  Object.assign(out, normalizeWorldVenues(out));
  Object.assign(out, normalizeEngagement(out));
  out.rivalStrategy = normalizeRivalStrategy(out.rivalStrategy);
  out.cityLife = normalizeCityLife(out.cityLife);
  out.hqLevel = clampHQLevel(out.hqLevel);
  out.hqLegacyAccess = sanitizeLegacyAccess(out.hqLegacyAccess);
  out.graphicsQuality = sanitizeGraphics(out.graphicsQuality);
  out.wallLevel = clampWallLevel(out.wallLevel);
  out.troopTiers = sanitizeTroopTiers(out.troopTiers);
  out.wildTiles = sanitizeWildTiles(out.wildTiles);
  out.worldArmy = sanitizeWorldArmy(out.worldArmy);
  // A wall with levels always stands on the map (placement only, no version bump).
  out.cityPlots = ensureWallPlaced(sanitizeCityPlots(out.cityPlots),
    typeof out.wallLevel === 'number' ? out.wallLevel : 0, typeof out.hqLevel === 'number' ? out.hqLevel : 1);
  out.cityBuilds = sanitizeCityBuilds(out.cityBuilds);
  out.chatMutedCodes = Array.isArray(out.chatMutedCodes) ? out.chatMutedCodes.filter((c: unknown): c is string => typeof c === 'string' && c.length > 0 && c.length <= 32).slice(-200) : [];
  for (const key of ['materials', 'fuel'] as const) { const v = (out as Record<string, unknown>)[key]; (out as Record<string, unknown>)[key] = typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0; }
  out.routeCampaigns = normalizeRouteCampaigns(out.routeCampaigns);
  out.routeMarketShare = normalizeRouteShares(out.routeMarketShare);
  if (!['balanced', 'fortified', 'mobile'].includes(String(out.armyDefensePosture))) out.armyDefensePosture = 'balanced';
  if (typeof out.saveOwnerId !== 'string') out.saveOwnerId = null;
  out.riskCareer = normalizeRiskCareer(out.riskCareer);
  for (const field of ['caseExposure', 'legalDebt', 'operationCooldownAt', 'complianceCooldownAt']) {
    if (typeof out[field] !== 'number' || !Number.isFinite(out[field]) || (out[field] as number) < 0) out[field] = 0;
  }
  if (!isPlannedOperation(out.plannedOperation)) out.plannedOperation = null;
  if (!isLegalCase(out.activeLegalCase)) out.activeLegalCase = null;
  const review = out.complianceReview as Record<string, unknown> | null;
  if (!review || typeof review !== 'object' || typeof review.endsAt !== 'number' || !Number.isFinite(review.endsAt) || typeof review.cost !== 'number' || !Number.isFinite(review.cost) || review.cost < 0) out.complianceReview = null;
  if (typeof out.lastFrontIncomeAt !== 'number' || !Number.isFinite(out.lastFrontIncomeAt)) out.lastFrontIncomeAt = Date.now();

  for (const field of ARRAY_FIELDS) {
    if (!Array.isArray(out[field])) {
      out[field] = [];
    }
  }
  out.riskReports = (out.riskReports as unknown[]).filter((v): v is Record<string, unknown> => {
    if (!v || typeof v !== 'object') return false;
    const r = v as Record<string, unknown>;
    return typeof r.id === 'string' && typeof r.title === 'string' && typeof r.detail === 'string'
      && (r.kind === 'case' || r.kind === 'operation') && ['success', 'warning', 'failure'].includes(String(r.outcome))
      && typeof r.at === 'number' && Number.isFinite(r.at) && typeof r.cash === 'number' && Number.isFinite(r.cash);
  }).slice(0, 24);

  for (const field of OBJECT_FIELDS) {
    const v = out[field];
    if (v === null || v === undefined || typeof v !== 'object' || Array.isArray(v)) {
      if (field === 'troops') {
        out[field] = { infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 };
      } else if (field === 'hospital') {
        out[field] = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };
      } else if (field === 'crimeStats') {
        out[field] = { strength: 0, intelligence: 0, charisma: 0, agility: 0 };
      } else if (field === 'nextFreeRecruitAt') {
        out[field] = { standard: 0, premium: 0 };
      } else {
        out[field] = {};
      }
    }
  }

  const campaignWins = out.armyCampaignWins as Record<string, unknown>;
  out.armyCampaignWins = Object.fromEntries(ARMY_CAMPAIGNS.flatMap(mission => {
    const wins = campaignWins[mission.id];
    return typeof wins === 'number' && Number.isSafeInteger(wins) && wins > 0
      ? [[mission.id, Math.min(1_000_000, wins)]] : [];
  }));

  if (!out.activeElection || typeof out.activeElection !== 'object' || !(out.activeElection as any).candidateA) {
    out.activeElection = defaultElection();
  }

  out.eventCareer = normalizeEventCareer(out.eventCareer);
  out.eventReports = normalizeEventReports(out.eventReports);
  const savedEvent = out.activeCeoEvent as { id?: string; title?: string } | null;
  const canonicalEvent = savedEvent && typeof savedEvent.id === 'string' ? CEO_EVENT_BY_ID[savedEvent.id] : undefined;
  out.activeCeoEvent = canonicalEvent ? { ...canonicalEvent,
    title: typeof savedEvent?.title === 'string' ? savedEvent.title.slice(0, 120) : canonicalEvent.title } : null;
  for (const field of ['ceoEventOpenedAt', 'ceoEventExpiresAt', 'ceoEventIncomeSnapshot']) {
    if (typeof out[field] !== 'number' || !Number.isFinite(out[field]) || (out[field] as number) < 0) out[field] = 0;
  }
  if (!out.activeCeoEvent) { out.ceoEventOpenedAt = 0; out.ceoEventExpiresAt = 0; out.ceoEventIncomeSnapshot = 0; }

  out.pendingPropertyPurchases = normalizePropertyPurchases(out.pendingPropertyPurchases);
  out.propertyRefurbishments = normalizePropertyRefurbishments(out.propertyRefurbishments);
  out.propertyUpgrades = normalizePropertyUpgrades(out.propertyUpgrades);
  out.industryUpgradeJobs = Object.fromEntries(Object.entries(out.industryUpgradeJobs as Record<string, unknown>).filter(([id, value]) => {
    if (!value || typeof value !== 'object') return false;
    const job = value as Record<string, unknown>;
    return (id === 'warehouse' || Object.prototype.hasOwnProperty.call(out.facilities, id))
      && typeof job.fromLevel === 'number' && Number.isSafeInteger(job.fromLevel) && job.fromLevel > 0
      && typeof job.startedAt === 'number' && Number.isFinite(job.startedAt) && job.startedAt >= 0
      && typeof job.completesAt === 'number' && Number.isFinite(job.completesAt) && job.completesAt > job.startedAt;
  }));
  out.fleetUpgradeJobs = normalizeFleetUpgradeJobs(out.fleetUpgradeJobs);
  out.fleetUpgradeReports = normalizeFleetUpgradeReports(out.fleetUpgradeReports);
  delete out.earlyBirdDiscountExpiry;

  out.money       = deserializeDecimal(out.money,       5000);
  out.totalEarned = deserializeDecimal(out.totalEarned, 5000);

  return out as T;
}

export function normalizeSaveFields(
  persisted: Record<string, unknown> | null | undefined,
  current: Record<string, unknown>,
): Record<string, unknown> {
  persisted = persisted && typeof persisted === 'object' && !Array.isArray(persisted) ? persisted : {};
  // Saved data can replace gameplay fields, never store actions or runtime flags.
  const saved: Record<string, unknown> = {};
  for (const key of SAVE_KEYS) if (Object.prototype.hasOwnProperty.call(persisted, key)) saved[key] = persisted[key];
  for (const field of ['money', 'totalEarned']) {
    if (Object.prototype.hasOwnProperty.call(saved, field) && !Number.isFinite(deserializeDecimal(saved[field], NaN).mantissa)) {
      throw new Error(`Saved ${field} is invalid. The original save has been kept.`);
    }
  }
  const merged: Record<string, unknown> = { ...current, ...saved };
  for (const [key, fallback] of Object.entries(current)) {
    if (typeof fallback === 'number' && (typeof merged[key] !== 'number' || !Number.isFinite(merged[key]))) merged[key] = fallback;
    if ((typeof fallback === 'boolean' || typeof fallback === 'string') && typeof merged[key] !== typeof fallback) merged[key] = fallback;
  }
  const taxDefaults: Record<string, unknown> = { taxBillAmount: 0, taxArrears: 0, totalTaxPaid: 0,
    taxStreak: 0, taxDueAt: Date.now() + TAX_PERIOD_MS, lastTaxGarnishAt: Date.now() };
  for (const [key, fallback] of Object.entries(taxDefaults)) {
    if (!Object.prototype.hasOwnProperty.call(persisted, key)) merged[key] = fallback;
  }
  if (!Object.prototype.hasOwnProperty.call(persisted, 'taxPeriod')) merged.taxPeriod = null;
  if (!Object.prototype.hasOwnProperty.call(persisted, 'taxReceipts')) merged.taxReceipts = [];
  if (!Object.prototype.hasOwnProperty.call(persisted, 'taxAutoPay')) merged.taxAutoPay = true;
  if (!Object.prototype.hasOwnProperty.call(persisted, 'fleetUpgradeJobs')) merged.fleetUpgradeJobs = {};
  if (!Object.prototype.hasOwnProperty.call(persisted, 'fleetUpgradeReports')) merged.fleetUpgradeReports = [];
  if (!Object.prototype.hasOwnProperty.call(persisted, 'rewardedSpinTickets')) merged.rewardedSpinTickets = 0;
  if (!Object.prototype.hasOwnProperty.call(persisted, 'workshopRushCreditMs')) merged.workshopRushCreditMs = 0;

  for (const field of ARRAY_FIELDS) {
    if (!Array.isArray(merged[field])) merged[field] = (current[field] as unknown[]) ?? [];
  }
  for (const field of OBJECT_FIELDS) {
    const v = merged[field];
    if (v === null || v === undefined || typeof v !== 'object' || Array.isArray(v)) {
      merged[field] = current[field] ?? {};
    }
  }

  const normalized = ensureStateShape(merged);
  // Some migration unit callers supply a partial baseline; the live store always has these fields.
  if (current.stockPrices && current.trainingQueue && current.ownedFleets) validateSaveRecords(normalized, ARRAY_FIELDS);
  return normalized;
}

/**
 * v44 — Empire HQ arrives. Nothing a player already has may be taken away:
 *  · the HQ opens at the highest level the empire already EARNS (cash ignored),
 *  · every system that was open to them before stays open via `hqLegacyAccess`.
 * Army, Crime and Legal were open to everyone, so any save with a property keeps
 * them. Ventures / Black Market / Auctions were XP-gated at levels 20 / 35 / 50;
 * the cumulative XP for level L on the v21 ladder is 250·(L−1)·L — frozen
 * literals here, never an import, so this step means the same thing forever.
 * Net worth is not cheaply derivable from a raw save, so lifetime earnings stand
 * in for it: that can only ever round a veteran UP, never down.
 */
export function migrateToEmpireHQ(s: Record<string, unknown>): { hqLevel: number; hqLegacyAccess: HQFeature[] } {
  const num = (v: unknown) => { const n = typeof v === 'number' ? v : Number(v); return Number.isFinite(n) ? n : 0; };
  const owned = (s.ownedProperties ?? {}) as Record<string, { count?: number }>;
  const hasEmpire = Object.values(owned).some(p => num(p?.count) > 0);
  const xp = num(s.xp);
  const legacy: HQFeature[] = [];
  if (hasEmpire) legacy.push('army', 'crime', 'legal');
  if (xp >= 95_000) legacy.push('ventures');
  if (xp >= 297_500) legacy.push('blackMarket');
  if (xp >= 612_500) legacy.push('auctions');
  const snap = hqSnapshotOf({
    ownedProperties: owned as never, ownedFleets: (s.ownedFleets ?? {}) as never, troops: (s.troops ?? {}) as never,
    totalBattlesWon: num(s.totalBattlesWon), controlSites: (s.controlSites ?? {}) as never,
    nemesisChapter: num(s.nemesisChapter) || 1, nemesisDefeated: s.nemesisDefeated === true,
  }, num(s.totalEarned));
  return { hqLevel: earnedHQLevel(snap), hqLegacyAccess: legacy };
}
