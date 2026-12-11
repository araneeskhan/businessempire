/** The Phase 0 funnel events fire from the real actions, with buckets the server accepts. */
jest.mock('../lib/analytics', () => ({ track: jest.fn(), initAnalytics: jest.fn(), trackAppOpen: jest.fn() }));
import { track } from '../lib/analytics';
import { useGameStore } from './gameStore';
import { GAMEPLAY_BUCKETS, GAMEPLAY_EVENTS } from '../data/telemetry';
import { D } from '../lib/num';

const mocked = track as jest.Mock;
beforeEach(() => mocked.mockClear());

const apartments = { apartment: { count: 3, upgradeLevel: 0, hasManager: false, nextCost: 150, upgradeCost: 50 } };
const lastCall = () => mocked.mock.calls[mocked.mock.calls.length - 1] as [string, { bucket: string }];

it('an HQ upgrade counts the level reached', () => {
  useGameStore.setState({ hqLevel: 1, hqLegacyAccess: [], money: D(10_000), ownedProperties: apartments } as never);
  const result = useGameStore.getState().upgradeHQ();
  expect(result.ok).toBe(true);
  // One emitter: the level is counted when the construction finishes.
  expect(mocked.mock.calls.some(c => c[0] === 'hq_level_up')).toBe(false);
  useGameStore.getState().tickCityBuilds((result as { endsAt: number }).endsAt);
  expect(lastCall()).toEqual(['hq_level_up', { bucket: 'hq_2' }]);
  expect(mocked.mock.calls.filter(c => c[0] === 'hq_level_up')).toHaveLength(1);
});

it('a refused HQ upgrade counts nothing', () => {
  useGameStore.setState({ hqLevel: 1, hqLegacyAccess: [], money: D(0) } as never);
  expect(useGameStore.getState().upgradeHQ().ok).toBe(false);
  expect(mocked.mock.calls.some(c => c[0] === 'hq_level_up')).toBe(false);
});

it('a tutorial advance counts the step reached', () => {
  useGameStore.setState({ tutorialStep: 2 } as never);
  useGameStore.getState().advanceTutorial();
  expect(lastCall()).toEqual(['tutorial_step', { bucket: 'step_3' }]);
});

it('every event and bucket these actions send is on the server allow-list', () => {
  useGameStore.setState({ hqLevel: 1, hqLegacyAccess: [], money: D(10_000), ownedProperties: apartments, tutorialStep: 0 } as never);
  useGameStore.getState().upgradeHQ();
  useGameStore.getState().advanceTutorial();
  for (const [event, props] of mocked.mock.calls as [string, { bucket?: string }][]) {
    if (!['hq_level_up', 'tutorial_step'].includes(event)) continue;
    expect((GAMEPLAY_EVENTS as readonly string[]).includes(event)).toBe(true);
    expect(GAMEPLAY_BUCKETS.includes(props.bucket!)).toBe(true);
  }
});
