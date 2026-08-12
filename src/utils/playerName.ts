/**
 * The single source of truth for what the player is CALLED on screen.
 *
 * These two ideas kept getting conflated, so they're named apart here:
 *
 *   empire name  — what the player named their company (`empireNamee`).
 *                  Player-editable, purely cosmetic, may be blank.
 *   account name — who they are signed in AS (Supabase username, or the local
 *                  part of their email, or "Guest"). Not editable in-game.
 *
 * They were previously resolved inline at each call site with DIFFERENT
 * fallbacks: the Dashboard HUD rendered `empireNamee || 'My Empire'` while the
 * Profile rendered `empireNamee || 'Guest Player'`. A player who skipped
 * naming their empire — which is the default path, since onboarding lets you
 * "Start Without a Name" — therefore saw themselves called two different
 * things on two screens of the same app.
 */

export const DEFAULT_EMPIRE_NAME = 'My Empire';
export const GUEST_ACCOUNT_NAME  = 'Guest';

/** Minimal shape of a Supabase user; avoids importing the SDK type here. */
interface UserLike {
  email?: string | null;
  user_metadata?: { username?: string | null } | null;
}

/** The company name. Always non-empty, always the same string everywhere. */
export function empireName(empireNamee: string | null | undefined): string {
  return (empireNamee ?? '').trim() || DEFAULT_EMPIRE_NAME;
}

/** Who the player is signed in as. Independent of what they named the empire. */
export function accountName(user: UserLike | null | undefined): string {
  if (!user) return GUEST_ACCOUNT_NAME;
  const username = user.user_metadata?.username?.trim();
  if (username) return username;
  const emailLocal = user.email?.split('@')[0]?.trim();
  return emailLocal || GUEST_ACCOUNT_NAME;
}
