/**
 * The city wall — the home army's fortification (Phase B, Dragons-style).
 *
 * Pure and store-free. One persisted number, `wallLevel` (0 = no wall), bought
 * with business cash, each level opened by the Empire HQ spine. It does two
 * things, both ONLY when the empire is defending a rival army raid at home:
 *
 *   1. defense — adds `defenseBonus` to the garrison's defense multiplier,
 *      on top of research, heroes and the home edge in combat.ts;
 *   2. loot guard — a raid that still breaks through takes `lootGuard` less
 *      cash than it would have. So a wall is worth having even for an empire
 *      whose troops are out marching.
 *
 * It never adds income, never touches the vault (which raids cannot reach
 * anyway) and never scales with income — prices follow the HQ ladder's flat
 * costs, the same anchor every other spine purchase uses.
 */
import { HQ_LEVELS } from './empireHQ';

export interface WallLevelDef {
  level: number;
  /** Empire HQ level that opens this wall level. */
  minHQLevel: number;
  /** Cash to build this level from the one below. */
  cost: number;
  /** Added to defenseMult when defending at home (0.06 = +6%). */
  defenseBonus: number;
  /** Fraction of cash a winning raider would have taken that the wall keeps. */
  lootGuard: number;
}

export const WALL_DEFENSE_STEP = 0.06;
export const WALL_LOOT_GUARD_STEP = 0.05;
export const MAX_WALL_LEVEL = 10;
/** A wall level costs this share of the HQ upgrade that opens it. */
export const WALL_COST_SHARE = 0.4;
/** Wall level L opens at HQ level L + WALL_HQ_OFFSET (Army opens at HQ 2). */
export const WALL_HQ_OFFSET = 2;

function hqCost(level: number): number {
  return HQ_LEVELS.find(l => l.level === level)?.cost ?? 0;
}

export const WALL_LEVELS: readonly WallLevelDef[] = Array.from({ length: MAX_WALL_LEVEL }, (_, i) => {
  const level = i + 1;
  const minHQLevel = level + WALL_HQ_OFFSET;
  return {
    level,
    minHQLevel,
    cost: Math.round(hqCost(minHQLevel) * WALL_COST_SHARE),
    defenseBonus: WALL_DEFENSE_STEP * level,
    lootGuard: WALL_LOOT_GUARD_STEP * level,
  };
});

export function clampWallLevel(level: unknown): number {
  const n = typeof level === 'number' && Number.isFinite(level) ? Math.floor(level) : 0;
  return Math.min(MAX_WALL_LEVEL, Math.max(0, n));
}

export function wallAt(level: number): WallLevelDef | null {
  const l = clampWallLevel(level);
  return l === 0 ? null : WALL_LEVELS[l - 1];
}

export function nextWall(level: number): WallLevelDef | null {
  const l = clampWallLevel(level);
  return l >= MAX_WALL_LEVEL ? null : WALL_LEVELS[l];
}

export function wallDefenseBonus(level: number): number {
  return wallAt(level)?.defenseBonus ?? 0;
}

export function wallLootGuard(level: number): number {
  return wallAt(level)?.lootGuard ?? 0;
}

/** Cash a breaking raid takes once the wall has kept its share. */
export function lootAfterWall(stolen: number, level: number): number {
  const s = Number.isFinite(stolen) ? Math.max(0, stolen) : 0;
  return Math.floor(s * (1 - wallLootGuard(level)));
}

export type WallVerdict =
  | { ok: true; to: WallLevelDef }
  | { ok: false; blocker: 'max' | 'hq' | 'cash'; to: WallLevelDef | null };

/** Whether the next wall level can be built now. The store re-checks with this; it never trusts the caller. */
export function canBuildWall(level: number, hqLevel: number, cash: number): WallVerdict {
  const to = nextWall(level);
  if (!to) return { ok: false, blocker: 'max', to: null };
  if ((Number.isFinite(hqLevel) ? hqLevel : 1) < to.minHQLevel) return { ok: false, blocker: 'hq', to };
  if (!(cash >= to.cost)) return { ok: false, blocker: 'cash', to };
  return { ok: true, to };
}
