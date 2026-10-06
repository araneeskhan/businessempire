import { isLeaseActive, leaseIncomeMultiplier, leaseOccupancy, normalizeOperations, propertyOccupiedUnits, type TenantLease } from './empireOperations';
import type { OwnedProperty } from './properties';
import { FLEET_CATALOG } from './transportation';

const property: OwnedProperty = { id: 'apartment', count: 10, upgradeLevel: 0, hasManager: false, nextCost: 1000, upgradeCost: 1000, condition: 100, carePolicy: 'full_service' };
const lease: TenantLease = { segment: 'corporate', rent: 1, units: 10, occupancy: 0.9, service: 'full_service', signedAt: 1000, expiresAt: 10000 };

describe('tenant portfolios', () => {
  it('uses district occupancy when a property has no lease', () => {
    expect(propertyOccupiedUnits(property, undefined, 5000)).toBeCloseTo(7.2);
    expect(propertyOccupiedUnits(property, undefined, 5000, 50)).toBe(5);
  });
  it('falls back to district occupancy at expiry and before signing', () => {
    expect(isLeaseActive(lease, 10000)).toBe(false);
    expect(propertyOccupiedUnits(property, lease, 10000, 50)).toBe(5);
    expect(propertyOccupiedUnits(property, lease, 999, 50)).toBe(5);
    expect(leaseIncomeMultiplier(lease, property, 999)).toBe(1);
  });
  it('weights only the signed units and caps leases at the owned count', () => {
    expect(propertyOccupiedUnits(property, { ...lease, units: 4 }, 5000, 50)).toBeCloseTo(6.6);
    expect(propertyOccupiedUnits(property, { ...lease, units: 20 }, 5000, 50)).toBe(9);
    expect(propertyOccupiedUnits({ ...property, count: 0 }, lease, 5000)).toBe(0);
  });
  it('bounds district occupancy without changing the saved district', () => {
    expect(propertyOccupiedUnits(property, undefined, 5000, -50)).toBe(0);
    expect(propertyOccupiedUnits(property, undefined, 5000, 150)).toBe(10);
    expect(propertyOccupiedUnits(property, undefined, 5000, NaN)).toBeCloseTo(7.2);
  });
  it('does not pay lease benefits before ownership or after expiration', () => {
    expect(leaseIncomeMultiplier(lease, { ...property, count: 0 }, 5000)).toBe(1);
    expect(leaseIncomeMultiplier(lease, property, 10000)).toBe(1);
  });
  it('does not extend a signed lease to later purchases', () => {
    const original = leaseIncomeMultiplier(lease, property, 5000);
    expect(leaseIncomeMultiplier(lease, { ...property, count: 20 }, 5000)).toBeCloseTo(1 + (original - 1) / 2);
  });
  it('reduces yield when care commitments or condition are neglected', () => {
    expect(leaseIncomeMultiplier(lease, { ...property, carePolicy: undefined, condition: 40 }, 5000))
      .toBeLessThan(leaseIncomeMultiplier(lease, property, 5000));
  });
  it('prices vacancy into higher rent and rewards matching campaigns', () => {
    expect(leaseOccupancy(property, 'corporate', 1.3)).toBeLessThan(leaseOccupancy(property, 'corporate', 1));
    expect(leaseOccupancy(property, 'families', 1.15, 1)).toBeGreaterThan(leaseOccupancy(property, 'families', 1.15));
  });
});

describe('operations hydration', () => {
  it('fills old saves with safe defaults', () => {
    expect(normalizeOperations({})).toMatchObject({ tenantLeases: {}, deliveryJobs: [], storyArc: null, deliveryReputation: 50 });
  });
  it('rejects invalid catalog entries and nonfinite economic values', () => {
    expect(normalizeOperations({ tenantLeases: { unknown: lease, apartment: { ...lease, rent: Infinity } }, deliveryJobs: [{ payout: Infinity }] }))
      .toMatchObject({ tenantLeases: {}, deliveryJobs: [] });
  });
  it('preserves a well-formed lease and bounds historical reports', () => {
    const report = { id: 'result', at: 1000, title: 'Done', detail: 'Delivered', amount: 100, success: true };
    const normalized = normalizeOperations({ tenantLeases: { apartment: lease }, deliveryResults: Array(100).fill(report) });
    expect(normalized.tenantLeases).toEqual({ apartment: lease });
    expect(normalized.deliveryResults).toHaveLength(30);
  });
  it('rejects prototype names and incomplete story chapters', () => {
    const arc = { id: 'chapter', kind: 'supplier', stage: 1, choice: null, openedAt: 1000, dueAt: 2000, quote: 100 };
    expect(normalizeOperations({ storyArc: arc }).storyArc).toBeNull();
    expect(normalizeOperations({ storyArc: { ...arc, kind: 'toString', choice: 'transparent' } }).storyArc).toBeNull();
  });
  it('does not hydrate duplicate freight commitments', () => {
    const job = { id: 'shipment', good: 'steel', qty: 1, fleet: 'cargo_van', startedAt: 1000, dueAt: 121000,
      decisionAt: 61000, decisionEndsAt: 106000, payout: 100, fuel: 52, insured: true, disrupted: false, resolved: false, phase: 'transit' };
    const fleet = FLEET_CATALOG[0].id;
    expect(normalizeOperations({ deliveryJobs: [{ ...job, fleet }, { ...job, fleet }] }).deliveryJobs).toHaveLength(1);
  });
});
