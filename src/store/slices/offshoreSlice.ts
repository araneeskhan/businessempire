import type { StateCreator } from 'zustand';
import {
  OFFSHORE_HAVENS_CATALOG,
  COUNSEL_RETAINER_COST,
  NOMINEE_DIRECTORS_COST,
  INVESTIGATION_DURATION_MS,
  BASE_SUSPICION_THRESHOLD,
  getHavenTreatyStatus,
  BASE_REPATRIATION_FEE_PCT,
  DISCRETION_BONUS_DISCOUNT_PCT,
  RECOVERY_PHASE_FEE_PCT,
  type HavenId,
} from '../../data/offshoreHavens';
import { toNumberSafe } from '../../lib/num';
import type { GameState } from '../types';

export interface IncorporatedHavenState {
  incorporatedAt: number;
  vaultBalance: number;
  routingPct: number; // e.g. 0.15 = 15% of hourly revenue routed
  active: boolean;
}

export interface OffshoreSlice {
  incorporatedHavens: Record<string, IncorporatedHavenState>;
  globalSuspicion: number; // 0 - 100
  interpolInvestigationEndsAt: number; // 0 = inactive; >0 = active inquiry timestamp
  lastOffshoreTick: number;

  incorporateHaven: (havenId: HavenId) => { success: boolean; reason?: string };
  setHavenRouting: (havenId: HavenId, routingPct: number) => { success: boolean; reason?: string };
  depositToOffshoreVault: (havenId: HavenId, amount: number) => { success: boolean; reason?: string };
  withdrawFromOffshoreVault: (havenId: HavenId, amount: number) => { success: boolean; reason?: string };
  retainOffshoreCounsel: () => { success: boolean; reason?: string };
  appointNomineeDirectors: () => { success: boolean; reason?: string };
  tickOffshore: () => void;
  getOffshoreTaxShield: () => { totalShieldedPerHour: number; effectiveTaxRateDiscount: number };
}

export const createOffshoreSlice: StateCreator<GameState, [], [], OffshoreSlice> = (set, get) => ({
  incorporatedHavens: {},
  globalSuspicion: 0,
  interpolInvestigationEndsAt: 0,
  lastOffshoreTick: Date.now(),

  incorporateHaven: (havenId: HavenId) => {
    const s = get();
    const def = OFFSHORE_HAVENS_CATALOG[havenId];
    if (!def) return { success: false, reason: 'Invalid jurisdiction' };

    const existing = s.incorporatedHavens?.[havenId];
    if (existing && existing.active) {
      return { success: false, reason: 'Already incorporated in this jurisdiction' };
    }

    if (s.money.lt(def.licenseFee)) {
      return {
        success: false,
        reason: `Requires $${(def.licenseFee / 1_000_000).toFixed(1)}M incorporation fee`,
      };
    }

    const now = Date.now();
    const updatedHavens: Record<string, IncorporatedHavenState> = {
      ...(s.incorporatedHavens || {}),
      [havenId]: {
        incorporatedAt: now,
        vaultBalance: existing?.vaultBalance || 0,
        routingPct: 0,
        active: true,
      },
    };

    const notif = {
      id: `haven_inc_${now}`,
      type: 'haven_incorporated',
      title: `${def.name} Entity Incorporated`,
      body: `${def.entityType} chartered in ${def.country}. Retainer: $${def.hourlyRetainer.toLocaleString()}/hr.`,
      t: now,
      read: false,
      severity: 'success' as const,
    };

    set({
      money: s.money.subtract(def.licenseFee),
      incorporatedHavens: updatedHavens,
      legalNotifications: [notif, ...(s.legalNotifications || [])].slice(0, 30),
    });

    s._logTx?.('expense', `Offshore Incorporation: ${def.name}`, def.licenseFee);
    return { success: true };
  },

  setHavenRouting: (havenId: HavenId, routingPct: number) => {
    const s = get();
    const def = OFFSHORE_HAVENS_CATALOG[havenId];
    const haven = s.incorporatedHavens?.[havenId];
    if (!def || !haven || !haven.active) {
      return { success: false, reason: 'Jurisdiction not active' };
    }

    const clampedPct = Math.max(0, Math.min(def.maxRoutingPct, routingPct));
    const updatedHavens = {
      ...s.incorporatedHavens,
      [havenId]: {
        ...haven,
        routingPct: clampedPct,
      },
    };

    set({ incorporatedHavens: updatedHavens });
    return { success: true };
  },

  depositToOffshoreVault: (havenId: HavenId, amount: number) => {
    const s = get();
    const def = OFFSHORE_HAVENS_CATALOG[havenId];
    const haven = s.incorporatedHavens?.[havenId];
    if (!def || !haven || !haven.active) {
      return { success: false, reason: 'Jurisdiction not active' };
    }

    if (s.interpolInvestigationEndsAt > Date.now()) {
      return { success: false, reason: 'Transfers frozen pending FinCEN / Interpol inquiry' };
    }

    if (amount <= 0 || s.money.lt(amount)) {
      return { success: false, reason: 'Insufficient cash for wire transfer' };
    }

    if (haven.vaultBalance + amount > def.vaultCap) {
      return {
        success: false,
        reason: `Exceeds vault capacity ($${(def.vaultCap / 1_000_000).toFixed(0)}M cap)`,
      };
    }

    const now = Date.now();
    const updatedHavens = {
      ...s.incorporatedHavens,
      [havenId]: {
        ...haven,
        vaultBalance: haven.vaultBalance + amount,
      },
    };

    const notif = {
      id: `haven_dep_${now}`,
      type: 'haven_deposit',
      title: 'Offshore Transfer Cleared',
      body: `$${Math.floor(amount).toLocaleString()} deposited into ${def.name} vault. Assets protected from domestic garnishment.`,
      t: now,
      read: false,
      severity: 'info' as const,
    };

    set({
      money: s.money.subtract(amount),
      incorporatedHavens: updatedHavens,
      legalNotifications: [notif, ...(s.legalNotifications || [])].slice(0, 30),
    });

    s._logTx?.('expense', `Offshore Vault Deposit: ${def.name}`, amount);
    return { success: true };
  },

  withdrawFromOffshoreVault: (havenId: HavenId, amount: number) => {
    const s = get();
    const def = OFFSHORE_HAVENS_CATALOG[havenId];
    const haven = s.incorporatedHavens?.[havenId];
    if (!def || !haven || !haven.active) {
      return { success: false, reason: 'Jurisdiction not active' };
    }

    if (s.interpolInvestigationEndsAt > Date.now()) {
      return { success: false, reason: 'Transfers frozen pending FinCEN / Interpol inquiry' };
    }

    if (amount <= 0 || haven.vaultBalance < amount) {
      return { success: false, reason: 'Insufficient funds in offshore vault' };
    }

    const now = Date.now();
    
    // Wire fee logic
    let baseFeePct = BASE_REPATRIATION_FEE_PCT;
    if (s.economicPhase === 'recovery') {
      baseFeePct = RECOVERY_PHASE_FEE_PCT;
    }
    const activeHavensCount = Object.values(s.incorporatedHavens || {}).filter(h => h.active).length;
    if (activeHavensCount >= 2) {
      baseFeePct = Math.max(0, baseFeePct - DISCRETION_BONUS_DISCOUNT_PCT);
    }

    const fee = amount * baseFeePct;
    const netAmount = amount - fee;

    const updatedHavens = {
      ...s.incorporatedHavens,
      [havenId]: {
        ...haven,
        vaultBalance: haven.vaultBalance - amount,
      },
    };

    const notif = {
      id: `haven_wd_${now}`,
      type: 'haven_withdraw',
      title: 'Offshore Repatriation',
      body: fee > 0 
        ? `$${Math.floor(netAmount).toLocaleString()} repatriated from ${def.name}. Wire fee: $${Math.floor(fee).toLocaleString()} (${(baseFeePct * 100).toFixed(0)}%).`
        : `$${Math.floor(netAmount).toLocaleString()} repatriated from ${def.name} with 0% fee.`,
      t: now,
      read: false,
      severity: 'info' as const,
    };

    set({
      money: s.money.add(netAmount),
      incorporatedHavens: updatedHavens,
      legalNotifications: [notif, ...(s.legalNotifications || [])].slice(0, 30),
    });

    s._logTx?.('income', `Offshore Vault Repatriation: ${def.name}`, netAmount);
    return { success: true };
  },

  retainOffshoreCounsel: () => {
    const s = get();
    const now = Date.now();
    if (s.interpolInvestigationEndsAt <= now) {
      return { success: false, reason: 'No active Interpol or FinCEN inquiry' };
    }

    if (s.money.lt(COUNSEL_RETAINER_COST)) {
      return {
        success: false,
        reason: `Emergency defense retainer requires $${(COUNSEL_RETAINER_COST / 1_000_000).toFixed(1)}M`,
      };
    }

    const notif = {
      id: `counsel_retained_${now}`,
      type: 'counsel_retained',
      title: 'Defense Counsel Retained',
      body: 'International defense counsel filed sovereign immunity injunction. FinCEN inquiry dismissed; accounts unlocked.',
      t: now,
      read: false,
      severity: 'success' as const,
    };

    set({
      money: s.money.subtract(COUNSEL_RETAINER_COST),
      interpolInvestigationEndsAt: 0,
      globalSuspicion: Math.max(0, s.globalSuspicion - 50),
      legalNotifications: [notif, ...(s.legalNotifications || [])].slice(0, 30),
    });

    s._logTx?.('expense', 'Offshore Defense Counsel', COUNSEL_RETAINER_COST);
    return { success: true };
  },

  appointNomineeDirectors: () => {
    const s = get();
    const now = Date.now();
    if (s.money.lt(NOMINEE_DIRECTORS_COST)) {
      return {
        success: false,
        reason: `Nominee restructuring requires $${(NOMINEE_DIRECTORS_COST / 1_000).toFixed(0)}K`,
      };
    }

    if (s.globalSuspicion <= 5) {
      return { success: false, reason: 'Global suspicion is already minimal' };
    }

    const notif = {
      id: `nominee_directors_${now}`,
      type: 'nominee_directors',
      title: 'Nominee Directors Appointed',
      body: 'Shell ownership transferred to audited third-party fiduciaries. Global suspicion −35.',
      t: now,
      read: false,
      severity: 'success' as const,
    };

    set({
      money: s.money.subtract(NOMINEE_DIRECTORS_COST),
      globalSuspicion: Math.max(0, s.globalSuspicion - 35),
      legalNotifications: [notif, ...(s.legalNotifications || [])].slice(0, 30),
    });

    s._logTx?.('expense', 'Nominee Directors Restructure', NOMINEE_DIRECTORS_COST);
    return { success: true };
  },

  tickOffshore: () => {
    const s = get();
    const now = Date.now();
    const lastTick = s.lastOffshoreTick || now;
    const deltaMs = Math.min(now - lastTick, 24 * 60 * 60 * 1000);

    if (deltaMs < 10_000) return;

    const hoursPassed = deltaMs / (60 * 60 * 1000);
    const newNotifs = [...(s.legalNotifications || [])];
    let investigationEndsAt = s.interpolInvestigationEndsAt || 0;
    let suspicion = s.globalSuspicion || 0;

    // 1. Inquest expiration
    if (investigationEndsAt > 0 && now >= investigationEndsAt) {
      investigationEndsAt = 0;
      suspicion = Math.min(suspicion, 40);
      newNotifs.unshift({
        id: `interpol_end_${now}`,
        type: 'interpol_inquest_end',
        title: 'FinCEN Inquiry Concluded',
        body: 'Statute of limitations elapsed on sovereign inquiry. Offshore accounts fully restored.',
        t: now,
        read: false,
        severity: 'info' as const,
      });
    }

    // 2. Retainers and vault interest
    const havens = s.incorporatedHavens || {};
    let totalRetainers = 0;
    let totalYieldEarned = 0;
    let totalRoutingFraction = 0;
    const updatedHavens: Record<string, IncorporatedHavenState> = {};

    for (const [id, haven] of Object.entries(havens)) {
      const def = OFFSHORE_HAVENS_CATALOG[id as HavenId];
      if (!def || !haven.active) {
        updatedHavens[id] = haven;
        continue;
      }

      totalRetainers += Math.floor(def.hourlyRetainer * hoursPassed);
      totalRoutingFraction += haven.routingPct || 0;

      // Accrue compound vault interest
      const { isExposed } = getHavenTreatyStatus(id as HavenId, now);
      const yieldMult = isExposed ? 0.5 : 1.0;
      const interest = Math.floor(haven.vaultBalance * def.hourlyVaultYieldPct * yieldMult * hoursPassed);
      const newBalance = Math.min(def.vaultCap, haven.vaultBalance + interest);
      totalYieldEarned += interest;

      updatedHavens[id] = {
        ...haven,
        vaultBalance: newBalance,
      };
    }

    // 3. Suspicion accumulation / decay
    let riskReduction = 0;
    for (const [id, haven] of Object.entries(havens)) {
      if (!haven.active) continue;
      const def = OFFSHORE_HAVENS_CATALOG[id as HavenId];
      if (def?.interpolRiskReductionPct) {
        const { isExposed } = getHavenTreatyStatus(id as HavenId, now);
        const penaltyMult = isExposed ? 0.5 : 1.0;
        riskReduction += def.interpolRiskReductionPct * penaltyMult;
      }
    }
    riskReduction = Math.min(0.9, riskReduction); // cap at 90%

    if (totalRoutingFraction > 0) {
      // Routing revenue generates suspicion based on intensity
      const suspicionGain = (totalRoutingFraction * 10) * (1 - riskReduction) * hoursPassed;
      suspicion = Math.min(100, suspicion + suspicionGain);
    } else {
      // Natural decay when no revenue is actively routed offshore
      suspicion = Math.max(0, suspicion - 1.5 * hoursPassed);
    }

    // Check for Interpol trigger
    if (suspicion >= BASE_SUSPICION_THRESHOLD && investigationEndsAt <= 0) {
      investigationEndsAt = now + INVESTIGATION_DURATION_MS;
      suspicion = 100;
      newNotifs.unshift({
        id: `interpol_alert_${now}`,
        type: 'interpol_investigation',
        title: '🚨 FinCEN / Interpol Inquest',
        body: 'Aggressive capital flight flagged by international regulators! Offshore transfers frozen. Retain defense counsel or wait out inquiry.',
        t: now,
        read: false,
        severity: 'danger' as const,
      });
    }

    // Apply updates
    let updatedMoney = s.money;
    if (totalRetainers > 0) {
      updatedMoney = updatedMoney.subtract(totalRetainers);
    }

    set({
      money: updatedMoney,
      totalEarned: s.totalEarned.add(totalYieldEarned),
      incorporatedHavens: updatedHavens,
      globalSuspicion: Math.round(suspicion * 10) / 10,
      interpolInvestigationEndsAt: investigationEndsAt,
      lastOffshoreTick: now,
      legalNotifications: newNotifs.slice(0, 30),
    });
  },

  getOffshoreTaxShield: () => {
    const s = get();
    const havens = s.incorporatedHavens || {};
    const now = Date.now();
    const hourlyIncome = Math.floor(s.incomePerSecond().toNumber() * 3600);

    let totalRoutingFraction = 0;
    let rateDiscount = 0;

    for (const [id, haven] of Object.entries(havens)) {
      if (!haven.active) continue;
      const def = OFFSHORE_HAVENS_CATALOG[id as HavenId];
      if (!def) continue;
      
      const { isExposed } = getHavenTreatyStatus(id as HavenId, now);
      const penaltyMult = isExposed ? 0.5 : 1.0;

      totalRoutingFraction += (haven.routingPct || 0) * penaltyMult;
      if (def.taxRateDiscountPct) {
        rateDiscount += def.taxRateDiscountPct * penaltyMult;
      }
    }

    // Clamped so at least 25% of gross revenue remains in domestic tax base
    const effectiveRoutingFraction = Math.min(0.75, totalRoutingFraction);
    const totalShieldedPerHour = Math.floor(hourlyIncome * effectiveRoutingFraction);
    const effectiveTaxRateDiscount = Math.min(0.30, rateDiscount);

    return {
      totalShieldedPerHour,
      effectiveTaxRateDiscount,
    };
  },
});
