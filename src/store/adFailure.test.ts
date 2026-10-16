/**
 * THE NO-FILL CONTRACT: a failed ad grants nothing and costs nothing.
 *
 * This is the one property of the whole ad system that cannot be allowed to
 * drift, because it is wrong in two directions at once. Grant on anything other
 * than a watched video and the integration becomes fraud — open the ad,
 * background the app, come back to a reward. Charge the daily allowance on a
 * failed ATTEMPT and a player with bad ad fill loses the day to a network
 * problem they cannot see and did not cause.
 *
 * It drives the REAL store through the REAL reducers with only the ad provider
 * swapped, so it exercises the actual grant path rather than a re-implementation
 * of it. `rewardedAds.ts` is deliberately not re-tested here; what matters is
 * what the STORE does with each status.
 *
 * (Lives in `src/store/` rather than `src/lib/` because jest's `testMatch` only
 * covers data/store/components — and because the assertions are about store
 * state, not about the adapter.)
 */
import { useGameStore } from './gameStore';
import {
  showRewardedAd,
  __resetAdProvider,
  type AdResult,
} from '../lib/rewardedAds';
import { COINS_PER_AD } from '../data/goldCoins';
import { boostById } from '../data/adBoosts';

/** Every way an ad can fail to be watched. */
const FAILURES = ['unavailable', 'dismissed', 'pending', 'error'] as const;

/** Everything an ad is allowed to move, in one comparable blob. */
function snapshot() {
  const s = useGameStore.getState();
  return {
    goldCoins: s.goldCoins,
    goldCoinsEarnedTotal: s.goldCoinsEarnedTotal,
    adsWatchedToday: s.adsWatchedToday,
    turboBoostUntil: s.turboBoostUntil,
    boostsWatchedTotal: s.boostsWatchedTotal,
    pendingLevelUp: s.pendingLevelUp,
    unlockedSinks: [...s.unlockedSinks],
    boostUses: JSON.stringify(s.boostUses),
    money: String(s.money),
    heat: s.heat,
    crimeEnergy: s.crimeEnergy,
    bustUntil: s.bustUntil,
    fuelReserve: s.fuelReserve,
    facilities: JSON.stringify(s.facilities),
    rewardedSpinTickets: s.rewardedSpinTickets,
    workshopRushCreditMs: s.workshopRushCreditMs,
  };
}

function useProvider(status: AdResult['status']) {
  __resetAdProvider({ name: 'test', show: async () => ({ status }) as AdResult });
}

afterEach(() => __resetAdProvider());

describe('a failed ad grants nothing and costs nothing', () => {
  it.each(FAILURES)('`%s` leaves every ad-touchable field untouched', async status => {
    useProvider(status);
    const before = snapshot();

    const res = await showRewardedAd('rewarded');
    expect(res.status).toBe(status);

    // Nothing granted...
    expect(snapshot()).toEqual(before);
    // ...and nothing SPENT either. The allowance is charged on the grant, never
    // on the attempt, so a no-fill must not burn a day's worth of tries.
    expect(useGameStore.getState().adsWatchedToday).toBe(before.adsWatchedToday);
  });

  it('never rejects, so no surface has to guess what happened', async () => {
    useProvider('error');
    // A throw here would leave a `busy` flag stuck true and the button dead for
    // the rest of the session — every failure has to arrive as a STATUS.
    await expect(showRewardedAd('rewarded')).resolves.toMatchObject({ status: 'error' });
  });

  it('⚠️ showing is not granting — only the caller can pay out', async () => {
    useProvider('earned');
    const before = useGameStore.getState().goldCoins;

    const res = await showRewardedAd('rewarded');
    expect(res.status).toBe('earned');
    // The adapter resolved `earned` and the balance has still not moved. The
    // grant is a separate, explicit store call; that separation is what keeps
    // "the ad appeared" and "the player watched it" from collapsing into one
    // event.
    expect(useGameStore.getState().goldCoins).toBe(before);

    const got = useGameStore.getState().grantAdReward();
    expect(got).toBe(COINS_PER_AD);
    expect(useGameStore.getState().goldCoins).toBe(before + got);
  });

  it('⚠️ a boost grant is refused outright once its daily cap is spent', () => {
    // The cap is re-checked inside the store rather than trusted from the
    // caller, so a surface that forgets to check cannot mint boosts.
    const boost = boostById('turbo');
    const st = () => useGameStore.getState();

    for (let i = 0; i < boost.dailyCap; i++) expect(st().grantBoost('turbo')).toBe(true);

    const atCap = snapshot();
    expect(st().grantBoost('turbo')).toBe(false);
    expect(snapshot()).toEqual(atCap);
  });
});
