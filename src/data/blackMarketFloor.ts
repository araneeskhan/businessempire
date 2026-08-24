/**
 * The Floor — the black market's auction room and its resale desk.
 *
 * ── Why this replaced the old contraband screen ────────────────────────────
 * The Black Market's Trading tab was Stocks with different art: one mid price,
 * a sparkline, a quantity stepper, a Buy button and a Sell button. Every
 * decision it offered — pick a line, pick a size, press a direction — the
 * Portfolio's stock tab already offered, with better numbers. There was no
 * reason to smuggle rather than invest.
 *
 * Smuggling should feel like SOURCING and MOVING goods, not like holding a
 * ticker. So the two sides are now two different games:
 *
 *   BUY  — a timed lot comes up on the floor, named rivals bid against you in
 *          real time, and the last bid standing wins it.
 *   SELL — you set an ask on what you hold, buyers approach over time with
 *          offers (often partial, often insulting), and you accept or refuse.
 *
 * ── The rule that shapes every number in this file ─────────────────────────
 * `contrabandMarket.ts` exists because buying and selling at the same quoted
 * price made an instant round trip a guaranteed 12–40% — a money printer whose
 * only limit was tapping speed. An auction can reintroduce that bug in one
 * line, so the economics are pinned by three constants and asserted by tests:
 *
 *   • Every lot has a hidden FAIR VALUE (street price × quantity).
 *   • Bidding opens at `START_FRACTION` (35%) of fair value.
 *   • No rival's ceiling reaches fair value (`MAX_RIVAL_CEILING` = 0.85), and
 *     no buyer's offer exceeds it (`MAX_OFFER_FRACTION` = 1.00).
 *
 * So your margin is *what you did not have to pay*. Win a quiet lot at 40% of
 * fair and resale is enormous; get dragged to 0.85 by a whale and you can lose
 * money. Profit is a bidding decision, never a button. That also means the
 * player — and only the player — can choose to overpay, which is the honest
 * shape for a risk economy.
 *
 * Pure and store-free, like `combat.ts`, `nemesis.ts` and `season.ts`: no
 * zustand, no React, no `Date.now()`, RNG injected. That is what makes the
 * auction testable, because a real one takes a minute to watch once.
 */
import type { ContrabandDef } from './contraband';

// ─────────────────────────────────────────────────────────────────────────────
// Economics
// ─────────────────────────────────────────────────────────────────────────────

/** Where bidding opens, as a fraction of the lot's fair value. */
export const START_FRACTION = 0.35;

/**
 * The highest fraction of fair value any rival will pay.
 *
 * ⚠️ This must stay strictly below 1. A rival willing to pay fair value can
 * push the player to a lot that cannot be resold at a profit no matter how
 * well they then trade — the same "structurally unwinnable" failure
 * `rivals.ts` documents for net worth and `nemesis.ts` for Vale's garrison.
 * The floor has to stay beatable by patience.
 */
export const MAX_RIVAL_CEILING = 0.85;

/**
 * The highest fraction of fair value any buyer will pay for finished goods.
 *
 * Capped at exactly the street price: a fence never pays more than the goods
 * are worth. Combined with the ceiling above, the best possible round trip is
 * "won at 0.35, sold at 1.00" and the worst is "won at 0.85, sold at 0.62" —
 * a real spread of outcomes rather than a guaranteed margin.
 */
export const MAX_OFFER_FRACTION = 1.0;

/**
 * The lowest ceiling any buyer in the roster is allowed to have.
 *
 * A market where every fence tops out at 40% of street price is not a market,
 * it is a tax — the sell side has to be worth walking into. Asserted over the
 * whole roster so a future "even stingier" buyer cannot quietly make holding
 * goods pointless.
 */
export const MIN_OFFER_FRACTION = 0.62;

/** Lot runtime. Long enough to think, short enough to feel live. */
export const LOT_DURATION_MS = 60_000;

/** Gap between one lot closing and the next appearing. */
export const LOT_COOLDOWN_MS = 45_000;

/**
 * A bid inside this window pushes the close back — the anti-snipe rule.
 *
 * Without it the dominant strategy is to ignore the whole auction and bid the
 * minimum with one second left, which makes the rivals decorative and the
 * countdown a lie. Real auction houses extend for the same reason.
 */
export const ANTISNIPE_WINDOW_MS = 8_000;
export const ANTISNIPE_EXTENSION_MS = 8_000;

/**
 * Hard cap on extensions, so a lot cannot be kept alive forever by a player
 * and a whale trading minimum bids at the buzzer.
 */
export const MAX_EXTENSIONS = 4;

/** Minimum raise, as a fraction of the standing bid. */
export const MIN_INCREMENT_FRACTION = 0.05;

/** How long an offer stays on the table before the buyer walks. */
export const OFFER_TTL_MS = 90_000;

/** Most offers a single listing may accumulate before buyers stop arriving. */
export const MAX_OPEN_OFFERS = 3;

/** Cash value a lot is sized to, before the good's own price scaling. */
const LOT_BUDGET = 400_000;

// ─────────────────────────────────────────────────────────────────────────────
// Rivals
// ─────────────────────────────────────────────────────────────────────────────

export type RivalTrait = 'aggressive' | 'patient' | 'cautious' | 'whale';

export interface RivalDef {
  id: string;
  name: string;
  trait: RivalTrait;
  /** Ceiling as a fraction of fair value, before per-lot jitter. */
  ceiling: number;
  /** Seconds this rival waits between bids. */
  cadenceSec: number;
  /**
   * Rivals only start bidding once the clock is at or below this many seconds.
   * A patient rival sits out the early rounds and arrives late, which is what
   * makes "I am winning comfortably" a trap rather than a state.
   */
  entersAtSec: number;
  /** Said when this rival outbids you. */
  taunt: string;
}

/**
 * Four temperaments, deliberately readable from behaviour alone.
 *
 * The player is not told a rival's ceiling — they learn "Serik always folds
 * early" and "Dumas will not stop" by losing to them, which is the only kind
 * of AI worth writing for a 60-second loop.
 */
export const RIVAL_ROSTER: RivalDef[] = [
  { id: 'serik',  name: 'Serik Bataev',  trait: 'cautious',   ceiling: 0.55, cadenceSec: 13, entersAtSec: 60, taunt: 'Fine. That one I can pay for.' },
  { id: 'marisa', name: 'Marisa Okonjo', trait: 'aggressive', ceiling: 0.72, cadenceSec:  9, entersAtSec: 60, taunt: 'Do not embarrass yourself.' },
  { id: 'yusuf',  name: 'Yusuf Demir',   trait: 'cautious',   ceiling: 0.58, cadenceSec: 15, entersAtSec: 45, taunt: 'A little more, then. Only a little.' },
  { id: 'lena',   name: 'Lena Voss',     trait: 'patient',    ceiling: 0.78, cadenceSec: 11, entersAtSec: 22, taunt: 'You were holding that too loosely.' },
  { id: 'dumas',  name: 'Auguste Dumas', trait: 'whale',      ceiling: 0.85, cadenceSec: 14, entersAtSec: 35, taunt: 'I am not here to trade. I am here to own it.' },
  { id: 'kwan',   name: 'Kwan Ji-ho',    trait: 'patient',    ceiling: 0.74, cadenceSec: 10, entersAtSec: 18, taunt: 'Late is fine. Late is cheaper.' },
  { id: 'oksana', name: 'Oksana Ruda',   trait: 'aggressive', ceiling: 0.69, cadenceSec:  8, entersAtSec: 60, taunt: 'Again. And again, if you like.' },
];

/** A rival instantiated onto a specific lot. */
export interface LotRival {
  id: string;
  name: string;
  trait: RivalTrait;
  /** Absolute cash ceiling for THIS lot. */
  maxBid: number;
  cadenceMs: number;
  entersAtMs: number;
  lastBidAt: number;
  /** Set once the rival is priced out; they never return. */
  folded: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Lots
// ─────────────────────────────────────────────────────────────────────────────

export interface BidEvent {
  who: string;
  isPlayer: boolean;
  amount: number;
  at: number;
  line: string;
}

export interface AuctionLot {
  id: string;
  goodId: string;
  /** Cached for display so the screen never re-derives the catalogue row. */
  goodName: string;
  unit: string;
  qty: number;
  /** street price × qty at the moment the lot was created. */
  fairValue: number;
  startPrice: number;
  currentBid: number;
  leader: 'player' | 'rival' | 'none';
  leaderName: string;
  endsAt: number;
  extensions: number;
  rivals: LotRival[];
  log: BidEvent[];
}

/**
 * Deterministic 0–1 stream from an integer seed.
 *
 * ⚠️ The seed is AVALANCHED before it enters the generator. A bare Lehmer
 * stream's first output is `seed × 16807 / 2³¹`, so for the small consecutive
 * seeds a lot counter actually produces (1, 2, 3 …) every first draw lands
 * within 0.003 of zero — and every first decision made from it collapses onto
 * one branch. Measured: `generateOffer` picks its buyer with `rng()`, so across
 * 400 seeds the same buyer walked in 400 times and three of the six
 * personalities could never appear at all. Both the offer roster and the lot
 * size roll are first draws, which is why this is mixed here rather than worked
 * around at each call site.
 */
export function seededRng(seed: number): () => number {
  // murmur3 finaliser — full avalanche, so adjacent seeds share no structure.
  let h = Math.floor(seed) | 0;
  h = Math.imul(h ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;

  let s = h % 2147483647;
  if (s < 0) s += 2147483647;
  if (s === 0) s = 1;

  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Round to a countable number a fence would actually say out loud. */
export function niceQty(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  if (raw < 10) return Math.max(1, Math.round(raw));
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const lead = raw / mag;
  const snapped = lead < 1.5 ? 1 : lead < 3.5 ? 2 : lead < 7.5 ? 5 : 10;
  return snapped * mag;
}

/**
 * How many units a lot holds.
 *
 * Budget scales sub-linearly with the good's unit price, so a narcotics lot is
 * worth an order of magnitude more than a cigarette lot without being an order
 * of magnitude more units — the tier ladder stays legible as "bigger money,
 * smaller package", which is what smuggling actually looks like.
 */
export function lotQuantity(def: ContrabandDef, sizeRoll: number): number {
  const budget = LOT_BUDGET * Math.pow(def.basePrice / 80, 0.45);
  const size = sizeRoll < 0.45 ? 0.5 : sizeRoll < 0.85 ? 1 : 2;
  return Math.max(1, niceQty((budget * size) / def.basePrice));
}

export function minIncrement(currentBid: number): number {
  return Math.max(1, Math.ceil(currentBid * MIN_INCREMENT_FRACTION));
}

/** The smallest bid that would take the lead. Always strictly above the bid. */
export function minValidBid(lot: AuctionLot): number {
  return lot.currentBid + minIncrement(lot.currentBid);
}

/**
 * Build a lot for a good at the current street price.
 *
 * `streetPrice` is the same mid price the old ticker used, so the underlying
 * economy still drifts and a stash still gains or loses value while it sits —
 * the market did not disappear, it stopped being the interface.
 */
export function generateLot(
  def: ContrabandDef,
  streetPrice: number,
  now: number,
  seed: number,
): AuctionLot {
  const rng = seededRng(seed);
  const qty = lotQuantity(def, rng());
  const fairValue = Math.max(1, Math.round(streetPrice * qty));
  const startPrice = Math.max(1, Math.round(fairValue * START_FRACTION));

  // Two or three rivals: enough for the room to feel contested, few enough
  // that the player can learn who is in it before the clock runs out.
  const pool = [...RIVAL_ROSTER];
  const count = rng() < 0.35 ? 2 : 3;
  const rivals: LotRival[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const pick = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    // ±6% jitter, then hard-clamped: a jittered ceiling must never reach fair
    // value, or the lot becomes unwinnable at a profit.
    const jitter = 1 + (rng() - 0.5) * 0.12;
    const frac = Math.min(MAX_RIVAL_CEILING, Math.max(0.4, pick.ceiling * jitter));
    rivals.push({
      id: pick.id,
      name: pick.name,
      trait: pick.trait,
      maxBid: Math.round(fairValue * frac),
      cadenceMs: pick.cadenceSec * 1000,
      entersAtMs: pick.entersAtSec * 1000,
      lastBidAt: now,
      folded: false,
    });
  }

  return {
    id: `lot_${seed}`,
    goodId: def.id,
    goodName: def.name,
    unit: def.unit,
    qty,
    fairValue,
    startPrice,
    currentBid: startPrice,
    leader: 'none',
    leaderName: '',
    endsAt: now + LOT_DURATION_MS,
    extensions: 0,
    rivals,
    log: [],
  };
}

/** Append to the log, keeping it bounded — it is a feed, not a ledger. */
function pushLog(log: BidEvent[], e: BidEvent): BidEvent[] {
  return [e, ...log].slice(0, 12);
}

/**
 * Apply the anti-snipe rule to a bid landing at `now`.
 * Returns the (possibly extended) close time and the new extension count.
 */
export function applyAntiSnipe(lot: AuctionLot, now: number): { endsAt: number; extensions: number } {
  const inWindow = lot.endsAt - now <= ANTISNIPE_WINDOW_MS;
  if (!inWindow || lot.extensions >= MAX_EXTENSIONS) {
    return { endsAt: lot.endsAt, extensions: lot.extensions };
  }
  return { endsAt: now + ANTISNIPE_EXTENSION_MS, extensions: lot.extensions + 1 };
}

/** The player's bid. Returns null when the amount is not a valid raise. */
export function placePlayerBid(lot: AuctionLot, amount: number, now: number): AuctionLot | null {
  if (!Number.isFinite(amount) || amount < minValidBid(lot)) return null;
  if (now >= lot.endsAt) return null;
  const snipe = applyAntiSnipe(lot, now);
  return {
    ...lot,
    currentBid: Math.round(amount),
    leader: 'player',
    leaderName: 'You',
    endsAt: snipe.endsAt,
    extensions: snipe.extensions,
    log: pushLog(lot.log, {
      who: 'You', isPlayer: true, amount: Math.round(amount), at: now,
      line: 'Bid placed.',
    }),
  };
}

/**
 * Advance every rival to `now`.
 *
 * A rival bids when it is due (cadence elapsed), in play (clock inside its
 * entry window) and able (its ceiling covers the required raise). One that
 * cannot cover the raise FOLDS permanently rather than being asked again every
 * tick — that is what lets the room thin out as the price climbs, and what
 * makes "everyone has folded but Dumas" a readable state.
 *
 * Never bids against itself: a rival already leading sits still.
 */
export function advanceLot(lot: AuctionLot, now: number): AuctionLot {
  if (now >= lot.endsAt) return lot;

  let out = lot;
  for (let i = 0; i < out.rivals.length; i++) {
    const r = out.rivals[i];
    if (r.folded) continue;
    if (out.leaderName === r.name) continue;
    if (out.endsAt - now > r.entersAtMs) continue;
    if (now - r.lastBidAt < r.cadenceMs) continue;

    const need = minValidBid(out);
    if (need > r.maxBid) {
      const rivals = [...out.rivals];
      rivals[i] = { ...r, folded: true };
      out = { ...out, rivals };
      continue;
    }

    // Aggressive rivals slam the table; cautious ones creep. Both stay under
    // their own ceiling, which is the invariant the tests hold.
    const reach = r.trait === 'aggressive' || r.trait === 'whale' ? 1.12 : 1.0;
    const amount = Math.min(r.maxBid, Math.round(need * reach));
    const snipe = applyAntiSnipe(out, now);
    const rivals = [...out.rivals];
    rivals[i] = { ...r, lastBidAt: now };

    out = {
      ...out,
      currentBid: amount,
      leader: 'rival',
      leaderName: r.name,
      endsAt: snipe.endsAt,
      extensions: snipe.extensions,
      rivals,
      log: pushLog(out.log, {
        who: r.name, isPlayer: false, amount, at: now,
        line: RIVAL_ROSTER.find(x => x.id === r.id)?.taunt ?? '',
      }),
    };
  }
  return out;
}

export interface LotResult {
  won: boolean;
  /** What the player pays. 0 when they did not win. */
  price: number;
  qty: number;
  goodId: string;
  winner: string;
}

/** Who took the lot once the clock has run out. */
export function settleLot(lot: AuctionLot): LotResult {
  const won = lot.leader === 'player';
  return {
    won,
    price: won ? lot.currentBid : 0,
    qty: lot.qty,
    goodId: lot.goodId,
    winner: won ? 'You' : (lot.leaderName || 'Nobody'),
  };
}

/** Margin the winning price leaves on the table, as a fraction. */
export function lotMargin(lot: AuctionLot): number {
  if (lot.fairValue <= 0) return 0;
  return (lot.fairValue - lot.currentBid) / lot.fairValue;
}

// ─────────────────────────────────────────────────────────────────────────────
// The resale desk
// ─────────────────────────────────────────────────────────────────────────────

export type BuyerTrait = 'lowball' | 'fair' | 'bulk' | 'desperate';

export interface BuyerDef {
  id: string;
  name: string;
  trait: BuyerTrait;
  /**
   * Offer price as a fraction of the player's ASK.
   *
   * ⚠️ Never above 1.0. `greer` shipped at `[1.00, 1.14]` as "desperate
   * buyers overpay", and on screen that is a card reading *YOUR ASK $167.00*
   * directly above *$169.00 each* — nobody volunteers more than the posted
   * price, and a seller who sees it stops believing the ask box does
   * anything. Desperation is expressed by reaching the FULL ask (and by the
   * 1.00 street ceiling), not by exceeding it. `generateOffer` clamps to the
   * ask regardless, so a future roster entry cannot reintroduce this.
   */
  askFraction: [number, number];
  /**
   * This buyer's own ceiling, as a fraction of STREET price.
   *
   * ⚠️ Every entry must be ≤ `MAX_OFFER_FRACTION`. This is the cap that stops
   * the ask box from printing money: without it a player lists at ten times
   * street value and `greer` cheerfully pays 1.14× of *that*. Capping per
   * buyer rather than globally is what keeps the roster's personalities
   * readable — a greedy ask makes Rook top out at 0.72 of street and Greer at
   * 1.00, instead of collapsing every buyer onto one identical number.
   */
  maxOfStreet: number;
  /** Share of the listing this buyer wants. */
  qtyFraction: [number, number];
  line: string;
}

export const BUYER_ROSTER: BuyerDef[] = [
  { id: 'rook',   name: 'Teodor Rook',   trait: 'lowball',   askFraction: [0.55, 0.72], maxOfStreet: 0.72, qtyFraction: [0.30, 0.60], line: 'That is what it is worth to me. Take it or keep it.' },
  { id: 'halima', name: 'Halima Nasr',   trait: 'fair',      askFraction: [0.86, 0.98], maxOfStreet: 0.94, qtyFraction: [0.40, 0.80], line: 'No games. This is the number.' },
  { id: 'pike',   name: 'Danny Pike',    trait: 'lowball',   askFraction: [0.58, 0.75], maxOfStreet: 0.70, qtyFraction: [0.20, 0.45], line: 'I can move a little of it. Not at your price.' },
  { id: 'vidal',  name: 'Rosa Vidal',    trait: 'bulk',      askFraction: [0.74, 0.86], maxOfStreet: 0.84, qtyFraction: [1.00, 1.00], line: 'All of it, one truck, tonight.' },
  { id: 'omar',   name: 'Omar Sadiq',    trait: 'fair',      askFraction: [0.84, 0.96], maxOfStreet: 0.92, qtyFraction: [0.50, 0.90], line: 'You priced it honestly. So will I.' },
  { id: 'greer',  name: 'Nia Greer',     trait: 'desperate', askFraction: [0.94, 1.00], maxOfStreet: 1.00, qtyFraction: [0.35, 0.70], line: 'I need it today. Do not make me ask twice.' },
];

export interface BuyOffer {
  id: string;
  listingId: string;
  buyerName: string;
  trait: BuyerTrait;
  pricePerUnit: number;
  qty: number;
  total: number;
  expiresAt: number;
  line: string;
}

export interface Listing {
  id: string;
  goodId: string;
  goodName: string;
  unit: string;
  qty: number;
  /** Weighted-average price paid, carried through from the winning bid. */
  costPerUnit: number;
  askPerUnit: number;
  listedAt: number;
  nextOfferAt: number;
  offers: BuyOffer[];
}

/**
 * How long the player waits for the next approach.
 *
 * Greed is priced in time, which is the only lever a seller actually has. An
 * ask at or below street price gets attention in well under a minute; an ask
 * at double gets almost none. Without this the ask box is decorative — you
 * would simply always type the maximum.
 */
export function offerIntervalMs(askPerUnit: number, streetPrice: number): number {
  const ratio = streetPrice > 0 ? askPerUnit / streetPrice : 2;
  const base = 14_000;
  // Quadratic above street price: 1.0× → 14s, 1.5× → ~31s, 2.0× → ~56s.
  const greed = Math.max(0.6, ratio);
  return Math.round(base * greed * greed);
}

/**
 * One buyer's approach.
 *
 * ⚠️ The price is a fraction of the player's ASK, then hard-capped BOTH at
 * `MAX_OFFER_FRACTION × streetPrice` and at the ask itself.
 *
 * The street cap is what stops the ask box printing money: without it a player
 * lists at ten times street value and a `desperate` buyer happily pays 1.14×
 * of *that* — precisely the defect `contrabandMarket.ts` was written to kill.
 * The ask cap is the mirror case, and it is a credibility bug rather than an
 * economic one: listing BELOW street had buyers offering more than the player
 * asked. Both are asserted by test across the whole roster and a wide sweep of
 * asks.
 */
export function generateOffer(
  listing: Listing,
  streetPrice: number,
  now: number,
  seed: number,
): BuyOffer {
  const rng = seededRng(seed);
  const buyer = BUYER_ROSTER[Math.floor(rng() * BUYER_ROSTER.length)];

  const [lo, hi] = buyer.askFraction;
  const wanted = listing.askPerUnit * (lo + rng() * (hi - lo));
  // Two ceilings, both hard: nobody pays above the posted ask, and nobody
  // pays above their own share of street. `Math.round` runs last so a $1
  // rounding step can never lift the result back over either one.
  const pricePerUnit = Math.max(
    1,
    Math.min(
      Math.round(Math.min(wanted, streetPrice * buyer.maxOfStreet)),
      Math.floor(listing.askPerUnit),
    ),
  );

  const [qlo, qhi] = buyer.qtyFraction;
  const qty = Math.max(1, Math.min(listing.qty, Math.round(listing.qty * (qlo + rng() * (qhi - qlo)))));

  return {
    id: `offer_${seed}`,
    listingId: listing.id,
    buyerName: buyer.name,
    trait: buyer.trait,
    pricePerUnit,
    qty,
    total: Math.floor(pricePerUnit * qty),
    expiresAt: now + OFFER_TTL_MS,
    line: buyer.line,
  };
}

/** Drop offers whose buyer has walked. */
export function pruneOffers(offers: BuyOffer[], now: number): BuyOffer[] {
  return offers.filter(o => o.expiresAt > now);
}

/** Profit an offer would realise against the listing's cost basis. */
export function offerProfit(offer: BuyOffer, listing: Listing): number {
  return offer.total - listing.costPerUnit * offer.qty;
}

/** Is this offer worth taking at all? Used for the accept button's ink. */
export function offerVerdict(offer: BuyOffer, listing: Listing): 'good' | 'thin' | 'loss' {
  const profit = offerProfit(offer, listing);
  if (profit <= 0) return 'loss';
  const margin = profit / Math.max(1, listing.costPerUnit * offer.qty);
  return margin >= 0.15 ? 'good' : 'thin';
}

/** What the whole stash of a good is worth at street price right now. */
export function listingValue(listing: Listing, streetPrice: number): number {
  return Math.floor(streetPrice * listing.qty);
}
