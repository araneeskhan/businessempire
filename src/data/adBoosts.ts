/**
 * adBoosts — the rewarded-video boosts, and the rules that keep them from
 * eating the game.
 *
 * Pure and store-free, like `goldCoins.ts` / `ledger.ts` / `combat.ts`. Numbers
 * in, numbers out — no zustand, no React, no `Date.now()` except where a clock
 * is passed in.
 *
 * ── ⚠️ THIS IS A DIFFERENT PROMISE FROM GOLD COINS. BOTH ARE KEPT. ──────────
 *
 * `goldCoins.ts` states that coins buy ACCESS and COSMETICS and never income,
 * and enforces it with `CoinGrant = 'access' | 'cosmetic'` — a union with
 * nowhere for a power grant to declare itself. That rule is untouched and this
 * module does not weaken it: **no boost here is purchasable with coins, and no
 * coin sink grants anything here.** The two systems share an ad adapter and
 * nothing else.
 *
 * What this module sells is POWER, deliberately, because that is what a rewarded
 * video is worth in an idle game. The wallet's old sentence — "nothing you watch
 * can be traded for an advantage" — was true when ads only bought coins, and
 * would have become a lie the moment this shipped. It now says what is actually
 * true: coins buy access and cosmetics; boosts are temporary and capped. A
 * promise that has to be softened to survive a feature is a promise that should
 * have been narrower, and this is the narrower one.
 *
 * ── ⚠️ EVERY BOOST DECLARES ITS OWN CEILING. THE TYPE REQUIRES IT. ──────────
 *
 * `dailyCap` is not optional, and a timed boost cannot omit `grantMs`/`maxStackMs`
 * (`TimedBoost` makes them required). So a boost that stacks forever, or that can
 * be farmed all night, has nowhere to declare itself and cannot be added without
 * deleting the rule first — the same structural trick `CoinGrant` uses.
 *
 * The three failures this is guarding against, all of which this codebase has
 * already had once:
 *
 *   unbounded stacking   → a "temporary" 2× that is really permanent, which is
 *                          exactly the CEO-event surge defect (`ceoEvents.ts`:
 *                          "a surge must be shorter than the MINIMUM gap").
 *   unbounded cash       → the CEO-event payout budget, which paid ~250% of
 *                          baseline income and made every other loop a rounding
 *                          error.
 *   permanent power      → the season-ladder rule. Miss a day of ads and you are
 *                          permanently behind, with no way to catch up.
 *
 * ── ⚠️ NOTHING HERE IS EVER REQUIRED, AND A FAILED AD NEVER COSTS ANYTHING ──
 *
 * Every boost accelerates something the player already gets: energy refills on
 * its own, heat decays on its own, research finishes on its own, offline
 * earnings are paid whether or not a video plays. An ad that is unavailable,
 * dismissed or broken leaves the game in exactly the state it was in — see
 * `store/slices/adBoostSlice.ts`, where the grant happens only on `earned` and
 * the daily counter is only spent on a grant.
 *
 * The one exception runs the other way: the level-up reward is granted BEFORE
 * its ad is shown and is not contingent on it, because that ad is an
 * interstitial the player did not opt into. Withholding a reward behind an
 * unskippable video is the pattern this file is otherwise built to avoid.
 */

// ─── Formats ──────────────────────────────────────────────────────────────────

/**
 * The two full-screen formats mediated by LevelPlay.
 *
 * `rewarded` is opt-in: the player pressed a button that said what they would
 * get. `interstitial` appears at a natural break WITHOUT being asked
 * for, which is why the only thing using it is the level-up flow and why that
 * reward is not contingent on it. Mixing the two up is how an idle game ends up
 * showing an unskippable video for something the player never requested.
 */
export type AdFormat = 'rewarded' | 'interstitial';

// ─── The catalog ──────────────────────────────────────────────────────────────

export type BoostId =
  | 'turbo'
  | 'levelUp'
  | 'bailout'
  | 'heatWipe'
  | 'energy'
  | 'offlineDouble'
  | 'researchRush'
  | 'heroShard'
  | 'taxExtension'
  | 'fuelDelivery'
  | 'factoryRush'
  | 'extraSpin'
  | 'workshopRush';

export interface BoostContext {
  facilityId?: string;
  fleetId?: string;
  jobId?: string;
  fuelGallons?: number;
}

export const FUEL_DELIVERY_GALLONS = 5_000;
export const MAX_FUEL_DELIVERY_GALLONS = 50_000;
export function fuelDeliveryQuote(operatingUnits: number, freeSpace: number): number {
  if (!Number.isFinite(operatingUnits) || operatingUnits <= 0 || !Number.isFinite(freeSpace)) return 0;
  return Math.max(0, Math.floor(Math.min(freeSpace, MAX_FUEL_DELIVERY_GALLONS,
    Math.max(FUEL_DELIVERY_GALLONS, operatingUnits * 120))));
}
export const WORKSHOP_RUSH_MS = 30_000;

interface BoostBase {
  id: BoostId;
  /** The button's own words. Says what the player GETS, never "watch an ad". */
  label: string;
  /** One line of what it does, printed under the button. */
  blurb: string;
  /** Where it appears, for the docs and for the Settings list. */
  where: string;
  format: AdFormat;
  /**
   * ⚠️ REQUIRED, and required to be finite. Uses per LOCAL day — see
   * `goldCoins.ts` for why the day is local and the season's week is UTC.
   */
  dailyCap: number;
  cooldownMs?: number;
}

/** A boost that runs on a clock. Both bounds are required by the type. */
interface TimedBoost extends BoostBase {
  kind: 'timed';
  /** Milliseconds added per completed video. */
  grantMs: number;
  /** ⚠️ Hard ceiling on the accumulated remainder. Never Infinity. */
  maxStackMs: number;
}

/** A boost that fires once and is over. */
interface InstantBoost extends BoostBase {
  kind: 'instant';
}

export type AdBoost = TimedBoost | InstantBoost;

// ─── Turbo ────────────────────────────────────────────────────────────────────

/**
 * The 2× income multiplier.
 *
 * ⚠️ It is a SEPARATE field from `activeSurges`, not an `addSurge` call. Surges
 * stack by MAX, so routing turbo through them would let a 1.5× CEO surge silently
 * swallow the thing the player just watched a video for — and would let turbo
 * swallow the CEO surge, which is worse, because the player would have been
 * charged a video for nothing. They multiply independently and both are capped.
 */
export const TURBO_MULT = 2;
export const TURBO_GRANT_MS = 5 * 60_000;
/** Six videos' worth. The stack is what stops "temporary" meaning "all evening". */
export const TURBO_MAX_MS = 30 * 60_000;

// ─── Level-up ─────────────────────────────────────────────────────────────────

/**
 * The XP ladder lives in `properties.ts` beside `getPlayerLevel`. This file used
 * to carry its own `XP_PER_LEVEL = 500` next to that one, which is two sources
 * of truth for one rule — and it is no longer a single number at all, since
 * levelling is a curve. Import `xpForLevel` / `xpLevelSpan` from there.
 */
export { XP_LEVEL_BASE, XP_LEVEL_STEP, xpForLevel, xpLevelSpan } from './properties';

/** The floor for the level-up cash bonus, at level 1→2. */
export const LEVELUP_CASH_BASE = 5_000;

/**
 * ⚠️ THE LEVEL-UP BONUS IS A FLAT TABLE, AND IS NOT ANCHORED TO INCOME.
 *
 * It used to be `max(flat, 10 minutes of current income)`, on the reasoning
 * that a fixed $5K stops being a prize by level 40. That reasoning was wrong in
 * the only way that matters: a grant proportional to income does not scale with
 * the player, it scales with the ENTIRE ECONOMY, so the prize grows exactly as
 * fast as the thing it is supposed to be a step toward and can never buy the
 * player anything they could not already almost afford.
 *
 * Reported from a live save at level 76: a single dismissable dialog paying
 * **+$367.70M**. That is the `ceoEvents.ts` defect — "anytime this sort of box
 * appear then it gives alot of income" — reproduced on a bigger surface, and it
 * makes properties, fleet, crime and the Floor a rounding error next to a
 * button that says Continue. The flat table pays $375K at that level.
 *
 * So the grant is now exactly what the ladder says, at every level:
 *
 *   Level  2 → +$5,000      Level  5 → +$20,000
 *   Level  3 → +$10,000     Level 10 → +$45,000
 *   Level  4 → +$15,000     Level  N → +$5,000 × (N − 1)
 *
 * ⚠️ IT BEING SMALL LATE IS THE POINT, NOT AN OVERSIGHT TO TUNE BACK OUT. The
 * celebration is the reward — the level, the rank title, and whatever the perks
 * row has to say. The cash is a garnish on it. A level-up must never be a
 * competitive way to earn money, because it is the one payout the player cannot
 * choose to skip and cannot lose, and anything that pays well under those two
 * conditions is the optimal strategy by construction.
 *
 * `incomePerSec` is deliberately NOT a parameter. Leaving it in "for later"
 * would keep both call sites subscribed to a per-second value they no longer
 * read (one of them a React component), and would leave the money printer one
 * uncommented line away from returning.
 */
export function levelUpCash(level: number): number {
  const lv = Math.max(2, Math.floor(finite(level)));
  return LEVELUP_CASH_BASE * (lv - 1);
}

/**
 * The rank title shown on the modal.
 *
 * Deliberately a FUNCTION of level rather than a 100-entry table: a table would
 * either run out (and print `undefined` at level 101) or have to be maintained
 * forever. Level 2 is "Tycoon Operator" because that is the first one a player
 * ever sees and it is the one that has to sound like a promotion.
 */
const TITLES: readonly string[] = [
  'Street Hustler',      // 1
  'Tycoon Operator',     // 2
  'Deal Maker',          // 3–4
  'Portfolio Builder',   // 5–9
  'Syndicate Boss',      // 10–14
  'Regional Magnate',    // 15–19
  'Venture Kingpin',     // 20–24
  'Industry Power',      // 25–34
  'Shadow Broker',       // 35–49
  'Empire Sovereign',    // 50–74
  'Legend of the City',  // 75+
] as const;

const TITLE_FLOORS: readonly number[] = [1, 2, 3, 5, 10, 15, 20, 25, 35, 50, 75];

export function levelTitle(level: number): string {
  const lv = Math.max(1, Math.floor(finite(level)));
  let i = 0;
  for (let k = 0; k < TITLE_FLOORS.length; k++) if (lv >= TITLE_FLOORS[k]) i = k;
  return TITLES[i];
}

// ─── What a level actually unlocks ────────────────────────────────────────────

/**
 * ⚠️ THE PERKS LIST IS DERIVED FROM THE REAL GATES, NEVER WRITTEN BY HAND.
 *
 * A celebration modal listing "New Property Tier Unlocked!" at a level where
 * nothing unlocks is the `warRoom.ts` failure — "a number the player will act on
 * must not be invented" — dressed up in gold. Worse, it is unfalsifiable from
 * the player's side: they cannot tell a real unlock from a decorative one until
 * they go looking and find nothing.
 *
 * These are the levels the game genuinely gates on, and they are exported so the
 * screens that gate can import them instead of repeating the literal. Anything
 * not on this list produces a modal with no perks row, which is correct and
 * honest — the cash bonus is still real.
 */
export interface LevelUnlock {
  level: number;
  label: string;
  where: string;
}

/**
 * ⚠️ CRIME AND ARMY ARE NOT ON THIS LIST, AND MUST NOT BE ADDED BACK.
 *
 * They were, at 10 and 15 — the numbers `CLAUDE.md` still quotes. But
 * `TAB_UNLOCK_LEVEL` in `TabBar3D.tsx` is `{}`: the tabs stopped being level-
 * gated and nothing updated the prose. A celebration promising a tab the player
 * has had open since level 1 is exactly the invented-perk failure this block
 * exists to prevent, and it is the most damaging kind — the first level-up a new
 * player ever sees would be the one that lied to them.
 *
 * If tab gating ever returns, it comes back here by IMPORTING the gate, not by
 * copying its number.
 */
export const LEVEL_UNLOCKS: readonly LevelUnlock[] = [
  { level: 20, label: 'Ventures',         where: 'Empire › Finance' },
  { level: 35, label: 'Black Market',     where: 'Empire › Underground' },
  { level: 35, label: 'The Floor',        where: 'Empire › Black Market' },
  { level: 50, label: 'Auction House',    where: 'Empire › Finance' },
] as const;

/**
 * Gate constants, exported so the screens stop hard-coding them.
 *
 * `FLOOR_UNLOCK_LEVEL` is deliberately NOT re-exported here: it lives in
 * `blackMarketFloorSlice.ts`, and importing a store slice into this module would
 * cost it the purity its whole test suite depends on. The 35 above is a copy,
 * and the only one — if it drifts, the modal over-promises by one screen.
 */
export const VENTURES_LEVEL = 20;
export const BLACK_MARKET_LEVEL = 35;
export const AUCTION_LEVEL = 50;

export function unlocksAtLevel(level: number): LevelUnlock[] {
  const lv = Math.floor(finite(level));
  return LEVEL_UNLOCKS.filter(u => u.level === lv);
}

// ─── The boosts ───────────────────────────────────────────────────────────────

export const AD_BOOSTS: readonly AdBoost[] = [
  { id: 'fuelDelivery', kind: 'instant', format: 'rewarded', dailyCap: 3, cooldownMs: 5 * 60_000,
    label: 'Emergency fuel delivery', blurb: 'Scales with your fleet, up to 50,000 gallons.', where: 'Transport / Fuel' },
  { id: 'factoryRush', kind: 'instant', format: 'rewarded', dailyCap: 3, cooldownMs: 5 * 60_000,
    label: 'Accelerate one batch', blurb: 'One extra production cycle. Normal inputs and storage required.', where: 'Industry / Factories' },
  { id: 'extraSpin', kind: 'instant', format: 'rewarded', dailyCap: 1,
    label: 'Extra daily spin', blurb: 'One extra spin with the same prize pool and odds.', where: 'Daily Spin' },
  { id: 'workshopRush', kind: 'instant', format: 'rewarded', dailyCap: 2, cooldownMs: 5 * 60_000,
    label: 'Express refit', blurb: 'Remove 30 seconds from a refit. Unused time is saved for the next one.', where: 'Transport / Fleet workshop' },
  {
    id: 'turbo', kind: 'timed', format: 'rewarded',
    label: '2× Turbo Boost',
    blurb: 'Doubles all income for 5 minutes.',
    where: 'Dashboard',
    grantMs: TURBO_GRANT_MS,
    maxStackMs: TURBO_MAX_MS,
    dailyCap: 12,
  },
  {
    id: 'levelUp', kind: 'instant', format: 'interstitial',
    label: 'Claim Rewards & Continue',
    blurb: 'Collects the level-up bonus.',
    where: 'Level-up modal',
    // Levels are the cap. A player cannot manufacture one, so this is a
    // backstop against a runaway XP bug rather than a spending limit.
    dailyCap: 40,
  },
  {
    id: 'bailout', kind: 'instant', format: 'rewarded',
    label: 'Emergency Lawyer',
    blurb: 'Clears the arrest timer immediately.',
    where: 'Crime › result',
    dailyCap: 8,
  },
  {
    id: 'heatWipe', kind: 'instant', format: 'rewarded',
    label: 'Bribe the Informant',
    blurb: 'Drops police heat to zero.',
    where: 'Crime',
    dailyCap: 6,
  },
  {
    id: 'energy', kind: 'instant', format: 'rewarded',
    label: 'Energy Surge',
    blurb: 'Refills crime energy to full.',
    where: 'Crime',
    dailyCap: 10,
  },
  {
    id: 'offlineDouble', kind: 'instant', format: 'rewarded',
    label: 'Double Offline Earnings',
    blurb: 'Doubles what you banked while away.',
    where: 'Welcome-back modal',
    // Once per return. The modal only appears after a real absence, so the
    // clock does the limiting; this is the backstop.
    dailyCap: 10,
  },
  {
    id: 'researchRush', kind: 'instant', format: 'rewarded',
    label: 'Rush Research',
    blurb: 'Takes 30 minutes off the active project.',
    where: 'HQ › R&D',
    dailyCap: 6,
  },
  {
    id: 'heroShard', kind: 'instant', format: 'rewarded',
    label: 'Free Recruit Draw',
    blurb: 'One standard hero pull, on the house.',
    where: 'Army › Heroes',
    // ⚠️ ONE. Heroes are the game's largest combat multiplier and their prices
    // were deliberately re-anchored to the property ladder (`data/heroes.ts`);
    // a farmable pull would undo that whole pass in an evening.
    dailyCap: 1,
  },
  {
    id: 'taxExtension', kind: 'instant', format: 'rewarded',
    label: 'File a 24h Extension',
    blurb: 'Delays the bill. The debt is unchanged.',
    where: 'Legal › Tax',
    dailyCap: 2,
  },
] as const;

const BY_ID = new Map<BoostId, AdBoost>(AD_BOOSTS.map(b => [b.id, b]));

export function boostById(id: BoostId): AdBoost {
  const b = BY_ID.get(id);
  if (!b) throw new Error(`Unknown ad boost: ${id}`);
  return b;
}

// ─── Per-boost tuning ─────────────────────────────────────────────────────────

/** How much time one video removes from an in-flight research project. */
export const RESEARCH_RUSH_MS = 30 * 60_000;

/**
 * How long a tax extension pushes the deadline out.
 *
 * ⚠️ IT DELAYS, IT DOES NOT FORGIVE. The bill and any arrears are untouched —
 * `data/tax.ts` treats arrears as a real debt that survives even prestige, and
 * an ad that erased one would make the tax system optional for anyone willing
 * to watch a video. All this buys is time to raise the cash.
 */
export const TAX_EXTENSION_MS = 24 * 60 * 60_000;

/** The multiplier on a pending offline payout. */
export const OFFLINE_DOUBLE_MULT = 2;

// ─── Daily counters ───────────────────────────────────────────────────────────

/**
 * Per-boost daily usage.
 *
 * Keyed by id and stamped with the local day it was written, so a single stamp
 * resets every counter at the player's own midnight. Same local-day rule as
 * `goldCoins.ts`, and deliberately NOT the season's UTC week: an allowance has
 * to reset at your midnight, or a player in UTC+12 gets theirs at lunchtime.
 */
export interface BoostUseState {
  /** boost id → uses so far today. */
  used: Partial<Record<BoostId, number>>;
  /** Any timestamp from the local day `used` was written on. 0 = never. */
  dayStamp: number;
  lastUsedAt?: Partial<Record<BoostId, number>>;
}

export function isSameLocalDay(a: number, b: number): boolean {
  const x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear()
    && x.getMonth() === y.getMonth()
    && x.getDate() === y.getDate();
}

/** Uses left today. A stale stamp means the whole map has already expired. */
export function usesRemaining(s: BoostUseState, id: BoostId, now: number): number {
  const cap = boostById(id).dailyCap;
  if (!s || s.dayStamp === 0 || !isSameLocalDay(s.dayStamp, now)) return cap;
  return Math.max(0, cap - (s.used?.[id] ?? 0));
}

export function canUse(s: BoostUseState, id: BoostId, now: number): boolean {
  return usesRemaining(s, id, now) > 0 && boostCooldownRemaining(s, id, now) === 0;
}

export function boostCooldownRemaining(s: BoostUseState, id: BoostId, now: number): number {
  const last = s?.lastUsedAt?.[id];
  return typeof last === 'number' && Number.isFinite(last) && last > 0
    ? Math.max(0, Math.min(boostById(id).cooldownMs ?? 0, last + (boostById(id).cooldownMs ?? 0) - now)) : 0;
}

/**
 * Records one use. Pure — returns the next state, never mutates.
 *
 * ⚠️ Called only after an `earned` result. A dismissed or unavailable ad must
 * not spend an allowance, or a player with no ad fill loses their day's boosts
 * to a network problem they cannot see.
 */
export function recordUse(s: BoostUseState, id: BoostId, now: number): BoostUseState {
  const fresh = !s || s.dayStamp === 0 || !isSameLocalDay(s.dayStamp, now);
  const used = fresh ? {} : { ...(s.used ?? {}) };
  used[id] = (used[id] ?? 0) + 1;
  return { used, dayStamp: now,
    ...(s?.lastUsedAt || boostById(id).cooldownMs ? { lastUsedAt: { ...s?.lastUsedAt, ...(boostById(id).cooldownMs ? { [id]: now } : {}) } } : {}) };
}

// ─── Timed-boost maths ────────────────────────────────────────────────────────

/**
 * Extends a timed boost, clamped to its ceiling.
 *
 * Takes the CURRENT expiry rather than a remaining duration so a boost that has
 * already lapsed restarts from `now` instead of crediting time that ran out
 * while the app was closed.
 */
export function extendBoost(expiryAt: number, now: number, id: BoostId): number {
  const b = boostById(id);
  if (b.kind !== 'timed') return expiryAt;
  const remaining = Math.max(0, finite(expiryAt) - now);
  return now + Math.min(b.maxStackMs, remaining + b.grantMs);
}

/** Milliseconds left on a timed boost, floored at zero. */
export function boostRemainingMs(expiryAt: number, now: number): number {
  return Math.max(0, finite(expiryAt) - now);
}

export function isBoostActive(expiryAt: number, now: number): boolean {
  return boostRemainingMs(expiryAt, now) > 0;
}

/**
 * Whether another video would actually add time.
 *
 * ⚠️ The button has to go away at the ceiling. Offering a video that grants
 * nothing is the action-button rule (`can act → accent · cannot → dim + WHY`)
 * applied to money the player is paying with attention.
 */
export function canExtend(expiryAt: number, now: number, id: BoostId): boolean {
  const b = boostById(id);
  if (b.kind !== 'timed') return true;
  return boostRemainingMs(expiryAt, now) < b.maxStackMs;
}

/** `mm:ss`, for the live countdown. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(finite(ms) / 1000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/** The live income multiplier from turbo. Exactly 1 when it is not running. */
export function turboMultiplier(expiryAt: number, now: number): number {
  return isBoostActive(expiryAt, now) ? TURBO_MULT : 1;
}

// ─── Failure wording ──────────────────────────────────────────────────────────

/**
 * What to tell the player when an ad does not happen.
 *
 * ⚠️ Every branch is a distinct sentence, because they need distinct reactions:
 * "no fill" means try later, "dismissed" means they chose this and should not be
 * scolded for it, and "capped" means come back tomorrow. A single generic
 * "something went wrong" trains players to stop pressing the button.
 */
export type BoostFailure = 'unavailable' | 'dismissed' | 'error' | 'capped' | 'maxed';

export function failureMessage(f: BoostFailure): { title: string; subtitle: string } {
  switch (f) {
    case 'unavailable':
      return { title: 'No sponsor video right now',
               subtitle: 'None available at the moment — please try again shortly.' };
    case 'dismissed':
      return { title: 'Video closed early',
               subtitle: 'Watch it through to the end to collect the reward.' };
    case 'error':
      return { title: 'Video could not play',
               subtitle: 'Nothing was lost. Try again in a moment.' };
    case 'capped':
      return { title: "That's all for today",
               subtitle: 'This one resets at midnight, your time.' };
    case 'maxed':
      return { title: 'Already at the maximum',
               subtitle: 'Spend some of it before topping up again.' };
  }
}

// ─── shared ───────────────────────────────────────────────────────────────────

function finite(x: unknown): number {
  return typeof x === 'number' && Number.isFinite(x) ? x : 0;
}
