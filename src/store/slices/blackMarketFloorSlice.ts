/**
 * The Floor and the Stash — the Black Market's buy and sell sides.
 *
 * This replaced a price ticker with buy/sell buttons, which was a second copy
 * of the stock screen wearing a hat. Two loops now:
 *
 *   THE FLOOR   a 60-second lot with named rivals bidding against you. What you
 *               win it for is what you paid; the profit is what you did not
 *               have to pay.
 *   THE STASH   goods you hold, listed at YOUR ask. Buyers approach over time
 *               and you accept or reject. Greed is priced in waiting.
 *
 * ── Three rules this file enforces ────────────────────────────────────────
 *
 * **Bids are ESCROWED.** `floorEscrow` is cash held out of `money` against the
 * player's standing bid. Settling at the hammer instead would let a player bid
 * their whole balance on a lot, spend it elsewhere during the minute, and win
 * something they cannot pay for — and the only fixes at that point are
 * inventing money or confiscating a lot they legitimately won. Held on bid,
 * consumed on a win, refunded in full on a loss.
 *
 * **Won goods land in `contrabandInventory`.** They do NOT get a parallel
 * ledger. That one decision is what keeps raids, `netWorth`, cloud sync
 * (`useCloudSync.ts`) and every existing migration working untouched — the
 * auction changed how you ACQUIRE contraband, not what contraband is.
 *
 * **Listed goods are still raidable.** `listForSale` moves units out of
 * inventory and into a `Listing`, so without this the sell desk would double as
 * a raid-proof vault and the correct play would be to list everything at an
 * absurd ask and never sell. `seizeFromListings` is called by the same raid
 * branch that thins the inventory, at the same rate.
 */
import type { StateCreator } from 'zustand';
import { CONTRABAND_CATALOG } from '../../data/contraband';
import { sellHeat, realisedProfit, nextAvgCost } from '../../data/contrabandMarket';
import {
  LOT_COOLDOWN_MS, MAX_OPEN_OFFERS,
  generateLot, advanceLot, placePlayerBid, settleLot, lotMargin, minValidBid,
  generateOffer, offerIntervalMs, pruneOffers,
  type AuctionLot, type Listing,
} from '../../data/blackMarketFloor';
import type { GameState } from '../types';
import { isFeatureUnlocked } from '../../data/empireHQ';

/** The Floor shares the Black Market's Empire HQ gate — it must not run before the player can see it. */
const floorOpen = (s: Pick<GameState, 'hqLevel' | 'hqLegacyAccess'>) => isFeatureUnlocked(s.hqLevel, 'blackMarket', s.hqLegacyAccess);

/** A settled lot, waiting to be acknowledged on screen. */
export interface FloorResult {
  id: string;
  goodName: string;
  unit: string;
  qty: number;
  won: boolean;
  /** What the player paid. 0 on a loss. */
  price: number;
  /**
   * What the player had standing when the hammer fell — 0 if they never bid.
   *
   * ⚠️ Without this the card cannot tell "you were outbid" from "you watched",
   * and it shipped telling a player who never bid that their bid had been
   * released back to their balance. `won` and `winner` alone are not enough:
   * a rival winning a lot the player ignored looks identical to a rival
   * outbidding them.
   */
  bid: number;
  winner: string;
  /** Fraction of fair value the win saved. Negative means overpaid. */
  margin: number;
  at: number;
}

export interface BlackMarketFloorSlice {
  floorLot: AuctionLot | null;
  /** Cash held against the player's standing bid. Never counted as spendable. */
  floorEscrow: number;
  floorCooldownUntil: number;
  /** Monotonic, so two lots in one session are never the same lot. */
  floorSeed: number;
  floorResults: FloorResult[];
  sellListings: Listing[];

  tickBlackMarketFloor: () => void;
  placeFloorBid: (amount: number) => boolean;
  dismissFloorResult: (id: string) => void;
  listForSale: (goodId: string, qty: number, askPerUnit: number) => boolean;
  unlistSale: (listingId: string) => boolean;
  acceptOffer: (listingId: string, offerId: string) => boolean;
  rejectOffer: (listingId: string, offerId: string) => boolean;
}

/**
 * Take a share of everything on the sell desk, mirroring what a raid does to
 * held inventory. Exported so `undergroundSlice` owns the raid roll and this
 * file owns what a listing is.
 */
export function seizeFromListings(listings: Listing[], keepFraction: number): Listing[] {
  return listings
    .map(l => ({ ...l, qty: Math.floor(l.qty * keepFraction) }))
    .filter(l => l.qty > 0);
}

const streetPriceOf = (state: GameState, goodId: string): number => {
  const def = CONTRABAND_CATALOG.find(c => c.id === goodId);
  return state.contrabandPrices[goodId]?.price ?? def?.basePrice ?? 1;
};

export const createBlackMarketFloorSlice: StateCreator<GameState, [], [], BlackMarketFloorSlice> = (set, get) => ({
  floorLot: null,
  floorEscrow: 0,
  floorCooldownUntil: 0,
  floorSeed: 1,
  floorResults: [],
  sellListings: [],

  /**
   * Runs every second, and returns without writing on almost all of them:
   * `advanceLot` hands back the identical object when no rival was due, so a
   * live auction costs one reference compare per tick rather than a re-render
   * of the screen.
   */
  tickBlackMarketFloor: () => {
    const now = Date.now();
    const state = get();
    if (!floorOpen(state)) return;

    const updates: Partial<GameState> = {};

    // ── The floor ──────────────────────────────────────────────────────────
    if (state.floorLot) {
      if (now >= state.floorLot.endsAt) {
        const lot = state.floorLot;
        const result = settleLot(lot);
        const def = CONTRABAND_CATALOG.find(c => c.id === lot.goodId);

        if (result.won && def) {
          const prevQty = state.contrabandInventory[lot.goodId] ?? 0;
          updates.contrabandInventory = {
            ...state.contrabandInventory,
            [lot.goodId]: prevQty + result.qty,
          };
          updates.contrabandAvgCost = {
            ...state.contrabandAvgCost,
            [lot.goodId]: nextAvgCost(
              prevQty, state.contrabandAvgCost[lot.goodId] ?? 0, result.qty, result.price,
            ),
          };
          // Buying is the quiet half — a crate arriving draws less attention
          // than a crate leaving — but it is not free.
          updates.heat = Math.min(100, state.heat + def.heatPerUnit * result.qty * 0.5);
          // The escrow already left `money` when the bid was placed; winning
          // just means it does not come back.
          updates.floorEscrow = Math.max(0, state.floorEscrow - result.price);
          get()._logTx('floor_win', `Won ${result.qty}× ${def.name}`, -result.price);
        }

        // Anything still held was a bid that got outbid. It comes back whole.
        const stake = state.floorEscrow;
        const refund = result.won
          ? Math.max(0, stake - result.price)
          : stake;
        if (refund > 0) updates.money = state.money.add(refund);
        updates.floorEscrow = 0;

        updates.floorLot = null;
        updates.floorCooldownUntil = now + LOT_COOLDOWN_MS;
        updates.floorResults = [
          {
            id: lot.id, goodName: lot.goodName, unit: lot.unit, qty: result.qty,
            won: result.won, price: result.price, bid: stake, winner: result.winner,
            margin: lotMargin(lot), at: now,
          },
          ...state.floorResults,
          // ⚠️ ONE card, not six.
          //
          // A lot settles every ~60s whether or not the player is watching, and
          // each settlement pushed a full dismissable Panel onto this list. Six
          // of them is ~1000px of "you sat this one out" stacked ABOVE the live
          // auction — so the one timed thing on the screen was scrolled out of
          // sight by notices about lots that already ended, and the newest card
          // (the only one that could still matter) sat at the top of a pile the
          // player had to clear by hand. A newer result supersedes an older one:
          // there is nothing to act on in a settled lot, and the Stash is where
          // won goods actually land.
        ].slice(0, 1);
      } else {
        const advanced = advanceLot(state.floorLot, now);
        if (advanced !== state.floorLot) updates.floorLot = advanced;
      }
    } else if (now >= state.floorCooldownUntil) {
      // Only goods the player has the standing to move show up on the floor —
      // the same `minCred` gate the old counter used, so street cred still
      // decides what the room will sell you.
      const eligible = CONTRABAND_CATALOG.filter(c => state.streetCred >= c.minCred);
      if (eligible.length > 0) {
        const seed = state.floorSeed + 1;
        const def = eligible[seed % eligible.length];
        updates.floorLot = generateLot(def, streetPriceOf(state, def.id), now, seed);
        updates.floorSeed = seed;
      }
    }

    // ── The stash ──────────────────────────────────────────────────────────
    if (state.sellListings.length > 0) {
      let touched = false;
      const listings = state.sellListings.map(l => {
        const live = pruneOffers(l.offers, now);
        let offers = live;
        let nextOfferAt = l.nextOfferAt;

        // A buyer only walks in when there is room on the desk; three open
        // offers at once is already a decision, and more is a wall of cards.
        if (now >= l.nextOfferAt && offers.length < MAX_OPEN_OFFERS) {
          const street = streetPriceOf(get(), l.goodId);
          offers = [...offers, generateOffer(l, street, now, l.qty * 7 + now)];
          nextOfferAt = now + offerIntervalMs(l.askPerUnit, street);
        } else if (now >= l.nextOfferAt) {
          // Desk is full: try again shortly rather than the moment one clears.
          nextOfferAt = now + 10_000;
        }

        if (offers !== l.offers || nextOfferAt !== l.nextOfferAt) {
          touched = true;
          return { ...l, offers, nextOfferAt };
        }
        return l;
      });
      if (touched) updates.sellListings = listings;
    }

    if (Object.keys(updates).length > 0) set(updates as any);
  },

  placeFloorBid: (amount) => {
    const state = get();
    const lot = state.floorLot;
    if (!lot) return false;

    const rounded = Math.round(amount);
    if (!Number.isFinite(rounded) || rounded < minValidBid(lot)) return false;

    // Only the DELTA is taken — the standing bid is already held, so raising
    // from $1M to $1.1M costs $100K, not another million.
    const delta = rounded - state.floorEscrow;
    if (delta > 0 && state.money.lt(delta)) return false;

    const next = placePlayerBid(lot, rounded, Date.now());
    if (!next) return false;

    set(s => ({
      floorLot: next,
      floorEscrow: rounded,
      money: delta > 0 ? s.money.subtract(delta) : s.money,
    }));
    return true;
  },

  dismissFloorResult: (id) =>
    set(s => ({ floorResults: s.floorResults.filter(r => r.id !== id) })),

  listForSale: (goodId, qty, askPerUnit) => {
    const state = get();
    const def = CONTRABAND_CATALOG.find(c => c.id === goodId);
    if (!def) return false;

    const held = state.contrabandInventory[goodId] ?? 0;
    const want = Math.floor(qty);
    if (want <= 0 || held < want) return false;
    const ask = Math.max(1, Math.round(askPerUnit));

    const newHeld = held - want;
    const inventory = { ...state.contrabandInventory };
    if (newHeld <= 0) delete inventory[goodId];
    else inventory[goodId] = newHeld;

    const now = Date.now();
    const street = streetPriceOf(state, goodId);
    const listing: Listing = {
      id: `list_${now}_${goodId}`,
      goodId,
      goodName: def.name,
      unit: def.unit,
      qty: want,
      // The basis travels WITH the goods. Without it a partial sale would be
      // graded against whatever the average happened to be later, and the
      // profit verdict on the accept button would be fiction.
      costPerUnit: state.contrabandAvgCost[goodId] ?? 0,
      askPerUnit: ask,
      listedAt: now,
      nextOfferAt: now + offerIntervalMs(ask, street),
      offers: [],
    };

    set(s => ({
      contrabandInventory: inventory,
      sellListings: [...s.sellListings, listing],
    }));
    return true;
  },

  unlistSale: (listingId) => {
    const state = get();
    const listing = state.sellListings.find(l => l.id === listingId);
    if (!listing) return false;

    const prevQty = state.contrabandInventory[listing.goodId] ?? 0;
    set(s => ({
      contrabandInventory: {
        ...s.contrabandInventory,
        [listing.goodId]: prevQty + listing.qty,
      },
      // Pulling goods back restores the basis they left with, so a round trip
      // through the desk cannot launder a bad position into a clean one.
      contrabandAvgCost: {
        ...s.contrabandAvgCost,
        [listing.goodId]: nextAvgCost(
          prevQty, s.contrabandAvgCost[listing.goodId] ?? 0,
          listing.qty, listing.costPerUnit * listing.qty,
        ),
      },
      sellListings: s.sellListings.filter(l => l.id !== listingId),
    }));
    return true;
  },

  acceptOffer: (listingId, offerId) => {
    const state = get();
    const listing = state.sellListings.find(l => l.id === listingId);
    if (!listing) return false;
    const offer = listing.offers.find(o => o.id === offerId);
    if (!offer) return false;
    if (Date.now() >= offer.expiresAt) return false;

    const def = CONTRABAND_CATALOG.find(c => c.id === listing.goodId);
    if (!def) return false;

    const qty = Math.min(offer.qty, listing.qty);
    const revenue = Math.floor(offer.pricePerUnit * qty);
    const profit = realisedProfit(revenue, listing.costPerUnit, qty);
    const remaining = listing.qty - qty;

    // A partial sale leaves the rest listed and clears the desk: the offers
    // that are left were priced against a lot that no longer exists.
    const listings = remaining > 0
      ? state.sellListings.map(l => l.id === listingId
          ? { ...l, qty: remaining, offers: [], nextOfferAt: Date.now() + 8_000 }
          : l)
      : state.sellListings.filter(l => l.id !== listingId);

    set(s => ({
      money: s.money.add(revenue),
      totalEarned: s.totalEarned.add(revenue),
      streetCred: s.streetCred + def.credPerSale * qty,
      // Moving goods is the dangerous half — the same rule the old counter
      // followed, at the same rate.
      heat: Math.min(100, s.heat + sellHeat(def, qty)),
      totalContrabandProfit: s.totalContrabandProfit + profit,
      sellListings: listings,
    }));
    get()._logTx('floor_sale', `Sold ${qty}× ${def.name} to ${offer.buyerName}`, revenue);
    return true;
  },

  rejectOffer: (listingId, offerId) => {
    const state = get();
    const listing = state.sellListings.find(l => l.id === listingId);
    if (!listing || !listing.offers.some(o => o.id === offerId)) return false;
    set(s => ({
      sellListings: s.sellListings.map(l => l.id === listingId
        ? { ...l, offers: l.offers.filter(o => o.id !== offerId) }
        : l),
    }));
    return true;
  },
});
