/**
 * app.config.ts — Expo dynamic config
 *
 * Replaces app.json so we can:
 *   1. Drive versionCode from an env var (CI auto-increment) with a safe local fallback.
 *   2. Inject build-time values (BUILD_NUMBER, RELEASE_CHANNEL) without touching source files.
 *   3. Keep all Android/iOS config in one auditable place.
 *
 * USAGE:
 *   Local dev / preview:    expo start / eas build   (BUILD_NUMBER defaults to 1)
 *   CI release build:       BUILD_NUMBER=42 eas build -p android --profile production
 *
 * The static app.json is no longer used after this file exists. Delete or keep it
 * as a reference — Expo picks up app.config.ts first.
 */

import type { ExpoConfig, ConfigContext } from 'expo/config';

// Auto-increment strategy:
//   CI pipeline sets BUILD_NUMBER=<github run number or monotonic counter>.
//   Local dev: defaults to 1 so `expo start` never fails.
const BUILD_NUMBER = parseInt(process.env.BUILD_NUMBER ?? '1', 10);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,

  // ─── Identity ──────────────────────────────────────────────────────────────
  name:         'Business Empire',       // Display name on home screen
  slug:         'BusinessEmpire',        // Expo project slug (must match EAS project)
  version:      '1.0.0',                 // Semantic version — bump manually per release
  description:  'Build your empire from street hustler to global tycoon.',

  // ─── Display ───────────────────────────────────────────────────────────────
  orientation:        'portrait',
  userInterfaceStyle: 'light',           // Casual 3D style uses light cards on navy BG
  newArchEnabled:     true,              // React Native new architecture (required for RN 0.81)

  // ─── Deep-link scheme ──────────────────────────────────────────────────────
  scheme: 'businessempire',              // businessempire://auth/callback (OAuth redirect)

  // ─── Icons & splash ────────────────────────────────────────────────────────
  icon: './assets/icon.png',             // 1024×1024 PNG, no alpha, no rounded corners (Play does it)

  splash: {
    image:           './assets/splash-icon.png',
    resizeMode:      'contain',
    backgroundColor: '#2D3A5C',          // Match bg.base token — navy splash
  },

  // ─── Android ───────────────────────────────────────────────────────────────
  android: {
    package:        'com.businessempire.app',
    versionCode:    BUILD_NUMBER,         // Integer, monotonically increasing — never reuse

    // SDK versions:
    //   compileSdkVersion 35: highest stable SDK Expo 54 + RN 0.81 officially supports.
    //   targetSdkVersion  35: Play Store requires ≥34 for new apps (2024 requirement).
    //                         Android 36 is a developer preview; Expo 54 does not ship
    //                         tested Gradle configuration for it — upgrade when Expo 55+ does.
    //   minSdkVersion     24: Android 7.0 (2016). Covers 97%+ of active Android devices
    //                         per Play Console stats. Below 24: no Java 8 default methods;
    //                         above 26 would exclude ~5% of the install base needlessly.
    //   (These are set via expo-build-properties plugin below.)

    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',  // 108dp × 108dp safe zone (432×432px+ recommended)
      backgroundColor: '#2D3A5C',                     // Match bg.base — visible in squircle/circle masks
    },

    // Permissions audit (see LAUNCH_CHECKLIST.md for full rationale):
    //   INTERNET           — Supabase API + Sentry: required, expected by Play.
    //   VIBRATE            — expo-haptics: implicit, auto-added by RN.
    //   USE_BIOMETRIC /
    //   USE_FINGERPRINT    — NOT requested; no biometric auth in this app.
    //   CAMERA             — NOT requested; no camera usage.
    //   RECORD_AUDIO       — NOT requested; expo-av is installed but only for future
    //                        background-music playback (no recording). We suppress
    //                        expo-av's auto-inject below.
    //   READ/WRITE_EXTERNAL_STORAGE — NOT requested; no file access needed.
    //   POST_NOTIFICATIONS — NOT requested; no push notifications yet.
    //   ACCESS_FINE_LOCATION       — NOT requested; no location features.
    //
    // Explicit allowlist suppresses any permissions auto-injected by SDKs whose
    // full feature set we don't use (expo-av being the primary offender here).
    permissions: [
      // INTERNET is implicit in React Native; listing it here for clarity.
      'android.permission.INTERNET',
      // VIBRATE is required by expo-haptics' ImpactFeedback API.
      'android.permission.VIBRATE',
      // POST_NOTIFICATIONS — required on Android 13+ (API 33+) for local notifications.
      'android.permission.POST_NOTIFICATIONS',
    ],

    // Edge-to-edge + predictive back (Android 15+)
    edgeToEdgeEnabled:           true,
    predictiveBackGestureEnabled: false,  // Disabled: back-gesture UX not implemented yet

    // Deep-link intent filter for OAuth callback (businessempire://auth/callback)
    intentFilters: [
      {
        action:     'VIEW',
        autoVerify: true,
        data: [{ scheme: 'businessempire' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },

  // ─── iOS ───────────────────────────────────────────────────────────────────
  ios: {
    bundleIdentifier: 'com.businessempire.app',
    supportsTablet:   true,
    // infoPlist: {} — add NSUserTrackingUsageDescription here if/when ATT is needed
  },

  // ─── Web (dev/preview only) ────────────────────────────────────────────────
  web: {
    favicon: './assets/favicon.png',
  },

  // ─── Plugins ───────────────────────────────────────────────────────────────
  plugins: [
    // expo-font — custom Nunito game font
    'expo-font',

    // expo-web-browser — required for OAuth WebBrowser sessions (no config needed)
    'expo-web-browser',

    // expo-audio — background music + SFX. Replaces expo-av, which is deprecated
    // and warns at runtime that it is removed in SDK 54 (the SDK this app is on).
    'expo-audio',

    // expo-build-properties — controls native Gradle/Xcode SDK version settings
    // without ejecting. This is the ONLY place to set compileSdk/targetSdk/minSdk.
    [
      'expo-build-properties',
      {
        android: {
          compileSdkVersion: 35,
          targetSdkVersion:  35,
          minSdkVersion:     24,
          // Gradle 8+ required for AGP 8 (default in Expo 54 builds)
          kotlinVersion: '1.9.24',
        },
        ios: {
          deploymentTarget: '16.0',   // Covers 97%+ of active iOS devices
        },
      },
    ],

    // expo-notifications — local notification scheduling (no remote push infra needed)
    [
      'expo-notifications',
      {
        // Android notification channel used for all game re-engagement notifications
        defaultChannel: 'business-empire',
        sounds: [],      // no custom sounds; use system default
      },
    ],

    // Sentry — crash reporting config plugin (injects upload-sourcemaps into build)
    // NOTE: app.json had a duplicate "@sentry/react-native" entry — removed here.
    // Only the /expo sub-path is the config plugin; the bare package name is not.
    [
      '@sentry/react-native/expo',
      {
        // organization and project are read from SENTRY_ORG / SENTRY_PROJECT env vars
        // during `eas build`. Set them in EAS secrets or .env.local (never commit).
        url: 'https://sentry.io/',
      },
    ],
  ],

  // ─── Extra (runtime-accessible via Constants.expoConfig.extra) ─────────────
  extra: {
    buildNumber: BUILD_NUMBER,
    // eas.projectId is required for EAS Update and EAS Build cloud features.
    // Set this after running `eas init` — it writes the UUID here automatically.
    eas: {
      projectId: '', // TODO: run `eas init` to populate — required before first EAS build
    },
  },
});
