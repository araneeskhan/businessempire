/**
 * The ONE place `react-native-google-mobile-ads` is named.
 *
 * ⚠️ THIS FILE HAS A `.web.ts` TWIN, AND THAT IS THE ENTIRE POINT.
 *
 * A runtime guard cannot keep a package out of a bundle. Metro resolves every
 * `require()` it can see STATICALLY, so `require('react-native-google-mobile-ads')`
 * inside a `try` — or behind a `Platform.OS === 'web'` early return, or behind a
 * TurboModule probe — is still followed at bundle time and still pulls the whole
 * package into the graph. On web that graph reaches
 *
 *   ads/BannerAd.js
 *     -> specs/components/GoogleMobileAdsBannerViewNativeComponent.ts
 *       -> react-native/Libraries/Utilities/codegenNativeComponent
 *
 * and the bundler stops with "Importing native-only module ... on web". The
 * failure is at BUILD time, so no amount of correct runtime branching reaches
 * it. Metro's platform extension resolution is the mechanism that does: on web
 * it picks `adsSdk.web.ts`, which names no native package, and the dependency
 * is never walked.
 *
 * Keep the import site here and nowhere else. `rewardedAds.ts` imports this
 * module, so adding a second direct `require` of the ads package anywhere in
 * `src/` re-breaks the web bundle even though every runtime guard still reads
 * correctly.
 */
import { TurboModuleRegistry } from 'react-native';

/**
 * Is the AdMob native binary actually in this app?
 *
 * ⚠️ PROBE FIRST, REQUIRE SECOND — A MISSING SDK THROWS, IT DOES NOT RETURN.
 *
 * `react-native-google-mobile-ads` calls `TurboModuleRegistry.getEnforcing` at
 * MODULE SCOPE, in seven separate spec files, all of which are pulled in by its
 * entry point. `getEnforcing` throws when the module is absent (`get` is the
 * variant that returns null). So requiring the package in a build that has not
 * been through `expo prebuild` does not miss quietly — it detonates with
 *
 *   Invariant Violation: TurboModuleRegistry.getEnforcing(...):
 *   'RNGoogleMobileAdsModule' could not be found.
 *
 * ⚠️ INSTALLING THE PACKAGE IS WHAT MADE THAT REACHABLE. Before `npx expo
 * install` there was nothing to resolve, so the require failed at RESOLUTION —
 * a silent, catchable miss. Afterwards the require resolves fine and then blows
 * up from INSIDE the package, while its module graph is being evaluated, which
 * is reported to the dev server regardless of who catches it downstream. The
 * symptom appeared the moment the dependency was added and looked like the
 * adapter had stopped working, when nothing about the adapter had changed.
 *
 * Expo Go can never contain this binary, and neither can a dev client built
 * before the package was installed, so this is the NORMAL state of a dev-server
 * session rather than an edge case. Probing with `get` keeps the package from
 * being evaluated at all in that state, which is the difference between a red
 * error on every launch and a clean fall through to the simulated provider.
 *
 * The name is the same on both platforms and on both architectures (`get` falls
 * back to `NativeModules` off the bridgeless path), so one probe covers every
 * build this app can produce.
 */
export function nativeAdsLinked(): boolean {
  try {
    return TurboModuleRegistry?.get?.('RNGoogleMobileAdsModule') != null;
  } catch {
    return false;
  }
}

/**
 * Resolves the SDK, or null when the native binary is not in this build.
 *
 * The try/catch stays as a backstop even with the probe in front of it: the
 * probe answers "is the core module registered", and a partially linked build
 * (one spec present, another not) would still throw on require. Belt and braces
 * is cheap; a crash on launch is not.
 */
export function loadAdsSdk(): any | null {
  if (!nativeAdsLinked()) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
    const mod = require('react-native-google-mobile-ads');
    return mod?.RewardedAd ? mod : null;
  } catch {
    return null;
  }
}
