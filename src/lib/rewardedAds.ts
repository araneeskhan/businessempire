/**
 * The rewarded-video adapter.
 *
 * One module, one job: hand the rest of the app a promise that resolves to
 * "the player earned the reward" or "they did not", and keep every detail of
 * which ad network we happen to be using on this side of it. Nothing outside
 * this file imports an ad SDK.
 *
 * ⚠️ THE REWARD IS GRANTED ON THE EARNED CALLBACK. NOTHING ELSE.
 *
 * Not on `show()` resolving, not on the ad closing, not on a timer, not
 * optimistically with a rollback. Every network draws the line in the same
 * place — AdMob's `EARNED_REWARD`, and its server-side verification if it is
 * turned on — because "the ad appeared" and "the user watched the ad" are
 * different events and only the second one is paid for. Granting on close is
 * also the single most common way a rewarded integration turns into fraud:
 * open, background the app, come back to a coin. `showRewardedAd` therefore
 * tracks `earned` as its own flag and the close handler only ever REPORTS it.
 *
 * ⚠️ THE SDK IS LOADED LAZILY, AND ITS ABSENCE IS NOT AN ERROR.
 *
 * `react-native-google-mobile-ads` is a native module: it does not exist in
 * Expo Go, does not exist on react-native-web, and does not exist in any
 * build that has not been through prebuild — installing the npm package is
 * not the same thing as having the native module (see SETUP below). A
 * top-level import would therefore break the dev server, the
 * web build and every test in the suite — so the require is inside a try and a
 * missing SDK degrades to `SimulatedProvider`, which is a real, honest, 100%
 * offline stub rather than an auto-grant.
 *
 * The stub still makes the player wait and still routes through the same
 * earned/dismissed logic, so the game code is exercised identically in dev and
 * in production. It is gated on `__DEV__`: a release build with no ad SDK
 * reports "unavailable" and the UI says so, because silently minting coins in
 * a shipped app is exactly the money-printer this system is designed around.
 *
 * ── SETUP — 1-3 are DONE; 4 and 5 need a build machine, not this file ─────
 *
 *   1. ✅ AdMob app + ad units exist. Android app id and both unit ids are
 *         already in `app.config.ts` → `extra` (see `adUnitId` below).
 *   2. ✅ react-native-google-mobile-ads is installed, pinned EXACTLY to 16.0.2.
 *         ⚠️ That pin is load-bearing and must not be widened to `~` or `^`.
 *         The library hardcodes its `play-services-ads` version in its OWN
 *         package.json (no gradle override exists), and from 16.0.3 onward that
 *         SDK is compiled with a Kotlin newer than the one RN 0.81 pins — which
 *         fails the build outright, because a Kotlin compiler cannot read
 *         metadata newer than itself. See CLAUDE.md for the measured table.
 *   3. ✅ The config-plugin entry is in `app.config.ts` → `plugins`. That is
 *         what writes `com.google.android.gms.ads.APPLICATION_ID` into the
 *         native manifest; the SDK crashes at launch without it, and it is a
 *         DIFFERENT value from either ad unit id.
 *   4. ⬜ npx expo prebuild --clean && eas build   ← Expo Go cannot run this.
 *         Until then the probe in `adsSdk.ts` finds no native module, the
 *         package is never required, and this file runs on the stub — which
 *         is correct, labelled and silent. It must stay silent: the probe
 *         exists because requiring the package without the binary throws an
 *         Violation loudly enough to look like a crash.
 *   5. ⬜ Play Console: the SDK adds `com.google.android.gms.permission.AD_ID`.
 *         That is a Data-safety disclosure (advertising ID), and this app's
 *         `android.blockedPermissions` list must NOT block it or ads break.
 *
 * This app ships to ANDROID ONLY (`platforms` in app.config.ts), so `adUnitId`
 * has one key family rather than a per-OS lookup. Development uses test units;
 * release builds require configured units. A missing SDK only uses the stub
 * in development.
 *
 * Until step 4 happens, everything below still runs — on the stub.
 */
import { Platform } from 'react-native';
import { getAdPresentation, setAdPresentation } from './adPresentation';

import { loadAdsSdk } from './adsSdk';
import Constants from 'expo-constants';

export type AdResult =
  /** The network reported EARNED. The only outcome that pays. */
  | { status: 'earned' }
  /** Shown, then closed early. Not an error — the player changed their mind. */
  | { status: 'dismissed' }
  /** No fill, no network, no SDK. Distinct from `dismissed` on purpose. */
  | { status: 'unavailable'; reason: string }
  /** The SDK threw. Also distinct: it is the only one worth logging. */
  | { status: 'error'; reason: string };

interface AdProvider {
  readonly name: string;
  show(): Promise<AdResult>;
}

// ── the real one ─────────────────────────────────────────────────────────────

/**
 * The two formats, and why the distinction is load-bearing.
 *
 * `rewarded` is OPT-IN: the player pressed a button that named the reward. The
 * grant is contingent on `earned`, and refusing to watch costs nothing.
 *
 * `rewardedInterstitial` appears at a natural break WITHOUT being asked for. It
 * is used in exactly one place — the level-up celebration — and the reward there
 * is granted BEFORE the ad and is not contingent on it. Making an un-requested
 * video the price of a reward the player already earned is the pattern this
 * module exists to keep out of the game.
 */
export type AdFormat = 'rewarded' | 'rewardedInterstitial';

/** Ad unit ids live in app config so they are not baked into source control. */
function adUnitId(format: AdFormat): string | null {
  const extra = (Constants.expoConfig?.extra ?? {}) as {
    adUnitIds?: Record<string, string | undefined>;
  };
  const ids = extra.adUnitIds ?? {};
  const suffix = format === 'rewardedInterstitial' ? 'RewardedInterstitial' : 'Rewarded';
  // This app ships to Android only (`platforms` in app.config.ts), so there is
  // one key family rather than a per-OS lookup. Bare `android` (no suffix) is
  // the original single-format key, kept so an older config keeps working
  // rather than silently losing its ad unit.
  return ids[`android${suffix}`] ?? ids.android ?? null;
}

/**
 * ⚠️ THE ADS PACKAGE IS REACHED THROUGH `./adsSdk`, NEVER REQUIRED HERE.
 *
 * It used to be a guarded `require` in this file, which was correct at runtime
 * and still broke the web build. Metro resolves requires STATICALLY, so a
 * specifier inside a `try`, behind `Platform.OS === 'web'`, or behind a
 * TurboModule probe is followed at bundle time all the same — and on web the
 * package reaches `codegenNativeComponent`, which the bundler refuses:
 *
 *   Importing native-only module "react-native/Libraries/Utilities/
 *   codegenNativeComponent" on web from ...GoogleMobileAdsBannerViewNativeComponent
 *
 * That is a BUILD-time failure; no amount of correct runtime branching reaches
 * it. `adsSdk.ts` / `adsSdk.web.ts` fix it with Metro's own platform extension
 * resolution — the web twin names no native package, so the dependency is never
 * walked. Both the TurboModule probe and the require live there now; see that
 * file's header for why the probe has to come first.
 */
/**
 * `mobileAds().initialize()`, run at most once for the whole app.
 *
 * The SDK requires it before the first ad request and silently no-fills
 * without it, which looks exactly like a network problem and is the kind of
 * bug that only shows up in the release build. It is done LAZILY — on the
 * first ad a player actually asks for — rather than at app launch, for the
 * same reason `delayAppMeasurementInit` is set in the config plugin: most
 * sessions never press an ad button, and initialisation is not free.
 *
 * A rejection is swallowed on purpose. `initialize()` resolves per-adapter
 * statuses and can fail for one mediation adapter while the main one is fine,
 * so refusing to load on a rejected init would turn a partial mediation
 * failure into no ads at all.
 */
let initOnce: Promise<unknown> | null = null;
function ensureInitialized(sdk: any): Promise<unknown> {
  if (!initOnce) {
    initOnce = Promise.resolve()
      .then(() => sdk.default?.().initialize?.() ?? sdk.MobileAds?.().initialize?.())
      .catch(() => undefined);
  }
  return initOnce;
}

/**
 * How long to wait for a LOAD before calling it a no-fill.
 *
 * ⚠️ This covers the LOAD only, and is cancelled the moment the ad LOADS — a
 * player watching a 30-second video must never have it yanked out from under
 * them, and neither must one who backgrounded the app between the load and the
 * presentation. Without a timeout at all, an ad request that neither loads nor errors
 * (flaky network, an adapter that swallows its own failure) leaves the button
 * reading "Loading video..." for the rest of the session, with the boost
 * unusable and nothing on screen explaining why. A no-fill the player can see
 * and retry beats a dead control.
 */
export const AD_LOAD_TIMEOUT_MS = 20_000;

/**
 * Exported as a TEST SEAM only — the app reaches it through `getProvider`.
 *
 * The event ordering inside it (EARNED sets a flag, CLOSED reports it) is the
 * rule that decides whether this integration is honest, and it is the one rule
 * that cannot be checked without driving the SDK's callbacks directly. Mock
 * `./adsSdk` and fire them in any order; see `store/adProvider.test.ts`.
 */
export function makeAdMobProvider(format: AdFormat): AdProvider | null {
  if (Platform.OS === 'web') return null;
  const sdk = loadAdsSdk();
  if (!sdk) return null;
  const interstitial = format === 'rewardedInterstitial';
  const testUnit = interstitial ? sdk.TestIds?.REWARDED_INTERSTITIAL : sdk.TestIds?.REWARDED;
  const unit = __DEV__ ? testUnit : adUnitId(format);
  if (!unit) return null;
  const Ad = interstitial && sdk.RewardedInterstitialAd ? sdk.RewardedInterstitialAd : sdk.RewardedAd;

  return {
    name: 'admob',
    show: () => new Promise<AdResult>(resolve => {
      let settled = false;
      let earned = false;
      let loadTimer: ReturnType<typeof setTimeout> | null = null;
      const off: Array<() => void> = [];
      const clearLoadTimer = () => {
        if (loadTimer) clearTimeout(loadTimer);
        loadTimer = null;
      };
      const done = (result: AdResult) => {
        if (settled) return;
        settled = true;
        clearLoadTimer();
        off.splice(0).forEach(unsubscribe => { try { unsubscribe(); } catch { /* already removed */ } });
        resolve(result);
      };
      try {
        const ad = Ad.createForAdRequest(unit, { requestNonPersonalizedAdsOnly: true });
        loadTimer = setTimeout(() => {
          done({ status: 'unavailable', reason: 'No video loaded in time. Please try again.' });
        }, AD_LOAD_TIMEOUT_MS);
        const T = sdk.AdEventType;
        const R = sdk.RewardedAdEventType;
        off.push(ad.addAdEventListener(R.LOADED, () => {
          if (settled) return;
          clearLoadTimer();
          try {
            Promise.resolve(ad.show()).catch((e: unknown) => {
              done({ status: 'error', reason: e instanceof Error ? e.message : String(e) });
            });
          } catch (e: unknown) {
            done({ status: 'error', reason: e instanceof Error ? e.message : String(e) });
          }
        }));
        off.push(ad.addAdEventListener(T.OPENED, () => {
          if (settled) return;
          clearLoadTimer();
          setAdPresentation('showing');
        }));
        off.push(ad.addAdEventListener(R.EARNED_REWARD, () => {
          if (!settled) earned = true;
        }));
        off.push(ad.addAdEventListener(T.CLOSED, () => {
          done(earned ? { status: 'earned' } : { status: 'dismissed' });
        }));
        off.push(ad.addAdEventListener(T.ERROR, (e: { message?: string }) => {
          done({ status: 'unavailable', reason: e?.message ?? 'No video available right now.' });
        }));
        void ensureInitialized(sdk).then(() => {
          if (settled) return;
          try { ad.load(); }
          catch (e: unknown) {
            done({ status: 'error', reason: e instanceof Error ? e.message : String(e) });
          }
        });
      } catch (e: unknown) {
        done({ status: 'error', reason: e instanceof Error ? e.message : String(e) });
      }
    }),
  };
}

// ── the stub ─────────────────────────────────────────────────────────────────

/** How long the simulated ad holds the player, so the UI's wait is real. */
export const SIMULATED_AD_MS = 3000;

/**
 * A stub that costs the player the same thing a real ad does: time.
 *
 * It resolves `earned`, but only ever in `__DEV__` — see the header for why a
 * release build must not fall through to this.
 */
const SimulatedProvider: AdProvider = {
  name: 'simulated',
  show: () => new Promise<AdResult>(resolve => {
    setTimeout(() => resolve({ status: 'earned' }), SIMULATED_AD_MS);
  }),
};

// ── the surface the app uses ─────────────────────────────────────────────────

/**
 * One memoised provider per format.
 *
 * ⚠️ Per FORMAT, not one shared entry. The two formats resolve different ad
 * units and different SDK classes, so a single cache would hand whichever
 * format asked first to whichever asked second — the level-up interstitial
 * would quietly play out of the rewarded unit's inventory, and the reporting
 * for both would be wrong with nothing on screen to show it.
 */
const providers: Partial<Record<AdFormat, AdProvider | null>> = {};

function getProvider(format: AdFormat = 'rewarded'): AdProvider | null {
  if (!(format in providers)) {
    providers[format] = makeAdMobProvider(format) ?? (__DEV__ ? SimulatedProvider : null);
  }
  return providers[format] ?? null;
}

/** Which provider is live. Printed in Settings so the state is never a mystery. */
export function adProviderName(): string {
  return getProvider()?.name ?? 'none';
}

/** Whether an ad can be offered at all. The UI must not show a dead button. */
export function adsAvailable(format: AdFormat = 'rewarded'): boolean {
  return getProvider(format) !== null;
}

/**
 * True when the coins come from the stub rather than from a real video.
 *
 * ⚠️ THE UI IS REQUIRED TO SAY SO.
 *
 * A button reading "Watch a video · +5" that pays out without ever playing a
 * video is indistinguishable from a broken reward — it was reported as one the
 * first time this ran on the dev server, which is exactly the right reaction to
 * have to it. The simulation is a development convenience, and a development
 * convenience that impersonates the shipped behaviour is how a fake grant
 * survives into a build nobody re-checks. Every surface that offers an ad has
 * to label this state.
 */
export function adsAreSimulated(): boolean {
  return getProvider()?.name === 'simulated';
}

/**
 * Show one rewarded video.
 *
 * Never throws and never rejects: every failure is a status the caller can put
 * on screen. The caller grants coins if and only if the status is `earned`.
 */
export async function showRewardedAd(format: AdFormat = 'rewarded'): Promise<AdResult> {
  if (getAdPresentation() !== 'idle') return { status: 'unavailable', reason: 'Another video is already running.' };
  let ownsPresentation = false;
  try {
    const p = getProvider(format);
    if (!p) return { status: 'unavailable', reason: 'Ads are not available in this build.' };
    ownsPresentation = true;
    setAdPresentation(p.name === 'simulated' ? 'showing' : 'loading');
    return await p.show();
  } catch (e: any) {
    return { status: 'error', reason: String(e?.message ?? e) };
  } finally {
    if (ownsPresentation) setAdPresentation('idle');
  }
}

/**
 * Fire-and-forget interstitial.
 *
 * ⚠️ Deliberately returns nothing and awaits nothing the caller can act on. The
 * only place this is used grants its reward BEFORE calling, so there is no
 * outcome to branch on — and writing it as a promise the caller might `await`
 * is how "the reward waits for the ad" gets reintroduced by accident.
 */
export function showInterstitial(): void {
  void showRewardedAd('rewardedInterstitial').catch(() => { /* never blocks play */ });
}

/** Test seam. Resets the memoised providers so a suite can swap them. */
export function __resetAdProvider(p?: AdProvider | null): void {
  setAdPresentation('idle');
  for (const k of Object.keys(providers)) delete (providers as any)[k];
  if (p !== undefined) { providers.rewarded = p; providers.rewardedInterstitial = p; }
}
