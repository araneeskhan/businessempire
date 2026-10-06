import { GARNISH_RATE, TAX_PERIOD_MS } from './tax';

export const TAX_RECORD_LIMIT = 24;
export const TAX_REVIEW_MS = 45_000;
export interface TaxReview {
  startedAt: number; completesAt: number; fee: number; maximumCredit: number; completed: boolean;
}
export interface TaxPeriod {
  startedAt: number; earned: number; sheltered: number; taxable: number;
  assessed: number; paid: number; credit: number; legacy: boolean; review: TaxReview | null;
}
export interface TaxReceipt {
  id: string; startedAt: number; filedAt: number; earned: number; sheltered: number;
  assessed: number; credit: number; paid: number; penalty: number; debt: number;
  status: 'paid' | 'automatic' | 'late' | 'debt';
}
export const taxAmount = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
// Preserve whole-dollar boundaries after repeated fractional accruals.
export const taxUnits = (value: number) => {
  const amount = taxAmount(value);
  return Math.floor(amount + 1e-7);
};
export const taxBalance = (period: TaxPeriod) => Math.max(0, taxUnits(period.assessed - period.credit) - period.paid);
export const freshTaxPeriod = (startedAt: number, carriedBill = 0): TaxPeriod => ({
  startedAt, earned: 0, sheltered: 0, taxable: 0, assessed: taxAmount(carriedBill),
  paid: 0, credit: 0, legacy: carriedBill > 0, review: null,
});

/** Recover debt only from income being credited, capped at the debt itself. */
export function withholdTaxDebt(earned: number, arrears: number) {
  const gross = taxAmount(earned), debt = taxAmount(arrears);
  const withheld = Math.min(debt, gross * GARNISH_RATE);
  return { gross, withheld, net: gross - withheld, remaining: Math.max(0, debt - withheld) };
}

export function taxReviewQuote(balance: number) {
  const maximumCredit = taxUnits(taxAmount(balance) * 0.08);
  const fee = Math.max(20, Math.ceil(maximumCredit * 0.25));
  return { maximumCredit, fee, saving: Math.max(0, maximumCredit - fee) };
}

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const numeric = ['earned', 'sheltered', 'taxable', 'assessed', 'paid', 'credit'] as const;
export function normalizeTaxOffice(raw: Record<string, unknown>, now: number): Record<string, unknown> {
  const due = finite(raw.taxDueAt) && raw.taxDueAt > 0 ? raw.taxDueAt : now + TAX_PERIOD_MS;
  const bill = finite(raw.taxBillAmount) ? raw.taxBillAmount : 0;
  const saved = raw.taxPeriod;
  const valid = object(saved) && finite(saved.startedAt) && saved.startedAt < due && numeric.every(key => finite(saved[key]));
  const period = valid ? { ...saved } as unknown as TaxPeriod : freshTaxPeriod(Math.max(0, due - TAX_PERIOD_MS), bill);
  period.legacy = period.legacy === true;
  const review = period.review;
  if (!object(review) || !finite(review.startedAt) || !finite(review.completesAt)
    || review.completesAt <= review.startedAt || review.completesAt > due
    || !finite(review.fee) || !finite(review.maximumCredit)) period.review = null;
  else period.review = { startedAt: review.startedAt, completesAt: review.completesAt,
    fee: review.fee, maximumCredit: review.maximumCredit, completed: review.completed === true };
  period.paid = Math.min(period.paid, taxUnits(period.assessed));
  period.credit = Math.min(period.credit, Math.max(0, taxUnits(period.assessed) - period.paid));
  const seen = new Set<string>();
  const receipts = Array.isArray(raw.taxReceipts) ? raw.taxReceipts.filter(value => {
    if (!object(value) || typeof value.id !== 'string' || !value.id || value.id.length > 100 || seen.has(value.id)
      || !['paid', 'automatic', 'late', 'debt'].includes(String(value.status))
      || !['startedAt', 'filedAt', 'earned', 'sheltered', 'assessed', 'credit', 'paid', 'penalty', 'debt'].every(key => finite(value[key]))) return false;
    seen.add(value.id);
    return true;
  }).slice(0, TAX_RECORD_LIMIT) : [];
  return { taxPeriod: period, taxDueAt: due, taxBillAmount: taxBalance(period),
    taxAutoPay: typeof raw.taxAutoPay === 'boolean' ? raw.taxAutoPay : true,
    taxReceipts: receipts.slice(0, TAX_RECORD_LIMIT),
    taxArrears: finite(raw.taxArrears) ? raw.taxArrears : 0,
  };
}
