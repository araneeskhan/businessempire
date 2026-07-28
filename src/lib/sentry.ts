// ─── Sentry crash reporting wrapper ───────────────────────────────────────────
//
// All Sentry calls in the app go through this module — screens/hooks never
// import @sentry/react-native directly.  Consent is checked before every call.
//
// Setup: replace SENTRY_DSN with your project's DSN from sentry.io.
// The DSN is not a secret — it's safe to commit.

import * as Sentry from '@sentry/react-native';
import { useGameStore } from '../store/gameStore';

const SENTRY_DSN =
  'https://REPLACE_WITH_YOUR_DSN@oXXXXXX.ingest.sentry.io/XXXXXXX';

export function initSentry() {
  // Skip init if DSN is still a placeholder — avoids the console error in dev
  if (SENTRY_DSN.includes('REPLACE_WITH') || SENTRY_DSN.includes('XXXXXXX')) return;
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
