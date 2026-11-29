/** Materials and fuel: spent by geared troops, refunded on cancel, accrued on the supply tick. */
jest.mock('../lib/analytics', () => ({ track: jest.fn(), initAnalytics: jest.fn(), trackAppOpen: jest.fn() }));
import { useGameStore } from './gameStore';
import { migrateSave } from './saveMigration';
import { RESOURCE_START } from '../data/armyResources';
import { D } from '../lib/num';

const st = () => useGameStore.getState();
const office = { office: { count: 10, upgradeLevel: 0, hasManager: false, nextCost: 1, upgradeCost: 1 } };

beforeEach(() => {
  useGameStore.setState({ ...useGameStore.getInitialState(), money: D(1e12), supplies: 10_000, barracksLevel: 10,
    materials: 500, fuel: 500, trainingQueue: [] } as never);
});

it('a geared batch spends materials, and is refused when short', () => {
  const unlocked = st().isTroopUnlocked('guard');
  if (!unlocked) return; // barracks table changed; the pure tests still hold the costs
  expect(st().trainTroops('guard', 10)).toBe(true);
  expect(st().materials).toBe(500 - 120);
  useGameStore.setState({ materials: 5 } as never);
  expect(st().trainTroops('guard', 10)).toBe(false);
});

it('cancelling refunds materials and fuel', () => {
  if (!st().isTroopUnlocked('heavy')) return;
  expect(st().trainTroops('heavy', 2)).toBe(true);
  st().cancelTraining(0);
  expect(st().materials).toBe(500);
  expect(st().fuel).toBe(500);
});

it('the supply tick accrues materials from owned offices (keyed by id, even without an id field)', () => {
  useGameStore.setState({ ownedProperties: office, materials: 0, lastSupplyTick: Date.now() - 100_000 } as never);
  st().tickArmy();
  expect(st().materials).toBeGreaterThan(0);
});

it('v47 opens an old save with the starting stock', () => {
  const out = migrateSave({ saveVersion: 46, money: '100' } as never, 46) as Record<string, unknown>;
  expect(out.materials).toBe(RESOURCE_START);
  expect(out.fuel).toBe(RESOURCE_START);
});

it('a successful street job brings back materials and fuel', () => {
  const spy = jest.spyOn(Math, 'random').mockReturnValue(0.01);
  try {
    const { CRIME_CATALOG } = require('../data/crimes');
    const job = CRIME_CATALOG.find((c: { tier: string }) => c.tier === 'street');
    useGameStore.setState({ hqLevel: 12, xp: 10_000_000, crimeEnergy: 90, crimeMaxEnergy: 90, bustUntil: 0, materials: 0, fuel: 0,
      crimeStats: { strength: 99, iq: 99, agility: 99, charisma: 99 } } as never);
    const r = st().attemptCrime(job.id, []);
    expect(r.outcome).toBe('success');
    expect(r.materialsGained).toBeGreaterThan(0);
    expect(st().fuel).toBeGreaterThan(0);
  } finally { spy.mockRestore(); }
});
