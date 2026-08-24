import { supabase } from './supabase';
import { useAuthStore } from '../store/authStore';

/**
 * Supabase auth deep links — the one place that turns a callback URL into a
 * session.
 *
 * It lived inside App.tsx, which meant the only caller was the `Linking`
 * listener. That is not the only way a callback URL arrives: on iOS,
 * `WebBrowser.openAuthSessionAsync` CAPTURES the redirect and returns it as
 * `result.url` without emitting a `Linking` event at all, so Google sign-in
 * had no code path on that platform. Both callers now hand their URL to this
 * function, and it returns whether a session was actually established so the
 * caller can say something when it was not.
 */

/** Cheap shape check. Not validation — the server does that; this catches typos. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

/**
 * Handles `businessempire://auth/callback#access_token=…&type=signup|recovery`.
 *
 * Returns true when a session (or the password-reset form) is now live.
 */
export async function handleAuthDeepLink(url: string): Promise<boolean> {
  // Supabase puts the tokens in the FRAGMENT for implicit-flow callbacks and in
  // a `?code=` QUERY param for PKCE. Reading only the fragment silently ignored
  // every PKCE callback, which is what a project configured for the newer flow
  // sends — so both are handled and neither is assumed.
  const [base, fragment = ''] = url.split('#');
  const query = base.includes('?') ? base.slice(base.indexOf('?') + 1) : '';

  const hash = new URLSearchParams(fragment);
  const search = new URLSearchParams(query);

  const accessToken  = hash.get('access_token')  ?? search.get('access_token');
  const refreshToken = hash.get('refresh_token') ?? search.get('refresh_token');
  const type         = hash.get('type')          ?? search.get('type');
  const code         = search.get('code');

  // A link can also come back carrying only an error (expired link, used link).
  // Reporting nothing at all is what made "I clicked the link and nothing
  // happened" the standard outcome of a stale email.
  const errDesc = hash.get('error_description') ?? search.get('error_description');
  if (errDesc && !accessToken && !code) return false;

  const isRecovery = type === 'recovery';

  /**
   * ⚠️ RESET MODE IS SET **BEFORE** THE SESSION, NEVER AFTER.
   *
   * `setSession` triggers `onAuthStateChange`, whose handler calls the store's
   * `setSession` — which used to clear `passwordResetMode` for any non-null
   * session. A recovery link IS a real session, so the old ordering
   * (setSession, then flip the flag) was a race with a callback that undoes
   * it, and the "set a new password" form frequently never appeared: the
   * player was dropped into the game holding a recovery session and the reset
   * silently did not happen. Flipping the flag first makes the ordering
   * irrelevant, and `authStore.setSession` no longer clears it either — belt
   * and braces, because only one of those two fixes is visible from each file.
   */
  if (isRecovery) useAuthStore.getState().setPasswordResetMode(true);

  try {
    if (accessToken && refreshToken) {
      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken, refresh_token: refreshToken,
      });
      if (error || !data.session) throw error ?? new Error('no session');
      // Recovery deliberately does NOT call the store's setSession: App.tsx
      // routes on `passwordResetMode`, and the `onAuthStateChange` listener
      // already carries the session in.
      if (!isRecovery) useAuthStore.getState().setSession(data.session);
      return true;
    }

    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error || !data.session) throw error ?? new Error('no session');
      if (!isRecovery) useAuthStore.getState().setSession(data.session);
      return true;
    }
  } catch {
    // A failed exchange must not leave the app parked on a reset form for a
    // reset that never started.
    if (isRecovery) useAuthStore.getState().setPasswordResetMode(false);
    return false;
  }

  if (isRecovery) useAuthStore.getState().setPasswordResetMode(false);
  return false;
}
