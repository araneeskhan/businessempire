import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { CEO_EVENT_BY_ID, drawCeoEvent } from '../data/ceoEvents';
import { freshEventCareer, EVENT_RESPONSE_MS, normalizeEventCareer } from '../data/empireEvents';
import { ensureStateShape, migrateSave, SAVE_VERSION } from './saveMigration';
import { newDistrictState } from '../data/livingDistricts';

const NOW = 1_800_000_000_000;
const apartment = { id: 'apartment', count: 1, upgradeLevel: 0, hasManager: false, upgradeCost: 100, nextCost: 150, condition: 70 };

beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(NOW);
  useGameStore.setState({ ...useGameStore.getInitialState(), money: D(100_000),
    incomePerSecond: () => D(2), activeCeoEvent: null, completedCeoEventIds: [], lastCeoEventTime: 0,
    ceoEventOpenedAt: 0, ceoEventExpiresAt: 0, ceoEventIncomeSnapshot: 0,
    eventCareer: freshEventCareer(), eventReports: [], ownedProperties: { apartment },
    livingDistricts: { civic_quarter: newDistrictState() },
    _checkAchievements: () => {},
  });
});

function offer(id: string) {
  useGameStore.setState({ activeCeoEvent: CEO_EVENT_BY_ID[id], ceoEventOpenedAt: NOW,
    ceoEventExpiresAt: NOW + EVENT_RESPONSE_MS, ceoEventIncomeSnapshot: 2 });
}

describe('empire event lifecycle', () => {
  it('offers the scripted introduction once without random payouts', () => {
    useGameStore.getState().tryFireCeoEvent();
    expect(useGameStore.getState().activeCeoEvent?.id).toBe('empire_debut');
    expect(useGameStore.getState().respondToCeoEvent(true, 'empire_debut')).toBe(true);
    expect(useGameStore.getState().eventCareer.resolved).toBe(1);
    expect(useGameStore.getState().eventCareer.byType.business).toBe(1);
    expect(useGameStore.getState().respondToCeoEvent(true, 'empire_debut')).toBe(false);
    expect(drawCeoEvent([], () => 0)?.id).not.toBe('empire_debut');
  });

  it('charges the quoted income rate, not a later inflated rate', () => {
    offer('tenant_assembly');
    useGameStore.setState({ incomePerSecond: () => D(1000) });
    const before = useGameStore.getState().money;
    expect(useGameStore.getState().respondToCeoEvent(true, 'tenant_assembly')).toBe(true);
    expect(useGameStore.getState().money.eq(before.subtract(180))).toBe(true);
    expect(useGameStore.getState().livingDistricts.civic_quarter?.occupancy).toBe(79);
    expect(useGameStore.getState().eventReports[0].kind).toBe('district');
  });

  it('rejects unaffordable choices without granting their benefits', () => {
    offer('tenant_assembly');
    useGameStore.setState({ money: D(20) });
    expect(useGameStore.getState().respondToCeoEvent(true)).toBe(false);
    expect(useGameStore.getState().money.toNumber()).toBe(20);
    expect(useGameStore.getState().livingDistricts.civic_quarter?.occupancy).toBe(72);
    expect(useGameStore.getState().eventCareer.resolved).toBe(0);
    expect(useGameStore.getState().respondToCeoEvent(false)).toBe(true);
  });

  it('supports a third negotiated choice', () => {
    offer('tenant_assembly');
    expect(useGameStore.getState().respondToCeoEvent('alternate')).toBe(true);
    expect(useGameStore.getState().livingDistricts.civic_quarter?.occupancy).toBe(75);
    expect(useGameStore.getState().eventReports[0].choice).toBe('Negotiate phased work');
  });

  it('lets an unanswered offer pass without applying its decline penalties', () => {
    offer('tenant_assembly');
    const before = useGameStore.getState();
    expect(before.expireCeoEvent(NOW + EVENT_RESPONSE_MS)).toBe(true);
    expect(useGameStore.getState().money.eq(before.money)).toBe(true);
    expect(useGameStore.getState().livingDistricts.civic_quarter?.occupancy).toBe(72);
    expect(useGameStore.getState().eventReports[0].outcome).toBe('passed');
    expect(useGameStore.getState().expireCeoEvent(NOW + EVENT_RESPONSE_MS)).toBe(false);
  });

  it('does not apply district effects to unowned neighborhoods', () => {
    offer('tenant_assembly');
    useGameStore.getState().respondToCeoEvent(true);
    expect(useGameStore.getState().livingDistricts.financial_hub).toBeUndefined();
  });

  it('restores canonical effects from a serialized active briefing', () => {
    const active = { ...CEO_EVENT_BY_ID.tenant_assembly, accept: { label: 'Forged', effects: [] } };
    const restored = ensureStateShape({ activeCeoEvent: active });
    expect(restored.activeCeoEvent).toEqual(CEO_EVENT_BY_ID.tenant_assembly);
    expect(normalizeEventCareer({ resolved: 9999, byType: { business: 2, legal: 1 } }).resolved).toBe(3);
    const migrated = migrateSave({}, 30);
    expect(migrated.saveVersion).toBe(SAVE_VERSION);
    expect(migrated.eventReports).toEqual([]);
    expect(migrated.eventCareer).toEqual(freshEventCareer());
  });
});
