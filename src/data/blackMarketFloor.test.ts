import {
  RIVAL_ROSTER, BUYER_ROSTER,
  START_FRACTION, MAX_RIVAL_CEILING, MAX_OFFER_FRACTION, MIN_OFFER_FRACTION,
  LOT_DURATION_MS, ANTISNIPE_WINDOW_MS, ANTISNIPE_EXTENSION_MS, MAX_EXTENSIONS,
  OFFER_TTL_MS,
  seededRng, niceQty, lotQuantity, minIncrement, minValidBid,
  generateLot, advanceLot, placePlayerBid, applyAntiSnipe, settleLot, lotMargin,
  generateOffer, offerIntervalMs, pruneOffers, offerProfit, offerVerdict,
  type AuctionLot, type Listing,
} from './blackMarketFloor';
import { CONTRABAND_CATALOG } from './contraband';

const CIGS = CONTRABAND_CATALOG.find(c => c.id === 'cigarettes')!;
const T0 = 1_000_000;

const lot = (seed = 1, price = CIGS.basePrice, now = T0) =>
  generateLot(CIGS, price, now, seed);

const listing = (o: Partial<Listing> = {}): Listing => ({
  id: 'L1', goodId: 'cigarettes', goodName: 'Cigarette Crates', unit: 'crates',
  qty: 1_000, costPerUnit: 40, askPerUnit: 80, listedAt: T0,
  nextOfferAt: T0, offers: [], ...o,
});

// ─────────────────────────────────────────────────────────────────────────────
// The rule this file exists to protect.
//
// `contrabandMarket.ts` was written because buying and selling at the same
// price made an instant round trip a guaranteed 12–40%. An auction can
// reintroduce that in one line, so the economics are pinned here rather than
// trusted by eye.
// ─────────────────────────────────────────────────────────────────────────────
describe('no money printer', () => {
  it('no rival in the roster will pay fair value', () => {
    for (const r of RIVAL_ROSTER) {
      expect(r.ceiling).toBeLessThan(1);
      expect(r.ceiling).toBeLessThanOrEqual(MAX_RIVAL_CEILING);
    }
  });

  it('clamps a jittered ceiling below fair value on every generated lot', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const l = lot(seed);
      for (const r of l.rivals) {
        expect(r.maxBid).toBeLessThanOrEqual(Math.round(l.fairValue * MAX_RIVAL_CEILING));
        expect(r.maxBid).toBeLessThan(l.fairValue);
      }
    }
  });

  it('no buyer will pay above street price', () => {
    for (const b of BUYER_ROSTER) {
      expect(b.maxOfStreet).toBeLessThanOrEqual(MAX_OFFER_FRACTION);
      expect(b.maxOfStreet).toBeGreaterThanOrEqual(MIN_OFFER_FRACTION);
    }
  });

  // The ask box is a player-controlled number multiplied into a price. That is
  // exactly the shape of the original bug, so it is swept rather than spotted.
  it('caps every offer at street price no matter how greedy the ask', () => {
    const street = 100;
    for (const askMult of [0.5, 1, 2, 5, 25, 1000]) {
      for (let seed = 1; seed <= 200; seed++) {
        const o = generateOffer(listing({ askPerUnit: street * askMult }), street, T0, seed);
        expect(o.pricePerUnit).toBeLessThanOrEqual(street * MAX_OFFER_FRACTION);
      }
    }
  });

  // The mirror of the sweep above. Listing BELOW street used to draw offers
  // ABOVE the posted ask, because `greer` was authored at `[1.00, 1.14]` of it
  // — a card reading "YOUR ASK $167.00" over "$169.00 each".
  it('never offers more per unit than the player asked', () => {
    const street = 100;
    for (const askMult of [0.2, 0.5, 0.75, 0.9, 1, 1.5, 3]) {
      const ask = street * askMult;
      for (let seed = 1; seed <= 200; seed++) {
        const o = generateOffer(listing({ askPerUnit: ask }), street, T0, seed);
        expect(o.pricePerUnit).toBeLessThanOrEqual(ask);
      }
    }
  });

  it('keeps every buyer at or below the full ask by definition', () => {
    for (const b of BUYER_ROSTER) {
      expect(b.askFraction[0]).toBeLessThanOrEqual(b.askFraction[1]);
      expect(b.askFraction[1]).toBeLessThanOrEqual(1);
    }
  });

  it('never offers to buy more than is actually listed', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const l = listing({ qty: 7 });
      const o = generateOffer(l, 80, T0, seed);
      expect(o.qty).toBeGreaterThan(0);
      expect(o.qty).toBeLessThanOrEqual(l.qty);
    }
  });

  // The floor has to stay beatable by patience, or the rivals are just a tax.
  it('a lot won at the opening price is always resellable at a profit', () => {
    // Worst buyer in the roster vs. the opening bid, for every good.
    const worstBuyer = Math.min(...BUYER_ROSTER.map(b => b.maxOfStreet));
    expect(worstBuyer).toBeGreaterThan(START_FRACTION);
    for (const def of CONTRABAND_CATALOG) {
      const l = generateLot(def, def.basePrice, T0, 7);
      const paid = l.startPrice;
      const worstProceeds = def.basePrice * worstBuyer * l.qty;
      expect(worstProceeds).toBeGreaterThan(paid);
    }
  });

  // …and equally, overpaying has to be able to hurt, or bidding is free.
  it('a lot bid to the top rival ceiling can lose money on resale', () => {
    const l = lot(3);
    const paid = Math.round(l.fairValue * MAX_RIVAL_CEILING);
    const stingyProceeds = l.fairValue * Math.min(...BUYER_ROSTER.map(b => b.maxOfStreet));
    expect(stingyProceeds).toBeLessThan(paid);
  });
});

describe('lot generation', () => {
  it('is deterministic in its seed', () => {
    expect(JSON.stringify(lot(42))).toEqual(JSON.stringify(lot(42)));
    expect(lot(42).qty === lot(43).qty && lot(42).rivals[0]?.id === lot(43).rivals[0]?.id).toBe(false);
  });

  it('opens at START_FRACTION of fair value', () => {
    const l = lot(9);
    expect(l.startPrice).toBe(Math.round(l.fairValue * START_FRACTION));
    expect(l.currentBid).toBe(l.startPrice);
    expect(l.leader).toBe('none');
  });

  it('sizes cheap goods in big counts and dear goods in small ones', () => {
    const cigs = lotQuantity(CIGS, 0.5);
    const narc = lotQuantity(CONTRABAND_CATALOG.find(c => c.id === 'narcotics')!, 0.5);
    expect(cigs).toBeGreaterThan(narc * 10);
  });

  it('scales lot VALUE up with the tier even as the count falls', () => {
    const cigs = CIGS;
    const narc = CONTRABAND_CATALOG.find(c => c.id === 'narcotics')!;
    expect(lotQuantity(narc, 0.5) * narc.basePrice)
      .toBeGreaterThan(lotQuantity(cigs, 0.5) * cigs.basePrice);
  });

  it('rounds quantities to numbers a fence would say out loud', () => {
    expect(niceQty(4_812)).toBe(5_000);
    expect(niceQty(212)).toBe(200);
    expect(niceQty(1_680)).toBe(2_000);
    expect(niceQty(0)).toBe(1);
    expect(niceQty(NaN)).toBe(1);
  });

  it('always fields at least two rivals so the room is contested', () => {
    for (let seed = 1; seed <= 100; seed++) {
      expect(lot(seed).rivals.length).toBeGreaterThanOrEqual(2);
      expect(lot(seed).rivals.length).toBeLessThanOrEqual(3);
    }
  });

  it('never seats the same rival twice on one lot', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const ids = lot(seed).rivals.map(r => r.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('bidding', () => {
  it('requires a strict raise', () => {
    const l = lot(5);
    expect(minIncrement(l.currentBid)).toBeGreaterThan(0);
    expect(minValidBid(l)).toBeGreaterThan(l.currentBid);
    expect(placePlayerBid(l, l.currentBid, T0)).toBeNull();
    expect(placePlayerBid(l, minValidBid(l) - 1, T0)).toBeNull();
    expect(placePlayerBid(l, minValidBid(l), T0)).not.toBeNull();
  });

  it('refuses bids after the hammer', () => {
    const l = lot(5);
    expect(placePlayerBid(l, minValidBid(l), l.endsAt)).toBeNull();
  });

  it('rejects a non-finite amount rather than poisoning the standing bid', () => {
    const l = lot(5);
    expect(placePlayerBid(l, NaN, T0)).toBeNull();
    expect(placePlayerBid(l, Infinity, T0)).toBeNull();
  });

  it('hands the lead to the player and logs it', () => {
    const l = lot(5);
    const next = placePlayerBid(l, minValidBid(l), T0)!;
    expect(next.leader).toBe('player');
    expect(next.log[0].isPlayer).toBe(true);
    expect(next.log[0].amount).toBe(next.currentBid);
  });

  it('keeps the log bounded — it is a feed, not a ledger', () => {
    let l = lot(5);
    for (let i = 0; i < 40; i++) {
      l = placePlayerBid(l, minValidBid(l), T0)!;
    }
    expect(l.log.length).toBeLessThanOrEqual(12);
  });
});

describe('rivals', () => {
  const runToClose = (seed: number, playerBid?: (l: AuctionLot, t: number) => number | null) => {
    let l = lot(seed);
    for (let t = T0; t < T0 + LOT_DURATION_MS * 3; t += 1000) {
      if (t >= l.endsAt) break;
      if (playerBid) {
        const amt = playerBid(l, t);
        if (amt !== null) l = placePlayerBid(l, amt, t) ?? l;
      }
      l = advanceLot(l, t);
    }
    return l;
  };

  it('never bids past its own ceiling', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const l = runToClose(seed);
      const leader = l.rivals.find(r => r.name === l.leaderName);
      if (leader) expect(l.currentBid).toBeLessThanOrEqual(leader.maxBid);
    }
  });

  it('never lets the price reach fair value on its own', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const l = runToClose(seed);
      expect(l.currentBid).toBeLessThan(l.fairValue);
    }
  });

  it('folds a rival permanently once it is priced out', () => {
    let l = lot(11);
    // Jump straight past every ceiling.
    l = { ...l, currentBid: Math.max(...l.rivals.map(r => r.maxBid)) * 2, leader: 'player', leaderName: 'You' };
    // Late enough that every rival has entered and its cadence is due, but
    // still inside the lot — `advanceLot` is a no-op once the hammer falls.
    l = advanceLot(l, T0 + LOT_DURATION_MS - 1_000);
    expect(l.rivals.every(r => r.folded)).toBe(true);
    expect(l.leaderName).toBe('You');
  });

  it('does not bid against itself', () => {
    let l = lot(13);
    l = advanceLot(l, T0 + 40_000);
    const first = l.leaderName;
    if (first) {
      const before = l.currentBid;
      l = advanceLot(l, T0 + 41_000);
      // The standing leader may be outbid by ANOTHER rival, but never by itself.
      if (l.leaderName === first) expect(l.currentBid).toBe(before);
    }
  });

  it('leaves the player the lot when every rival has folded', () => {
    let l = lot(17);
    l = { ...l, rivals: l.rivals.map(r => ({ ...r, folded: true })), leader: 'player', leaderName: 'You' };
    l = advanceLot(l, T0 + 30_000);
    expect(settleLot(l).won).toBe(true);
    expect(settleLot(l).qty).toBe(l.qty);
  });

  it('reports the winner honestly when the player loses', () => {
    const l = { ...lot(19), leader: 'rival' as const, leaderName: 'Lena Voss' };
    const r = settleLot(l);
    expect(r.won).toBe(false);
    expect(r.price).toBe(0);
    expect(r.winner).toBe('Lena Voss');
  });

  it('says Nobody rather than blank when a lot closes unbid', () => {
    expect(settleLot(lot(23)).winner).toBe('Nobody');
  });
});

describe('anti-snipe', () => {
  it('extends when a bid lands inside the window', () => {
    const l = lot(29);
    const now = l.endsAt - ANTISNIPE_WINDOW_MS + 500;
    const r = applyAntiSnipe(l, now);
    expect(r.endsAt).toBe(now + ANTISNIPE_EXTENSION_MS);
    expect(r.extensions).toBe(1);
  });

  it('leaves an early bid alone', () => {
    const l = lot(29);
    const r = applyAntiSnipe(l, T0 + 1000);
    expect(r.endsAt).toBe(l.endsAt);
    expect(r.extensions).toBe(0);
  });

  it('stops extending after MAX_EXTENSIONS so a lot cannot run forever', () => {
    let l: AuctionLot = { ...lot(29), extensions: MAX_EXTENSIONS };
    const now = l.endsAt - 100;
    const r = applyAntiSnipe(l, now);
    expect(r.endsAt).toBe(l.endsAt);
    expect(r.extensions).toBe(MAX_EXTENSIONS);
  });

  it('a sniping player still gets fought — the whole point of the rule', () => {
    let l = lot(31);
    l = placePlayerBid(l, minValidBid(l), l.endsAt - 1_000)!;
    expect(l.extensions).toBe(1);
    expect(l.endsAt).toBeGreaterThan(T0 + LOT_DURATION_MS);
  });
});

describe('margin', () => {
  it('reports what the winning price left on the table', () => {
    const l = lot(37);
    expect(lotMargin(l)).toBeCloseTo(1 - START_FRACTION, 2);
  });

  it('goes negative when the player bids past fair value', () => {
    const l = { ...lot(37) };
    expect(lotMargin({ ...l, currentBid: l.fairValue * 1.2 })).toBeLessThan(0);
  });

  it('survives a zero-value lot', () => {
    expect(lotMargin({ ...lot(37), fairValue: 0 })).toBe(0);
  });
});

describe('the resale desk', () => {
  it('prices greed in TIME — the seller\'s only lever', () => {
    const street = 100;
    const cheap = offerIntervalMs(street * 0.9, street);
    const fair = offerIntervalMs(street, street);
    const greedy = offerIntervalMs(street * 2, street);
    expect(cheap).toBeLessThan(fair);
    expect(fair).toBeLessThan(greedy);
    expect(greedy).toBeGreaterThan(fair * 3);
  });

  it('does not divide by a zero street price', () => {
    expect(Number.isFinite(offerIntervalMs(100, 0))).toBe(true);
  });

  it('expires offers so an unanswered buyer walks', () => {
    const o = generateOffer(listing(), 80, T0, 3);
    expect(pruneOffers([o], T0 + OFFER_TTL_MS - 1)).toHaveLength(1);
    expect(pruneOffers([o], T0 + OFFER_TTL_MS + 1)).toHaveLength(0);
  });

  it('computes profit against the cost basis carried from the win', () => {
    const l = listing({ costPerUnit: 50 });
    const o = { ...generateOffer(l, 80, T0, 3), pricePerUnit: 70, qty: 100, total: 7_000 };
    expect(offerProfit(o, l)).toBe(2_000);
  });

  it('grades an offer so the accept button can say what it is', () => {
    const l = listing({ costPerUnit: 50 });
    const at = (price: number, qty = 100) =>
      ({ ...generateOffer(l, 80, T0, 3), pricePerUnit: price, qty, total: price * qty });
    expect(offerVerdict(at(40), l)).toBe('loss');
    expect(offerVerdict(at(52), l)).toBe('thin');
    expect(offerVerdict(at(70), l)).toBe('good');
  });

  it('a bulk buyer takes the whole listing', () => {
    // Sweep until Vidal shows up; her quantity fraction is [1, 1].
    for (let seed = 1; seed <= 400; seed++) {
      const l = listing({ qty: 640 });
      const o = generateOffer(l, 80, T0, seed);
      if (o.trait === 'bulk') { expect(o.qty).toBe(l.qty); return; }
    }
    throw new Error('bulk buyer never generated across 400 seeds');
  });

  it('keeps lowballers cheaper than fair buyers on the same ask', () => {
    const l = listing({ askPerUnit: 80 });
    const byTrait: Record<string, number[]> = {};
    for (let seed = 1; seed <= 400; seed++) {
      const o = generateOffer(l, 80, T0, seed);
      (byTrait[o.trait] ??= []).push(o.pricePerUnit);
    }
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(avg(byTrait.lowball)).toBeLessThan(avg(byTrait.fair));
  });

  it('totals are consistent with price × quantity', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const o = generateOffer(listing(), 80, T0, seed);
      expect(o.total).toBe(Math.floor(o.pricePerUnit * o.qty));
    }
  });
});

describe('robustness', () => {
  it('seededRng stays in range and repeats for a seed', () => {
    const a = seededRng(99), b = seededRng(99);
    for (let i = 0; i < 200; i++) {
      const v = a();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      expect(v).toBe(b());
    }
  });

  it('survives a zero or negative street price without NaN', () => {
    for (const price of [0, -5]) {
      const l = generateLot(CIGS, price, T0, 3);
      expect(Number.isFinite(l.fairValue)).toBe(true);
      expect(l.startPrice).toBeGreaterThan(0);
      expect(l.currentBid).toBeGreaterThan(0);
    }
  });

  it('advancing a closed lot is a no-op', () => {
    const l = lot(41);
    expect(advanceLot(l, l.endsAt + 5_000)).toBe(l);
  });
});
