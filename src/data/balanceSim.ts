/**
 * Balance harness — plays the REAL property economy (catalogue, per-unit price
 * escalation, milestone multipliers, maintenance) with a greedy best-payback
 * buyer and records when each Empire HQ level becomes affordable: its business
 * requirements, its cash cost, and the cash for its troop requirement (at the
 * cheapest troop's price). Battles, districts and Vale are time/skill gates the
 * harness does not model.
 *
 * It is deliberately conservative: no upgrades, managers, sub-businesses,
 * fleet, crime, stocks, events, ads or prestige — every one of those only makes
 * a real player faster. So the times it reports are an upper bound on ACTIVE
 * play needed, and `balanceSim.test.ts` pins the ladder to pacing bands so a
 * retune that makes the game stall (or trivial) fails the suite.
 *
 * Pure: no store, no clock, no randomness.
 */
import { PROPERTY_CATALOG, getPriceMult, getPropertyBaseNetPerSecond } from './properties';
import { HQ_LEVELS, type HQMetric } from './empireHQ';
import { TROOP_CATALOG } from './troops';

const BUSINESS: readonly HQMetric[] = ['properties', 'propertyTypes', 'netWorth'];
export const SIM_START_CASH = 5_000; // metaSlice's starting money
/** The cheapest combat troop's cash price — what a `troops` requirement costs at minimum. */
export const SIM_TROOP_COST = Math.min(...TROOP_CATALOG.filter(t => t.trainCostMoney > 0).map(t => t.trainCostMoney));

export interface HQPacing { level: number; title: string; reachedAtSec: number | null; }

interface Owned { count: number; nextCost: number; }

export function simulateHQPacing(maxSeconds = 120 * 86_400): HQPacing[] {
  const owned: Record<string, Owned> = {};
  let cash = SIM_START_CASH;
  let invested = 0;
  let t = 0;
  let hq = 1;
  let troops = 0;
  const out: HQPacing[] = HQ_LEVELS.map(l => ({ level: l.level, title: l.title, reachedAtSec: l.level === 1 ? 0 : null }));

  const income = () => PROPERTY_CATALOG.reduce((sum, def) => {
    const o = owned[def.id];
    return o ? sum + getPropertyBaseNetPerSecond(def, { count: o.count, upgradeLevel: 0, hasManager: false }) : sum;
  }, 0);

  const metrics = () => {
    const list = Object.values(owned).filter(o => o.count > 0);
    return { properties: list.reduce((n, o) => n + o.count, 0), propertyTypes: list.length, netWorth: cash + invested };
  };

  const tryHQ = () => {
    while (hq < HQ_LEVELS.length) {
      const next = HQ_LEVELS[hq];
      const m = metrics();
      const ready = next.requirements.filter(r => BUSINESS.includes(r.metric))
        .every(r => (m as Record<string, number>)[r.metric] >= r.target);
      const troopTarget = next.requirements.find(r => r.metric === 'troops')?.target ?? 0;
      const troopSpend = Math.max(0, troopTarget - troops) * SIM_TROOP_COST;
      if (!ready || cash < next.cost + troopSpend) return;
      cash -= next.cost + troopSpend;
      troops = Math.max(troops, troopTarget);
      hq += 1;
      out[hq - 1].reachedAtSec = t;
    }
  };

  // Each step: buy the best income-per-dollar candidate, waiting for it if needed.
  for (let guard = 0; guard < 200_000 && t < maxSeconds && hq < HQ_LEVELS.length; guard++) {
    const rate = income();
    let best: { id: string; cost: number; ratio: number } | null = null;
    PROPERTY_CATALOG.forEach((def, idx) => {
      const o = owned[def.id] ?? { count: 0, nextCost: def.cost };
      const gain = getPropertyBaseNetPerSecond(def, { count: o.count + 1, upgradeLevel: 0, hasManager: false })
        - (o.count ? getPropertyBaseNetPerSecond(def, { count: o.count, upgradeLevel: 0, hasManager: false }) : 0);
      if (gain <= 0) return;
      // Payback including the wait to afford it — the Analyst's time-to-value objective.
      const wait = cash >= o.nextCost ? 0 : rate > 0 ? (o.nextCost - cash) / rate : Infinity;
      const ratio = wait + o.nextCost / gain;
      if (Number.isFinite(ratio) && (!best || ratio < best.ratio)) best = { id: def.id, cost: o.nextCost, ratio };
      void idx;
    });
    // The next HQ cost competes with the best purchase: save for it once its other requirements are met.
    tryHQ();
    if (!best) break;
    const pick = best as { id: string; cost: number };
    if (cash < pick.cost) {
      const dt = Math.ceil((pick.cost - cash) / rate);
      t += dt; cash += rate * dt;
      tryHQ();
      if (cash < pick.cost) continue;
    }
    const def = PROPERTY_CATALOG.find(d => d.id === pick.id)!;
    const o = owned[pick.id] ?? { count: 0, nextCost: def.cost };
    cash -= o.nextCost; invested += o.nextCost;
    const tierIndex = PROPERTY_CATALOG.indexOf(def);
    owned[pick.id] = { count: o.count + 1, nextCost: Math.ceil(o.nextCost * getPriceMult(tierIndex, o.count)) };
    tryHQ();
  }
  return out;
}
