import type { StateCreator } from 'zustand';
import { ACHIEVEMENT_DEFS, type AchievementDef } from '../../data/achievements';
import type { GameState } from '../types';

export interface AchievementsSlice {
  unlockedAchievements: string[];
  pendingAchievement: AchievementDef | null;
  dismissAchievement: () => void;
  _checkAchievements: () => void;
}

export const createAchievementsSlice: StateCreator<GameState, [], [], AchievementsSlice> = (set, get) => ({
  unlockedAchievements: [],
  pendingAchievement: null,

  dismissAchievement: () => set({ pendingAchievement: null }),

  _checkAchievements: () => {
    const s = get();
    if (s.unlockedAchievements.length >= ACHIEVEMENT_DEFS.length) return;
    const totalProps = Object.values(s.ownedProperties).reduce((n, p) => n + p.count, 0);
    const checks: Record<string, boolean> = {
      first_purchase: totalProps >= 1,
      earn_1k:        s.totalEarned.gte(1_000),
      earn_100k:      s.totalEarned.gte(100_000),
      earn_1m:        s.totalEarned.gte(1_000_000),
      earn_1b:        s.totalEarned.gte(1_000_000_000),
      earn_1t:        s.totalEarned.gte(1_000_000_000_000),
      own_5:          totalProps >= 5,
      own_25:         totalProps >= 25,
      own_100:        totalProps >= 100,
      hire_manager:   Object.values(s.ownedProperties).some(p => p.hasManager),
      upgrade_5:      s.totalUpgradesDone >= 5,
      buy_upgrade:    s.purchasedUpgrades.length >= 1,
      prestige_1:      s.prestigeCount >= 1,
      space_station:   !!s.ownedProperties['space_station'],
      megayacht:       !!s.ownedProperties['megayacht'],
      private_island:  !!s.ownedProperties['private_island'],
      oil_empire:      !!s.ownedProperties['oil_empire'],
      tech_megacorp:   !!s.ownedProperties['tech_megacorp'],
    };
    // Collect ALL newly earned achievements in one batch (don't break after first)
    const newlyUnlocked: AchievementDef[] = [];
    for (const [id, met] of Object.entries(checks)) {
      if (met && !s.unlockedAchievements.includes(id)) {
        const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
        if (def) newlyUnlocked.push(def);
      }
    }
    if (newlyUnlocked.length === 0) return;

    const totalReward = newlyUnlocked.reduce((sum, d) => sum + d.reward, 0);
    const newIds      = newlyUnlocked.map(d => d.id);
    // Show the highest-reward achievement first in the toast queue
    const toastDef   = newlyUnlocked.reduce((best, d) => d.reward > best.reward ? d : best, newlyUnlocked[0]);

    set(prev => ({
      unlockedAchievements: [...prev.unlockedAchievements, ...newIds],
      // Decimal + number silently string-concatenates (Decimal.valueOf()
      // returns toString(), so `+` coerces to string addition) — this was
      // corrupting money/totalEarned into strings the moment the FIRST
      // achievement unlocked, which is why it crashed so early and so
      // consistently across totally unrelated test runs.
      money:                prev.money.add(totalReward),
      totalEarned:          prev.totalEarned.add(totalReward),
      pendingAchievement:   prev.pendingAchievement ?? toastDef,
    }));
  },
});
