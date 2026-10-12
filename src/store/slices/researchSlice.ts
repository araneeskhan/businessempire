import type { StateCreator } from 'zustand';
import { RESEARCH_CATALOG } from '../../data/research';
import { researchProjectQuote } from '../../data/researchProgress';
import type { GameState } from '../types';

export interface ResearchSlice {
  completedResearch: string[];   // permanent knowledge and prerequisites
  activeResearch: { id: string; completesAt: number; durationMs?: number } | null;
  activeBoosts: Record<string, number>;   // researchId → expiresAt — boost effects gated here
  startResearch: (researchId: string) => boolean;
  rushResearch: () => boolean;
  cancelResearch: () => void;
  checkResearchComplete: () => void;
}

export const createResearchSlice: StateCreator<GameState, [], [], ResearchSlice> = (set, get) => ({
  completedResearch: [],
  activeResearch: null,
  activeBoosts: {},

  startResearch: (researchId) => {
    const state = get();
    if (state.activeResearch) return false; // one at a time
    const def = RESEARCH_CATALOG.find(r => r.id === researchId);
    if (!def) return false;
    // Prerequisites must have been completed at least once
    if (!def.requires.every(req => state.completedResearch.includes(req))) return false;

    const quote = researchProjectQuote(def, { ...state,
      industryDiscount: state.getDomesticIndustryBuffs?.().techResearchDiscount,
      megatechReputation: state.factionReputation?.megatech });
    if (state.money.lt(quote.cost)) return false;

    set(s => ({
      money: s.money.subtract(quote.cost),
      activeResearch: { id: researchId, completesAt: Date.now() + quote.durationMs, durationMs: quote.durationMs },
    }));
    return true;
  },

  rushResearch: () => {
    const state = get();
    if (!state.activeResearch) return false;
    
    const def = RESEARCH_CATALOG.find(r => r.id === state.activeResearch!.id);
    if (!def) return false;

    // Cost to rush is 300% of the base cost of the research
    const rushCost = def.cost * 3;
    if (state.money.lt(rushCost)) return false;

    // Reduce remaining time by 50%
    const now = Date.now();
    const remaining = state.activeResearch.completesAt - now;
    if (remaining <= 0) return false;

    set(s => ({
      money: s.money.subtract(rushCost),
      activeResearch: {
        ...s.activeResearch!,
        completesAt: now + remaining / 2,
      },
    }));
    return true;
  },

  cancelResearch: () => {
    // Forfeit: no refund — the time and money already spent are gone
    set({ activeResearch: null });
  },

  checkResearchComplete: () => {
    const { activeResearch } = get();
    if (!activeResearch || Date.now() < activeResearch.completesAt) return;
    const def = RESEARCH_CATALOG.find(r => r.id === activeResearch.id);
    // Tier 1's 5 nodes take 121 min combined to research sequentially (single
    // lab slot); tier 2's 6 take 235 min. A 2h/4h boost window left ~razor-thin
    // or negative slack for keeping every node's boost alive at once even with
    // zero-delay perfect play — real play always has some gap between
    // finishing one node and starting the next, so it was effectively never
    // achievable. 3h/5h give real headroom; tier 3 (8h vs 279 min) was already fine.
    const BOOST_MS: Record<number, number> = { 1: 3 * 3_600_000, 2: 5 * 3_600_000, 3: 8 * 3_600_000 };
    const boostMs = BOOST_MS[def?.tier ?? 1] ?? 2 * 3_600_000;
    set(s => ({
      completedResearch: s.completedResearch.includes(activeResearch.id)
        ? s.completedResearch
        : [...s.completedResearch, activeResearch.id],
      activeBoosts: { ...s.activeBoosts, [activeResearch.id]: Date.now() + boostMs },
      activeResearch: null,
    }));
  },
});
