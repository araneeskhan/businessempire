/**
 * Wilderness tiles (Dragons of Atlantis' wilds), pure and store-free.
 *
 * Fifteen tiles ring the home city: farmland, quarries and oil fields at
 * levels 1–5. Beat a tile's garrison with troops and you hold it; each held
 * tile adds a share to that resource's production (food, materials or fuel).
 *
 * Three rules, all asserted in wilderness.test.ts:
 *  · A bonus is a CAPPED MULTIPLIER on production, never income and never a
 *    flat grant — the army economy only, and at most WILD_BONUS_CAP per resource.
 *  · How many you can hold comes from the HQ level, the one progression spine.
 *  · Held tiles are never taken back. A new player starts with none; nothing
 *    an existing save owns is touched.
 */
import type { ArmyComposition } from './combat';
import type { ArmyResource } from './armyResources';

export type WildKind = 'farm' | 'quarry' | 'oilfield';
export type WildResource = 'food' | ArmyResource;
export type WildLevel = 1 | 2 | 3 | 4 | 5;

export interface WildKindDef { name: string; resource: WildResource; glyph: 'wheat' | 'wall' | 'barrel'; material: 'green' | 'slate' | 'orange'; }
export const WILD_KINDS: Record<WildKind, WildKindDef> = {
  farm:     { name: 'Farmland', resource: 'food',      glyph: 'wheat', material: 'green' },
  quarry:   { name: 'Quarry',   resource: 'materials', glyph: 'wall',  material: 'slate' },
  oilfield: { name: 'Oil field', resource: 'fuel',     glyph: 'barrel',  material: 'orange' },
};

export interface WildTileDef {
  id: string; kind: WildKind; level: WildLevel; name: string;
  /** The garrison you must beat. Public: wilds can be read without scouting. */
  army: ArmyComposition;
  /** One-way march time; the round trip is twice this. */
  marchSec: number;
}

export interface WildHolding { heldAt: number; }

/** Share added to the tile's resource per level of a held tile (L3 = +15%). */
export const WILD_BONUS_PER_LEVEL = 0.05;
/** Most any one resource can gain from wilds, however many are held. */
export const WILD_BONUS_CAP = 0.5;
/** A failed attack leaves the garrison wary for this long. */
export const WILD_COOLDOWN_SEC = 5 * 60;
/** HQ level that opens each tile level. Level 1 opens with the Army (HQ 2). */
export const WILD_LEVEL_HQ: Record<WildLevel, number> = { 1: 2, 2: 4, 3: 6, 4: 8, 5: 10 };
export const WILD_MAX_HELD = 6;

const MARCH: Record<WildLevel, number> = { 1: 30, 2: 45, 3: 60, 4: 90, 5: 120 };
/** Garrison headcount: level 1 is a first fight for a new Army, level 5 a late-game wall. */
const SIZE: Record<WildLevel, number> = { 1: 30, 2: 90, 3: 240, 4: 650, 5: 1_700 };
/** Each kind has its own garrison mix, so the counter ring matters here too. */
const MIX: Record<WildKind, Partial<Record<keyof ArmyComposition, number>>> = {
  farm:     { infantry: 0.6, raider: 0.3, ranged: 0.1 },
  quarry:   { guard: 0.5, infantry: 0.3, heavy: 0.2 },
  oilfield: { ranged: 0.45, raider: 0.35, guard: 0.2 },
};

function garrison(kind: WildKind, level: WildLevel): ArmyComposition {
  const out: ArmyComposition = { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };
  for (const [unit, share] of Object.entries(MIX[kind]) as [keyof ArmyComposition, number][]) {
    out[unit] = Math.round(SIZE[level] * share);
  }
  // Level 1 is a first fight: no heavy armour yet.
  if (level === 1) out.heavy = 0;
  return out;
}

export const WILD_TILES: readonly WildTileDef[] = (['farm', 'quarry', 'oilfield'] as const).flatMap(kind =>
  ([1, 2, 3, 4, 5] as const).map(level => ({
    id: `wild_${kind}_${level}`, kind, level, name: WILD_KINDS[kind].name,
    army: garrison(kind, level), marchSec: MARCH[level],
  })));
export const WILD_BY_ID: Readonly<Record<string, WildTileDef>> = Object.fromEntries(WILD_TILES.map(t => [t.id, t]));

/** How many tiles the HQ level lets you hold: none before the Army, then one per level, up to six. */
export function wildHoldLimit(hqLevel: number): number {
  if (!Number.isFinite(hqLevel) || hqLevel < 2) return 0;
  return Math.min(WILD_MAX_HELD, Math.floor(hqLevel) - 1);
}

export const wildTileOpen = (tile: WildTileDef, hqLevel: number) => hqLevel >= WILD_LEVEL_HQ[tile.level];
export const wildTileBonus = (tile: WildTileDef) => tile.level * WILD_BONUS_PER_LEVEL;

/** Production bonus per resource from what is held, each capped at WILD_BONUS_CAP. */
export function wildBonuses(held: Readonly<Record<string, WildHolding>> | undefined): Record<WildResource, number> {
  const out: Record<WildResource, number> = { food: 0, materials: 0, fuel: 0 };
  for (const id of Object.keys(held ?? {})) {
    const tile = WILD_BY_ID[id];
    if (tile) out[WILD_KINDS[tile.kind].resource] += wildTileBonus(tile);
  }
  for (const key of Object.keys(out) as WildResource[]) out[key] = Math.min(WILD_BONUS_CAP, Math.round(out[key] * 1e4) / 1e4);
  return out;
}

/** Free hold slots left (limit − held − already marching), never negative. */
export function wildFreeSlots(held: Readonly<Record<string, WildHolding>> | undefined, hqLevel: number, marching = 0): number {
  const count = Object.keys(held ?? {}).filter(id => WILD_BY_ID[id]).length;
  return Math.max(0, wildHoldLimit(hqLevel) - count - marching);
}

/** Why a tile cannot be attacked right now, or null when it can. */
/** `marching` = wild tiles already being marched on, so two marches can't race for the last slot. */
export function wildAttackBlocker(tile: WildTileDef, held: Readonly<Record<string, WildHolding>>, hqLevel: number, marching = 0): 'held' | 'locked' | 'full' | null {
  if (held[tile.id]) return 'held';
  if (!wildTileOpen(tile, hqLevel)) return 'locked';
  if (Object.keys(held).filter(id => WILD_BY_ID[id]).length + marching >= wildHoldLimit(hqLevel)) return 'full';
  return null;
}

/** Keeps only real tiles with a sane timestamp — for save loading. */
export function sanitizeWildTiles(raw: unknown): Record<string, WildHolding> {
  const out: Record<string, WildHolding> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const at = (value as { heldAt?: unknown } | null)?.heldAt;
    if (WILD_BY_ID[id] && typeof at === 'number' && Number.isFinite(at) && at > 0) out[id] = { heldAt: at };
  }
  return out;
}
