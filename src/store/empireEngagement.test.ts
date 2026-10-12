import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { FLEET_CATALOG, ROUTE_CATALOG } from '../data/transportation';
import { normalizeSaveFields, migrateSave, SAVE_VERSION } from './saveMigration';
import { extractGameSave } from './saveSchema';
import { supplyOffers } from '../data/empireEngagement';

const initial = useGameStore.getInitialState(), T0 = Date.UTC(2026, 9, 7, 12);
const state = () => useGameStore.getState();
beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(T0); jest.spyOn(Math, 'random').mockReturnValue(0.9);
  useGameStore.setState({ ...initial, money: D(1_000_000), totalEarned: D(0), incomePerSecond: () => D(0), tick: () => {},
    lastTickTime: T0, lastDistrictTickAt: T0, lastIndustryTick: T0, lastOperationsAt: T0, storyNextAt: T0 + 86_400_000 }, true);
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); useGameStore.setState(initial, true); });

describe('connected activity transactions', () => {
  it('settles a snapshotted booking once after save/load', () => {
    expect(state().bookVenue('stadium', 'community', 'market', 'enhanced', false, null).ok).toBe(true);
    const booking = state().venueBookings[0], cash = state().money.toNumber();
    expect(state().bookVenue('stadium', 'community', 'market', 'enhanced', false, null).ok).toBe(false);
    useGameStore.setState(normalizeSaveFields(extractGameSave(state()), { ...state() }) as Partial<ReturnType<typeof state>>);
    jest.setSystemTime(booking.dueAt);
    state().tickEmpireEngagement();
    expect(state().money.toNumber()).toBeCloseTo(cash + booking.revenue, 6);
    expect(state().venueBookings).toHaveLength(0);
    const paid = state().money.toNumber(), career = state().engagementCareer.events;
    state().tickEmpireEngagement();
    expect(state().money.toNumber()).toBe(paid); expect(state().engagementCareer.events).toBe(career);
  });
  it('limits activities and does not turn research into a cash payout', () => {
    expect(state().bookVenue('laboratory', 'housing', 'market', 'standard', false, null).ok).toBe(true);
    const booking = state().venueBookings[0], cash = state().money.toNumber();
    jest.setSystemTime(booking.dueAt); state().tickEmpireEngagement();
    expect(state().money.toNumber()).toBe(cash); expect(state().venueResearch.housing).toBe(1);
    expect(state().bookVenue('laboratory', 'housing', 'market', 'standard', false, null).ok).toBe(true);
    jest.setSystemTime(state().venueBookings[0].dueAt); state().tickEmpireEngagement();
    expect(state().bookVenue('laboratory', 'housing', 'market', 'standard', false, null).ok).toBe(false);
  });
  it('reserves real cargo and never refunds dispatch fees or allows an offer replay', () => {
    const fleet = FLEET_CATALOG[0], route = ROUTE_CATALOG.find(r => r.fleetCategory === 'all' || r.fleetCategory === fleet.category)!;
    const offer = supplyOffers(T0)[0];
    useGameStore.setState({ ownedFleets: { [fleet.id]: { count: 1, level: 0, hasDriver: false } }, activeRoutes: [route.id],
      warehouseStock: { steel: 100 }, fuelReserve: 1000 });
    expect(state().acceptSupplyOffer(offer.id, fleet.id, true).ok).toBe(true);
    expect(state().warehouseStock.steel).toBe(100 - offer.qty);
    expect(state().upgradeFleet(fleet.id)).toBe(false);
    const spentBalance = state().money.toNumber();
    expect(state().cancelSupplyDelivery(state().deliveryJobs[0].id).ok).toBe(true);
    expect(state().warehouseStock.steel).toBe(100); expect(state().money.toNumber()).toBe(spentBalance);
    expect(state().acceptSupplyOffer(offer.id, fleet.id, true).ok).toBe(false);
  });
  it('preserves four decisions and records one settlement', () => {
    useGameStore.setState({ storyArc: { id: 'arc', kind: 'supplier', stage: 0, choice: null, choices: [], spent: 0, quote: 100, openedAt: T0, dueAt: T0 + 600000 } });
    for (let i = 0; i < 3; i++) { expect(state().chooseStory('arc', 'transparent').ok).toBe(true); expect(state().storyHistory).toHaveLength(0); }
    expect(state().chooseStory('arc', 'transparent').ok).toBe(true);
    expect(state().storyHistory[0].amount).toBe(-400);
    expect(state().storyRelationships.supplier?.trust).toBe(66);
    expect(state().chooseStory('arc', 'transparent').ok).toBe(false);
    expect(state().storyHistory).toHaveLength(1);
  });
  it('adds the new fields to an older save without changing its balance', () => {
    const migrated = migrateSave({ money: '1234', ownedProperties: {} }, 38);
    expect(migrated.money).toBe('1234');
    expect(migrated).toMatchObject({ saveVersion: SAVE_VERSION, venueBookings: [], propertyFitouts: {}, storyRelationships: {} });
  });
});
