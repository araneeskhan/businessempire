import { FINISHED_GOODS } from './industry';
import { FLEET_CATALOG } from './transportation';
import { PROPERTY_CATALOG, type OwnedProperty } from './properties';

export type ActionResult = { ok: true } | { ok: false; reason: string };
export const operationsFee = (incomePerSecond: number, seconds: number) => Math.ceil(Math.min(1e15, Math.max(100, incomePerSecond * seconds)));
export type TenantSegment = 'families' | 'startups' | 'retail' | 'corporate';
export const TENANT_SEGMENTS = [
  { id: 'families', name: 'Residents', quality: 45, sensitivity: 0.9, service: 'preventive' },
  { id: 'startups', name: 'Startups', quality: 60, sensitivity: 1.1, service: 'preventive' },
  { id: 'retail', name: 'Retailers', quality: 65, sensitivity: 1.2, service: 'full_service' },
  { id: 'corporate', name: 'Corporate', quality: 80, sensitivity: 1.5, service: 'full_service' },
] as const;
export interface TenantLease {
  segment: TenantSegment; rent: number; units: number; occupancy: number;
  signedAt: number; expiresAt: number; service: 'preventive' | 'full_service';
}
export interface LeaseCampaign { segment: TenantSegment; startedAt: number; expiresAt: number; reach: number; }
export interface DeliveryJob {
  id: string; good: string; qty: number; fleet: string; startedAt: number; dueAt: number;
  decisionAt: number; decisionEndsAt: number; phase: 'transit' | 'disrupted';
  payout: number; insured: boolean; disrupted: boolean; resolved: boolean; fuel: number;
}
export interface OperationsReport { id: string; at: number; title: string; detail: string; amount: number; success: boolean; }
export type StoryKind = 'supplier' | 'tenant' | 'smuggling' | 'litigation';
export interface StoryArc { id: string; kind: StoryKind; stage: 0 | 1; choice: 'transparent' | 'pressure' | null; openedAt: number; dueAt: number; quote: number; }

export function freightTransitMs(category?: string, projectDiscount = 0) {
  const base = category === 'air' ? 90_000 : category === 'sea' ? 180_000 : 120_000;
  const discount = Number.isFinite(projectDiscount) ? Math.max(0, Math.min(0.75, projectDiscount)) : 0;
  return Math.round(base * (1 - discount));
}
export const STORY_CATALOG: Record<StoryKind, { name: string; chapters: readonly [string, string]; options: readonly [string, string] }> = {
  supplier: { name: 'The broken supply agreement', chapters: ['Your delivery partner disputes a damaged shipment.', 'The partner offers a revised contract. Your earlier response shapes the terms.'], options: ['Independent inspection', 'Enforce the penalty'] },
  tenant: { name: 'The district petition', chapters: ['Tenants ask for a funded service guarantee before renewing.', 'A resident committee reviews your response and proposes a settlement.'], options: ['Fund the service plan', 'Hold the rent line'] },
  smuggling: { name: 'The intercepted manifest', chapters: ['A cargo record links your network to an unofficial shipment.', 'Investigators request cooperation. Concealing the record increases exposure.'], options: ['Disclose the records', 'Protect the network'] },
  litigation: { name: 'The procurement dispute', chapters: ['A supplier alleges that your empire broke its purchasing agreement.', 'Counsel has prepared a response based on the record you supplied.'], options: ['Commission an audit', 'Challenge the claim'] },
};

export function leaseOccupancy(property: OwnedProperty, segment: TenantSegment, rent: number, reach = 0): number {
  const rule = TENANT_SEGMENTS.find(s => s.id === segment)!;
  const quality = property.condition ?? 100;
  return Math.max(0.25, Math.min(0.98, 0.86 + (quality - rule.quality) * 0.002
    - (rent - 1) * rule.sensitivity + reach * 0.08));
}
export function isLeaseActive(lease: TenantLease | undefined, now: number): lease is TenantLease {
  return !!lease && lease.units > 0 && lease.signedAt <= now && lease.expiresAt > now;
}

/** A lease covers only its signed units; the remaining units follow the district. */
export function propertyOccupiedUnits(property: OwnedProperty, lease: TenantLease | undefined, now: number, districtOccupancy = 72): number {
  const count = Math.max(0, property.count);
  const localOccupancy = Math.max(0, Math.min(100, Number.isFinite(districtOccupancy) ? districtOccupancy : 72)) / 100;
  if (!isLeaseActive(lease, now)) return count * localOccupancy;
  const leasedUnits = Math.min(count, lease.units);
  return leasedUnits * lease.occupancy + (count - leasedUnits) * localOccupancy;
}

export function leaseIncomeMultiplier(lease: TenantLease | undefined, property: OwnedProperty, now: number): number {
  if (!isLeaseActive(lease, now) || !property.count) return 1;
  const fraction = Math.min(1, lease.units / property.count);
  const servicePenalty = property.carePolicy === lease.service || property.carePolicy === 'full_service' ? 1 : 0.86;
  const conditionPenalty = Math.max(0.5, Math.min(1, (property.condition ?? 100) / 75));
  const segmentYield = lease.segment === 'corporate' ? 1.15 : lease.segment === 'retail' ? 1.10 : lease.segment === 'startups' ? 1.06 : 1;
  const occupiedYield = segmentYield * lease.rent * lease.occupancy / 0.86 * servicePenalty * conditionPenalty;
  return 1 + fraction * (occupiedYield - 1);
}

// Reject malformed jobs rather than letting save data inject catalog definitions.
export function normalizeOperations(raw: Record<string, unknown>): Record<string, unknown> {
  const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const finite = (v: unknown, max = 1e15): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
  const leases: Record<string, unknown> = {}, campaigns: Record<string, unknown> = {};
  if (object(raw.tenantLeases)) for (const [id, v] of Object.entries(raw.tenantLeases).slice(0, 32)) {
    if (PROPERTY_CATALOG.some(p => p.id === id) && object(v) && TENANT_SEGMENTS.some(s => s.id === v.segment) && finite(v.rent, 1.3) && (v.rent as number) >= 0.85
      && finite(v.units) && Number.isSafeInteger(v.units) && finite(v.occupancy, 1) && finite(v.signedAt) && finite(v.expiresAt)
      && (v.expiresAt as number) > (v.signedAt as number) && ['preventive', 'full_service'].includes(String(v.service))) leases[id] = v;
  }
  if (object(raw.leaseCampaigns)) for (const [id, v] of Object.entries(raw.leaseCampaigns).slice(0, 32)) {
    if (PROPERTY_CATALOG.some(p => p.id === id) && object(v) && TENANT_SEGMENTS.some(s => s.id === v.segment)
      && finite(v.startedAt) && finite(v.expiresAt) && (v.expiresAt as number) > (v.startedAt as number) && finite(v.reach, 1)) campaigns[id] = v;
  }
  const jobIds = new Set<string>(), assignedFleets = new Set<string>();
  const jobs = Array.isArray(raw.deliveryJobs) ? raw.deliveryJobs.filter(v => object(v) && typeof v.id === 'string'
    && typeof v.good === 'string' && Object.prototype.hasOwnProperty.call(FINISHED_GOODS, v.good) && FLEET_CATALOG.some(f => f.id === v.fleet) && finite(v.qty, 1000) && Number.isSafeInteger(v.qty) && (v.qty as number) > 0
    && ['startedAt', 'dueAt', 'decisionAt', 'decisionEndsAt', 'payout', 'fuel'].every(k => finite(v[k]))
    && (v.dueAt as number) > (v.startedAt as number) && (v.decisionAt as number) >= (v.startedAt as number)
    && (v.decisionEndsAt as number) > (v.decisionAt as number) && (v.decisionEndsAt as number) <= (v.dueAt as number)
    && ['transit', 'disrupted'].includes(String(v.phase))
    && ['insured', 'disrupted', 'resolved'].every(k => typeof v[k] === 'boolean')).filter(v => {
      const id = String(v.id), fleet = String(v.fleet);
      if (jobIds.has(id) || assignedFleets.has(fleet)) return false;
      jobIds.add(id); assignedFleets.add(fleet); return true;
    }).slice(0, 3) : [];
  const reports = (value: unknown) => Array.isArray(value) ? value.filter(v => object(v) && typeof v.id === 'string'
    && typeof v.title === 'string' && typeof v.detail === 'string' && finite(v.at) && typeof v.amount === 'number'
    && Number.isFinite(v.amount) && typeof v.success === 'boolean').slice(0, 30) : [];
  const arc = raw.storyArc;
  const validArc = object(arc) && typeof arc.id === 'string' && typeof arc.kind === 'string' && Object.prototype.hasOwnProperty.call(STORY_CATALOG, arc.kind)
    && (arc.stage === 0 && arc.choice === null || arc.stage === 1 && (arc.choice === 'transparent' || arc.choice === 'pressure'))
    && ['openedAt', 'dueAt', 'quote'].every(k => finite(arc[k])) && (arc.dueAt as number) > (arc.openedAt as number);
  const career = object(raw.operationsCareer) ? raw.operationsCareer : {};
  return { tenantLeases: leases, leaseCampaigns: campaigns, deliveryJobs: jobs, deliveryResults: reports(raw.deliveryResults),
    storyArc: validArc ? arc : null, storyHistory: reports(raw.storyHistory),
    storyNextAt: finite(raw.storyNextAt) ? raw.storyNextAt : 0,
    deliveryReputation: finite(raw.deliveryReputation, 100) ? raw.deliveryReputation : 50,
    lastOperationsAt: finite(raw.lastOperationsAt) ? raw.lastOperationsAt : 0,
    operationsCareer: Object.fromEntries(['leases', 'deliveries', 'failedDeliveries', 'stories'].map(k => [k, finite(career[k]) ? career[k] : 0])) };
}
