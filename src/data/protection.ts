/**
 * Protect pillar — what the army is FOR in a tycoon game.
 *
 * Cash on hand can be stolen (Vale's raids, rival raids); the Vault cannot.
 * Before this module, the army had no say in Vale's raids at all, and rival
 * raids only ever targeted players who HAD an army — so building troops was
 * what invited attacks. Now:
 *   · raids reach everyone once the Army is open (an empty garrison simply loses),
 *   · a garrison COVERS part of each Vale raid in proportion to its strength.
 *
 * Rules (protection.test.ts):
 *  · cover is a CAPPED multiplier, never a subtraction and never 100% —
 *    banking stays the only full counterplay (the nemesis.ts vault rule);
 *  · zero or corrupt inputs read as zero cover, never as protection.
 */

/** The most a garrison can ever block of a single raid. */
export const MAX_RAID_COVER = 0.75;

/** Fraction of a raid the garrison blocks: linear in defender/raider power, capped. */
export function raidCover(defenderPower: number, raiderPower: number): number {
  const d = Number.isFinite(defenderPower) ? Math.max(0, defenderPower) : 0;
  const r = Number.isFinite(raiderPower) ? Math.max(0, raiderPower) : 0;
  if (d <= 0) return 0;
  if (r <= 0) return MAX_RAID_COVER;
  return Math.min(MAX_RAID_COVER, MAX_RAID_COVER * (d / r));
}

/** Applies cover to an amount the raider would take. Never negative, never more than the take. */
export function coveredTake(take: number, cover: number): number {
  const t = Number.isFinite(take) ? Math.max(0, take) : 0;
  const c = Number.isFinite(cover) ? Math.max(0, Math.min(MAX_RAID_COVER, cover)) : 0;
  return Math.floor(t * (1 - c));
}

export type ProtectionVerdict = 'exposed' | 'partial' | 'guarded';

export interface ProtectionStatus {
  /** Cash a raid can reach. */
  atRisk: number;
  /** Cash in the Vault — never raidable. */
  banked: number;
  cover: number;
  verdict: ProtectionVerdict;
}

export function protectionStatus(input: { cashOnHand: number; vault: number; garrisonPower: number; threatPower: number }): ProtectionStatus {
  const cover = raidCover(input.garrisonPower, input.threatPower);
  return {
    atRisk: Number.isFinite(input.cashOnHand) ? Math.max(0, input.cashOnHand) : 0,
    banked: Number.isFinite(input.vault) ? Math.max(0, input.vault) : 0,
    cover,
    verdict: cover >= MAX_RAID_COVER * 0.95 ? 'guarded' : cover > 0 ? 'partial' : 'exposed',
  };
}
