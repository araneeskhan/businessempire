import { marchRows } from './marchList';

const T = 1_000_000;
it('splits a march into an outbound and a return leg, and only outbound attacks can be recalled', () => {
  const rows = marchRows([{ targetId: 'a', targetName: 'A', startedAt: T, returnsAt: T + 100_000, troops: 10 }], [], 60_000, T + 20_000);
  expect(rows[0]).toMatchObject({ kind: 'attack', phase: 'outbound', legEndsAt: T + 50_000, recallable: true });
  expect(rows[0].progress).toBeCloseTo(0.2);
  const later = marchRows([{ targetId: 'a', targetName: 'A', startedAt: T, returnsAt: T + 100_000, troops: 10 }], [], 60_000, T + 60_000);
  expect(later[0]).toMatchObject({ phase: 'returning', legEndsAt: T + 100_000, recallable: false });
});

it('shows a recalled march as returning, scouts as never recallable, sorted by what lands first', () => {
  const rows = marchRows(
    [{ targetId: 'a', targetName: 'A', startedAt: T, returnsAt: T + 30_000, troops: 5, recalled: true }],
    [{ targetId: 'b', targetName: 'B', returnsAt: T + 20_000, spies: 8 }], 60_000, T + 1_000);
  expect(rows.map(r => r.id)).toEqual(['spy:b', 'atk:a']);
  expect(rows[0]).toMatchObject({ kind: 'scout', recallable: false, phase: 'returning' });
  expect(rows[1]).toMatchObject({ phase: 'returning', recallable: false });
});
