import { create }     from 'zustand';
import { Session, User } from '@supabase/supabase-js';
import AsyncStorage  from '@react-native-async-storage/async-storage';
import { supabase }  from '../lib/supabase';
import { throttledStorage } from './throttledStorage';

const SUPABASE_URL         = 'https://jdufheeprissdcobwuuo.supabase.co';
const DELETE_ACCOUNT_URL   = `${SUPABASE_URL}/functions/v1/delete-account`;

/**
 * Guest mode has to outlive the process. A guest has no Supabase session, so
 * without this flag `isGuest` came back false on every cold start and App.tsx
 * routed a player with a perfectly good local save to the sign-in wall — the
 * exact gate the guest flow exists to avoid. Cleared whenever the player
 * really does leave guest mode (sign-in, sign-out, delete, erase).
 */
export const GUEST_KEY = 'is_guest';

// ─── helpers ──────────────────────────────────────────────────────────────────

/**
 * Wipe all local persisted state (Zustand save + Supabase auth tokens).
 * Used by both deleteAccount and eraseLocalData so the logic is in one place.
 */
async function clearLocalData(): Promise<void> {
  // Reset the LIVE in-memory store first. Rehydrating against empty storage
  // does NOT do this — zustand's default merge is `{...current, ...undefined}`,
  // a no-op, so the running app would keep showing whoever's progress was
  // here right up until the process restarts. resetGameToFresh() replaces
  // the state outright with the store's original defaults (with timestamps
  // re-stamped to now).
  // Dynamic import avoids the circular-dep warning at module load time.
  const { resetGameToFresh, useGameStore } = await import('./gameStore');
  const original = useGameStore.getState();
  resetGameToFresh();
  // Clear the persisted key too — resetGameToFresh's own set() call already
  // re-persists the fresh state, but belt-and-suspenders in case that write
  // hasn't flushed yet.
  try { await throttledStorage.removeItem('business-empire-v2'); }
  catch (error) { useGameStore.setState(original, true); throw error; }
  // Clear any onboarding / misc keys we may have written.
  await AsyncStorage.removeItem('onboarding_done').catch(() => {});
  // Guest mode is part of "who is playing on this device" — a wipe must clear
  // it too, or the next launch silently resumes as a guest.
  await AsyncStorage.removeItem(GUEST_KEY).catch(() => {});
}

// ─── store ────────────────────────────────────────────────────────────────────

interface AuthState {
  session:           Session | null;
  user:              User | null;
  isGuest:           boolean;
  guestSignInOpen:   boolean;
  loading:           boolean;
  passwordResetMode: boolean;
  authError:         string;
  setAuthError:      (message: string) => void;
  setSession:           (session: Session | null) => void;
  setGuest:             () => void;
  /** Opens authentication without changing guest identity or local progress. */
  openGuestSignIn:      () => void;
  closeGuestSignIn:     () => void;
  /** Re-applies persisted guest mode on cold start. See GUEST_KEY. */
  restoreGuest:         () => Promise<void>;
  setPasswordResetMode: (v: boolean) => void;
  /**
   * Signs out and wipes this device.
   *
   * Resolves FALSE when the final cloud save failed and nothing was done, so
   * the caller can offer the choice rather than silently destroying progress.
   * Pass `force` once the player has been told and said yes anyway.
   */
  signOut:              (opts?: { force?: boolean }) => Promise<boolean>;
  /**
   * Authenticated path — calls the `delete-account` Edge Function (which uses
   * the service-role key), then clears local state and signs out.
   * Throws on network / server errors so the caller can show a toast.
   */
  deleteAccount:  () => Promise<void>;
  /**
   * Guest / local-only path — clears AsyncStorage and resets game state
   * without touching any server.
   */
  eraseLocalData: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  session:           null,
  user:              null,
  isGuest:           false,
  guestSignInOpen:   false,
  loading:           true,
  passwordResetMode: false,
  authError:         '',
  setAuthError:      (authError) => set(state => ({ authError,
    guestSignInOpen: authError && !state.session ? true : state.guestSignInOpen,
  })),

  setSession: (session) => set(state => {
    // Signing IN genuinely ends guest mode. A NULL session must not: this same
    // setter runs on the initial `getSession()` resolve and on every
    // `onAuthStateChange` INITIAL_SESSION event, both of which hand back null
    // for a guest — so clearing the flag here immediately undid the restore
    // below and bounced the player to AuthScreen anyway.
    if (session) AsyncStorage.removeItem(GUEST_KEY).catch(() => {});
    return {
      session,
      user:              session?.user ?? null,
      loading:           false,
      isGuest:           session ? false : state.isGuest,
      guestSignInOpen:   session ? false : state.guestSignInOpen,
      authError:         session ? '' : state.authError,
      /**
       * ⚠️ A SESSION DOES NOT CLEAR RESET MODE.
       *
       * This used to read `session ? false : state.passwordResetMode`, and a
       * recovery link IS a real session — so `setSession` on the recovery
       * token, and then the `onAuthStateChange` callback it triggers, both
       * raced to switch the reset form back off. The player was dropped into
       * the game holding a recovery session and the "set a new password"
       * form frequently never appeared. Only an explicit
       * `setPasswordResetMode(false)` (the update succeeded, or the player
       * backed out) and a sign-out end reset mode now.
       */
      passwordResetMode: session ? state.passwordResetMode : false,
    };
  }),

  setGuest: () => {
    AsyncStorage.setItem(GUEST_KEY, 'true').catch(() => {});
    set({ isGuest: true, loading: false, session: null, user: null, guestSignInOpen: false, authError: '' });
  },

  openGuestSignIn: () => set(state => state.isGuest && !state.session
    ? { guestSignInOpen: true } : {}),
  closeGuestSignIn: () => set({ guestSignInOpen: false }),

  /**
   * Cold-start restore. Call only after `getSession()` came back empty — a real
   * session always wins over the guest flag.
   */
  restoreGuest: async () => {
    const wasGuest = await AsyncStorage.getItem(GUEST_KEY).catch(() => null);
    // A real login can finish while storage is being read. Never replace it.
    set(state => state.session ? {} : {
      isGuest: state.isGuest || wasGuest === 'true', loading: false,
    });
  },

  setPasswordResetMode: (v) => set({ passwordResetMode: v }),

  /**
   * ⚠️ THE FINAL SAVE HAPPENS BEFORE THE WIPE, AND THE WIPE IS CONDITIONAL.
   *
   * Signing out clears local progress — it has to, or the next player on this
   * device inherits this account's empire. That makes the last upload the only
   * copy, and the Settings dialog asserted it existed ("Your progress is saved
   * to the cloud") without ever checking. It does not always exist: the cloud
   * table can 403 on a project whose RLS policies were never applied, and a
   * player on a bad connection can be hours behind. In both cases the old code
   * deleted the only remaining copy of the save while telling them it was safe.
   *
   * So: push first, and if the push fails, do nothing at all and say so. The
   * player can retry, or force it having been told exactly what they lose.
   * Nothing here is guesswork — `pushSave` already returns a boolean precisely
   * because it never throws.
   */
  signOut: async (opts) => {
    try {
    const uid = useAuthStore.getState().user?.id;
    if (uid && !opts?.force) {
      const { pushSave } = await import('../hooks/useCloudSync');
      const ok = await pushSave(uid).catch(() => false);
      if (!ok) return false;
    }
    // Clear before signOut so the sign-out does not race with the rehydrate —
    // the ordering deleteAccount and eraseLocalData already use.
    await clearLocalData();
    await supabase.auth.signOut();
    set({ session: null, user: null, isGuest: false, guestSignInOpen: false, loading: false, passwordResetMode: false, authError: '' });
    return true;
    } catch { return false; }
  },

  deleteAccount: async () => {
    // 1. Get the current JWT — required by the Edge Function to verify identity.
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Not authenticated');

    // 2. Call the Edge Function. It verifies the JWT, deletes the DB rows,
    //    then deletes the auth user via the service-role admin API.
    const res = await fetch(DELETE_ACCOUNT_URL, {
      method:  'POST',
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
        'Content-Type':  'application/json',
      },
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { error?: string };
      throw new Error(body.error ?? `Server error (HTTP ${res.status})`);
    }

    // 3. Clear local persisted state so the next session starts fresh.
    await clearLocalData();

    // 4. Sign out the Supabase client session (clears tokens from AsyncStorage).
    //    Do this AFTER clearLocalData so the signOut doesn't race with rehydrate.
    await supabase.auth.signOut().catch(() => {});

    // 5. Update auth store — App.tsx will react and route to AuthScreen.
    set({ session: null, user: null, isGuest: false, guestSignInOpen: false, loading: false, passwordResetMode: false, authError: '' });
  },

  eraseLocalData: async () => {
    // Guest-only path: no server call, just wipe the device.
    await clearLocalData();
    // Sign out any lingering session (should be none in guest mode, but be safe).
    await supabase.auth.signOut().catch(() => {});
    set({ session: null, user: null, isGuest: false, guestSignInOpen: false, loading: false, passwordResetMode: false, authError: '' });
  },
}));

// ─────────────────────────────────────────────────────────────────────────────
// DEV-ONLY store handle — the auth-side counterpart of __GAME_STORE__.
//
// Stripped from release builds by the __DEV__ guard. Exists so an automated
// browser session can reach the sign-in / sign-up screen, which is otherwise
// unreachable once onboarding has flipped the player to guest mode. Never
// referenced by app code.
//
//   __AUTH_STORE__.getState().signOut()
// ─────────────────────────────────────────────────────────────────────────────
if (__DEV__) {
  (globalThis as unknown as Record<string, unknown>).__AUTH_STORE__ = useAuthStore;
}
