import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { creditTaxIncome, settleTaxOffice, taxPolicy } from './taxOffice';
import { freshTaxPeriod, normalizeTaxOffice, TAX_REVIEW_MS, taxBalance } from '../data/taxFiling';
import { GARNISH_RATE, TAX_PERIOD_MS } from '../data/tax';
import { FRONT_CATALOG } from '../data/frontBusinesses';
import { LEGISLATIVE_BILLS } from '../data/politics';
import { getHavenTreatyStatus } from '../data/offshoreHavens';
import { migrateSave, normalizeSaveFields } from './saveMigration';
import { extractGameSave } from './saveSchema';
import type { GameState } from './types';

const NOW = Date.UTC(2026, 9, 5, 12), initial = useGameStore.getState();
const state = () => useGameStore.getState();
const snapshot = () => state() as unknown as Record<string, unknown>;
const seedBill = (bill: number, overrides: Partial<GameState> = {}) => useGameStore.setState({
  taxPeriod: { ...freshTaxPeriod(NOW), assessed: bill }, taxBillAmount: bill, ...overrides,
});
function earn(amount: number, from = NOW, to = NOW + 1000, efficiency = 1) {
  const result = creditTaxIncome(state(), amount, from, to, efficiency);
  useGameStore.setState(result.patch);
  return result;
}
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(NOW);
  useGameStore.setState({ ...initial, money: D(100_000), totalEarned: D(0), govTrust: 50,
    taxPeriod: freshTaxPeriod(NOW), taxDueAt: NOW + TAX_PERIOD_MS, taxBillAmount: 0,
    taxAutoPay: true, taxArrears: 0, totalTaxPaid: 0, taxStreak: 0, taxReceipts: [],
    legalNotifications: [], transactions: [], suspicionPoints: 0, auditActive: false, auditEndsAt: 0,
    ownedFronts: {}, incorporatedHavens: {}, enactedBills: [], factionReputation: { gov: 0, mafia: 0, public: 0 },
    lastTickTime: NOW, lastFrontIncomeAt: NOW, lastVaultInterestTick: NOW, lastLifestyleCheck: NOW,
    lastSuspicionDecay: NOW, lastTrustPassiveTick: NOW, legalVaultBalance: 0,
    complianceReview: null, activeLegalCase: null, activeWaivers: [],
  });
});

it('assesses actual credited profit, not a full hour forecast', () => {
  earn(1000);
  expect(state().taxBillAmount).toBe(60);
  expect(state().taxPeriod?.earned).toBe(1000);
  expect(state().money.toNumber()).toBe(101_000);
  expect(state().totalTaxPaid).toBe(0);
});
it('retains fractional assessment until enough tax has accrued', () => {
  for (let i = 0; i < 100; i++) earn(0.25, NOW + i * 1000, NOW + (i + 1) * 1000);
  expect(state().taxPeriod?.assessed).toBeCloseTo(1.5);
  expect(state().taxBillAmount).toBe(1);
});
it('preserves an existing assessment and partial payment while taxing new income at the lower rate', () => {
  seedBill(2000);
  state().payTax(500);
  earn(1000);
  expect(state().taxPeriod).toMatchObject({ assessed: 2060, paid: 500, earned: 1000 });
  expect(state().taxBillAmount).toBe(1560);
  expect(state().totalTaxPaid).toBe(500);
  expect(state().money.toNumber()).toBe(100_500);
  expect(state().taxDueAt).toBe(NOW + TAX_PERIOD_MS);
});
it('does not change deadlines or farm trust through advance or partial payments', () => {
  seedBill(1000);
  expect(state().payTax(400)).toBe(true);
  expect(state().taxBillAmount).toBe(600);
  expect(state().payTax(600)).toBe(true);
  expect(state().payTax(1000)).toBe(false);
  expect(state().taxDueAt).toBe(NOW + TAX_PERIOD_MS);
  expect(state().taxStreak).toBe(0);
  expect(state().govTrust).toBe(50);
  jest.setSystemTime(NOW + TAX_PERIOD_MS); state().tickTaxOffice(); state().tickTaxOffice();
  expect(state().taxStreak).toBe(1);
  expect(state().govTrust).toBe(55);
  expect(state().taxReceipts).toHaveLength(1);
  expect(state().taxReceipts[0].paid).toBe(1000);
  expect(state().totalTaxPaid).toBe(1000);
});
it('automatically pays once without a late fee and skips empty offline hours', () => {
  seedBill(1000);
  jest.setSystemTime(NOW + 12 * TAX_PERIOD_MS); state().tickTaxOffice(); state().tickTaxOffice();
  expect(state().money.toNumber()).toBe(99_000);
  expect(state().taxDueAt).toBe(NOW + 13 * TAX_PERIOD_MS);
  expect(state().taxReceipts).toHaveLength(1);
  expect(state().taxReceipts[0]).toMatchObject({ paid: 1000, penalty: 0, status: 'automatic' });
  expect(state().taxStreak).toBe(1);
});
it('charges only the uncovered balance when automatic filing is short', () => {
  seedBill(1000, { money: D(500) });
  jest.setSystemTime(NOW + TAX_PERIOD_MS); state().tickTaxOffice();
  expect(state().money.toNumber()).toBe(0);
  expect(state().taxArrears).toBe(525);
  expect(state().taxReceipts[0]).toMatchObject({ paid: 500, penalty: 25, debt: 525 });
});
it('cannot bypass the late fee by manually paying or changing modes after the deadline', () => {
  seedBill(1000, { taxAutoPay: false });
  jest.setSystemTime(NOW + TAX_PERIOD_MS);
  expect(state().payTax(1000)).toBe(false);
  state().setTaxAutoPay(true);
  expect(state().money.toNumber()).toBe(98_950);
  expect(state().taxReceipts[0]).toMatchObject({ paid: 1050, penalty: 50, status: 'late' });
  expect(state().taxStreak).toBe(0);
});
it('caps withholding at the remaining debt and credits both sides atomically', () => {
  useGameStore.setState({ taxArrears: 10 });
  const first = earn(100);
  expect(first.net).toBe(90); expect(first.withheld).toBe(10);
  expect(state().taxArrears).toBe(0); expect(state().totalTaxPaid).toBe(10);
  expect(state().money.toNumber()).toBe(100_090);
  expect(earn(100, NOW + 1000, NOW + 2000).net).toBe(100);
});
it('does not forgive debt during idle legal ticks or empty offline time', () => {
  useGameStore.setState({ taxArrears: 500 });
  jest.setSystemTime(NOW + 8 * TAX_PERIOD_MS); state().processLegalTick();
  earn(0, NOW + 8 * TAX_PERIOD_MS, NOW + 9 * TAX_PERIOD_MS);
  expect(state().taxArrears).toBe(500); expect(state().totalTaxPaid).toBe(0);
  expect(state().taxReceipts).toHaveLength(0);
});
it('withholds only from the reduced offline income actually credited', () => {
  useGameStore.setState({ taxArrears: 10_000 });
  const result = earn(1000 * 0.0125, NOW, NOW + 30 * 60_000, 0.0125);
  expect(result.withheld).toBe(2.5);
  expect(state().taxArrears).toBe(9997.5);
  expect(state().money.toNumber()).toBe(100_010);
});
it('splits earnings into the right filing across a deadline', () => {
  useGameStore.setState({ taxDueAt: NOW + 1000 });
  earn(10_000, NOW, NOW + 2000);
  expect(state().taxReceipts[0]).toMatchObject({ earned: 5000, paid: 300 });
  expect(state().taxPeriod?.earned).toBe(5000);
  expect(state().taxBillAmount).toBe(300);
  expect(state().money.toNumber()).toBe(109_700);
});
it('uses actual property completion times rather than spreading offline profit into an earlier filing', () => {
  useGameStore.setState({ taxDueAt: NOW + 1000 });
  const credit = creditTaxIncome(state(), 10_000, NOW, NOW + 2000, 0.0125, 'cash',
    (from, to) => Math.max(0, to - Math.max(from, NOW + 1000)) * 10);
  useGameStore.setState(credit.patch);
  expect(state().taxReceipts).toHaveLength(0);
  expect(state().taxPeriod?.earned).toBe(10_000);
  expect(state().taxBillAmount).toBe(600);
});
it('applies proportional front allowance and shared government, haven, and legislation reductions', () => {
  const front = FRONT_CATALOG.find(f => f.taxShieldPerHour > 0)!;
  const bill = Object.values(LEGISLATIVE_BILLS).find(b => (b.taxCutPct ?? 0) > 0)!;
  useGameStore.setState({ ownedFronts: { [front.id]: { level: 1, launderUsedToday: 0, lastDayReset: NOW } },
    factionReputation: { ...state().factionReputation, gov: 50 },
    enactedBills: [{ billId: bill.id, expiresAt: NOW + TAX_PERIOD_MS }],
    incorporatedHavens: { caymans: { active: true, incorporatedAt: NOW, routingPct: 0.3, vaultBalance: 0 } } });
  const treaty = getHavenTreatyStatus('caymans', NOW).isExposed ? 0.5 : 1;
  const policy = taxPolicy(state(), NOW);
  expect(policy.rate).toBeCloseTo(0.06 * 0.9 * (1 - 0.1 * treaty) * (1 - bill.taxCutPct!));
  earn(100_000, NOW, NOW + 60_000);
  const shelter = Math.min(100_000, front.taxShieldPerHour / 60 + 100_000 * 0.3 * treaty);
  expect(state().taxPeriod?.sheltered).toBeCloseTo(shelter);
  expect(state().taxBillAmount).toBe(Math.floor((100_000 - shelter) * policy.rate));
});
it('stops applying a legislative tax cut at its expiry within offline earnings', () => {
  const bill = Object.values(LEGISLATIVE_BILLS).find(b => (b.taxCutPct ?? 0) > 0)!;
  useGameStore.setState({ enactedBills: [{ billId: bill.id, expiresAt: NOW + 1000 }] });
  earn(10_000, NOW, NOW + 2000);
  expect(state().taxPeriod?.assessed).toBeCloseTo(5000 * 0.06 * (1 - bill.taxCutPct!) + 5000 * 0.06);
});
it('charges records counsel once and applies only a bounded filing credit', () => {
  seedBill(2000);
  expect(state().startTaxReview().ok).toBe(true);
  expect(state().startTaxReview().ok).toBe(false);
  expect(state().money.toNumber()).toBe(99_960);
  expect(state().startComplianceReview().ok).toBe(false);
  jest.setSystemTime(NOW + TAX_REVIEW_MS); state().tickTaxOffice(); state().tickTaxOffice();
  expect(state().taxBillAmount).toBe(1840);
  expect(state().taxPeriod?.review?.completed).toBe(true);
  expect(state().taxPeriod?.credit).toBe(160);
  expect(state().totalTaxPaid).toBe(0);
});
it('does not turn a prepaid records review into a cash refund', () => {
  seedBill(2000); state().startTaxReview(); state().payTax(2000);
  const cash = state().money.toNumber();
  jest.setSystemTime(NOW + TAX_REVIEW_MS); state().tickTaxOffice();
  expect(state().money.toNumber()).toBe(cash);
  expect(state().taxPeriod?.credit).toBe(0);
  expect(state().taxBillAmount).toBe(0);
});
it('does not restart active audits and permits debt payments during audits', () => {
  seedBill(1000, { money: D(0), taxArrears: 6000 });
  jest.setSystemTime(NOW + TAX_PERIOD_MS); state().tickTaxOffice();
  const endsAt = state().auditEndsAt;
  expect(state().auditActive).toBe(true);
  jest.setSystemTime(NOW + TAX_PERIOD_MS + 60_000); state().processLegalTick();
  expect(state().auditEndsAt).toBe(endsAt);
  useGameStore.setState({ money: D(100) });
  expect(state().payTaxArrears(1000)).toBe(100);
  expect(state().taxArrears).toBe(6950);
});
it('does not accrue frozen vault interest retroactively after an audit', () => {
  useGameStore.setState({ auditActive: true, auditEndsAt: NOW + TAX_PERIOD_MS, legalVaultBalance: 100_000 });
  jest.setSystemTime(NOW + TAX_PERIOD_MS); state().processLegalTick(); state().processLegalTick();
  expect(state().auditActive).toBe(false);
  expect(state().legalVaultBalance).toBe(100_000);
});
it('does not reward frozen interest after paying an audit settlement early', () => {
  useGameStore.setState({ auditActive: true, auditEndsAt: NOW + 8 * TAX_PERIOD_MS, legalVaultBalance: 100_000 });
  jest.setSystemTime(NOW + 2 * TAX_PERIOD_MS);
  expect(state().payAuditFine()).toBe(true); state().processLegalTick();
  expect(state().legalVaultBalance).toBe(100_000);
});
it('settles vault interest against the old principal before a deposit', () => {
  useGameStore.setState({ legalVaultBalance: 100_000 });
  jest.setSystemTime(NOW + TAX_PERIOD_MS / 2);
  expect(state().depositToVault(10_000)).toBe(true);
  expect(state().legalVaultBalance).toBeCloseTo(108_000 + 100_000 * 0.01 / 48);
  expect(state().taxPeriod?.earned).toBeCloseTo(100_000 * 0.01 / 48);
  expect(state().lastVaultInterestTick).toBe(NOW + TAX_PERIOD_MS / 2);
});
it('credits interest and debt withholding before withdrawing the principal', () => {
  useGameStore.setState({ legalVaultBalance: 100_000, taxArrears: 100 });
  jest.setSystemTime(NOW + TAX_PERIOD_MS / 2);
  expect(state().withdrawFromVault(1000)).toBe(true);
  const gross = 100_000 * 0.01 / 48;
  expect(state().legalVaultBalance).toBeCloseTo(99_000 + gross * (1 - GARNISH_RATE));
  expect(state().taxArrears).toBeCloseTo(100 - gross * GARNISH_RATE);
  expect(state().totalTaxPaid).toBeCloseTo(gross * GARNISH_RATE);
  expect(state().money.toNumber()).toBe(100_800);
});
it('keeps earned tax liabilities through prestige', () => {
  seedBill(2000, { money: D(1e13), taxArrears: 1000 }); state().prestige();
  expect(state().prestigeCount).toBe(initial.prestigeCount + 1);
  expect(state().taxBillAmount).toBe(2000); expect(state().taxArrears).toBe(1000);
  expect(state().taxDueAt).toBe(NOW + TAX_PERIOD_MS);
});
it('preserves a legacy assessment once and saves the new ledger across round-trips', () => {
  const migrated = migrateSave({ saveVersion: 36, taxBillAmount: 2000, taxDueAt: NOW + TAX_PERIOD_MS, taxArrears: 100 }, 36);
  expect(migrated.taxPeriod).toMatchObject({ assessed: 2000, legacy: true });
  useGameStore.setState(normalizeSaveFields(migrated, snapshot()) as Partial<GameState>);
  state().payTax(500);
  const save = JSON.parse(JSON.stringify(extractGameSave(state())));
  const loaded = normalizeSaveFields(save, snapshot()) as unknown as GameState;
  expect(loaded.taxBillAmount).toBe(1500); expect(loaded.taxArrears).toBe(100);
  expect(taxBalance(loaded.taxPeriod!)).toBe(1500);
});
it('does not inherit another local empire tax records from a partial cloud save', () => {
  seedBill(2000); state().startTaxReview();
  const result = normalizeSaveFields({ taxBillAmount: 500, taxDueAt: NOW + TAX_PERIOD_MS }, snapshot());
  expect(result.taxPeriod).toMatchObject({ assessed: 500, review: null, legacy: true });
  expect(result.taxReceipts).toEqual([]);
  useGameStore.setState({ taxArrears: 200, totalTaxPaid: 9000, taxStreak: 10 });
  const empty = normalizeSaveFields({ money: '5000' }, snapshot());
  expect(empty).toMatchObject({ taxBillAmount: 0, taxArrears: 0, taxStreak: 0, totalTaxPaid: 0 });
});
it('does not apply discounts from unknown or prototype-named havens', () => {
  useGameStore.setState({ incorporatedHavens: JSON.parse('{"__proto__":{"active":true,"routingPct":1,"vaultBalance":0}}') });
  expect(taxPolicy(state(), NOW).routing).toBe(0);
  earn(1000); expect(state().taxBillAmount).toBe(60);
});
it('recovers malformed tax fields without negative balances or NaN', () => {
  const result = normalizeTaxOffice({ taxBillAmount: 100, taxPeriod: { assessed: NaN }, taxDueAt: NaN, taxArrears: -50 }, NOW);
  expect(result.taxBillAmount).toBe(100); expect(result.taxArrears).toBe(0);
  expect(result.taxDueAt).toBe(NOW + TAX_PERIOD_MS);
});
it('cannot extend a closed filing through a rewarded ad', () => {
  seedBill(1000); jest.setSystemTime(NOW + TAX_PERIOD_MS);
  expect(state().grantBoost('taxExtension')).toBe(false);
  expect(state().totalTaxPaid).toBe(1000);
  expect(state().taxDueAt).toBe(NOW + 2 * TAX_PERIOD_MS);
});
it('leaves zero-income state untouched when no filing deadline or task is ready', () => {
  expect(creditTaxIncome(state(), 0, NOW, NOW + 1000).patch).toEqual({});
  expect(settleTaxOffice(state(), NOW)).toEqual({});
});

it('does not trigger a new audit after a fully paid filing when old arrears remain', () => {
  seedBill(1000, { money: D(1000), taxArrears: 12_000 });
  jest.setSystemTime(NOW + TAX_PERIOD_MS);
  state().tickTaxOffice();
  expect(state().taxReceipts[0]).toMatchObject({ status: 'automatic', paid: 1000, debt: 0 });
  expect(state().taxArrears).toBe(12_000);
  expect(state().auditActive).toBe(false);
});
