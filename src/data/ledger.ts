/**
 * ledger — the empire-wide balance sheet: what you own, what drains you, what
 * threatens you.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * The game had no surface that answered "what do I own?" or "what is costing
 * me?". Holdings were scattered across Empire's drill-downs, the Army tab and
 * Portfolio's stats; the costs were worse — maintenance was folded silently
 * into income, salaries ticked every 60s from nowhere visible, army upkeep
 * lived only in the Army tab, and Vale's skim was invisible outside his card.
 *
 * A player could watch income go down and have no way to find out why. That is
 * the actual defect: the game applies downside it never shows you.
 *
 * ── Pure and store-free ────────────────────────────────────────────────────
 * Same discipline as `combat.ts` / `nemesis.ts` / `season.ts`. A plain snapshot
 * of numbers in, a structured ledger out. No zustand, no React, no clock.
 *
 * ── ⚠️ THE DOUBLE-COUNTING RULE ────────────────────────────────────────────
 * `incomePerSecond()` is ALREADY net of two things:
 *   · property maintenance (`income = gross × (1 − maintenanceRate)`)
 *   · Vale's skim (applied last, to the whole figure)
 *
 * So those two must be reported as `alreadyDeducted` lines — visible to the
 * player, but NOT subtracted again when computing net cash flow. Only salaries
 * and army upkeep are live drains that income has not yet accounted for.
 * Getting this wrong shows the player a net figure that disagrees with the
 * money actually landing in their balance, which is worse than showing nothing.
 */

import { formatMoney } from '../utils/formatMoney';

export type LedgerGlyph =
  | 'money' | 'locked' | 'property' | 'trending' | 'plane' | 'globe' | 'army'
  | 'store' | 'user' | 'spy' | 'legal' | 'coins' | 'crime' | 'warning' | 'clock';

export type Severity = 'ok' | 'warn' | 'bad';

// ─────────────────────────────────────────────────────────────────────────────
// Input
// ─────────────────────────────────────────────────────────────────────────────

/** Everything the ledger needs, flattened to plain numbers by the caller. */
export interface LedgerSnapshot {
  // Assets
  cash: number;
  vault: number;
  propertyValue: number;
  propertyCount: number;
  stockValue: number;
  shareCount: number;
  fleetValue: number;
  fleetCount: number;
  territoryCount: number;
  territoryValue: number;
  troopCount: number;
  troopValue: number;
  dirtyMoney: number;

  // Flows
  operatingIncomePerSec: number;   // already net of maintenance, skim AND garnishment
  maintenancePerSec: number;       // already deducted — display only
  skimPerSec: number;              // already deducted — display only
  taxGarnishPerSec: number;        // already deducted — display only
  advisorSalaryPerSec: number;
  crewSalaryPerSec: number;
  armyUpkeepPerSec: number;

  // Liabilities
  loanOutstanding: number;
  loanCount: number;
  /** Loans past due that cash didn't cover; withheld from income until paid. */
  loanOverdueCount?: number;
  taxBill: number;
  taxDueInMs: number;
  taxAutoPay?: boolean;
  /** Unpaid tax already being garnished out of income. */
  taxArrears: number;
  legalDebt?: number;
  caseLiability?: number;
  caseExposure?: number;

  // Risk
  heat: number;            // 0–100
  wantedLevel: number;     // 0–5
  auditActive: boolean;
  nemesisGrudge: number;   // 0–100
  nemesisActive: boolean;
  suppliesPerSec: number;  // negative = army is starving
}

// ─────────────────────────────────────────────────────────────────────────────
// Output
// ─────────────────────────────────────────────────────────────────────────────

export interface AssetLine {
  id: string;
  label: string;
  glyph: LedgerGlyph;
  value: number;
  /** "12 properties", "3 routes" — the unit that makes the value legible. */
  detail: string;
  /** Where to go to act on it. */
  hint: string;
}

export interface BurnLine {
  id: string;
  label: string;
  glyph: LedgerGlyph;
  perSec: number;
  /** True when income already accounts for this — shown, never re-subtracted. */
  alreadyDeducted: boolean;
  /** What the player can do about it. */
  hint: string;
  severity: Severity;
}

export interface LiabilityLine {
  id: string;
  label: string;
  glyph: LedgerGlyph;
  amount: number;
  detail: string;
  severity: Severity;
}

export interface RiskLine {
  id: string;
  label: string;
  glyph: LedgerGlyph;
  /** 0–1. Drives the bar and the colour. */
  level: number;
  detail: string;
  severity: Severity;
}

export interface Ledger {
  assets: AssetLine[];
  totalAssets: number;
  burn: BurnLine[];
  /** Sum of LIVE drains only — excludes `alreadyDeducted` lines. */
  liveBurnPerSec: number;
  /** operatingIncome − liveBurn. Can be negative; that is the point. */
  netPerSec: number;
  liabilities: LiabilityLine[];
  totalLiabilities: number;
  risks: RiskLine[];
  /** Worst severity across every risk — drives the tab badge. */
  worstRisk: Severity;
}

const n = (x: number | undefined) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

function sev(level: number): Severity {
  if (level >= 0.66) return 'bad';
  if (level >= 0.33) return 'warn';
  return 'ok';
}

export function buildLedger(s: LedgerSnapshot): Ledger {
  // ── Assets ────────────────────────────────────────────────────────────────
  // Dirty money is deliberately EXCLUDED from the asset total, matching how
  // `netWorth` treats it: it is not spendable until laundered, so counting it
  // at face value would let the crime loop inflate the balance sheet with money
  // the player cannot actually use. It gets its own row so it is still visible.
  const assets: AssetLine[] = ([
    { id: 'cash', label: 'Cash on hand', glyph: 'money', value: n(s.cash),
      detail: 'Raidable — bank it to protect it', hint: 'Legal → Vault' },
    { id: 'vault', label: 'Banked', glyph: 'locked', value: n(s.vault),
      detail: 'Safe from every raid', hint: 'Legal → Vault' },
    { id: 'property', label: 'Real estate', glyph: 'property', value: n(s.propertyValue),
      detail: `${n(s.propertyCount).toLocaleString()} owned`, hint: 'Empire → Real Estate' },
    { id: 'stocks', label: 'Stocks', glyph: 'trending', value: n(s.stockValue),
      detail: `${n(s.shareCount).toLocaleString()} shares`, hint: 'Empire → Stock Market' },
    { id: 'fleet', label: 'Transport fleet', glyph: 'plane', value: n(s.fleetValue),
      detail: `${n(s.fleetCount).toLocaleString()} vehicles`, hint: 'Empire → Transportation' },
    { id: 'territory', label: 'Territories', glyph: 'globe', value: n(s.territoryValue),
      detail: `${n(s.territoryCount).toLocaleString()} held`, hint: 'Empire → Black Market' },
    { id: 'army', label: 'Standing army', glyph: 'army', value: n(s.troopValue),
      detail: `${n(s.troopCount).toLocaleString()} troops`, hint: 'Army → Barracks' },
  ] satisfies AssetLine[]).filter(a => a.value > 0 || a.id === 'cash');

  const totalAssets = assets.reduce((t, a) => t + a.value, 0);

  // ── Burn ──────────────────────────────────────────────────────────────────
  const burn: BurnLine[] = [];

  if (n(s.maintenancePerSec) > 0) {
    burn.push({
      id: 'maintenance', label: 'Property maintenance', glyph: 'store',
      perSec: n(s.maintenancePerSec), alreadyDeducted: true,
      hint: `${formatMoney(n(s.maintenancePerSec) * 3600)}/hr · scales with count per tier`,
      severity: 'ok',
    });
  }
  if (n(s.skimPerSec) > 0) {
    burn.push({
      id: 'skim', label: 'Vale\'s skim', glyph: 'spy',
      perSec: n(s.skimPerSec), alreadyDeducted: true,
      hint: 'Advance his chapter to cut it — it falls as his grudge drops',
      severity: n(s.nemesisGrudge) > 60 ? 'bad' : 'warn',
    });
  }
  if (n(s.taxGarnishPerSec) > 0) {
    burn.push({
      id: 'garnish', label: 'Tax garnishment', glyph: 'legal',
      perSec: n(s.taxGarnishPerSec), alreadyDeducted: true,
      hint: 'Settle the arrears in Legal to lift it',
      severity: 'bad',
    });
  }
  if (n(s.advisorSalaryPerSec) > 0) {
    burn.push({
      id: 'advisors', label: 'C-Suite salaries', glyph: 'user',
      perSec: n(s.advisorSalaryPerSec), alreadyDeducted: false,
      hint: 'Paid every 60s from cash', severity: 'ok',
    });
  }
  if (n(s.crewSalaryPerSec) > 0) {
    burn.push({
      id: 'crew', label: 'Crew salaries', glyph: 'crime',
      perSec: n(s.crewSalaryPerSec), alreadyDeducted: false,
      hint: 'Paid every 60s — dismiss idle crew in Crime', severity: 'ok',
    });
  }
  if (n(s.armyUpkeepPerSec) > 0) {
    burn.push({
      id: 'upkeep', label: 'Army upkeep', glyph: 'army',
      perSec: n(s.armyUpkeepPerSec), alreadyDeducted: false,
      hint: 'Scales with roster size — dismiss troops you are not using',
      severity: n(s.suppliesPerSec) < 0 ? 'bad' : 'ok',
    });
  }

  const liveBurnPerSec = burn
    .filter(b => !b.alreadyDeducted)
    .reduce((t, b) => t + b.perSec, 0);

  const netPerSec = n(s.operatingIncomePerSec) - liveBurnPerSec;

  // ── Liabilities ───────────────────────────────────────────────────────────
  const liabilities: LiabilityLine[] = [];
  if (n(s.legalDebt) > 0) liabilities.push({ id: 'legal_debt', label: 'Legal judgment debt', glyph: 'legal', amount: n(s.legalDebt), detail: 'Outstanding judgment payable in Casework', severity: 'bad' });
  if (n(s.loanOutstanding) > 0) {
    liabilities.push({
      id: 'loans', label: 'Outstanding loans', glyph: 'coins',
      amount: n(s.loanOutstanding),
      detail: n(s.loanOverdueCount) > 0
        ? `${n(s.loanOverdueCount)} overdue · 30% of income withheld until paid`
        : `${n(s.loanCount)} active · collected from cash on the due date`,
      severity: n(s.loanOverdueCount) > 0 ? 'bad' : n(s.loanOutstanding) > n(s.cash) ? 'warn' : 'ok',
    });
  }
  if (n(s.taxArrears) > 0) {
    liabilities.push({
      id: 'arrears', label: 'Tax arrears', glyph: 'legal',
      amount: n(s.taxArrears),
      detail: 'Being taken from income until clear — settle it in Legal',
      severity: 'bad',
    });
  }
  if (n(s.taxBill) > 0) {
    const overdue = n(s.taxDueInMs) <= 0;
    liabilities.push({
      id: 'tax', label: overdue ? 'Tax OVERDUE' : 'Accrued tax', glyph: 'legal',
      amount: n(s.taxBill),
      detail: overdue ? 'Filing closing; uncovered tax becomes debt'
        : s.taxAutoPay ? 'Automatic payment at the filing deadline' : 'Pay before the filing deadline',
      severity: overdue ? 'bad' : s.taxAutoPay && n(s.cash) >= n(s.taxBill) ? 'ok' : 'warn',
    });
  }
  if (n(s.dirtyMoney) > 0) {
    liabilities.push({
      id: 'dirty', label: 'Unwashed money', glyph: 'crime',
      amount: n(s.dirtyMoney),
      detail: 'Not spendable and raidable at 20% — launder it',
      severity: 'warn',
    });
  }
  const totalLiabilities = liabilities.reduce((t, l) => t + l.amount, 0);

  // ── Risk ──────────────────────────────────────────────────────────────────
  // Everything here is a way to LOSE money that has not happened yet. The
  // point of the panel is that each row names the action that defuses it.
  const risks: RiskLine[] = [];
  if (n(s.caseLiability) > 0 || n(s.caseExposure) > 0) risks.push({ id: 'legal_case', label: 'Legal case exposure', glyph: 'legal', level: Math.min(1, n(s.caseExposure) / 60), detail: n(s.caseLiability) > 0 ? `Open inquiry: $${Math.round(n(s.caseLiability)).toLocaleString()} base liability, not yet a booked debt` : `${Math.round(n(s.caseExposure))}/60 evidence toward an inquiry`, severity: n(s.caseLiability) > 0 ? 'bad' : n(s.caseExposure) >= 40 ? 'warn' : 'ok' });

  const heatLvl = Math.min(1, Math.max(0, n(s.heat) / 100));
  risks.push({
    id: 'heat', label: 'Police heat', glyph: 'crime', level: heatLvl,
    detail: heatLvl >= 0.66 ? 'Raid imminent — lie low or bribe an official'
      : heatLvl >= 0.33 ? 'Rising — raids get more likely'
      : 'Low', severity: sev(heatLvl),
  });

  const wantedLvl = Math.min(1, Math.max(0, n(s.wantedLevel) / 5));
  if (wantedLvl > 0) {
    risks.push({
      id: 'wanted', label: 'Wanted level', glyph: 'warning', level: wantedLvl,
      detail: `${n(s.wantedLevel)}/5 — arrest costs bail and downtime`,
      severity: sev(wantedLvl),
    });
  }

  if (s.auditActive) {
    risks.push({
      id: 'audit', label: 'Audit in progress', glyph: 'legal', level: 1,
      detail: 'Vault access and interest frozen until it clears', severity: 'bad',
    });
  }

  if (s.nemesisActive) {
    const g = Math.min(1, Math.max(0, n(s.nemesisGrudge) / 100));
    risks.push({
      id: 'vale', label: 'Vale\'s grudge', glyph: 'spy', level: g,
      detail: g >= 0.66 ? 'He is raiding hard — bank your cash'
        : 'Advance his chapter to calm him', severity: sev(g),
    });
  }

  if (n(s.suppliesPerSec) < 0) {
    risks.push({
      id: 'supplies', label: 'Supply deficit', glyph: 'army', level: 1,
      detail: 'Troops desert at 2%/min — buy property or fleet',
      severity: 'bad',
    });
  }

  // Cash-flow risk is the one the player is least likely to notice unaided.
  if (netPerSec < 0) {
    risks.push({
      id: 'cashflow', label: 'Negative cash flow', glyph: 'warning', level: 1,
      detail: 'Salaries and upkeep exceed income — you are shrinking',
      severity: 'bad',
    });
  }

  const worstRisk: Severity = risks.some(r => r.severity === 'bad') ? 'bad'
    : risks.some(r => r.severity === 'warn') ? 'warn' : 'ok';

  return {
    assets, totalAssets,
    burn, liveBurnPerSec, netPerSec,
    liabilities, totalLiabilities,
    risks, worstRisk,
  };
}
