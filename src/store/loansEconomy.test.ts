/** The loan desk can no longer print money or buy HQ net-worth requirements. */
import { useGameStore } from './gameStore';
const netWorthOf = () => useGameStore.getState().netWorth();
import { D } from '../lib/num';
import { LOAN_TERM_MS } from '../data/loans';

const apartment = { id: 'apartment', count: 20, upgradeLevel: 0, hasManager: false, nextCost: 1000, upgradeCost: 100 };

beforeEach(() => {
  useGameStore.setState({ money: D(1_000_000), loans: [], recentLoanTimestamps: [], ownedProperties: { apartment } } as never);
});

it('borrowing does not raise net worth', () => {
  const before = netWorthOf();
  expect(useGameStore.getState().takeLoan('premium')).toBe(true);
  const after = netWorthOf();
  const loan = useGameStore.getState().loans[0];
  // Cash went up by the principal, debt by principal + interest: net worth falls by the interest.
  expect(after).toBeCloseTo(before - (loan.totalDue - loan.principal), 0);
});

it('a second loan is the same size as the first (no feedback loop)', () => {
  const s = useGameStore.getState();
  s.takeLoan('quick');
  const first = useGameStore.getState().loans[0].principal;
  useGameStore.setState({ loans: [], recentLoanTimestamps: [] } as never);
  useGameStore.getState().takeLoan('quick');
  expect(useGameStore.getState().loans[0].principal).toBe(first);
});

it('the same kind of loan cannot be taken twice', () => {
  expect(useGameStore.getState().takeLoan('quick')).toBe(true);
  expect(useGameStore.getState().takeLoan('quick')).toBe(false);
});

it('a due loan is collected from cash by the game tick', () => {
  useGameStore.getState().takeLoan('quick');
  const loan = useGameStore.getState().loans[0];
  useGameStore.setState({ loans: [{ ...loan, dueAt: Date.now() - 1 }], money: D(10e9) } as never);
  useGameStore.getState().tick();
  expect(useGameStore.getState().loans).toHaveLength(0);
  expect(LOAN_TERM_MS).toBeGreaterThan(0);
});
