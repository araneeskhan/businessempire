import type { StateCreator } from 'zustand';
import { toNumberSafe } from '../../lib/num';
import { FRONT_CATALOG, getTaxRate, getVaultInterestRate } from '../../data/frontBusinesses';
import { PROPERTY_CATALOG, type OwnedProperty } from '../../data/properties';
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
    const nextDue   = Date.now() + 60 * 60 * 1000;
    const newTrust = Math.min(100, s.govTrust + trustGain);
    const hourlyIncome = Math.floor(s.incomePerSecond().toNumber() * 3600);
    const shielded = (Object.entries(s.ownedFronts) as [string, FrontEntry][]).reduce((sum: number, [id, f]) => {
      const def = FRONT_CATALOG.find((fd) => fd.id === id);
      return sum + (def ? def.taxShieldPerHour * f.level : 0);
    }, 0);
    const nextBill = Math.floor(Math.max(0, hourlyIncome - shielded) * getTaxRate(newTrust));
    const notif = { id: `tax_paid_${Date.now()}`, type: 'tax_paid', title: 'Tax payment received', body: `$${paying.toLocaleString()} paid. Trust +${trustGain}. Next bill in 1h.`, t: Date.now(), read: false, severity: 'success' as const };
    set({ money: s.money.subtract(paying), totalTaxPaid: s.totalTaxPaid + paying, taxBillAmount: nextBill, taxDueAt: nextDue, taxStreak: streak, govTrust: newTrust, legalNotifications: [notif, ...s.legalNotifications].slice(0, 30) });
    return true;
  },

  depositToVault: (amount: number) => {
    const s = get();
    if (s.money.lt(amount) || amount <= 0 || s.auditActive) return false;
    set({ money: s.money.subtract(amount), legalVaultBalance: s.legalVaultBalance + amount });
    return true;
  },

  withdrawFromVault: (amount: number) => {
    const s = get();
    if (s.legalVaultBalance < amount || amount <= 0 || s.auditActive || s.govTrust < 15) return false;
    set({ legalVaultBalance: s.legalVaultBalance - amount, money: s.money.add(amount) });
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
    const { nextAuthorityInvestigationAt, authorityInvestigationEndsAt, ownedProperties } = get();
    const now = Date.now();
    // Only trigger if player owns at least one property tier >= airport
    const hasHighTier = ['airport','space_station','megayacht','private_island','oil_empire','tech_megacorp']
      .some(pid => ownedProperties[pid]);
    if (!hasHighTier) return;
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
        updates.money               = s.money.add(interest);
        updates.totalEarned         = s.totalEarned.add(interest);
        updates.lastVaultInterestTick = now - ((now - s.lastVaultInterestTick) % (60 * 60 * 1000));
        newNotifs.unshift({ id: `interest_${now}`, type: 'vault_interest', title: 'Vault interest credited', body: `$${interest.toLocaleString()} earned from Legal Vault.`, t: now, read: false, severity: 'info' });
      } else {
        updates.lastVaultInterestTick = now;
      }
    }

    // ── 2. Tax overdue check ─────────────────────────────────────────────────
    if (s.taxBillAmount > 0 && now > s.taxDueAt && !s.auditActive) {
      const penalty    = Math.floor(s.taxBillAmount * 0.35);
      const totalOwed  = s.taxBillAmount + penalty;
      const canAfford  = s.money.gte(totalOwed);
      if (canAfford) {
        // Auto-collect with penalty + heavy trust hit
        const alreadyHasNotif = newNotifs.some(n => n.type === 'tax_overdue_penalty' && now - n.t < 60_000);
        if (!alreadyHasNotif) {
          updates.money         = (updates.money ?? s.money).subtract(totalOwed);
          updates.totalTaxPaid  = s.totalTaxPaid + totalOwed;
          updates.govTrust      = Math.max(0, s.govTrust - 15);
          updates.taxStreak     = 0;
          updates.taxDueAt      = now + 60 * 60 * 1000;
          updates.suspicionPoints = Math.min(100, s.suspicionPoints + 20);
          newNotifs.unshift({ id: `overdue_${now}`, type: 'tax_overdue_penalty', title: 'TAX OVERDUE — Auto-collected', body: `$${totalOwed.toLocaleString()} seized with 35% penalty. Trust −15. Pay on time next cycle.`, t: now, read: false, severity: 'danger' });
        }
      } else {
        // Can't pay → immediate audit
        if (!s.auditActive) {
          updates.auditActive     = true;
          updates.auditEndsAt     = now + 8 * 60 * 60 * 1000;
          updates.govTrust        = Math.max(0, s.govTrust - 25);
          updates.taxStreak       = 0;
          updates.suspicionPoints = Math.min(100, s.suspicionPoints + 40);
          newNotifs.unshift({ id: `audit_tax_${now}`, type: 'audit_triggered', title: 'AUDIT TRIGGERED', body: 'Could not collect overdue taxes. Your accounts are under full audit for 8 hours.', t: now, read: false, severity: 'danger' });
        }
      }
    }

    // ── 3. Audit resolution ──────────────────────────────────────────────────
    if (s.auditActive && now >= s.auditEndsAt) {
      // Audit fine: 25% of vault balance
      const fine = Math.floor(s.legalVaultBalance * 0.25);
      updates.auditActive      = false;
      updates.legalVaultBalance = Math.max(0, s.legalVaultBalance - fine);
      updates.suspicionPoints   = Math.max(0, s.suspicionPoints - 30);
      newNotifs.unshift({ id: `audit_end_${now}`, type: 'audit_resolved', title: 'Audit complete', body: `Audit concluded. Vault fine: $${fine.toLocaleString()}. Accounts unfrozen.`, t: now, read: false, severity: 'warning' });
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
      const inspectorBribed = s.bribedOfficials.includes('tax_inspector');
      if (newSusp >= 85 && !s.auditActive && !inspectorBribed) {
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
      const taxable = Math.max(0, hourlyIncome - shielded);
      const bill = Math.floor(taxable * getTaxRate(updates.govTrust ?? s.govTrust));
      if (bill !== s.taxBillAmount) {
        updates.taxBillAmount = bill;
        // Fire an assessment notification when a new bill is generated (once per hour)
        const lastAssessNotif = newNotifs.find(n => n.type === 'tax_assessment');
        if (!lastAssessNotif && bill > 0 && now >= s.taxDueAt - 60 * 60 * 1000 + 5_000) {
          newNotifs.unshift({ id: `assess_${now}`, type: 'tax_assessment', title: 'Tax assessment issued', body: `Empire earning $${hourlyIncome.toLocaleString()}/hr — $${shielded.toLocaleString()} sheltered. Tax bill: $${bill.toLocaleString()}.`, t: now, read: false, severity: 'info' });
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
