import { LIVING_DISTRICTS, districtOwnedCount, type DistrictId } from '../../data/livingDistricts';
import type { OwnedProperty } from '../../data/properties';
import { hashKey, TIER_SPEC, type CityLot } from './cityLayout';

export const DISTRICT_ANCHORS: Record<DistrictId, { x: number; y: number }> = {
  civic_quarter: { x: 102, y: 104 }, financial_hub: { x: 267, y: 104 },
  leisure_coast: { x: 102, y: 202 }, innovation_belt: { x: 267, y: 202 },
};
export function planLivingCity(owned: Record<string, OwnedProperty>): { district: DistrictId; count: number; lots: CityLot[] }[] {
  return LIVING_DISTRICTS.map(d => {
    const lots: CityLot[] = [], anchor = DISTRICT_ANCHORS[d.id];
    for (const tier of d.tiers) {
      const property = owned[tier]; if (!property?.count || !Number.isFinite(property.count)) continue;
      const level = Number.isFinite(property.upgradeLevel) ? Math.max(0, Math.min(100, property.upgradeLevel)) : 0;
      const samples = Math.min(3, Math.ceil(Math.sqrt(property.count)));
      for (let i = 0; i < samples && lots.length < 6; i++) {
        const index = lots.length, spec = TIER_SPEC[tier], key = `${tier}#${i}`;
        lots.push({ key, propId: tier, tier, zone: spec.zone, x: anchor.x - 50 + index % 3 * 42,
          baseY: anchor.y - 24 + Math.floor(index / 3) * 22, w: Math.min(30, spec.w * 0.72),
          h: Math.min(55, spec.h * 0.65 + level * 1.5), seed: hashKey(key),
          ownedCount: property.count, upgradeLevel: level, hasManager: property.hasManager });
      }
    }
    return { district: d.id, count: districtOwnedCount(owned, d.id), lots };
  });
}
