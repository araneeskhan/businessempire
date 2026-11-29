/** Troop tiers in the store: promotion re-checks everything; cancel refunds what was paid. */
jest.mock('../lib/analytics', () => ({ track: jest.fn(), initAnalytics: jest.fn(), trackAppOpen: jest.fn() }));
import { useGameStore } from './gameStore';
import { migrateSave } from './saveMigration';
import { promotionQuote, TIER_STAT_MULT } from '../data/troopTiers';
import { trainingCost } from '../data/troops';
import { D } from '../lib/num';

const st = () => useGameStore.getState();

beforeEach(() => {
  useGameStore.setState({ ...useGameStore.getInitialState(), money: D(1e12), hqLevel: 5, materials: 2000, fuel: 2000,
    supplies: 10_000, barracksLevel: 10, trainingQueue: [], troopTiers: {} } as never);
});

it('promotes a class, charging the quote, and refuses T3 below its HQ level', () => {
  const q = promotionQuote(1)!;
  expect(st().promoteTroopClass('infantry')).toBe(true);
  expect(st().troopTiers.infantry).toBe(2);
  expect(st().materials).toBe(2000 - q.materials);
  expect(st().promoteTroopClass('infantry')).toBe(false);
  expect(st().troopTiers.infantry).toBe(2);
});

it('the tier reaches combat mods, attacking and defending', () => {
  useGameStore.setState({ troopTiers: { guard: 2 } } as never);
  expect(st().ownSideMods(false).classMult?.guard).toBe(TIER_STAT_MULT[2]);
  expect(st().ownSideMods(true).classMult?.guard).toBe(TIER_STAT_MULT[2]);
});

it('a batch queued at T1 refunds at T1 even after a promotion', () => {
  expect(st().trainTroops('infantry', 10)).toBe(true);
  const paid = trainingCost('infantry', 10);
  expect(st().promoteTroopClass('infantry')).toBe(true);
  const before = st().money.toNumber();
  expect(st().cancelTraining(0)).toBe(true);
  expect(st().money.toNumber()).toBeCloseTo(before + Math.floor(paid.money * 0.5), 0);
});

it('an old save opens with every class at T1', () => {
  const out = migrateSave({ saveVersion: 48, troopTiers: { infantry: 7 } } as never, 48) as { troopTiers: object };
  expect(out.troopTiers).toEqual({});
});
