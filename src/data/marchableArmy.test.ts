import { marchableArmy, reserveIssue } from './worldTactics';
import type { WorldAccount } from './world';

test('formations exclude home reserves, including reserves larger than the current garrison', () => {
  const account = { troops: { infantry: 100, armor: 4, artillery: 3, spy: 2 },
    defense_reserve: { infantry: 70, armor: 8, artillery: 0, spy: 1 } } as WorldAccount;
  expect(marchableArmy(account)).toEqual({ infantry: 30, armor: 0, artillery: 3, spy: 1 });
  expect(reserveIssue(account, marchableArmy(account))).toBeNull();
  expect(reserveIssue(account, { infantry: 31, armor: 0, artillery: 0, spy: 0 })).toMatch(/70 infantry/);
});
