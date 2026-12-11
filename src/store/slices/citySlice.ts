/**
 * The city builder's state: which building stands on which plot, and the local
 * construction queue (Empire HQ levels, city wall levels, placing a building).
 * Rules live in data/cityBuilder.ts; HQ and wall requirements are re-checked
 * by their own owners (`upgradeHQ`, `buildWall`), which push jobs here.
 *
 * Cash is taken when a job starts; the level lands in `tickCityBuilds` when the
 * timer ends — so an app closed mid-build still finishes on the next tick.
 */
import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { toNumberSafe } from '../../lib/num';
import { invalidateDerivedCaches } from '../derived';
import { track } from '../../lib/analytics';
import { hqBucket } from '../../data/telemetry';
import { clampHQLevel, hqLevelDef } from '../../data/empireHQ';
import { CITY_BUILDING, canPlace, cityBuildId, wallBuildSeconds, type CityBuild, type CityBuildingId } from '../../data/cityBuilder';
import { canBuildWall } from '../../data/cityWall';

export interface CitySlice {
  /** plot id → building placed there. Persisted. */
  cityPlots: Record<string, CityBuildingId>;
  /** Local construction jobs still running. Persisted. */
  cityBuilds: CityBuild[];
  /**
   * Starts placing `id` on `plot`. `worldReady` = the player has a World estate.
   * A wall's first level is its placement. Returns the reason on failure.
   */
  placeCityBuilding: (plot: string, id: CityBuildingId, worldReady: boolean) => { ok: true } | { ok: false; reason: string };
  /** Adds a job (used by upgradeHQ / buildWall after their own checks). */
  queueCityBuild: (job: CityBuild) => void;
  /** Finishes every job whose timer has ended. Returns the finished jobs. */
  tickCityBuilds: (now?: number) => CityBuild[];
}

export const createCitySlice: StateCreator<GameState, [], [], CitySlice> = (set, get) => ({
  cityPlots: {},
  cityBuilds: [],

  placeCityBuilding: (plot, id, worldReady) => {
    const s = get();
    const def = CITY_BUILDING[id];
    if (!def) return { ok: false, reason: 'Unknown building' };
    const now = Date.now();
    const wallLevel = s.wallLevel ?? 0;
    const wall = id === 'wall' ? canBuildWall(wallLevel, s.hqLevel ?? 1, toNumberSafe(s.money)) : null;
    const verdict = canPlace({ plot, id, hqLevel: s.hqLevel ?? 1, cash: toNumberSafe(s.money), worldReady,
      plots: s.cityPlots ?? {}, builds: s.cityBuilds, wallCost: wall?.to?.cost, wallLevel, now });
    if (!verdict.ok) return { ok: false, reason: verdict.reason ?? 'Cannot build here' };
    // A wall that already has levels (bought before the city builder) only needs
    // a plot: placed at once, for free, with no builder and no level change.
    if (id === 'wall' && wallLevel > 0) {
      set(st => ({ cityPlots: { ...(st.cityPlots ?? {}), [plot]: 'wall' } }));
      return { ok: true };
    }
    if (wall && !wall.ok) return { ok: false, reason: wall.blocker === 'hq' ? `Needs HQ ${wall.to?.minHQLevel ?? 3}` : 'Not enough cash' };
    if (wall?.ok) {
      const job: CityBuild = { id: cityBuildId(now), kind: 'wall', building: 'wall', plot, toLevel: wall.to.level,
        startedAt: now, endsAt: now + wallBuildSeconds(wall.to.level) * 1000, cost: wall.to.cost };
      set(st => ({ money: st.money.subtract(wall.to.cost), cityBuilds: [...(st.cityBuilds ?? []), job] }));
      return { ok: true };
    }
    const job: CityBuild = { id: cityBuildId(now), kind: 'place', building: id, plot,
      startedAt: now, endsAt: now + def.placeSeconds * 1000, cost: def.placeCost };
    set(st => ({ money: def.placeCost ? st.money.subtract(def.placeCost) : st.money, cityBuilds: [...(st.cityBuilds ?? []), job] }));
    return { ok: true };
  },

  queueCityBuild: job => set(st => ({ cityBuilds: [...(st.cityBuilds ?? []), job] })),

  tickCityBuilds: (now = Date.now()) => {
    const builds = get().cityBuilds ?? [];
    if (!builds.length) return [];
    const done = builds.filter(b => b.endsAt <= now);
    if (!done.length) return [];
    const s = get();
    let hqLevel = s.hqLevel ?? 1, wallLevel = s.wallLevel ?? 0, refund = 0;
    const refunded = new Set<string>();
    const plots = { ...(s.cityPlots ?? {}) };
    for (const job of [...done].sort((a, b) => a.endsAt - b.endsAt)) {
      if (job.kind === 'hq') {
        // An HQ job only ever raises the level by one. A job that no longer
        // matches (an older build, an edited save) is refunded, never applied:
        // skipping levels would skip their requirements.
        const to = job.toLevel ? clampHQLevel(job.toLevel) : 0;
        if (to === hqLevel + 1) hqLevel = to;
        else { refund += Number.isFinite(job.cost) && job.cost > 0 ? job.cost : 0; refunded.add(job.id); }
        continue;
      }
      // Wall levels change raid maths only, never income, so no derived cache
      // needs invalidating for them.
      if (job.kind === 'wall' && job.toLevel) wallLevel = Math.max(wallLevel, job.toLevel);
      if (job.plot && job.building !== 'hq' && !plots[job.plot] && !Object.values(plots).includes(job.building as CityBuildingId))
        plots[job.plot] = job.building as CityBuildingId;
    }
    const raisedHQ = hqLevel > (s.hqLevel ?? 1);
    set(st => ({ hqLevel, wallLevel, cityPlots: plots, cityBuilds: builds.filter(b => b.endsAt > now),
      // A refund returns cash already paid; it is not income (totalEarned untouched).
      ...(refund > 0 ? { money: st.money.add(refund) } : {}) }));
    if (raisedHQ) {
      invalidateDerivedCaches();
      get().logChronicleEvent?.({ message: `HQ upgraded to ${hqLevelDef(hqLevel).title} (level ${hqLevel}).`,
        glyph: 'crown', material: 'gold', tab: 'Dashboard' });
      track('hq_level_up', { bucket: hqBucket(hqLevel) });
    }
    return refunded.size ? done.filter(job => !refunded.has(job.id)) : done;
  },
});
