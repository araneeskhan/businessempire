import type { WorldAccount, WorldEstate } from './world';

export const RAID_OPT_IN_REQUIRED = 'Enable player raids in your army settings to attack.';

/** Mirrors the server's raid protections; a stronger opponent is allowed on v5+. */
export function raidBlockReason(account: WorldAccount, target: WorldEstate, power: number, now: number): string | null {
  if (target.ally) return 'You cannot raid an alliance member.';
  if (!target.raids) return 'This player has not enabled raids.';
  if (Date.parse(target.shield_until) > now) return 'This player has an active peace shield.';

  const newerProtection = (account.army_expansion_version ?? 0) >= 5;
  const eligible = newerProtection
    ? power <= Math.max(100, target.power * 2)
    : Math.max(power, target.power) <= Math.max(100, Math.min(power, target.power) * 2);
  if (!eligible) return newerProtection
    ? 'This player is protected because their army is much weaker.'
    : 'This opponent is outside the current raid protection range.';

  if (!account.raids) return RAID_OPT_IN_REQUIRED;
  if (Date.parse(account.shield_until) > now) return 'Your peace shield is active. Wait for it to expire before raiding.';
  return null;
}
