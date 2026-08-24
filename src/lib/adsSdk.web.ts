/**
 * The web twin of `adsSdk.ts`. It exists to be EMPTY.
 *
 * ⚠️ NOTHING IN THIS FILE MAY NAME `react-native-google-mobile-ads`, in an
 * import, a `require`, or a lazy one inside a branch that never runs. Metro
 * resolves requires statically, so merely writing the specifier here would pull
 * the package into the web graph — where `ads/BannerAd.js` reaches
 * `react-native/Libraries/Utilities/codegenNativeComponent` and the bundler
 * stops with "Importing native-only module ... on web". That is a BUILD-time
 * failure: no runtime guard, platform check or try/catch can reach it. The
 * whole mechanism is that this file mentions the package nowhere at all.
 *
 * There is no web AdMob path to fill in later either. `react-native-google-
 * mobile-ads` wraps the iOS and Android SDKs; the browser equivalent is AdSense
 * or GPT, a different product with a different contract. Web falls through to
 * the simulated provider in `rewardedAds.ts`, which is correct — the dev-server
 * session this app is developed in is a browser, and the simulation is what
 * makes the boost buttons exercisable there.
 */

/** Always false on web: there is no native binary to link against. */
export function nativeAdsLinked(): boolean {
  return false;
}

/** Always null on web. See the header for why there is no fallback path. */
export function loadAdsSdk(): any | null {
  return null;
}
