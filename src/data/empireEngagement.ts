import { FINISHED_GOODS, INDUSTRY_FACILITIES, RAW_MATERIALS, type FinishedGoodId } from './industry';
import { FLEET_CATALOG } from './transportation';
import { PROPERTY_CATALOG, type OwnedProperty } from './properties';
import { type DistrictId, type DistrictState } from './livingDistricts';
import { type TenantSegment, type OperationsReport, type StoryKind } from './empireOperations';
import { WORLD_VENUES, type VenueId } from './worldVenues';

export const VENUE_PLANS = {
  stadium: [
    { id: 'community', name: 'Community cup', detail: 'Accessible tickets, strong local turnout', duration: 180, risk: 0.08, returnRate: 1.12 },
    { id: 'championship', name: 'Championship night', detail: 'Larger gate, more demanding supporters', duration: 300, risk: 0.24, returnRate: 1.42 },
  ],
  harbor: [
    { id: 'waterfront', name: 'Waterfront market', detail: 'Local traders and residential demand', duration: 180, risk: 0.08, returnRate: 1.12 },
    { id: 'tradefair', name: 'Export trade fair', detail: 'Commercial partners and freight reputation', duration: 300, risk: 0.20, returnRate: 1.34 },
  ],
  laboratory: [
    { id: 'efficiency', name: 'Efficient logistics', detail: 'Successful trials reduce freight fuel by 5%, up to 15%', duration: 240, risk: 0.12, returnRate: 0 },
    { id: 'housing', name: 'Healthy buildings', detail: 'Successful trials improve new lease occupancy, up to 6 points', duration: 240, risk: 0.12, returnRate: 0 },
  ],
  exchange: [
    { id: 'bonds', name: 'Municipal financing', detail: 'Fund a conservative district partnership', duration: 240, risk: 0.06, returnRate: 1.08 },
    { id: 'venture', name: 'Venture pitch', detail: 'Higher return with a disclosed capital-loss risk', duration: 300, risk: 0.30, returnRate: 1.55 },
  ],
} as const;
export type VenuePricing = 'accessible' | 'market' | 'premium';
export type VenueSupport = 'standard' | 'enhanced';
export interface VenueBooking {
  id: string; venue: VenueId; plan: string; startedAt: number; dueAt: number; cost: number;
  revenue: number; attendance: number; satisfaction: number; success: boolean;
  pricing: VenuePricing; support: VenueSupport; sponsor: boolean; fleet: string | null;
}
export interface VenueResearch { efficiency: number; housing: number; }
export interface EngagementCareer { events: number; satisfiedEvents: number; contracts: number; fitouts: number; requests: number; }
export const freshEngagementCareer = (): EngagementCareer => ({ events: 0, satisfiedEvents: 0, contracts: 0, fitouts: 0, requests: 0 });
export function venueBookingQuote(venue: VenueId, planId: string, level: number, district: DistrictState | undefined,
  income: number, pricing: VenuePricing, support: VenueSupport, sponsor: boolean, transport: boolean) {
  const plan = VENUE_PLANS[venue].find(p => p.id === planId);
  if (!plan) return null;
  const demand = district?.demand ?? 60, morale = district?.morale ?? 65;
  const cost = Math.ceil(Math.min(1e14, Math.max(800, Number.isFinite(income) ? income * 45 : 1e14)
    * (1 + level * 0.25) * (support === 'enhanced' ? 1.2 : 1)));
  const attendance = Math.min(100, Math.max(25, 45 + demand * 0.4 + level * 4
    + (pricing === 'accessible' ? 15 : pricing === 'premium' ? -18 : 0) + (transport ? 10 : 0)));
  const satisfaction = Math.min(100, Math.max(0, morale * 0.4 + 35 + (support === 'enhanced' ? 20 : 0)
    + (pricing === 'accessible' ? 10 : pricing === 'premium' ? -12 : 0) - (sponsor ? 6 : 0)));
  const risk = Math.max(0.02, plan.risk - (support === 'enhanced' ? 0.06 : 0) - level * 0.01);
  const revenue = venue === 'laboratory' ? 0 : Math.floor(cost / (support === 'enhanced' ? 1.2 : 1)
    * plan.returnRate * attendance / 80 * (pricing === 'premium' ? 1.25 : pricing === 'accessible' ? 0.85 : 1) + (sponsor ? cost * 0.15 : 0));
  // A failed commercial event returns part of the committed capital; research is a spent grant.
  const downside = venue === 'laboratory' ? 0 : Math.floor(cost * (venue === 'exchange' ? 0.65 : 0.45));
  return { cost, revenue, downside, attendance: Math.round(attendance), satisfaction: Math.round(satisfaction), risk, duration: plan.duration };
}

export const PROPERTY_FITOUTS = {
  accessibility: { name: 'Accessible spaces', detail: '+8 occupancy points for residents and students; +3 for other tenants', seconds: 30 },
  efficiency: { name: 'Efficient utilities', detail: '+4 occupancy points for every tenant segment', seconds: 40 },
  premium: { name: 'Premium interiors', detail: '+8 occupancy points for corporate tenants and retailers; +2 for others', seconds: 60 },
} as const;
export type PropertyFitout = keyof typeof PROPERTY_FITOUTS;
export interface FitoutJob { propertyId: string; type: PropertyFitout; startedAt: number; dueAt: number; cost: number; }
export function fitoutOccupancy(type: PropertyFitout | undefined, segment: TenantSegment, research = 0) {
  const points = type === 'accessibility' ? segment === 'families' || segment === 'students' ? 8 : 3
    : type === 'efficiency' ? 4 : type === 'premium' ? ['corporate', 'retail'].includes(segment) ? 8 : 2 : 0;
  return (points + Math.min(3, research) * 2) / 100;
}
export function fitoutQuote(id: string, type: PropertyFitout, property: OwnedProperty) {
  const def = PROPERTY_CATALOG.find(p => p.id === id);
  return { cost: Math.ceil(Math.min(1e14, Math.max(500, (def?.cost ?? 1000) * Math.max(1, property.count) * 0.08))),
    seconds: PROPERTY_FITOUTS[type].seconds + Math.min(60, property.upgradeLevel * 3) };
}

export interface SupplyOffer { id: string; title: string; good: FinishedGoodId; qty: number; deadline: number;
  reward: number; minimumReliability: number; district: DistrictId; }
const ORDER_TYPES = [
  { title: 'Stadium structural works', good: 'steel', qty: 12, district: 'leisure_coast', premium: 1.65, minimumReliability: 0 },
  { title: 'Campus hardware order', good: 'microchips', qty: 6, district: 'innovation_belt', premium: 1.75, minimumReliability: 70 },
  { title: 'Waterfront fuel reserve', good: 'refined_fuel', qty: 10, district: 'civic_quarter', premium: 1.6, minimumReliability: 0 },
  { title: 'District health partnership', good: 'pharmaceuticals', qty: 5, district: 'financial_hub', premium: 1.8, minimumReliability: 75 },
] as const;
export function supplyOffers(now: number): SupplyOffer[] {
  const round = Math.floor(now / 1_800_000);
  return ORDER_TYPES.map((rule, i) => ({ ...rule, id: `${round}:${i}`, qty: rule.qty + (round + i) % 3,
    deadline: (round + 1) * 1_800_000, reward: Math.floor(FINISHED_GOODS[rule.good].baseExportValue * (rule.qty + (round + i) % 3) * rule.premium) }));
}
export function productionCost(good: FinishedGoodId, quantity: number) {
  const facility = Object.values(INDUSTRY_FACILITIES).find(f => f.outputGood === good);
  return facility ? Math.ceil(quantity / facility.outputQtyPerTick * facility.inputQtyPerTick * RAW_MATERIALS[facility.inputMaterial].costPerUnit) : 0;
}
export interface ContractTerms { offerId: string; title: string; deadline: number; district: DistrictId; quotedReward: number; }
export interface StoryRelationship { trust: number; resolutions: number; memory: string[]; }
export const STORY_CONTACTS: Record<StoryKind, string> = { supplier: 'Mara Chen / Freight Council', tenant: 'Alex Rivera / Resident Committee',
  smuggling: 'Sam Reed / Customs Liaison', litigation: 'Jordan Ellis / Procurement Counsel' };
export const newRelationship = (): StoryRelationship => ({ trust: 50, resolutions: 0, memory: [] });
export function engagementFleetBusy(state: { venueBookings: VenueBooking[]; deliveryJobs: { fleet: string }[]; controlConvoys: { fleetId: string }[] }, fleet: string) {
  return state.venueBookings.some(b => b.fleet === fleet) || state.deliveryJobs.some(j => j.fleet === fleet) || state.controlConvoys.some(c => c.fleetId === fleet);
}

export function normalizeEngagement(raw: Record<string, unknown>): Record<string, unknown> {
  const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const number = (v: unknown, max = 1e15): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
  const integer = (v: unknown, max = 1e12): v is number => number(v, max) && Number.isSafeInteger(v);
  const venueIds = WORLD_VENUES.map(v => v.id as string), propertyIds = new Set(PROPERTY_CATALOG.map(p => p.id));
  const bookings = Array.isArray(raw.venueBookings) ? raw.venueBookings.filter((v): v is VenueBooking => object(v)
    && typeof v.id === 'string' && venueIds.includes(String(v.venue))
    && VENUE_PLANS[v.venue as VenueId].some(p => p.id === v.plan)
    && number(v.startedAt) && number(v.dueAt) && v.dueAt > v.startedAt && v.dueAt - v.startedAt <= 600_000
    && number(v.cost, 1e14) && number(v.revenue, 3e14) && number(v.attendance, 100) && number(v.satisfaction, 100)
    && typeof v.success === 'boolean' && typeof v.sponsor === 'boolean'
    && ['accessible', 'market', 'premium'].includes(String(v.pricing)) && ['standard', 'enhanced'].includes(String(v.support))
    && (v.fleet === null || FLEET_CATALOG.some(f => f.id === v.fleet))) : [];
  const assigned = new Set<string>(), venues = new Set<string>();
  const venueBookings = bookings.filter(b => {
    if (venues.has(b.venue) || b.fleet && assigned.has(b.fleet)) return false;
    venues.add(b.venue); if (b.fleet) assigned.add(b.fleet); return true;
  }).slice(0, 2);
  const fitouts: Record<string, PropertyFitout> = {};
  if (object(raw.propertyFitouts)) for (const [id, value] of Object.entries(raw.propertyFitouts)) {
    if (propertyIds.has(id) && Object.prototype.hasOwnProperty.call(PROPERTY_FITOUTS, String(value))) fitouts[id] = value as PropertyFitout;
  }
  const fitoutJobs: FitoutJob[] = [];
  if (Array.isArray(raw.fitoutJobs)) for (const j of raw.fitoutJobs) {
    if (object(j) && typeof j.propertyId === 'string' && propertyIds.has(j.propertyId) && Object.prototype.hasOwnProperty.call(PROPERTY_FITOUTS, String(j.type))
      && number(j.startedAt) && number(j.dueAt) && j.dueAt > j.startedAt && j.dueAt - j.startedAt <= 120_000 && number(j.cost, 1e14)
      && !fitoutJobs.some(x => x.propertyId === j.propertyId) && fitoutJobs.length < 2) fitoutJobs.push(j as unknown as FitoutJob);
  }
  const relationships: Partial<Record<StoryKind, StoryRelationship>> = {};
  if (object(raw.storyRelationships)) for (const kind of Object.keys(STORY_CONTACTS) as StoryKind[]) {
    const value = raw.storyRelationships[kind];
    if (object(value) && number(value.trust, 100) && integer(value.resolutions)) relationships[kind] = { trust: value.trust,
      resolutions: value.resolutions, memory: Array.isArray(value.memory) ? value.memory.filter((m): m is string => typeof m === 'string').slice(0, 6).map(m => m.slice(0, 160)) : [] };
  }
  const reports = Array.isArray(raw.engagementReports) ? raw.engagementReports.filter((r): r is OperationsReport => object(r)
    && typeof r.id === 'string' && typeof r.title === 'string' && typeof r.detail === 'string' && number(r.at)
    && typeof r.amount === 'number' && Number.isFinite(r.amount) && typeof r.success === 'boolean').slice(0, 30)
    .map(r => ({ ...r, title: r.title.slice(0, 100), detail: r.detail.slice(0, 400) })) : [];
  const research = object(raw.venueResearch) ? raw.venueResearch : {};
  const dayUses: Partial<Record<VenueId, { day: number; count: number }>> = {};
  if (object(raw.venueDayUses)) for (const venue of venueIds) { const v = raw.venueDayUses[venue];
    if (object(v) && integer(v.day) && integer(v.count, 2)) dayUses[venue as VenueId] = { day: v.day, count: v.count };
  }
  const career = object(raw.engagementCareer) ? raw.engagementCareer : {};
  return { venueBookings, venueDayUses: dayUses, propertyFitouts: fitouts, fitoutJobs, engagementReports: reports, storyRelationships: relationships,
    venueResearch: { efficiency: integer(research.efficiency, 3) ? research.efficiency : 0, housing: integer(research.housing, 3) ? research.housing : 0 },
    engagementCareer: Object.fromEntries(Object.keys(freshEngagementCareer()).map(k => [k, integer(career[k]) ? career[k] : 0])),
    acceptedSupplyOffers: Array.isArray(raw.acceptedSupplyOffers) ? [...new Set(raw.acceptedSupplyOffers.filter((id): id is string => typeof id === 'string' && /^\d+:\d$/.test(id)))].slice(-32) : [] };
}
