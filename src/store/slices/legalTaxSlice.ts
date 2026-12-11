import type { StateCreator } from 'zustand';
import { toNumberSafe } from '../../lib/num';
import { FRONT_CATALOG, getVaultInterestRate } from '../../data/frontBusinesses';
import { PROPERTY_CATALOG, type OwnedProperty } from '../../data/properties';
import { TAX_PERIOD_MS } from '../../data/tax';
import { TAX_REVIEW_MS, taxReviewQuote, type TaxPeriod, type TaxReceipt } from '../../data/taxFiling';
import { settleTaxOffice, creditTaxIncome } from '../taxOffice';
import type { GameState } from '../types';

type FrontEntry = { level: number; launderUsedToday: number; lastDayReset: number };
type LegalNotification = {
  id: string; type: string; title: string; body: string; t: number; read: boolean;
  severity: 'info' | 'warning' | 'danger' | 'success';
};

function vaultInterestPatch(state: GameState, now: number, force = false): Partial<GameState> {
  if (state.auditActive) return { lastVaultInterestTick: now };
  const elapsed = Math.min(24 * TAX_PERIOD_MS, Math.max(0, now - state.lastVaultInterestTick));
  if (!force && elapsed < TAX_PERIOD_MS) return {};
  const interest = state.legalVaultBalance * getVaultInterestRate(state.govTrust) / 24 * elapsed / TAX_PERIOD_MS;
  if (!(interest > 0)) return { lastVaultInterestTick: now };
  const credit = creditTaxIncome(state, interest, now - 1, now, 0, 'vault');
  const notice: LegalNotification = { id: `interest_${now}`, type: 'vault_interest', title: 'Vault interest credited',
    body: `$${Math.floor(credit.net).toLocaleString()} deposited in Legal Vault${credit.withheld > 0 ? `; $${Math.floor(credit.withheld).toLocaleString()} withheld toward tax debt` : ''}.`,
    t: now, read: false, severity: 'info' };
  return { ...credit.patch, totalEarned: state.totalEarned.add(credit.gross), lastVaultInterestTick: now,
    legalNotifications: credit.net >= 1 || credit.withheld >= 1
      ? [notice, ...(credit.patch.legalNotifications ?? state.legalNotifications)].slice(0, 30)
      : credit.patch.legalNotifications ?? state.legalNotifications };
}

export interface LegalTaxSlice {
  govTrust: number;               // 0–100
  taxDueAt: number;               // fixed deadline for the open filing
  taxBillAmount: number;          // unpaid tax accrued from credited operating profit
  taxStreak: number;              // consecutive compliant closed filings
  totalTaxPaid: number;
  taxPeriod: TaxPeriod | null;
  taxAutoPay: boolean;
  taxReceipts: TaxReceipt[];
  /**
   * Unpaid tax the state could not take out of cash, now being garnished out
   * of income. See `data/tax.ts` — this is what replaced "miss one bill you
   * cannot afford → instant 8-hour audit".
   */
  taxArrears: number;
  lastTaxGarnishAt: number;       // last credited withholding, not a paydown clock
  auditActive: boolean;
  auditEndsAt: number;
  suspicionPoints: number;
  authorityInvestigationEndsAt: number;   // 0 = inactive; >0 = property income frozen until this ts
  nextAuthorityInvestigationAt: number;   // timestamp when the next investigation can trigger
  legalVaultBalance: number;
  lastVaultInterestTick: number;
  // Written here; also written by crimeSlice's launderViaFronts (laundering consumes front capacity).
  ownedFronts: Record<string, FrontEntry>;
  legalNotifications: LegalNotification[];
  lastLifestyleCheck: number;
  lastSuspicionDecay: number;
  lastTrustPassiveTick: number;
  lastFrontIncomeAt: number;

  payTax: (amount: number) => boolean;
  tickTaxOffice: () => void;
  setTaxAutoPay: (enabled: boolean) => void;
  startTaxReview: () => { ok: boolean; reason?: string };
  /** Clear some or all of the garnished debt early. Returns what was paid. */
  payTaxArrears: (amount: number) => number;
  depositToVault: (amount: number) => boolean;
  withdrawFromVault: (amount: number) => boolean;
  buyFront: (id: string) => boolean;
  upgradeFront: (id: string) => boolean;
  makePRDonation: (amount: number) => boolean;
  dismissLegalNotification: (id: string) => void;
  tickAuthorityInvestigation: () => void;
  processLegalTick: () => void;
  bribeInspector: () => boolean;
  payAuditFine: () => boolean;
}

export const createLegalTaxSlice: StateCreator<GameState, [], [], LegalTaxSlice> = (set, get) => ({
  govTrust: 50,
  taxDueAt: Date.now() + 60 * 60 * 1000,
  taxBillAmount: 0,
  taxStreak: 0,
  totalTaxPaid: 0,
  taxPeriod: null,
  taxAutoPay: true,
  taxReceipts: [],
  taxArrears: 0,
  lastTaxGarnishAt: Date.now(),
  auditActive: false,
  auditEndsAt: 0,
  suspicionPoints: 0,
  authorityInvestigationEndsAt: 0,
  nextAuthorityInvestigationAt: Date.now() + 60 * 60 * 1000, // first check after 1h
  legalVaultBalance: 0,
  lastVaultInterestTick: Date.now(),
  ownedFronts: {},
  legalNotifications: [],
  lastLifestyleCheck: Date.now(),
  lastSuspicionDecay: Date.now(),
  lastTrustPassiveTick: Date.now(),
  lastFrontIncomeAt: Date.now(),

  tickTaxOffice: () => {
    const patch = settleTaxOffice(get(), Date.now());
    if (Object.keys(patch).length) set(patch);
  },

  setTaxAutoPay: enabled => {
    if (typeof enabled !== 'boolean') return;
    get().tickTaxOffice();
    if (get().taxAutoPay !== enabled) set({ taxAutoPay: enabled });
  },

  startTaxReview: () => {
    get().tickTaxOffice();
    get().tickRiskDesk();
    const s = get(), now = Date.now(), period = s.taxPeriod;
    if (!period || period.review) return { ok: false, reason: 'Records are already assigned for this filing' };
    if (s.complianceReview || s.activeLegalCase?.preparation) return { ok: false, reason: 'Compliance counsel is occupied' };
    if (s.taxBillAmount < 1000) return { ok: false, reason: 'At least $1,000 of filing tax is required' };
    if (now + TAX_REVIEW_MS >= s.taxDueAt) return { ok: false, reason: 'Not enough time remains before filing' };
    const quote = taxReviewQuote(s.taxBillAmount);
    if (s.money.lt(quote.fee)) return { ok: false, reason: 'Insufficient cash for the records fee' };
    set({ money: s.money.subtract(quote.fee), taxPeriod: { ...period, review: {
      startedAt: now, completesAt: now + TAX_REVIEW_MS, fee: quote.fee,
      maximumCredit: quote.maximumCredit, completed: false,
    } }, riskCareer: { ...s.riskCareer, legalCosts: s.riskCareer.legalCosts + quote.fee },
      transactions: [{ id: `tax_review_${period.startedAt}`, type: 'tax', label: 'Tax records fee', amount: -quote.fee, t: now }, ...s.transactions].slice(0, 50) });
    return { ok: true };
  },

  payTax: (amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0) return false;
    get().tickTaxOffice();
    const s = get(), now = Date.now(), period = s.taxPeriod;
    const paying = Math.min(Math.floor(amount), s.taxBillAmount);
    if (!period || paying <= 0 || s.money.lt(paying)) return false;
    const remaining = Math.max(0, s.taxBillAmount - paying);
    const notif = { id: `tax_advance_${now}_${period.paid}`, type: 'tax_paid', title: 'Tax payment recorded',
      body: `$${paying.toLocaleString()} paid. $${remaining.toLocaleString()} accrued balance remains; filing deadline unchanged.`,
      t: now, read: false, severity: 'success' as const };
    set({ money: s.money.subtract(paying), totalTaxPaid: s.totalTaxPaid + paying,
      taxPeriod: { ...period, paid: period.paid + paying }, taxBillAmount: remaining,
      transactions: [{ id: notif.id, type: 'tax', label: 'Advance tax payment', amount: -paying, t: now }, ...s.transactions].slice(0, 50),
      legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  /**
   * Buy your way out of the garnishment early.
   *
   * The debt has already had its 20% added, so this is the plain balance — no
   * discount for settling and no second fee for having waited. Clearing it
   * lifts the income multiplier on the next derived read.
   */
  payTaxArrears: (amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    get().tickTaxOffice();
    const s = get();
    if (!(s.taxArrears > 0)) return 0;
    const paying = Math.min(amount, s.taxArrears, toNumberSafe(s.money));
    if (paying <= 0) return 0;
    const left = Math.max(0, s.taxArrears - paying);
    const notif = left <= 0
      ? { id: `arrears_clear_${Date.now()}`, type: 'tax_paid', title: 'Tax debt cleared', body: `$${Math.floor(paying).toLocaleString()} paid. Income garnishment lifted.`, t: Date.now(), read: false, severity: 'success' as const }
      : { id: `arrears_part_${Date.now()}`, type: 'tax_paid', title: 'Tax debt reduced', body: `$${Math.floor(paying).toLocaleString()} paid. $${Math.floor(left).toLocaleString()} still garnished.`, t: Date.now(), read: false, severity: 'info' as const };
    set({
      money: s.money.subtract(paying),
      taxArrears: left,
      totalTaxPaid: s.totalTaxPaid + paying,
      lastTaxGarnishAt: Date.now(),
      transactions: [{ id: notif.id, type: 'tax', label: 'Tax debt repayment', amount: -paying, t: Date.now() }, ...s.transactions].slice(0, 50),
      legalNotifications: [notif, ...s.legalNotifications].slice(0, 30),
    });
    return paying;
  },

  depositToVault: (amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0) return false;
    get().tickTaxOffice();
    const s = get();
    if (s.money.lt(amount) || s.auditActive) return false;
    const interest = vaultInterestPatch(s, Date.now(), true);
    const fee = amount * 0.20;
    const netDeposit = amount - fee;
    set({ ...interest, money: (interest.money ?? s.money).subtract(amount),
      legalVaultBalance: (interest.legalVaultBalance ?? s.legalVaultBalance) + netDeposit });
    return true;
  },

  withdrawFromVault: (amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0) return false;
    get().tickTaxOffice();
    const s = get();
    if (s.auditActive || s.govTrust < 15) return false;
    const interest = vaultInterestPatch(s, Date.now(), true);
    const balance = interest.legalVaultBalance ?? s.legalVaultBalance;
    if (balance < amount) return false;
    const fee = amount * 0.20;
    const netWithdraw = amount - fee;
    set({ ...interest, legalVaultBalance: balance - amount, money: (interest.money ?? s.money).add(netWithdraw) });
    return true;
  },

  buyFront: (id: string) => {
    get().processLegalTick();
    const s   = get();
    const def = FRONT_CATALOG.find((f) => f.id === id);
    if (!def || s.ownedFronts[id] || s.money.lt(def.baseCost) || s.govTrust < def.requiresTrust) return false;
    const notif = { id: `front_buy_${Date.now()}`, type: 'front_buy', title: `${def.name} acquired`, body: `Trust +${def.trustOnBuy}. Hourly tax shield +$${def.taxShieldPerHour.toLocaleString()}/hr.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(def.baseCost), govTrust: Math.min(100, s.govTrust + def.trustOnBuy), ownedFronts: { ...s.ownedFronts, [id]: { level: 1, launderUsedToday: 0, lastDayReset: Date.now() } }, legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  upgradeFront: (id: string) => {
    get().processLegalTick();
    const s    = get();
    const def  = FRONT_CATALOG.find((f) => f.id === id);
    const curr = s.ownedFronts[id];
    if (!def || !curr || curr.level >= def.maxLevel) return false;
    const cost = Math.floor(def.baseCost * Math.pow(def.upgradeCostMult, curr.level));
    if (s.money.lt(cost)) return false;
    set({ money: s.money.subtract(cost), ownedFronts: { ...s.ownedFronts, [id]: { ...curr, level: curr.level + 1 } } });
    return true;
  },

  makePRDonation: (amount: number) => {
    const s = get();
    if (!Number.isFinite(amount) || s.money.lt(amount) || amount <= 0) return false;
    const trustGain = Math.min(10, Math.floor(Math.log10(Math.max(1, amount))));
    const notif = { id: `pr_${Date.now()}`, type: 'pr_donation', title: 'PR Donation made', body: `$${amount.toLocaleString()} donated. Trust +${trustGain}.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(amount), govTrust: Math.min(100, s.govTrust + trustGain), legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  dismissLegalNotification: (id: string) => {
    const s = get();
    set({ legalNotifications: s.legalNotifications.filter((n) => n.id !== id) });
  },

  tickAuthorityInvestigation: () => {
    const s = get();
    const { nextAuthorityInvestigationAt, authorityInvestigationEndsAt, ownedProperties, activeWaivers } = s;
    const now = Date.now();
    // Only trigger if player owns at least one property tier >= airport
    const hasHighTier = ['airport','space_station','megayacht','private_island','oil_empire','tech_megacorp']
      .some(pid => ownedProperties[pid]);
    if (!hasHighTier) return;
    
    // SEC Shield protects from market manipulation audits (authority investigations)
    if (activeWaivers?.includes('sec_shield')) return;

    // Clear expired investigation
    if (authorityInvestigationEndsAt > 0 && now >= authorityInvestigationEndsAt) {
      // 1–2 hr until next investigation
      const nextIn = (60 + Math.random() * 60) * 60_000;
      set({ authorityInvestigationEndsAt: 0, nextAuthorityInvestigationAt: now + nextIn });
      return;
    }
    // Trigger new investigation
    if (authorityInvestigationEndsAt === 0 && now >= nextAuthorityInvestigationAt) {
      const durationMs = (1 + Math.random() * 4) * 60_000; // 1–5 min
      const nextIn = (60 + Math.random() * 60) * 60_000;   // next check 1–2 hr later
      set({
        authorityInvestigationEndsAt: now + durationMs,
        nextAuthorityInvestigationAt: now + nextIn,
      });
    }
  },

  processLegalTick: () => {
    get().tickTaxOffice();
    const s   = get();
    const now = Date.now();
    const updates: Partial<GameState> = {};
    const newNotifs = [...s.legalNotifications];

    // ── 1. Vault interest (every 60 min) ────────────────────────────────────
    const interest = vaultInterestPatch(s, now);
    Object.assign(updates, interest);
    if (interest.legalNotifications) newNotifs.unshift(...interest.legalNotifications.filter(notif => !newNotifs.some(existing => existing.id === notif.id)));

    // ── 3. Audit resolution ──────────────────────────────────────────────────
    if (s.auditActive && now >= s.auditEndsAt) {
      updates.auditActive      = false;
      updates.auditEndsAt      = 0;
      updates.suspicionPoints   = Math.max(0, s.suspicionPoints - 30);
      newNotifs.unshift({ id: `audit_end_${now}`, type: 'audit_resolved', title: 'Audit complete', body: 'Audit concluded. Vault access restored. Outstanding tax debt remains payable.', t: now, read: false, severity: 'success' });
    }

    // ── 4. Lifestyle check (every 6 hours) ──────────────────────────────────
    if (now - s.lastLifestyleCheck >= 6 * 60 * 60 * 1000 && !(updates.auditActive ?? s.auditActive)) {
      updates.lastLifestyleCheck = now;
      const netWorthEst = toNumberSafe(s.money) + (Object.entries(s.ownedProperties ?? {}) as [string, OwnedProperty][]).reduce((sum, [id, own]) => {
        const def = PROPERTY_CATALOG.find(p => p.id === id);
        return sum + ((def?.cost ?? 0) * own.count);
      }, 0);
      const frontEarnedPerDay = (Object.entries(s.ownedFronts) as [string, FrontEntry][]).reduce((sum, [id, f]) => {
        const def = FRONT_CATALOG.find(fd => fd.id === id);
        return sum + (def ? def.earnedIncomePerDay * f.level : 0);
      }, 0);
      const frontEarnedPerYear = frontEarnedPerDay * 365;
      // Legitimate property wealth is accounted for. Only unexplained dirty funds
      // and outstanding evidence justify criminal scrutiny.
      if (frontEarnedPerYear > 0 && s.dirtyMoney > frontEarnedPerYear * 8) {
        const suspGain = Math.min(15, Math.floor(Math.log10(s.dirtyMoney / Math.max(1, frontEarnedPerYear)) * 5));
        updates.suspicionPoints = Math.min(100, (updates.suspicionPoints ?? s.suspicionPoints) + suspGain);
        if (suspGain >= 8) {
          newNotifs.unshift({ id: `lifestyle_${now}`, type: 'suspicious_transaction', title: 'Unexplained funds flagged', body: `Dirty funds exceed your documented front-business income. Suspicion +${suspGain}. Review records and reduce exposure.`, t: now, read: false, severity: 'warning' });
        }
      } else if (Object.keys(s.ownedFronts).length === 0 && netWorthEst > 500_000 && (s.dirtyMoney > 500_000 || s.caseExposure >= 40)) {
        // No fronts at all with significant wealth → big suspicion
        updates.suspicionPoints = Math.min(100, (updates.suspicionPoints ?? s.suspicionPoints) + 12);
        newNotifs.unshift({ id: `nofronts_${now}`, type: 'suspicious_transaction', title: 'Undocumented activity', body: 'Dirty funds or an evidence trail lack supporting records. Suspicion +12. Arrange a compliance review.', t: now, read: false, severity: 'danger' });
      }
      // Audit trigger from high suspicion
      const newSusp = updates.suspicionPoints ?? s.suspicionPoints;
      const inspectorBribed = s.bribedOfficials?.includes('tax_inspector');
      const exempt = s.activeWaivers?.includes('audit_exemption');
      if (newSusp >= 85 && !(updates.auditActive ?? s.auditActive) && !inspectorBribed && !exempt) {
        updates.auditActive   = true;
        updates.auditEndsAt   = now + 8 * 60 * 60 * 1000;
        updates.govTrust      = Math.max(0, (updates.govTrust ?? s.govTrust) - 20);
        newNotifs.unshift({ id: `audit_susp_${now}`, type: 'audit_triggered', title: 'AUDIT TRIGGERED', body: 'Lifestyle check raised critical suspicion. Accounts under audit for 8 hours. Vault frozen.', t: now, read: false, severity: 'danger' });
      }
    }

    // ── 5. Suspicion natural decay (every 4 hours when trust >= 40) ─────────
    if (s.govTrust >= 40 && now - s.lastSuspicionDecay >= 4 * 60 * 60 * 1000 && s.suspicionPoints > 0) {
      updates.suspicionPoints   = Math.max(0, (updates.suspicionPoints ?? s.suspicionPoints) - 8);
      updates.lastSuspicionDecay = now;
    } else if (now - s.lastSuspicionDecay >= 4 * 60 * 60 * 1000) {
      updates.lastSuspicionDecay = now;
    }

    // ── 6. Passive trust drift (every 12 hours — high trust decays slightly, low trust recovers slightly) ─
    if (now - s.lastTrustPassiveTick >= 12 * 60 * 60 * 1000) {
      updates.lastTrustPassiveTick = now;
      if (s.govTrust > 60 && Object.keys(s.ownedFronts).length === 0) {
        // No fronts → can't maintain high trust indefinitely
        updates.govTrust = Math.max(50, (updates.govTrust ?? s.govTrust) - 2);
      } else if (s.govTrust < 30 && Object.keys(s.ownedFronts).length > 0) {
        // Fronts + no criminal activity rebuilds trust slowly
        updates.govTrust = Math.min(30, (updates.govTrust ?? s.govTrust) + 3);
      }
    }

    // ── 7. Front income generation (hourly) ──────────────────────────────────
    const frontHours = Math.min(24, Math.max(0, now - s.lastFrontIncomeAt) / 3_600_000);
    updates.lastFrontIncomeAt = now;
    if (Object.keys(s.ownedFronts).length > 0) {
      let frontIncome = 0;
      const updatedFronts = { ...s.ownedFronts };
      (Object.entries(s.ownedFronts) as [string, FrontEntry][]).forEach(([id, f]) => {
        const def = FRONT_CATALOG.find(fd => fd.id === id);
        if (!def) return;
        // Reset daily launder cap
        if (now - f.lastDayReset >= 24 * 60 * 60 * 1000) {
          updatedFronts[id] = { ...f, launderUsedToday: 0, lastDayReset: now };
        }
        // Accumulate income since last tick
        if (frontHours > 0) {
          frontIncome += def.earnedIncomePerDay * f.level / 24 * frontHours;
        }
      });
      if (frontIncome > 0) {
        const credit = creditTaxIncome({ ...s, ...updates }, frontIncome, now - 1, now, 0);
        Object.assign(updates, credit.patch);
        updates.totalEarned = (updates.totalEarned ?? s.totalEarned).add(credit.gross);
        if (credit.patch.legalNotifications) newNotifs.unshift(...credit.patch.legalNotifications.filter(notif => !newNotifs.some(existing => existing.id === notif.id)));
      }
      updates.ownedFronts = updatedFronts;
    }

    if (Object.keys(updates).length > 0) {
      updates.legalNotifications = newNotifs.slice(0, 30);
      set(updates);
    } else if (newNotifs.length !== s.legalNotifications.length) {
      set({ legalNotifications: newNotifs.slice(0, 30) });
    }
  },

  // Relocated from the crime code block (cut-paste only, no logic change) —
  // these are legal-system actions, not crime actions.
  bribeInspector: () => {
    const s = get();
    if (s.suspicionPoints <= 0) return false;
    const cost = Math.floor(toNumberSafe(s.incomePerSecond()) * 3600 * 0.5 + 10_000);
    if (s.money.lt(cost)) return false;
    const reduction = Math.min(s.suspicionPoints, 25);
    const notif = { id: `bribe_${Date.now()}`, type: 'bribe', title: 'Inspector Bribed', body: `Suspicion reduced by ${reduction} points. They won't talk.`, t: Date.now(), read: false, severity: 'warning' as const };
    set({ money: s.money.subtract(cost), suspicionPoints: Math.max(0, s.suspicionPoints - reduction), legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    get().recordCaseExposure(8);
    return true;
  },

  payAuditFine: () => {
    const s = get();
    if (!s.auditActive) return false;
    const fine = Math.max(50_000, Math.floor(toNumberSafe(s.incomePerSecond()) * 3600 * 2));
    if (s.money.lt(fine)) return false;
    const notif = { id: `audit_fine_${Date.now()}`, type: 'audit_resolved', title: 'Audit Resolved', body: `Paid a $${fine.toLocaleString()} settlement. Vault unfrozen.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(fine), auditActive: false, auditEndsAt: 0, lastVaultInterestTick: Date.now(),
      suspicionPoints: Math.max(0, s.suspicionPoints - 20), legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },
});
