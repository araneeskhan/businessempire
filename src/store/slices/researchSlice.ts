import type { StateCreator } from 'zustand';
import { RESEARCH_CATALOG } from '../../data/research';
import { PRESTIGE_UPGRADES } from '../../data/prestigeUpgrades';
import { ADVISOR_CATALOG } from '../../data/advisors';
import type { GameState } from '../types';

export interface ResearchSlice {
  completedResearch: string[];   // ever completed — used for prerequisites only
  activeResearch: { id: string; completesAt: number } | null;
  activeBoosts: Record<string, number>;   // researchId → expiresAt — boost effects gated here
  startResearch: (researchId: string) => boolean;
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

    // Apply advisor research discount. (costDiscount on RESEARCH_CATALOG
    // entries is property-buy-cost discount per its own doc comment and
    // description text — e.g. Market Research's "-15% property buy costs" —
    // it does NOT discount future research; that was this function reusing
    // the wrong field. costDiscount is wired into propertiesSlice.ts instead.)
    const discount = state.hiredAdvisors.reduce((acc, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return acc + (a?.researchDiscount ?? 0);
    }, 0);
    const totalDiscount = Math.min(discount, 0.80);
    const cost = Math.floor(def.cost * (1 - totalDiscount));
    if (state.money.lt(cost)) return false;

    // Apply prestige research speed bonus
    const prestigeSpeedMult = state.purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc * (u?.researchSpeedMult ?? 1);
    }, 1);
    const durationMs = Math.floor(def.durationSec * 1000 * prestigeSpeedMult);

    set(s => ({
      money: s.money.subtract(cost),
      activeResearch: { id: researchId, completesAt: Date.now() + durationMs },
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
