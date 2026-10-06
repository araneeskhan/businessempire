/**
 * analyst — the on-device recommendation engine.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * This game has twenty-six systems that all take money, and nothing anywhere
 * answers the one question a player asks every single session:
 *
 *     "I have $40M. Where does it go?"
 *
 * The Ledger says what you OWN. The Command board says what is IDLE. Goals say
 * what the next OBJECTIVE is. Notifications say what is URGENT. None of them
 * price a purchase against another purchase, so the actual decision — capital
 * allocation — was left entirely to the player's arithmetic, across twelve
 * property tiers, thirteen fleets, six global upgrades and ten advisors, each
 * with its own escalating cost curve, its own discount stack and its own
 * milestone cliffs. In practice nobody does that arithmetic. They buy whatever
 * screen they happen to be on.
 *
 * That is this module's whole charter, and it is deliberately narrow: **rank
 * the things money can be spent on, by how long until they have paid for
 * themselves.** It does not nag, it does not duplicate the four surfaces above,
 * and it never grants anything.
 *
 * ── Pure and store-free ────────────────────────────────────────────────────
 * Same discipline as `ledger.ts` / `command.ts` / `combat.ts` / `warRoom.ts`.
 * Plain numbers in, ranked rows out — no zustand, no React, no clock, no
 * `Date.now()`. `store/analystSelector.ts` is the only file that knows where
 * each number lives, and it is the only file allowed to import the store.
 *
 * ── ⚠️ It NEVER re-derives an income formula ───────────────────────────────
 * `gain` arrives already measured. The selector computes it by cloning the game
 * state with the purchase applied and re-running the REAL income function, then
 * subtracting. That is the single most important decision in this feature:
 * property income alone folds in upgrade curves, manager doubling, milestone
 * bonuses, per-tier milestone CAPS, maintenance rates, enterprise doubling,
 * market events, advisor and research multipliers, region bonuses, reputation,
 * the economic phase, prestige, synergies, Vale's skim and the tax garnish.
 * A second copy of that in here would be wrong within a week, and wrong advice
 * is worse than no advice — it is the `warRoom.ts` "`unknown` is a real verdict"
 * rule applied to money.
 *
 * ── The learned part ───────────────────────────────────────────────────────
 * `Affinity` is a small on-device model of what the player actually does with
 * the advice, updated as a bandit (see `applyOutcome`). It nudges the ranking;
 * it can never dictate it. See the bounds note on `WEIGHT_MIN`/`WEIGHT_MAX`.
 */

// ─── Categories ───────────────────────────────────────────────────────────────

/**
 * The kinds of move the analyst is allowed to rank.
 *
 * ⚠️ Every one of these must be a purchase whose income effect can be MEASURED.
 * Anything whose benefit is a guess (a research node with a non-income effect,
 * a prestige reset, a stock position, a crime) is out of scope by construction —
 * a recommendation carrying an invented payback number is exactly the failure
 * `warRoom.ts` documents for unscouted targets.
 */
export type MoveCategory =
  | 'property'
  | 'upgrade'
  | 'manager'
  | 'globalUpgrade'
  | 'advisor'
  | 'fleet'
  | 'fleetUpgrade';

export const MOVE_CATEGORIES: readonly MoveCategory[] = [
  'property', 'upgrade', 'manager', 'globalUpgrade', 'advisor', 'fleet', 'fleetUpgrade',
] as const;

/** Human label for a category, used by the card's filter row and the reasons. */
export const CATEGORY_LABEL: Record<MoveCategory, string> = {
  property:      'Property',
  upgrade:       'Upgrade',
  manager:       'Manager',
  globalUpgrade: 'Corporate',
  advisor:       'Advisor',
  fleet:         'Fleet',
  fleetUpgrade:  'Fleet upgrade',
};

// ─── Inputs ───────────────────────────────────────────────────────────────────

export interface Candidate {
  /** Delay before the extra yield starts, after the purchase is paid for. */
  activationDelaySec?: number;
  /** Stable across ticks — `${category}:${targetId}`. The affinity model and
   *  the card's press handler both key on it. */
  id: string;
  category: MoveCategory;
  /** What the player is buying, in their words. "Buy Casino", "Hire Manager". */
  label: string;
  /** The thing it acts on. "Casino", "Cargo Airline". */
  target: string;
  /** ⚠️ What the player will ACTUALLY pay — after every discount that applies
   *  at this instant (prestige, advisors, research, a live black-market
   *  discount). Quoting the catalogue price would make the payback optimistic
   *  by up to 80%. */
  cost: number;
  /** Income per second the empire gains, measured by re-running the real income
   *  function against a cloned state. Net of anything the purchase also costs
   *  per second (an advisor's salary). */
  gain: number;
  /** Where the player goes to do it — printed on the row. */
  where: string;
}

/** The on-device preference model. Missing key === `AFFINITY_START`. */
export type Affinity = Partial<Record<MoveCategory, number>>;

export interface AnalystSnapshot {
  /** Spendable cash on hand. */
  cash: number;
  /** Current net income per second — the rate the wait is computed at. */
  incomePerSec: number;
  candidates: Candidate[];
  affinity: Affinity;
}

// ─── Outputs ──────────────────────────────────────────────────────────────────

export interface Move extends Candidate {
  /** `cost / gain` — seconds for the purchase to repay itself once bought. */
  paybackSec: number;
  /** Seconds of saving before it can be bought. 0 when already affordable. */
  waitSec: number;
  /** `waitSec + activationDelaySec + paybackSec`. How long from NOW until this
   *  money is back. Ranking on payback alone recommends things you cannot buy
   *  for two hours; ranking on affordability alone recommends whatever is
   *  cheapest, forever. */
  timeToValue: number;
  /** `timeToValue × weightFor(affinity)` — the actual sort key. */
  score: number;
  affordable: boolean;
  /** `gain / incomePerSec` — how much this moves the needle, as a fraction. */
  lift: number;
}

// ─── Tuning ───────────────────────────────────────────────────────────────────

/** A category the player has neither taken nor ignored sits exactly neutral. */
export const AFFINITY_START = 0.5;

/** How hard one ACCEPT pulls a category's affinity toward 1. */
export const LEARN_RATE = 0.12;

/**
 * How hard one IGNORE pushes it toward 0.
 *
 * Deliberately a third of `LEARN_RATE`. A shown-and-not-taken row is weak
 * evidence — the player may simply not have opened the card — while a tap is a
 * direct statement of intent. Symmetric rates would let a single session of
 * scrolling past bury a category the player likes.
 */
export const IGNORE_RATE = 0.04;

/**
 * ⚠️ THE BOUNDS ARE THE WHOLE SAFETY ARGUMENT.
 *
 * The learned weight multiplies the score, so it can only ever reorder moves
 * that were already close. At the extremes a hated category is penalised 25%
 * and a loved one favoured 20% — which means a move that is genuinely twice as
 * good still wins from a standing start of zero affinity.
 *
 * Without that clamp the model starves: a category ranked to the bottom is
 * never shown, never gets taken, and so can never earn its way back — the
 * classic bandit failure. The same shape as `MAX_SKIM` for Vale and
 * `garnishMultiplier` for tax arrears: a CAPPED MULTIPLIER, never a
 * subtraction, so the thing being scaled can sting but can never reach zero.
 */
export const WEIGHT_MIN = 0.80;
export const WEIGHT_MAX = 1.25;

/**
 * A move must add at least this fraction of current income to be worth a
 * recommendation.
 *
 * Not a balance lever — a NOISE floor. Buying a 401st apartment at $4B/s adds a
 * figure that rounds to nothing on screen, and a card whose top row reads
 * "+$0.00/s" reads as broken. 0.1% is low enough that genuine early-game moves
 * (where one apartment IS the empire) always clear it.
 */
export const MIN_LIFT = 0.001;

/**
 * At most this many moves from any one category in the ranked list.
 *
 * Pure score ordering returns "Buy Casino / Buy Casino / Buy Casino" — the same
 * escalating line three times — because the second-cheapest thing after the
 * best move is usually the same move again. A player asking "where does my
 * money go" is choosing between KINDS of spending, so the list has to contain
 * more than one kind to be a choice at all.
 */
export const MAX_PER_CATEGORY = 2;

// ─── The model ────────────────────────────────────────────────────────────────

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const finite = (x: unknown): number =>
  typeof x === 'number' && Number.isFinite(x) ? x : 0;

/** A category's affinity, defaulted. */
export function affinityOf(a: Affinity, c: MoveCategory): number {
  const v = a?.[c];
  return typeof v === 'number' && Number.isFinite(v) ? clamp01(v) : AFFINITY_START;
}

/**
 * The score multiplier for a category. Higher affinity → LOWER multiplier,
 * because the score is a time and lower sorts first.
 */
export function weightFor(a: Affinity, c: MoveCategory): number {
  return WEIGHT_MAX - (WEIGHT_MAX - WEIGHT_MIN) * affinityOf(a, c);
}

/**
 * One round of learning.
 *
 * `taken` is the category the player acted on (null if they acted on nothing).
 * `shown` is every category that was on screen at the time — the ones that had
 * their chance. A category absent from both is untouched: the model only
 * updates on evidence, so a system the player has not unlocked yet never drifts.
 */
export function applyOutcome(
  a: Affinity,
  taken: MoveCategory | null,
  shown: readonly MoveCategory[],
): Affinity {
  const next: Affinity = { ...a };
  for (const c of shown) {
    if (c === taken) continue;
    next[c] = clamp01(affinityOf(a, c) * (1 - IGNORE_RATE));
  }
  if (taken) {
    const v = affinityOf(a, taken);
    next[taken] = clamp01(v + (1 - v) * LEARN_RATE);
  }
  return next;
}

// ─── Ranking ──────────────────────────────────────────────────────────────────

/** Seconds for a purchase to repay itself. `Infinity` when it never does. */
export function paybackSec(cost: number, gain: number): number {
  if (!(gain > 0)) return Infinity;
  return Math.max(0, finite(cost)) / gain;
}

/** Seconds of saving before `cost` is affordable at `ips`. */
export function waitSec(cost: number, cash: number, ips: number): number {
  const short = finite(cost) - finite(cash);
  if (short <= 0) return 0;
  if (!(ips > 0)) return Infinity;
  return short / ips;
}

/**
 * Rank every candidate. Returns the full ordered list — the caller decides how
 * many to draw.
 *
 * Candidates that cannot pay for themselves (`gain <= 0`) are DROPPED rather
 * than ranked last: a row with no payback has no place on a board whose only
 * column is payback, and printing "never" against a purchase the player may
 * have very good non-income reasons to make would be actively misleading.
 */
export function rankMoves(snap: AnalystSnapshot): Move[] {
  const cash = finite(snap?.cash);
  const ips = finite(snap?.incomePerSec);
  const affinity = snap?.affinity ?? {};

  const moves: Move[] = [];
  for (const c of snap?.candidates ?? []) {
    const gain = finite(c?.gain);
    const cost = finite(c?.cost);
    if (!(gain > 0) || !(cost > 0)) continue;

    const lift = ips > 0 ? gain / ips : 1;
    if (lift < MIN_LIFT) continue;

    const pay = paybackSec(cost, gain);
    const wait = waitSec(cost, cash, ips);
    const activationDelaySec = Math.max(0, finite(c.activationDelaySec));
    const ttv = pay + wait + activationDelaySec;
    if (!Number.isFinite(ttv)) continue;

    moves.push({
      ...c,
      cost,
      gain,
      activationDelaySec,
      paybackSec: pay,
      waitSec: wait,
      timeToValue: ttv,
      score: ttv * weightFor(affinity, c.category),
      affordable: wait === 0,
      lift,
    });
  }

  // Ties broken by cost so the cheaper of two equal moves leads — at equal
  // time-to-value the smaller commitment is strictly the better advice.
  moves.sort((a, b) => (a.score - b.score) || (a.cost - b.cost));
  return moves;
}

/**
 * The ranked list thinned to at most `MAX_PER_CATEGORY` per category, then cut
 * to `limit`. This is what the card draws.
 */
export function featuredMoves(moves: readonly Move[], limit: number): Move[] {
  const seen = new Map<MoveCategory, number>();
  const out: Move[] = [];
  for (const m of moves) {
    const n = seen.get(m.category) ?? 0;
    if (n >= MAX_PER_CATEGORY) continue;
    seen.set(m.category, n + 1);
    out.push(m);
    if (out.length >= limit) break;
  }
  return out;
}

// ─── Wording ──────────────────────────────────────────────────────────────────

/** Compact duration, in the units the rest of the app uses. */
export function shortDuration(sec: number): string {
  if (!Number.isFinite(sec)) return 'never';
  if (sec < 1) return 'instant';
  if (sec < 60) return `${Math.round(sec)}s`;
  if (sec < 3600) return `${Math.round(sec / 60)}m`;
  if (sec < 86400) return `${(sec / 3600).toFixed(sec < 36000 ? 1 : 0)}h`;
  return `${(sec / 86400).toFixed(1)}d`;
}

/**
 * The one-line justification printed under a move.
 *
 * ⚠️ It states the MEASURED facts and nothing else. No "great value!", no
 * "recommended for you" — every claim on this row has to be a number the player
 * could check, because the moment one of them is a vibe the whole board becomes
 * unfalsifiable.
 */
export function explain(m: Move): string {
  // ⚠️ `shortDuration` returns the ADVERB "instant" for a sub-second payback,
  // which reads as "pays for itself in instant" when inlined. Observed live on a
  // developed save, where a 5% global upgrade repays in well under a second.
  const pays = m.paybackSec < 1
    ? 'pays for itself instantly'
    : `pays for itself in ${shortDuration(m.paybackSec)}`;
  const starts = (m.activationDelaySec ?? 0) > 0 ? ` · yield starts after ${shortDuration(m.activationDelaySec!)}` : '';
  if (m.affordable) return `Affordable now · ${pays}${starts}`;
  return `Save ${shortDuration(m.waitSec)} · then ${pays}${starts}`;
}

/**
 * How the ranked list rates against the alternatives, as a percentile-ish
 * banner figure: how much sooner the top move returns its money than the median
 * of everything else on the board. Returns null when there is nothing to
 * compare against, which is a real answer — see the `unknown` rule.
 */
export function edgeOverMedian(moves: readonly Move[]): number | null {
  if (moves.length < 3) return null;
  const sorted = moves.map(m => m.timeToValue).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const best = sorted[0];
  if (!(median > 0) || !(best > 0) || median <= best) return null;
  return median / best;
}
