/**
 * The single source of truth for what the player is CALLED on screen.
 *
 * These two ideas kept getting conflated, so they're named apart here:
 *
 *   empire name  — what the player named their company (`empireNamee`).
 *                  Player-editable, purely cosmetic, may be blank.
 *   account name — the public player name, never their private email address.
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
export const PLAYER_NAME_MIN = 2;
export const PLAYER_NAME_MAX = 24;
export const EMPIRE_NAME_MIN = 2;
export const EMPIRE_NAME_MAX = 28;
export const PLAYER_BIO_MAX = 80;

export function normalizeIdentityName(value: string): string {
  // eslint-disable-next-line no-control-regex -- Strip controls and bidi overrides from identity input.
  return value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().replace(/\s+/g, ' ');
}

export function playerNameError(value: string): string | null {
  const length = Array.from(normalizeIdentityName(value)).length;
  return length < PLAYER_NAME_MIN || length > PLAYER_NAME_MAX
    ? `Player name must be ${PLAYER_NAME_MIN} to ${PLAYER_NAME_MAX} characters.` : null;
}

export function empireNameError(value: string): string | null {
  const length = Array.from(normalizeIdentityName(value)).length;
  return length < EMPIRE_NAME_MIN || length > EMPIRE_NAME_MAX
    ? `Empire name must be ${EMPIRE_NAME_MIN} to ${EMPIRE_NAME_MAX} characters.` : null;
}

export function normalizePlayerBio(value: string): string {
  // eslint-disable-next-line no-control-regex -- Strip controls and bidi overrides from identity input.
  return Array.from(value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim()).slice(0, PLAYER_BIO_MAX).join('');
}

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
  return 'Player';
}
