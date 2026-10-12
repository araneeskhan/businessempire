import { AppState, Platform } from 'react-native';
import { makeLevelPlayProvider, AD_LOAD_TIMEOUT_MS, AD_CLOSE_GRACE_MS, AD_LATE_REWARD_MS,
  __resetAdProvider, showRewardedAd, showInterstitial, adsAvailable, type AdResult } from '../lib/rewardedAds';
import { getAdPresentation } from '../lib/adPresentation';

const mockInitialize = jest.fn(async () => {});
const mockAds: any[] = [];
class MockAd {
  listener: any;
  loadAd = jest.fn(async () => {});
  showAd = jest.fn(async () => {});
  remove = jest.fn(async () => {});
  setListener(listener: any) { this.listener = listener; }
  constructor(public adUnitId: string) { mockAds.push(this); }
}
let mockLinked = true;
jest.mock('../lib/adsSdk', () => ({
  initializeAdsSdk: () => mockInitialize(),
  loadAdsSdk: () => mockLinked ? { LevelPlayRewardedAd: MockAd, LevelPlayInterstitialAd: MockAd } : null,
}));
jest.mock('../lib/levelPlayConfig', () => ({ levelPlayConfig: () => ({
  appKey: '28a344a05', rewarded: 'c1gnfhsikpiun9v1', interstitial: '86eqzyekpknw2ol1',
}) }));
const originalOS = Platform.OS, originalState = AppState.currentState;
beforeEach(() => {
  Platform.OS = 'android'; AppState.currentState = 'active';
  jest.useFakeTimers(); jest.clearAllMocks(); __resetAdProvider();
  mockAds.length = 0; mockLinked = true; mockInitialize.mockResolvedValue(undefined);
});
afterEach(() => {
  __resetAdProvider(); jest.clearAllTimers(); jest.useRealTimers();
  Platform.OS = originalOS; AppState.currentState = originalState;
});
async function flush() { for (let i = 0; i < 12; i++) await Promise.resolve(); }
async function begin(format: 'rewarded' | 'interstitial' = 'rewarded', credit = jest.fn()) {
  const provider = makeLevelPlayProvider(format)!;
  expect(provider.name).toBe('levelplay');
  const settled: AdResult[] = [];
  const promise = provider.show(credit).then(result => { settled.push(result); return result; });
  await flush();
  return { promise, settled, credit, ad: mockAds.at(-1) as MockAd };
}
function display(ad: MockAd) { ad.listener.onAdLoaded(); ad.listener.onAdDisplayed(); }

describe('LevelPlay reward contract', () => {
  it('loads the rewarded ad unit, not a Unity network placement', async () => {
    const { promise, ad, credit } = await begin();
    expect(ad.adUnitId).toBe('c1gnfhsikpiun9v1');
    display(ad); ad.listener.onAdRewarded();
    expect(credit).toHaveBeenCalledTimes(1);
    ad.listener.onAdClosed();
    await expect(promise).resolves.toEqual({ status: 'earned' });
    expect(ad.showAd).toHaveBeenCalledWith();
    expect(ad.remove).toHaveBeenCalledTimes(1);
  });
  it('never rewards display, clicks, backgrounding or an unconfirmed close', async () => {
    const { promise, ad, credit, settled } = await begin();
    display(ad);
    expect(getAdPresentation()).toBe('showing');
    AppState.currentState = 'background';
    jest.advanceTimersByTime(AD_LOAD_TIMEOUT_MS * 3);
    expect(settled).toHaveLength(0);
    expect(credit).not.toHaveBeenCalled();
    ad.listener.onAdClosed(); jest.advanceTimersByTime(AD_CLOSE_GRACE_MS);
    await expect(promise).resolves.toEqual({ status: 'pending' });
    jest.advanceTimersByTime(AD_LATE_REWARD_MS);
    expect(ad.remove).toHaveBeenCalledTimes(1);
    expect(credit).not.toHaveBeenCalled();
  });
  it('accepts a reward after close during the grace period exactly once', async () => {
    const { promise, ad, credit } = await begin();
    display(ad); ad.listener.onAdClosed();
    expect(getAdPresentation()).toBe('confirming');
    ad.listener.onAdRewarded(); ad.listener.onAdRewarded();
    await expect(promise).resolves.toEqual({ status: 'earned' });
    expect(credit).toHaveBeenCalledTimes(1);
    expect(ad.remove).toHaveBeenCalledTimes(1);
  });
  it('releases the UI, but still credits a delayed callback after the promise settles', async () => {
    const credit = jest.fn();
    const promise = showRewardedAd('rewarded', credit); await flush();
    const ad = mockAds[0];
    display(ad); ad.listener.onAdClosed(); jest.advanceTimersByTime(AD_CLOSE_GRACE_MS);
    await expect(promise).resolves.toEqual({ status: 'pending' });
    expect(getAdPresentation()).toBe('idle');
    expect(ad.remove).not.toHaveBeenCalled();
    ad.listener.onAdRewarded(); ad.listener.onAdRewarded();
    expect(credit).toHaveBeenCalledTimes(1);
    expect(ad.remove).toHaveBeenCalledTimes(1);
  });
  it('keeps delayed rewards isolated from a subsequent ad attempt', async () => {
    const firstCredit = jest.fn(), secondCredit = jest.fn();
    const first = showRewardedAd('rewarded', firstCredit); await flush();
    const firstAd = mockAds[0]; display(firstAd); firstAd.listener.onAdClosed();
    jest.advanceTimersByTime(AD_CLOSE_GRACE_MS); await first;
    const second = showRewardedAd('rewarded', secondCredit); await flush();
    const secondAd = mockAds[1]; display(secondAd);
    firstAd.listener.onAdRewarded();
    expect(firstCredit).toHaveBeenCalledTimes(1);
    expect(secondCredit).not.toHaveBeenCalled();
    expect(getAdPresentation()).toBe('showing');
    secondAd.listener.onAdRewarded(); secondAd.listener.onAdClosed(); await second;
    expect(secondCredit).toHaveBeenCalledTimes(1);
  });
  it('times out loading, removes the object and ignores late load/reward callbacks', async () => {
    const { promise, ad, credit } = await begin();
    jest.advanceTimersByTime(AD_LOAD_TIMEOUT_MS);
    await expect(promise).resolves.toMatchObject({ status: 'unavailable' });
    ad.listener.onAdLoaded(); ad.listener.onAdRewarded();
    expect(ad.showAd).not.toHaveBeenCalled();
    expect(credit).not.toHaveBeenCalled();
    expect(ad.remove).toHaveBeenCalledTimes(1);
  });
  it('does not display a loaded ad after the app enters the background', async () => {
    const { promise, ad } = await begin();
    AppState.currentState = 'background'; ad.listener.onAdLoaded();
    await expect(promise).resolves.toMatchObject({ status: 'unavailable' });
    expect(ad.showAd).not.toHaveBeenCalled();
  });
  it('initialization failure permits a subsequent request', async () => {
    mockInitialize.mockRejectedValueOnce(new Error('offline'));
    const provider = makeLevelPlayProvider('rewarded')!;
    await expect(provider.show()).resolves.toMatchObject({ status: 'unavailable' });
    expect(mockAds).toHaveLength(0);
    const second = provider.show(); await flush();
    const ad = mockAds[0]; display(ad); ad.listener.onAdRewarded(); ad.listener.onAdClosed();
    await expect(second).resolves.toEqual({ status: 'earned' });
  });
  it('does not construct an ad if initialization finishes after the timeout', async () => {
    let finish!: () => void;
    mockInitialize.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const promise = makeLevelPlayProvider('rewarded')!.show(); await flush();
    jest.advanceTimersByTime(AD_LOAD_TIMEOUT_MS); await promise;
    finish(); await flush(); expect(mockAds).toHaveLength(0);
  });
  it('load/display failures and rejected show promises never pay', async () => {
    const one = await begin(); one.ad.listener.onAdLoadFailed();
    await expect(one.promise).resolves.toMatchObject({ status: 'unavailable' });
    const two = await begin(); two.ad.listener.onAdDisplayFailed();
    await expect(two.promise).resolves.toMatchObject({ status: 'unavailable' });
    const three = await begin(); three.ad.showAd.mockRejectedValueOnce(new Error('no activity'));
    three.ad.listener.onAdLoaded();
    await expect(three.promise).resolves.toMatchObject({ status: 'unavailable' });
    for (const attempt of [one, two, three]) expect(attempt.credit).not.toHaveBeenCalled();
  });
  it('completed interstitials can never pay a rewarded benefit', async () => {
    const { promise, ad, credit } = await begin('interstitial');
    expect(ad.adUnitId).toBe('86eqzyekpknw2ol1');
    display(ad); ad.listener.onAdRewarded(); ad.listener.onAdClosed();
    await expect(promise).resolves.toEqual({ status: 'dismissed' });
    expect(credit).not.toHaveBeenCalled();
  });
  it('locks full-screen presentation until close, even if the reward arrives earlier', async () => {
    const credit = jest.fn();
    const first = showRewardedAd('rewarded', credit); await flush();
    expect(getAdPresentation()).toBe('loading');
    await expect(showRewardedAd()).resolves.toMatchObject({ status: 'unavailable' });
    const ad = mockAds[0]; display(ad); ad.listener.onAdRewarded(); ad.listener.onAdRewarded();
    expect(credit).toHaveBeenCalledTimes(1);
    expect(getAdPresentation()).toBe('showing');
    await expect(showRewardedAd()).resolves.toMatchObject({ status: 'unavailable' });
    ad.listener.onAdClosed(); await first;
    expect(getAdPresentation()).toBe('idle');
    expect(credit).toHaveBeenCalledTimes(1);
  });
  it('rate limits natural-break ads without granting reward callbacks', async () => {
    const fakeShow = jest.fn(async () => ({ status: 'dismissed' } as AdResult));
    __resetAdProvider({ name: 'controlled', show: fakeShow });
    showInterstitial(); await flush(); showInterstitial(); await flush();
    expect(fakeShow).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(180_001); showInterstitial(); await flush();
    expect(fakeShow).toHaveBeenCalledTimes(2);
  });
  it('provides no native ads on web or without the native SDK', () => {
    Platform.OS = 'web'; expect(makeLevelPlayProvider('rewarded')).toBeNull();
    Platform.OS = 'android'; mockLinked = false; expect(makeLevelPlayProvider('rewarded')).toBeNull();
  });
  it('never simulates rewards in an unlinked release build', async () => {
    const development = (global as any).__DEV__;
    try {
      (global as any).__DEV__ = false; mockLinked = false; __resetAdProvider();
      expect(adsAvailable()).toBe(false);
      await expect(showRewardedAd()).resolves.toMatchObject({ status: 'unavailable' });
    } finally { (global as any).__DEV__ = development; }
  });
});
