/** The city wall: bought on the HQ spine, helps only when defending at home. */
jest.mock('../lib/analytics', () => ({ track: jest.fn(), initAnalytics: jest.fn(), trackAppOpen: jest.fn() }));
import { useGameStore } from './gameStore';
import { migrateSave } from './saveMigration';
import { WALL_LEVELS, wallDefenseBonus } from '../data/cityWall';
import { wallBuildSeconds } from '../data/cityBuilder';
import { D } from '../lib/num';

const st = () => useGameStore.getState();

beforeEach(() => {
  useGameStore.setState({ ...useGameStore.getInitialState(), money: D(1e9), hqLevel: 3, wallLevel: 0 } as never);
});

it('builds a level on a timer, charging its cost up front, and refuses above the HQ level', () => {
  expect(st().buildWall()).toBe(true);
  expect(st().money.toNumber()).toBeCloseTo(1e9 - WALL_LEVELS[0].cost, 0);
  expect(st().wallLevel).toBe(0);                   // the level lands when the timer ends
  const job = st().cityBuilds.find(b => b.kind === 'wall')!;
  expect(job.endsAt - job.startedAt).toBe(wallBuildSeconds(1) * 1000);
  expect(st().buildWall()).toBe(false);             // already under construction
  st().tickCityBuilds(job.endsAt);
  expect(st().wallLevel).toBe(1);
  expect(st().cityBuilds).toHaveLength(0);
  expect(st().buildWall()).toBe(false); // level 2 needs HQ 4
  useGameStore.setState({ hqLevel: 4, money: D(0) } as never);
  expect(st().buildWall()).toBe(false); // no cash
  expect(st().wallLevel).toBe(1);
});

it('adds defense at home only', () => {
  const before = st().ownSideMods(true).defenseMult;
  const away = st().ownSideMods(false).defenseMult;
  useGameStore.setState({ wallLevel: 3 } as never);
  expect(st().ownSideMods(true).defenseMult).toBeCloseTo(before + wallDefenseBonus(3));
  expect(st().ownSideMods(false).defenseMult).toBeCloseTo(away);
});

it('an old save opens with no wall', () => {
  const out = migrateSave({ saveVersion: 47, wallLevel: 'x' } as never, 47) as { wallLevel: number };
  expect(out.wallLevel).toBe(0);
});
