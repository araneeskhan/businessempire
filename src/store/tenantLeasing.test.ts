import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { quoteTenantLease } from '../data/tenantLeasing';
import { newDistrictState } from '../data/livingDistricts';
import { normalizeSaveFields, migrateSave, SAVE_VERSION } from './saveMigration';
import { extractGameSave } from './saveSchema';
import type { OwnedProperty } from '../data/properties';

const initial = useGameStore.getInitialState(), NOW = Date.UTC(2026, 9, 8, 12);
const state = () => useGameStore.getState();
const property: OwnedProperty = { id: 'apartment', count: 10, condition: 90, carePolicy: 'full_service',
  upgradeLevel: 0, hasManager: false, upgradeCost: 1000, nextCost: 1000 };
beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(NOW);
  useGameStore.setState({ ...initial, money: D(1_000_000), incomePerSecond: () => D(100), tick: () => {},
    ownedProperties: { apartment: { ...property } }, livingDistricts: { civic_quarter: newDistrictState() },
    lastTickTime: NOW, lastDistrictTickAt: NOW, lastIndustryTick: NOW, lastOperationsAt: NOW, storyNextAt: NOW + 86_400_000 }, true);
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); useGameStore.setState(initial, true); });
const sign = () => state().signTenantLease('apartment', 'families', 1.3, 60, 'premium');

describe('specialized lease transactions', () => {
  it('signs the previewed terms and charges exactly once', () => {
    const quote = quoteTenantLease({ propertyId: 'apartment', property, segment: 'families', specialization: 'premium',
      rent: 1.3, minutes: 60, reach: 0, housingResearch: 0, income: 100, now: NOW, district: newDistrictState() })!;
    const balance = state().money;
    expect(sign().ok).toBe(true);
    expect(state().tenantLeases.apartment).toEqual(quote.lease);
    expect(state().money.eq(balance.subtract(quote.fee))).toBe(true);
    const paid = state().money;
    expect(sign().ok).toBe(false);
    expect(state().money.eq(paid)).toBe(true);
    expect(state().operationsCareer.leases).toBe(1);
  });
  it('does not charge an invalid, underfunded or low-condition application', () => {
    expect(state().signTenantLease('apartment', 'families', 1.3, 60, 'student').ok).toBe(false);
    expect(state().money.eq(1_000_000)).toBe(true);
    useGameStore.setState({ money: D(2499) });
    expect(sign().ok).toBe(false);
    expect(state().money.eq(2499)).toBe(true);
    useGameStore.setState({ money: D(1_000_000), ownedProperties: { apartment: { ...property, condition: 70 } } });
    expect(sign().ok).toBe(false);
    expect(state().tenantLeases).toEqual({});
    expect(state().money.eq(1_000_000)).toBe(true);
  });
  it('reads ownership and cash again after settling income', () => {
    useGameStore.setState({ tick: () => useGameStore.setState({ money: D(0) }) });
    expect(sign().ok).toBe(false);
    expect(state().tenantLeases).toEqual({});
    useGameStore.setState({ money: D(1_000_000), tick: () => useGameStore.setState({ ownedProperties: {} }) });
    expect(sign().ok).toBe(false);
  });
  it('preserves the specialization through save/load, tenant responses and renewal', () => {
    expect(sign().ok).toBe(true);
    const lease = state().tenantLeases.apartment;
    useGameStore.setState(normalizeSaveFields(extractGameSave(state()), { ...state() }) as Partial<ReturnType<typeof state>>);
    expect(state().tenantLeases.apartment).toEqual(lease);
    jest.setSystemTime(NOW + 300_000);
    expect(state().respondTenantRequest('apartment', 'concession').ok).toBe(true);
    jest.setSystemTime(lease.expiresAt - 300_000);
    expect(state().renewTenantLease('apartment').ok).toBe(true);
    expect(state().tenantLeases.apartment).toMatchObject({ specialization: 'premium', operatingCostRate: 0.12,
      renewed: true, requestResolved: true, expiresAt: lease.expiresAt + 3_600_000 });
    expect(state().renewTenantLease('apartment').ok).toBe(false);
  });
  it('blocks overlapping purchases, fit-outs, upgrades and lease signing', () => {
    expect(state().installPropertyFitout('apartment', 'premium').ok).toBe(true);
    const afterFitout = state().money;
    expect(state().startPropertyPurchase('apartment', 2)).toBe(0);
    expect(sign().ok).toBe(false);
    expect(state().money.eq(afterFitout)).toBe(true);
    state().tickEmpireEngagement(state().fitoutJobs[0].dueAt);
    expect(state().startPropertyPurchase('apartment', 2)).toBe(2);
    const afterPurchase = state().money;
    expect(state().installPropertyFitout('apartment', 'efficiency').ok).toBe(false);
    expect(sign().ok).toBe(false);
    expect(state().money.eq(afterPurchase)).toBe(true);
    useGameStore.setState({ pendingPropertyPurchases: {} });
    expect(state().startPropertyUpgrade('apartment')).toBe(true);
    expect(sign().ok).toBe(false);
  });
  it('requires the specialized condition and service commitment again at renewal', () => {
    expect(sign().ok).toBe(true);
    jest.setSystemTime(state().tenantLeases.apartment.expiresAt - 300_000);
    useGameStore.setState({ ownedProperties: { apartment: { ...property, condition: 80 } } });
    const cash = state().money;
    expect(state().renewTenantLease('apartment')).toEqual({ ok: false, reason: 'Meet the service commitment and 85% condition before renewal' });
    useGameStore.setState({ ownedProperties: { apartment: { ...property, carePolicy: 'preventive' } } });
    expect(state().renewTenantLease('apartment').ok).toBe(false);
    expect(state().money.eq(cash)).toBe(true);
    useGameStore.setState({ ownedProperties: { apartment: { ...property } } });
    expect(state().renewTenantLease('apartment').ok).toBe(true);
  });
  it('migrates legacy leases without adding service charges', () => {
    const legacy = { segment: 'families', rent: 1, units: 10, occupancy: 0.9, signedAt: NOW, expiresAt: NOW + 3600000, service: 'preventive' };
    const migrated = migrateSave({ money: '1234', tenantLeases: { apartment: legacy } }, 39);
    expect(migrated).toMatchObject({ saveVersion: SAVE_VERSION, money: '1234', tenantLeases: { apartment: legacy } });
    expect((migrated.tenantLeases as Record<string, unknown>).apartment).not.toHaveProperty('operatingCostRate');
  });
});
