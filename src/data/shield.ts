// ─────────────────────────────────────────────────────────────────────────────
// NEW-PLAYER SHIELD — pure, store-free.
//
// A fresh account is immune to NPC/warlord raids for 72 hours, anchored on
// `gameStartTime` (account creation) rather than on level or Army unlock — a
// player who takes their time reaching level 15 gets exactly the same grace
// window as one who rushes there, and the anchor is a field that already
// exists and already survives prestige without needing a new mechanism.
//
// The shield breaks PERMANENTLY the moment the player launches their own
// attack — immunity while raiding freely would make the 72h window a
// risk-free farming period instead of a "still learning the game" grace
// period. Once broken it never comes back, even if the 72h window hasn't
// elapsed yet and even across prestige (armyShieldBroken is not in the
// prestige reset list, deliberately — see prestigeSlice.ts).
// ─────────────────────────────────────────────────────────────────────────────

export const SHIELD_DURATION_MS = 72 * 60 * 60 * 1000;

/**
 * Epoch ms the shield lapses, or null if it's permanently gone (broken by the
 * player's own attack). Deliberately NOT a function of `now` — it's a stable
 * value computed once from two persisted fields, which is what makes it safe
 * to push to Supabase and let OTHER players' clients compare against their
 * own clock later, rather than a boolean that only this client can interpret.
 *
 * Note this can be a timestamp in the PAST (the 72h window simply elapsed) —
 * that's intentional. "In the past" and "broken" are different histories a
 * player might want to distinguish later; collapsing both to null here would
 * throw that away for no benefit, since `isShieldedUntil` already treats a
 * past timestamp and a null the same way (both mean "not shielded now").
 */
export function shieldUntil(gameStartTime: number, broken: boolean): number | null {
  if (broken || !Number.isFinite(gameStartTime)) return null;
  return gameStartTime + SHIELD_DURATION_MS;
}

/** Reads back a `shieldUntil` value — this account's own, or a fetched row's. */
export function isShieldedUntil(until: number | null | undefined, now: number): boolean {
  return typeof until === 'number' && until > now;
}

/** Convenience: shielded right now, computed straight from the two source fields. */
export function isShielded(gameStartTime: number, broken: boolean, now: number): boolean {
  return isShieldedUntil(shieldUntil(gameStartTime, broken), now);
}
