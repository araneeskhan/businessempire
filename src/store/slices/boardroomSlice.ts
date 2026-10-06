import type { StateCreator } from 'zustand';
import { BOARDROOM_CATALOG, DIVIDEND_POLICIES, boardroomTakeoverShares, type DividendPolicy } from '../../data/boardrooms';
import type { GameState } from '../types';

export interface BoardroomState {
  takenOver: boolean;
  dividendPolicy: DividendPolicy;
  lastDividendAt: number;
  controlShares?: number;
}

export interface BoardroomSlice {
  boardrooms: Record<string, BoardroomState>;

  takeoverBoardroom: (stockId: string) => boolean;
  setDividendPolicy: (stockId: string, policy: DividendPolicy) => boolean;
  claimBoardroomDividends: () => number;
  hasBoardroomPerk: (perkKey: string) => boolean;
  getOwnershipPct: (stockId: string) => number;
  getBoardroomTakeoverRequirement: (stockId: string) => number;
  tickBoardroomDividends: () => void;
}

export const createBoardroomSlice: StateCreator<GameState, [], [], BoardroomSlice> = (set, get) => ({
  boardrooms: {},

  getBoardroomTakeoverRequirement: stockId => {
    const s = get(), def = BOARDROOM_CATALOG[stockId];
    if (!def || !Number.isSafeInteger(def.takeoverReqShares)) return Infinity;
    return boardroomTakeoverShares(def.takeoverReqShares, s.getCloutPerks().takeoverDiscountPct,
      s.getMegaProjectBuffs().takeoverReqDiscountPct);
  },

  getOwnershipPct: (stockId: string) => {
    const s = get();
    const held = s.stockHoldings?.[stockId] || 0;
    const def = BOARDROOM_CATALOG[stockId];
    if (!def || def.totalShares <= 0) return 0;
    return Math.min(100, (held / def.totalShares) * 100);
  },

  takeoverBoardroom: (stockId: string) => {
    const s = get();
    const def = BOARDROOM_CATALOG[stockId];
    if (!def) return false;

    const reqShares = s.getBoardroomTakeoverRequirement(stockId);

    const held = s.stockHoldings?.[stockId] || 0;
    if (held < reqShares) return false;

    const curr = s.boardrooms?.[stockId];
    if (curr?.takenOver && held >= (curr.controlShares ?? reqShares)) return true;

    set(state => {
      state.logChronicleEvent({
        message: `Seized control of ${stockId}.`,
        glyph: 'globe',
        material: 'orange',
        tab: 'Portfolio',
      });
      return {
        boardrooms: {
          ...(state.boardrooms || {}),
          [stockId]: {
            takenOver: true,
            dividendPolicy: 'income',
            lastDividendAt: Date.now(),
            controlShares: reqShares,
          },
        },
      };
    });
    s._logTx?.('boardroom_takeover', `Acquired majority stake in ${stockId} (Chairman of the Board)`, 0);
    return true;
  },

  setDividendPolicy: (stockId: string, policy: DividendPolicy) => {
    const s = get();
    const curr = s.boardrooms?.[stockId];
    if (!curr?.takenOver || (s.stockHoldings?.[stockId] ?? 0) < (curr.controlShares ?? BOARDROOM_CATALOG[stockId]?.takeoverReqShares ?? Infinity)) return false;

    set(state => ({
      boardrooms: {
        ...state.boardrooms,
        [stockId]: {
          ...curr,
          dividendPolicy: policy,
        },
      },
    }));
    return true;
  },

  claimBoardroomDividends: () => {
    const s = get();
    const now = Date.now();
    let totalDividends = 0;
    const updatedBoardrooms = { ...(s.boardrooms || {}) };

    for (const [stockId, br] of Object.entries(updatedBoardrooms)) {
      if (!br.takenOver) continue;
      const held = s.stockHoldings?.[stockId] || 0;
      const sp = s.stockPrices?.[stockId]?.price || 0;
      if (held < (br.controlShares ?? BOARDROOM_CATALOG[stockId]?.takeoverReqShares ?? Infinity) || sp <= 0) continue;

      const elapsedMs = now - (br.lastDividendAt || now);
      if (elapsedMs < 60_000) continue; // At least 1 minute

      const elapsedHours = elapsedMs / (3600 * 1000);
      const policyDef = DIVIDEND_POLICIES[br.dividendPolicy] || DIVIDEND_POLICIES.income;
      const dividend = Math.floor(held * sp * policyDef.ratePerHour * elapsedHours);

      if (dividend > 0) {
        totalDividends += dividend;
        updatedBoardrooms[stockId] = {
          ...br,
          lastDividendAt: now,
        };
      }
    }

    if (totalDividends > 0) {
      set(state => ({
        money: state.money.add(totalDividends),
        totalEarned: state.totalEarned.add(totalDividends),
        boardrooms: updatedBoardrooms,
      }));
      s._logTx?.('boardroom_dividend', `Claimed Boardroom dividends`, totalDividends);
    }
    return totalDividends;
  },

  hasBoardroomPerk: (perkKey: string) => {
    const s = get();
    const boardrooms = s.boardrooms || {};
    for (const [stockId, br] of Object.entries(boardrooms)) {
      if (br.takenOver && BOARDROOM_CATALOG[stockId]?.perkKey === perkKey &&
          (s.stockHoldings?.[stockId] ?? 0) >= (br.controlShares ?? BOARDROOM_CATALOG[stockId].takeoverReqShares)) {
        return true;
      }
    }
    return false;
  },

  tickBoardroomDividends: () => {
    // Automatically claims hourly dividends when game loop ticks
    get().claimBoardroomDividends();
  },
});
