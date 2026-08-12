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

import * as Sentry from '@sentry/react-native';
import { useGameStore } from '../store/gameStore';

/** Empty when unconfigured — crash reporting then stays off, deliberately. */
export const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';

/** True when crash reporting is actually wired up. Drives the Settings copy. */
export function isCrashReportingConfigured(): boolean {
  return SENTRY_DSN.startsWith('https://')
    && !SENTRY_DSN.includes('REPLACE_WITH'); // preflight-allow: this IS the check
}

export function initSentry() {
  if (!isCrashReportingConfigured()) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    // Don't block startup — events are sent async in the background
    enableNative: true,
    // Only sample 10% of performance traces; 100% of errors
    tracesSampleRate: 0.1,
    // Never attach user PII
    sendDefaultPii: false,
    // Reduce log noise in dev
    debug: __DEV__,
    // Ignore completely benign errors that fire from background JS initialisation
    ignoreErrors: [
      'Non-Error promise rejection',
      'Native module is null',
      'Cannot read property',
    ],
    beforeSend(event) {
      // Respect the in-game consent toggle
      if (!isConsentGiven()) return null;
      return event;
    },
  });
}

function isConsentGiven(): boolean {
  try {
    return useGameStore.getState().analyticsConsent !== false;
  } catch {
    return true; // default allow before store hydrates
  }
}

/** Wrap the root component so Sentry catches unhandled React errors. */
export const SentryWrap = Sentry.wrap;

/** Capture a caught exception with optional extra context. */
export function captureException(
  err: unknown,
  context?: Record<string, unknown>,
) {
  if (!isConsentGiven()) return;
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
  if (!isConsentGiven()) return;
  Sentry.addBreadcrumb({ message, data, level: 'info' });
}

/** Deliberately throw a test exception — call from Settings dev panel to verify Sentry is wired. */
export function triggerTestError() {
  captureException(new Error('[BusinessEmpire] Sentry test error — can ignore'));
}
