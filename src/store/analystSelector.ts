/**
 * analystSelector — turns the live store into the plain snapshot `data/analyst.ts`
 * ranks, so the engine stays pure and the card stays a renderer.
 *
 * This is the only file that knows WHERE each number lives. `analyst.ts` knows
 * what the numbers MEAN, and `AnalystCard.tsx` knows how to draw them. Same
 * three-way split as `ledger.ts` / `ledgerSelector.ts` / `LedgerTab.tsx`.
 *
 * ── ⚠️ HOW `gain` IS MEASURED, AND WHY IT IS NOT A FORMULA ──────────────────
 * Every candidate's income effect is obtained by cloning the game state with
 * the purchase applied and re-running the REAL income function, then
 * subtracting the current figure:
 *
 *     gain = ips(state + purchase) − ips(state)
 *
 * The alternative — writing "a manager doubles income, so gain = thisProperty's
 * share" — is a second copy of `_computeIncomePerSecond`, and that function
 * folds in per-tier upgrade bases, milestone bonuses, per-tier milestone CAPS,
 * maintenance rates that scale with count, enterprise doubling, live market
 * events, advisor and research multipliers, region bonuses, reputation, the
 * economic phase, prestige, synergies, surges, the heat penalty, contract
 * multipliers, Vale's skim and the tax garnish. Two of those (the milestone cap
 * and the maintenance rate) mean the same purchase is worth different amounts
 * at different counts, so even a "close enough" formula is wrong in exactly the
 * cases that matter.
 *
 * Measuring instead of deriving means a balance change anywhere in the game
 * moves the advice with it, automatically, forever.
 *
 * ── ⚠️ THE CLONE MUST OVERRIDE `transportIncomePerSec` ─────────────────────
 * `_computeIncomePerSecond` reads transport income by calling
 * `state.transportIncomePerSec()` — a store METHOD, closed over the live
 * `get()`. On a spread clone that method is still the store's, so it returns
 * the REAL fleet income and silently ignores whatever the clone says. Every
 * fleet candidate would measure a gain of exactly zero. `withState` rebinds it.
 *
 * ── Cost ───────────────────────────────────────────────────────────────────
 * One candidate is one full income evaluation, and the catalogues it walks are
 * small (12 properties, 13 fleets, 6 upgrades, 10 advisors). The card refreshes
 * on an explicit interval, never per-tick — see the note in `AnalystCard.tsx`.
 */
import { PROPERTY_CATALOG, getPriceMult, type OwnedProperty } from '../data/properties';
import { GLOBAL_UPGRADES } from '../data/globalUpgrades';
import { ADVISOR_CATALOG } from '../data/advisors';
import { FLEET_CATALOG, calcFleetCost, fleetUpgradeCost } from '../data/transportation';
import { PRESTIGE_UPGRADES } from '../data/prestigeUpgrades';
import { RESEARCH_CATALOG } from '../data/research';
import { incomePerSecondOf, transportIncomePerSecOf } from './derived';
import { propertyCostDiscount, propertyUpgradeDiscount } from './slices/propertiesSlice';
import {
  rankMoves, featuredMoves,
  type AnalystSnapshot, type Candidate, type Move,
} from '../data/analyst';
import type { GameState } from './types';

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

/**
 * A hypothetical state, with transport income rebound to the clone.
 *
 * See the header note — without the rebind every fleet candidate measures zero.
 */
function withState(s: GameState, patch: Partial<GameState>): GameState {
  const next = { ...s, ...patch } as GameState;
  (next as unknown as { transportIncomePerSec: () => number }).transportIncomePerSec =
    () => transportIncomePerSecOf(next);
  return next;
}

/** Income per second for a hypothetical state, as a plain number. */
function ipsOf(s: GameState, patch: Partial<GameState> = {}): number {
  try {
    return num(incomePerSecondOf(withState(s, patch)).toNumber());
  } catch {
    // A malformed clone must never take the Dashboard down with it. A candidate
    // that cannot be evaluated is simply not recommended.
    return NaN;
  }
}

// ─── Cost quotes ──────────────────────────────────────────────────────────────
// ⚠️ These mirror the reducers' own arithmetic, discount stack included. A
// candidate priced at the catalogue number would understate the payback by up
// to 80% for a player carrying prestige discounts and a hired CFO — and the
// player would then be shown a price that does not match the button they press.

function propertyBuyCost(s: GameState, id: string): number {
  const def = PROPERTY_CATALOG.find(p => p.id === id);
  if (!def) return Infinity;
  const existing = s.ownedProperties?.[id];
  const raw = existing ? num(existing.nextCost) : def.cost;
  const prestigeDiscount = (s.purchasedPrestigeUpgrades ?? []).reduce((acc, pid) => {
    const u = PRESTIGE_UPGRADES.find(x => x.id === pid);
    return acc + (u?.costDiscount ?? 0);
  }, 0);
  const bm = num(s.propertyDiscountExpiry) > Date.now() ? num(s.propertyDiscountPct) : 0;
  const total = Math.min(prestigeDiscount + bm + propertyCostDiscount(s), 0.80);
  return Math.ceil(raw * (1 - total));
}

function propertyUpgradeCost(s: GameState, id: string): number {
  const owned = s.ownedProperties?.[id];
  if (!owned) return Infinity;
  return Math.ceil(num(owned.upgradeCost) * (1 - Math.min(propertyUpgradeDiscount(s), 0.80)));
}

function fleetDiscount(s: GameState): number {
  const now = Date.now();
  const advisor = (s.hiredAdvisors ?? []).reduce((d, id) => {
    const a = ADVISOR_CATALOG.find(x => x.id === id);
    return d + (a?.fleetCostDiscount ?? 0);
  }, 0);
  const research = (s.completedResearch ?? []).reduce((d, id) => {
    if (num(s.activeBoosts?.[id]) <= now) return d;
    const r = RESEARCH_CATALOG.find(x => x.id === id);
    return d + (r?.fleetCostDiscount ?? 0);
  }, 0);
  return Math.min(advisor + research, 0.80);
}

// ─── Candidate generation ─────────────────────────────────────────────────────

/**
 * ⚠️ Every candidate is ONE purchase, never a bundle.
 *
 * "Buy 10 apartments" has a better headline than "buy 1", but it is not a
 * button the player can press from this card and its payback is not the same
 * number (each unit costs 1.45× the last). A recommendation the player cannot
 * execute exactly as stated is a recommendation that will be wrong when they
 * try it.
 */
export function analystCandidates(s: GameState): Candidate[] {
  const base = ipsOf(s);
  if (!Number.isFinite(base)) return [];

  const out: Candidate[] = [];
  const owned = s.ownedProperties ?? {};

  const push = (c: Candidate) => {
    if (Number.isFinite(c.cost) && c.cost > 0 && Number.isFinite(c.gain)) out.push(c);
  };

  // ── Properties: buy one more ───────────────────────────────────────────────
  for (const def of PROPERTY_CATALOG) {
    const existing = owned[def.id];
    const count = num(existing?.count);
    const tierIndex = PROPERTY_CATALOG.indexOf(def);
    const next: OwnedProperty = existing
      ? { ...existing, count: count + 1, nextCost: Math.ceil(num(existing.nextCost) * getPriceMult(tierIndex, count)) }
      : {
          id: def.id, count: 1, upgradeLevel: 0, hasManager: false,
          upgradeCost: Math.floor(def.cost * 12),
          nextCost: Math.ceil(def.cost * getPriceMult(tierIndex, 0)),
        };
    push({
      id: `property:${def.id}`,
      category: 'property',
      label: count > 0 ? `Buy another ${def.name}` : `Buy your first ${def.name}`,
      target: def.name,
      cost: propertyBuyCost(s, def.id),
      gain: ipsOf(s, { ownedProperties: { ...owned, [def.id]: next } }) - base,
      where: 'Empire › Properties',
    });
  }

  // ── Properties you own: upgrade, and hire a manager ────────────────────────
  for (const [id, o] of Object.entries(owned) as [string, OwnedProperty][]) {
    const def = PROPERTY_CATALOG.find(p => p.id === id);
    if (!def || num(o?.count) <= 0) continue;

    push({
      id: `upgrade:${id}`,
      category: 'upgrade',
      label: `Upgrade ${def.name} to Lv${num(o.upgradeLevel) + 1}`,
      target: def.name,
      cost: propertyUpgradeCost(s, id),
      gain: ipsOf(s, {
        ownedProperties: { ...owned, [id]: { ...o, upgradeLevel: num(o.upgradeLevel) + 1 } },
      }) - base,
      where: 'Empire › Properties',
    });

    if (!o.hasManager) {
      push({
        id: `manager:${id}`,
        category: 'manager',
        label: `Hire ${def.name} manager`,
        target: def.name,
        cost: def.managerCost,
        gain: ipsOf(s, { ownedProperties: { ...owned, [id]: { ...o, hasManager: true } } }) - base,
        where: 'Empire › Properties',
      });
    }
  }

  // ── Global upgrades ────────────────────────────────────────────────────────
  const bought = s.purchasedUpgrades ?? [];
  for (const u of GLOBAL_UPGRADES) {
    if (bought.includes(u.id)) continue;
    push({
      id: `globalUpgrade:${u.id}`,
      category: 'globalUpgrade',
      label: u.name,
      target: u.description,
      cost: u.cost,
      gain: ipsOf(s, { purchasedUpgrades: [...bought, u.id] }) - base,
      where: 'HQ › Corporate',
    });
  }

  // ── Advisors ───────────────────────────────────────────────────────────────
  // ⚠️ NET of salary. An advisor is the only candidate here that costs money
  // every 60s forever, and the Ledger already reports salaries as a real drain.
  // Ranking one on gross income would put a hire that loses money at the top of
  // a board whose entire premise is payback.
  const hired = s.hiredAdvisors ?? [];
  for (const a of ADVISOR_CATALOG) {
    if (hired.includes(a.id)) continue;
    const gross = ipsOf(s, { hiredAdvisors: [...hired, a.id] }) - base;
    push({
      id: `advisor:${a.id}`,
      category: 'advisor',
      label: `Hire ${a.name}`,
      target: a.title,
      cost: a.cost,
      gain: gross - num(a.monthlySalary) / 60,
      where: 'Portfolio › Advisors',
    });
  }

  // ── Fleet ──────────────────────────────────────────────────────────────────
  const fleets = s.ownedFleets ?? {};
  const regions = (s.unlockedRegions ?? []).length;
  const fDisc = 1 - fleetDiscount(s);
  for (const def of FLEET_CATALOG) {
    if (regions < def.requiresRegions) continue;
    const entry = fleets[def.id];
    const count = num(entry?.count);
    const level = num(entry?.level);

    push({
      id: `fleet:${def.id}`,
      category: 'fleet',
      label: count > 0 ? `Buy another ${def.name}` : `Buy your first ${def.name}`,
      target: def.name,
      cost: Math.floor(calcFleetCost(def, count) * fDisc),
      gain: ipsOf(s, {
        ownedFleets: { ...fleets, [def.id]: { count: count + 1, level, hasDriver: !!entry?.hasDriver } },
      }) - base,
      where: 'Empire › Transport',
    });

    if (count > 0 && level < def.maxLevel) {
      push({
        id: `fleetUpgrade:${def.id}`,
        category: 'fleetUpgrade',
        label: `Upgrade ${def.name} to Lv${level + 1}`,
        target: def.name,
        cost: Math.floor(fleetUpgradeCost(def, level, count) * fDisc),
        gain: ipsOf(s, {
          ownedFleets: { ...fleets, [def.id]: { count, level: level + 1, hasDriver: !!entry?.hasDriver } },
        }) - base,
        where: 'Empire › Transport',
      });
    }
  }

  return out;
}

/** The snapshot `rankMoves` consumes. */
export function analystSnapshot(s: GameState): AnalystSnapshot {
  return {
    cash: num(s.money?.toNumber?.()),
    incomePerSec: ipsOf(s),
    candidates: analystCandidates(s),
    affinity: s.analystAffinity ?? {},
  };
}

export interface AnalystBoard {
  /** Everything worth doing, best first. */
  all: Move[];
  /** The thinned list the card draws. */
  featured: Move[];
}

/**
 * ⚠️ Builds a fresh object per call, so `useGameStore(selectAnalystBoard)` is an
 * infinite render loop — zustand compares snapshots by reference. Read it with
 * `getState()` imperatively on a timer, the way `LedgerTab` and `CommandTab`
 * already do.
 */
export function selectAnalystBoard(s: GameState, limit = 4): AnalystBoard {
  const all = rankMoves(analystSnapshot(s));
  return { all, featured: featuredMoves(all, limit) };
}

/**
 * ⚠️ THE EXPENSIVE HALF AND THE CHEAP HALF ARE DELIBERATELY SEPARABLE.
 *
 * `analystCandidates()` runs one full income evaluation PER CANDIDATE — about
 * fifty of them on a developed save. `rankMoves()` is arithmetic over numbers
 * that are already measured. Recomputing both on a timer would put fifty catalog
 * walks on the Dashboard's render path every few seconds, which is the exact
 * class of cost the clock rules in CLAUDE.md exist to prevent.
 *
 * So the card memoises the candidates on the things that actually change them —
 * the ownership maps, whose object identity only moves on a purchase — and calls
 * THIS on its refresh tick, because cash and income change every second while
 * what a purchase is worth does not.
 *
 * `s.incomePerSecond()` is the store's own memoised getter, so the base figure
 * here costs nothing.
 */
export function analystBoardFrom(s: GameState, candidates: Candidate[], limit = 4): AnalystBoard {
  const all = rankMoves({
    cash: num(s.money?.toNumber?.()),
    incomePerSec: num(s.incomePerSecond?.()?.toNumber?.()),
    candidates,
    affinity: s.analystAffinity ?? {},
  });
  return { all, featured: featuredMoves(all, limit) };
}
