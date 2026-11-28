import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { canUpgradeHQ, clampHQLevel, hqLevelDef, type HQFeature, isFeatureUnlocked } from '../../data/empireHQ';
import { selectHQSnapshot } from '../hqSelector';
import { invalidateDerivedCaches } from '../derived';

export interface EmpireHQSlice {
  /** 1..HQ_MAX_LEVEL — the single progression spine. Persisted. */
  hqLevel: number;
  /** Features a pre-HQ save already used; they stay open whatever the level. Persisted. */
  hqLegacyAccess: HQFeature[];
  /** Pays the next level's cost after re-checking every requirement. Returns the reason on failure. */
  upgradeHQ: () => { ok: true; level: number } | { ok: false; reason: string };
  hasFeature: (feature: HQFeature) => boolean;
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
    return { ok: true, level: verdict.to };
  },

  hasFeature: feature => {
    const s = get();
    return isFeatureUnlocked(s.hqLevel, feature, s.hqLegacyAccess);
  },
});
