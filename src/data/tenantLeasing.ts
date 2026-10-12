import { PROPERTY_CATALOG, type OwnedProperty } from './properties';
import { TENANT_SEGMENTS, leaseOccupancy, operationsFee, type TenantLease, type TenantSegment } from './empireOperations';
import { fitoutOccupancy, type PropertyFitout } from './empireEngagement';
import { propertySpecialization, specializationOccupancyBonus, type PropertySpecializationId } from './propertySpecializations';
import type { DistrictState } from './livingDistricts';

export interface TenantLeaseTerms {
  propertyId: string;
  property: OwnedProperty;
  segment: TenantSegment;
  specialization: PropertySpecializationId;
  rent: number;
  minutes: number;
  reach: number;
  fitout?: PropertyFitout;
  housingResearch: number;
  district?: DistrictState;
  income: number;
  now: number;
}

/** Shared by the preview and the transaction: no UI-only bonus or hidden service charge. */
export function quoteTenantLease(terms: TenantLeaseTerms) {
  const model = propertySpecialization(terms.specialization);
  const tenant = TENANT_SEGMENTS.find(s => s.id === terms.segment);
  const property = PROPERTY_CATALOG.find(p => p.id === terms.propertyId);
  if (!model || !tenant || !property || terms.property.id !== terms.propertyId || !Number.isSafeInteger(terms.property.count) || terms.property.count < 1
    || !Number.isFinite(terms.income) || !Number.isFinite(terms.reach) || terms.reach < 0 || terms.reach > 1
    || !Number.isFinite(terms.housingResearch) || terms.housingResearch < 0
    || !Number.isFinite(terms.now) || terms.now < 0 || !Number.isFinite(terms.rent) || ![30, 60, 120].includes(terms.minutes)) return null;
  if (model.tiers.length && !model.tiers.includes(property.tier) || !model.segments.includes(terms.segment)
    || terms.rent < model.rent[0] || terms.rent > model.rent[1]) return null;
  const minimumCondition = Math.max(tenant.quality, model.condition);
  const service = model.service === 'full_service' ? 'full_service' : tenant.service;
  const occupancyBonus = fitoutOccupancy(terms.fitout, terms.segment, terms.housingResearch)
    + specializationOccupancyBonus(model, terms.district);
  const lease: TenantLease = {
    segment: terms.segment, specialization: model.id, operatingCostRate: model.operatingCostRate,
    rent: terms.rent, units: terms.property.count,
    occupancy: leaseOccupancy(terms.property, terms.segment, terms.rent, terms.reach, occupancyBonus),
    service, signedAt: terms.now, expiresAt: terms.now + terms.minutes * 60_000,
  };
  return { lease, model, minimumCondition, occupancyBonus,
    fee: operationsFee(terms.income, model.administrationSeconds),
    reason: (terms.property.condition ?? 100) < minimumCondition ? `Requires ${minimumCondition}% property condition` : null,
  };
}
