import { normalizeWorldSnapshot } from './worldMilitary';
import type { WorldSnapshot } from './world';

test('normalizes missing or invalid troop counts for display without mutating the source', () => {
  const source = { account: { troops: { infantry: 12, armor: -1, artillery: NaN, carrier: 3 }, wounded: null },
    jobs: [{ army: { infantry: 4 } }], incoming: [{ army: null }], reports: null } as unknown as WorldSnapshot;
  const result = normalizeWorldSnapshot(source);
  expect(result.account?.troops).toEqual({ infantry: 12, armor: 0, artillery: 0, spy: 0, carrier: 3 });
  expect(result.account?.wounded).toEqual({ infantry: 0, armor: 0, artillery: 0, spy: 0 });
  expect(result.account?.available_power).toBe(48);
  expect(result.jobs[0].army).toEqual({ infantry: 4, armor: 0, artillery: 0, spy: 0 });
  expect(result.incoming[0].army.spy).toBe(0);
  expect(result.reports).toEqual([]);
  expect(source.account?.troops.armor).toBe(-1);
});
