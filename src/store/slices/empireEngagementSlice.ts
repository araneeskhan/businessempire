import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { WORLD_VENUES, type VenueId } from '../../data/worldVenues';
import { PROPERTY_FITOUTS, VENUE_PLANS, venueBookingQuote, fitoutQuote, freshEngagementCareer,
  engagementFleetBusy, supplyOffers, type VenueBooking, type VenuePricing, type VenueSupport,
  type VenueResearch, type FitoutJob, type PropertyFitout, type EngagementCareer, type StoryRelationship } from '../../data/empireEngagement';
import { type ActionResult, type OperationsReport, type StoryKind, freightTransitMs, operationsFee, leaseRenewalCondition } from '../../data/empireOperations';
import { clampMetric, newDistrictState } from '../../data/livingDistricts';
import { FINISHED_GOODS } from '../../data/industry';
import { FLEET_CATALOG, ROUTE_CATALOG } from '../../data/transportation';
import { toNumberSafe } from '../../lib/num';

export interface EmpireEngagementSlice {
  venueBookings: VenueBooking[]; venueDayUses: Partial<Record<VenueId, { day: number; count: number }>>;
  venueResearch: VenueResearch; propertyFitouts: Record<string, PropertyFitout>; fitoutJobs: FitoutJob[];
  engagementReports: OperationsReport[]; engagementCareer: EngagementCareer;
  acceptedSupplyOffers: string[]; storyRelationships: Partial<Record<StoryKind, StoryRelationship>>;
  bookVenue: (venue: VenueId, plan: string, pricing: VenuePricing, support: VenueSupport, sponsor: boolean, fleet: string | null) => ActionResult;
  installPropertyFitout: (propertyId: string, type: PropertyFitout) => ActionResult;
  renewTenantLease: (propertyId: string) => ActionResult;
  respondTenantRequest: (propertyId: string, choice: 'service' | 'concession') => ActionResult;
  acceptSupplyOffer: (offerId: string, fleet: string, insured: boolean) => ActionResult;
  cancelSupplyDelivery: (id: string) => ActionResult;
  tickEmpireEngagement: (now?: number) => void;
}
const fail = (reason: string): ActionResult => ({ ok: false, reason });
const ok: ActionResult = { ok: true };
export const createEmpireEngagementSlice: StateCreator<GameState, [], [], EmpireEngagementSlice> = (set, get) => ({
  venueBookings: [], venueDayUses: {}, venueResearch: { efficiency: 0, housing: 0 }, propertyFitouts: {}, fitoutJobs: [],
  engagementReports: [], engagementCareer: freshEngagementCareer(), acceptedSupplyOffers: [], storyRelationships: {},
  bookVenue: (venue, plan, pricing, support, sponsor, fleet) => {
    const rule = WORLD_VENUES.find(v => v.id === venue);
    if (!rule || !VENUE_PLANS[venue].some(p => p.id === plan) || !['accessible', 'market', 'premium'].includes(pricing)
      || !['standard', 'enhanced'].includes(support) || typeof sponsor !== 'boolean') return fail('Choose valid event terms');
    get().tickEmpireEngagement();
    const s = get(), now = Date.now(), day = Math.floor(now / 86_400_000), usage = s.venueDayUses[venue];
    if (usage && day <= usage.day && usage.count >= 2) return fail('This venue has hosted two activities today');
    if (s.venueBookings.length >= 2 || s.venueBookings.some(b => b.venue === venue)) return fail('A venue or event team is already booked');
    if (venue === 'laboratory' && s.venueResearch[plan as keyof VenueResearch] >= 3) return fail('This research program is complete');
    if (venue === 'laboratory' && (pricing !== 'market' || sponsor || fleet)) return fail('Research uses grant funding only');
    if (venue === 'exchange' && (pricing !== 'market' || sponsor || fleet)) return fail('Investment partnerships use fixed financing terms');
    const vehicle = fleet ? FLEET_CATALOG.find(f => f.id === fleet) : undefined;
    if (fleet && (!vehicle || !s.ownedFleets[fleet]?.count || s.seizedFleets.includes(fleet) || s.fleetUpgradeJobs[fleet]
      || engagementFleetBusy(s, fleet))) return fail('This fleet is unavailable');
    if (fleet && !s.activeRoutes.some(id => { const r = ROUTE_CATALOG.find(r => r.id === id); return r && (r.fleetCategory === vehicle?.category || r.fleetCategory === 'all'); })) return fail('Activate a matching transport route');
    if (fleet && s.fuelReserve < 40) return fail('Event transport needs 40 fuel');
    const quote = venueBookingQuote(venue, plan, s.worldVenues[venue]?.level ?? 0, s.livingDistricts[rule.district],
      toNumberSafe(s.incomePerSecond()), pricing, support, sponsor, !!fleet)!;
    if (s.money.lt(quote.cost)) return fail('Not enough business cash for this commitment');
    const success = Math.random() >= quote.risk;
    const booking: VenueBooking = { id: `booking-${venue}-${now}`, venue, plan, startedAt: now, dueAt: now + quote.duration * 1000,
      cost: quote.cost, revenue: success ? quote.revenue : quote.downside, attendance: quote.attendance,
      satisfaction: success ? quote.satisfaction : Math.max(0, quote.satisfaction - 25), success, pricing, support, sponsor, fleet };
    set({ venueBookings: [...s.venueBookings, booking], money: s.money.subtract(quote.cost), fuelReserve: s.fuelReserve - (fleet ? 40 : 0),
      venueDayUses: { ...s.venueDayUses, [venue]: { day: Math.max(day, usage?.day ?? day), count: (usage && day <= usage.day ? usage.count : 0) + 1 } } });
    get()._logTx('expense', `${rule.name}: ${plan}`, -quote.cost); return ok;
  },
  installPropertyFitout: (propertyId, type) => {
    if (!Object.prototype.hasOwnProperty.call(PROPERTY_FITOUTS, type)) return fail('Unknown fit-out');
    get().tickEmpireEngagement();
    const s = get(), property = s.ownedProperties[propertyId], now = Date.now();
    if (!property?.count) return fail('Acquire this property first');
    if (s.propertyFitouts[propertyId] === type) return fail('This fit-out is already installed');
    if (s.fitoutJobs.length >= 2 || s.fitoutJobs.some(j => j.propertyId === propertyId)
      || s.propertyRefurbishments[propertyId] || s.propertyUpgrades[propertyId] || s.pendingPropertyPurchases[propertyId]) return fail('Finish the current property work first');
    const quote = fitoutQuote(propertyId, type, property);
    if (s.money.lt(quote.cost)) return fail('Not enough cash for the fit-out');
    set({ money: s.money.subtract(quote.cost), fitoutJobs: [...s.fitoutJobs, { propertyId, type, cost: quote.cost, startedAt: now, dueAt: now + quote.seconds * 1000 }] });
    get()._logTx('expense', 'Tenant fit-out', -quote.cost); return ok;
  },
  renewTenantLease: propertyId => {
    get().tick();
    const s = get(), lease = s.tenantLeases[propertyId], now = Date.now(), property = s.ownedProperties[propertyId];
    if (!property?.count || !lease || lease.expiresAt <= now) return fail('There is no active lease to renew');
    if (lease.renewed || lease.expiresAt - now > 10 * 60_000) return fail('Renewal opens in the final ten minutes, once per lease');
    const minimumCondition = leaseRenewalCondition(lease);
    if ((property.condition ?? 100) < minimumCondition || property.carePolicy !== lease.service && property.carePolicy !== 'full_service') return fail(`Meet the service commitment and ${minimumCondition}% condition before renewal`);
    const cost = operationsFee(toNumberSafe(s.incomePerSecond()), 8);
    if (s.money.lt(cost)) return fail('Not enough cash for renewal administration');
    set({ money: s.money.subtract(cost), tenantLeases: { ...s.tenantLeases, [propertyId]: { ...lease, renewed: true, expiresAt: lease.expiresAt + 60 * 60_000 } } });
    get()._logTx('expense', 'Lease renewed at existing terms', -cost); return ok;
  },
  respondTenantRequest: (propertyId, choice) => {
    if (!['service', 'concession'].includes(choice)) return fail('Choose a tenant response');
    get().tick();
    const s = get(), lease = s.tenantLeases[propertyId], now = Date.now();
    if (!s.ownedProperties[propertyId]?.count || !lease || lease.expiresAt <= now || lease.requestResolved
      || now < lease.signedAt + 5 * 60_000) return fail('No open request from these tenants');
    const cost = choice === 'service' ? operationsFee(toNumberSafe(s.incomePerSecond()), 12) : 0;
    if (s.money.lt(cost)) return fail('Not enough cash for the service visit');
    set({ money: s.money.subtract(cost), tenantLeases: { ...s.tenantLeases, [propertyId]: { ...lease, requestResolved: true,
      occupancy: Math.min(0.98, lease.occupancy + (choice === 'service' ? 0.04 : 0.07)), rent: choice === 'concession' ? Math.max(0.8, lease.rent - 0.05) : lease.rent } },
      engagementCareer: { ...s.engagementCareer, requests: s.engagementCareer.requests + 1 },
      engagementReports: [{ id: `tenant-${propertyId}-${lease.signedAt}`, at: now, title: 'Tenant request resolved',
        detail: choice === 'service' ? 'Service visit funded; leased occupancy +4 points, capped at 98%.' : 'Rent reduced by 0.05x; leased occupancy +7 points, capped at 98%.', amount: -cost, success: true }, ...s.engagementReports].slice(0, 30) });
    if (cost) get()._logTx('expense', 'Tenant service visit', -cost); return ok;
  },
  acceptSupplyOffer: (offerId, fleet, insured) => {
    get().tickIndustry(); get().tickEmpireOperations();
    const s = get(), now = Date.now(), offer = supplyOffers(now).find(o => o.id === offerId), vehicle = FLEET_CATALOG.find(f => f.id === fleet);
    if (!offer || s.acceptedSupplyOffers.includes(offerId) || !vehicle || typeof insured !== 'boolean') return fail('This order is no longer available');
    if (!s.ownedFleets[fleet]?.count || s.seizedFleets.includes(fleet) || s.fleetUpgradeJobs[fleet]
      || engagementFleetBusy(s, fleet) || s.deliveryJobs.length >= 3) return fail('Choose an available fleet and dispatch slot');
    if (!s.activeRoutes.some(id => { const r = ROUTE_CATALOG.find(r => r.id === id); return r && (r.fleetCategory === vehicle.category || r.fleetCategory === 'all'); })) return fail('Activate a matching route first');
    if (s.deliveryReputation < offer.minimumReliability) return fail(`This client requires ${offer.minimumReliability}% freight reliability`);
    const duration = freightTransitMs(vehicle.category, s.getMegaProjectBuffs().fleetTransitDiscountPct);
    if (now + duration + 45_000 >= offer.deadline) return fail('Too little time remains to fulfill this order');
    const value = FINISHED_GOODS[offer.good].baseExportValue * offer.qty, fee = Math.ceil(value * (insured ? 0.12 : 0.03));
    const fuel = Math.ceil((50 + offer.qty * 2) * (1 - s.venueResearch.efficiency * 0.05));
    if ((s.warehouseStock[offer.good] ?? 0) < offer.qty) return fail('Produce and retain the required goods first');
    if (s.fuelReserve < fuel || s.money.lt(fee)) return fail('Not enough fuel or cash for the dispatch fees');
    set({ warehouseStock: { ...s.warehouseStock, [offer.good]: s.warehouseStock[offer.good] - offer.qty },
      money: s.money.subtract(fee), fuelReserve: s.fuelReserve - fuel,
      acceptedSupplyOffers: [...s.acceptedSupplyOffers.filter(id => Number(id.split(':')[0]) >= Math.floor(now / 1_800_000) - 1), offerId].slice(-32),
      deliveryJobs: [...s.deliveryJobs, { id: `contract-${offerId}`, good: offer.good, qty: offer.qty, fleet, insured, startedAt: now, dueAt: now + duration,
        decisionAt: now + duration / 2, decisionEndsAt: now + duration / 2 + Math.min(45_000, duration / 2), phase: 'transit',
        disrupted: Math.random() < 0.35 - s.deliveryReputation * 0.002, resolved: false, payout: offer.reward, fuel,
        contract: { offerId, title: offer.title, deadline: offer.deadline, district: offer.district, quotedReward: offer.reward } }] });
    get()._logTx('expense', `${offer.title}: dispatch fees`, -fee); return ok;
  },
  cancelSupplyDelivery: id => {
    const s = get(), now = Date.now(), job = s.deliveryJobs.find(j => j.id === id);
    if (!job?.contract || now >= job.startedAt + 15_000) return fail('Dispatch is locked after the first 15 seconds');
    if (s.getWarehouseTotalItems() + job.qty > s.getWarehouseCapacity()) return fail('Free enough warehouse space for the returning goods');
    // The inventory returns; the dispatch fee and fuel remain spent. The order cannot be accepted again.
    set({ deliveryJobs: s.deliveryJobs.filter(j => j.id !== id), warehouseStock: { ...s.warehouseStock, [job.good]: (s.warehouseStock[job.good] ?? 0) + job.qty },
      engagementReports: [{ id: `cancel-${id}`, at: now, title: 'Supply order cancelled', detail: 'Reserved goods returned. Dispatch fees and fuel were spent; this offer is closed.', amount: 0, success: false }, ...s.engagementReports].slice(0, 30) });
    return ok;
  },
  tickEmpireEngagement: (now = Date.now()) => {
    const initial = get(), due = initial.venueBookings.filter(b => b.dueAt <= now), fitouts = initial.fitoutJobs.filter(j => j.dueAt <= now);
    if (!due.length && !fitouts.length) return;
    // Income and district time settle before the new event outcomes alter their inputs.
    get().tick(); get().tickLivingDistricts(now);
    const s = get(), districts = { ...s.livingDistricts }, research = { ...s.venueResearch }, installed = { ...s.propertyFitouts };
    const reports: OperationsReport[] = [];
    let revenue = 0, satisfied = 0, freightTrust = 0;
    for (const b of due) {
      const rule = WORLD_VENUES.find(v => v.id === b.venue)!;
      const district = districts[rule.district] ?? newDistrictState();
      const ageFactor = Math.exp(-Math.max(0, now - b.dueAt) / (32 * 60_000));
      const boost = b.success ? Math.max(1, Math.round(b.satisfaction / 12)) : 0;
      const updated = { ...district, [rule.metric]: clampMetric(district[rule.metric] + boost * ageFactor) };
      updated.occupancy = clampMetric(updated.occupancy + (b.success ? 4 * ageFactor : 0));
      districts[rule.district] = updated;
      if (b.venue === 'laboratory' && b.success && (b.plan === 'efficiency' || b.plan === 'housing')) research[b.plan] = Math.min(3, research[b.plan] + 1);
      if (b.venue === 'harbor' && b.success) freightTrust += 3;
      revenue += b.revenue; satisfied += Number(b.success && b.satisfaction >= 75);
      reports.push({ id: b.id, at: b.dueAt, title: `${rule.name}: ${b.success ? 'activity complete' : 'setback'}`,
        detail: `${b.attendance}% attendance forecast; ${b.satisfaction}% satisfaction. ${rule.metric} +${boost}; occupancy +${b.success ? 4 : 0}. ${b.venue === 'laboratory' ? b.success ? 'Research advanced one level.' : 'Trial inconclusive; grant spent.' : 'Net result includes the original event budget; transport fuel is separate.'}`,
        amount: b.revenue - b.cost, success: b.success });
    }
    for (const j of fitouts) if (s.ownedProperties[j.propertyId]?.count) {
      installed[j.propertyId] = j.type;
      reports.push({ id: `fitout-${j.propertyId}-${j.startedAt}`, at: j.dueAt, title: `${PROPERTY_FITOUTS[j.type].name} ready`,
        detail: 'Tenant fit-out installed. New leases use the improved occupancy forecast; existing signed terms are unchanged.', amount: -j.cost, success: true });
    }
    set({ venueBookings: s.venueBookings.filter(b => b.dueAt > now), fitoutJobs: s.fitoutJobs.filter(j => j.dueAt > now),
      money: s.money.add(revenue), totalEarned: s.totalEarned.add(revenue), livingDistricts: districts, venueResearch: research, propertyFitouts: installed,
      deliveryReputation: clampMetric(s.deliveryReputation + freightTrust), xp: s.xp + due.filter(b => b.success).length * 15,
      engagementCareer: { ...s.engagementCareer, events: s.engagementCareer.events + due.length,
        satisfiedEvents: s.engagementCareer.satisfiedEvents + satisfied, fitouts: s.engagementCareer.fitouts + fitouts.length },
      engagementReports: [...reports, ...s.engagementReports].slice(0, 30) });
    if (revenue) get()._logTx('income', 'Venue activity receipts', revenue);
  },
});
