/**
 * Gold Coins — the game's one premium currency, and the only thing in this
 * codebase that touches real-world monetization.
 *
 * It exists so a rewarded video has somewhere to land. Everything about its
 * design is downstream of one rule:
 *
 * ⚠️ COINS BUY ACCESS AND COSMETICS. NEVER INCOME.
 *
 * Not cash, not a multiplier, not a boost, not a discount, not a timer skip on
 * anything that produces money. The moment a video can be converted into
 * spendable value, the whole economy is a money printer with an ad in front of
 * it — every property price, every payback figure and every balance decision in
 * this game is priced against a player who earns money by playing. That is the
 * identical failure `contrabandMarket.ts` (a guaranteed round-trip margin) and
 * `mergers.ts` (a flat cost against a scaling benefit) were both written to
 * kill, except an ad-funded version cannot be tuned away afterwards: by then
 * the money is already in players' balances.
 *
 * The rule is enforced by the TYPE, not by review. `CoinSink.grants` has
 * exactly two members and neither can carry value, so a sink that hands out
 * cash has nowhere to declare itself and does not compile.
 *
 * ⚠️ ADS ACCELERATE, THEY NEVER GATE.
 *
 * Every coin available for a video is also available for free on a slower clock
 * (`DAILY_FREE_COINS`). A feature reachable ONLY by watching ads is a paywall
 * wearing a game's clothes; a feature reachable free in a few weeks or by ten
 * videos today is a shortcut, which is what a rewarded ad is supposed to be.
 * Same reasoning as the free pull in `data/heroes.ts`, where cash only ever
 * accelerates a collection you can also earn.
 *
 * Pure and store-free like every other `data/*` module: no zustand, no
 * `Date.now()` (the clock is always injected), no React.
 */

// ── what a coin is worth ─────────────────────────────────────────────────────

/**
 * Coins granted by one completed rewarded video.
 *
 * ⚠️ Granted on the ad network's EARNED callback only — never on open, never on
 * close, never optimistically. See `lib/rewardedAds.ts`.
 */
export const COINS_PER_AD = 5;

/**
 * Videos per day. A cap is not anti-player here, it is what gives a coin a
 * floor value: uncapped, the currency is worth whatever an idle afternoon can
 * farm and every price denominated in it stops meaning anything. It also keeps
 * the session from turning into a shift.
 */
export const DAILY_AD_CAP = 10;

/**
 * The free trickle, claimable once a day WITHOUT watching anything.
 *
 * This is the number that makes the system a shortcut rather than a paywall —
 * see the header. At 2/day the Analyst's 100 coins take 50 free claims.
 * Videos earn 5 coins each, subject to the daily cap.
 */
export const DAILY_FREE_COINS = 2;

// ── what coins buy ───────────────────────────────────────────────────────────

/**
 * ⚠️ The two-member union that IS the safety rule.
 *
 * `access`   — turns a surface on. Grants no resource; the surface itself still
 *              obeys every economic rule it would obey if it were free.
 * `cosmetic` — changes how something looks. Grants nothing at all.
 *
 * There is deliberately no `currency`, no `boost` and no `multiplier` member.
 * Adding one is a redesign of the game's economy, not a feature: the question
 * to answer first is "what now stops a player buying income with a video".
 */
export type CoinGrant = 'access' | 'cosmetic';

export type CoinSinkId = 'analyst';

export interface CoinSink {
  id: CoinSinkId;
  name: string;
  /** One line for the locked card. Says what you GET, not what it is. */
  pitch: string;
  cost: number;
  grants: CoinGrant;
}

/**
 * The Analyst is the launch sink, and it is the cleanest possible test of the
 * rule: it is a pure ADVISOR. It presses the same reducers at the same prices
 * the real screens charge, grants nothing, discounts nothing and is not an
 * input to any balance calculation (see `data/analyst.ts`). Unlocking it hands
 * the player information they could in principle work out with a calculator and
 * a lot of patience — which is exactly what `access` is allowed to mean.
 */
export const COIN_SINKS: readonly CoinSink[] = [
  {
    id: 'analyst',
    name: 'Personal AI Agent',
    pitch: 'Ranks income investments by cost, completion time and expected payback.',
    cost: 100,
    grants: 'access',
  },
] as const;

export function sinkById(id: CoinSinkId): CoinSink {
  const s = COIN_SINKS.find(x => x.id === id);
  if (!s) throw new Error('unknown coin sink: ' + id);
  return s;
}

/** The Analyst's price, quoted directly by the card that shows the lock. */
export const ANALYST_UNLOCK_COST = sinkById('analyst').cost;

// ── the daily clocks ─────────────────────────────────────────────────────────

/**
 * Whether two timestamps fall in the same LOCAL day.
 *
 * ⚠️ Local, not UTC, and deliberately the opposite of `data/season.ts`, which
 * derives its window from a UTC epoch precisely so every client agrees on the
 * week. The two want opposite things: a ladder must be the same week for
 * everybody, and a daily allowance must line up with the player's own idea of
 * "today" or someone in UTC+13 loses their free coins mid-afternoon. Nothing
 * here is ever compared against another player, so drift costs nothing.
 */
export function isSameLocalDay(a: number, b: number): boolean {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear()
    && x.getMonth() === y.getMonth()
    && x.getDate() === y.getDate();
}

export interface AdState {
  /** Videos already watched during the current local day. */
  adsWatchedToday: number;
  /** When the counter above was last touched. 0 = never. */
  adDayStamp: number;
  /** When the free daily coins were last claimed. 0 = never. */
  lastFreeClaimAt: number;
}

/** Videos still available today. Rolls over on the local date, not on a timer. */
export function adsRemaining(s: AdState, now: number): number {
  if (s.adDayStamp === 0 || !isSameLocalDay(s.adDayStamp, now)) return DAILY_AD_CAP;
  return Math.max(0, DAILY_AD_CAP - s.adsWatchedToday);
}

export function canWatchAd(s: AdState, now: number): boolean {
  return adsRemaining(s, now) > 0;
}

export function canClaimFree(s: AdState, now: number): boolean {
  return s.lastFreeClaimAt === 0 || !isSameLocalDay(s.lastFreeClaimAt, now);
}

/** ms until the daily allowances reset — i.e. until local midnight. */
export function msUntilReset(now: number): number {
  const d = new Date(now);
  d.setHours(24, 0, 0, 0);
  return d.getTime() - now;
}

// ── the pitch the locked card makes ──────────────────────────────────────────

export interface UnlockProgress {
  cost: number;
  have: number;
  short: number;
  /** Videos that would cover the gap. */
  adsToGo: number;
  /** Days of the free trickle alone that would cover it. */
  freeDaysToGo: number;
  affordable: boolean;
}

/**
 * ⚠️ Both paths are quoted, always, and the free one is never hidden.
 *
 * A locked card printing only "10 more videos" is an ad wall. Printing "10
 * videos, or 25 days" is an offer: the player can see exactly what the ads buy,
 * which is time, and decide whether that trade is worth it to them. It also
 * keeps us honest — if the free path is ever tuned so slow that nobody would
 * take it, that fact is on the screen instead of buried in a constant.
 */
export function unlockProgress(have: number, cost: number): UnlockProgress {
  const short = Math.max(0, cost - have);
  return {
    cost,
    have,
    short,
    adsToGo: Math.ceil(short / COINS_PER_AD),
    freeDaysToGo: Math.ceil(short / DAILY_FREE_COINS),
    affordable: have >= cost,
  };
}
