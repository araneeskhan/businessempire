import { D } from '../lib/num';
import { PROPERTY_CATALOG } from '../data/properties';
import {
  LIVING_DISTRICTS, advanceDistrict, districtForProperty, districtIncomeMultiplier,
  districtPressure, newDistrictState,
} from '../data/livingDistricts';
import { calcOfflineIncome, useGameStore } from './gameStore';
import { migrateSave, SAVE_VERSION } from './saveMigration';
import { selectNotifications } from './notificationSelector';
import { districtProjectCost } from './slices/livingDistrictsSlice';

const apartment = { id: 'apartment', count: 1, upgradeLevel: 0, hasManager: false, upgradeCost: 0, nextCost: 145, condition: 100 };
const T0 = new Date('2026-01-01T00:00:00Z').getTime();

beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(T0);
  useGameStore.setState({
    money: D(10_000), ownedProperties: { apartment }, activeAdCampaigns: {},
    livingDistricts: {}, districtReports: [], lastDistrictTickAt: T0,
    reputation: 50,
  });
});

describe('living districts', () => {
  it('maps every property to one operational district', () => {
    for (const property of PROPERTY_CATALOG) {
      const matches = LIVING_DISTRICTS.filter(d => d.tiers.includes(property.tier));
      expect(matches).toHaveLength(1);
      expect(districtForProperty(property.id)).toBe(matches[0].id);
    }
  });

  it('keeps the income effect bounded and neutral for old saves', () => {
    expect(districtIncomeMultiplier(undefined)).toBe(1);
    expect(districtIncomeMultiplier(newDistrictState())).toBe(1);
    expect(districtIncomeMultiplier({ ...newDistrictState(), demand: -1000, occupancy: -1000, morale: -1000, reputation: -1000 })).toBeGreaterThanOrEqual(0.6);
    expect(districtIncomeMultiplier({ ...newDistrictState(), demand: 1000, occupancy: 1000, morale: 1000, reputation: 1000 })).toBeLessThanOrEqual(1.3);
  });

  it('responds to building condition, care, ads and elapsed time', () => {
    const good = districtPressure({ apartment }, 'civic_quarter', {}, T0, 50);
    const poor = districtPressure({ apartment: { ...apartment, condition: 10 } }, 'civic_quarter', {}, T0, 50);
    const supported = districtPressure({ apartment: { ...apartment, carePolicy: 'full_service', hasManager: true } }, 'civic_quarter', { apartment: T0 + 60_000 }, T0, 50);
    expect(good.occupancy).toBeGreaterThan(poor.occupancy);
    expect(supported.morale).toBeGreaterThan(good.morale);
    expect(supported.demand).toBeGreaterThan(good.demand);
    const settled = advanceDistrict(newDistrictState(), poor, 60);
    expect(settled.occupancy).toBeLessThan(72);
  });

  it('charges once, completes a project once, and records the outcome', () => {
    const store = useGameStore.getState();
    expect(store.startDistrictProject('civic_quarter', 'leasing_drive')).toBe(true);
    expect(useGameStore.getState().startDistrictProject('civic_quarter', 'leasing_drive')).toBe(false);
    expect(useGameStore.getState().money.lt(10_000)).toBe(true);
    jest.setSystemTime(T0 + 121_000);
    useGameStore.getState().tickLivingDistricts();
    const done = useGameStore.getState();
    expect(done.livingDistricts.civic_quarter?.activeProject).toBeNull();
    expect(done.districtReports).toHaveLength(1);
    expect(done.livingDistricts.civic_quarter?.occupancy).toBeGreaterThan(72);
    done.tickLivingDistricts();
    expect(useGameStore.getState().districtReports).toHaveLength(1);
  });

  it('keeps district work affordable and charges the current quoted cost', () => {
    const store = useGameStore.getState(), before = store.money.toNumber();
    const cost = districtProjectCost(store, 'civic_quarter', 'leasing_drive');
    expect(cost).toBeGreaterThanOrEqual(25);
    expect(cost).toBeLessThanOrEqual(100);
    expect(store.startDistrictProject('civic_quarter', 'leasing_drive')).toBe(true);
    expect(useGameStore.getState().money.toNumber()).toBe(before - cost);
  });

  it('turns local pressure into a timed request and a navigable alert', () => {
    useGameStore.setState({ livingDistricts: { civic_quarter: { ...newDistrictState(), morale: 20 } } });
    jest.setSystemTime(T0 + 60_000);
    useGameStore.getState().tickLivingDistricts();
    const open = useGameStore.getState().livingDistricts.civic_quarter?.incident;
    expect(open).not.toBeNull();
    const alert = selectNotifications(useGameStore.getState()).find(n => n.id === 'district_requests');
    expect(alert).toMatchObject({ tab: 'Empire', focus: 'properties' });
    expect(useGameStore.getState().resolveDistrictIncident('civic_quarter', 'triage')).toBe(true);
    expect(useGameStore.getState().livingDistricts.civic_quarter?.incident).toBeNull();
    expect(selectNotifications(useGameStore.getState()).find(n => n.id === 'district_requests')).toBeUndefined();
  });

  it('applies a consequence when a request expires and does not repeat it', () => {
    useGameStore.setState({ livingDistricts: { civic_quarter: { ...newDistrictState(), morale: 20 } } });
    jest.setSystemTime(T0 + 60_000);
    useGameStore.getState().tickLivingDistricts();
    jest.setSystemTime(T0 + 11 * 60_000);
    useGameStore.getState().tickLivingDistricts();
    const reports = useGameStore.getState().districtReports;
    expect(reports.some(r => r.title.includes('unanswered'))).toBe(true);
    useGameStore.getState().tickLivingDistricts();
    expect(useGameStore.getState().districtReports).toHaveLength(reports.length);
  });

  it('applies district performance to offline property income', () => {
    const base = calcOfflineIncome({ apartment }, {}, [], 1, 60);
    const weakened = calcOfflineIncome({ apartment }, {}, [], 1, 60, [], {}, {
      civic_quarter: { ...newDistrictState(), occupancy: 30 },
    });
    expect(weakened).toBeLessThan(base);
  });

  it('migrates prior saves without losing property ownership', () => {
    const save = migrateSave({ ownedProperties: { apartment } }, 27);
    expect(save.saveVersion).toBe(SAVE_VERSION);
    expect(save.ownedProperties).toEqual({ apartment });
    expect(save.livingDistricts).toEqual({});
    expect(save.districtReports).toEqual([]);
  });
});
