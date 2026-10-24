import { armyPriority, armyRoster } from './armyRoster';
import { emptyWorldArmy, type WorldJob } from './world';
const account = { troops: { ...emptyWorldArmy(), infantry: 20, spy: 2 }, wounded: { ...emptyWorldArmy(), infantry: 3 } };
const job = (id: string, kind: WorldJob['kind'], count = 5): WorldJob => ({ id, kind, status: 'outbound',
  army: { ...emptyWorldArmy(), infantry: count }, started_at: '2026-10-18T10:00:00Z', due_at: '2026-10-18T10:01:00Z',
  target_code: null, target_name: '', from_x: 0, from_y: 0, to_x: 1, to_y: 1 });
it('separates living troops, capacity reservations and patients in treatment', () => {
  const roster = armyRoster(account, [job('t', 'train'), job('h', 'heal', 2), job('m', 'raid', 7)]);
  expect(roster).toMatchObject({ ready: 22, training: 5, wounded: 3, healing: 2, marching: 7, living: 34, capacityUsed: 39,
    basePower: 130, readyCombatPower: 80 });
  expect(roster.units.infantry).toEqual({ ready: 20, training: 5, wounded: 3, healing: 2, marching: 7, living: 32 });
});
it('does not count incoming missions, duplicates, finished jobs or upgrades as deployed soldiers', () => {
  const raid = job('m', 'raid');
  expect(armyRoster(account, [raid, raid, { ...job('c', 'train'), status: 'completed' as any }, job('u', 'upgrade')]))
    .toMatchObject({ marching: 5, training: 0, living: 30 });
});
it('conserves the living total when training graduates, healing completes and marches return', () => {
  const initial = armyRoster(account, [job('t', 'train', 4), job('h', 'heal', 2), job('m', 'raid', 5)]);
  const final = armyRoster({ ...account, troops: { ...account.troops, infantry: 31 } }, []);
  expect(final.living).toBe(initial.living + initial.training);
  expect(final.capacityUsed).toBe(initial.capacityUsed);
});
it('prioritizes hostile arrivals, then untreated wounds, and never enables a raid', () => {
  const roster = armyRoster(account, []);
  expect(armyPriority(roster, [job('attack', 'raid')])).toBe('incoming');
  expect(armyPriority(roster, [job('duel', 'duel')])).toBe('medical');
  const empty = armyRoster({ troops: emptyWorldArmy(), wounded: emptyWorldArmy() }, []);
  expect(armyPriority(empty, [])).toBe('recruit');
  expect(armyPriority({ ...empty, training: 5 }, [])).toBe('training');
  expect(armyPriority({ ...empty, ready: 5 }, [])).toBe('map');
});
