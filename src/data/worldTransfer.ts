/**
 * Phase C, step 1 — home troops can be sent to the World army.
 *
 * The home Barracks trains with business cash + food/materials/fuel; the World
 * army lives on the server. This moves troops one way, home → World, through
 * `world_home_transfer` (supabase/world_home_transfer.sql). The home army is on
 * the phone, so the server bounds every grant with its own caps; these
 * constants MIRROR that SQL (worldTransfer.test.ts asserts it) so the client
 * refuses early anything the server would reject.
 *
 * Pure and store-free. Drones have no World unit yet and cannot be sent.
 */
import { ARMY_ROSTER } from './rosterIdentity';
import type { TroopClassId } from './troops';
import type { WorldUnit } from './world';

export const TRANSFER_PER_COMMAND = 200;
export const TRANSFER_DAILY = 600;
/** World Barracks level each unit needs before the World can receive it (campaign_unit_costs). */
export const WORLD_UNIT_BARRACKS: Record<WorldUnit, number> = {
  infantry: 1, armor: 2, artillery: 3, spy: 2, raider: 2, warden: 3,
};
export const TRANSFER_PRESETS: readonly number[] = [25, 50, 100, 200];

/** Home classes that have a World unit to land as. */
export const TRANSFERABLE: readonly { home: TroopClassId; world: WorldUnit }[] =
  ARMY_ROSTER.filter((r): r is { home: TroopClassId; world: WorldUnit } => r.world !== null);

export type TransferBlocker = 'none' | 'amount' | 'too_many' | 'home' | 'barracks';

export function transferIssue(input: { world: WorldUnit; count: number; homeHeld: number; worldBarracks: number }): TransferBlocker {
  const n = Number.isFinite(input.count) ? Math.floor(input.count) : 0;
  if (n <= 0) return 'amount';
  if (n > TRANSFER_PER_COMMAND) return 'too_many';
  if (n > Math.max(0, Math.floor(input.homeHeld))) return 'home';
  if ((input.worldBarracks ?? 1) < WORLD_UNIT_BARRACKS[input.world]) return 'barracks';
  return 'none';
}
