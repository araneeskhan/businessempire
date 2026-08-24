import type { StateCreator } from 'zustand';
import { track } from '../../lib/analytics';
import {
  COINS_PER_AD, DAILY_FREE_COINS, DAILY_AD_CAP,
  canWatchAd, canClaimFree, adsRemaining, isSameLocalDay,
  sinkById, type CoinSinkId, type AdState,
} from '../../data/goldCoins';
import type { GameState } from '../types';

/**
 * Gold Coins — the premium currency, and the ONLY place in the store where a
 * rewarded video can change anything.
 *
 * Every rule this slice enforces is stated and reasoned about in
 * `data/goldCoins.ts`; the short version is that coins buy access and
 * cosmetics, never income, and that ads accelerate a thing you can also earn
 * for free. This file is deliberately the thinnest possible wrapper over that
 * pure module — the maths lives there, the clocks live there, and what is left
 * here is bookkeeping.
 *
 * ⚠️ `grantAdReward` is the only writer of coins from an ad, and its CALLER is
 * required to have an `earned` result from the network in hand. It re-checks
 * the daily cap itself rather than trusting the UI, because the cap is what
 * gives a coin its floor value and a UI check is one accidental re-render away
 * from being wrong. `lib/rewardedAds.ts` explains why "earned" and "the ad
 * closed" are different events.
 */
export interface GoldSlice {
  goldCoins: number;
  /** Lifetime, for a stat line and for support tickets. Never spent. */
  goldCoinsEarnedTotal: number;

  adsWatchedToday: number;
  adDayStamp: number;
  lastFreeClaimAt: number;

  /** Sinks the player has bought. Access is permanent and survives prestige. */
  unlockedSinks: CoinSinkId[];

  /** Pays out one completed video. Returns the coins actually granted. */
  grantAdReward: () => number;
  /** The daily no-ad trickle. Returns coins granted, or 0 if already claimed. */
  claimFreeCoins: () => number;
  /** Buys a sink. Returns false and spends nothing when short or already owned. */
  unlockSink: (id: CoinSinkId) => boolean;
  hasUnlocked: (id: CoinSinkId) => boolean;
  adsLeftToday: () => number;
  canClaimFreeCoins: () => boolean;
}

const adStateOf = (s: GameState): AdState => ({
  adsWatchedToday: s.adsWatchedToday ?? 0,
  adDayStamp: s.adDayStamp ?? 0,
  lastFreeClaimAt: s.lastFreeClaimAt ?? 0,
});

export const createGoldSlice: StateCreator<GameState, [], [], GoldSlice> = (set, get) => ({
  goldCoins: 0,
  goldCoinsEarnedTotal: 0,
  adsWatchedToday: 0,
  adDayStamp: 0,
  lastFreeClaimAt: 0,
  unlockedSinks: [],

  grantAdReward: () => {
    const now = Date.now();
    const s = get();
    if (!canWatchAd(adStateOf(s), now)) return 0;

    /**
     * The counter is reset here rather than on a tick: a day boundary crossed
     * while the app was closed has to be noticed by whatever asks first, and
     * nothing else in the game cares. Same shape as the season's derived
     * window — the state is a cache of a question the clock answers.
     */
    const fresh = s.adDayStamp === 0 || !isSameLocalDay(s.adDayStamp, now);
    const watched = (fresh ? 0 : s.adsWatchedToday) + 1;

    set({
      goldCoins: s.goldCoins + COINS_PER_AD,
      goldCoinsEarnedTotal: s.goldCoinsEarnedTotal + COINS_PER_AD,
      adsWatchedToday: watched,
      adDayStamp: now,
    });
    track('ad_reward_granted', { coins: COINS_PER_AD, watchedToday: watched, cap: DAILY_AD_CAP });
    return COINS_PER_AD;
  },

  claimFreeCoins: () => {
    const now = Date.now();
    const s = get();
    if (!canClaimFree(adStateOf(s), now)) return 0;
    set({
      goldCoins: s.goldCoins + DAILY_FREE_COINS,
      goldCoinsEarnedTotal: s.goldCoinsEarnedTotal + DAILY_FREE_COINS,
      lastFreeClaimAt: now,
    });
    track('free_coins_claimed', { coins: DAILY_FREE_COINS });
    return DAILY_FREE_COINS;
  },

  unlockSink: (id) => {
    const s = get();
    if (s.unlockedSinks.includes(id)) return false;
    const sink = sinkById(id);
    if (s.goldCoins < sink.cost) return false;
    set({
      goldCoins: s.goldCoins - sink.cost,
      unlockedSinks: [...s.unlockedSinks, id],
    });
    track('coin_sink_unlocked', { id, cost: sink.cost, grants: sink.grants });
    return true;
  },

  hasUnlocked: (id) => get().unlockedSinks.includes(id),
  adsLeftToday: () => adsRemaining(adStateOf(get()), Date.now()),
  canClaimFreeCoins: () => canClaimFree(adStateOf(get()), Date.now()),
});
