import type { StateCreator } from 'zustand';
import { EMPTY_WORLD_ARMY, mergeWorldArmy, type WorldArmyStats } from '../../data/worldArmyStats';
import { worldUnitForHome } from '../../data/rosterIdentity';
import { canPromote, sanitizeTroopTiers, tierClassMult, tierOf, trainCostMultFor, type TroopTiers } from '../../data/troopTiers';
import { canBuildWall, lootAfterWall, wallDefenseBonus } from '../../data/cityWall';
import { accrue, RESOURCE_START, stockpileCap, type ArmyResource } from '../../data/armyResources';
import { Decimal, D, toNumberSafe } from '../../lib/num';
import { buildFor, builderIssue, cityBuildId, wallBuildSeconds } from '../../data/cityBuilder';
import {
  TROOP_BY_ID, TROOP_CATALOG, COMBAT_CLASSES,
  trainingCost, trainingDurationSec,
  type TroopClassId, type CombatClassId,
} from '../../data/troops';
import {
  resolveBattle, resolveEspionage, emptyComposition, compositionTotal,
  compositionPower, rngForBattle, NO_MODS,
  type ArmyComposition, type BattleResult, type SideMods, type IntelTier,
} from '../../data/combat';
import {
  resolveSupplyWindow, admitCasualties, elapsedSeconds,
} from '../../data/armyTick';
import { isShielded as isShielded_, shieldUntil as shieldUntil_ } from '../../data/shield';
import {
  RESEARCH_BY_ID, researchCost, researchDuration, researchSupplies,
  researchTargetTotal, effectiveMaxBatch, BRANCH_GATE,
} from '../../data/militaryResearch';
import {
  barracksAt, hospitalAt, nextBarracks, nextHospital, unlockedTroops,
  treatmentCost, treatmentDurationSec,
  MAX_BARRACKS_LEVEL, MAX_HOSPITAL_LEVEL,
} from '../../data/facilities';
import {
  WARLORD_BY_ID, WARLORD_CATALOG, warlordLootPool, deriveGhostArmy,
  type GhostSource,
} from '../../data/warlords';
import {
  suppliesPerSec as _suppliesPerSecCached,
  armyUpkeepPerSec as _armyUpkeepPerSecCached,
  armyPower as _armyPowerCached,
  suppliesPerSecAt,
  armyResourceRatesAt,
} from '../derived';
import { isFeatureUnlocked } from '../../data/empireHQ';
import type { GameState } from '../types';
import { ATTACK_STANCES, DEFENSE_POSTURES, attackStanceMods, defensePostureMods,
  type AttackStance, type DefensePosture } from '../../data/armyDoctrine';
import { campaignLock } from '../../data/warlords';
import { WILD_BY_ID, WILD_COOLDOWN_SEC, WILD_KINDS, sanitizeWildTiles, wildAttackBlocker, wildHoldLimit, wildTileBonus, type WildHolding } from '../../data/wilderness';
import { controlBenefits, siteDrainPerMinute } from '../../data/controlNetwork';

// ── Balance constants ───────────────────────────────────────────────────────
// Structural limits now come from the facility tier (facilities.ts); research
// adds on top. Nothing is hard-coded here any more.

/** Fraction of on-hand cash / dirty money an attacker can take. */
/** Local warlord raids on the home garrison. Off since the home army was retired (one online army). */
export const HOME_RAIDS_ENABLED = false;

export const LOOT_PCT_MONEY = 0.25;
export const LOOT_PCT_DIRTY = 0.40;

/** Marching costs troops only (owner decision): no food or cash to send an army out.
 *  Raid-spam is already bounded by 3 marches, per-target cooldowns and losses. */
export const MARCH_SUPPLY_COST_PER_UNIT = 0;

/** Healing one wounded unit. */
export const HEAL_MONEY_PER_UNIT    = 400;
export const HEAL_SUPPLIES_PER_UNIT = 4;
export const HEAL_SEC_PER_UNIT      = 3;
export const HEAL_MIN_SEC           = 60;
export const HEAL_MAX_SEC           = 20 * 60;

/** Spy mission cost + duration. */
export const SPY_INFLUENCE_PER_UNIT = 3;
export const SPY_MISSION_SEC        = 6 * 60;
export const INTEL_TTL_MS           = 30 * 60 * 1000;

/** How often an NPC warlord may come knocking, and how likely it is. */
export const RAID_CHECK_SEC   = 15 * 60;
export const RAID_CHANCE      = 0.28;

/**
 * Ceiling on a single tick's supply window, matching MAX_OFFLINE_SECONDS in
 * useOfflineEarnings. Without it the army would resolve the full elapsed gap
 * while income only ever resolves an hour of it — returning after a week would
 * pay out a week of supplies against an hour of everything else.
 */
export const ARMY_TICK_CAP_SEC = 3600;

/** Raid rolls granted for an offline gap, however long it was. */
export const OFFLINE_RAID_ROLLS = 7;

export const MAX_BATTLE_REPORTS = 30;

// ── Types ───────────────────────────────────────────────────────────────────
export interface TrainingBatch { classId: TroopClassId; count: number; completesAt: number; startedAt?: number;
  /** Troop-tier cost multiplier paid at queue time, so a cancel refunds what was paid. */
  costMult?: number; }
export interface HealingBatch  { classId: CombatClassId; count: number; readyAt: number; startedAt?: number; }
export interface SpyMission    {
  targetId: string; targetName: string; spies: number; returnsAt: number;
  /** Snapshotted at launch for ghost targets — a ghost army is deterministic
   *  from these three fields, and the tick that resolves the mission (maybe
   *  hours later, maybe after an app restart) has no other way to re-derive
   *  it: nothing else on the mission record carries net worth or prestige. */
  ghost?: GhostSource;
  tradecraft?: number;
}

export interface ActiveMarch {
  targetId: string;
  targetName: string;
  targetKind: 'npc' | 'ghost' | 'wild';
  army: ArmyComposition;
  returnsAt: number;
  /** Loot pool snapshotted at launch, so the payout can't shift mid-march. */
  lootPool: number;
  /** Locked at launch so a dossier expiry or later upgrade cannot change the fight. */
  enemyArmy?: ArmyComposition;
  attackMods?: SideMods;
  enemyMods?: SideMods;
  stance?: AttackStance;
  startedAt?: number;
  commanders?: string[];
  paidSupplies?: number;
  /** Turned round before arriving (`recallMarch`): comes home with no battle. */
  recalled?: boolean;
}

export interface IntelDossier {
  tier: IntelTier;
  targetName: string;
  army?: ArmyComposition;
  power?: number;
  cash?: number;
  vault?: number;
  armyAway?: boolean;
  expiresAt: number;
}

export interface BattleReport {
  id: string;
  kind: 'attack' | 'defense' | 'spy';
  t: number;
  read: boolean;
  targetName: string;
  victory: boolean;
  /** Cash gained (attack) or lost (defense). */
  amount: number;
  ownLosses: ArmyComposition;
  enemyLosses: ArmyComposition;
  /** Survivors on each side — lets the report show Sent/Lost/Survived symmetrically. */
  ownSurvivors: ArmyComposition;
  enemySurvivors: ArmyComposition;
  wounded: number;
  /**
   * Survived the fight but found no free bed. Reported separately from the dead
   * because it is the one casualty figure the player can do something about —
   * it means "upgrade the hospital", and folding it into losses hides that.
   */
  bledOut?: number;
  /** Espionage-only. */
  intelTier?: IntelTier;
  spiesLost?: number;
  summary: string;
  events: string[];
  briefing?: {
    stance: AttackStance | DefensePosture; commanders: string[]; supplies: number;
    ownMods: SideMods; enemyMods: SideMods; rounds: BattleResult['rounds']; firstClear?: boolean;
  };
}

export interface OfflineArmyReport {
  gapSeconds: number;
  trainedTroops: number;
  healedTroops: number;
  marchesResolved: number;
  raidsSuffered: number;
  looted: number;
  lostToRaids: number;
  bledOut: number;
  deserted: number;
}

/** A military research project currently in the lab. One at a time. */
export interface ActiveMilitaryResearch {
  id: string;
  /** The level being researched (i.e. current level + 1). */
  level: number;
  completesAt: number;
}

/** A facility upgrade in progress. Buildings cost real time now, same as everything else. */
export interface ActiveFacilityUpgrade {
  /** The level this upgrade completes INTO (current level + 1). */
  toLevel: number;
  completesAt: number;
}

export interface ArmySlice {
  troops: Record<TroopClassId, number>;
  trainingQueue: TrainingBatch[];
  supplies: number;
  /** Army resources besides food (data/armyResources.ts); same cap, same tick as supplies. */
  materials: number;
  fuel: number;
  lastSupplyTick: number;
  hospital: Record<CombatClassId, number>;
  activeHealing: HealingBatch[];
  activeMarch: ActiveMarch | null;
  additionalMarches: ActiveMarch[];
  spyMissions: SpyMission[];
  intelDossiers: Record<string, IntelDossier>;
  battleReports: BattleReport[];
  targetCooldowns: Record<string, number>;
  totalBattlesWon: number;
  totalBattlesLost: number;
  totalLooted: number;
  troopsLostTotal: number;
  lastArmyRaidCheck: number;
  offlineArmyReport: OfflineArmyReport | null;

  /**
   * New-player shield. `false` until the player's own attack breaks it —
   * PERMANENTLY, even if the 72h window (anchored on `gameStartTime`) hasn't
   * elapsed yet. Deliberately outside the prestige reset list: it is tied to
   * account age, not run count, exactly like `gameStartTime` itself.
   */
  armyShieldBroken: boolean;

  /**
   * One-time welcome banner on first Army visit. The onboarding tutorial
   * (CoachmarkOverlay) ends at step 9 previewing Crime unlocking at Lv 10 —
   * it never mentions Army or Legal at all, so a Lv 15 player landed on a
   * 4-section hub (Barracks/Hospital/War Room/Research) plus Heroes with zero
   * introduction. Deliberately a plain persisted flag rather than another
   * CoachmarkOverlay step: that engine spotlights elements INSIDE a tutorial
   * sequence assumed to run once at game start, not a level-gated tab that
   * may be opened for the first time hours or days later.
   */
  armyIntroSeen: boolean;

  // ── Facilities & research ────────────────────────────────────────────────
  barracksLevel: number;
  hospitalLevel: number;
  /** City wall level, 0 = none (data/cityWall.ts). */
  wallLevel: number;
  troopTiers: TroopTiers;
  /** Wilderness tiles held (data/wilderness.ts): id → when it was taken. */
  wildTiles: Record<string, WildHolding>;
  worldArmy: WorldArmyStats;
  setWorldArmy: (next: WorldArmyStats | null) => void;
  /** Queued facility upgrades — buildings cost real time now, like everything else. */
  activeBarracksUpgrade: ActiveFacilityUpgrade | null;
  activeHospitalUpgrade: ActiveFacilityUpgrade | null;
  militaryResearchLevels: Record<string, number>;
  activeMilitaryResearch: ActiveMilitaryResearch | null;
  armyPresets: Record<string, ArmyComposition>;
  armyDefensePosture: DefensePosture;
  armyCampaignWins: Record<string, number>;
  setArmyDefensePosture: (posture: DefensePosture) => boolean;
  saveArmyPreset: (name: string, army: ArmyComposition) => void;
  deleteArmyPreset: (name: string) => void;

  // Memoised in derived.ts — these walk the full property/fleet/troop catalogs.
  suppliesPerSec: () => number;
  armyResourceRates: () => Record<ArmyResource, number>;
  armyUpkeepPerSec: () => number;
  armyPower: () => number;

  // Cheap, computed from facility tier + research — not memoised
  /** Max troops in a SINGLE training batch — never a cap on the roster. */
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
  /** Whether an incoming NPC raid is currently suppressed by the shield. */
  isShielded: () => boolean;
  /** Epoch ms the shield lapses, or null if permanently broken. Pushed to
   *  Supabase so OTHER players' clients can exclude this account as a ghost
   *  target while it's up — see useCloudSync.ts. */
  shieldUntil: () => number | null;

  trainTroops: (classId: TroopClassId, count: number) => boolean;
  cancelTraining: (index: number) => boolean;
  dismissTroops: (classId: TroopClassId, count: number) => boolean;
  launchAttack: (targetId: string, kind: 'npc' | 'ghost' | 'wild', army: ArmyComposition, ghost?: GhostSource, stance?: AttackStance) => boolean;
  recallMarch: (targetId: string) => boolean;
  /** Give up a held wilderness tile (frees a slot for another). */
  abandonWildTile: (tileId: string) => boolean;
  healTroops: (classId: CombatClassId, count: number) => boolean;
  healAllWounded: () => boolean;
  launchSpyMission: (targetId: string, spies: number, kind: 'npc' | 'ghost', ghost?: GhostSource) => boolean;
  /** Starts a queued upgrade — money is paid up front, the level lands when the tick sees it's due. */
  upgradeBarracks: () => boolean;
  buildWall: () => boolean;
  promoteTroopClass: (classId: CombatClassId) => boolean;
  releaseTroopsForWorld: (classId: TroopClassId, count: number) => boolean;
  restoreTroopsFromWorld: (classId: TroopClassId, count: number) => void;
  upgradeHospital: () => boolean;
  /** No refund, matching cancelMilitaryResearch — the money and the time are both gone. */
  cancelBarracksUpgrade: () => boolean;
  cancelHospitalUpgrade: () => boolean;
  startMilitaryResearch: (id: string) => boolean;
  rushMilitaryResearch: () => boolean;
  cancelMilitaryResearch: () => boolean;

  rushBarracksUpgrade: () => boolean;
  rushHospitalUpgrade: () => boolean;

  tickArmy: () => void;
  _resolveArmyAt: (now: number, resolveRaid: boolean) => void;
  processOfflineArmy: (gapSeconds: number) => void;
  clearOfflineArmyReport: () => void;
  markReportsRead: () => void;
  dismissArmyIntro: () => void;
}

// ── Helpers ─────────────────────────────────────────────────────────────────
const emptyTroops = (): Record<TroopClassId, number> =>
  ({ infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 });

const emptyHospital = (): Record<CombatClassId, number> =>
  ({ infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 });

function makeReportId(): string {
  return `br_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Combat-class subset of the troop pool, as an ArmyComposition. */
function combatOnly(troops: Record<TroopClassId, number>): ArmyComposition {
  const out = emptyComposition();
  for (const id of COMBAT_CLASSES) out[id] = troops[id] ?? 0;
  return out;
}

/**
 * Treatment is priced PER CLASS, off that class's own training cost — a Warden
 * is worth more to save than an Enforcer, and a flat per-head rate made saving
 * cheap units strictly better value than saving expensive ones. Both now live
 * in facilities.ts beside the tier curves; these are thin re-exports so call
 * sites don't need to know which file the arithmetic lives in.
 */
export const healingCost = treatmentCost;
export const healingDurationSec = treatmentDurationSec;

/** A march can be turned round only while it is still on its way out. */
export function canRecallMarch(march: Pick<ActiveMarch, 'startedAt' | 'returnsAt' | 'recalled'>, now: number): boolean {
  if (march.recalled || !march.startedAt) return false;
  return now < march.startedAt + (march.returnsAt - march.startedAt) / 2;
}

export function marchSupplyCost(army: ArmyComposition): number {
  return Math.ceil(compositionTotal(army) * MARCH_SUPPLY_COST_PER_UNIT);
}

export const createArmySlice: StateCreator<GameState, [], [], ArmySlice> = (set, get) => ({
  troops: emptyTroops(),
  trainingQueue: [],
  supplies: 0,
  materials: RESOURCE_START,
  fuel: RESOURCE_START,
  lastSupplyTick: Date.now(),
  hospital: emptyHospital(),
  activeHealing: [],
  activeMarch: null,
  additionalMarches: [],
  spyMissions: [],
  intelDossiers: {},
  battleReports: [],
  targetCooldowns: {},
  totalBattlesWon: 0,
  totalBattlesLost: 0,
  totalLooted: 0,
  troopsLostTotal: 0,
  lastArmyRaidCheck: Date.now(),
  offlineArmyReport: null,
  armyShieldBroken: false,
  armyIntroSeen: false,
  armyPresets: {},
  armyDefensePosture: 'balanced',
  armyCampaignWins: {},
  setArmyDefensePosture: posture => {
    if (!Object.prototype.hasOwnProperty.call(DEFENSE_POSTURES, posture)) return false;
    set({ armyDefensePosture: posture });
    return true;
  },
  saveArmyPreset: (name, army) => {
    const key = name.trim().slice(0, 32);
    if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') return;
    if (COMBAT_CLASSES.some(id => !Number.isSafeInteger(army[id]) || army[id] < 0)) return;
    if (!Object.prototype.hasOwnProperty.call(get().armyPresets, key) && Object.keys(get().armyPresets).length >= 12) return;
    set(s => ({ armyPresets: { ...s.armyPresets, [key]: { ...army } } }));
  },
  deleteArmyPreset: (name: string) => set(s => { const next = { ...(s.armyPresets ?? {}) }; delete next[name]; return { armyPresets: next }; }),

  barracksLevel: 1,
  hospitalLevel: 1,
  wallLevel: 0,
  troopTiers: {},
  wildTiles: {},
  worldArmy: { ...EMPTY_WORLD_ARMY },
  setWorldArmy: (next) => {
    const prev = get().worldArmy ?? EMPTY_WORLD_ARMY, merged = mergeWorldArmy(prev, next);
    if (merged !== prev) set({ worldArmy: merged });
  },
  activeBarracksUpgrade: null,
  activeHospitalUpgrade: null,
  militaryResearchLevels: {},
  activeMilitaryResearch: null,

  suppliesPerSec:   () => _suppliesPerSecCached(get()),
  armyResourceRates: () => armyResourceRatesAt(get()),
  armyUpkeepPerSec: () => _armyUpkeepPerSecCached(get()),
  armyPower:        () => _armyPowerCached(get()),

  // ── Capacities ────────────────────────────────────────────────────────────
  // Facility tier sets the structural floor; research either adds on top of it
  // (most targets) or, for the batch cap specifically, OVERRIDES it if higher
  // (see effectiveMaxBatch's own doc — Mass Training Doctrine is a ceiling
  // override, not a stacking bonus).
  maxBatchSize: () => {
    const s = get();
    return effectiveMaxBatch(barracksAt(s.barracksLevel).maxBatchSize, s.militaryResearchLevels);
  },

  hospitalCapacity: () => {
    const s = get();
    return Math.floor(
      hospitalAt(s.hospitalLevel).bedCapacity
      + researchTargetTotal(s.militaryResearchLevels, 'reviveCapacity'),
    );
  },

  suppliesCap: () => {
    const s = get();
    return stockpileCap(barracksAt(s.barracksLevel).supplyCap, s.hqLevel ?? 1,
      researchTargetTotal(s.militaryResearchLevels, 'supplies'));
  },

  queueSlots: () => barracksAt(get().barracksLevel).queueSlots,

  /** Combined barracks tier + Accelerated Training. Lower = faster. */
  trainSpeedMult: () => {
    const s = get();
    const fromResearch = researchTargetTotal(s.militaryResearchLevels, 'trainSpeed');
    return Math.max(0.15, barracksAt(s.barracksLevel).trainTimeMult * (1 - Math.min(0.8, fromResearch)) * controlBenefits(s.controlSites, Date.now()).training);
  },

  /** Hospital tier, research, control sites and stocked biolab. Lower = faster. */
  healSpeedMult: () => {
    const s = get();
    const fromResearch = researchTargetTotal(s.militaryResearchLevels, 'reviveSpeed');
    const industrySpeed = Math.max(0, s.getDomesticIndustryBuffs().healBonus);
    return Math.max(0.15, hospitalAt(s.hospitalLevel).recoverTimeMult * (1 - Math.min(0.8, fromResearch)) * controlBenefits(s.controlSites, Date.now()).healing / (1 + industrySpeed));
  },

  isTroopUnlocked: (classId) => unlockedTroops(get().barracksLevel).includes(classId),

  troopsInBarracks: () => {
    const s = get();
    return TROOP_CATALOG.reduce((sum, def) => sum + (s.troops[def.id] ?? 0), 0);
  },

  /** Troops actually at home — the ones defending if a raid lands right now. */
  garrison: () => {
    const s = get();
    return combatOnly(s.troops);
  },

  isShielded: () => {
    const s = get();
    return isShielded_(s.gameStartTime, s.armyShieldBroken, Date.now());
  },

  shieldUntil: () => {
    const s = get();
    return shieldUntil_(s.gameStartTime, s.armyShieldBroken);
  },

  ownSideMods: (defending) => {
    const s = get();
    const lv = s.militaryResearchLevels;
    // Active heroes' Attack/Defense/Health stats convert to the same kind of
    // additive percentage bonus military research produces, and stack with it
    // — see heroAttackBonus/heroDefenseBonus/heroHealthBonus in heroes.ts.
    const mods = {
      attackMult:  1 + researchTargetTotal(lv, 'attack')  + s.heroAttackBonus() + s.getDomesticIndustryBuffs().armyAttackBonus,
      healthMult:  1 + researchTargetTotal(lv, 'health')  + s.heroHealthBonus(),
      // Fortification (and hero Defense) help everywhere, but the garrison
      // bonus only applies at home.
      defenseMult: 1 + (researchTargetTotal(lv, 'defense') + s.heroDefenseBonus()) * (defending ? 1.5 : 1)
        + (defending ? wallDefenseBonus(s.wallLevel ?? 0) : 0),
      // No research targets SPD — it stays a pure class stat, so initiative and
      // evasion can't be bought. Forced March acts on march time, not on this.
      speedMult:   1,
      rangeMult:   1 + researchTargetTotal(lv, 'range'),
      classMult:   tierClassMult(s.troopTiers),
    };
    return defending ? defensePostureMods(mods, s.armyDefensePosture) : mods;
  },

  // ── Training ──────────────────────────────────────────────────────────────
  trainTroops: (classId, count) => {
    const s = get();
    const def = TROOP_BY_ID[classId];
    if (!def || !Number.isSafeInteger(count) || count <= 0) return false;
    if (!s.isTroopUnlocked(classId)) return false;
    // Every concurrent batch needs its own slot — that's what the barracks tier buys.
    if (s.trainingQueue.length >= s.queueSlots()) return false;

    // The cap applies to THIS batch alone, independent of anything else queued
    // or already in the roster — there is no total-army limit. Run more
    // batches (more queue slots, or the same slot again once it frees) to
    // keep growing beyond whatever a single batch can hold.
    if (count > s.maxBatchSize()) return false;

    const costMult = trainCostMultFor(s.troopTiers, classId);
    const cost = trainingCost(classId, count, costMult);
    if (s.money.lt(cost.money)) return false;
    if (s.supplies < cost.supplies) return false;
    if ((s.materials ?? 0) < cost.materials || (s.fuel ?? 0) < cost.fuel) return false;

    const durationSec = trainingDurationSec(classId, count, s.trainSpeedMult());
    set(st => ({
      money: st.money.subtract(cost.money),
      supplies: st.supplies - cost.supplies,
      materials: (st.materials ?? 0) - cost.materials,
      fuel: (st.fuel ?? 0) - cost.fuel,
      trainingQueue: [
        ...st.trainingQueue,
        { classId, count, startedAt: Date.now(), completesAt: Date.now() + durationSec * 1000, costMult },
      ],
    }));
    get()._logTx('army_train', `Training ${count}× ${def.name}`, -cost.money);
    return true;
  },

  /** Refunds half the money and all remaining supplies — cancelling isn't free. */
  cancelTraining: (index) => {
    if (!Number.isSafeInteger(index) || index < 0) return false;
    const s = get();
    const batch = s.trainingQueue[index];
    if (!batch || batch.completesAt <= Date.now()) return false;
    const cost = trainingCost(batch.classId, batch.count, batch.costMult ?? 1);
    set(st => ({
      money: st.money.add(Math.floor(cost.money * 0.5)),
      supplies: Math.min(st.suppliesCap(), st.supplies + cost.supplies),
      materials: Math.min(Math.max(st.suppliesCap(), st.materials ?? 0), (st.materials ?? 0) + cost.materials),
      fuel: Math.min(Math.max(st.suppliesCap(), st.fuel ?? 0), (st.fuel ?? 0) + cost.fuel),
      trainingQueue: st.trainingQueue.filter((_, i) => i !== index),
    }));
    return true;
  },

  dismissTroops: (classId, count) => {
    if (!TROOP_BY_ID[classId] || !Number.isSafeInteger(count) || count <= 0) return false;
    const s = get();
    const have = s.troops[classId] ?? 0;
    const n = Math.min(have, Math.max(0, Math.floor(count)));
    if (n <= 0) return false;
    set(st => ({ troops: { ...st.troops, [classId]: (st.troops[classId] ?? 0) - n } }));
    return true;
  },

  // ── Attacking ─────────────────────────────────────────────────────────────
  launchAttack: (targetId, kind, army, ghost, stance = 'balanced') => {
    if (!Object.prototype.hasOwnProperty.call(ATTACK_STANCES, stance) || (kind !== 'npc' && kind !== 'ghost' && kind !== 'wild')) return false;
    const s = get();
    const marches = [s.activeMarch, ...s.additionalMarches].filter((m): m is ActiveMarch => m !== null);
    if (marches.length >= 3 || marches.some(m => m.targetId === targetId)) return false;
    if ((s.targetCooldowns[targetId] ?? 0) > Date.now()) return false;

    // A malformed composition must never mint troops through subtraction.
    for (const id of COMBAT_CLASSES) {
      const count = army[id];
      if (!Number.isSafeInteger(count) || count < 0 || count > (s.troops[id] ?? 0)) return false;
    }
    const total = compositionTotal(army);
    if (total <= 0) return false;

    const supplyCost = marchSupplyCost(army);

    let targetName: string;
    let lootPool: number;
    let marchSec: number;
    let enemyArmy: ArmyComposition;

    if (kind === 'wild') {
      const tile = WILD_BY_ID[targetId];
      if (!tile || wildAttackBlocker(tile, sanitizeWildTiles(s.wildTiles), s.hqLevel ?? 1, marches.filter(m => m.targetKind === 'wild').length)) return false;
      targetName = `${tile.name} · Lv ${tile.level}`;
      lootPool = 0;
      marchSec = tile.marchSec;
      enemyArmy = tile.army;
    } else if (kind === 'npc') {
      const def = WARLORD_BY_ID[targetId];
      if (!def) return false;
      if (campaignLock(def, s.barracksLevel, s.armyCampaignWins)) return false;
      if (def.campaign?.intelRequired && !(s.intelDossiers[targetId]?.expiresAt > Date.now())) return false;
      targetName = def.name;
      lootPool = warlordLootPool(def, toNumberSafe(s.totalEarned));
      marchSec = def.marchSec;
      enemyArmy = def.army;
    } else {
      if (!ghost) return false;
      const g = deriveGhostArmy(ghost);
      targetName = g.username;
      lootPool = g.lootPool;
      marchSec = g.marchSec;
      enemyArmy = g.army;
    }

    // Forced March shortens the round trip. Its curve is asymptotic (capped at
    // 0.45), so this can never reach zero and no extra clamp is needed here.
    const speedBonus = 1 - researchTargetTotal(s.militaryResearchLevels, 'marchSpeed');
    const startedAt = Date.now();
    const returnsAt = startedAt + Math.round(marchSec * 2 * speedBonus * ATTACK_STANCES[stance].travel * 1000);

    const remaining = { ...s.troops };
    for (const id of COMBAT_CLASSES) remaining[id] = (remaining[id] ?? 0) - (army[id] ?? 0);

    const march: ActiveMarch = { targetId, targetName, targetKind: kind, army: { ...army }, returnsAt, lootPool,
      enemyArmy: { ...enemyArmy }, attackMods: attackStanceMods(s.ownSideMods(false), stance),
      enemyMods: { ...(kind === 'npc' ? WARLORD_BY_ID[targetId].enemyMods ?? NO_MODS : NO_MODS) },
      stance, startedAt, commanders: [...s.activeHeroIds], paidSupplies: supplyCost };
    set(st => ({
      troops: remaining,
      activeMarch: st.activeMarch ?? march,
      additionalMarches: st.activeMarch ? [...st.additionalMarches, march] : st.additionalMarches,
      // Launching an attack of your own breaks the new-player shield
      // permanently — immunity while raiding freely would turn the grace
      // window into risk-free farming instead of "still learning the game".
      // Espionage does NOT break it: it's a separate, non-combat action that
      // never risks the player's own garrison or loots anyone.
      armyShieldBroken: true,
    }));
    return true;
  },

  // ── Espionage ─────────────────────────────────────────────────────────────
  abandonWildTile: (tileId) => {
    const held = get().wildTiles ?? {};
    if (!held[tileId]) return false;
    const next = { ...held }; delete next[tileId];
    set({ wildTiles: next });
    return true;
  },
  recallMarch: (targetId) => {
    const s = get(), now = Date.now();
    const marches = [s.activeMarch, ...s.additionalMarches].filter((m): m is ActiveMarch => m !== null);
    const march = marches.find(m => m.targetId === targetId);
    if (!march || march.recalled || !canRecallMarch(march, now)) return false;
    const spent = now - (march.startedAt ?? now);
    const turned: ActiveMarch = { ...march, recalled: true, returnsAt: now + Math.max(1000, spent) };
    const next = marches.map(m => m === march ? turned : m);
    set({ activeMarch: next[0] ?? null, additionalMarches: next.slice(1) });
    return true;
  },
  launchSpyMission: (targetId, spies, kind, ghost) => {
    const s = get();
    if ((kind !== 'npc' && kind !== 'ghost') || s.spyMissions.length >= 3) return false;
    if (!Number.isSafeInteger(spies) || spies <= 0 || spies > (s.troops.spy ?? 0)) return false;
    const n = spies;
    if (s.spyMissions.some(m => m.targetId === targetId)) return false;

    const influenceCost = n * SPY_INFLUENCE_PER_UNIT;
    if (s.influence < influenceCost) return false;

    let targetName: string;
    if (kind === 'npc') {
      const def = WARLORD_BY_ID[targetId];
      if (!def) return false;
      if (campaignLock(def, s.barracksLevel, s.armyCampaignWins)) return false;
      targetName = def.name;
    } else {
      if (!ghost) return false;
      targetName = ghost.username;
    }

    set(st => ({
      troops: { ...st.troops, spy: (st.troops.spy ?? 0) - n },
      influence: st.influence - influenceCost,
      spyMissions: [
        ...st.spyMissions,
        {
          targetId, targetName, spies: n, returnsAt: Date.now() + SPY_MISSION_SEC * 1000,
          ghost: kind === 'ghost' ? ghost : undefined,
          tradecraft: s.militaryResearchLevels.spy_tradecraft ?? 0,
        },
      ],
    }));
    return true;
  },

  // ── Hospital ──────────────────────────────────────────────────────────────
  healTroops: (classId, count) => {
    if (!COMBAT_CLASSES.includes(classId) || !Number.isSafeInteger(count) || count <= 0) return false;
    const s = get();
    const wounded = s.hospital[classId] ?? 0;
    if (count > wounded) return false;
    const n = count;
    if (n <= 0) return false;

    const cost = treatmentCost(classId, n);
    if (s.money.lt(cost.money) || s.supplies < cost.supplies) return false;

    const durationSec = treatmentDurationSec(classId, n, s.healSpeedMult());

    set(st => ({
      money: st.money.subtract(cost.money),
      supplies: st.supplies - cost.supplies,
      hospital: { ...st.hospital, [classId]: (st.hospital[classId] ?? 0) - n },
      activeHealing: [
        ...st.activeHealing,
        { classId, count: n, startedAt: Date.now(), readyAt: Date.now() + durationSec * 1000 },
      ],
    }));
    get()._logTx('army_heal', `Treating ${n}× ${TROOP_BY_ID[classId].name}`, -cost.money);
    return true;
  },

  healAllWounded: () => {
    const s = get();
    const now = Date.now();
    const batches: HealingBatch[] = [];
    let money = 0;
    let supplies = 0;
    for (const classId of COMBAT_CLASSES) {
      const count = s.hospital[classId] ?? 0;
      if (count <= 0) continue;
      const cost = treatmentCost(classId, count);
      money += cost.money;
      supplies += cost.supplies;
      batches.push({ classId, count, startedAt: now,
        readyAt: now + treatmentDurationSec(classId, count, s.healSpeedMult()) * 1000 });
    }
    if (!batches.length || s.money.lt(money) || s.supplies < supplies) return false;
    set({ money: s.money.subtract(money), supplies: s.supplies - supplies,
      hospital: emptyComposition(), activeHealing: [...s.activeHealing, ...batches] });
    get()._logTx('army_heal', `Treating all ${batches.reduce((sum, batch) => sum + batch.count, 0)} wounded`, -money);
    return true;
  },

  // ── Facility upgrades ─────────────────────────────────────────────────────
  // Money AND real time, exactly like training/healing/research — there is no
  // instant-and-free axis of army progression any more. Money is paid up
  // front when the upgrade is QUEUED; the level itself lands when tickArmy
  // sees `completesAt` has passed.
  buildWall: () => {
    const s = get();
    // The wall is a city building: a level takes real time on a builder (data/cityBuilder.ts).
    if (buildFor(s.cityBuilds, 'wall') || builderIssue(s.cityBuilds, s.hqLevel ?? 1, Date.now())) return false;
    const verdict = canBuildWall(s.wallLevel ?? 0, s.hqLevel ?? 1, toNumberSafe(s.money));
    if (!verdict.ok) return false;
    const to = verdict.to, now = Date.now();
    set(st => ({ money: st.money.subtract(to.cost), cityBuilds: [...(st.cityBuilds ?? []),
      { id: cityBuildId(now), kind: 'wall' as const, building: 'wall' as const, toLevel: to.level, startedAt: now, endsAt: now + wallBuildSeconds(to.level) * 1000, cost: to.cost }] }));
    get()._logTx('barracks', `City wall → level ${to.level}`, -to.cost);
    return true;
  },

  releaseTroopsForWorld: (classId, count) => {
    const n = Math.floor(count);
    if (!Number.isSafeInteger(n) || n <= 0 || !worldUnitForHome(classId)) return false;
    const held = get().troops[classId] ?? 0;
    if (held < n) return false;
    set(st => ({ troops: { ...st.troops, [classId]: (st.troops[classId] ?? 0) - n } }));
    return true;
  },

  restoreTroopsFromWorld: (classId, count) => {
    const n = Math.floor(count);
    if (!Number.isSafeInteger(n) || n <= 0 || !worldUnitForHome(classId)) return;
    set(st => ({ troops: { ...st.troops, [classId]: (st.troops[classId] ?? 0) + n } }));
  },

  promoteTroopClass: (classId) => {
    const s = get();
    if (!COMBAT_CLASSES.includes(classId)) return false;
    const current = tierOf(s.troopTiers, classId);
    const verdict = canPromote(current, {
      hqLevel: s.hqLevel ?? 1, cash: toNumberSafe(s.money), materials: s.materials ?? 0, fuel: s.fuel ?? 0,
      classUnlocked: s.isTroopUnlocked(classId),
    });
    if (!verdict.ok) return false;
    const q = verdict.quote;
    set(st => ({
      money: st.money.subtract(q.money),
      materials: (st.materials ?? 0) - q.materials,
      fuel: (st.fuel ?? 0) - q.fuel,
      troopTiers: { ...sanitizeTroopTiers(st.troopTiers), [classId]: q.to },
    }));
    get()._logTx('army_train', `${TROOP_BY_ID[classId].name} → T${q.to}`, -q.money);
    return true;
  },

  upgradeBarracks: () => {
    const s = get();
    if (s.activeBarracksUpgrade) return false;          // one upgrade at a time
    const next = nextBarracks(s.barracksLevel);
    if (!next) return false;
    if (s.money.lt(next.upgradeCost)) return false;
    set(st => ({
      money: st.money.subtract(next.upgradeCost),
      activeBarracksUpgrade: { toLevel: st.barracksLevel + 1, completesAt: Date.now() + next.upgradeSec * 1000 },
    }));
    get()._logTx('barracks', `Barracks → ${next.name} (queued)`, -next.upgradeCost);
    return true;
  },

  rushBarracksUpgrade: () => {
    const s = get();
    if (!s.activeBarracksUpgrade) return false;
    const next = nextBarracks(s.barracksLevel);
    if (!next) return false;
    const rushCost = next.upgradeCost * 3;
    if (s.money.lt(rushCost)) return false;
    const now = Date.now();
    const remaining = s.activeBarracksUpgrade.completesAt - now;
    if (remaining <= 0) return false;
    set(st => ({
      money: st.money.subtract(rushCost),
      activeBarracksUpgrade: { ...st.activeBarracksUpgrade!, completesAt: now + remaining / 2 },
    }));
    return true;
  },

  cancelBarracksUpgrade: () => {
    if (!get().activeBarracksUpgrade) return false;
    set({ activeBarracksUpgrade: null });
    return true;
  },

  upgradeHospital: () => {
    const s = get();
    if (s.activeHospitalUpgrade) return false;
    const next = nextHospital(s.hospitalLevel);
    if (!next) return false;
    if (s.money.lt(next.upgradeCost)) return false;
    set(st => ({
      money: st.money.subtract(next.upgradeCost),
      activeHospitalUpgrade: { toLevel: st.hospitalLevel + 1, completesAt: Date.now() + next.upgradeSec * 1000 },
    }));
    get()._logTx('hospital', `Hospital → ${next.name} (queued)`, -next.upgradeCost);
    return true;
  },

  rushHospitalUpgrade: () => {
    const s = get();
    if (!s.activeHospitalUpgrade) return false;
    const next = nextHospital(s.hospitalLevel);
    if (!next) return false;
    const rushCost = next.upgradeCost * 3;
    if (s.money.lt(rushCost)) return false;
    const now = Date.now();
    const remaining = s.activeHospitalUpgrade.completesAt - now;
    if (remaining <= 0) return false;
    set(st => ({
      money: st.money.subtract(rushCost),
      activeHospitalUpgrade: { ...st.activeHospitalUpgrade!, completesAt: now + remaining / 2 },
    }));
    return true;
  },

  cancelHospitalUpgrade: () => {
    if (!get().activeHospitalUpgrade) return false;
    set({ activeHospitalUpgrade: null });
    return true;
  },

  // ── Military research ─────────────────────────────────────────────────────
  // Costs money AND real time, and only one project runs at a time. That
  // scarcity is the point — it forces a choice between combat, logistics and
  // medical instead of letting the player buy the whole tree in one pass.
  startMilitaryResearch: (id) => {
    const s = get();
    const def = RESEARCH_BY_ID[id];
    if (!def) return false;
    if (s.activeMilitaryResearch) return false;         // lab is busy

    // Branch gates keep the buildings interlocked: you cannot research medical
    // doctrine before you have a barracks capable of fielding the casualties.
    if (s.barracksLevel < BRANCH_GATE[def.branch]) return false;

    const level = s.militaryResearchLevels[id] ?? 0;
    // Most nodes are infinite; a 'table' node like Mass Training Doctrine has
    // a real ceiling (table.length − 1) — nothing to compute past its last entry.
    if (def.maxLevel !== undefined && level >= def.maxLevel) return false;

    const cost = researchCost(def, level);
    const supplyCost = researchSupplies(def, level);
    if (s.money.lt(cost)) return false;
    if (s.supplies < supplyCost) return false;

    const durationSec = researchDuration(def, level);
    set(st => ({
      money: st.money.subtract(cost),
      supplies: st.supplies - supplyCost,
      activeMilitaryResearch: {
        id, level: level + 1, completesAt: Date.now() + durationSec * 1000,
      },
    }));
    get()._logTx('research', `Research → ${def.name} Lv ${level + 1} (queued)`, -cost);
    return true;
  },

  rushMilitaryResearch: () => {
    const s = get();
    if (!s.activeMilitaryResearch) return false;
    const def = RESEARCH_BY_ID[s.activeMilitaryResearch.id];
    if (!def) return false;
    const level = s.activeMilitaryResearch.level - 1;
    const cost = researchCost(def, level);
    const rushCost = cost * 3;
    if (s.money.lt(rushCost)) return false;
    const now = Date.now();
    const remaining = s.activeMilitaryResearch.completesAt - now;
    if (remaining <= 0) return false;
    set(st => ({
      money: st.money.subtract(rushCost),
      activeMilitaryResearch: { ...st.activeMilitaryResearch!, completesAt: now + remaining / 2 },
    }));
    return true;
  },

  /** Aborts the running project. The money is gone — matches HQ research. */
  cancelMilitaryResearch: () => {
    if (!get().activeMilitaryResearch) return false;
    set({ activeMilitaryResearch: null });
    return true;
  },

  // ── Tick ──────────────────────────────────────────────────────────────────
  tickArmy: () => {
    const s = get();
    const now = Date.now();
    const start = Math.max(Math.min(s.lastSupplyTick, now), now - ARMY_TICK_CAP_SEC * 1000);
    const depot = s.controlSites.civic_quarter;
    const depletion = depot && depot.stock > 0
      ? depot.settledAt + depot.stock / siteDrainPerMinute(depot) * 60_000 : null;
    const due = [...s.trainingQueue.map(batch => batch.completesAt),
      ...s.activeHealing.map(batch => batch.readyAt),
      ...[s.activeMarch, ...s.additionalMarches].flatMap(march => march ? [march.returnsAt] : []),
      ...s.spyMissions.map(mission => mission.returnsAt),
      ...(depletion !== null && depletion > start ? [depletion] : []),
      ...[s.activeMilitaryResearch, s.activeBarracksUpgrade, s.activeHospitalUpgrade]
        .flatMap(project => project ? [project.completesAt] : [])]
      .filter(time => Number.isFinite(time) && time <= now);
    // Resolve rates before each discrete event, then commit that event. Upgrades
    // cannot improve the past, and new recruits pay upkeep only after graduation.
    const boundaries = [...new Set(due.map(time => Math.max(start, time)))].sort((a, b) => a - b);
    if (boundaries.length && s.lastSupplyTick < start) set({ lastSupplyTick: start });
    for (const boundary of boundaries) {
      if (get().lastSupplyTick < boundary) get()._resolveArmyAt(boundary - 0.001, false);
      get()._resolveArmyAt(boundary, false);
    }
    get()._resolveArmyAt(now, true);
  },

  _resolveArmyAt: (now, resolveRaid) => {
    const s = get();

    const updates: Partial<GameState> = {};
    let troops = { ...s.troops };
    let hospital = { ...s.hospital };
    let supplies = s.supplies;
    let moneyDelta = 0;
    let grossLoot = 0;
    let dirtyDelta = 0;
    let deserted = 0;
    let troopsChanged = false;
    let hospitalChanged = false;
    const newReports: BattleReport[] = [];

    // ── 0. Research and facility upgrades first ─────────────────────────────
    //
    // Order matters and is load-bearing. If a project finishes inside the same
    // window as a training batch, the batch must only get the faster rate for
    // the part of the window AFTER completion — resolving research last would
    // retroactively speed up work that already happened. Research and facility
    // levels are therefore step 0, before anything below reads them.
    //
    // ⚠️ This only actually helps for values computed from the LOCAL
    // `researchLevels`/`barracksLevel`/`hospitalLevel` variables below, not for
    // anything read via a store selector (`s.hospitalCapacity()` etc.) — a
    // selector calls `get()` internally, which still returns the state from
    // BEFORE this tick's `set(updates)` runs at the very end. That's why bed
    // capacity is computed inline here from the local `hospitalLevel` instead
    // of calling `s.hospitalCapacity()`.
    if (s.activeMilitaryResearch && now >= s.activeMilitaryResearch.completesAt) {
      const { id, level } = s.activeMilitaryResearch;
      updates.militaryResearchLevels = { ...s.militaryResearchLevels, [id]: level };
      updates.activeMilitaryResearch = null;
    }
    const researchLevels = updates.militaryResearchLevels ?? s.militaryResearchLevels;

    let barracksLevel = s.barracksLevel;
    if (s.activeBarracksUpgrade && now >= s.activeBarracksUpgrade.completesAt) {
      barracksLevel = s.activeBarracksUpgrade.toLevel;
      updates.barracksLevel = barracksLevel;
      updates.activeBarracksUpgrade = null;
    }
    let hospitalLevel = s.hospitalLevel;
    if (s.activeHospitalUpgrade && now >= s.activeHospitalUpgrade.completesAt) {
      hospitalLevel = s.activeHospitalUpgrade.toLevel;
      updates.hospitalLevel = hospitalLevel;
      updates.activeHospitalUpgrade = null;
    }

    /**
     * Beds free RIGHT NOW, recomputed at each admission rather than captured
     * once. A single tick can land a march and an incoming raid together; if
     * both read the same stale figure they'd each fill the last bed. Computed
     * from the LOCAL hospitalLevel/researchLevels (not the hospitalCapacity()
     * selector) so a hospital upgrade completing this very tick is reflected
     * immediately rather than one tick late.
     */
    const bedCap = Math.floor(
      hospitalAt(hospitalLevel).bedCapacity + researchTargetTotal(researchLevels, 'reviveCapacity'),
    );
    const freeBeds = () =>
      Math.max(0, bedCap - COMBAT_CLASSES.reduce((sum, id) => sum + (hospital[id] ?? 0), 0)
        - stillHealing.reduce((sum, batch) => sum + batch.count, 0));

    // ── 1. Supplies: production, upkeep, and starvation ────────────────────
    //
    // Closed-form (see data/armyTick.ts) — the same call handles a 1-second
    // tick and a 1-hour foreground catch-up, so there is no separate offline
    // code path that could drift from this one.
    const elapsedSec = elapsedSeconds(s.lastSupplyTick, now, ARMY_TICK_CAP_SEC);
    if (elapsedSec > 0) {
      // suppliesCap uses the LOCAL barracksLevel (not the suppliesCap()
      // selector) for the same reason bedCap does above — a barracks upgrade
      // completing this tick must widen the stockpile immediately.
      const suppliesCapNow = stockpileCap(barracksAt(barracksLevel).supplyCap, s.hqLevel ?? 1,
        researchTargetTotal(researchLevels, 'supplies'));
      const outcome = resolveSupplyWindow({
        troops,
        supplies,
        suppliesCap: suppliesCapNow,
        productionPerSec: suppliesPerSecAt(s, now),
        upkeepMult: 1 - researchTargetTotal(researchLevels, 'upkeep'),
      }, elapsedSec);

      supplies = outcome.supplies;
      const rates = armyResourceRatesAt(s, now);
      const materials = accrue(s.materials ?? 0, rates.materials, elapsedSec, suppliesCapNow);
      const fuel = accrue(s.fuel ?? 0, rates.fuel, elapsedSec, suppliesCapNow);
      if (materials !== s.materials) updates.materials = materials;
      if (fuel !== s.fuel) updates.fuel = fuel;
      if (outcome.deserted > 0) {
        troops = outcome.troops;
        troopsChanged = true;
        deserted += outcome.deserted;
      }
    }
    // Re-anchor unconditionally, even when elapsedSec was 0 — a device clock
    // that jumped backwards must not leave a future anchor sitting in the save
    // that silently swallows the next hour of real play.
    updates.lastSupplyTick = now;

    // ── 2. Training completions ────────────────────────────────────────────
    const stillTraining: TrainingBatch[] = [];
    for (const batch of s.trainingQueue) {
      if (now < batch.completesAt) { stillTraining.push(batch); continue; }
      troops[batch.classId] = (troops[batch.classId] ?? 0) + batch.count;
      troopsChanged = true;
    }
    if (stillTraining.length !== s.trainingQueue.length) updates.trainingQueue = stillTraining;

    // ── 3. Healing completions ─────────────────────────────────────────────
    // Straight back to the roster — there is no bunk capacity to wait on.
    const stillHealing: HealingBatch[] = [];
    for (const batch of s.activeHealing) {
      if (now < batch.readyAt) { stillHealing.push(batch); continue; }
      troops[batch.classId] = (troops[batch.classId] ?? 0) + batch.count;
      troopsChanged = true;
    }
    if (stillHealing.length !== s.activeHealing.length) updates.activeHealing = stillHealing;

    // ── 4. March return ────────────────────────────────────────────────────
    const allMarches = [s.activeMarch, ...s.additionalMarches].filter((m): m is ActiveMarch => m !== null);
    const returningMarches = allMarches.filter(m => now >= m.returnsAt);
    for (const march of returningMarches) {
      if (march.recalled) {
        // Turned round before contact: everyone comes home, nothing is fought or looted.
        for (const id of COMBAT_CLASSES) troops[id] = (troops[id] ?? 0) + (march.army[id] ?? 0);
        troopsChanged = true;
        continue;
      }
      const defenderArmy = march.enemyArmy ?? (march.targetKind === 'npc'
        ? WARLORD_BY_ID[march.targetId]?.army ?? emptyComposition()
        : (s.intelDossiers[march.targetId]?.army ?? emptyComposition()));

      // Seeded from the march itself, so this battle resolves identically no
      // matter when the tick that lands it happens to run — and so a stored
      // report can be replayed to the same outcome.
      const battleId = `atk:${march.targetId}:${march.returnsAt}`;
      const result = resolveBattle(
        march.army, march.attackMods ?? s.ownSideMods(false), defenderArmy, march.enemyMods ?? NO_MODS, rngForBattle(battleId),
      );
      const victory = result.outcome === 'attacker_win';
      const loot = victory
          ? Math.floor(Math.min(march.lootPool * result.marginOfVictory, result.lootCapacity))
          : 0;
          
        if (victory) {
          // Heroes gain XP
          const activeHeroes = march.commanders ?? s.activeHeroIds;
          if (activeHeroes && activeHeroes.length > 0) {
            updates.heroXp = { ...(updates.heroXp ?? s.heroXp) };
            for (const hid of activeHeroes) {
              updates.heroXp[hid] = (updates.heroXp[hid] ?? 0) + Math.floor(10 + result.marginOfVictory * 50);
            }
          }
        }

      // Survivors come home; the fallen face the survive → find-a-bed → bleed-out
      // sequence in admitCasualties().
      for (const id of COMBAT_CLASSES) {
        troops[id] = (troops[id] ?? 0) + result.attackerSurvivors[id];
      }
      const admission = admitCasualties({
        losses: result.attackerLosses,
        hospitalLevel,
        triageBonus: researchTargetTotal(researchLevels, 'survival'),
        evacChance: researchTargetTotal(researchLevels, 'evacChance'),
        freeBeds: freeBeds(),
      }, rngForBattle(`${battleId}:med`));

      let wounded = 0;
      for (const id of COMBAT_CLASSES) {
        const hurt = admission.wounded[id];
        if (hurt > 0) { hospital[id] = (hospital[id] ?? 0) + hurt; wounded += hurt; hospitalChanged = true; }
      }
      troopsChanged = true;
      moneyDelta += loot;
      grossLoot += loot;
      const campaign = WARLORD_BY_ID[march.targetId]?.campaign;
      const campaignWins = updates.armyCampaignWins ?? s.armyCampaignWins;
      const firstClear = !!campaign && victory && !(campaignWins[march.targetId] > 0);
      if (campaign && victory) updates.armyCampaignWins = { ...campaignWins,
        [march.targetId]: (campaignWins[march.targetId] ?? 0) + 1 };

      let wildNote = '';
      if (march.targetKind === 'wild' && victory) {
        const tile = WILD_BY_ID[march.targetId];
        const held = sanitizeWildTiles(updates.wildTiles ?? s.wildTiles);
        if (tile && !held[tile.id] && Object.keys(held).length < wildHoldLimit(s.hqLevel ?? 1)) {
          updates.wildTiles = { ...held, [tile.id]: { heldAt: march.returnsAt } };
          wildNote = `Took ${march.targetName}: +${Math.round(wildTileBonus(tile) * 100)}% ${WILD_KINDS[tile.kind].resource} production.`;
        } else if (tile) {
          wildNote = `Beat the garrison at ${march.targetName}, but you already hold every tile your HQ allows.`;
        }
      }

      newReports.push({
        id: makeReportId(), kind: 'attack', t: march.returnsAt, read: false,
        targetName: march.targetName,
        victory, amount: loot,
        ownLosses: result.attackerLosses,
        enemyLosses: result.defenderLosses,
        ownSurvivors: result.attackerSurvivors,
        enemySurvivors: result.defenderSurvivors,
        wounded,
        bledOut: admission.bledOut,
        summary: wildNote || (victory
          ? `Victory at ${march.targetName} — hauled back $${loot.toLocaleString()}.`
          : `Your force was broken at ${march.targetName}.`),
        events: result.rounds.flatMap(r => r.events),
        briefing: { stance: march.stance ?? 'balanced', commanders: march.commanders ?? [],
          supplies: march.paidSupplies ?? 0, ownMods: march.attackMods ?? s.ownSideMods(false),
          enemyMods: march.enemyMods ?? NO_MODS, rounds: result.rounds, firstClear },
      });

      const cooldownSec = march.targetKind === 'npc'
        ? WARLORD_BY_ID[march.targetId]?.cooldownSec ?? 1800
        : march.targetKind === 'wild' ? (victory ? 0 : WILD_COOLDOWN_SEC) : 2700;

      updates.targetCooldowns = { ...(updates.targetCooldowns ?? s.targetCooldowns), [march.targetId]: march.returnsAt + cooldownSec * 1000 };
      updates.totalBattlesWon  = (updates.totalBattlesWon ?? s.totalBattlesWon) + (victory ? 1 : 0);
      updates.totalBattlesLost = (updates.totalBattlesLost ?? s.totalBattlesLost) + (victory ? 0 : 1);
      updates.totalLooted = (updates.totalLooted ?? s.totalLooted) + loot;
      updates.troopsLostTotal = (updates.troopsLostTotal ?? s.troopsLostTotal) + compositionTotal(result.attackerLosses);
    }
    if (returningMarches.length > 0) {
      const remainingMarches = allMarches.filter(m => now < m.returnsAt);
      updates.activeMarch = remainingMarches[0] ?? null;
      updates.additionalMarches = remainingMarches.slice(1);
    }

    // ── 5. Spy missions ────────────────────────────────────────────────────
    // Ghosts resolve from the GhostSource snapshotted at launch (see the
    // SpyMission.ghost comment) — deriveGhostArmy is deterministic, so this
    // reproduces exactly the army the player saw when they sent the team,
    // even if it resolves hours later or after an app restart.
    const stillSpying: SpyMission[] = [];
    let dossiers = s.intelDossiers;
    for (const mission of s.spyMissions) {
      if (now < mission.returnsAt) { stillSpying.push(mission); continue; }

      const isNpc = !mission.targetId.startsWith('ghost:');
      const npcDef = isNpc ? WARLORD_BY_ID[mission.targetId] : undefined;
      const ghostDef = !isNpc && mission.ghost ? deriveGhostArmy(mission.ghost) : undefined;
      const defSpies = npcDef?.spies ?? ghostDef?.spies ?? 0;
      const tradecraft = mission.tradecraft ?? (s.militaryResearchLevels.spy_tradecraft ?? 0);
      // Seeded on the mission itself — like a march, this makes a mission
      // replayable and immune to resolving differently depending on which
      // tick happens to be the one that lands it.
      const esp = resolveEspionage(
        mission.spies, tradecraft, defSpies, 0,
        rngForBattle(`spy:${mission.targetId}:${mission.returnsAt}`),
      );

      const returned = mission.spies - esp.atkSpiesLost;
      if (returned > 0) { troops.spy = (troops.spy ?? 0) + returned; troopsChanged = true; }

      if (esp.success) {
        const army  = npcDef?.army ?? ghostDef?.army;
        const power = npcDef ? compositionPower(npcDef.army) : ghostDef?.power;
        const cash  = npcDef
          ? warlordLootPool(npcDef, toNumberSafe(s.totalEarned))
          : ghostDef?.lootPool;
        dossiers = {
          ...dossiers,
          [mission.targetId]: {
            tier: esp.intelTier,
            targetName: mission.targetName,
            army: esp.intelTier >= 2 ? army : undefined,
            power,
            cash: esp.intelTier >= 1 ? cash : undefined,
            armyAway: esp.intelTier >= 3 ? false : undefined,
            expiresAt: mission.returnsAt + INTEL_TTL_MS,
          },
        };
      }

      newReports.push({
        id: makeReportId(), kind: 'spy', t: mission.returnsAt, read: false,
        targetName: mission.targetName,
        victory: esp.success, amount: 0,
        ownLosses: emptyComposition(), enemyLosses: emptyComposition(),
        ownSurvivors: emptyComposition(), enemySurvivors: emptyComposition(),
        wounded: 0,
        intelTier: esp.intelTier,
        spiesLost: esp.atkSpiesLost,
        summary: esp.success
          ? `Operatives returned from ${mission.targetName} with tier-${esp.intelTier} intel.`
          : `The run on ${mission.targetName} was blown. ${esp.atkSpiesLost} operative(s) lost.`,
        events: [],
      });
    }
    if (stillSpying.length !== s.spyMissions.length) updates.spyMissions = stillSpying;
    if (dossiers !== s.intelDossiers) updates.intelDossiers = dossiers;

    // ── 6. Incoming raid (retired with the home army) ───────────────────────────────────────────────────
    // The window still advances while shielded — lastArmyRaidCheck updates
    // either way — so the instant the shield lapses there isn't a backlog of
    // missed windows all rolling at once. Only the roll itself is suppressed.
    if (resolveRaid && now - s.lastArmyRaidCheck >= RAID_CHECK_SEC * 1000) {
      updates.lastArmyRaidCheck = now;
      const garrison = combatOnly(troops);
      // ⚠️ Raids used to need `hasArmy` — so building troops was what INVITED
      // attacks and an undefended empire was safe. Inverted: once the Army is
      // open (Empire HQ), everyone is a target and an empty garrison simply
      // loses. Loot stays bounded by the raider's carry capacity, so a loss
      // stings and never stalls; the Vault is never touched.
      const hasArmy = isFeatureUnlocked(s.hqLevel, 'army', s.hqLegacyAccess);
      const shielded = s.isShielded();

      // Seeded on the raid WINDOW, so the same raid check always produces the
      // same raid — replaying a tick can't reroll a loss into a win.
      const raidRng = rngForBattle(`raid:${Math.floor(now / (RAID_CHECK_SEC * 1000))}`);

      // One online army (Dec 2026): the home garrison is retired, so local
      // warlord raids on it are off — real raids come from players on the
      // World map and are defended by the World army server-side.
      if (HOME_RAIDS_ENABLED && !shielded && hasArmy && raidRng() < RAID_CHANCE) {
        // Attackers scale to the player's own strength so this stays a threat
        // without ever being unlosable-by-design.
        const ownPower = compositionPower(garrison);
        const candidates = WARLORD_CATALOG.filter(w => !w.campaign && compositionPower(w.army) <= Math.max(500, ownPower * 1.3));
        const raider = candidates.length > 0
          ? candidates[Math.floor(raidRng() * candidates.length)]
          : WARLORD_CATALOG[0];

        const defenseMods = defensePostureMods({
          attackMult: 1 + researchTargetTotal(researchLevels, 'attack') + s.heroAttackBonus() + s.getDomesticIndustryBuffs().armyAttackBonus,
          healthMult: 1 + researchTargetTotal(researchLevels, 'health') + s.heroHealthBonus(),
          defenseMult: 1 + (researchTargetTotal(researchLevels, 'defense') + s.heroDefenseBonus()) * 1.5
            + wallDefenseBonus(s.wallLevel ?? 0),
          speedMult: 1, rangeMult: 1 + researchTargetTotal(researchLevels, 'range'),
          classMult: tierClassMult(s.troopTiers),
        }, s.armyDefensePosture);
        const result = resolveBattle(raider.army, raider.enemyMods ?? NO_MODS, garrison, defenseMods, raidRng);
        const defended = result.outcome === 'defender_win';

        let stolen = 0;
        if (!defended) {
          const cashPool = toNumberSafe(s.money) * LOOT_PCT_MONEY + s.dirtyMoney * LOOT_PCT_DIRTY;
          // The city wall keeps its share of what the raider would have carried off.
          stolen = lootAfterWall(Math.min(cashPool * result.marginOfVictory, result.lootCapacity), s.wallLevel ?? 0);
          const fromDirty = Math.min(s.dirtyMoney, Math.floor(stolen * 0.4));
          dirtyDelta -= fromDirty;
          moneyDelta -= (stolen - fromDirty);
        }

        for (const id of COMBAT_CLASSES) troops[id] = result.defenderSurvivors[id];

        const admission = admitCasualties({
          losses: result.defenderLosses,
          hospitalLevel,
          triageBonus: researchTargetTotal(researchLevels, 'survival'),
          evacChance: researchTargetTotal(researchLevels, 'evacChance'),
          freeBeds: freeBeds(),
        }, raidRng);

        let wounded = 0;
        for (const id of COMBAT_CLASSES) {
          const hurt = admission.wounded[id];
          if (hurt > 0) { hospital[id] = (hospital[id] ?? 0) + hurt; wounded += hurt; hospitalChanged = true; }
        }
        troopsChanged = true;

        newReports.push({
          id: makeReportId(), kind: 'defense', t: now, read: false,
          targetName: raider.name,
          victory: defended, amount: stolen,
          ownLosses: result.defenderLosses,
          enemyLosses: result.attackerLosses,
          ownSurvivors: result.defenderSurvivors,
          enemySurvivors: result.attackerSurvivors,
          wounded,
          bledOut: admission.bledOut,
          summary: defended
            ? `${raider.name} hit your holdings and were driven off.`
            : `${raider.name} broke through and took $${stolen.toLocaleString()}. Your vault was untouched.`,
          events: result.rounds.flatMap(r => r.events.map(event => event.replace(/Your|Enemy/g,
            label => label === 'Your' ? 'Enemy' : 'Your'))),
          briefing: { stance: s.armyDefensePosture, commanders: [...s.activeHeroIds], supplies: 0,
            ownMods: defenseMods, enemyMods: raider.enemyMods ?? NO_MODS,
            rounds: result.rounds.map(round => ({ ...round, events: round.events.map(event =>
              event.replace(/Your|Enemy/g, label => label === 'Your' ? 'Enemy' : 'Your')) })) },
        });

        updates.totalBattlesWon  = (updates.totalBattlesWon  ?? s.totalBattlesWon)  + (defended ? 1 : 0);
        updates.totalBattlesLost = (updates.totalBattlesLost ?? s.totalBattlesLost) + (defended ? 0 : 1);
        updates.troopsLostTotal  = (updates.troopsLostTotal  ?? s.troopsLostTotal)
                                 + compositionTotal(result.defenderLosses);
      }
    }

    // ── 7. Commit ──────────────────────────────────────────────────────────
    //
    // No overflow truncation here any more. Bed capacity is enforced at the
    // moment of admission (admitCasualties), where the overflow can be counted
    // and reported as `bledOut`. Silently trimming the ward afterwards deleted
    // troops the player was never told about, and made the hospital's most
    // important stat — survival — impossible to feel.
    if (troopsChanged)   updates.troops = troops;
    if (hospitalChanged) updates.hospital = hospital;
    if (supplies !== s.supplies) updates.supplies = supplies;
    if (newReports.length > 0) {
      updates.battleReports = [...newReports, ...s.battleReports].sort((a, b) => b.t - a.t).slice(0, MAX_BATTLE_REPORTS);
    }

    if (moneyDelta !== 0) {
      updates.money = Decimal.max(D(0), s.money.add(moneyDelta));
    }
    if (grossLoot > 0) updates.totalEarned = s.totalEarned.add(grossLoot);
    if (dirtyDelta !== 0) updates.dirtyMoney = Math.max(0, s.dirtyMoney + dirtyDelta);

    if (Object.keys(updates).length > 0) set(updates as Partial<GameState>);
  },

  /**
   * Offline catch-up.
   *
   * There is deliberately NO separate offline simulation: supply accrual and
   * starvation are closed-form inside tickArmy(), so one call with a stale
   * `lastSupplyTick` resolves the whole gap exactly. All this adds is the raid
   * rolls, which are discrete events rather than a rate — one roll per raid
   * window, bounded, so a month away is not a hundred battles.
   *
   * It measures before/after rather than threading counters through the tick,
   * which keeps tickArmy() free of any knowledge that "offline" is a concept.
   */
  processOfflineArmy: (gapSeconds) => {
    if (gapSeconds < 60) return;
    const before = get();
    const troopsBefore  = TROOP_CATALOG.reduce((sum, d) => sum + (before.troops[d.id] ?? 0), 0);
    const lootedBefore  = before.totalLooted;
    const reportIdsBefore = new Set(before.battleReports.map(report => report.id));
    const dueAt = Date.now();
    const trained = before.trainingQueue.reduce((sum, batch) => sum + (batch.completesAt <= dueAt ? batch.count : 0), 0);
    const healed = before.activeHealing.reduce((sum, batch) => sum + (batch.readyAt <= dueAt ? batch.count : 0), 0);

    // The first call resolves the entire supply/training/healing gap in closed
    // form. Subsequent passes exist only to roll for raids.
    get().tickArmy();

    const raidWindows = Math.min(
      OFFLINE_RAID_ROLLS,
      Math.max(0, Math.floor(gapSeconds / RAID_CHECK_SEC) - 1),
    );
    for (let i = 0; i < raidWindows; i++) {
      set(st => ({ lastArmyRaidCheck: st.lastArmyRaidCheck - RAID_CHECK_SEC * 1000 }));
      get().tickArmy();
    }

    const after = get();
    const troopsAfter  = TROOP_CATALOG.reduce((sum, d) => sum + (after.troops[d.id] ?? 0), 0);
    const fresh = after.battleReports.filter(report => !reportIdsBefore.has(report.id));
    const returnedFromMarches = fresh.filter(report => report.kind === 'attack')
      .reduce((sum, report) => sum + compositionTotal(report.ownSurvivors), 0);
    const returnedSpies = before.spyMissions.filter(mission => mission.returnsAt <= dueAt)
      .reduce((sum, mission) => sum + mission.spies, 0)
      - fresh.reduce((sum, report) => sum + (report.spiesLost ?? 0), 0);
    const defenseLosses = fresh.filter(report => report.kind === 'defense')
      .reduce((sum, report) => sum + compositionTotal(report.ownLosses), 0);

    set({
      offlineArmyReport: {
        gapSeconds,
        trainedTroops:   trained,
        healedTroops:    healed,
        marchesResolved: fresh.filter(r => r.kind === 'attack').length,
        raidsSuffered:   fresh.filter(r => r.kind === 'defense').length,
        looted:          Math.max(0, after.totalLooted - lootedBefore),
        lostToRaids:     fresh.filter(report => report.kind === 'defense').reduce((sum, report) => sum + report.amount, 0),
        bledOut:         fresh.reduce((sum, r) => sum + (r.bledOut ?? 0), 0),
        deserted:        Math.max(0, troopsBefore + trained + healed + returnedFromMarches + returnedSpies - defenseLosses - troopsAfter),
      },
    });
  },

  clearOfflineArmyReport: () => set({ offlineArmyReport: null }),

  markReportsRead: () => set(s => ({
    battleReports: s.battleReports.map(r => (r.read ? r : { ...r, read: true })),
  })),

  dismissArmyIntro: () => set({ armyIntroSeen: true }),
});
