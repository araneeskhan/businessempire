import type { StateCreator } from 'zustand';
import {
  COLLECTIBLES_CATALOG,
  VIP_RIVAL_BIDDERS,
  VIP_AUCTION_DURATION_MS,
  VIP_AUCTION_COOLDOWN_MS,
  BROKERAGE_BUY_PREMIUM,
  LIQUIDATION_DISCOUNT,
  getCloutTier,
  isAwardOnly,
  type CollectibleDef,
  type VipAuctionLot,
  type CloutTierDef,
} from '../../data/collectibles';
import { toNumberSafe } from '../../lib/num';
import type { GameState } from '../types';

export interface OwnedCollectibleState {
  acquiredAt: number;
  purchasePrice: number;
  currentAppraisal: number;
  condition: number; // 0 to 100
}

export interface CollectiblesSlice {
  ownedCollectibles: Record<string, OwnedCollectibleState>;
  activeVipAuction: VipAuctionLot | null;
  lastVipAuctionEnd: number;
  lastCollectiblesUpkeepTick: number;
  lastAppraisalTick: number;

  buyCollectibleDirect: (collectibleId: string) => { success: boolean; reason?: string };
  sellCollectible: (collectibleId: string) => { success: boolean; payout: number; reason?: string };
  startVipAuction: (collectibleId?: string) => { success: boolean; reason?: string };
  placeVipBid: (amount: number) => { success: boolean; reason?: string };
  tickVipAuction: () => void;
  tickCollectibles: () => void;
  getCloutPerks: () => {
    totalClout: number;
    tier: CloutTierDef;
    pacDonationDiscountPct: number;
    takeoverDiscountPct: number;
  };
}

export const createCollectiblesSlice: StateCreator<GameState, [], [], CollectiblesSlice> = (set, get) => ({
  ownedCollectibles: {},
  activeVipAuction: null,
  lastVipAuctionEnd: 0,
  lastCollectiblesUpkeepTick: Date.now(),
  lastAppraisalTick: Date.now(),

  buyCollectibleDirect: (collectibleId: string) => {
    const s = get();
    const def = COLLECTIBLES_CATALOG[collectibleId];
    if (!def) return { success: false, reason: 'Collectible not found' };

    if (s.ownedCollectibles?.[collectibleId]) {
      return { success: false, reason: 'Already in your private collection' };
    }
    if (isAwardOnly(def)) return { success: false, reason: 'Season trophies are earned on the weekly ladder, not sold' };

    const cost = Math.floor(def.baseCost * BROKERAGE_BUY_PREMIUM);
    if (s.money.lt(cost)) {
      return {
        success: false,
        reason: `Private brokerage purchase requires $${(cost / 1_000_000).toFixed(1)}M`,
      };
    }

    const now = Date.now();
    const updatedOwned = {
      ...(s.ownedCollectibles || {}),
      [collectibleId]: {
        acquiredAt: now,
        purchasePrice: cost,
        currentAppraisal: def.baseCost,
        condition: 100,
      },
    };

    const notif = {
      id: `trophy_buy_${now}`,
      type: 'trophy_acquired',
      title: '🏆 Trophy Acquired',
      body: `Acquired ${def.name} via private brokerage for $${cost.toLocaleString()}. Added +${def.clout} Clout.`,
      t: now,
      read: false,
      severity: 'success' as const,
    };

    set({
      money: s.money.subtract(cost),
      ownedCollectibles: updatedOwned,
      legalNotifications: [notif, ...(s.legalNotifications || [])].slice(0, 30),
    });

    s._logTx?.('expense', `Luxury Acquisition: ${def.name}`, -cost);
    return { success: true };
  },

  sellCollectible: (collectibleId: string) => {
    const s = get();
    const def = COLLECTIBLES_CATALOG[collectibleId];
    const item = s.ownedCollectibles?.[collectibleId];
    if (!def || !item) {
      return { success: false, payout: 0, reason: 'Item not in collection' };
    }

    const payout = Math.floor(item.currentAppraisal * LIQUIDATION_DISCOUNT);
    const updatedOwned = { ...s.ownedCollectibles };
    delete updatedOwned[collectibleId];

    const now = Date.now();
    const notif = {
      id: `trophy_sell_${now}`,
      type: 'trophy_sold',
      title: 'Private Sale Completed',
      body: `Liquidated ${def.name} to private buyers for $${payout.toLocaleString()}.`,
      t: now,
      read: false,
      severity: 'info' as const,
    };

    set({
      money: s.money.add(payout),
      totalEarned: s.totalEarned.add(payout),
      ownedCollectibles: updatedOwned,
      legalNotifications: [notif, ...(s.legalNotifications || [])].slice(0, 30),
    });

    s._logTx?.('income', `Luxury Liquidation: ${def.name}`, payout);
    return { success: true, payout };
  },

  startVipAuction: (targetId?: string) => {
    const s = get();
    if (s.activeVipAuction) {
      return { success: false, reason: 'A VIP Auction is already active' };
    }
    if (s.lastVipAuctionEnd > 0 && Date.now() - s.lastVipAuctionEnd < VIP_AUCTION_COOLDOWN_MS) {
      return { success: false, reason: 'The next VIP lot is still being curated' };
    }

    const unowned = Object.keys(COLLECTIBLES_CATALOG).filter(id => !s.ownedCollectibles?.[id] && !isAwardOnly(COLLECTIBLES_CATALOG[id]));
    if (unowned.length === 0) {
      return { success: false, reason: 'You own all available ultra-wealth trophies' };
    }

    const selectedId = targetId && unowned.includes(targetId)
      ? targetId
      : unowned[Math.floor(Math.random() * unowned.length)];

    const def = COLLECTIBLES_CATALOG[selectedId];
    if (!def) return { success: false, reason: 'Trophy lot not found' };

    const rival = VIP_RIVAL_BIDDERS[Math.floor(Math.random() * VIP_RIVAL_BIDDERS.length)];
    const startBid = Math.floor(def.baseCost * 0.75); // 75% opening bid
    const npcMaxBid = Math.floor(def.baseCost * (1.05 + Math.random() * 0.30));

    const now = Date.now();
    const lot: VipAuctionLot = {
      id: `vip_auction_${now}`,
      collectibleId: selectedId,
      startBid,
      currentBid: startBid,
      playerBid: 0,
      bidLeader: 'npc',
      leadBidderName: `${rival.flag} ${rival.name}`,
      npcMaxBid,
      endsAt: now + VIP_AUCTION_DURATION_MS,
      bidLog: [
        { who: `${rival.flag} ${rival.name}`, amount: startBid, time: now },
      ],
    };

    set({ activeVipAuction: lot });
    return { success: true };
  },

  placeVipBid: (amount: number) => {
    const s = get();
    const auction = s.activeVipAuction;
    if (!auction) return { success: false, reason: 'No active VIP Auction' };
    const lotDef = COLLECTIBLES_CATALOG[auction.collectibleId];
    if (!lotDef || isAwardOnly(lotDef)) return { success: false, reason: 'Season trophies are earned on the weekly ladder, not sold' };

    const now = Date.now();
    if (now >= auction.endsAt) {
      return { success: false, reason: 'Auction has ended' };
    }

    if (!Number.isSafeInteger(amount) || amount <= auction.currentBid) {
      return { success: false, reason: 'Bid must exceed current highest bid' };
    }

    if (s.money.lt(amount)) {
      return { success: false, reason: 'Insufficient funds for VIP bid' };
    }

    const updatedLot: VipAuctionLot = {
      ...auction,
      currentBid: amount,
      playerBid: amount,
      bidLeader: 'player',
      leadBidderName: 'You (Empire Principal)',
      bidLog: [
        { who: 'You (Principal)', amount, time: now },
        ...auction.bidLog,
      ].slice(0, 15),
    };

    set({ activeVipAuction: updatedLot });
    return { success: true };
  },

  tickVipAuction: () => {
    const s = get();
    const now = Date.now();
    const auction = s.activeVipAuction;

    if (!auction) {
      // Auto-start VIP auction if cooldown has elapsed
      const timeSinceEnd = now - (s.lastVipAuctionEnd || 0);
      if ((s.lastVipAuctionEnd === 0 || timeSinceEnd >= VIP_AUCTION_COOLDOWN_MS) && Math.random() < 0.25) {
        get().startVipAuction();
      }
      return;
    }

    // A lot opened for a season trophy before the award-only rule: withdraw it.
    // Bids settle at close, so nothing is held and nothing needs refunding.
    const lotDef = COLLECTIBLES_CATALOG[auction.collectibleId];
    if (!lotDef || isAwardOnly(lotDef)) {
      set({ activeVipAuction: null, lastVipAuctionEnd: 0 });
      return;
    }

    // Active auction in progress
    if (now < auction.endsAt) {
      // NPC counter-bid logic if player is currently leading
      if (auction.bidLeader === 'player' && auction.currentBid < auction.npcMaxBid) {
        if (Math.random() < 0.40) { // 40% check probability
          const rival = VIP_RIVAL_BIDDERS[Math.floor(Math.random() * VIP_RIVAL_BIDDERS.length)];
          const raise = 1.05 + Math.random() * (0.05 + rival.aggression * 0.10);
          const nextBid = Math.min(auction.npcMaxBid, Math.floor(auction.currentBid * raise));

          if (nextBid > auction.currentBid) {
            const updatedLot: VipAuctionLot = {
              ...auction,
              currentBid: nextBid,
              bidLeader: 'npc',
              leadBidderName: `${rival.flag} ${rival.name}`,
              bidLog: [
                { who: `${rival.flag} ${rival.name}`, amount: nextBid, time: now },
                ...auction.bidLog,
              ].slice(0, 15),
            };
            set({ activeVipAuction: updatedLot });
          }
        }
      }
      return;
    }

    // Auction expired — resolve winner
    const wonByPlayer = auction.bidLeader === 'player';
    const def = COLLECTIBLES_CATALOG[auction.collectibleId];

    if (wonByPlayer && def && s.money.lt(auction.playerBid)) {
      const notif = {
        id: `vip_forfeit_${now}`,
        type: 'vip_auction_forfeit',
        title: 'VIP Auction Forfeited',
        body: `Your ${def.name} bid could not settle. Keep the full bid available until an auction closes.`,
        t: now,
        read: false,
        severity: 'warning' as const,
      };
      set({
        activeVipAuction: null,
        lastVipAuctionEnd: now,
        legalNotifications: [notif, ...(s.legalNotifications || [])].slice(0, 30),
      });
      return;
    }

    if (wonByPlayer && def) {
      const updatedOwned = {
        ...(s.ownedCollectibles || {}),
        [def.id]: {
          acquiredAt: now,
          purchasePrice: auction.playerBid,
          currentAppraisal: def.baseCost,
          condition: 100,
        },
      };

      const notif = {
        id: `vip_win_${now}`,
        type: 'vip_auction_win',
        title: '🏆 VIP Auction Won!',
        body: `Won high-stakes auction for ${def.name} at $${auction.playerBid.toLocaleString()}! (+${def.clout} Clout)`,
        t: now,
        read: false,
        severity: 'success' as const,
      };

      set({
        money: s.money.subtract(auction.playerBid),
        ownedCollectibles: updatedOwned,
        activeVipAuction: null,
        lastVipAuctionEnd: now,
        legalNotifications: [notif, ...(s.legalNotifications || [])].slice(0, 30),
      });

      s._logTx?.('expense', `VIP Auction Win: ${def.name}`, -auction.playerBid);
    } else {
      // Won by NPC rival
      set({
        activeVipAuction: null,
        lastVipAuctionEnd: now,
      });
    }
  },

  tickCollectibles: () => {
    const s = get();
    const now = Date.now();
    const lastUpkeepTick = s.lastCollectiblesUpkeepTick || now;
    const deltaMs = Math.min(now - lastUpkeepTick, 24 * 60 * 60 * 1000);

    if (deltaMs < 10_000) return;

    const hoursPassed = deltaMs / (60 * 60 * 1000);
    const owned = s.ownedCollectibles || {};
    let totalUpkeep = 0;
    const updatedOwned: Record<string, OwnedCollectibleState> = {};

    for (const [id, item] of Object.entries(owned)) {
      const def = COLLECTIBLES_CATALOG[id];
      if (!def) {
        updatedOwned[id] = item;
        continue;
      }

      totalUpkeep += def.hourlyUpkeep * hoursPassed;

      // Subtle market appreciation
      const appreciation = item.currentAppraisal * def.appreciationRatePerHour * hoursPassed;
      updatedOwned[id] = {
        ...item,
        currentAppraisal: item.currentAppraisal + appreciation,
      };
    }

    let updatedMoney = s.money;
    if (totalUpkeep > 0) {
      updatedMoney = updatedMoney.subtract(totalUpkeep);
    }

    set({
      money: updatedMoney,
      ownedCollectibles: updatedOwned,
      lastCollectiblesUpkeepTick: now,
    });
  },

  getCloutPerks: () => {
    const s = get();
    const owned = s.ownedCollectibles || {};
    let totalClout = 0;

    for (const id of Object.keys(owned)) {
      const def = COLLECTIBLES_CATALOG[id];
      if (def) {
        totalClout += def.clout;
      }
    }

    const tier = getCloutTier(totalClout);
    return {
      totalClout,
      tier,
      pacDonationDiscountPct: tier.pacDonationDiscountPct,
      takeoverDiscountPct: tier.takeoverDiscountPct,
    };
  },
});
