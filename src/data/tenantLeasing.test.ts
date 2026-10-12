import { quoteTenantLease, type TenantLeaseTerms } from './tenantLeasing';
import { leaseIncomeMultiplier, normalizeOperations, type TenantLease } from './empireOperations';
import { newDistrictState } from './livingDistricts';
import { leaseOperatingCostRate, specializationsForTier } from './propertySpecializations';

const terms: TenantLeaseTerms = {
  propertyId: 'apartment', property: { id: 'apartment', count: 10, upgradeLevel: 0, hasManager: false,
    nextCost: 1000, upgradeCost: 1000, condition: 90, carePolicy: 'full_service' },
  segment: 'families', specialization: 'premium', rent: 1.3, minutes: 60,
  reach: 0, housingResearch: 0, income: 100, now: 1000, district: newDistrictState(),
};

describe('property operating models', () => {
  it('offers only models compatible with the property tier', () => {
    expect(specializationsForTier('office').map(m => m.id)).toEqual(['standard', 'business']);
    expect(specializationsForTier('apartment').map(m => m.id)).toEqual(['standard', 'community', 'student', 'premium']);
    expect(quoteTenantLease({ ...terms, specialization: 'business' })).toBeNull();
    expect(quoteTenantLease({ ...terms, segment: 'students' })).toBeNull();
    expect(quoteTenantLease({ ...terms, rent: 1 })).toBeNull();
    expect(quoteTenantLease({ ...terms, minutes: 1 })).toBeNull();
  });
  it('quotes condition, administration, care and service charges together', () => {
    const quote = quoteTenantLease(terms)!;
    expect(quote).toMatchObject({ fee: 2500, minimumCondition: 85, reason: null,
      lease: { specialization: 'premium', operatingCostRate: 0.12, service: 'full_service', units: 10, expiresAt: 3601000 } });
    expect(quoteTenantLease({ ...terms, property: { ...terms.property, condition: 84 } })?.reason).toBe('Requires 85% property condition');
  });
  it('uses district reputation only when signing the occupancy terms', () => {
    const weak = quoteTenantLease({ ...terms, district: { ...newDistrictState(), reputation: 20 } })!;
    const strong = quoteTenantLease({ ...terms, district: { ...newDistrictState(), reputation: 90 } })!;
    expect(strong.lease.occupancy).toBeGreaterThan(weak.lease.occupancy);
    const lease = { ...weak.lease };
    quoteTenantLease({ ...terms, district: { ...newDistrictState(), reputation: 100 } });
    expect(weak.lease).toEqual(lease);
  });
  it('charges only the signed units and stops at expiry', () => {
    const signed = quoteTenantLease(terms)!.lease;
    const legacy = { ...signed, specialization: undefined, operatingCostRate: undefined };
    const gross = leaseIncomeMultiplier(legacy, terms.property, terms.now);
    expect(leaseIncomeMultiplier(signed, terms.property, terms.now)).toBeCloseTo(gross * 0.88);
    expect(leaseIncomeMultiplier(signed, { ...terms.property, count: 20 }, terms.now)).toBeCloseTo(1 + (gross * 0.88 - 1) / 2);
    expect(leaseIncomeMultiplier(signed, terms.property, signed.expiresAt)).toBe(1);
    expect(leaseIncomeMultiplier(signed, terms.property, signed.signedAt - 1)).toBe(1);
    expect(leaseOperatingCostRate(legacy)).toBe(0);
  });
  it('gives students access to accessible-space and research benefits', () => {
    const student = { ...terms, specialization: 'student', segment: 'students', rent: 1, property: { ...terms.property, condition: 55 } } as const;
    const plain = quoteTenantLease(student)!;
    const improved = quoteTenantLease({ ...student, fitout: 'accessibility', housingResearch: 3 })!;
    expect(improved.lease.occupancy).toBeGreaterThan(plain.lease.occupancy);
    expect(improved.lease.occupancy).toBeLessThanOrEqual(0.98);
  });
  it('preserves contracted rates and sanitizes malformed saved charges', () => {
    const signed = quoteTenantLease(terms)!.lease;
    const hydrate = (lease: unknown) => (normalizeOperations({ tenantLeases: { apartment: lease } }).tenantLeases as Record<string, TenantLease>).apartment;
    expect(hydrate({ ...signed, operatingCostRate: 0.09 }).operatingCostRate).toBe(0.09);
    for (const rate of [NaN, Infinity, -1, 2, 'free']) expect(hydrate({ ...signed, operatingCostRate: rate }).operatingCostRate).toBe(0.12);
    expect(hydrate({ ...signed, specialization: 'unknown' })).toBeUndefined();
    expect(hydrate({ ...signed, segment: 'students' })).toBeUndefined();
    expect(hydrate({ ...signed, surpriseBonus: 100 })).not.toHaveProperty('surpriseBonus');
    expect(hydrate({ ...signed, specialization: undefined, operatingCostRate: -1 })).not.toHaveProperty('operatingCostRate');
  });
  it('rejects invalid ownership and nonfinite quote inputs', () => {
    expect(quoteTenantLease({ ...terms, property: { ...terms.property, id: 'office' } })).toBeNull();
    expect(quoteTenantLease({ ...terms, income: NaN })).toBeNull();
    expect(quoteTenantLease({ ...terms, reach: Infinity })).toBeNull();
    expect(quoteTenantLease({ ...terms, housingResearch: -1 })).toBeNull();
  });
});
