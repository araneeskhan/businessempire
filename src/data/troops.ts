import type { ImageSourcePropType } from 'react-native';
import type { MaterialName } from '../theme/skin';
import type { IconName } from '../theme/icons';

export type TroopClassId = 'infantry' | 'ranged' | 'raider' | 'guard' | 'spy' | 'heavy' | 'air';

/** The six combat classes. Spies resolve separately (see combat.ts). */
export type CombatClassId = Exclude<TroopClassId, 'spy'>;

export const COMBAT_CLASSES: CombatClassId[] = ['infantry', 'ranged', 'raider', 'guard', 'heavy', 'air'];

export interface TroopClassDef {
  id: TroopClassId;
  name: string;
  icon: IconName;
  image?: ImageSourcePropType;
  description: string;
  /** One-line flavour, shown under the name on a recruit card. */
  flavour: string;
  material: MaterialName;

  // ── Combat stats, per single unit ────────────────────────────────────────
  attack: number;
  health: number;
  defense: number;
  speed: number;          // initiative order + evasion
  range: number;          // >= VOLLEY_RANGE_MIN fires in the pre-melee volley
  carryCapacity: number;  // $ this unit can haul home from a raid

  // ── Economy ──────────────────────────────────────────────────────────────
  trainCostMoney: number;
  /** Up-front supplies ("kit") consumed per unit at recruitment. */
  trainCostSupplies: number;
  /** Materials and fuel per unit (data/armyResources.ts). 0 = none needed. */
  trainCostMaterials: number;
  trainCostFuel: number;
  /** Seconds PER UNIT, strictly linear — a batch of N takes N × this. */
  trainSecPerUnit: number;
  upkeepSuppliesPerSec: number;
  /**
   * Per-class survival baseline, centred on SURVIVAL_PIVOT. The hospital tier
   * supplies the base rate; this is the class-specific offset applied on top —
   * see `survivalChance()`. Wardens are dug in when the line breaks; Raiders
   * are the furthest forward and the least armoured.
   */
  hospitalRate: number;

  // Which class is recruitable is decided by BARRACKS level (facilities.ts),
  // not by a research flag — it keeps the whole gate inside the Army tab.
}

// ─────────────────────────────────────────────────────────────────────────────
// The counter triangle.
//
//   Enforcer     beats Raider        — mass crushes light, unarmoured riders
//   Raider       beats Sharpshooter  — archers can't reload against fast cavalry
//   Sharpshooter beats Enforcer      — massed fire breaks a charge before it lands
//
// A clean 3-cycle: exactly one strength and one weakness each, so no composition
// is universally correct and the matchup is readable at a glance.
//
// Heavy and air units extend the original triangle. Wardens counter drones
// and also receive WARDEN_HOME_DEFENSE on their own ground (combat.ts).
//
// Kept as DATA, not branching logic, so balance lives in exactly one place.
// ─────────────────────────────────────────────────────────────────────────────
export const COUNTER_BONUS  = 1.35;
export const COUNTER_PENALTY = 0.75;
export const COUNTER_EVEN   = 1.0;

export const COUNTER_MATRIX: Record<CombatClassId, Record<CombatClassId, number>> = {
  infantry: { infantry: COUNTER_EVEN,    ranged: COUNTER_PENALTY, raider: COUNTER_BONUS,   guard: COUNTER_EVEN,    heavy: COUNTER_PENALTY, air: COUNTER_EVEN },
  ranged:   { infantry: COUNTER_BONUS,   ranged: COUNTER_EVEN,    raider: COUNTER_PENALTY, guard: COUNTER_EVEN,    heavy: COUNTER_PENALTY, air: COUNTER_BONUS },
  raider:   { infantry: COUNTER_PENALTY, ranged: COUNTER_BONUS,   raider: COUNTER_EVEN,    guard: COUNTER_EVEN,    heavy: COUNTER_BONUS,   air: COUNTER_PENALTY },
  guard:    { infantry: COUNTER_EVEN,    ranged: COUNTER_EVEN,    raider: COUNTER_EVEN,    guard: COUNTER_EVEN,    heavy: COUNTER_EVEN,    air: COUNTER_BONUS },
  heavy:    { infantry: COUNTER_BONUS,   ranged: COUNTER_BONUS,   raider: COUNTER_PENALTY, guard: COUNTER_EVEN,    heavy: COUNTER_EVEN,    air: COUNTER_PENALTY },
  air:      { infantry: COUNTER_EVEN,    ranged: COUNTER_PENALTY, raider: COUNTER_BONUS,   guard: COUNTER_PENALTY, heavy: COUNTER_BONUS,   air: COUNTER_EVEN },
};

/**
 * Upkeep is authored per MINUTE because that is the unit the UI shows
 * ("−3.1/min"), then converted once here. Authoring it per-second invites
 * three-decimal literals that nobody can sanity-check by eye.
 */
const perMin = (n: number) => n / 60;

export const TROOP_IMAGES: Partial<Record<TroopClassId, ImageSourcePropType>> = {
  infantry: require('../../assets/images/troops/troop_enforcer.png'),
  ranged:   require('../../assets/images/troops/troop_sharpshooter.png'),
  raider:   require('../../assets/images/troops/troop_raider.png'),
  guard:    require('../../assets/images/troops/troop_warden.png'),
  spy:      require('../../assets/images/troops/troop_operative.png'),
};

export const TROOP_CATALOG: TroopClassDef[] = [
  {
    id: 'infantry',
    name: 'Enforcers',
    icon: 'troopEnforcer',
    image: TROOP_IMAGES.infantry,
    description: 'Cheap, fast to train, hits hard. Folds to massed rifle fire.',
    flavour: 'The backbone. Every empire starts here.',
    material: 'red',
    attack: 12, health: 90, defense: 14, speed: 4, range: 1,
    carryCapacity: 1_200,
    trainCostMoney: 2_500,
    trainCostSupplies: 10,
    trainCostMaterials: 0,
    trainCostFuel: 0,
    trainSecPerUnit: 15,
    upkeepSuppliesPerSec: perMin(0.5),
    hospitalRate: 0.45,
  },
  {
    id: 'ranged',
    name: 'Sharpshooters',
    icon: 'troopSharpshooter',
    image: TROOP_IMAGES.ranged,
    description: 'Fires before contact. Breaks Enforcers — but folds to Raiders.',
    flavour: 'They only need one clear line of sight.',
    material: 'teal',
    attack: 22, health: 45, defense: 6, speed: 5, range: 3,
    carryCapacity: 800,
    trainCostMoney: 9_000,
    trainCostSupplies: 20,
    trainCostMaterials: 6,
    trainCostFuel: 0,
    trainSecPerUnit: 45,
    upkeepSuppliesPerSec: perMin(0.8),
    hospitalRate: 0.40,
  },
  {
    id: 'raider',
    name: 'Raiders',
    icon: 'troopRaider',
    image: TROOP_IMAGES.raider,
    description: 'Fastest strike, biggest haul. Fragile — bring them for the payday.',
    flavour: 'In and out before the alarm finishes sounding.',
    material: 'orange',
    attack: 16, health: 55, defense: 7, speed: 9, range: 1,
    carryCapacity: 6_500,
    trainCostMoney: 6_000,
    trainCostSupplies: 25,
    trainCostMaterials: 0,
    trainCostFuel: 6,
    trainSecPerUnit: 75,
    upkeepSuppliesPerSec: perMin(1.0),
    hospitalRate: 0.30,
  },
  {
    id: 'guard',
    name: 'Wardens',
    icon: 'troopWarden',
    image: TROOP_IMAGES.guard,
    description: 'The garrison class. Enormous health and defense, carries almost nothing.',
    flavour: 'Nothing gets past them. Nothing needs to.',
    material: 'indigo',
    attack: 8, health: 130, defense: 26, speed: 3, range: 1,
    carryCapacity: 200,
    trainCostMoney: 12_000,
    trainCostSupplies: 35,
    trainCostMaterials: 12,
    trainCostFuel: 0,
    trainSecPerUnit: 90,
    upkeepSuppliesPerSec: perMin(1.2),
    hospitalRate: 0.70,
  },
  {
    id: 'spy',
    name: 'Operatives',
    icon: 'troopOperative',
    image: TROOP_IMAGES.spy,
    description: 'Never fight in a battle. Gather intel, and only ever die to other spies.',
    flavour: 'Officially, they were never there.',
    material: 'purple',
    // Spies are excluded from COUNTER_MATRIX and resolveBattle entirely; these
    // stats exist only so armyPower() and the roster UI have something to read.
    attack: 4, health: 30, defense: 4, speed: 8, range: 2,
    carryCapacity: 0,
    trainCostMoney: 25_000,
    trainCostSupplies: 15,
    trainCostMaterials: 0,
    trainCostFuel: 0,
    trainSecPerUnit: 105,
    upkeepSuppliesPerSec: perMin(1.5),
    hospitalRate: 0,
  },
  {
    id: 'heavy',
    name: 'Juggernauts',
    description: 'Heavily armored shock troops. Devastates infantry and marksmen, but outmaneuvered by raiders and drones.',
    flavour: 'Walking tanks.',
    icon: 'resilience',
    image: TROOP_IMAGES.heavy,
    material: 'slate',
    attack: 35, health: 180, defense: 30, speed: 2, range: 1,
    carryCapacity: 3000,
    trainCostMoney: 35_000,
    trainCostSupplies: 45,
    trainCostMaterials: 15,
    trainCostFuel: 10,
    trainSecPerUnit: 120,
    upkeepSuppliesPerSec: perMin(2.5),
    hospitalRate: 0.60,
  },
  {
    id: 'air',
    name: 'Drones',
    description: 'Unmanned combat aerial vehicles. Rains fire on juggernauts and raiders, but easily shot down by marksmen and wardens.',
    flavour: 'Death from above.',
    icon: 'plane',
    image: TROOP_IMAGES.air,
    material: 'blue',
    attack: 55, health: 35, defense: 5, speed: 18, range: 4,
    carryCapacity: 1500,
    trainCostMoney: 55_000,
    trainCostSupplies: 15,
    trainCostMaterials: 5,
    trainCostFuel: 20,
    trainSecPerUnit: 95,
    upkeepSuppliesPerSec: perMin(1.8),
    hospitalRate: 0.25,
  },
];

export const TROOP_BY_ID: Record<TroopClassId, TroopClassDef> = TROOP_CATALOG.reduce(
  (acc, def) => { acc[def.id] = def; return acc; },
  {} as Record<TroopClassId, TroopClassDef>,
);

/** Per-unit contribution to the single "how strong am I" number. */
export function unitPower(def: TroopClassDef): number {
  return def.attack * 2 + def.health * 0.5 + def.defense * 1.5 + def.speed * 0.4 + def.range * 0.3;
}

// ─────────────────────────────────────────────────────────────────────────────
// COUNTER HINTS
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Derived from COUNTER_MATRIX, never hand-authored — a typed-out hint silently
 * goes stale the first time someone retunes the matrix, and a wrong hint is
 * worse than none. Wardens' anti-air role follows this same matrix.
 */
export function counterHint(id: CombatClassId): {
  beats: CombatClassId[];
  losesTo: CombatClassId[];
} {
  return {
    beats:   COMBAT_CLASSES.filter(other => COUNTER_MATRIX[id][other] > COUNTER_EVEN),
    losesTo: COMBAT_CLASSES.filter(other => COUNTER_MATRIX[other][id] > COUNTER_EVEN),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// TRAINING
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Batch time is STRICTLY LINEAR in count: a batch of 40 Enforcers takes exactly
 * 40× as long as one. There is no bulk discount — training capacity comes from
 * running more queue slots in parallel and researching faster per-unit time,
 * not from batching bigger.
 *
 * `speedMult` folds in the barracks tier's trainTimeMult and the Drill
 * Instructors research (an asymptotic reducer, so it can never reach 0).
 */
export function trainingDurationSec(
  classId: TroopClassId,
  count: number,
  speedMult = 1,
): number {
  if (count <= 0) return 0;
  const def = TROOP_BY_ID[classId];
  return Math.ceil(def.trainSecPerUnit * count * speedMult);
}

/** `costMult` is the class's troop-tier multiplier (data/troopTiers.ts); 1 at T1. */
export function trainingCost(classId: TroopClassId, count: number, costMult = 1): { money: number; supplies: number; materials: number; fuel: number } {
  const def = TROOP_BY_ID[classId];
  const n = Math.max(0, Math.floor(count));
  const m = Number.isFinite(costMult) && costMult > 0 ? costMult : 1;
  return {
    money: Math.ceil(def.trainCostMoney * m) * n,
    supplies: Math.ceil(def.trainCostSupplies * m) * n,
    materials: Math.ceil(def.trainCostMaterials * m) * n,
    fuel: Math.ceil(def.trainCostFuel * m) * n,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// AFFORDABILITY — and, crucially, WHICH GATE IS BLOCKING
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Three independent gates limit a SINGLE training batch. Returning only the
 * number makes the UI say "you can train 12" without ever saying WHY it isn't
 * 40 — which is the single most confusing thing an idle game can do. So the
 * winning constraint comes back with it, and the button prints it.
 *
 * Note there is no cap on TOTAL troops held — `batchCap` limits one batch, not
 * the roster. Run more batches (more queue slots, or the same slot again once
 * it frees up) to keep growing the army; nothing here ever blocks that.
 */
export type TrainGate = 'batchCap' | 'cash' | 'supplies' | 'materials' | 'fuel' | 'none';

export interface TrainCapacityInfo {
  max: number;
  /** Which limit produced `max`. 'none' only when max is unbounded-but-zero. */
  gate: TrainGate;
}

export function maxTrainable(
  classId: TroopClassId,
  batchCap: number,
  cash: number,
  supplies: number,
  materials = Infinity,
  fuel = Infinity,
  costMult = 1,
): TrainCapacityInfo {
  const per = trainingCost(classId, 1, costMult);
  const byBatchCap = Math.max(0, Math.floor(batchCap));
  const byCash     = Math.max(0, Math.floor(cash / per.money));
  const bySupplies = Math.max(0, Math.floor(supplies / per.supplies));
  const byMaterials = per.materials > 0 ? Math.max(0, Math.floor(materials / per.materials)) : Infinity;
  const byFuel      = per.fuel > 0 ? Math.max(0, Math.floor(fuel / per.fuel)) : Infinity;

  const max = Math.min(byBatchCap, byCash, bySupplies, byMaterials, byFuel);

  // Report the tightest gate. Ties resolve batchCap → supplies → cash, because
  // that is the order the player can actually do something about right now.
  let gate: TrainGate = 'none';
  if (max === byBatchCap)      gate = 'batchCap';
  else if (max === bySupplies) gate = 'supplies';
  else if (max === byMaterials) gate = 'materials';
  else if (max === byFuel)     gate = 'fuel';
  else if (max === byCash)     gate = 'cash';

  return { max, gate };
}

export const TRAIN_GATE_LABEL: Record<TrainGate, string> = {
  batchCap: 'Capped by max batch size',
  cash:     'Capped by cash',
  supplies: 'Capped by food',
  materials: 'Capped by materials',
  fuel:     'Capped by fuel',
  none:     '',
};
