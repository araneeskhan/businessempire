import type { PropertyTier } from './properties';
import type { TenantSegment } from './empireOperations';
import { clampMetric, type DistrictMetric, type DistrictState } from './livingDistricts';

export type PropertySpecializationId = 'standard' | 'community' | 'student' | 'premium' | 'business';
export interface PropertySpecialization {
  id: PropertySpecializationId;
  name: string;
  detail: string;
  tiers: readonly PropertyTier[];
  segments: readonly TenantSegment[];
  rent: readonly [number, number];
  condition: number;
  service: 'preventive' | 'full_service';
  occupancyBonus: number;
  operatingCostRate: number;
  administrationSeconds: number;
  districtMetric?: DistrictMetric;
}

// Specializations are contractual operating models. Physical fit-outs remain separate investments.
export const PROPERTY_SPECIALIZATIONS: readonly PropertySpecialization[] = [
  { id: 'standard', name: 'Flexible leasing', detail: 'Open-market terms without an additional operating service charge.',
    tiers: [], segments: ['families', 'startups', 'retail', 'corporate'], rent: [0.85, 1.3], condition: 0,
    service: 'preventive', occupancyBonus: 0, operatingCostRate: 0, administrationSeconds: 15 },
  { id: 'community', name: 'Community housing', detail: 'Lower rents and stronger resident uptake. Local trust supports demand.',
    tiers: ['apartment', 'skyscraper'], segments: ['families'], rent: [0.85, 1], condition: 50,
    service: 'preventive', occupancyBonus: 0.08, operatingCostRate: 0.02, administrationSeconds: 18, districtMetric: 'reputation' },
  { id: 'student', name: 'Student housing', detail: 'Shared accommodation with capped rents and a funded support service. Local reputation supports occupancy.',
    tiers: ['apartment', 'hotel'], segments: ['students'], rent: [0.85, 1], condition: 55,
    service: 'preventive', occupancyBonus: 0.10, operatingCostRate: 0.05, administrationSeconds: 20, districtMetric: 'reputation' },
  { id: 'premium', name: 'Premium residences', detail: 'High rents require excellent condition, full-service care and a larger operating budget.',
    tiers: ['apartment', 'hotel', 'skyscraper'], segments: ['families', 'corporate'], rent: [1.15, 1.3], condition: 85,
    service: 'full_service', occupancyBonus: 0.10, operatingCostRate: 0.12, administrationSeconds: 25, districtMetric: 'reputation' },
  { id: 'business', name: 'Business suites', detail: 'Managed workspace for startups and corporate clients. Strong district demand supports occupancy.',
    tiers: ['office', 'skyscraper', 'hotel'], segments: ['startups', 'corporate'], rent: [1, 1.3], condition: 70,
    service: 'full_service', occupancyBonus: 0.07, operatingCostRate: 0.08, administrationSeconds: 22, districtMetric: 'demand' },
];

export const propertySpecialization = (id: unknown) => PROPERTY_SPECIALIZATIONS.find(model => model.id === id);
export const specializationsForTier = (tier: PropertyTier) => PROPERTY_SPECIALIZATIONS.filter(model => !model.tiers.length || model.tiers.includes(tier));
export function specializationOccupancyBonus(model: PropertySpecialization, district?: DistrictState): number {
  if (!model.districtMetric) return 0;
  const metric = district ? clampMetric(district[model.districtMetric]) : 65;
  return model.occupancyBonus + Math.max(-0.06, Math.min(0.06, (metric - 65) * 0.003));
}

export function leaseOperatingCostRate(lease: { specialization?: PropertySpecializationId; operatingCostRate?: number }): number {
  const model = propertySpecialization(lease.specialization);
  if (!model) return 0;
  // Rates are saved with signed terms so later balancing cannot rewrite an existing contract.
  return typeof lease.operatingCostRate === 'number' && Number.isFinite(lease.operatingCostRate)
    ? Math.max(0, Math.min(0.25, lease.operatingCostRate)) : model.operatingCostRate;
}
