import type { StateCreator } from 'zustand';
import { toNumberSafe } from '../../lib/num';
import { FRONT_CATALOG, getTaxRate, getVaultInterestRate } from '../../data/frontBusinesses';
import { PROPERTY_CATALOG, type OwnedProperty } from '../../data/properties';
import {
  TAX_PERIOD_MS, OVERDUE_PENALTY, GARNISH_RATE,
  settleOverdue, garnishStep, arrearsTriggerAudit,
} from '../../data/tax';
import type { GameState } from '../types';

type FrontEntry = { level: number; launderUsedToday: number; lastDayReset: number };
type LegalNotification = {
  id: string; type: string; title: string; body: string; t: number; read: boolean;
  severity: 'info' | 'warning' | 'danger' | 'success';
};

export interface LegalTaxSlice {
  govTrust: number;               // 0–100
  taxDueAt: number;               // timestamp of next hourly tax bill
  taxBillAmount: number;          // current bill amount
  taxStreak: number;              // consecutive on-time payments (bonus trust)
  totalTaxPaid: number;
  /**
   * Unpaid tax the state could not take out of cash, now being garnished out
   * of income. See `data/tax.ts` — this is what replaced "miss one bill you
   * cannot afford → instant 8-hour audit".
   */
  taxArrears: number;
  lastTaxGarnishAt: number;       // paydown clock for the arrears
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

  payTax: (amount: number) => boolean;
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

  payTax: (amount: number) => {
    const s = get();
    if (s.money.lt(amount) || amount <= 0) return false;
    const paying    = Math.min(amount, s.taxBillAmount);
    const onTime    = Date.now() <= s.taxDueAt;
    const streak    = onTime ? s.taxStreak + 1 : 0;
    const trustGain = onTime ? Math.min(5 + Math.floor(streak / 3), 12) : 2;
    const nextDue   = Date.now() + TAX_PERIOD_MS;
    const newTrust = Math.min(100, s.govTrust + trustGain);
    const hourlyIncome = Math.floor(s.incomePerSecond().toNumber() * 3600);
    const shielded = (Object.entries(s.ownedFronts) as [string, FrontEntry][]).reduce((sum: number, [id, f]) => {
      const def = FRONT_CATALOG.find((fd) => fd.id === id);
      return sum + (def ? def.taxShieldPerHour * f.level : 0);
    }, 0);
    const offshore = s.getOffshoreTaxShield ? s.getOffshoreTaxShield() : { totalShieldedPerHour: 0, effectiveTaxRateDiscount: 0 };
    const totalShielded = shielded + offshore.totalShieldedPerHour;
    const baseRate = getTaxRate(newTrust);
    const govRep = (s as any).factionReputation?.['gov'] || 0;
    const govDiscount = Math.max(0, 1 - (govRep * 0.002));
    const havenDiscount = Math.max(0, 1 - offshore.effectiveTaxRateDiscount);
    const finalRate = baseRate * govDiscount * havenDiscount;
    const nextBill = Math.floor(Math.max(0, hourlyIncome - totalShielded) * finalRate);
    const notif = { id: `tax_paid_${Date.now()}`, type: 'tax_paid', title: 'Tax payment received', body: `$${paying.toLocaleString()} paid. Trust +${trustGain}. Next bill in 1h.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(paying), totalTaxPaid: s.totalTaxPaid + paying, taxBillAmount: nextBill, taxDueAt: nextDue, taxStreak: streak, govTrust: newTrust, legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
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
    const s = get();
    if (!(s.taxArrears > 0) || !(amount > 0)) return 0;
    const paying = Math.min(amount, s.taxArrears, s.money.toNumber());
    if (paying <= 0) return 0;
    const left = Math.max(0, s.taxArrears - paying);
    const notif = left <= 0
      ? { id: `arrears_clear_${Date.now()}`, type: 'tax_paid', title: 'Tax debt cleared', body: `$${Math.floor(paying).toLocaleString()} paid. Income garnishment lifted.`, t: Date.now(), read: false, severity: 'success' as const }
      : { id: `arrears_part_${Date.now()}`, type: 'tax_paid', title: 'Tax debt reduced', body: `$${Math.floor(paying).toLocaleString()} paid. $${Math.floor(left).toLocaleString()} still garnished.`, t: Date.now(), read: false, severity: 'info' as const };
    set({
      money: s.money.subtract(paying),
      taxArrears: left,
      totalTaxPaid: s.totalTaxPaid + paying,
      legalNotifications: [notif, ...s.legalNotifications].slice(0, 30),
    });
    return paying;
  },

  depositToVault: (amount: number) => {
    const s = get();
    if (s.money.lt(amount) || amount <= 0 || s.auditActive) return false;
    const fee = amount * 0.20;
    const netDeposit = amount - fee;
    set({ money: s.money.subtract(amount), legalVaultBalance: s.legalVaultBalance + netDeposit });
    return true;
  },

  withdrawFromVault: (amount: number) => {
    const s = get();
    if (s.legalVaultBalance < amount || amount <= 0 || s.auditActive || s.govTrust < 15) return false;
    const fee = amount * 0.20;
    const netWithdraw = amount - fee;
    set({ legalVaultBalance: s.legalVaultBalance - amount, money: s.money.add(netWithdraw) });
    return true;
  },

  buyFront: (id: string) => {
    const s   = get();
    const def = FRONT_CATALOG.find((f) => f.id === id);
    if (!def || s.ownedFronts[id] || s.money.lt(def.baseCost) || s.govTrust < def.requiresTrust) return false;
    const notif = { id: `front_buy_${Date.now()}`, type: 'front_buy', title: `${def.name} acquired`, body: `Trust +${def.trustOnBuy}. Hourly tax shield +$${def.taxShieldPerHour.toLocaleString()}/hr.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(def.baseCost), govTrust: Math.min(100, s.govTrust + def.trustOnBuy), ownedFronts: { ...s.ownedFronts, [id]: { level: 1, launderUsedToday: 0, lastDayReset: Date.now() } }, legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  upgradeFront: (id: string) => {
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
    if (s.money.lt(amount) || amount <= 0) return false;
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
    const s   = get();
    const now = Date.now();
    const updates: Partial<GameState> = {};
    const newNotifs = [...s.legalNotifications];

    // ── 1. Vault interest (every 60 min) ────────────────────────────────────
    if (s.legalVaultBalance > 0 && now - s.lastVaultInterestTick >= 60 * 60 * 1000 && !s.auditActive) {
      const ticksMissed   = Math.floor((now - s.lastVaultInterestTick) / (60 * 60 * 1000));
      const hourlyRate    = getVaultInterestRate(s.govTrust) / 24;
      const interest      = Math.floor(s.legalVaultBalance * hourlyRate * ticksMissed);
      if (interest > 0) {
        updates.legalVaultBalance   = s.legalVaultBalance + interest;
        updates.totalEarned         = s.totalEarned.add(interest);
        updates.lastVaultInterestTick = now - ((now - s.lastVaultInterestTick) % (60 * 60 * 1000));
        newNotifs.unshift({ id: `interest_${now}`, type: 'vault_interest', title: 'Vault interest credited', body: `$${interest.toLocaleString()} earned in Legal Vault.`, t: now, read: false, severity: 'info' });
      } else {
        updates.lastVaultInterestTick = now;
      }
    }

    // ── 2. Tax overdue → AUTOMATIC COLLECTION ────────────────────────────────
    //
    // Cash first, remainder to arrears. Being short no longer triggers an
    // audit on the spot — it puts you on an income garnishment you can work
    // off, which is the whole point of the rewrite. See `data/tax.ts` for the
    // penalty and compounding rules.
    if (s.taxBillAmount > 0 && now > s.taxDueAt && !s.auditActive) {
      const alreadyHasNotif = newNotifs.some(n => n.type === 'tax_overdue_penalty' && now - n.t < 60_000);
      if (!alreadyHasNotif) {
        const cash = toNumberSafe((updates.money ?? s.money) as any);
        const r    = settleOverdue(s.taxBillAmount, cash);
        const debt = s.taxArrears + r.toArrears;

        updates.money           = (updates.money ?? s.money).subtract(r.fromCash);
        updates.totalTaxPaid    = s.totalTaxPaid + r.fromCash;
        updates.taxArrears      = debt;
        updates.taxStreak       = 0;
        updates.taxDueAt        = now + TAX_PERIOD_MS;
        // Trust and suspicion scale with how badly it went. Paying late but in
        // full is a lapse; being unable to pay at all is a default.
        updates.govTrust        = Math.max(0, s.govTrust - (r.settledInFull ? 10 : 18));
        updates.suspicionPoints = Math.min(100, s.suspicionPoints + (r.settledInFull ? 12 : 22));
        // The paydown clock starts now — a save that has been sitting with
        // zero debt must not credit the whole gap against a brand-new one.
        if (r.toArrears > 0 && s.taxArrears <= 0) updates.lastTaxGarnishAt = now;

        newNotifs.unshift(r.settledInFull
          ? { id: `overdue_${now}`, type: 'tax_overdue_penalty', title: 'Tax auto-collected', body: `$${Math.floor(r.total).toLocaleString()} taken automatically — $${Math.floor(r.penalty).toLocaleString()} of that is the ${Math.round(OVERDUE_PENALTY * 100)}% late fee. Trust −10.`, t: now, read: false, severity: 'warning' }
          : { id: `overdue_${now}`, type: 'tax_overdue_penalty', title: 'TAX DEFAULT — income garnished', body: `Cash covered $${Math.floor(r.fromCash).toLocaleString()} of $${Math.floor(r.total).toLocaleString()}. The remaining $${Math.floor(debt).toLocaleString()} is being taken from your income at ${Math.round(GARNISH_RATE * 100)}% until it clears.`, t: now, read: false, severity: 'danger' });
      }
    }

    // ── 2b. Garnishment paydown ──────────────────────────────────────────────
    //
    // Income is ALREADY reduced by `garnishMultiplier` in
    // `_computeIncomePerSecond`, so nothing is subtracted from money here —
    // this only walks the debt down by what that reduction took. Subtracting
    // again would be the double-counting bug the Ledger exists to prevent.
    {
      const debtNow = (updates.taxArrears ?? s.taxArrears) ?? 0;
      if (debtNow > 0) {
        const netIps = s.incomePerSecond().toNumber();
        const paid   = garnishStep(debtNow, netIps, now - (s.lastTaxGarnishAt || now));
        const left   = Math.max(0, debtNow - paid);
        updates.taxArrears       = left;
        updates.lastTaxGarnishAt = now;
        if (paid > 0) updates.totalTaxPaid = (updates.totalTaxPaid ?? s.totalTaxPaid) + paid;
        if (left <= 0) {
          newNotifs.unshift({ id: `arrears_done_${now}`, type: 'tax_paid', title: 'Tax debt worked off', body: 'Garnishment lifted — your income is back to full.', t: now, read: false, severity: 'success' });
        } else if (arrearsTriggerAudit(left, updates.taxBillAmount ?? s.taxBillAmount)) {
          // The ceiling. Reaching it takes several ignored cycles, not one.
          const exempt = s.activeWaivers?.includes('audit_exemption');
          if (!exempt) {
            updates.auditActive     = true;
            updates.auditEndsAt     = now + 8 * 60 * 60 * 1000;
            updates.govTrust        = Math.max(0, s.govTrust - 25);
            updates.suspicionPoints = Math.min(100, s.suspicionPoints + 40);
            newNotifs.unshift({ id: `audit_tax_${now}`, type: 'audit_triggered', title: 'AUDIT TRIGGERED', body: `Tax debt reached $${Math.floor(left).toLocaleString()} - too many cycles unpaid. Accounts under full audit for 8 hours.`, t: now, read: false, severity: 'danger' });
          }
        }
      } else if (s.lastTaxGarnishAt !== now && s.taxArrears > 0) {
        updates.lastTaxGarnishAt = now;
      }
    }

    // ── 3. Audit resolution ──────────────────────────────────────────────────
    if (s.auditActive && now >= s.auditEndsAt) {
      // Audit fine: None! The vault is completely hidden and tax-free.
      const fine = 0;
      updates.auditActive      = false;
      updates.suspicionPoints   = Math.max(0, s.suspicionPoints - 30);
      newNotifs.unshift({ id: `audit_end_${now}`, type: 'audit_resolved', title: 'Audit complete', body: `Audit concluded. Your hidden vault was completely undetected! Accounts unfrozen.`, t: now, read: false, severity: 'success' });
    }

    // ── 4. Lifestyle check (every 6 hours) ──────────────────────────────────
    if (now - s.lastLifestyleCheck >= 6 * 60 * 60 * 1000 && !s.auditActive) {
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
      // If net worth is more than 8x what fronts legitimately earn annually → suspicious
      if (frontEarnedPerYear > 0 && netWorthEst > frontEarnedPerYear * 8) {
        const suspGain = Math.min(15, Math.floor(Math.log10(netWorthEst / Math.max(1, frontEarnedPerYear)) * 5));
        updates.suspicionPoints = Math.min(100, s.suspicionPoints + suspGain);
        if (suspGain >= 8) {
          newNotifs.unshift({ id: `lifestyle_${now}`, type: 'suspicious_transaction', title: 'Lifestyle check failed', body: `Your assets far exceed what your fronts legitimately earn. Suspicion +${suspGain}. Upgrade fronts or reduce exposure.`, t: now, read: false, severity: 'warning' });
        }
      } else if (Object.keys(s.ownedFronts).length === 0 && netWorthEst > 500_000) {
        // No fronts at all with significant wealth → big suspicion
        updates.suspicionPoints = Math.min(100, s.suspicionPoints + 12);
        newNotifs.unshift({ id: `nofronts_${now}`, type: 'suspicious_transaction', title: 'No legitimate businesses', body: 'You have wealth but no front businesses to justify it. Suspicion rising rapidly. Buy a front to cover your tracks.', t: now, read: false, severity: 'danger' });
      }
      // Audit trigger from high suspicion
      const newSusp = updates.suspicionPoints ?? s.suspicionPoints;
      const inspectorBribed = s.bribedOfficials?.includes('tax_inspector');
      const exempt = s.activeWaivers?.includes('audit_exemption');
      if (newSusp >= 85 && !s.auditActive && !inspectorBribed && !exempt) {
        updates.auditActive   = true;
        updates.auditEndsAt   = now + 8 * 60 * 60 * 1000;
        updates.govTrust      = Math.max(0, s.govTrust - 20);
        newNotifs.unshift({ id: `audit_susp_${now}`, type: 'audit_triggered', title: 'AUDIT TRIGGERED', body: 'Lifestyle check raised critical suspicion. Accounts under audit for 8 hours. Vault frozen.', t: now, read: false, severity: 'danger' });
      }
    }

    // ── 5. Suspicion natural decay (every 4 hours when trust >= 40) ─────────
    if (s.govTrust >= 40 && now - s.lastSuspicionDecay >= 4 * 60 * 60 * 1000 && s.suspicionPoints > 0) {
      updates.suspicionPoints   = Math.max(0, s.suspicionPoints - 8);
      updates.lastSuspicionDecay = now;
    } else if (now - s.lastSuspicionDecay >= 4 * 60 * 60 * 1000) {
      updates.lastSuspicionDecay = now;
    }

    // ── 6. Passive trust drift (every 12 hours — high trust decays slightly, low trust recovers slightly) ─
    if (now - s.lastTrustPassiveTick >= 12 * 60 * 60 * 1000) {
      updates.lastTrustPassiveTick = now;
      if (s.govTrust > 60 && Object.keys(s.ownedFronts).length === 0) {
        // No fronts → can't maintain high trust indefinitely
        updates.govTrust = Math.max(50, s.govTrust - 2);
      } else if (s.govTrust < 30 && Object.keys(s.ownedFronts).length > 0) {
        // Fronts + no criminal activity rebuilds trust slowly
        updates.govTrust = Math.min(30, s.govTrust + 3);
      }
    }

    // ── 7. Front income generation (hourly) ──────────────────────────────────
    if (Object.keys(s.ownedFronts).length > 0) {
      const hourMs = 60 * 60 * 1000;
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
        const hoursTicked = (now - s.lastTrustPassiveTick) / hourMs;
        if (hoursTicked > 0) {
          frontIncome += def.earnedIncomePerDay * f.level / 24 * Math.min(hoursTicked, 24);
        }
      });
      if (frontIncome > 0) {
        updates.money       = (updates.money ?? s.money).add(frontIncome);
        updates.totalEarned = (updates.totalEarned ?? s.totalEarned).add(frontIncome);
        updates.ownedFronts = updatedFronts;
      }
    }

    // ── 8. Update hourly tax bill (government auto-assesses your empire) ────
    {
      const hourlyIncome = Math.floor(s.incomePerSecond().toNumber() * 3600);
      const shielded = (Object.entries(s.ownedFronts) as [string, FrontEntry][]).reduce((sum, [id, f]) => {
        const def = FRONT_CATALOG.find(fd => fd.id === id);
        return sum + (def ? def.taxShieldPerHour * f.level : 0);
      }, 0);
      const offshore = s.getOffshoreTaxShield ? s.getOffshoreTaxShield() : { totalShieldedPerHour: 0, effectiveTaxRateDiscount: 0 };
      const totalShielded = shielded + offshore.totalShieldedPerHour;
      const taxable = Math.max(0, hourlyIncome - totalShielded);
      const baseRate = getTaxRate(updates.govTrust ?? s.govTrust);
      const govRep = (s as any).factionReputation?.['gov'] || 0;
      const govDiscount = Math.max(0, 1 - (govRep * 0.002)); // Up to 20% discount on tax rate
      const havenDiscount = Math.max(0, 1 - offshore.effectiveTaxRateDiscount);
      const finalRate = baseRate * govDiscount * havenDiscount;

      const bill = Math.floor(taxable * finalRate);
      if (bill !== s.taxBillAmount) {
        updates.taxBillAmount = bill;
        // Fire an assessment notification when a new bill is generated (once per hour)
        const lastAssessNotif = newNotifs.find(n => n.type === 'tax_assessment');
        if (!lastAssessNotif && bill > 0 && now >= s.taxDueAt - 60 * 60 * 1000 + 5_000) {
          newNotifs.unshift({ id: `assess_${now}`, type: 'tax_assessment', title: 'Tax assessment issued', body: `Empire earning $${hourlyIncome.toLocaleString()}/hr — $${totalShielded.toLocaleString()} sheltered. Tax bill: $${bill.toLocaleString()}.`, t: now, read: false, severity: 'info' });
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      updates.legalNotifications = newNotifs.slice(0, 30);
      set(updates as any);
    } else if (newNotifs.length !== s.legalNotifications.length) {
      set({ legalNotifications: newNotifs.slice(0, 30) });
    }
  },

  // Relocated from the crime code block (cut-paste only, no logic change) —
  // these are legal-system actions, not crime actions.
  bribeInspector: () => {
    const s = get();
    if (s.suspicionPoints <= 0) return false;
    const cost = Math.floor(s.incomePerSecond().toNumber() * 3600 * 0.5 + 10_000);
    if (s.money.lt(cost)) return false;
    const reduction = Math.min(s.suspicionPoints, 25);
    const notif = { id: `bribe_${Date.now()}`, type: 'bribe', title: 'Inspector Bribed', body: `Suspicion reduced by ${reduction} points. They won't talk.`, t: Date.now(), read: false, severity: 'warning' as const };
    set({ money: s.money.subtract(cost), suspicionPoints: Math.max(0, s.suspicionPoints - reduction), legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  payAuditFine: () => {
    const s = get();
    if (!s.auditActive) return false;
    const fine = Math.max(50_000, Math.floor(s.incomePerSecond().toNumber() * 3600 * 2));
    if (s.money.lt(fine)) return false;
    const notif = { id: `audit_fine_${Date.now()}`, type: 'audit_resolved', title: 'Audit Resolved', body: `Paid a $${fine.toLocaleString()} settlement. Vault unfrozen.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(fine), auditActive: false, auditEndsAt: 0, suspicionPoints: Math.max(0, s.suspicionPoints - 20), legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },
});
