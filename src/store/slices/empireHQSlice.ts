import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { hqLevelDef, type HQFeature, isFeatureUnlocked } from '../../data/empireHQ';
import { selectHQUpgradeState } from '../hqSelector';
import { cityBuildId, hqBuildSeconds } from '../../data/cityBuilder';
import { toNumberSafe } from '../../lib/num';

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
    const now = Date.now();
    // Never trust the caller: requirements, builders and cash are re-measured here.
    const up = selectHQUpgradeState(s, now);
    if (!up.ok) return { ok: false, reason: up.blocker ?? 'Cannot upgrade yet' };
    const verdict = { cost: up.cost, to: up.to };
    const endsAt = now + hqBuildSeconds(verdict.to) * 1000;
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
    if (toNumberSafe(get().money) < amount) return false;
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
