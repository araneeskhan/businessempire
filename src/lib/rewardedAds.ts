import { AppState, Platform } from 'react-native';
import { getAdPresentation, setAdPresentation } from './adPresentation';
import { initializeAdsSdk, loadAdsSdk } from './adsSdk';
import { levelPlayConfig } from './levelPlayConfig';
import type { AdFormat } from '../data/adBoosts';
import { userMessage } from './userMessage';
export type { AdFormat } from '../data/adBoosts';

export type AdResult =
  | { status: 'earned' }
  | { status: 'dismissed' }
  | { status: 'pending' }
  | { status: 'unavailable'; reason: string }
  | { status: 'error'; reason: string };
interface AdProvider { readonly name: string; show(onReward?: () => void): Promise<AdResult>; }
export const AD_LOAD_TIMEOUT_MS = 20_000;
export const SIMULATED_AD_MS = 3000;
export const AD_CLOSE_GRACE_MS = 1500;
export const AD_LATE_REWARD_MS = 120_000;

/** LevelPlay's reward callback is authoritative for client rewards, not ad closure. */
export function makeLevelPlayProvider(format: AdFormat): AdProvider | null {
  if (Platform.OS !== 'android') return null;
  const sdk = loadAdsSdk(), config = levelPlayConfig();
  const adUnitId = format === 'interstitial' ? config.interstitial : config.rewarded;
  if (!sdk || !config.appKey || !adUnitId) return null;
  return {
    name: 'levelplay',
    show: onReward => new Promise<AdResult>(resolve => {
      let settled = false, live = true, earned = false, closed = false, requested = false;
      let ad: InstanceType<typeof sdk.LevelPlayRewardedAd> | InstanceType<typeof sdk.LevelPlayInterstitialAd> | undefined;
      let grace: ReturnType<typeof setTimeout> | undefined;
      let retention: ReturnType<typeof setTimeout> | undefined;
      const remove = () => {
        live = false;
        clearTimeout(retention);
        void ad?.remove().catch(() => {});
      };
      const done = (result: AdResult, retain = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(grace);
        if (!retain) remove();
        resolve(result);
      };
      const fail = () => done({ status: 'unavailable', reason: 'No video available right now. Please try again.' });
      const timer = setTimeout(() => done({ status: 'unavailable', reason: 'No video loaded in time. Please try again.' }), AD_LOAD_TIMEOUT_MS);
      const listeners = {
        onAdLoaded: () => {
          if (!live || settled || requested || !ad) return;
          if (AppState.currentState && AppState.currentState !== 'active') { fail(); return; }
          requested = true;
          void ad.showAd().catch(fail);
        },
        onAdLoadFailed: fail,
        onAdDisplayFailed: fail,
        onAdDisplayed: () => {
          if (!live || settled || !requested) return;
          // Never time out a video while the player watches it or visits the advertiser.
          clearTimeout(timer);
          setAdPresentation('showing');
        },
        onAdRewarded: () => {
          if (!live || !requested || earned || format !== 'rewarded') return;
          earned = true;
          onReward?.();
          if (closed) {
            if (settled) remove();
            else done({ status: 'earned' });
          }
        },
        onAdClosed: () => {
          if (!live || closed || !requested) return;
          closed = true;
          clearTimeout(timer);
          if (format !== 'rewarded') { done({ status: 'dismissed' }); return; }
          if (earned) { done({ status: 'earned' }); return; }
          setAdPresentation('confirming');
          // SDK rewards can arrive after closure. Release the UI after a short grace,
          // but retain this attempt's listener briefly for delayed callbacks.
          retention = setTimeout(remove, AD_LATE_REWARD_MS);
          grace = setTimeout(() => done({ status: 'pending' }, true), AD_CLOSE_GRACE_MS);
        },
      };
      void (async () => {
        await initializeAdsSdk();
        if (!live || settled) return;
        ad = format === 'rewarded' ? new sdk.LevelPlayRewardedAd(adUnitId) : new sdk.LevelPlayInterstitialAd(adUnitId);
        ad.setListener(listeners);
        await ad.loadAd();
        if (!live) await ad.remove();
      })().catch(() => {
        if (!live) void ad?.remove().catch(() => {});
        else fail();
      });
    }),
  };
}
const simulated = (format: AdFormat): AdProvider => ({ name: 'simulated',
  show: () => new Promise(resolve => setTimeout(() => resolve({ status: format === 'rewarded' ? 'earned' : 'dismissed' }), SIMULATED_AD_MS)),
});
const providers: Partial<Record<AdFormat, AdProvider | null>> = {};
function getProvider(format: AdFormat = 'rewarded'): AdProvider | null {
  if (!(format in providers)) providers[format] = makeLevelPlayProvider(format) ?? (__DEV__ ? simulated(format) : null);
  return providers[format] ?? null;
}
export function adProviderName(): string { return getProvider()?.name ?? 'none'; }
export function adsAvailable(format: AdFormat = 'rewarded'): boolean { return getProvider(format) !== null; }
export function adsAreSimulated(): boolean { return getProvider()?.name === 'simulated'; }
export async function showRewardedAd(format: AdFormat = 'rewarded', onReward?: () => void): Promise<AdResult> {
  if (getAdPresentation() !== 'idle') return { status: 'unavailable', reason: 'Another video is already running.' };
  let ownsPresentation = false;
  try {
    const provider = getProvider(format);
    if (!provider) return { status: 'unavailable', reason: 'Ads are not available in this build.' };
    ownsPresentation = true;
    setAdPresentation(provider.name === 'simulated' ? 'showing' : 'loading');
    let credited = false;
    const credit = () => {
      if (credited || format !== 'rewarded') return;
      credited = true;
      try { onReward?.(); } catch { console.warn('Unable to apply an ad reward.'); }
    };
    const result = await provider.show(credit);
    if (result.status === 'earned') credit();
    return result;
  } catch (error) {
    return { status: 'error', reason: userMessage(error, 'Unable to show an ad.') };
  } finally {
    if (ownsPresentation) setAdPresentation('idle');
  }
}
let lastInterstitialAt: number | null = null;
/** Natural-break ads never gate rewards and are rate limited. */
export function showInterstitial(): void {
  if (getAdPresentation() !== 'idle' || (lastInterstitialAt !== null && Date.now() - lastInterstitialAt < 180_000)) return;
  lastInterstitialAt = Date.now();
  void showRewardedAd('interstitial');
}
export function __resetAdProvider(provider?: AdProvider | null): void {
  setAdPresentation('idle');
  lastInterstitialAt = null;
  for (const key of Object.keys(providers)) delete providers[key as AdFormat];
  if (provider !== undefined) { providers.rewarded = provider; providers.interstitial = provider; }
}
