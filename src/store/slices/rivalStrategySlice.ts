import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { newRivalStrategy, makeRivalPlan, rivalResponseQuote, RIVAL_MOVES, RIVAL_RESPONSES, type RivalResponse, type RivalStrategyState } from '../../data/rivalStrategies';
import { LIVING_DISTRICTS, districtForProperty, newDistrictState, clampMetric } from '../../data/livingDistricts';
import { RIVAL_CATALOG } from '../../data/rivals';
import type { ActionResult, OperationsReport } from '../../data/empireOperations';
import { toNumberSafe } from '../../lib/num';

export interface RivalStrategySlice {
  rivalStrategy: RivalStrategyState;
  tickRivalStrategies: (now?: number) => void;
  respondRivalStrategy: (planId: number, response: RivalResponse) => ActionResult;
}
export const createRivalStrategySlice: StateCreator<GameState, [], [], RivalStrategySlice> = (set, get) => ({
  rivalStrategy: newRivalStrategy(),
  tickRivalStrategies: (now = Date.now()) => {
    if (!Number.isFinite(now) || now < 0) return;
    const s = get(), r = s.rivalStrategy, plan = r.plan;
    const districts = LIVING_DISTRICTS.filter(d => Object.values(s.ownedProperties).some(p => p.count > 0 && districtForProperty(p.id) === d.id));
    if (plan) {
      if (now < plan.deadlineAt) return;
      // Never stack unattended losses over long absences or punish a sold district.
      const missed = now - plan.deadlineAt > 120_000 || !districts.some(d => d.id === plan.district);
      s.tick();
      const current = get(), district = current.livingDistricts[plan.district] ?? newDistrictState();
      const pressure = Math.min(30, (r.pressure[plan.district] ?? 0) + (missed ? 0 : 3));
      const metric = RIVAL_MOVES[plan.kind].metric;
      const loss = missed ? 0 : 3 + Math.floor(pressure / 10);
      const report: OperationsReport = { id: `rival-${plan.id}`, at: now, title: missed ? 'Rival window closed while away' : 'Rival gained district ground',
        detail: missed ? 'No unattended penalty applied.' : `${metric} -${loss}. Rival pressure ${pressure}/30. Existing lease terms and ownership remain intact.`, amount: 0, success: missed };
      set({ rivalStrategy: { ...r, plan: null, nextAt: now + 15 * 60_000, pressure: { ...r.pressure, [plan.district]: pressure }, reports: [report, ...r.reports].slice(0, 12) },
        livingDistricts: missed ? current.livingDistricts : { ...current.livingDistricts, [plan.district]: { ...district, [metric]: clampMetric(district[metric] - loss) } } });
      return;
    }
    const eligible = districts.filter(d => (r.agreements?.[d.id]?.until ?? 0) <= now);
    if (!eligible.length || r.nextAt > now) return;
    if (!r.nextAt) { set({ rivalStrategy: { ...r, nextAt: now + 120_000 } }); return; }
    const district = eligible[r.sequence % eligible.length].id;
    const planNext = makeRivalPlan(r.sequence, district, toNumberSafe(s.incomePerSecond()), s.engagementCareer.contracts, now, r.agreements?.[district]?.response, s.cityLife.districts[district]?.plan);
    set({ rivalStrategy: { ...r, sequence: planNext.id, plan: planNext } });
  },
  respondRivalStrategy: (planId, response) => {
    const fail = (reason: string): ActionResult => ({ ok: false, reason });
    if (!Object.prototype.hasOwnProperty.call(RIVAL_RESPONSES, response)) return fail('Choose a valid response');
    get().tickRivalStrategies(); get().tick();
    const s = get(), r = s.rivalStrategy, plan = r.plan, now = Date.now();
    if (!plan || plan.id !== planId || plan.deadlineAt <= now) return fail('This rival move is no longer open');
    const quote = rivalResponseQuote(plan, response, { ownedProperties: s.ownedProperties, tenantLeases: s.tenantLeases, contracts: s.engagementCareer.contracts, cityPlan: s.cityLife.districts[plan.district]?.plan }, now);
    if (quote.reason) return fail(quote.reason);
    if (s.money.lt(quote.cost)) return fail('Not enough business cash for this response');
    const leases = { ...s.tenantLeases };
    if (response === 'price') for (const id of quote.leaseIds) leases[id] = { ...leases[id], rent: Math.max(0.8, leases[id].rent - 0.05) };
    for (const id of quote.districtLeaseIds) if (quote.outcome.occupancy) leases[id] = { ...leases[id], occupancy: Math.min(0.98, leases[id].occupancy + quote.outcome.occupancy / 100) };
    const properties = { ...s.ownedProperties };
    if (quote.outcome.condition) for (const id of quote.propertyIds) properties[id] = { ...properties[id], condition: Math.min(100, (properties[id].condition ?? 100) + quote.outcome.condition) };
    const district = s.livingDistricts[plan.district] ?? newDistrictState();
    const pressure = Math.max(0, (r.pressure[plan.district] ?? 0) - quote.outcome.pressure);
    const rival = RIVAL_CATALOG.find(v => v.id === plan.rivalId)!;
    const report: OperationsReport = { id: `rival-${plan.id}`, at: now, title: `${rival.name}: response agreed`,
      detail: `${RIVAL_RESPONSES[response]}. ${quote.outcome.label}. Rival pressure ${pressure}/30.${response === 'price' ? ' Active district rents floored at 0.80x.' : ''} No cash reward.`, amount: -quote.cost, success: true };
    set({ money: s.money.subtract(quote.cost), tenantLeases: leases, ownedProperties: properties,
      livingDistricts: { ...s.livingDistricts, [plan.district]: { ...district, occupancy: clampMetric(district.occupancy + quote.outcome.occupancy),
        demand: clampMetric(district.demand + quote.outcome.demand), reputation: clampMetric(district.reputation + quote.outcome.reputation) } },
      rivalStrategy: { ...r, plan: null, nextAt: now + 15 * 60_000, pressure: { ...r.pressure, [plan.district]: pressure },
        agreements: { ...r.agreements, [plan.district]: { response, startedAt: now, until: now + quote.outcome.minutes * 60_000 } },
        reports: [report, ...r.reports].slice(0, 12) } });
    if (quote.cost) get()._logTx('expense', 'Rival response: ' + rival.name, -quote.cost);
    return { ok: true };
  },
});
