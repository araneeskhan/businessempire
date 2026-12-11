import { getPlayerLevel, getPropertyBaseNetPerSecond, PROPERTY_CATALOG } from './properties';
import type { GameState } from '../store/types';
import { toNumberSafe } from '../lib/num';

export type JourneyState = Pick<GameState, 'money' | 'xp' | 'prestigeCount' | 'ownedProperties' |
  'ownedFleets' | 'facilities' | 'activeContracts' | 'stockHoldings' | 'enterprises' |
  'pendingPropertyPurchases' | 'propertyUpgrades' | 'propertyRefurbishments'>;

/** Last tour step, shown in BOTH tours: points at the pinned Boss's Order (the redesign's core). */
export const TUTORIAL_BOSS_STEP = 10;
/** tutorialStep value meaning "all done". Saves that finished the old tour (10) see the Boss's Order step once. */
export const TUTORIAL_COMPLETE = 11;

export function nextTutorialStep(step: number, guided: boolean, skip = false, crimeOpen = true): number {
  if (!skip && step === 2) return 2; // The first completed purchase advances this step.
  if (skip || step >= TUTORIAL_BOSS_STEP) return TUTORIAL_COMPLETE;
  if (guided && step >= 3) return TUTORIAL_BOSS_STEP;
  const next = step + 1;
  // Step 9 previews Crime; while the Empire HQ has not opened it, go straight to the Boss's Order.
  return next === 9 && !crimeOpen ? TUTORIAL_BOSS_STEP : Math.min(TUTORIAL_BOSS_STEP, next);
}

export function tutorialStepAvailable(step: number, guided: boolean): boolean {
  return step === TUTORIAL_BOSS_STEP || step >= 1 && step <= (guided ? 3 : 9);
}

export function journeyProgress(state: JourneyState) {
  const owned = Object.values(state.ownedProperties).filter(p => p.count > 0);
  const count = owned.reduce((sum, p) => sum + p.count, 0);
  return { count, bought: count > 0, improved: owned.some(p => p.upgradeLevel > 0), expanded: count >= 3 };
}

/** Presentation only: never locks features or alters a save or the economy. */
export function defaultsToGuided(state: JourneyState): boolean {
  return getPlayerLevel(state.xp) < 5 && state.prestigeCount === 0 && journeyProgress(state).count < 5
    && !Object.values(state.ownedFleets).some(f => f.count > 0)
    && Object.keys(state.facilities).length === 0 && state.activeContracts.length === 0
    && !Object.values(state.stockHoldings).some(count => count > 0) && state.enterprises.length === 0;
}

export type JourneyStep = {
  kind: 'buy' | 'upgrade' | 'waiting' | 'expand';
  propertyId?: string;
  cost: number;
  incomeGain: number;
  affordable: boolean;
  workKind?: 'purchase' | 'upgrade' | 'refurbishment';
};

export function nextJourneyStep(state: JourneyState, buyDiscount = 0, upgradeDiscount = 0): JourneyStep {
  const progress = journeyProgress(state);
  const money = typeof state.money === 'number' ? state.money : toNumberSafe(state.money);
  const busy = (id: string) => !!state.pendingPropertyPurchases[id] || !!state.propertyUpgrades[id] || !!state.propertyRefurbishments[id];
  const work = ([
    ['purchase', state.pendingPropertyPurchases], ['upgrade', state.propertyUpgrades], ['refurbishment', state.propertyRefurbishments],
  ] as const).flatMap(([workKind, jobs]) => Object.entries(jobs).flatMap(([propertyId, job]) =>
    job && Number.isFinite(job.completesAt) && PROPERTY_CATALOG.some(property => property.id === propertyId)
      ? [{ workKind, propertyId, completesAt: job.completesAt }] : []))
    .sort((a, b) => a.completesAt - b.completesAt);
  if (work[0]) return { kind: 'waiting', propertyId: work[0].propertyId, workKind: work[0].workKind, cost: 0, incomeGain: 0, affordable: true };
  if (progress.expanded && progress.improved)
    return { kind: 'expand', cost: 0, incomeGain: 0, affordable: true };

  const upgrades = PROPERTY_CATALOG.flatMap(def => {
    const owned = state.ownedProperties[def.id];
    if (!owned?.count || busy(def.id)) return [];
    const cost = Math.ceil(owned.upgradeCost * (1 - Math.max(0, Math.min(0.8, upgradeDiscount))));
    const enterprise = state.enterprises.includes(def.id);
    const incomeGain = getPropertyBaseNetPerSecond(def, { ...owned, upgradeLevel: owned.upgradeLevel + 1 }, enterprise)
      - getPropertyBaseNetPerSecond(def, owned, enterprise);
    return [{ kind: 'upgrade' as const, propertyId: def.id, cost, incomeGain, affordable: money >= cost }];
  }).filter(step => step.incomeGain > 0).sort((a, b) => a.cost - b.cost);
  if (progress.bought && !progress.improved && upgrades[0]?.affordable) return upgrades[0];

  const buys = PROPERTY_CATALOG.filter(def => !busy(def.id)).map(def => {
    const owned = state.ownedProperties[def.id];
    const cost = Math.ceil((owned?.nextCost ?? def.cost) * (1 - Math.max(0, Math.min(0.95, buyDiscount))));
    const enterprise = state.enterprises.includes(def.id);
    const incomeGain = getPropertyBaseNetPerSecond(def, {
      count: (owned?.count ?? 0) + 1, upgradeLevel: owned?.upgradeLevel ?? 0,
      hasManager: owned?.hasManager ?? false, condition: owned?.condition, carePolicy: owned?.carePolicy,
    }, enterprise) - (owned ? getPropertyBaseNetPerSecond(def, owned, enterprise) : 0);
    return { kind: 'buy' as const, propertyId: def.id, cost, incomeGain, affordable: money >= cost };
  }).filter(step => step.incomeGain > 0).sort((a, b) => a.cost - b.cost);
  if (progress.expanded && !progress.improved && upgrades[0]) return upgrades[0];
  return buys[0] ?? { kind: 'expand', cost: 0, incomeGain: 0, affordable: true };
}
