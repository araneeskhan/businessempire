import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { canUpgradeHQ, clampHQLevel, hqLevelDef, type HQFeature, isFeatureUnlocked } from '../../data/empireHQ';
import { selectHQSnapshot } from '../hqSelector';
import { invalidateDerivedCaches } from '../derived';
import { track } from '../../lib/analytics';
import { hqBucket } from '../../data/telemetry';

export interface EmpireHQSlice {
  /** 1..HQ_MAX_LEVEL — the single progression spine. Persisted. */
  hqLevel: number;
  /** Features a pre-HQ save already used; they stay open whatever the level. Persisted. */
  hqLegacyAccess: HQFeature[];
  /** Pays the next level's cost after re-checking every requirement. Returns the reason on failure. */
  upgradeHQ: () => { ok: true; level: number } | { ok: false; reason: string };
  hasFeature: (feature: HQFeature) => boolean;
  /** Debits business cash for an off-ledger purchase (World army funding). False if short; nothing changes. */
  payFromBusiness: (amount: number) => boolean;
  /** Returns cash after a purchase the server refused. Not income: totalEarned is untouched. */
  refundToBusiness: (amount: number) => void;
}

export const createEmpireHQSlice: StateCreator<GameState, [], [], EmpireHQSlice> = (set, get) => ({
  hqLevel: 1,
  hqLegacyAccess: [],

  upgradeHQ: () => {
    const s = get();
    const level = clampHQLevel(s.hqLevel);
    // Never trust the caller: requirements and cash are re-measured here.
    const verdict = canUpgradeHQ(level, selectHQSnapshot(s), s.money.toNumber());
    if (!verdict.ok) return verdict;
    set(state => ({ money: state.money.subtract(verdict.cost), hqLevel: verdict.to }));
    invalidateDerivedCaches();
    get().logChronicleEvent?.({
      message: `HQ upgraded to ${hqLevelDef(verdict.to).title} (level ${verdict.to}).`,
      glyph: 'crown', material: 'gold', tab: 'Dashboard',
    });
    track('hq_level_up', { bucket: hqBucket(verdict.to) });
    return { ok: true, level: verdict.to };
  },

  payFromBusiness: amount => {
    if (!Number.isFinite(amount) || amount <= 0) return false;
    if (get().money.toNumber() < amount) return false;
    set(state => ({ money: state.money.subtract(amount) }));
    return true;
  },

  refundToBusiness: amount => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    set(state => ({ money: state.money.add(amount) }));
  },

  hasFeature: feature => {
    const s = get();
    return isFeatureUnlocked(s.hqLevel, feature, s.hqLegacyAccess);
  },
});
