import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { seasonWindow } from '../data/season';
import { buildNotifSnapshot } from './notificationSelector';

const initial = useGameStore.getInitialState();
const state = () => useGameStore.getState();
const start = seasonWindow(144).startsAt;

beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(start + 1000);
  useGameStore.setState({ ...initial, seasonId: 144, seasonAnchorEarned: 5000,
    totalEarned: D(1e9 + 5000), money: D(1e9), seasonClaimedTiers: [],
    seasonTitles: [], seasonHistory: [], ownedCollectibles: {}, unlockedAchievements: ['earn_1k'] }, true);
});
afterEach(() => jest.useRealTimers());

it('claims reached rewards once without printing cash', () => {
  const money = state().money;
  for (const tier of state().seasonClaimable()) expect(state().claimSeasonTier(tier)).toBe(true);
  expect(state().seasonClaimedTiers).toEqual(['bronze', 'silver', 'gold']);
  expect(state().seasonTitles).toEqual(['Contender', 'Operator', 'Magnate']);
  expect(state().ownedCollectibles.trophy_sovereign_seal).toBeDefined();
  expect(state().claimSeasonTier('gold')).toBe(false);
  expect(state().money).toBe(money);
});

it('rolls the ledger before accepting a stale reward claim', () => {
  jest.setSystemTime(seasonWindow(145).startsAt);
  expect(state().seasonScoreNow()).toBe(0);
  expect(buildNotifSnapshot(state(), Date.now()).claimableSeasonTiers).toBe(0);
  expect(state().claimSeasonTier('gold')).toBe(false);
  expect(state().seasonId).toBe(145);
  expect(state().seasonHistory[0].score).toBe(1e9);
  expect(state().seasonScoreNow()).toBe(0);
});

it('does not reopen rewards by moving the device date backwards', () => {
  state().claimSeasonTier('gold');
  jest.setSystemTime(seasonWindow(143).startsAt);
  state().tickSeason();
  expect(state().seasonId).toBe(144);
  expect(state().claimSeasonTier('gold')).toBe(false);
  expect(state().seasonTitles).toEqual(['Magnate']);
  expect(state().seasonHistory).toHaveLength(0);
});

it('keeps weekly earned progress through a prestige reset', () => {
  useGameStore.setState({ money: D(2e12) });
  const score = state().seasonScoreNow();
  state().prestige();
  expect(state().prestigeCount).toBe(1);
  expect(state().totalEarned.toNumber()).toBe(5000);
  expect(state().seasonScoreNow()).toBe(score);
});

it('keeps archived rank and results finite and idempotent', () => {
  state().noteSeasonRank(2); state().noteSeasonRank(3); state().noteSeasonRank(NaN);
  expect(state().seasonBestRank).toBe(2);
  jest.setSystemTime(seasonWindow(145).startsAt);
  state().tickSeason(); state().tickSeason();
  expect(state().seasonHistory).toHaveLength(1);
  expect(state().seasonHistory[0].rank).toBe(2);
});
