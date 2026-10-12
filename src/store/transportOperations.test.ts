import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { invalidateDerivedCaches, transportIncomePerSecOf } from './derived';
import { FLEET_CATALOG, ROUTE_CATALOG, TRANSPORT_DRIVERS, TRANSPORT_HUBS } from '../data/transportation';
import { driverPayroll, maxAffordableFuel, normalizeRouteCampaigns, routeRetentionFloor } from '../data/transportOperations';
import { ensureStateShape, migrateSave, SAVE_VERSION } from './saveMigration';
import { extractGameSave } from './saveSchema';
const NOW = Date.UTC(2026, 9, 12, 12), initial = useGameStore.getInitialState();
const state = () => useGameStore.getState();
beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(NOW); jest.spyOn(Math, 'random').mockReturnValue(0.99);
  useGameStore.setState({ ...initial, money: D(1e14), lastTransportTick: NOW - 1000, lastTransportSalaryTick: NOW,
    lastDemandEventCheck: NOW, lastTickTime: NOW, taxDueAt: NOW + 3600_000 }, true);
  invalidateDerivedCaches();
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); useGameStore.setState(initial, true); invalidateDerivedCaches(); });
it('buys max fuel up to remaining capacity without overfilling', () => {
  useGameStore.setState({ money: D(1000), fuelReserve: 20.5, fuelCapacity: 100, currentFuelPrice: 1.38 });
  expect(state().buyFuel('max')).toBe(true);
  expect(state().fuelReserve).toBe(99.5);
  expect(state().money.toNumber()).toBeCloseTo(1000 - Math.ceil(79 * state().currentFuelPrice));
  expect(state().buyFuel('max')).toBe(false);
});
it('buys max affordable whole gallons using the rounded purchase price', () => {
  useGameStore.setState({ money: D(10.5), fuelReserve: 0, fuelCapacity: 100, currentFuelPrice: 1.5, lastTransportTick: NOW });
  expect(maxAffordableFuel(state())).toBe(6);
  expect(state().buyFuel('max')).toBe(true);
  expect(state().fuelReserve).toBe(6);
  expect(state().money.toNumber()).toBeCloseTo(1.5);
  expect(state().buyFuel('max')).toBe(false);
});
it('recalculates max fuel after pending driver payroll is settled', () => {
  jest.spyOn(Math, 'random').mockReturnValue(0.5);
  useGameStore.setState({ money: D(8005), hiredTransportDrivers: ['marco'], lastTransportSalaryTick: NOW - 60_000,
    fuelReserve: 0, fuelCapacity: 100, currentFuelPrice: 1 });
  expect(state().buyFuel('max')).toBe(true);
  expect(state().fuelReserve).toBe(5);
  expect(state().money.toNumber()).toBe(0);
});
it('recalculates the max quantity when settlement changes the fuel price', () => {
  useGameStore.setState({ money: D(10.5), fuelReserve: 0, fuelCapacity: 100, currentFuelPrice: 1.5 });
  expect(maxAffordableFuel(state())).toBe(6);
  expect(state().buyFuel('max')).toBe(true);
  expect(state().fuelReserve).toBe(5);
  expect(state().money.toNumber()).toBeCloseTo(10.5 - Math.ceil(5 * state().currentFuelPrice));
});
it('handles huge balances and rejects invalid fuel prices without spending cash', () => {
  useGameStore.setState({ money: D('1e400'), fuelReserve: 0, fuelCapacity: 100, currentFuelPrice: 1.38 });
  expect(maxAffordableFuel(state())).toBe(100);
  for (const price of [0, -1, NaN, Infinity]) {
    useGameStore.setState({ currentFuelPrice: price });
    expect(state().buyFuel('max')).toBe(false);
    expect(state().fuelReserve).toBe(0);
    expect(state().money.eq(D('1e400'))).toBe(true);
  }
});
it('halts seized fleet income and required route bonuses without stopping other fleets', () => {
  useGameStore.setState({ ownedFleets: { taxi: { count: 1, level: 0, hasDriver: false } }, activeRoutes: ['city_loop'] });
  expect(transportIncomePerSecOf(state())).toBeGreaterThan(0);
  useGameStore.setState({ seizedFleets: ['taxi'] });
  expect(transportIncomePerSecOf(state())).toBe(0);
  useGameStore.setState({ ownedFleets: { ...state().ownedFleets, delivery: { count: 1, level: 0, hasDriver: false } } });
  expect(transportIncomePerSecOf(state())).toBeGreaterThan(0);
  expect(state().replaceSeizedFleet('taxi')).toBe(true);
  expect(transportIncomePerSecOf(state())).toBeGreaterThan(0);
});
it('starts payroll when the first driver joins, not at app startup', () => {
  useGameStore.setState({ lastTransportSalaryTick: NOW - 2 * 3600_000 });
  expect(state().hireTransportDriver('marco')).toBe(true);
  const cash = state().money;
  state().tickTransport(); expect(state().money.eq(cash)).toBe(true);
  jest.setSystemTime(NOW + 60_000); state().tickTransport();
  expect(cash.subtract(state().money).toNumber()).toBe(TRANSPORT_DRIVERS.find(d => d.id === 'marco')!.weeklySalary);
});
it('settles only the old roster before hiring or firing, including partial minutes', () => {
  useGameStore.setState({ money: D(1e9), hiredTransportDrivers: ['marco'], lastTransportSalaryTick: NOW - 30_000 });
  const cash = state().money.toNumber();
  expect(state().hireTransportDriver('hiro')).toBe(true);
  expect(cash - state().money.toNumber()).toBeCloseTo(4000 + TRANSPORT_DRIVERS.find(d => d.id === 'hiro')!.hiringCost, 4);
  jest.setSystemTime(NOW + 30_000);
  const beforeFire = state().money.toNumber(); state().fireTransportDriver('hiro');
  expect(beforeFire - state().money.toNumber()).toBeCloseTo((8000 + 60_000) / 2, 4);
});
it('keeps payroll minute remainders and caps long unattended charges', () => {
  const payroll = driverPayroll({ hiredTransportDrivers: ['marco'], lastTransportSalaryTick: NOW - 90_000 }, NOW);
  expect(payroll).toEqual({ cost: 8000, paidAt: NOW - 30_000 });
  expect(driverPayroll({ hiredTransportDrivers: ['marco'], lastTransportSalaryTick: NOW - 86400_000 }, NOW).cost).toBe(8000 * 30);
});
it('smuggling needs fuel and earns only for the fuel-covered portion of a tick', () => {
  useGameStore.setState({ ownedFleets: { delivery: { count: 1, level: 0, hasDriver: false } }, activeRoutes: ['underground_run'],
    activeSmugRoutes: ['underground_run'], fuelReserve: 0, dirtyMoney: 0, lastTransportTick: NOW - 60_000 });
  state().tickTransport(); expect(state().dirtyMoney).toBe(0);
  useGameStore.setState({ fuelReserve: 2, lastTransportTick: NOW - 60_000 });
  state().tickTransport(); expect(state().dirtyMoney).toBe(24); expect(state().fuelReserve).toBe(0);
});
it('does not run fuel or smuggling jobs using a seized fleet', () => {
  useGameStore.setState({ ownedFleets: { delivery: { count: 1, level: 0, hasDriver: false } }, activeRoutes: ['underground_run'],
    activeSmugRoutes: ['underground_run'], fuelReserve: 100, dirtyMoney: 0, seizedFleets: ['delivery'] });
  state().tickTransport(); expect(state().dirtyMoney).toBe(0); expect(state().fuelReserve).toBe(100);
  state().deactivateRoute('underground_run'); expect(state().activateRoute('underground_run')).toBe(false);
});
it('removes all affected routes and dirty earnings after an expired ambush', () => {
  useGameStore.setState({ ownedFleets: { delivery: { count: 1, level: 0, hasDriver: false } }, activeRoutes: ['underground_run', 'highway_network'],
    activeSmugRoutes: ['underground_run'], dirtyMoney: 0, activeAmbush: { routeId: 'highway_network', expiresAt: NOW - 1 } });
  state().tickTransport(); expect(state().seizedFleets).toEqual(['delivery']); expect(state().activeRoutes).toEqual([]);
  expect(state().activeSmugRoutes).toEqual([]); expect(state().dirtyMoney).toBe(0);
});
it('cash income stops when fuel runs out between the five-second transport ticks', () => {
  useGameStore.setState({ money: D(0), totalEarned: D(0), fuelReserve: 2, ownedFleets: { taxi: { count: 1, level: 0, hasDriver: false } },
    lastTransportTick: NOW, lastTickTime: NOW });
  const rate = state().incomePerSecond().toNumber();
  for (let i = 1; i <= 5; i++) { jest.setSystemTime(NOW + i * 1000); state().tick(); }
  expect(state().money.toNumber()).toBeCloseTo(rate * 2);
});
it('allows every hub to be built with its actual required fleet IDs', () => {
  const ids = new Set(FLEET_CATALOG.map(f => f.id));
  for (const hub of TRANSPORT_HUBS) expect(hub.requiredFleets.every(id => ids.has(id))).toBe(true);
  useGameStore.setState({ ownedFleets: Object.fromEntries(FLEET_CATALOG.map(f => [f.id, { count: 1, level: 0, hasDriver: false }])) });
  for (const hub of TRANSPORT_HUBS) expect(state().buildHub(hub.id)).toBe(true);
});
it('campaigns protect share, cannot be bought twice and decay only after their deadline', () => {
  useGameStore.setState({ ownedFleets: { taxi: { count: 1, level: 2, hasDriver: false } }, activeRoutes: ['city_loop'], routeMarketShare: { city_loop: 60 } });
  expect(state().fightPriceWar('city_loop')).toBe(true); const cash = state().money;
  expect(state().fightPriceWar('city_loop')).toBe(false); expect(state().money.eq(cash)).toBe(true);
  jest.setSystemTime(NOW + 60_000); state().tickTransport(); expect(state().routeMarketShare.city_loop).toBe(100);
  jest.setSystemTime(NOW + 20 * 60_000 + 1000); useGameStore.setState({ lastTransportTick: NOW + 20 * 60_000 - 1000 });
  state().tickTransport(); expect(state().routeMarketShare.city_loop).toBeCloseTo(99.98);
  expect(routeRetentionFloor(ROUTE_CATALOG.find(r => r.id === 'city_loop')!, state())).toBe(70);
});
it('validates and persists campaign choices through old-save migration', () => {
  expect(state().fightPriceWar('bad')).toBe(false);
  expect(normalizeRouteCampaigns({ city_loop: { strategy: 'bad', startedAt: NOW, until: NOW + 1000 } })).toEqual({});
  expect(migrateSave({}, 41)).toMatchObject({ saveVersion: SAVE_VERSION, routeCampaigns: {} });
  useGameStore.setState({ ownedFleets: { taxi: { count: 1, level: 0, hasDriver: false } }, activeRoutes: ['city_loop'] });
  expect(state().fightPriceWar('city_loop', 'contract')).toBe(true);
  expect((ensureStateShape(extractGameSave(state())) as any).routeCampaigns.city_loop.until).toBe(NOW + 60 * 60_000);
});
