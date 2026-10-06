/**
 * THE EVENT-ORDERING CONTRACT — "backgrounded mid-video" in a unit test.
 *
 * The device checklist calls this the single most important ad test: start a
 * video, switch away, come back, and confirm nothing was paid unless the
 * network said EARNED. That test needs a real SDK and a real phone, so until
 * one exists the claim is unverified — which is exactly the kind of gap that
 * ships. This file drives `makeAdMobProvider`'s own callbacks with a fake SDK,
 * so the ORDERING rule is checked on every commit and only the native plumbing
 * is left to the device.
 *
 * The rule, in one line: `EARNED_REWARD` sets a flag, `CLOSED` reports it, and
 * nothing else can produce a payout. Granting on close, on show(), on a timer,
 * or optimistically-with-rollback is the standard way a rewarded integration
 * becomes fraud — open the ad, background the app, come back to a reward.
 *
 * `adFailure.test.ts` is the other half: it proves the STORE grants nothing for
 * every non-`earned` status. Together they cover the whole path.
 */
import { makeAdMobProvider, AD_LOAD_TIMEOUT_MS, __resetAdProvider, showRewardedAd, type AdResult } from '../lib/rewardedAds';
import { getAdPresentation } from '../lib/adPresentation';

// ── a fake AdMob ─────────────────────────────────────────────────────────────

const T = { OPENED: 'opened', CLOSED: 'closed', ERROR: 'error' } as const;
const R = { LOADED: 'loaded', EARNED_REWARD: 'earned_reward' } as const;

type Handler = (payload?: unknown) => void;

/** The last ad object the provider created, so a test can fire its events. */
let live: FakeAd | null = null;

class FakeAd {
  handlers = new Map<string, Handler[]>();
  shown = false;
  showThrows = false;
  showRejects = false;

  addAdEventListener(type: string, fn: Handler) {
    const list = this.handlers.get(type) ?? [];
    list.push(fn);
    this.handlers.set(type, list);
    return () => this.handlers.set(type, (this.handlers.get(type) ?? []).filter(f => f !== fn));
  }
  load() { /* the test drives LOADED by hand */ }
  show() {
    if (this.showThrows) throw new Error('show blew up');
    if (this.showRejects) return Promise.reject(new Error('show rejected'));
    this.shown = true;
  }
  /** Fire an SDK event exactly as the real one would. */
  fire(type: string, payload?: unknown) {
    [...(this.handlers.get(type) ?? [])].forEach(f => f(payload));
  }
}

const fakeSdk = {
  RewardedAd: {
    createForAdRequest: () => { live = new FakeAd(); return live; },
  },
  RewardedInterstitialAd: {
    createForAdRequest: () => { live = new FakeAd(); return live; },
  },
  AdEventType: T,
  RewardedAdEventType: R,
  TestIds: { REWARDED: 'test/rewarded', REWARDED_INTERSTITIAL: 'test/rewarded-int' },
  default: () => ({ initialize: () => Promise.resolve() }),
};

jest.mock('../lib/adsSdk', () => ({
  nativeAdsLinked: () => true,
  loadAdsSdk: () => (global as any).__FAKE_ADS_SDK__,
}));

beforeAll(() => { (global as any).__FAKE_ADS_SDK__ = fakeSdk; });
beforeEach(() => { live = null; __resetAdProvider(); jest.useFakeTimers(); });
afterEach(() => { __resetAdProvider(); jest.useRealTimers(); });

/**
 * Start a show() and wait until the provider has created its ad and attached
 * its listeners. `ensureInitialized` is a promise, so the load path needs a
 * microtask flush before the fake ad is reachable.
 */
async function begin(format: 'rewarded' | 'rewardedInterstitial' = 'rewarded') {
  const provider = makeAdMobProvider(format);
  if (!provider) throw new Error('provider was not built');
  const settled: AdResult[] = [];
  const promise = provider.show().then(r => { settled.push(r); return r; });
  await Promise.resolve();
  await Promise.resolve();
  if (!live) throw new Error('no ad was created');
  return { promise, ad: live, settled };
}

describe('the rewarded-ad event contract', () => {
  it('refuses overlapping videos instead of sharing one earned result', async () => {
    let finish!: (result: AdResult) => void;
    const show = jest.fn(() => new Promise<AdResult>(resolve => { finish = resolve; }));
    __resetAdProvider({ name: 'controlled', show });
    const first = showRewardedAd();
    expect(getAdPresentation()).toBe('loading');
    await expect(showRewardedAd()).resolves.toMatchObject({ status: 'unavailable' });
    expect(show).toHaveBeenCalledTimes(1);
    finish({ status: 'earned' });
    await expect(first).resolves.toEqual({ status: 'earned' });
    expect(getAdPresentation()).toBe('idle');
  });
  it('cleans up a timed-out ad so late loading cannot unexpectedly show it', async () => {
    const { promise, ad } = await begin();
    jest.advanceTimersByTime(AD_LOAD_TIMEOUT_MS + 1);
    await promise;
    ad.fire(R.LOADED);
    expect(ad.shown).toBe(false);
    expect([...ad.handlers.values()].flat()).toHaveLength(0);
  });
  it('handles a rejected asynchronous presentation and removes every listener', async () => {
    const { promise, ad } = await begin();
    ad.showRejects = true;
    ad.fire(R.LOADED);
    await expect(promise).resolves.toEqual({ status: 'error', reason: 'show rejected' });
    expect([...ad.handlers.values()].flat()).toHaveLength(0);
  });
  it('⚠️ BACKGROUNDED MID-VIDEO: closing without EARNED pays nothing', async () => {
    const { promise, ad } = await begin();

    ad.fire(R.LOADED);
    expect(ad.shown).toBe(true);
    ad.fire(T.OPENED);

    // The player switches away and comes back, then backs out. The network
    // never reported a completed view, so EARNED_REWARD never fires...
    ad.fire(T.CLOSED);

    // ...and the ONLY outcome available is `dismissed`. There is no branch in
    // the provider that can turn this into a payout.
    await expect(promise).resolves.toEqual({ status: 'dismissed' });
  });

  it('pays only when the network reports EARNED, and only on close', async () => {
    const { promise, ad, settled } = await begin();

    ad.fire(R.LOADED);
    ad.fire(T.OPENED);
    ad.fire(R.EARNED_REWARD);

    // ⚠️ EARNED alone must NOT resolve. The ad is still on screen; resolving
    // here would let the caller pay out while the video is mid-flight.
    await Promise.resolve();
    expect(settled).toHaveLength(0);

    ad.fire(T.CLOSED);
    await expect(promise).resolves.toEqual({ status: 'earned' });
  });

  it('⚠️ showing is not earning — an ad that opens and never earns is dismissed', async () => {
    const { promise, ad } = await begin();
    ad.fire(R.LOADED);
    ad.fire(T.OPENED);
    ad.fire(T.CLOSED);
    await expect(promise).resolves.toEqual({ status: 'dismissed' });
  });

  it('⚠️ a slow presentation cannot swallow a real EARNED', async () => {
    // The regression this file was written for. The load timeout used to be
    // cleared on OPENED rather than on LOADED, so backgrounding the app in
    // between left it armed — and the window is unbounded, because the ad
    // cannot present until the player returns. Past the timeout the promise
    // settled `unavailable`, and the EARNED that arrived afterwards was
    // discarded: a full video watched, and nothing paid.
    const { promise, ad } = await begin();

    ad.fire(R.LOADED);                            // load succeeded — timer must die here
    jest.advanceTimersByTime(AD_LOAD_TIMEOUT_MS * 3);   // ...player was away this long
    ad.fire(T.OPENED);
    ad.fire(R.EARNED_REWARD);
    ad.fire(T.CLOSED);

    await expect(promise).resolves.toEqual({ status: 'earned' });
  });

  it('a genuine no-fill still times out rather than hanging the button', async () => {
    // The timeout must not be removed outright: an ad request that neither
    // loads nor errors would otherwise leave the button reading "Loading..."
    // for the rest of the session with nothing on screen to explain it.
    const { promise } = await begin();
    jest.advanceTimersByTime(AD_LOAD_TIMEOUT_MS + 1);
    const r = await promise;
    expect(r.status).toBe('unavailable');
  });

  it('an SDK error is reported as `unavailable`, never as earned', async () => {
    const { promise, ad } = await begin();
    ad.fire(T.ERROR, { message: 'no fill' });
    const r = await promise;
    expect(r.status).toBe('unavailable');
    expect(r).toHaveProperty('reason');
  });

  it('a throwing show() resolves `error` instead of rejecting', async () => {
    const { promise, ad } = await begin();
    ad.showThrows = true;
    ad.fire(R.LOADED);
    const r = await promise;
    expect(r.status).toBe('error');
  });

  it('⚠️ resolves exactly once, whatever order the SDK fires in', async () => {
    // Real SDKs have been known to double-fire CLOSED, and an EARNED arriving
    // after settlement must not re-open a settled promise.
    const { promise, ad, settled } = await begin();
    ad.fire(R.LOADED);
    ad.fire(T.OPENED);
    ad.fire(R.EARNED_REWARD);
    ad.fire(T.CLOSED);
    ad.fire(T.CLOSED);
    ad.fire(R.EARNED_REWARD);
    ad.fire(T.ERROR, { message: 'late' });
    await promise;
    expect(settled).toEqual([{ status: 'earned' }]);
  });

  it('the interstitial format uses its own ad class and the same rules', async () => {
    const { promise, ad } = await begin('rewardedInterstitial');
    ad.fire(R.LOADED);
    ad.fire(T.OPENED);
    ad.fire(T.CLOSED);
    // Un-requested video, no completed view — still not a payout.
    await expect(promise).resolves.toEqual({ status: 'dismissed' });
  });
});
