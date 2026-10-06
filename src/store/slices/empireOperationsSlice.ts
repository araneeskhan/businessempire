import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { TENANT_SEGMENTS, leaseOccupancy, operationsFee, freightTransitMs, type TenantSegment, type TenantLease, type LeaseCampaign, type DeliveryJob, type OperationsReport, type StoryArc, type ActionResult } from '../../data/empireOperations';
import { PROPERTY_CATALOG } from '../../data/properties';
import { FLEET_CATALOG, ROUTE_CATALOG } from '../../data/transportation';
import { FINISHED_GOODS, type FinishedGoodId } from '../../data/industry';
import { clampMetric } from '../../data/livingDistricts';
import { track } from '../../lib/analytics';

export interface EmpireOperationsSlice {
  tenantLeases: Record<string, TenantLease>; leaseCampaigns: Record<string, LeaseCampaign>;
  deliveryJobs: DeliveryJob[]; deliveryResults: OperationsReport[]; deliveryReputation: number;
  storyArc: StoryArc | null; storyNextAt: number; storyHistory: OperationsReport[]; lastOperationsAt: number;
  operationsCareer: { leases: number; deliveries: number; failedDeliveries: number; stories: number };
  signTenantLease: (propertyId: string, segment: TenantSegment, rent: number, minutes: number) => ActionResult;
  advertiseTenants: (propertyId: string, segment: TenantSegment) => ActionResult;
  dispatchDelivery: (good: FinishedGoodId, qty: number, fleet: string, insured: boolean) => ActionResult;
  resolveDelivery: (id: string, choice: 'reroute' | 'wait') => ActionResult;
  chooseStory: (id: string, choice: 'transparent' | 'pressure') => ActionResult;
  tickEmpireOperations: (now?: number) => void;
}
const fail = (reason: string): ActionResult => ({ ok: false, reason });
const ok: ActionResult = { ok: true };
const quote = (s: GameState, seconds: number) => operationsFee(s.incomePerSecond().toNumber(), seconds);
const uid = (now: number) => `${now}_${Math.random().toString(36).slice(2, 10)}`;
export const createEmpireOperationsSlice: StateCreator<GameState, [], [], EmpireOperationsSlice> = (set, get) => ({
  tenantLeases: {}, leaseCampaigns: {}, deliveryJobs: [], deliveryResults: [], deliveryReputation: 50,
  storyArc: null, storyNextAt: 0, storyHistory: [], lastOperationsAt: 0,
  operationsCareer: { leases: 0, deliveries: 0, failedDeliveries: 0, stories: 0 },
  signTenantLease: (id, segment, rent, minutes) => {
    const s = get(), now = Date.now(), property = s.ownedProperties[id];
    const rule = TENANT_SEGMENTS.find(x => x.id === segment);
    if (!PROPERTY_CATALOG.some(p => p.id === id) || !property?.count || !rule) return fail('Acquire this property before leasing it');
    if (!Number.isFinite(rent) || rent < 0.85 || rent > 1.3 || ![30, 60, 120].includes(minutes)) return fail('Invalid lease terms');
    if ((s.tenantLeases[id]?.expiresAt ?? 0) > now) return fail('The signed lease is still active');
    if (s.propertyRefurbishments[id]) return fail('Finish refurbishment before signing');
    if ((property.condition ?? 100) < rule.quality) return fail(`This tenant requires ${rule.quality}% condition`);
    const fee = quote(s, 15), campaign = s.leaseCampaigns[id];
    if (s.money.lt(fee)) return fail('Not enough cash for lease administration');
    const reach = campaign?.segment === segment && campaign.expiresAt > now ? campaign.reach : 0;
    s.tick();
    if (get().money.lt(fee)) return fail('Available cash changed while settling income');
    set(st => ({ money: st.money.subtract(fee), tenantLeases: { ...st.tenantLeases, [id]: {
      segment, rent, units: property.count, occupancy: leaseOccupancy(property, segment, rent, reach),
      service: rule.service, signedAt: now, expiresAt: now + minutes * 60_000,
    } }, operationsCareer: { ...st.operationsCareer, leases: st.operationsCareer.leases + 1 } }));
    get()._logTx('expense', 'Lease administration', -fee); track('lease_signed', { segment, rent_band: Math.round(rent * 100) });
    return ok;
  },
  advertiseTenants: (id, segment) => {
    const s = get(), now = Date.now();
    if (!s.ownedProperties[id]?.count || !TENANT_SEGMENTS.some(x => x.id === segment)) return fail('Choose an owned property and audience');
    if ((s.leaseCampaigns[id]?.expiresAt ?? 0) > now) return fail('An audience campaign is already running');
    const fee = quote(s, 20), previous = s.leaseCampaigns[id];
    if (s.money.lt(fee)) return fail('Not enough cash for this campaign');
    const reach = previous?.segment === segment && now - previous.startedAt < 30 * 60_000 ? Math.max(0.25, previous.reach * 0.6) : 1;
    set(st => ({ money: st.money.subtract(fee), leaseCampaigns: { ...st.leaseCampaigns, [id]: { segment, reach, startedAt: now, expiresAt: now + 10 * 60_000 } } }));
    get()._logTx('expense', 'Targeted tenant campaign', -fee); return ok;
  },
  dispatchDelivery: (good, qty, fleet, insured) => {
    get().tickIndustry();
    const s = get(), now = Date.now(), def = FINISHED_GOODS[good], vehicle = FLEET_CATALOG.find(f => f.id === fleet);
    if (!def || !vehicle || !Number.isSafeInteger(qty) || qty < 1 || qty > 1000 || typeof insured !== 'boolean') return fail('Invalid shipment');
    if (!s.ownedFleets[fleet]?.count || s.seizedFleets.includes(fleet)) return fail('This fleet is unavailable');
    if (!s.activeRoutes.some(id => { const r = ROUTE_CATALOG.find(x => x.id === id); return r && (r.fleetCategory === vehicle.category || r.fleetCategory === 'all'); })) return fail('Activate a matching transport route');
    if (s.deliveryJobs.length >= 3 || s.deliveryJobs.some(j => j.fleet === fleet) || s.controlConvoys.some(c => c.fleetId === fleet)) return fail('No dispatch slot available for this fleet');
    if ((s.warehouseStock[good] ?? 0) < qty) return fail('Insufficient finished goods in the warehouse');
    const fuel = 50 + qty * 2, value = def.baseExportValue * qty, fee = Math.ceil(value * (insured ? 0.12 : 0.03));
    if (s.fuelReserve < fuel) return fail('Refuel before dispatch');
    if (s.money.lt(fee)) return fail('Not enough cash for freight fees');
    const duration = freightTransitMs(vehicle.category, s.getMegaProjectBuffs().fleetTransitDiscountPct);
    const job: DeliveryJob = { id: uid(now), good, qty, fleet, insured, startedAt: now, dueAt: now + duration,
      decisionAt: now + duration / 2, decisionEndsAt: now + duration / 2 + Math.min(45_000, duration / 2),
      phase: 'transit', disrupted: Math.random() < 0.35 - s.deliveryReputation * 0.002, resolved: false,
      payout: Math.floor(value * 1.35), fuel };
    set(st => ({ warehouseStock: { ...st.warehouseStock, [good]: st.warehouseStock[good] - qty },
      money: st.money.subtract(fee), fuelReserve: st.fuelReserve - fuel, deliveryJobs: [...st.deliveryJobs, job] }));
    get()._logTx('expense', 'Shipment fees', -fee); track('delivery_dispatched', { insured, category: vehicle.category }); return ok;
  },
  resolveDelivery: (id, choice) => {
    const s = get(), now = Date.now(), job = s.deliveryJobs.find(j => j.id === id);
    if (!job || job.phase !== 'disrupted' || job.resolved || job.decisionEndsAt <= now || !['reroute', 'wait'].includes(choice)) return fail('This dispatch decision is no longer open');
    const cost = choice === 'reroute' ? Math.ceil(job.payout * 0.08) : 0;
    if (s.money.lt(cost)) return fail('Not enough cash to reroute');
    set(st => ({ money: st.money.subtract(cost), deliveryJobs: st.deliveryJobs.map(j => j.id === id ? {
      ...j, resolved: true, phase: 'transit', dueAt: j.dueAt + (choice === 'wait' ? 45_000 : 0),
    } : j) }));
    if (cost) get()._logTx('expense', 'Shipment reroute', -cost); return ok;
  },
  chooseStory: (id, choice) => {
    const s = get(), now = Date.now(), arc = s.storyArc;
    if (!arc || arc.id !== id || arc.dueAt <= now || !['transparent', 'pressure'].includes(choice)) return fail('This chapter is no longer open');
    const cost = Math.ceil(arc.quote * (choice === 'transparent' ? 1 : 0.4));
    if (s.money.lt(cost)) return fail('Not enough cash for this response');
    if (arc.stage === 0) {
      set(st => ({ money: st.money.subtract(cost), storyArc: { ...arc, stage: 1, choice, dueAt: now + 10 * 60_000 } }));
    } else {
      const transparent = choice === 'transparent', consistent = arc.choice === choice;
      const report: OperationsReport = { id: arc.id, at: now, title: transparent ? 'Agreement rebuilt' : 'Hard-line settlement',
        detail: transparent ? `Trust improved${consistent ? '; your consistent response strengthened the outcome' : ''}.` : 'Costs reduced, but the evidence trail and community tension remain.',
        amount: -cost - Math.ceil(arc.quote * (arc.choice === 'transparent' ? 1 : 0.4)), success: transparent };
      set(st => ({ money: st.money.subtract(cost), storyArc: null, storyNextAt: now + 8 * 60_000,
        reputation: clampMetric(st.reputation + (transparent ? consistent ? 4 : 2 : -3)),
        govTrust: clampMetric(st.govTrust + (transparent ? 3 : -2)),
        deliveryReputation: clampMetric(st.deliveryReputation + (arc.kind === 'supplier' ? transparent ? 5 : -5 : 0)),
        livingDistricts: Object.fromEntries(Object.entries(st.livingDistricts).map(([district, value]) => [district,
          arc.kind === 'tenant' && value ? { ...value, morale: clampMetric(value.morale + (transparent ? 6 : -6)) } : value])),
        storyHistory: [report, ...st.storyHistory].slice(0, 30), operationsCareer: { ...st.operationsCareer, stories: st.operationsCareer.stories + 1 } }));
      if (!transparent && ['smuggling', 'litigation'].includes(arc.kind)) get().recordCaseExposure(15);
      track('story_resolved', { kind: arc.kind, choice, consistent });
    }
    get()._logTx('expense', 'Story response', -cost); return ok;
  },
  tickEmpireOperations: (now = Date.now()) => {
    const s = get();
    if (now - s.lastOperationsAt < 5_000) return;
    if (!s.deliveryJobs.length && !Object.values(s.tenantLeases).some(l => l.expiresAt <= now)
      && (!s.storyArc || s.storyArc.dueAt > now) && s.storyNextAt > now) return;
    let payout = 0, failures = 0;
    const reports: OperationsReport[] = [], jobs: DeliveryJob[] = [];
    for (const original of s.deliveryJobs) {
      let job = original;
      if (job.disrupted && !job.resolved && now >= job.decisionAt) {
        if (now < job.decisionEndsAt && job.phase !== 'disrupted') job = { ...job, phase: 'disrupted' };
        else if (now >= job.decisionEndsAt) job = { ...job, resolved: true, phase: 'transit', payout: Math.floor(job.payout * (job.insured ? 1 : 0.8)) };
      }
      if (job.dueAt <= now && job.phase !== 'disrupted') {
        payout += job.payout;
        const damaged = job.disrupted && job.resolved && !job.insured && job.payout < FINISHED_GOODS[job.good as FinishedGoodId]?.baseExportValue * job.qty * 1.34;
        failures += Number(damaged);
        reports.push({ id: job.id, at: job.dueAt, title: damaged ? 'Shipment delivered with losses' : 'Shipment delivered',
          detail: `${job.qty} ${FINISHED_GOODS[job.good as FinishedGoodId]?.name ?? job.good}; ${job.fuel} fuel consumed.`, amount: job.payout, success: !damaged });
      } else jobs.push(job);
    }
    const leases = { ...s.tenantLeases };
    for (const [id, lease] of Object.entries(leases)) if (lease.expiresAt <= now || !s.ownedProperties[id]?.count) delete leases[id];
    let arc = s.storyArc, next = s.storyNextAt;
    const history = [...s.storyHistory];
    if (arc && arc.dueAt <= now) {
      history.unshift({ id: arc.id, at: now, title: 'Negotiation window closed', detail: 'No agreement was signed. Earlier response costs remain spent; no expiry fee applied.',
        amount: arc.stage === 1 ? -Math.ceil(arc.quote * (arc.choice === 'transparent' ? 1 : 0.4)) : 0, success: false });
      arc = null; next = now + 8 * 60_000;
    }
    if (!arc && next <= now) {
      const lastStoryAt = s.storyHistory.reduce((latest, report) => Math.max(latest, report.at), 0);
      const recentFailure = [...reports, ...s.deliveryResults].some(r => !r.success && r.at > lastStoryAt && now - r.at < 30 * 60_000);
      const kind = s.activeLegalCase ? 'litigation' : s.caseExposure >= 30 || s.heat >= 30 ? 'smuggling'
        : recentFailure ? 'supplier' : Object.keys(leases).length ? 'tenant' : null;
      if (kind) arc = { id: uid(now), kind, stage: 0, choice: null, openedAt: now, dueAt: now + 10 * 60_000, quote: quote(s, 30) };
      else next = now + 60_000;
    }
    const leasesChanged = Object.keys(leases).length !== Object.keys(s.tenantLeases).length;
    const jobsChanged = jobs.length !== s.deliveryJobs.length || jobs.some((job, i) => job !== s.deliveryJobs[i]);
    if (!leasesChanged && !jobsChanged && arc === s.storyArc && next === s.storyNextAt && !reports.length && history.length === s.storyHistory.length) return;
    set(st => ({ tenantLeases: leasesChanged ? leases : st.tenantLeases, deliveryJobs: jobsChanged ? jobs : st.deliveryJobs,
      deliveryResults: reports.length ? [...reports, ...st.deliveryResults].slice(0, 30) : st.deliveryResults,
      money: payout ? st.money.add(payout) : st.money, totalEarned: payout ? st.totalEarned.add(payout) : st.totalEarned, totalTransportEarned: st.totalTransportEarned + payout,
      deliveryReputation: clampMetric(st.deliveryReputation + reports.length * 2 - failures * 5),
      operationsCareer: reports.length ? { ...st.operationsCareer, deliveries: st.operationsCareer.deliveries + reports.length, failedDeliveries: st.operationsCareer.failedDeliveries + failures } : st.operationsCareer,
      storyArc: arc, storyNextAt: next, storyHistory: history.length !== st.storyHistory.length ? history.slice(0, 30) : st.storyHistory, lastOperationsAt: now }));
    if (payout) get()._logTx('income', 'Delivered freight contracts', payout);
  },
});
