/** Home troops leave for the World only from what is actually at home, and come back on refusal. */
jest.mock('../lib/analytics', () => ({ track: jest.fn(), initAnalytics: jest.fn(), trackAppOpen: jest.fn() }));
import { useGameStore } from './gameStore';

const st = () => useGameStore.getState();
beforeEach(() => {
  useGameStore.setState({ ...useGameStore.getInitialState(),
    troops: { infantry: 100, ranged: 0, raider: 0, guard: 0, spy: 5, heavy: 0, air: 40 } } as never);
});

it('releases troops held at home and refuses more than that', () => {
  expect(st().releaseTroopsForWorld('infantry', 60)).toBe(true);
  expect(st().troops.infantry).toBe(40);
  expect(st().releaseTroopsForWorld('infantry', 41)).toBe(false);
  expect(st().troops.infantry).toBe(40);
});

it('refuses drones (no World unit) and junk counts', () => {
  expect(st().releaseTroopsForWorld('air', 10)).toBe(false);
  expect(st().releaseTroopsForWorld('infantry', 0)).toBe(false);
  expect(st().releaseTroopsForWorld('infantry', NaN)).toBe(false);
  expect(st().troops.air).toBe(40);
});

it('restores a refused transfer exactly', () => {
  expect(st().releaseTroopsForWorld('spy', 5)).toBe(true);
  st().restoreTroopsFromWorld('spy', 5);
  expect(st().troops.spy).toBe(5);
});
