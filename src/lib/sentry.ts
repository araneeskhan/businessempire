// ─── Sentry crash reporting wrapper ───────────────────────────────────────────
//
// All Sentry calls in the app go through this module — screens/hooks never
// import @sentry/react-native directly.  Consent is checked before every call.
//
// Setup: set EXPO_PUBLIC_SENTRY_DSN to your project's DSN from sentry.io —
// in `.env` for local runs, or as an EAS build secret for release builds.
// The DSN is not a secret (it only permits writing events), which is why it is
// safe to expose via an EXPO_PUBLIC_ variable.
//
// It used to be a hard-coded placeholder string. That is a trap: `initSentry`
// silently no-ops on a placeholder, so a release build shipped with crash
// reporting OFF while the in-app Privacy Policy told players their crash data
// was being collected — the app's stated data practices and its real ones
// disagreed, which is exactly what a store Data Safety declaration is audited
// against. Reading it from the environment means enabling it is a build-config
// change, and `npm run preflight` fails the release if it is still unset.
//
// ⚠️ A DEV BUILD DOES NOT REPORT unless EXPO_PUBLIC_SENTRY_DEV=1.
// Shipping without that gate meant every dev server pointed at the production
// project, and it does not send anything resembling a crash: Metro compile
// errors from a half-saved file (`TransformError ... Expected corresponding
// JSX closing tag`, carrying the developer's own `F:\...` paths), Fast Refresh
// hook-count mismatches (`Rendered more hooks than during the previous
// render`), and values poked into the store from a debugger — none of which
// any player ever experienced. Measured on this project: 950 of 950 events in
// one week were dev-origin, every non-sample issue had 0 affected users, and
// they arrived in a single afternoon spike. The cost is not just noise — it
// buries real reports, burns the free-tier quota, and makes Sentry's
// "Escalating" flag meaningless.

import * as Sentry from '@sentry/react-native';
import { useGameStore } from '../store/gameStore';

/** Empty when unconfigured — crash reporting then stays off, deliberately. */
export const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';

/**
 * Opt-in escape hatch for verifying the wiring from a dev server.
 *
 * Off by default — see `initSentry`. Set `EXPO_PUBLIC_SENTRY_DEV=1` in `.env`
 * for the one session where you need to confirm events actually arrive, then
 * take it back out.
 */
const SENTRY_DEV_OPT_IN = process.env.EXPO_PUBLIC_SENTRY_DEV === '1';
let initialized = false;

/** True when a usable DSN is present. Says nothing about whether this BUILD
 *  reports — for that, use `isCrashReportingActive()`. */
export function isCrashReportingConfigured(): boolean {
  return SENTRY_DSN.startsWith('https://')
    && !SENTRY_DSN.includes('REPLACE_WITH'); // preflight-allow: this IS the check
}

/**
 * Whether events will really be sent from THIS build. Configured is not enough:
 * a dev build stays silent unless explicitly opted in. See `initSentry`.
 */
export function isCrashReportingActive(): boolean {
  return isCrashReportingConfigured() && (!__DEV__ || SENTRY_DEV_OPT_IN);
}

export function initSentry() {
  if (initialized || !isCrashReportingActive()) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    /**
     * ⚠️ WITHOUT THIS, DEV SESSIONS ARE INDISTINGUISHABLE FROM REAL CRASHES.
     * Even with the `__DEV__` gate above there is the opt-in path, and an
     * un-tagged event from a laptop looks exactly like one from a player's
     * phone. Tagging is what makes the dashboard filterable at all.
     */
    environment: __DEV__ ? 'development' : 'production',
    // Don't block startup — events are sent async in the background
    enableNative: true,
    // Only sample 10% of performance traces; 100% of errors
    tracesSampleRate: 0.1,
    // Never attach user PII
    sendDefaultPii: false,
    // Reduce log noise in dev
    debug: __DEV__,
    /**
     * ⚠️ KEEP THIS LIST TINY, AND NEVER PUT A TYPE-ERROR PREFIX IN IT.
     *
     * It used to carry `'Cannot read property'`, which Sentry substring-matches
     * — so every `Cannot read property 'x' of undefined` in the app was thrown
     * away before it was ever recorded. That is not noise; in a JS app it is
     * the single most common way a real crash presents, and the one class of
     * bug crash reporting exists to catch. It also held `'Native module is
     * null'`, which in a RELEASE build means a module failed to link — a
     * shipping-blocker silently discarded. Both are gone.
     *
     * What is left is genuinely not an error: a library rejecting a promise
     * with a non-Error value, which carries no stack and no message worth
     * reading.
     */
    ignoreErrors: [
      'Non-Error promise rejection',
    ],
    beforeSend(event) {
      // Respect the in-game consent toggle
      if (!isConsentGiven()) return null;
      return event;
    },
  });
  initialized = true;
}

function isConsentGiven(): boolean {
  try {
    return useGameStore.getState().analyticsConsent !== false;
  } catch {
    return true; // default allow before store hydrates
  }
}

/** Wrap the root component so Sentry catches unhandled React errors. */
export const SentryWrap: typeof Sentry.wrap = (component, options) =>
  initialized ? Sentry.wrap(component, options) : component;

/** Capture a caught exception with optional extra context. */
export function captureException(
  err: unknown,
  context?: Record<string, unknown>,
) {
  if (!initialized || !isConsentGiven()) return;
  Sentry.withScope(scope => {
    if (context) scope.setExtras(context);
    Sentry.captureException(err);
  });
}

/** Add a navigation or lifecycle breadcrumb (shows in Sentry issue timeline). */
export function addBreadcrumb(
  message: string,
  data?: Record<string, unknown>,
) {
  if (!initialized || !isConsentGiven()) return;
  Sentry.addBreadcrumb({ message, data, level: 'info' });
}

/**
 * Deliberately report a test exception — to verify Sentry is wired.
 *
 * Returns whether it was actually SENT. In a dev build without the opt-in this
 * is a no-op, and a test button that silently does nothing is worse than no
 * button: it reads as "Sentry is broken" when the truth is "this build does not
 * report, on purpose".
 */
export function triggerTestError(): boolean {
  if (!isCrashReportingActive()) return false;
  captureException(new Error('[BusinessEmpire] Sentry test error — can ignore'));
  return true;
}
