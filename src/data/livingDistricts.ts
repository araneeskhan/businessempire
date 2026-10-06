import type { OwnedProperty, PropertyTier } from './properties';

export type DistrictId = 'civic_quarter' | 'financial_hub' | 'leisure_coast' | 'innovation_belt';
export type DistrictMetric = 'demand' | 'morale' | 'occupancy' | 'reputation';
export type DistrictProjectId = 'leasing_drive' | 'workforce_program' | 'public_realm' | 'local_partnership';
export type DistrictResponse = 'fund' | 'triage';

export interface DistrictState {
  demand: number;
  morale: number;
  occupancy: number;
  reputation: number;
  activeProject: { id: DistrictProjectId; completesAt: number; startedAt: number } | null;
  nextProjectAt: number;
  incident: { metric: DistrictMetric; expiresAt: number; openedAt: number } | null;
  nextIncidentAt: number;
}

export interface DistrictReport {
  id: string;
  districtId: DistrictId;
  at: number;
  title: string;
  detail: string;
}

export const LIVING_DISTRICTS: readonly { id: DistrictId; name: string; subtitle: string; tiers: readonly PropertyTier[] }[] = [
  { id: 'civic_quarter', name: 'Civic Quarter', subtitle: 'Homes and neighborhood retail', tiers: ['apartment', 'mall'] },
  { id: 'financial_hub', name: 'Financial Hub', subtitle: 'Offices and vertical commerce', tiers: ['office', 'skyscraper'] },
  { id: 'leisure_coast', name: 'Leisure Coast', subtitle: 'Hospitality and destination assets', tiers: ['hotel', 'casino', 'megayacht', 'private_island'] },
  { id: 'innovation_belt', name: 'Innovation Belt', subtitle: 'Industrial and frontier ventures', tiers: ['airport', 'oil_empire', 'tech_megacorp', 'space_station'] },
];

export const DISTRICT_PROJECTS: readonly {
  id: DistrictProjectId; name: string; detail: string; metric: DistrictMetric;
  boost: number; durationMs: number; costSeconds: number; cooldownMs: number;
}[] = [
  { id: 'leasing_drive', name: 'Leasing drive', detail: 'Fill vacant space with targeted offers', metric: 'occupancy', boost: 13, durationMs: 120_000, costSeconds: 100, cooldownMs: 180_000 },
  { id: 'workforce_program', name: 'Workforce program', detail: 'Retention, training and benefits', metric: 'morale', boost: 15, durationMs: 180_000, costSeconds: 140, cooldownMs: 240_000 },
  { id: 'public_realm', name: 'Public realm', detail: 'Upgrade streets and shared spaces', metric: 'demand', boost: 12, durationMs: 240_000, costSeconds: 180, cooldownMs: 300_000 },
  { id: 'local_partnership', name: 'Local partnership', detail: 'Build trust with residents and merchants', metric: 'reputation', boost: 16, durationMs: 180_000, costSeconds: 160, cooldownMs: 240_000 },
];

export const DISTRICT_METRICS: readonly DistrictMetric[] = ['demand', 'occupancy', 'morale', 'reputation'];

export const DISTRICT_INCIDENTS: Record<DistrictMetric, { title: string; detail: string }> = {
  demand: { title: 'Footfall slowdown', detail: 'Local businesses are asking for a demand plan.' },
  occupancy: { title: 'Vacancy warning', detail: 'Empty space is starting to affect the neighborhood.' },
  morale: { title: 'Workforce petition', detail: 'Staff want a clear answer on working conditions.' },
  reputation: { title: 'Community hearing', detail: 'Residents are questioning the district plan.' },
};

export const newDistrictState = (): DistrictState => ({
  demand: 65, occupancy: 72, morale: 65, reputation: 65,
  activeProject: null, nextProjectAt: 0, incident: null, nextIncidentAt: 0,
});

export function clampMetric(value: number): number {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 65));
}

export function districtForTier(tier: PropertyTier): DistrictId | null {
  return LIVING_DISTRICTS.find(d => d.tiers.includes(tier))?.id ?? null;
}

export function districtForProperty(propertyId: string): DistrictId | null {
  return districtForTier(propertyId as PropertyTier);
}

export function districtOwnedCount(owned: Record<string, OwnedProperty>, id: DistrictId): number {
  const district = LIVING_DISTRICTS.find(d => d.id === id);
  return district?.tiers.reduce((sum, tier) => sum + Math.max(0, owned[tier]?.count ?? 0), 0) ?? 0;
}

/** Operational performance is bounded and only affects property revenue, not other businesses. */
export function districtIncomeMultiplier(district: DistrictState | undefined): number {
  if (!district) return 1;
  const demand = clampMetric(district.demand);
  const occupancy = clampMetric(district.occupancy);
  const morale = clampMetric(district.morale);
  const reputation = clampMetric(district.reputation);
  return Math.max(0.6, Math.min(1.3,
    1 + (demand - 65) * 0.002 + (occupancy - 72) * 0.003
      + (morale - 65) * 0.001 + (reputation - 65) * 0.001,
  ));
}

export function districtPressure(
  owned: Record<string, OwnedProperty>, id: DistrictId,
  activeAds: Record<string, number>, now: number, globalReputation: number,
): Record<DistrictMetric, number> {
  const district = LIVING_DISTRICTS.find(d => d.id === id)!;
  let units = 0, condition = 0, care = 0, managers = 0, ads = 0;
  for (const tier of district.tiers) {
    const property = owned[tier];
    if (!property?.count) continue;
    const weight = Math.sqrt(property.count);
    units += weight;
    condition += weight * clampMetric(property.condition ?? 100);
    care += weight * (property.carePolicy === 'full_service' ? 1 : property.carePolicy === 'preventive' ? 0.6 : 0);
    managers += weight * Number(property.hasManager);
    ads += weight * Number((activeAds[tier] ?? 0) > now);
  }
  if (!units) return { demand: 65, occupancy: 72, morale: 65, reputation: 65 };
  const quality = condition / units;
  const campaign = ads / units;
  const seasonal = 5 * Math.sin(now / (24 * 60 * 60 * 1000) + LIVING_DISTRICTS.findIndex(d => d.id === id));
  return {
    demand: clampMetric(42 + quality * 0.28 + campaign * 20 + seasonal + (globalReputation - 50) * 0.12),
    occupancy: clampMetric(35 + quality * 0.34 + campaign * 14 + seasonal * 0.5),
    morale: clampMetric(32 + quality * 0.28 + care / units * 25 + managers / units * 12),
    reputation: clampMetric(37 + quality * 0.28 + care / units * 12 + (globalReputation - 50) * 0.22),
  };
}

export function advanceDistrict(
  current: DistrictState, target: Record<DistrictMetric, number>, elapsedMinutes: number,
): DistrictState {
  const convergence = 1 - Math.exp(-Math.min(720, Math.max(0, elapsedMinutes)) / 32);
  const next = { ...current };
  for (const metric of DISTRICT_METRICS) {
    next[metric] = clampMetric(current[metric] + (target[metric] - current[metric]) * convergence);
  }
  return next;
}
