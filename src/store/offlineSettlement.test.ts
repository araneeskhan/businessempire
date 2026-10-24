import { getFreshGameState, useGameStore } from './gameStore';
import { settleOfflineEarnings } from '../hooks/useOfflineEarnings';
import { OFFLINE_EFFICIENCY } from '../data/rewardTiming';
import { PROPERTY_CATALOG } from '../data/properties';
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));

beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(new Date('2026-10-22T10:00:00Z'));
  useGameStore.setState({ ...getFreshGameState(), _hasHydrated: true }, true);
});
afterEach(() => jest.useRealTimers());

it('settles a background gap exactly once without changing offline efficiency', () => {
  const now = Date.now(), property = PROPERTY_CATALOG.find(value => value.id === 'apartment')!;
  useGameStore.setState({ lastTickTime: now - 120_000, reputation: 50,
    ownedProperties: { apartment: { id: 'apartment', count: 1, upgradeLevel: 0, hasManager: false, nextCost: property.cost, upgradeCost: property.cost * 12 } } });
  const before = useGameStore.getState().money.toNumber();
  settleOfflineEarnings();
  const settled = useGameStore.getState();
  expect(settled.money.toNumber() - before).toBeCloseTo(property.baseIncome * 120 * OFFLINE_EFFICIENCY, 6);
  expect(settled.lastTickTime).toBe(now);
  settleOfflineEarnings();
  expect(useGameStore.getState().money.eq(settled.money)).toBe(true);
});

it('does not award earnings for a backwards clock or an unhydrated game', () => {
  useGameStore.setState({ lastTickTime: Date.now() + 86400_000 });
  settleOfflineEarnings();
  expect(useGameStore.getState().money.eq(5000)).toBe(true);
  useGameStore.setState({ _hasHydrated: false, lastTickTime: 1 });
  settleOfflineEarnings();
  expect(useGameStore.getState().lastTickTime).toBe(1);
});
