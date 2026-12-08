import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { canUpgradeHQ, clampHQLevel, hqLevelDef, type HQFeature, isFeatureUnlocked } from '../../data/empireHQ';
import { selectHQSnapshot } from '../hqSelector';
import { buildFor, builderIssue, cityBuildId, hqBuildSeconds } from '../../data/cityBuilder';

export interface EmpireHQSlice {
  /** 1..HQ_MAX_LEVEL — the single progression spine. Persisted. */
  hqLevel: number;
  /** Features a pre-HQ save already used; they stay open whatever the level. Persisted. */
  hqLegacyAccess: HQFeature[];
  /**
   * Pays the next level's cost after re-checking every requirement and starts
   * the construction (data/cityBuilder.ts); the level lands when the timer ends
   * (citySlice.tickCityBuilds). Returns the reason on failure.
   */
  upgradeHQ: () => { ok: true; level: number; endsAt: number } | { ok: false; reason: string };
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
    if (buildFor(s.cityBuilds, 'hq')) return { ok: false, reason: 'Your HQ is already being upgraded' };
    const busy = builderIssue(s.cityBuilds, level);
    if (busy) return { ok: false, reason: busy };
    // Never trust the caller: requirements and cash are re-measured here.
    const verdict = canUpgradeHQ(level, selectHQSnapshot(s), s.money.toNumber());
    if (!verdict.ok) return verdict;
    const now = Date.now(), endsAt = now + hqBuildSeconds(verdict.to) * 1000;
    set(state => ({ money: state.money.subtract(verdict.cost),
      cityBuilds: [...(state.cityBuilds ?? []), { id: cityBuildId(now), kind: 'hq', building: 'hq', toLevel: verdict.to, startedAt: now, endsAt, cost: verdict.cost }] }));
    get().logChronicleEvent?.({
      message: `HQ construction started: ${hqLevelDef(verdict.to).title} (level ${verdict.to}).`,
      glyph: 'crown', material: 'gold', tab: 'Dashboard',
    });
    return { ok: true, level: verdict.to, endsAt };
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
