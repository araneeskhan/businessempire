import type { StateCreator } from 'zustand';
import { Decimal, D, toNumberSafe } from '../../lib/num';
import {
  buyCost, sellRevenue, sellHeat, territorySpreadReduction, realisedProfit, nextAvgCost,
} from '../../data/contrabandMarket';
import { CONTRABAND_CATALOG, nextContrabandPrice } from '../../data/contraband';
import { TERRITORY_CATALOG } from '../../data/territories';
import { seizeFromListings } from './blackMarketFloorSlice';
import type { GameState } from '../types';

export interface UndergroundSlice {
  heat: number;                        // 0-100, high = raid risk
  streetCred: number;                  // cumulative cred from contraband sales
  /** Weighted-average price paid per unit held. Mirrors stockAvgCost. */
  contrabandAvgCost: Record<string, number>;
  influence: number;                   // resource to buy territories
  contrabandInventory: Record<string, number>;   // id → units held
  contrabandPrices: Record<string, { price: number; history: number[] }>;
  ownedTerritories: string[];
  lastHeatDecay: number;
  lastContrabandPriceTick: number;
  lastInfluenceTick: number;
  lastRaidCheck: number;
  raidActive: boolean;
  raidLossAmt: number;                 // cash lost in last raid (show to user)
  totalContrabandProfit: number;

  buyContraband: (id: string, qty: number) => boolean;
  sellContraband: (id: string, qty: number) => boolean;
  buyTerritory: (id: string) => boolean;
  tickUnderground: () => void;
  dismissRaid: () => void;
}

export const createUndergroundSlice: StateCreator<GameState, [], [], UndergroundSlice> = (set, get) => ({
  heat: 0,
  streetCred: 0,
  contrabandAvgCost: {},
  influence: 0,
  contrabandInventory: {},
  contrabandPrices: Object.fromEntries(
    CONTRABAND_CATALOG.map(c => [c.id, { price: c.basePrice, history: Array(20).fill(c.basePrice) }])
  ),
  ownedTerritories: [],
  lastHeatDecay: Date.now(),
  lastContrabandPriceTick: Date.now(),
  lastInfluenceTick: Date.now(),
  lastRaidCheck: Date.now(),
  raidActive: false,
  raidLossAmt: 0,
  totalContrabandProfit: 0,

  buyContraband: (id, qty) => {
    const state = get();
    const def = CONTRABAND_CATALOG.find(c => c.id === id);
    if (!def) return false;
    if (state.streetCred < def.minCred) return false;
    const mid = state.contrabandPrices[id]?.price ?? def.basePrice;
    // You pay ABOVE the mid price. See data/contrabandMarket.ts for why a
    // market with no spread was a money printer rather than a market.
    const reduction = territorySpreadReduction(state.ownedTerritories);
    const totalCost = buyCost(mid, def.riskLevel, qty, reduction);
    if (state.money.lt(totalCost)) return false;

    const prevQty = state.contrabandInventory[id] ?? 0;
    const heatGain = def.heatPerUnit * qty;
    const newHeat = Math.min(100, state.heat + heatGain);

    set(s => ({
      money: s.money.subtract(totalCost),
      heat: newHeat,
      contrabandInventory: { ...s.contrabandInventory, [id]: prevQty + qty },
      // Weighted-average cost basis, exactly like stockAvgCost — without it
      // the screen can never tell the player whether a position is up or down.
      contrabandAvgCost: {
        ...s.contrabandAvgCost,
        [id]: nextAvgCost(prevQty, s.contrabandAvgCost[id] ?? 0, qty, totalCost),
      },
    }));
    get()._logTx('contraband_buy', `Bought ${qty}× ${def.name}`, -totalCost);
    return true;
  },

  sellContraband: (id, qty) => {
    const state = get();
    const def = CONTRABAND_CATALOG.find(c => c.id === id);
    if (!def) return false;
    const held = state.contrabandInventory[id] ?? 0;
    if (held < qty) return false;

    // Territories NARROW the spread rather than inflating the sale price —
    // the old +40% multiplier printed money even after a spread was added.
    const reduction = territorySpreadReduction(state.ownedTerritories);
    const mid = state.contrabandPrices[id]?.price ?? def.basePrice;
    const revenue = sellRevenue(mid, def.riskLevel, qty, reduction);
    const credGain = def.credPerSale * qty;

    const avg = state.contrabandAvgCost[id] ?? 0;
    const profit = realisedProfit(revenue, avg, qty);

    const newHeld = held - qty;
    const newInventory = { ...state.contrabandInventory };
    const newAvg = { ...state.contrabandAvgCost };
    if (newHeld <= 0) { delete newInventory[id]; delete newAvg[id]; }
    else newInventory[id] = newHeld;

    set(s => ({
      money: s.money.add(revenue),
      totalEarned: s.totalEarned.add(revenue),
      streetCred: s.streetCred + credGain,
      // Moving goods is the dangerous half and used to be free.
      heat: Math.min(100, s.heat + sellHeat(def, qty)),
      // PROFIT, not revenue. This counter was adding gross proceeds, so it
      // read as a lifetime gain even for a player who only ever sold at a loss.
      totalContrabandProfit: s.totalContrabandProfit + profit,
      contrabandInventory: newInventory,
      contrabandAvgCost: newAvg,
    }));
    get()._logTx('contraband_sell', `Sold ${qty}× ${def.name}`, revenue);
    return true;
  },

  buyTerritory: (id) => {
    const state = get();
    if (state.ownedTerritories.includes(id)) return false;
    const def = TERRITORY_CATALOG.find(t => t.id === id);
    if (!def) return false;
    if (state.streetCred < def.minStreetCred) return false;
    if (state.influence < def.cost) return false;

    set(s => ({
      influence: s.influence - def.cost,
      ownedTerritories: [...s.ownedTerritories, id],
    }));
    return true;
  },

  tickUnderground: () => {
    const now = Date.now();
    const state = get();
    const updates: Partial<GameState> = {};

    // ── Contraband price tick (every 45s) ────────────────────────────────────
    if (now - state.lastContrabandPriceTick >= 45_000) {
      const newPrices = { ...state.contrabandPrices };
      for (const def of CONTRABAND_CATALOG) {
        const cur = newPrices[def.id] ?? { price: def.basePrice, history: Array(20).fill(def.basePrice) };
        const newPrice = nextContrabandPrice(cur.price, def.basePrice, def.volatility);
        newPrices[def.id] = { price: newPrice, history: [...cur.history.slice(1), newPrice] };
      }
      updates.contrabandPrices = newPrices;
      updates.lastContrabandPriceTick = now;
    }

    // ── Influence tick (every 60s, from territories) ─────────────────────────
    if (now - state.lastInfluenceTick >= 60_000) {
      const ticksMissed = Math.floor((now - state.lastInfluenceTick) / 60_000);
      const influenceGain = state.ownedTerritories.reduce((sum, id) => {
        const t = TERRITORY_CATALOG.find(x => x.id === id);
        return sum + (t?.influencePerMin ?? 0) * ticksMissed;
      }, 0);
      // Territory passive income
      const passiveIncome = state.ownedTerritories.reduce((sum, id) => {
        const t = TERRITORY_CATALOG.find(x => x.id === id);
        return sum + (t?.passiveIncome ?? 0) * ticksMissed * 60;
      }, 0);
      if (influenceGain > 0 || passiveIncome > 0) {
        updates.influence = state.influence + influenceGain;
        if (passiveIncome > 0) {
          updates.money = (updates.money ?? state.money).add(passiveIncome);
          updates.totalEarned = state.totalEarned.add(passiveIncome);
        }
      }
      updates.lastInfluenceTick = now - ((now - state.lastInfluenceTick) % 60_000);
    }

    // ── Heat decay (every 60s, modified by territories) ──────────────────────
    if (now - state.lastHeatDecay >= 60_000) {
      const ticksMissed = Math.floor((now - state.lastHeatDecay) / 60_000);
      const baseDecay = 2.0; // heat points per minute naturally
      const territoryDecay = state.ownedTerritories.reduce((sum, id) => {
        const t = TERRITORY_CATALOG.find(x => x.id === id);
        return sum + (t?.heatDecayBonus ?? 0);
      }, 0);
      const cartelRep = (state as any).factionReputation?.['cartel'] || 0;
      const cartelBonus = cartelRep * 0.05; // Up to 5.0 extra heat decay per min
      const totalDecay = (baseDecay + territoryDecay + cartelBonus) * ticksMissed;

      updates.heat = Math.max(0, state.heat - totalDecay);
      updates.lastHeatDecay = now - ((now - state.lastHeatDecay) % 60_000);
    }

    // ── Raid check ────────────────────────────────────────────────────────────
    if (now - state.lastRaidCheck >= 30_000 && !state.raidActive) {
      const heat = updates.heat ?? state.heat;
      let raidChance = 0;
      if (heat >= 90) raidChance = 0.25;
      else if (heat >= 70) raidChance = 0.08;

      if (raidChance > 0 && Math.random() < raidChance) {
        // Major raid: lose 30-60% of contraband and a chunk of money
        const moneyLoss = Math.floor(toNumberSafe(updates.money ?? state.money) * (0.05 + Math.random() * 0.10));
        const keep = heat >= 90 ? 0.3 : 0.6;
        const newInventory = { ...state.contrabandInventory };
        for (const id of Object.keys(newInventory)) {
          newInventory[id] = Math.floor((newInventory[id] ?? 0) * keep);
          if (newInventory[id] <= 0) delete newInventory[id];
        }
        updates.raidActive = true;
        updates.raidLossAmt = moneyLoss;
        updates.money = Decimal.max(D(0), (updates.money ?? state.money).subtract(moneyLoss));
        updates.contrabandInventory = newInventory;
        // Goods on the sell desk are OUT IN THE OPEN and get taken at the same
        // rate. Without this, listing everything at an absurd ask would be a
        // raid-proof vault, and the correct play would be to never hold stock.
        if (state.sellListings.length > 0) {
          updates.sellListings = seizeFromListings(state.sellListings, keep);
        }
        updates.heat = Math.max(0, (updates.heat ?? state.heat) - 20); // raid clears some heat
      }
      updates.lastRaidCheck = now;
    }

    if (Object.keys(updates).length > 0) {
      set(updates as any);
    }
  },

  dismissRaid: () => set({ raidActive: false, raidLossAmt: 0 }),
});
