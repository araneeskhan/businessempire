/**
 * ONE roster (Phase A, step 2). The home army and the World army were two
 * casts: Enforcers/Sharpshooters/Juggernauts at home, Infantry/Artillery/Armor
 * on the World map, with different names and art for the same jobs. This table
 * is the single list of troop identities; each names the class id it uses on
 * each side. The server still stores World troops under its own ids (merging
 * the storage is Phase C), so this maps ids and never renames server data.
 *
 * Pure, store-free. `rosterIdentity.test.ts` holds the World display names equal to
 * the home names, so the two screens can never drift back into two casts.
 */
import type { TroopClassId } from './troops';
import type { WorldUnit } from './world';

export interface RosterEntry {
  home: TroopClassId;
  /** The World unit id for the same troop, or null while it exists only at home. */
  world: WorldUnit | null;
}

export const ARMY_ROSTER: readonly RosterEntry[] = [
  { home: 'infantry', world: 'infantry' },
  { home: 'ranged', world: 'artillery' },
  { home: 'raider', world: 'raider' },
  { home: 'guard', world: 'warden' },
  { home: 'spy', world: 'spy' },
  { home: 'heavy', world: 'armor' },
  { home: 'air', world: null },
];

const BY_WORLD = new Map(ARMY_ROSTER.filter(r => r.world).map(r => [r.world as WorldUnit, r.home]));

/** The home class (name, portrait, material) a World unit is shown as. */
export function homeClassForWorld(unit: WorldUnit): TroopClassId {
  return BY_WORLD.get(unit) ?? 'infantry';
}

export function worldUnitForHome(id: TroopClassId): WorldUnit | null {
  return ARMY_ROSTER.find(r => r.home === id)?.world ?? null;
}
