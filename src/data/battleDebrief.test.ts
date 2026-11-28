import { battleLossBreakdown } from './battleDebrief';
import type { WorldReport } from './world';

test('shows recorded wounded, permanent losses and returned troops by unit', () => {
  const report = { army: { infantry: 10, armor: 2 }, wounded: { infantry: 7, armor: 1 },
    killed: { infantry: 3, armor: 1 }, returned_army: { infantry: 20, armor: 0 } } as WorldReport;
  expect(battleLossBreakdown(report)).toEqual([
    { unit: 'infantry', wounded: 7, lost: 3, returned: 20 },
    { unit: 'armor', wounded: 1, lost: 1, returned: 0 },
  ]);
});

test('does not invent wounded or returned numbers for older partial reports', () => {
  const report = { army: { infantry: 4 }, killed: { infantry: 2 } } as WorldReport;
  expect(battleLossBreakdown(report)).toEqual([{ unit: 'infantry', wounded: null, lost: 2, returned: null }]);
});
