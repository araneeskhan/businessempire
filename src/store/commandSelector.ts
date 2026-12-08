import { sanitizeWildTiles, wildHoldLimit } from '../data/wilderness';
/**
 * commandSelector — flattens the store into the snapshot `data/command.ts` reads.
 *
 * Same split as `ledgerSelector`: this file knows WHERE each number lives,
 * `command.ts` knows what it MEANS, and the tab knows how to draw it.
 *
 * ⚠️ Builds a fresh object per call — never pass straight to `useGameStore()`.
 */
import { getPlayerLevel } from '../data/properties';
import { CONTRACT_SLOTS } from '../data/contracts';
import { COMBAT_CLASSES } from '../data/troops';
import { buildCommandBoard, type CommandRow, type CommandSnapshot } from '../data/command';
import type { GameState } from './types';

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

/** Army unlocks at XP level 15 — TAB_UNLOCK_LEVEL in TabBar3D. */
const CRIME_LEVEL = 10;
const level = (xp: number) => getPlayerLevel(num(xp));

export function commandSnapshot(s: GameState): CommandSnapshot {
  const lvl = level(num(s.xp));
  const wounded = COMBAT_CLASSES.reduce((t, id) => t + num(s.hospital?.[id]), 0);

  const owned = Object.values(s.ownedProperties ?? {});
  const withoutManager = owned.filter(p => p && !p.hasManager && num(p.count) > 0).length;

  return {
    now: Date.now(),

    researchActive: !!s.activeResearch,
    researchEndsAt: num(s.activeResearch?.completesAt),
    researchDoneCount: (s.completedResearch ?? []).length,

    milResearchActive: !!s.activeMilitaryResearch,
    milResearchEndsAt: num((s.activeMilitaryResearch as { completesAt?: number } | null)?.completesAt),

    trainingBusy: (s.trainingQueue ?? []).length,
    trainingSlots: num(s.queueSlots?.()),
    woundedCount: wounded,
    wildHeld: Object.keys(sanitizeWildTiles(s.wildTiles)).length,
    wildLimit: wildHoldLimit(s.hqLevel ?? 1),
    hospitalCapacity: num(s.hospitalCapacity?.()),
    // The home army is retired (one online army); its rows live in Army Command now.
    armyUnlocked: false,

    contractsActive: (s.activeContracts ?? []).length,
    contractSlots: CONTRACT_SLOTS,
    venturesActive: (s.activeVentures ?? []).length,
    // Ventures have no exported slot constant; the screen caps at 3.
    ventureSlots: 3,
    operationsActive: (s.activeOperations ?? []).length,

    fleetCount: Object.values(s.ownedFleets ?? {})
      .reduce((t, f) => t + num((f as { count?: number })?.count), 0),
    routesActive: (s.activeRoutes ?? []).length,

    crimeUnlocked: lvl >= CRIME_LEVEL,
    crimeEnergy: num(s.crimeEnergy),
    crimeMaxEnergy: num(s.crimeMaxEnergy),
    bustUntil: num(s.bustUntil),
    trainingCrimeActive: !!s.activeTraining,

    taxBill: num(s.taxBillAmount),
    taxDueAt: num(s.taxDueAt),
    taxAutoPay: s.taxAutoPay,
    taxCashCovered: s.money.gte(s.taxBillAmount),
    auditActive: !!s.auditActive,
    caseDeadlineAt: s.activeLegalCase?.deadlineAt,
    legalDebt: num(s.legalDebt),
    fieldOperationPhase: s.plannedOperation?.phase,
    complianceEndsAt: s.complianceReview?.endsAt,

    propertyCount: owned.reduce((t, p) => t + num(p?.count), 0),
    propertiesWithoutManager: withoutManager,
  };
}

export function selectCommandBoard(s: GameState): CommandRow[] {
  return buildCommandBoard(commandSnapshot(s));
}
