import type { GameState } from './types';
import { FRONT_CATALOG, getTaxRate } from '../data/frontBusinesses';
import { OFFSHORE_HAVENS_CATALOG, getHavenTreatyStatus, type HavenId } from '../data/offshoreHavens';
import { LEGISLATIVE_BILLS } from '../data/politics';
import { TAX_PERIOD_MS, overduePenalty, arrearsTriggerAudit } from '../data/tax';
import { freshTaxPeriod, taxAmount, taxBalance, taxUnits, withholdTaxDebt, TAX_RECORD_LIMIT, type TaxReceipt } from '../data/taxFiling';
import { toNumberSafe } from '../lib/num';

const fronts = new Map(FRONT_CATALOG.map(front => [front.id, front]));
const havens = new Map(Object.values(OFFSHORE_HAVENS_CATALOG).map(haven => [haven.id, haven]));
const bills = new Map(Object.values(LEGISLATIVE_BILLS).map(bill => [bill.id, bill]));
const cap = (value: number, maximum: number) => Math.min(maximum, taxAmount(value));

/** The same policy feeds accrual, forecasts, and the filing screen. */
export function taxPolicy(state: GameState, now: number) {
  const frontShield = Object.entries(state.ownedFronts).reduce((sum, [id, front]) => {
    const rule = fronts.get(id);
    return sum + (rule ? rule.taxShieldPerHour * cap(front?.level ?? 0, rule.maxLevel) : 0);
  }, 0);
  let routing = 0, havenDiscount = 0, politicalDiscount = 0;
  for (const [id, haven] of Object.entries(state.incorporatedHavens ?? {})) {
    if (!haven?.active) continue;
    const rule = havens.get(id as HavenId);
    if (!rule) continue;
    const treaty = getHavenTreatyStatus(id as HavenId, now).isExposed ? 0.5 : 1;
    routing += cap(haven.routingPct, rule.maxRoutingPct) * treaty;
    havenDiscount += (rule.taxRateDiscountPct ?? 0) * treaty;
  }
  for (const bill of state.enactedBills ?? []) {
    if (!(bill?.expiresAt > now)) continue;
    politicalDiscount = Math.max(politicalDiscount, bills.get(bill.billId)?.taxCutPct ?? 0);
  }
  const baseRate = getTaxRate(cap(state.govTrust, 100));
  const governmentDiscount = cap(state.factionReputation?.gov ?? 0, 100) * 0.002;
  const rate = baseRate * (1 - governmentDiscount) * (1 - cap(havenDiscount, 0.30)) * (1 - cap(politicalDiscount, 0.30));
  return { frontShield, routing: cap(routing, 0.75), rate, baseRate, governmentDiscount,
    havenDiscount: cap(havenDiscount, 0.30), politicalDiscount: cap(politicalDiscount, 0.30) };
}

function notification(id: string, title: string, body: string, t: number,
  severity: GameState['legalNotifications'][number]['severity'], type = 'tax_paid') {
  return { id, type, title, body, t, read: false, severity };
}

/** No wall-clock paydown: collection and receipts close each filing exactly once. */
export function settleTaxOffice(state: GameState, now: number): Partial<GameState> {
  if (state.taxPeriod && now < state.taxDueAt
    && (!state.taxPeriod.review || state.taxPeriod.review.completed || now < state.taxPeriod.review.completesAt)) return {};
  const patch: Partial<GameState> = {};
  let period = state.taxPeriod ?? freshTaxPeriod(Math.max(0, state.taxDueAt - TAX_PERIOD_MS), state.taxBillAmount);
  const notifications = [...state.legalNotifications];
  if (!state.taxPeriod) patch.taxPeriod = period;
  const review = period.review;
  if (review && !review.completed && now >= review.completesAt && review.completesAt <= state.taxDueAt) {
    const credit = Math.min(review.maximumCredit, taxBalance(period));
    period = { ...period, credit: period.credit + credit, review: { ...review, completed: true } };
    patch.taxPeriod = period; patch.taxBillAmount = taxBalance(period);
    notifications.unshift(notification(`tax_review_${period.startedAt}`, 'Tax records reconciled',
      `$${credit.toLocaleString()} filing credit applied. No cash reward.`, review.completesAt, 'success', 'tax_review'));
  }
  if (now >= state.taxDueAt) {
    const balance = taxBalance(period), automatic = state.taxAutoPay;
    const cash = Math.max(0, toNumberSafe(state.money));
    const onTimeCash = automatic ? Math.min(balance, cash) : 0;
    const lateBalance = balance - onTimeCash;
    const penalty = overduePenalty(lateBalance);
    const remainingCash = Math.max(0, cash - onTimeCash);
    const lateCash = Math.min(lateBalance + penalty, remainingCash);
    const paidNow = onTimeCash + lateCash, debt = Math.max(0, lateBalance + penalty - lateCash);
    const compliant = balance === 0 || (automatic && lateBalance === 0);
    const assessed = taxUnits(period.assessed - period.credit);
    const status: TaxReceipt['status'] = debt > 0 ? 'debt' : !compliant ? 'late' : onTimeCash > 0 ? 'automatic' : 'paid';
    if (assessed > 0) {
      const streak = compliant ? state.taxStreak + 1 : 0;
      const trust = compliant ? Math.min(5 + Math.floor(streak / 3), 12) : -(debt > 0 ? 10 : 5);
      patch.taxStreak = streak;
      patch.govTrust = Math.max(0, Math.min(100, state.govTrust + trust));
      patch.suspicionPoints = Math.min(100, state.suspicionPoints + (compliant ? 0 : debt > 0 ? 10 : 4));
      const receipt: TaxReceipt = { id: `filing_${period.startedAt}`, startedAt: period.startedAt, filedAt: state.taxDueAt,
        earned: period.earned, sheltered: period.sheltered, assessed: period.assessed, credit: period.credit,
        paid: period.paid + paidNow, penalty, debt, status };
      patch.taxReceipts = [receipt, ...state.taxReceipts.filter(row => row.id !== receipt.id)].slice(0, TAX_RECORD_LIMIT);
      notifications.unshift(notification(receipt.id, debt > 0 ? 'Tax filing moved to debt' : compliant ? 'Tax filing complete' : 'Tax collected late',
        `$${receipt.paid.toLocaleString()} paid${penalty > 0 ? ` / $${penalty.toLocaleString()} late fee` : ''}${debt > 0 ? ` / $${debt.toLocaleString()} arrears` : ''}.`,
        state.taxDueAt, debt > 0 ? 'warning' : compliant ? 'success' : 'warning', 'tax_filing'));
      if (paidNow > 0) patch.transactions = [{ id: receipt.id, type: 'tax', label: 'Hourly tax filing', amount: -paidNow, t: state.taxDueAt }, ...state.transactions].slice(0, 50);
    }
    patch.money = state.money.subtract(paidNow);
    patch.totalTaxPaid = state.totalTaxPaid + paidNow;
    patch.taxArrears = state.taxArrears + debt;
    patch.lastTaxGarnishAt = now;
    // Skip empty offline periods without inventing projected bills or extra penalties.
    const skipped = Math.floor(Math.max(0, now - state.taxDueAt) / TAX_PERIOD_MS);
    const startedAt = state.taxDueAt + skipped * TAX_PERIOD_MS;
    patch.taxDueAt = startedAt + TAX_PERIOD_MS;
    patch.taxPeriod = freshTaxPeriod(startedAt);
    patch.taxBillAmount = 0;
    if (debt > 0 && !state.auditActive && !state.activeWaivers?.includes('audit_exemption') && arrearsTriggerAudit(patch.taxArrears, assessed)) {
      patch.auditActive = true; patch.auditEndsAt = now + 8 * TAX_PERIOD_MS;
      notifications.unshift(notification(`tax_audit_${period.startedAt}`, 'Repeated tax default inquiry',
        'Outstanding tax debt crossed the filing limit. The vault is frozen; debt payments remain available.', now, 'danger', 'audit_triggered'));
    }
  }
  if (notifications.length !== state.legalNotifications.length || notifications[0] !== state.legalNotifications[0]) {
    patch.legalNotifications = notifications.slice(0, 30);
  }
  return patch;
}

/** Split actual income at filing boundaries and credit debt repayment atomically. */
export function creditTaxIncome(state: GameState, earned: number, from: number, to: number,
  allowanceScale = 1, destination: 'cash' | 'vault' = 'cash', incomeBetween?: (from: number, to: number) => number) {
  const gross = taxAmount(earned), duration = Math.max(0, to - from);
  const patch = settleTaxOffice(state, from);
  if (gross === 0 || duration === 0) {
    return { patch: { ...patch, ...settleTaxOffice({ ...state, ...patch }, to) }, net: 0, withheld: 0, gross: 0 };
  }
  let working = { ...state, ...patch };
  let cursor = from, net = 0, withheld = 0, credited = 0;
  // Offline credits are capped to 30 minutes; online/front credits to <=24h.
  for (let step = 0; cursor < to && step < 26; step++) {
    const policyDeadline = (working.enactedBills ?? []).reduce((end, bill) =>
      bill?.expiresAt > cursor ? Math.min(end, bill.expiresAt) : end, to);
    const treatyDeadline = Object.entries(working.incorporatedHavens ?? {}).reduce((end, [id, haven]) =>
      haven?.active && havens.has(id as HavenId)
        ? Math.min(end, cursor + getHavenTreatyStatus(id as HavenId, cursor).timeRemaining) : end, to);
    const end = Math.min(to, working.taxDueAt, policyDeadline, treatyDeadline), ms = Math.max(0, end - cursor);
    const uncredited = Math.max(0, gross - credited);
    const share = end === to ? uncredited : Math.min(uncredited, incomeBetween
      ? taxAmount(incomeBetween(cursor, end)) : gross * ms / duration);
    credited += share;
    const policy = taxPolicy(working, cursor);
    const period = working.taxPeriod ?? freshTaxPeriod(Math.max(0, working.taxDueAt - TAX_PERIOD_MS), working.taxBillAmount);
    const sheltered = Math.min(share, policy.frontShield * ms / TAX_PERIOD_MS * Math.max(0, allowanceScale) + share * policy.routing);
    const taxable = Math.max(0, share - sheltered);
    const nextPeriod = { ...period, earned: period.earned + share, sheltered: period.sheltered + sheltered,
      taxable: period.taxable + taxable, assessed: period.assessed + taxable * policy.rate };
    const garnishment = withholdTaxDebt(share, working.taxArrears);
    net += garnishment.net; withheld += garnishment.withheld;
    const updates: Partial<GameState> = { taxPeriod: nextPeriod, taxBillAmount: taxBalance(nextPeriod),
      taxArrears: garnishment.remaining, totalTaxPaid: working.totalTaxPaid + garnishment.withheld, lastTaxGarnishAt: end,
      ...(destination === 'cash' ? { money: working.money.add(garnishment.net) }
        : { legalVaultBalance: working.legalVaultBalance + garnishment.net }) };
    if (working.taxArrears > 0 && garnishment.remaining === 0) updates.legalNotifications = [notification(`tax_debt_clear_${end}`,
      'Tax debt worked off', 'The final withheld payment cleared your debt. Full income restored.', end, 'success'), ...working.legalNotifications].slice(0, 30);
    Object.assign(patch, updates); working = { ...working, ...updates };
    const filing = settleTaxOffice(working, end);
    Object.assign(patch, filing); working = { ...working, ...filing }; cursor = end;
  }
  return { patch, net, withheld, gross };
}
