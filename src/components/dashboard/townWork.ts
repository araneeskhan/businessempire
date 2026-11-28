import { useShallow } from 'zustand/react/shallow';
import { operatingFleetCount } from '../../data/transportOperations';
import { useGameStore } from '../../store/gameStore';
import type { GameState } from '../../store/types';
import type { NotifFocus, NotifTab } from '../../data/notifications';
import { PROPERTY_CATALOG } from '../../data/properties';
import { propertyUpgradeDiscount } from '../../store/slices/propertiesSlice';

type WorkKind = 'Under construction' | 'Upgrading' | 'Refurbishing';

function nextPropertyWork(state: GameState): { id: string; finishAt: number; label: WorkKind } | undefined {
  let next: { id: string; finishAt: number; label: WorkKind } | undefined;
  for (const [jobs, label] of [
    [state.pendingPropertyPurchases, 'Under construction'],
    [state.propertyUpgrades, 'Upgrading'],
    [state.propertyRefurbishments, 'Refurbishing'],
  ] as const) {
    for (const [id, job] of Object.entries(jobs ?? {})) {
      const finishAt = job?.completesAt ?? 0;
      if (Number.isFinite(finishAt) && finishAt > 0 && (!next || finishAt < next.finishAt)) {
        next = { id, finishAt, label };
      }
    }
  }
  return next;
}

export function useTownWork() {
  return useGameStore(useShallow((state: GameState) => {
    const properties = Object.entries(state.ownedProperties ?? {});
    const work = nextPropertyWork(state);
    const repairs = properties.filter(([id, property]) => property.count > 0 && (property.condition ?? 100) < 50
      && !state.propertyRefurbishments?.[id]);
    return {
      repairId: repairs[0]?.[0],
      workId: work?.id,
      hasProperty: properties.some(([, property]) => property.count > 0),
      needsRepair: repairs.length > 0,
      fuelEmpty: state.fuelReserve <= 0 && Object.keys(state.ownedFleets ?? {}).some(id => operatingFleetCount(state, id) > 0),
      finishAt: work?.finishAt,
      workLabel: work?.label,
    };
  }));
}


export type TownWorkRoute =
  | { kind: 'property'; id: string }
  | { kind: 'tab'; tab: NotifTab; focus: NotifFocus }
  | { kind: 'world' };

export function useTownProgress() {
  return useGameStore(useShallow((state: GameState) => {
    const owned = Object.values(state.ownedProperties ?? {});
    const hasUpgrade = owned.some(property => property.count > 0 && property.upgradeLevel > 0);
    const upgrade = !hasUpgrade && owned.some(property => property.count > 0 && Number.isFinite(property.upgradeCost))
      ? PROPERTY_CATALOG.find(def => {
      const property = state.ownedProperties?.[def.id];
      return property?.count > 0 && Number.isFinite(property.upgradeCost)
        && state.money.gte?.(Math.ceil(property.upgradeCost * (1 - Math.min(.8, propertyUpgradeDiscount(state)))));
    }) : undefined;
    return {
      legalDebt: state.legalDebt > 0,
      hasCase: !!state.activeLegalCase,
      upgradeId: upgrade?.id,
      hasFleet: Object.values(state.ownedFleets ?? {}).some(fleet => fleet.count > 0),
      hasTroops: Object.values(state.troops ?? {}).some(count => count > 0),
      training: (state.trainingQueue?.length ?? 0) > 0,
      supplyProduction: (state.suppliesPerSec?.() ?? 0) > 0,
      campaignCleared: Object.values(state.armyCampaignWins ?? {}).some(wins => wins > 0),
    };
  }));
}
