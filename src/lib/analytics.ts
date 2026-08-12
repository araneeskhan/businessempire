// ─── Analytics stub ────────────────────────────────────────────────────────────
//
// All analytics calls in the app use this module.  Screens never import any
// analytics SDK directly — same convention as theme/haptics.ts.
//
// The current implementation is a no-op stub that logs in __DEV__.
// To wire a real backend (PostHog, Mixpanel, Amplitude…):
//   1. Install the SDK.
//   2. Call its init in initAnalytics().
//   3. Replace the body of track() with the SDK's event call.
//   Nothing else in the app changes.
//
// ─── Catalogue of tracked events ─────────────────────────────────────────────
//   app_open               {} (once per cold start)
//   onboarding_complete    {}
//   first_property_bought  {}
//   first_prestige         {}
//   level_up               { level: number }
//   crime_tab_unlocked     {}
//   purchase_attempt_failed{ item: string }
//   session_end            { session_length_s: number }
//
// RULE: no PII, no money amounts tied to user identity.

// NOTE: `gameStore` is deliberately NOT imported at module scope. Doing so
// closes the cycle gameStore → propertiesSlice → analytics → gameStore, and
// Metro resolves a cycle by handing whichever module loads second a partially
// initialised copy of the other — so `useGameStore` could be `undefined` here
// at import time depending on entry order. Consent is only ever read while
// firing an event, long after both modules are live, so a lazy require inside
// the function is both correct and enough to break the cycle.
type GameStoreModule = typeof import('../store/gameStore');

// Fired once per cold start regardless of provider
let _appOpenFired = false;

function isConsentGiven(): boolean {
  try {
    const { useGameStore } = require('../store/gameStore') as GameStoreModule;
    return useGameStore.getState().analyticsConsent !== false;
  } catch {
    return true;
  }
}

/** Call once at app init (before providers mount). */
export function initAnalytics() {
  // Nothing to init while analytics is a stub.
  // Insert SDK.init() here when wiring a real provider.
}

/** Fire a single analytics event. Fire-and-forget — never throws. */
export function track(
  event: string,
  props?: Record<string, unknown>,
): void {
  try {
    if (!isConsentGiven()) return;
    if (__DEV__) {
      // eslint-disable-next-line no-console
      console.log('[analytics]', event, props ?? {});
    }
    // TODO: replace with real SDK call, e.g.
    // PostHog.capture(event, props);
  } catch {
    // Never crash the game over an analytics call
  }
}

/** Convenience: fire app_open exactly once per cold start. */
export function trackAppOpen() {
  if (_appOpenFired) return;
  _appOpenFired = true;
  track('app_open');
}
