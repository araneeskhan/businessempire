/**
 * app.config.ts — Expo dynamic config
 *
 * Replaces app.json so we can:
 *   1. Drive versionCode from an env var (CI auto-increment) with a safe local fallback.
 *   2. Inject build-time values (BUILD_NUMBER, RELEASE_CHANNEL) without touching source files.
 *   3. Keep all Android config in one auditable place.
 *
 * USAGE:
 *   Local dev / preview:    expo start / eas build   (BUILD_NUMBER defaults to 8)
 *   CI release build:       BUILD_NUMBER=42 eas build -p android --profile production
 *
 * The static app.json is no longer used after this file exists. Delete or keep it
 * as a reference — Expo picks up app.config.ts first.
 */

import type { ExpoConfig, ConfigContext } from 'expo/config';

// Auto-increment strategy:
//   CI pipeline sets BUILD_NUMBER=<github run number or monotonic counter>.
//   Local dev: defaults to 8. Keep the production EAS profile in sync.
const BUILD_NUMBER = parseInt(process.env.BUILD_NUMBER ?? '8', 10);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,

  // ─── Identity ──────────────────────────────────────────────────────────────
  name:         'Business Empire',       // Display name on home screen
  slug:         'aneesurrehman',         // ⚠️ MUST EQUAL THE SLUG ON THE SERVER, and the
                                         // server's is what `eas init` minted from the
                                         // account name — not something this file gets to
                                         // choose. A mismatch is a hard stop on EVERY eas
                                         // command ("Slug for project identified by
                                         // extra.eas.projectId (X) does not match the slug
                                         // field (Y)"), including `project:info` and every
                                         // build. It is an EAS-side identifier only: it
                                         // appears in the dashboard URL and nowhere in the
                                         // APK, so aligning it here costs nothing. To use a
                                         // nicer one, rename the project on expo.dev FIRST
                                         // and change this line to match it afterwards.
  owner:        'araneeskhans-team',     // EAS account that owns the project — with a
                                         // dynamic config this is NOT inferred, and
                                         // `eas init` asks for it every run until set.
                                         // ⚠️ This is an ORGANISATION, not the login
                                         // username. `owner` must name whoever owns the
                                         // project behind extra.eas.projectId, or every
                                         // command fails with an owner mismatch — being
                                         // logged in as a member of that org is not
                                         // enough on its own.
  version:      '1.0.6',                 // Semantic version — bump manually per release
  description:  'Build your empire from street hustler to global tycoon.',

  // ─── Display ───────────────────────────────────────────────────────────────
  orientation:        'portrait',
  userInterfaceStyle: 'light',           // Casual 3D style uses light cards on navy BG
  newArchEnabled:     true,              // React Native new architecture (required for RN 0.81)

  // ⚠️ ANDROID ONLY. `web` stays because the dev server and the bundle checks
  // run on it (see `lib/adsSdk.web.ts`); iOS is deliberately absent, so Expo
  // does not generate an iOS project and config plugins skip their iOS half.
  // Nothing in this file may grow an `ios` key again without that decision
  // being reversed here first.
  platforms: ['android', 'web'],

  // ─── Deep-link scheme ──────────────────────────────────────────────────────
  scheme: 'businessempire',              // businessempire://auth/callback (OAuth redirect)

  // ─── Icons & splash ────────────────────────────────────────────────────────
  icon: './assets/icon.png',             // 1024×1024 PNG, no alpha, no rounded corners (Play does it)

  // ⚠️ The top-level `splash` key is GONE — it is configured by the
  // expo-splash-screen plugin below instead. Two reasons, both platform facts:
  //
  //   1. On Android 12+ (API 31, i.e. most of the install base) the system
  //      splash screen is mandatory and draws a CENTRED ICON on a solid colour.
  //      A full-bleed 1696×2528 painting cannot be shown there at all, so the
  //      3 MB of key art this slot used to point at was never displayed.
  //   2. Only the plugin exposes `imageWidth`, which is what stops the mark
  //      being scaled by whatever the platform felt like.
  //
  // The painting now has a real home: it is the background of the in-app
  // loading screen in App.tsx, which runs on Android AND web.

  // ─── Android ───────────────────────────────────────────────────────────────
  android: {
    package:        'com.businessempire.app',
    versionCode:    BUILD_NUMBER,         // Integer, monotonically increasing — never reuse

    // SDK versions — ⚠️ THESE MUST MATCH EXPO 54's OWN DEFAULTS (36/36/24).
    //   compileSdkVersion 36: Expo 54 / RN 0.81 ship tested Gradle config for API 36.
    //                         Pinning 35 here is what errored EAS build a1992f1d: the
    //                         ads SDK failed AAR metadata checking with "requires
    //                         libraries and applications that depend on it to compile
    //                         against version 36 or later of the Android APIs".
    //                         These lines restate Expo's defaults rather than override
    //                         them, which is the only safe way to name a toolchain
    //                         version — see the kotlinVersion note below.
    //   targetSdkVersion  36: Play Store requires ≥35 for new apps; 36 satisfies it.
    //   minSdkVersion     24: Android 7.0 (2016). Covers 97%+ of active Android devices
    //                         per Play Console stats. Below 24: no Java 8 default methods;
    //                         above 26 would exclude ~5% of the install base needlessly.
    //   (These are set via expo-build-properties plugin below.)

    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',  // 108dp × 108dp safe zone (432×432px+ recommended)
      backgroundColor: '#0F1A2E',                     // Match midnight navy theme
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

    // The allowlist above does NOT remove what a library injects — verified with
    // `npx expo config --type public`, which resolved RECORD_AUDIO and
    // MODIFY_AUDIO_SETTINGS into the manifest anyway (expo-audio declares them
    // because the same module can record). A microphone permission on the Play
    // listing of an idle game is a Data-safety disclosure and an install-time
    // deterrent for a capability this app never uses, so strip them explicitly.
    //
    // FOREGROUND_SERVICE & FOREGROUND_SERVICE_MEDIA_PLAYBACK are injected by
    // expo-av/expo-audio for background playback. Because this is an idle game
    // that pauses audio when minimized (staysActiveInBackground: false), foreground
    // playback is never used and causes Google Play policy compliance rejections.
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION'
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

  // ─── Web (dev/preview only) ────────────────────────────────────────────────
  web: {
    favicon: './assets/favicon.png',
  },

  // ─── Plugins ───────────────────────────────────────────────────────────────
  plugins: [
    // expo-font — custom Nunito game font
    'expo-font',

    // expo-splash-screen — the launch screen, and the handle App.tsx uses to
    // HOLD it (`preventAutoHideAsync`) until fonts, the persisted session and
    // the onboarding flag have all resolved. Without that hold the native
    // splash tears down the instant the root view mounts, so the first thing a
    // downloaded app showed was a bare spinner on navy for as long as the nine
    // Google fonts took to load.
    [
      'expo-splash-screen',
      {
        image:           './assets/splash-logo.png',
        imageWidth:      200,
        resizeMode:      'contain',
        backgroundColor: '#2D3A5C',   // === surface.bg0, === the loading screen
      },
    ],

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
          compileSdkVersion: 36,
          targetSdkVersion:  36,
          minSdkVersion:     24,
          // ⚠️ NO `kotlinVersion` PIN. Expo 54's expo-modules-core defaults to
          //    2.0.21 and RN 0.81's gradle plugin pins 2.1.20; a hand-pinned
          //    1.9.24 cannot read Kotlin 2.x binary metadata, so every prebuilt
          //    module fails with "compiled with an incompatible version of
          //    Kotlin". Same class of mistake as pinning compileSdk above — do
          //    not re-pin a native toolchain version the framework already ships
          //    a tested one for.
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

    // react-native-google-mobile-ads — writes the AdMob APPLICATION_ID into the
    // native manifest. This is NOT the same value as an ad UNIT id: the SDK
    // crashes on startup if the app id is missing or malformed, which is why it
    // lives here (a build-time manifest fact) rather than in `extra` beside the
    // unit ids (a runtime lookup).
    //
    // ⚠️ The plugin warns *"No 'iosAppId' was provided. The native Google Mobile
    // Ads SDK will crash on iOS without it."* on every config resolve. That is
    // EXPECTED and must not be silenced by inventing an id: this app ships to
    // Android only (`platforms` above), so no iOS target is ever built and there
    // is nothing for the SDK to crash. Writing a placeholder there would be a
    // real crash waiting for whoever turns iOS back on, in exchange for hiding a
    // line of build output.
    //
    // ⚠️ This plugin makes the SDK inject com.google.android.gms.permission.AD_ID.
    // It is required for rewarded ads to fill and must NOT be added to
    // `blockedPermissions` above — blocking it does not make the ads work
    // without tracking, it makes them stop being served. It DOES have to be
    // declared in the Play Console Data-safety form.
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: 'ca-app-pub-3573537168206869~5680122498',

        // Ads are only ever requested from a button the player pressed, so there
        // is nothing to gain from initialising the measurement SDK during app
        // launch — it is startup cost paid on every cold start for a screen most
        // sessions never open.
        delayAppMeasurementInit: true,
      },
    ],
    // Sentry — crash reporting config plugin (injects upload-sourcemaps into build)
    // NOTE: app.json had a duplicate "@sentry/react-native" entry — removed here.
    // Only the /expo sub-path is the config plugin; the bare package name is not.
    [
      '@sentry/react-native/expo',
      {
        url:          process.env.SENTRY_URL ?? 'https://de.sentry.io/',
        organization: process.env.SENTRY_ORG ?? 'businessempire',
        project:      process.env.SENTRY_PROJECT ?? 'android',
      },
    ],
  ],

  // ─── Extra (runtime-accessible via Constants.expoConfig.extra) ─────────────
  extra: {
    buildNumber: BUILD_NUMBER,
    admobAppId: {
      android: 'ca-app-pub-3573537168206869~5680122498',
    },
    adUnitIds: {
      android: 'ca-app-pub-3573537168206869/1412061653',
      androidRewarded: 'ca-app-pub-3573537168206869/1412061653',
      androidRewardedInterstitial: 'ca-app-pub-3573537168206869/9427795819',
    },
    // eas.projectId links this checkout to @araneeskhans-team/aneesurrehman.
    // ⚠️ `eas init` CANNOT write it here — it only patches a static app.json,
    // so against a dynamic app.config.ts it prints the UUID and exits non-zero.
    // That is not a failure to re-run; the project is linked server-side and
    // this line is the whole of the "setup process" the CLI asks for.
    eas: {
      projectId: '1078db87-3622-4600-b94b-04a24b347fa3',
    },
  },
});
