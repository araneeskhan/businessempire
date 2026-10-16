import { RIVAL_CATALOG } from './rivals';
import { districtForProperty, LIVING_DISTRICTS, type DistrictId } from './livingDistricts';
import { operationsFee, type TenantLease, type OperationsReport } from './empireOperations';
import type { OwnedProperty } from './properties';
import type { CityPlanId } from './cityLife';

export type RivalMove = 'tenants' | 'contracts' | 'expansion';
export type RivalResponse = 'service' | 'specialize' | 'price' | 'negotiate' | 'deliver';
export interface RivalPlan { id: number; rivalId: string; district: DistrictId; kind: RivalMove; openedAt: number; deadlineAt: number; contractsAtStart: number; budget: number; }
export interface RivalAgreement { response: RivalResponse; startedAt: number; until: number; }
export interface RivalStrategyState { plan: RivalPlan | null; nextAt: number; sequence: number; pressure: Partial<Record<DistrictId, number>>; reports: OperationsReport[];
  agreements?: Partial<Record<DistrictId, RivalAgreement>>; }
export const newRivalStrategy = (): RivalStrategyState => ({ plan: null, nextAt: 0, sequence: 0, pressure: {}, reports: [], agreements: {} });
export const RIVAL_MOVES: Record<RivalMove, { name: string; detail: string; metric: 'occupancy' | 'demand' | 'reputation' }> = {
  tenants: { name: 'Tenant recruitment drive', detail: 'A competitor is courting tenants in this district with introductory rents.', metric: 'occupancy' },
  contracts: { name: 'Preferred supplier bid', detail: 'A competitor is bidding for district supplier standing. A completed supply contract can defend your record.', metric: 'reputation' },
  expansion: { name: 'District expansion', detail: 'A competitor is preparing a new local branch. Differentiate your properties or agree shared access.', metric: 'demand' },
};
export const RIVAL_RESPONSES: Record<RivalResponse, string> = { service: 'Fund service guarantee', specialize: 'Defend your specialty', price: 'Compete on rent', negotiate: 'Negotiate shared access', deliver: 'Present completed contract' };
export const RIVAL_OUTCOMES: Record<RivalResponse, { minutes: number; pressure: number; occupancy: number; demand: number; reputation: number; condition: number; label: string }> = {
  service: { minutes: 30, pressure: 3, occupancy: 3, demand: 0, reputation: 1, condition: 8, label: 'Condition +8 / occupancy +3 / 30m protection' },
  specialize: { minutes: 45, pressure: 4, occupancy: 0, demand: 4, reputation: 2, condition: 0, label: 'Demand +4 / reputation +2 / 45m protection' },
  price: { minutes: 15, pressure: 2, occupancy: 7, demand: 0, reputation: 0, condition: 0, label: 'Occupancy +7 / rent -0.05x / 15m protection' },
  negotiate: { minutes: 30, pressure: 1, occupancy: 0, demand: 0, reputation: 0, condition: 0, label: 'Shared-access agreement / 30m protection' },
  deliver: { minutes: 40, pressure: 5, occupancy: 0, demand: 0, reputation: 4, condition: 0, label: 'Reputation +4 / pressure -5 / 40m protection' },
};
export interface RivalPortfolio { ownedProperties: Record<string, OwnedProperty>; tenantLeases: Record<string, TenantLease>; contracts: number; cityPlan?: CityPlanId | null; }
export function rivalResponseQuote(plan: RivalPlan, response: RivalResponse, portfolio: RivalPortfolio, now: number) {
  const properties = Object.values(portfolio.ownedProperties).filter(p => p.count > 0 && districtForProperty(p.id) === plan.district);
  const leases = Object.entries(portfolio.tenantLeases).filter(([id, l]) => properties.some(p => p.id === id) && l.signedAt <= now && l.expiresAt > now);
  let reason: string | null = !properties.length ? 'No acquired properties remain in this district' : null;
  if (response === 'service' && (plan.kind === 'contracts' || !properties.every(p => (p.condition ?? 100) >= 70 && p.carePolicy && p.carePolicy !== 'reactive'))) reason = plan.kind === 'contracts' ? 'Supplier bids require delivery evidence or negotiation' : 'All district properties need 70% condition and preventive or full-service care';
  if (response === 'specialize' && (plan.kind === 'contracts' || !portfolio.cityPlan && !leases.some(([, l]) => l.specialization && l.specialization !== 'standard'))) reason = 'Requires a completed masterplan or an active specialized lease in this district';
  if (response === 'price' && (plan.kind !== 'tenants' || !leases.some(([, l]) => l.rent > 0.8))) reason = 'Requires a tenant campaign and an active lease above minimum rent';
  if (response === 'deliver' && (plan.kind !== 'contracts' || portfolio.contracts <= plan.contractsAtStart)) reason = 'Complete a supply contract after this rival bid opened';
  return { cost: response === 'negotiate' ? plan.budget : response === 'service' ? Math.ceil(plan.budget * 0.6) : 0,
    reason, leaseIds: leases.filter(([, l]) => l.rent > 0.8).map(([id]) => id),
    districtLeaseIds: leases.map(([id]) => id), propertyIds: properties.map(p => p.id), outcome: RIVAL_OUTCOMES[response] };
}
export function makeRivalPlan(sequence: number, district: DistrictId, income: number, contracts: number, now: number, previousResponse?: RivalResponse, cityPlan?: CityPlanId | null): RivalPlan {
  const rival = RIVAL_CATALOG[sequence % RIVAL_CATALOG.length];
  const kind: RivalMove = previousResponse === 'specialize' || previousResponse === 'service' ? 'contracts'
    : previousResponse === 'deliver' || previousResponse === 'price' ? 'expansion'
      : cityPlan === 'logistics' || cityPlan === 'innovation' ? 'contracts' : cityPlan === 'culture' || cityPlan === 'shadow' ? 'expansion'
        : cityPlan === 'community' ? 'tenants' : rival.personality === 'aggressive' ? 'expansion' : rival.personality === 'opportunist' ? 'contracts' : 'tenants';
  return { id: sequence + 1, rivalId: rival.id, district, kind, openedAt: now, deadlineAt: now + 8 * 60_000, contractsAtStart: contracts, budget: operationsFee(income, 25) };
}
export function normalizeRivalStrategy(raw: unknown): RivalStrategyState {
  const fresh = newRivalStrategy();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fresh;
  const r = raw as Record<string, unknown>;
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e15;
  fresh.nextAt = finite(r.nextAt) ? r.nextAt : 0;
  fresh.sequence = finite(r.sequence) && Number.isSafeInteger(r.sequence) ? r.sequence : 0;
  const p = r.plan as RivalPlan | null;
  if (p && RIVAL_CATALOG.some(r => r.id === p.rivalId) && LIVING_DISTRICTS.some(d => d.id === p.district)
    && ['tenants', 'contracts', 'expansion'].includes(p.kind) && [p.id, p.openedAt, p.deadlineAt, p.contractsAtStart, p.budget].every(finite)
    && Number.isSafeInteger(p.id) && p.id === fresh.sequence && p.deadlineAt > p.openedAt && p.deadlineAt - p.openedAt <= 480_000)
    fresh.plan = { id: p.id, rivalId: p.rivalId, district: p.district, kind: p.kind, openedAt: p.openedAt, deadlineAt: p.deadlineAt, contractsAtStart: p.contractsAtStart, budget: p.budget };
  if (r.pressure && typeof r.pressure === 'object') for (const d of LIVING_DISTRICTS) {
    const value = (r.pressure as Record<string, unknown>)[d.id];
    if (finite(value)) fresh.pressure[d.id] = Math.min(30, value);
  }
  if (r.agreements && typeof r.agreements === 'object') for (const district of LIVING_DISTRICTS) {
    const agreement = (r.agreements as Record<string, RivalAgreement>)[district.id];
    if (agreement && Object.prototype.hasOwnProperty.call(RIVAL_OUTCOMES, agreement.response) && finite(agreement.startedAt)
      && finite(agreement.until) && agreement.until > agreement.startedAt && agreement.until - agreement.startedAt <= 60 * 60_000) {
      fresh.agreements![district.id] = { response: agreement.response, startedAt: agreement.startedAt, until: agreement.until };
    }
  }
  if (Array.isArray(r.reports)) fresh.reports = r.reports.filter(v => v && typeof v.id === 'string' && typeof v.title === 'string'
    && typeof v.detail === 'string' && finite(v.at) && typeof v.success === 'boolean' && Number.isFinite(v.amount)).slice(0, 12);
  return fresh;
}
