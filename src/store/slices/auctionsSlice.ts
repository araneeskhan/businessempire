import type { StateCreator } from 'zustand';
import { generateAuction, AUCTION_COOLDOWN_MS, type ActiveAuction } from '../../data/auctions';
import { RESEARCH_CATALOG } from '../../data/research';
import { STOCK_CATALOG } from '../../data/stocks';
import type { GameState } from '../types';
import { toNumberSafe } from '../../lib/num';

export interface AuctionsSlice {
  activeAuction: ActiveAuction | null;
  lastAuctionEnd: number;
  auctionWonCount: number;
  tryStartAuction: () => void;
  placeBid: (amount: number) => boolean;
  checkAuction: () => void;
}

export const createAuctionsSlice: StateCreator<GameState, [], [], AuctionsSlice> = (set, get) => ({
  activeAuction: null,
  lastAuctionEnd: 0,
  auctionWonCount: 0,

  tryStartAuction: () => {
    const state = get();
    if (state.activeAuction) return;
    const msSinceLastEnd = Date.now() - state.lastAuctionEnd;
    if (msSinceLastEnd < AUCTION_COOLDOWN_MS && state.lastAuctionEnd > 0) return;

    const seed    = Math.floor(Math.random() * 1_000_000);
    const auction = generateAuction(toNumberSafe(state.incomePerSecond()), state.netWorth(), seed);
    set({ activeAuction: auction });
  },

  placeBid: (amount) => {
    const state = get();
    if (!state.activeAuction) return false;
    if (!Number.isSafeInteger(amount) || amount <= 0) return false;
    if (state.money.lt(amount)) return false;
    const auction = state.activeAuction;
    if (amount <= auction.currentBid) return false;
    if (Date.now() >= auction.endsAt) return false;

    set(s => ({
      activeAuction: s.activeAuction ? {
        ...s.activeAuction,
        currentBid: amount,
        playerBid:  amount,
        bidLeader:  'player',
        bidLog: [...s.activeAuction.bidLog, { who: 'player', amount }],
      } : null,
    }));
    return true;
  },

  // Deliberately reaches across systems (research, stocks, prestige,
  // reputation) — an auction prize is meant to be able to award almost
  // anything, by design.
  checkAuction: () => {
    const state = get();
    const auction = state.activeAuction;
    if (!auction) {
      get().tryStartAuction();
      return;
    }

    const now = Date.now();

    // NPC counter-bid logic (runs every check)
    if (auction.bidLeader === 'player' && auction.currentBid < auction.npcMaxBid && now < auction.endsAt) {
      if (Math.random() < 0.35) { // 35% chance NPC bids each check
        const npcBid = Math.round(auction.currentBid * (1.12 + Math.random() * 0.13));
        if (npcBid <= auction.npcMaxBid) {
          set(s => ({
            activeAuction: s.activeAuction ? {
              ...s.activeAuction,
              currentBid: npcBid,
              bidLeader:  'npc',
              bidLog: [...s.activeAuction.bidLog, { who: 'npc', amount: npcBid }],
            } : null,
          }));
          return;
        }
      }
    }

    // Auction expired — resolve
    if (now >= auction.endsAt) {
      const wouldWin = auction.bidLeader === 'player';
      const won = wouldWin && state.money.gte(auction.playerBid);
      let updates: Partial<GameState> = {
        activeAuction: null,
        lastAuctionEnd: now,
        auctionWonCount: won ? state.auctionWonCount + 1 : state.auctionWonCount,
      };

      if (wouldWin && !won) {
        updates.legalNotifications = [{
          id: `auction_forfeit_${now}`,
          type: 'auction_forfeit',
          title: 'Auction Bid Forfeited',
          body: 'Your balance was below the winning bid at settlement. Keep enough cash available until the auction closes.',
          t: now,
          read: false,
          severity: 'warning' as const,
        }, ...(state.legalNotifications || [])].slice(0, 30);
      }

      if (won) {
        updates.money = state.money.subtract(auction.playerBid);
        const ips = toNumberSafe(state.incomePerSecond());

        switch (auction.type) {
          case 'cash_package': {
            const cash = ips * 60 * auction.payload;
            updates.money = (updates.money ?? state.money).add(cash);
            updates.totalEarned = state.totalEarned.add(cash);
            break;
          }
          case 'income_surge': {
            const mult    = auction.payload >> 16;
            const minutes = auction.payload & 0xFFFF;
            get().addSurge(mult, minutes * 60_000);
            break;
          }
          case 'prestige_tokens':
            updates.prestigeTokens = state.prestigeTokens + auction.payload;
            break;
          case 'rep_mega':
            updates.reputation = Math.min(100, state.reputation + auction.payload);
            break;
          case 'research_data':
            if (state.activeResearch) {
              const _skipDef3 = RESEARCH_CATALOG.find(r => r.id === state.activeResearch!.id);
              const _skipMs3: Record<number, number> = { 1: 2*3_600_000, 2: 4*3_600_000, 3: 8*3_600_000 };
              updates.activeResearch    = null;
              updates.completedResearch = state.completedResearch.includes(state.activeResearch.id) ? state.completedResearch : [...state.completedResearch, state.activeResearch.id];
              updates.activeBoosts      = { ...state.activeBoosts, [state.activeResearch.id]: Date.now() + (_skipMs3[_skipDef3?.tier ?? 1] ?? 2*3_600_000) };
            }
            break;
          case 'global_rush': {
            const realMult = auction.payload / 10;
            get().addSurge(realMult, 2 * 3_600_000); // 2 hours
            break;
          }
          case 'income_asset': {
            // payload encodes: Math.round(ipsBoost * 100) * 1000 + hours
            const ipsBoost = Math.floor(auction.payload / 1000) / 100;
            const hours    = auction.payload % 1000;
            const cash     = ipsBoost * 3600 * hours;
            updates.money      = (updates.money ?? state.money).add(cash);
            updates.totalEarned = state.totalEarned.add(cash);
            break;
          }
          case 'stock_bundle': {
            // Award shares of the highest-priced stock
            const topStock = STOCK_CATALOG.reduce((a, b) =>
              (state.stockPrices[a.id]?.price ?? a.basePrice) > (state.stockPrices[b.id]?.price ?? b.basePrice) ? a : b
            );
            const held = state.stockHoldings[topStock.id] || 0;
            const price = state.stockPrices[topStock.id]?.price ?? topStock.basePrice;
            updates.stockHoldings = { ...state.stockHoldings, [topStock.id]: held + auction.payload };
            updates.stockAvgCost  = { ...state.stockAvgCost, [topStock.id]: price };
            break;
          }
        }
      }

      set(updates as any);
    }
  },
});
