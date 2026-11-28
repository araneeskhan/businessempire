import { D } from '../lib/num';
import { PROPERTY_CATALOG } from '../data/properties';
import { propertyWorkOfflineIncome, refurbishmentDurationMs, normalizePropertyPurchases, normalizePropertyUpgrades, propertyPurchaseDurationMs, propertyUpgradeDurationMs } from '../data/propertyWork';
import { useGameStore, calcOfflineIncome } from './gameStore';
import { ensureStateShape, migrateSave } from './saveMigration';

const START = 1_800_000_000_000;
const id = PROPERTY_CATALOG[0].id;

beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(START);
  useGameStore.setState({ ...useGameStore.getInitialState(), money: D(1e12),
    ownedProperties: {}, pendingPropertyPurchases: {}, propertyRefurbishments: {},
    hiredAdvisors: [], completedResearch: [], purchasedPrestigeUpgrades: [],
    economicPhase: 'expansion', propertyDiscountPct: 0, propertyDiscountExpiry: 0, xp: 0,
  });
});

describe('property closing and refurbishment', () => {
  it('charges once but withholds ownership, XP and income for a first-type closing', () => {
    const before = useGameStore.getState().money;
    expect(useGameStore.getState().buyProperty(id)).toBe(true);
    const pending = useGameStore.getState();
    const job = pending.pendingPropertyPurchases[id];
    expect(job.completesAt - job.startedAt).toBe(150_000);
    expect(pending.money.eq(before.subtract(job.cost))).toBe(true);
    expect(pending.ownedProperties[id]).toBeUndefined();
    expect(pending.xp).toBe(0);
    expect(calcOfflineIncome(pending.ownedProperties, {}, [], 1, 60)).toBe(0);
    expect(pending.buyProperty(id)).toBe(false);
    expect(useGameStore.getState().money.eq(pending.money)).toBe(true);
    expect(pending.tickPropertyWork(START + 149_999)).toHaveLength(0);
    expect(pending.tickPropertyWork(START + 150_000)).toHaveLength(1);
    expect(useGameStore.getState().ownedProperties[id].count).toBe(1);
    expect(useGameStore.getState().xp).toBe(job.xp);
    expect(useGameStore.getState().tickPropertyWork(START + 75_001)).toHaveLength(0);
  });

  it('uses 90 seconds for additions without interrupting existing ownership', () => {
    useGameStore.getState().buyProperty(id);
    useGameStore.getState().tickPropertyWork(START + 150_000);
    jest.setSystemTime(START + 150_000);
    expect(useGameStore.getState().buyPropertyMultiple(id, 5)).toBe(5);
    const pending = useGameStore.getState();
    expect(pending.pendingPropertyPurchases[id].completesAt).toBe(START + 240_000);
    expect(pending.ownedProperties[id].count).toBe(1);
    expect(pending.sellProperty(id, 1)).toBe(false);
    pending.tickPropertyWork(START + 240_000);
    expect(useGameStore.getState().ownedProperties[id].count).toBe(6);
  });

  it('restores condition only after the repair deadline and does not charge twice', () => {
    useGameStore.getState().buyProperty(id);
    useGameStore.getState().tickPropertyWork(START + 150_000);
    const owned = useGameStore.getState().ownedProperties[id];
    useGameStore.setState({ ownedProperties: { [id]: { ...owned, condition: 20 } } });
    expect(useGameStore.getState().refurbishProperty(id)).toBe(true);
    const pending = useGameStore.getState();
    const job = pending.propertyRefurbishments[id];
    expect(job.completesAt - job.startedAt).toBe(117_000);
    expect(pending.refurbishProperty(id)).toBe(false);
    pending.tickPropertyCondition();
    expect(useGameStore.getState().ownedProperties[id].condition).toBe(20);
    expect(pending.tickPropertyWork(job.completesAt - 1)).toHaveLength(0);
    pending.tickPropertyWork(job.completesAt);
    expect(useGameStore.getState().ownedProperties[id].condition).toBe(100);
    expect(useGameStore.getState().money.eq(pending.money)).toBe(true);
  });

  it('scales repair durations with damage and asset complexity', () => {
    expect(refurbishmentDurationMs(100)).toBe(45_000);
    expect(refurbishmentDurationMs(50)).toBe(90_000);
    expect(refurbishmentDurationMs(0)).toBe(135_000);
  });

  it('only includes post-closing seconds in offline income', () => {
    useGameStore.getState().buyProperty(id);
    const state = useGameStore.getState();
    const earn = (properties: typeof state.ownedProperties, seconds: number) => (properties[id]?.count ?? 0) * seconds;
    expect(propertyWorkOfflineIncome({}, state.pendingPropertyPurchases, {}, START, START + 59_000, earn)).toBe(0);
    expect(propertyWorkOfflineIncome({}, state.pendingPropertyPurchases, {}, START, START + 240_000, earn)).toBe(90);
    expect(propertyWorkOfflineIncome({}, state.pendingPropertyPurchases, {}, START + 160_000, START + 240_000, earn)).toBe(80);
  });

  it('uses longer type-based closing and improvement windows for complex assets', () => {
    expect(propertyPurchaseDurationMs('apartment', true)).toBe(150_000);
    expect(propertyPurchaseDurationMs('airport', true)).toBe(300_000);
    expect(propertyPurchaseDurationMs('airport', false)).toBe(190_000);
    expect(propertyUpgradeDurationMs('apartment', 0)).toBe(25_000);
    expect(propertyUpgradeDurationMs('airport', 0)).toBe(50_000);
    expect(propertyUpgradeDurationMs('airport', 99)).toBe(75_000);
    expect(refurbishmentDurationMs(0, 'airport')).toBeGreaterThan(refurbishmentDurationMs(0, 'apartment'));
  });

  it('charges improvements once and applies their level and XP only on completion', () => {
    const state = useGameStore.getState();
    state.buyProperty(id);
    state.tickPropertyWork(START + 150_000);
    jest.setSystemTime(START + 150_000);
    const before = useGameStore.getState();
    expect(before.upgradeProperty(id)).toBe(true);
    const pending = useGameStore.getState();
    const job = pending.propertyUpgrades[id];
    expect(pending.ownedProperties[id].upgradeLevel).toBe(0);
    expect(pending.xp).toBe(before.xp);
    expect(pending.money.eq(before.money.subtract(job.cost))).toBe(true);
    expect(pending.upgradeProperty(id)).toBe(false);
    expect(pending.buyProperty(id)).toBe(false);
    expect(pending.sellProperty(id, 1)).toBe(false);
    expect(pending.tickPropertyWork(job.completesAt - 1)).toHaveLength(0);
    expect(pending.tickPropertyWork(job.completesAt)[0].kind).toBe('upgrade');
    expect(useGameStore.getState().ownedProperties[id].upgradeLevel).toBe(1);
    expect(useGameStore.getState().totalUpgradesDone).toBe(before.totalUpgradesDone + 1);
    expect(useGameStore.getState().tickPropertyWork(job.completesAt)).toHaveLength(0);
    expect(ensureStateShape({ propertyUpgrades: { [id]: job } }).propertyUpgrades).toEqual({ [id]: job });
    expect(normalizePropertyUpgrades({ [id]: { ...job, fromLevel: -1 } })).toEqual({});
  });

  it('only earns an improvement gain after its offline completion boundary', () => {
    useGameStore.getState().buyProperty(id);
    useGameStore.getState().tickPropertyWork(START + 150_000);
    jest.setSystemTime(START + 150_000);
    useGameStore.getState().upgradeProperty(id);
    const state = useGameStore.getState();
    const job = state.propertyUpgrades[id];
    const earn = (properties: typeof state.ownedProperties, seconds: number) => properties[id].upgradeLevel * seconds;
    expect(propertyWorkOfflineIncome(state.ownedProperties, {}, {}, job.startedAt, job.completesAt - 1, earn, state.propertyUpgrades)).toBe(0);
    expect(propertyWorkOfflineIncome(state.ownedProperties, {}, {}, job.startedAt, job.completesAt + 10_000, earn, state.propertyUpgrades)).toBe(10);
  });

  it('preserves a valid job through save normalization and removes the retired discount', () => {
    useGameStore.getState().buyProperty(id);
    const jobs = useGameStore.getState().pendingPropertyPurchases;
    const save = ensureStateShape(JSON.parse(JSON.stringify({ pendingPropertyPurchases: jobs })));
    expect(save.pendingPropertyPurchases).toEqual(jobs);
    expect(normalizePropertyPurchases({ bad: { propertyId: 'bad' } })).toEqual({});
    const migrated = migrateSave({ earlyBirdDiscountExpiry: START + 7200_000 }, 29);
    expect(migrated.earlyBirdDiscountExpiry).toBeUndefined();
    expect(migrated.pendingPropertyPurchases).toEqual({});
  });
});
