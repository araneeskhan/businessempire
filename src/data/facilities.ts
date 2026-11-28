// ─────────────────────────────────────────────────────────────────────────────
// FACILITIES — the Barracks and the Field Hospital.
//
// Buildings are money AND real time, exactly like military research — an
// upgrade is QUEUED (`activeBarracksUpgrade` / `activeHospitalUpgrade` in
// armySlice) and resolves on the tick, escalating from ~30 minutes at the
// first upgrade toward two days by the last. There is no instant-and-free half
// of this progression any more; every axis of the army — training, healing,
// research, and now the buildings themselves — costs real time.
//
// Splitting buildings from research keeps each one legible:
//   Barracks level → hard structural limits (max batch size per training run,
//                    how many queues, which classes you're even allowed to
//                    recruit) — NOT a cap on total troops held. There is no
//                    such cap; run more batches to keep growing the army.
//   Research level → soft multipliers (and, for the batch cap specifically, a
//                    hard override — see militaryResearch.ts's table-curve
//                    'max_batch_training' node) on top of the building's limits
//
// Every tier below is GENERATED from the curves in this file rather than typed
// out by hand. Hand-authored tables drift the moment anyone retunes one row, and
// a barracks whose capacity jumps backwards at level 6 is the kind of bug that
// survives review because the table looks plausible. Only the name, icon, blurb
// and unlock list are authored per tier — those carry no arithmetic.
//
// A level is 1-BASED and indexes into the arrays below, so `barracksLevel: 3`
// means BARRACKS_LEVELS[2] is the current tier. 0 is never valid.
// ─────────────────────────────────────────────────────────────────────────────
import { TROOP_BY_ID, type TroopClassId, type CombatClassId } from './troops';
import type { IconName } from '../theme/icons';

export const MAX_BARRACKS_LEVEL = 10;
export const MAX_HOSPITAL_LEVEL = 10;

/** Round to the nearest 5 — capacity numbers read as designed, not computed. */
const round5 = (n: number) => Math.round(n / 5) * 5;

// ─────────────────────────────────────────────────────────────────────────────
// BARRACKS CURVES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Max batch size — how many troops ONE training run can contain, not a cap on
 * the army overall. Grows super-linearly (exponent 1.35) so each tier is a
 * bigger jump than the last, but nowhere near exponentially — batch size is
 * the scarce resource the whole recruitment loop pushes against, and an
 * exponential curve would make the last two tiers trivialise every earlier
 * decision. Military research's `max_batch_training` node can override this
 * with a bigger number of its own — see `effectiveMaxBatch()` in
 * militaryResearch.ts, which takes the higher of the two.
 */
export function barracksMaxBatch(level: number): number {
  return round5(22 * Math.pow(clampBarracks(level), 1.35));
}

/** The most training queues any tier can ever have. */
export const MAX_QUEUE_SLOTS = 4;

/** 1 slot at L1–2, then one more every third tier, hard-capped at MAX_QUEUE_SLOTS. */
export function barracksQueueSlots(level: number): number {
  return Math.min(MAX_QUEUE_SLOTS, 1 + Math.floor(clampBarracks(level) / 3));
}

/** Multiplier on training duration — lower is faster. Floors at 0.55. */
export function barracksTrainTimeMult(level: number): number {
  return Math.max(0.55, 1 - 0.05 * (clampBarracks(level) - 1));
}

/**
 * Stockpile depth. Sized against kit cost on purpose: a full L1 stockpile kits
 * roughly two full L1 barracks, so supplies bind as a real gate early and stay
 * meaningful late instead of becoming a rounding error.
 */
export function barracksSupplyCap(level: number): number {
  return Math.round(800 * Math.pow(1.4, clampBarracks(level) - 1));
}

/**
 * Cash to go FROM `fromLevel` TO the next tier.
 *
 * Anchored so L1→L2 costs exactly BARRACKS_UPGRADE_BASE, which is the figure the
 * rest of this game's economy was tuned around. The 2.2 growth is gentler than a
 * per-tier doubling-and-a-bit precisely because there are now ten tiers instead
 * of seven — total cost to max out lands in the same order of magnitude.
 */
export const BARRACKS_UPGRADE_BASE = 2_500_000;

export function barracksUpgradeCost(fromLevel: number): number {
  return Math.round(BARRACKS_UPGRADE_BASE * Math.pow(2.2, Math.max(1, fromLevel) - 1));
}

/**
 * Real time to go FROM `fromLevel` TO the next tier — an explicit table, not a
 * formula, because the early anchor points (30 min, then 1.5h, then 4h) don't
 * sit on a clean geometric curve and forcing one through them warps the later
 * values. Index 0 = L1→L2. Climbs to 2 days by the last upgrade — buildings now
 * cost real time on every rung, same as training, healing and research.
 */
const BARRACKS_UPGRADE_SEC = [
  30 * 60,        // L1→L2:  30 min
  90 * 60,        // L2→L3:  1.5 h
  4 * 3600,       // L3→L4:  4 h
  8 * 3600,       // L4→L5:  8 h
  14 * 3600,      // L5→L6:  14 h
  20 * 3600,      // L6→L7:  20 h
  28 * 3600,      // L7→L8:  28 h
  36 * 3600,      // L8→L9:  36 h
  48 * 3600,      // L9→L10: 48 h
];

export function barracksUpgradeSec(fromLevel: number): number {
  const i = Math.max(1, Math.min(BARRACKS_UPGRADE_SEC.length, Math.floor(fromLevel))) - 1;
  return BARRACKS_UPGRADE_SEC[i];
}

function clampBarracks(level: number): number {
  return Math.max(1, Math.min(MAX_BARRACKS_LEVEL, Math.floor(level)));
}

// ─────────────────────────────────────────────────────────────────────────────
// HOSPITAL CURVES
// ─────────────────────────────────────────────────────────────────────────────

/** Beds land at roughly a third of bunks at every tier — see §6.1. */
export function hospitalBeds(level: number): number {
  return Math.round(8 * Math.pow(clampHospital(level), 1.3));
}

/** Multiplier on recovery duration — lower is faster. Floors at 0.45. */
export function hospitalRecoverTimeMult(level: number): number {
  return Math.max(0.45, 1 - 0.06 * (clampHospital(level) - 1));
}

/**
 * Base chance a casualty survives long enough to reach a bed at all.
 *
 * This is the headline stat of the whole building: everything past it is lost
 * permanently, so it is worth more than beds or recovery speed at every tier.
 * Caps at 65% — a third of the fallen are always gone, or there is no cost to
 * losing a battle and the war loop stops mattering.
 */
export function hospitalSurvivalPct(level: number): number {
  return Math.min(0.65, 0.20 + 0.05 * clampHospital(level));
}

export const HOSPITAL_UPGRADE_BASE = 1_800_000;

export function hospitalUpgradeCost(fromLevel: number): number {
  return Math.round(HOSPITAL_UPGRADE_BASE * Math.pow(2.1, Math.max(1, fromLevel) - 1));
}

/** Same shape and reasoning as BARRACKS_UPGRADE_SEC — an explicit table. */
const HOSPITAL_UPGRADE_SEC = [
  30 * 60,        // L1→L2:  30 min
  75 * 60,        // L2→L3:  1.25 h
  3 * 3600,       // L3→L4:  3 h
  6 * 3600,       // L4→L5:  6 h
  11 * 3600,      // L5→L6:  11 h
  16 * 3600,      // L6→L7:  16 h
  22 * 3600,      // L7→L8:  22 h
  30 * 3600,      // L8→L9:  30 h
  40 * 3600,      // L9→L10: 40 h
];

export function hospitalUpgradeSec(fromLevel: number): number {
  const i = Math.max(1, Math.min(HOSPITAL_UPGRADE_SEC.length, Math.floor(fromLevel))) - 1;
  return HOSPITAL_UPGRADE_SEC[i];
}

function clampHospital(level: number): number {
  return Math.max(1, Math.min(MAX_HOSPITAL_LEVEL, Math.floor(level)));
}

// ─────────────────────────────────────────────────────────────────────────────
// SURVIVAL — hospital tier + per-class offset + research
// ─────────────────────────────────────────────────────────────────────────────
/**
 * The class offsets in TROOP_CATALOG are centred here, so an Enforcer sits
 * exactly on the hospital's base rate and every other class reads as a visible
 * ± against it.
 */
export const SURVIVAL_PIVOT = 0.45;

/** Nobody is unkillable, and nobody is guaranteed dead. */
export const SURVIVAL_MIN = 0.05;
export const SURVIVAL_MAX = 0.95;

/**
 * Chance a single casualty of `classId` reaches a bed alive.
 *
 * Three independent terms, deliberately additive rather than multiplicative:
 * the hospital tier (base), the class (offset), and Triage Protocols research
 * (asymptotic, so it can never on its own guarantee survival).
 */
export function survivalChance(
  classId: CombatClassId,
  hospitalLevel: number,
  triageBonus = 0,
): number {
  const base   = hospitalSurvivalPct(hospitalLevel);
  const offset = TROOP_BY_ID[classId].hospitalRate - SURVIVAL_PIVOT;
  return Math.max(SURVIVAL_MIN, Math.min(SURVIVAL_MAX, base + offset + triageBonus));
}

// ─────────────────────────────────────────────────────────────────────────────
// TREATMENT COSTS
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Treating is always strictly cheaper and faster than retraining the same unit
 * — 35% of the cash, 20% of the kit, 60% of the time. If it ever stopped being
 * cheaper the hospital would be dead weight and the correct play would be to let
 * the wounded die, which is both bad design and a grim thing to optimise toward.
 */
export const TREAT_CASH_FRACTION     = 0.35;
export const TREAT_SUPPLIES_FRACTION = 0.20;
export const TREAT_TIME_FRACTION     = 0.60;

export function treatmentCost(classId: CombatClassId, count: number): { money: number; supplies: number } {
  const def = TROOP_BY_ID[classId];
  const n = Math.max(0, Math.floor(count));
  return {
    money:    Math.ceil(def.trainCostMoney    * TREAT_CASH_FRACTION)     * n,
    supplies: Math.ceil(def.trainCostSupplies * TREAT_SUPPLIES_FRACTION) * n,
  };
}

/** `speedMult` folds in the hospital tier and Field Surgery research. */
export function treatmentDurationSec(
  classId: CombatClassId,
  count: number,
  speedMult = 1,
): number {
  if (count <= 0) return 0;
  const def = TROOP_BY_ID[classId];
  const raw = TREAT_TIME_FRACTION * def.trainSecPerUnit * Math.pow(count, 0.9) * speedMult;
  return Math.max(10, Math.ceil(raw));
}

/**
 * Same shape as troops.ts's `maxTrainable` — the tightest of the gates, AND
 * which one it was, so the UI can always say why rather than just how many.
 * Wounded count stands in for "bunks": you can never queue more treatment than
 * there are patients.
 */
export type TreatGate = 'wounded' | 'cash' | 'supplies' | 'none';

export interface TreatCapacityInfo {
  max: number;
  gate: TreatGate;
}

export function maxTreatable(
  classId: CombatClassId,
  wounded: number,
  cash: number,
  supplies: number,
): TreatCapacityInfo {
  const per = treatmentCost(classId, 1);
  const byWounded  = Math.max(0, Math.floor(wounded));
  const byCash      = Math.max(0, Math.floor(cash / Math.max(1, per.money)));
  const bySupplies  = Math.max(0, Math.floor(supplies / Math.max(1, per.supplies)));

  const max = Math.min(byWounded, byCash, bySupplies);

  let gate: TreatGate = 'none';
  if (max === byWounded)      gate = 'wounded';
  else if (max === bySupplies) gate = 'supplies';
  else if (max === byCash)     gate = 'cash';

  return { max, gate };
}

export const TREAT_GATE_LABEL: Record<TreatGate, string> = {
  wounded:  'Nobody left to treat',
  cash:     'Capped by cash',
  supplies: 'Capped by supplies',
  none:     '',
};

// ─────────────────────────────────────────────────────────────────────────────
// TIER TABLES — identity authored, arithmetic generated
// ─────────────────────────────────────────────────────────────────────────────
export interface BarracksLevelDef {
  level: number;
  name: string;
  icon: IconName;
  /** Cost to upgrade FROM the previous level TO this one. Level 1 is free. */
  upgradeCost: number;
  /** Real seconds the upgrade FROM the previous level TO this one takes. 0 at L1. */
  upgradeSec: number;
  /** Max troops in a SINGLE training batch at this tier — not a roster cap. */
  maxBatchSize: number;
  queueSlots: number;
  trainTimeMult: number;
  supplyCap: number;
  /** Classes this tier makes recruitable (cumulative across tiers). */
  unlocks: TroopClassId[];
  blurb: string;
}

interface TierIdentity {
  name: string;
  icon: IconName;
  blurb: string;
  unlocks?: TroopClassId[];
}

const BARRACKS_IDENTITY: TierIdentity[] = [
  { name: 'Muster Yard',      icon: 'store',     unlocks: ['infantry'], blurb: 'A fenced lot and a sergeant with a clipboard. It is a start.' },
  { name: 'Drill Ground',     icon: 'hammer',    unlocks: ['ranged'],   blurb: 'Proper bunks and a firing range. Marksmen will sign on now.' },
  { name: 'Garrison',         icon: 'landmark',  unlocks: ['raider'],   blurb: 'A walled compound with a motor pool. Raiders muster from here.' },
  { name: 'War College',      icon: 'factory',   blurb: 'Officers and doctrine. The paperwork alone needs its own building.' },
  { name: 'Central Command',  icon: 'award',     unlocks: ['guard'],    blurb: 'A real headquarters, and an armoury to match. Wardens report here.' },
  { name: 'Fortress Complex', icon: 'warehouse', blurb: 'Self-sufficient, self-defending, and visible from orbit.' },
  { name: 'Citadel',          icon: 'crown',     unlocks: ['spy'],      blurb: 'Armies are raised here faster than most nations raise taxes. One wing has no signage.' },
  { name: 'Bastion',          icon: 'barracks',  unlocks: ['heavy'], blurb: 'Layered defences and the facilities to field heavy troops.' },
  { name: 'War Capital',      icon: 'empire',    unlocks: ['air'], blurb: 'A city built to train armies and launch aerial units.' },
  { name: 'Grand Marshalry',  icon: 'trophy',    blurb: 'You no longer recruit soldiers. You commission generations of them.' },
];

const HOSPITAL_IDENTITY: TierIdentity[] = [
  { name: 'Field Tent',       icon: 'resilience', blurb: 'Canvas, morphine, and optimism.' },
  { name: 'Aid Station',      icon: 'truck',      blurb: 'Actual surgeons, actual supplies. More of them come back.' },
  { name: 'Infirmary',        icon: 'hotel',      blurb: 'Wards, an operating theatre, and a blood bank.' },
  { name: 'Trauma Centre',    icon: 'pill',       blurb: 'Helicopter pad on the roof. Nobody bleeds out waiting.' },
  { name: 'Medical Wing',     icon: 'atom',       blurb: 'Regenerative medicine. Wounds that ended careers now cost a week.' },
  { name: 'Bio-Reclamation',  icon: 'microscope', blurb: 'You have stopped calling it a hospital. So has everyone else.' },
  { name: 'Vitalis Complex',  icon: 'hospital',   blurb: 'Recovery is now a scheduling problem, not a medical one.' },
  { name: 'Phoenix Ward',     icon: 'star',       blurb: 'They walk out in better condition than they walked in.' },
  { name: 'Genesis Clinic',   icon: 'research',   blurb: 'The word "casualty" has quietly fallen out of use here.' },
  { name: 'Immortality Bay',  icon: 'sparkles',   blurb: 'Whatever this is, it is no longer medicine.' },
];

export const BARRACKS_LEVELS: BarracksLevelDef[] = BARRACKS_IDENTITY.map((id, i) => {
  const level = i + 1;
  return {
    level,
    name: id.name,
    icon: id.icon,
    upgradeCost: level === 1 ? 0 : barracksUpgradeCost(level - 1),
    upgradeSec: level === 1 ? 0 : barracksUpgradeSec(level - 1),
    maxBatchSize: barracksMaxBatch(level),
    queueSlots: barracksQueueSlots(level),
    trainTimeMult: barracksTrainTimeMult(level),
    supplyCap: barracksSupplyCap(level),
    unlocks: id.unlocks ?? [],
    blurb: id.blurb,
  };
});

export interface HospitalLevelDef {
  level: number;
  name: string;
  icon: IconName;
  upgradeCost: number;
  /** Real seconds the upgrade FROM the previous level TO this one takes. 0 at L1. */
  upgradeSec: number;
  /** How many wounded can be held awaiting treatment. Overflow bleeds out. */
  bedCapacity: number;
  recoverTimeMult: number;
  /** Base fraction of casualties that reach a bed alive. */
  survivalPct: number;
  blurb: string;
}

export const HOSPITAL_LEVELS: HospitalLevelDef[] = HOSPITAL_IDENTITY.map((id, i) => {
  const level = i + 1;
  return {
    level,
    name: id.name,
    icon: id.icon,
    upgradeCost: level === 1 ? 0 : hospitalUpgradeCost(level - 1),
    upgradeSec: level === 1 ? 0 : hospitalUpgradeSec(level - 1),
    bedCapacity: hospitalBeds(level),
    recoverTimeMult: hospitalRecoverTimeMult(level),
    survivalPct: hospitalSurvivalPct(level),
    blurb: id.blurb,
  };
});

// ── Lookups ─────────────────────────────────────────────────────────────────

export function barracksAt(level: number): BarracksLevelDef {
  return BARRACKS_LEVELS[clampBarracks(level) - 1];
}

export function hospitalAt(level: number): HospitalLevelDef {
  return HOSPITAL_LEVELS[clampHospital(level) - 1];
}

/** Next tier, or null when already maxed. */
export function nextBarracks(level: number): BarracksLevelDef | null {
  return level >= MAX_BARRACKS_LEVEL ? null : BARRACKS_LEVELS[Math.max(0, Math.floor(level))];
}

export function nextHospital(level: number): HospitalLevelDef | null {
  return level >= MAX_HOSPITAL_LEVEL ? null : HOSPITAL_LEVELS[Math.max(0, Math.floor(level))];
}

/** Every class unlocked at or below `level`. */
export function unlockedTroops(level: number): TroopClassId[] {
  const out: TroopClassId[] = [];
  for (let i = 0; i < Math.min(Math.floor(level), BARRACKS_LEVELS.length); i++) {
    out.push(...BARRACKS_LEVELS[i].unlocks);
  }
  return out;
}

/** The barracks level a class first becomes recruitable at (0 = never). */
export function unlockLevelFor(classId: TroopClassId): number {
  const def = BARRACKS_LEVELS.find(b => b.unlocks.includes(classId));
  return def ? def.level : 0;
}
