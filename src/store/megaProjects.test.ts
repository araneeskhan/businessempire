import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { MEGA_PROJECTS_CATALOG, type MegaProjectState } from '../data/megaProjects';
import { buildNotifSnapshot } from './notificationSelector';
import { FLEET_CATALOG, ROUTE_CATALOG } from '../data/transportation';
import { normalizeOperations } from '../data/empireOperations';

const store = () => useGameStore.getState(), NOW = Date.UTC(2026, 9, 3, 12), port = MEGA_PROJECTS_CATALOG.deepwater_cargo_port;
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(NOW);
  useGameStore.setState({ money: D(100_000_000), warehouseStock: { steel: 250, refined_fuel: 120 }, warehouseTier: 4, facilities: {},
    lastIndustryTick: NOW, megaProjects: {}, politicalCapital: 100, heat: 0, caseExposure: 0, transactions: [], chronicle: [], ownedCollectibles: {},
    deliveryJobs: [], controlConvoys: [], ownedFleets: {}, activeRoutes: [], seizedFleets: [], fuelReserve: 100_000, deliveryReputation: 50, boardrooms: {} });
});
function startPort() { expect(store().startProjectStage(port.id).success).toBe(true); }
function advance(minutes: number) { jest.setSystemTime(NOW + minutes * 60_000); store().tickMegaProjects(); }
it('atomically commits cash and the whole manifest and prevents duplicate awards', () => {
  startPort(); expect(store().money.toNumber()).toBe(96_000_000); expect(store().warehouseStock).toEqual({ steel: 0, refined_fuel: 0 });
  expect(store().startProjectStage(port.id).success).toBe(false); expect(store().money.toNumber()).toBe(96_000_000);
  expect(store().transactions[0].amount).toBe(-4_000_000);
});
it('does not charge or partially consume a short manifest', () => {
  useGameStore.setState({ warehouseStock: { steel: 250, refined_fuel: 119 } });
  expect(store().startProjectStage(port.id).success).toBe(false);
  expect(store().warehouseStock).toEqual({ steel: 250, refined_fuel: 119 }); expect(store().money.toNumber()).toBe(100_000_000);
  expect(store().startProjectStage('__proto__').success).toBe(false);
});
it('cannot clear a blockade by ignoring it or passing an unknown response', () => {
  startPort(); advance(20); const before = store().megaProjects[port.id];
  expect(store().resolveProtest(port.id, 'ignore')).toBe(true); expect(store().megaProjects[port.id]).toBe(before);
  expect(store().resolveProtest(port.id, 'free' as never)).toBe(false); expect(store().megaProjects[port.id].protestStatus).toBe('active');
});
it('charges a settlement once and preserves time already paused', () => {
  startPort(); advance(20);
  expect(store().resolveProtest(port.id, 'pr')).toBe(true); expect(store().money.toNumber()).toBe(95_500_000);
  expect(store().megaProjects[port.id].stageStartedAt).toBe(NOW + 6.5 * 60_000);
  expect(store().resolveProtest(port.id, 'pr')).toBe(false); expect(store().money.toNumber()).toBe(95_500_000);
  advance(45); expect(store().claimCompletedStage(port.id)).toBe(false);
  advance(51.5); expect(store().claimCompletedStage(port.id)).toBe(true);
});
it('deducts political capital and bounds intimidation with legal exposure', () => {
  startPort(); advance(20);
  useGameStore.setState({ politicalCapital: 14, heat: 90 });
  expect(store().resolveProtest(port.id, 'pac')).toBe(false); expect(store().resolveProtest(port.id, 'heat')).toBe(false);
  useGameStore.setState({ politicalCapital: 15 }); expect(store().resolveProtest(port.id, 'pac')).toBe(true); expect(store().politicalCapital).toBe(0);
  useGameStore.setState({ megaProjects: { [port.id]: { ...store().megaProjects[port.id], protestStatus: 'active', protestStartedAt: NOW + 20 * 60_000 } }, heat: 0 });
  expect(store().resolveProtest(port.id, 'heat')).toBe(true); expect(store().heat).toBe(20); expect(store().caseExposure).toBeGreaterThan(0);
});
it('settles opposition before claims and never grants perks twice', () => {
  startPort(); jest.setSystemTime(NOW + 45 * 60_000);
  expect(store().claimCompletedStage(port.id)).toBe(false);
  jest.setSystemTime(NOW + 60 * 60_000); expect(store().claimCompletedStage(port.id)).toBe(true);
  expect(store().claimCompletedStage(port.id)).toBe(false); expect(store().megaProjects[port.id].currentStage).toBe(1);
  expect(store().getMegaProjectBuffs().exportPriceBonusPct).toBeCloseTo(0.05);
  expect(store().chronicle[0].focus).toBe('megaprojects');
});
it('cannot commission a missing schedule and never accepts a malformed stage', () => {
  const invalid: MegaProjectState = { id: port.id, status: 'constructing', currentStage: 0 };
  useGameStore.setState({ megaProjects: { [port.id]: invalid } }); expect(store().claimCompletedStage(port.id)).toBe(false);
  useGameStore.setState({ megaProjects: { [port.id]: { ...invalid, status: 'unstarted', currentStage: 0.5 } } });
  expect(store().startProjectStage(port.id).success).toBe(false);
});
it('uses the same paused and ready schedules in the notification snapshot', () => {
  startPort(); jest.setSystemTime(NOW + 20 * 60_000);
  expect(buildNotifSnapshot(store()).blockedProjectCount).toBe(1); expect(buildNotifSnapshot(store()).readyProjectCount).toBe(0);
  jest.setSystemTime(NOW + 60 * 60_000);
  expect(buildNotifSnapshot(store()).blockedProjectCount).toBe(0); expect(buildNotifSnapshot(store()).readyProjectCount).toBe(1);
});
it('caches immutable project benefits through unrelated cash updates', () => {
  const before = store().getMegaProjectBuffs();
  useGameStore.setState({ money: D(90_000_000) });
  expect(store().getMegaProjectBuffs()).toBe(before); expect(Object.isFrozen(before)).toBe(true);
  useGameStore.setState({ megaProjects: { [port.id]: { id: port.id, currentStage: 1, status: 'unstarted' } } });
  expect(store().getMegaProjectBuffs()).not.toBe(before); expect(store().getMegaProjectBuffs().exportPriceBonusPct).toBeCloseTo(0.05);
});
it('connects the orbital concession to boardroom takeover and records the control threshold', () => {
  const orbital = MEGA_PROJECTS_CATALOG.orbital_launch_complex;
  useGameStore.setState({ megaProjects: { [orbital.id]: { id: orbital.id, currentStage: 3, status: 'completed' } }, stockHoldings: { BIZX: 43_350 } });
  expect(store().getBoardroomTakeoverRequirement('BIZX')).toBe(43_350);
  expect(store().takeoverBoardroom('BIZX')).toBe(true); expect(store().boardrooms.BIZX.controlShares).toBe(43_350);
});
it('applies the port transit perk at dispatch and keeps decisions inside the trip', () => {
  const vehicle = FLEET_CATALOG.find(f => f.category === 'air')!, route = ROUTE_CATALOG.find(r => r.fleetCategory === 'air')!;
  useGameStore.setState({ megaProjects: { [port.id]: { id: port.id, currentStage: 3, status: 'completed' } },
    ownedFleets: { [vehicle.id]: { count: 1, level: 1, hasDriver: false } }, activeRoutes: [route.id], warehouseStock: { steel: 5 } });
  expect(store().dispatchDelivery('steel', 5, vehicle.id, true).ok).toBe(true);
  const job = store().deliveryJobs[0]; expect(job.dueAt - job.startedAt).toBe(67_500); expect(job.decisionEndsAt).toBeLessThanOrEqual(job.dueAt);
  expect(normalizeOperations({ deliveryJobs: [job] }).deliveryJobs).toEqual([job]);
});
