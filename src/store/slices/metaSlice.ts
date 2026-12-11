import type { StateCreator } from 'zustand';
import { DEFAULT_GRAPHICS, sanitizeGraphics, type GraphicsQuality } from '../../data/sceneMotion';
import { track } from '../../lib/analytics';
import { tutorialBucket } from '../../data/telemetry';
import { Decimal, D, toNumberSafe } from '../../lib/num';
import { settleDueLoans, collectOverdue, LOAN_LATE_FEE, LOAN_GARNISH_RATE } from '../../data/loans';
import {
  PROPERTY_CATALOG, getMaintenanceRate, getPropertyBaseGrossPerSecond,
  getPropertyMilestoneMultiplier, getPropertyCampaign, type OwnedProperty,
} from '../../data/properties';
import { PRESTIGE_UPGRADES } from '../../data/prestigeUpgrades';
import { RESEARCH_CATALOG } from '../../data/research';
import { researchStrength } from '../../data/researchProgress';
import { FLEET_CATALOG, fleetHourlyMaintenance } from '../../data/transportation';
import {
  incomePerSecond as _computeIncomePerSecondCached,
  stockPortfolioValue as _computeStockPortfolioValueCached,
  netWorth as _computeNetWorthCached,
  netWorthParts as _computeNetWorthPartsCached,
  incomePerSecondOf,
  type NetWorthParts,
} from '../derived';
import {
  applyOutcome as applyAnalystOutcome,
  type Affinity as AnalystAffinity,
  type MoveCategory as AnalystCategory,
} from '../../data/analyst';
import type { GameState } from '../types';
import { creditTaxIncome } from '../taxOffice';
import { garnishMultiplier } from '../../data/tax';
import { operatingFleetCount } from '../../data/transportOperations';

export interface MetaSlice {
  saveVersion: number;
  analyticsConsent: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  hapticsEnabled: boolean;
  reducedMotion: boolean;
  /** 3D scene motion budget (data/sceneMotion.ts). Device setting, persisted. */
  graphicsQuality: GraphicsQuality;
  /** World chat players muted on this account (social codes). A soft, local hide; block is server-side. */
  chatMutedCodes: string[];
  tutorialStep: number;
  notificationsEnabled: boolean;
  money: Decimal;
  totalEarned: Decimal;
  lastTickTime: number;
  xp: number;
  _hasHydrated: boolean;
  offlineEarnings: number | null;
  offlineSeconds: number | null;
  gameStartTime: number;
  empireNamee: string;
  avatarId: string;
  playerBio: string;
  netWorthHistory: { t: number; v: number }[];
  lastNetWorthSnap: number;
  transactions: { id: string; type: string; label: string; amount: number; t: number }[];
  /**
   * Notification id → the timestamp it becomes visible again.
   *
   * Persisted so a snooze survives a restart, and a MAP rather than a Set
   * because dismissing is not muting: see `SNOOZE_MS` in data/notifications.ts
   * for why a still-true critical condition has to come back.
   */
  notifSnoozes: Record<string, number>;
  /**
   * The Analyst's on-device preference model — category → affinity in [0,1].
   *
   * Persisted for the same reason `notifSnoozes` is: it is a model of THIS
   * player built from their own behaviour, and re-learning it from scratch on
   * every restart would make it permanently neutral and therefore pointless.
   * A plain map rather than a class so it serialises as-is; see
   * `data/analyst.ts` for why the weights it produces are clamped.
   */
  analystAffinity: AnalystAffinity;

  incomePerSecond: () => Decimal;
  stockPortfolioValue: () => number;
  netWorth: () => number;
  /** netWorth() split into named asset buckets — never re-derive these by subtraction. */
  netWorthParts: () => NetWorthParts;
  canAfford: (cost: number) => boolean;
  maintenanceCostPerSecond: () => number;
  totalHourlyMaintenance: () => number;
  tick: () => void;
  addMoney: (amount: number) => void;
  setEmpireNamee: (name: string) => void;
  setAvatarId: (id: string) => void;
  setPlayerBio: (bio: string) => void;
  dismissOfflineEarnings: () => void;
  snoozeNotification: (id: string, until: number) => void;
  setNotifSnoozes: (next: Record<string, number>) => void;
  /** One round of Analyst learning. `taken` null means "shown, acted on nothing". */
  recordAnalystOutcome: (taken: AnalystCategory | null, shown: AnalystCategory[]) => void;
  setHasHydrated: (v: boolean) => void;
  setAnalyticsConsent: (v: boolean) => void;
  setMusicEnabled: (v: boolean) => void;
  setSfxEnabled: (v: boolean) => void;
  setHapticsEnabled: (v: boolean) => void;
  setReducedMotion: (v: boolean) => void;
  setGraphicsQuality: (v: GraphicsQuality) => void;
  toggleChatMute: (code: string) => void;
  advanceTutorial: () => void;
  resetTutorial: () => void;
  setNotificationsEnabled: (v: boolean) => void;
  _logTx: (type: string, label: string, amount: number) => void;
}

export const createMetaSlice: StateCreator<GameState, [], [], MetaSlice> = (set, get) => ({
  saveVersion: 0, // overwritten by gameStore.ts's SAVE_VERSION at store-creation time
  analyticsConsent: true,
  musicEnabled:    true,
  sfxEnabled:      true,
  hapticsEnabled:  true,
  reducedMotion:   false,
  graphicsQuality: DEFAULT_GRAPHICS,
  chatMutedCodes: [],
  tutorialStep:    0,
  notificationsEnabled: true,
  money: D(5000),
  totalEarned: D(5000),
  lastTickTime: Date.now(),
  xp: 0,
  _hasHydrated: false,
  offlineEarnings: null,
  offlineSeconds: null,

  gameStartTime: Date.now(),
  empireNamee: '',
  avatarId: 'don',
  playerBio: '',

  netWorthHistory: [],
  lastNetWorthSnap: 0,

  transactions: [],
  notifSnoozes: {},
  analystAffinity: {},

  incomePerSecond: () => _computeIncomePerSecondCached(get()),

  stockPortfolioValue: () => _computeStockPortfolioValueCached(get()),

  netWorth: () => _computeNetWorthCached(get()),

  netWorthParts: () => _computeNetWorthPartsCached(get()),

  canAfford: (cost) => get().money.gte(cost),

  maintenanceCostPerSecond: () => {
    const state = get();
    const ownedProperties = state.ownedProperties ?? {};
    const now = Date.now();
    const megaBuffs = state.getMegaProjectBuffs?.();
    const industryBuffs = state.getDomesticIndustryBuffs?.();
    const maintenanceDiscount = (megaBuffs?.propertyMaintenanceDiscountPct ?? 0)
      + (state.activeWaivers?.includes('green_subsidy') ? 0.15 : 0);
    const prestigeMilestoneMult = (state.purchasedPrestigeUpgrades ?? []).reduce((mult, id) =>
      mult * (PRESTIGE_UPGRADES.find(upgrade => upgrade.id === id)?.milestoneMult ?? 1), 1);
    const researchMilestoneBoost = (state.completedResearch ?? []).reduce((bonus, id) => {
      return bonus + (RESEARCH_CATALOG.find(research => research.id === id)?.milestoneBoost ?? 0) * researchStrength(state.activeBoosts?.[id], now);
    }, 0);
    let total = 0;
    for (const [id, owned] of Object.entries(ownedProperties) as [string, OwnedProperty][]) {
      const def = PROPERTY_CATALOG.find(p => p.id === id);
      if (!def) continue;
      const baseMilestone = getPropertyMilestoneMultiplier(def, owned.count);
      let grossIncome = getPropertyBaseGrossPerSecond(def, owned.count, owned.upgradeLevel, owned.hasManager)
        * (prestigeMilestoneMult + researchMilestoneBoost / baseMilestone);
      if ((state.activeAdCampaigns?.[id] ?? 0) > now) {
        grossIncome *= getPropertyCampaign(owned.campaignGoal).incomeMultiplier;
      }
      if (megaBuffs?.commercialIncomeBonusPct && (def.tier === 'office' || def.tier === 'mall' || def.tier === 'skyscraper' || def.tier === 'hotel')) {
        grossIncome *= (1 + megaBuffs.commercialIncomeBonusPct);
      }
      if (megaBuffs?.residentialIncomeBonusPct && def.tier === 'apartment') {
        grossIncome *= (1 + megaBuffs.residentialIncomeBonusPct);
      }
      
      if (industryBuffs?.officeBonus && (def.tier === 'office' || def.tier === 'skyscraper')) {
        grossIncome *= (1 + industryBuffs.officeBonus);
      }
      if (industryBuffs?.retailBonus && def.tier === 'mall') {
        grossIncome *= (1 + industryBuffs.retailBonus);
      }
      
      total += grossIncome * getMaintenanceRate(def.tier, owned.count) * (1 - maintenanceDiscount);
    }
    return total;
  },

  totalHourlyMaintenance: () => {
    const s = get();
    const propMaintPerSec = s.maintenanceCostPerSecond();
    let fleetMaintPerHour = 0;
    const ownedFleets = s.ownedFleets ?? {};
    const megaBuffs = (s as any).getMegaProjectBuffs ? (s as any).getMegaProjectBuffs() : null;
    let discount = megaBuffs?.groundTransportDiscountPct ?? 0;
    
    const activeWaivers = (s as any).activeWaivers || [];
    if (activeWaivers.includes('labor_waiver')) {
      discount += 0.15; // 15% labor wage reduction
    }

    for (const [fleetId, rawEntry] of Object.entries(ownedFleets)) {
      const entry = rawEntry as { count: number; level: number };
      if (!entry || entry.count < 1) continue;
      const def = FLEET_CATALOG.find(f => f.id === fleetId);
      if (!def) continue;
      fleetMaintPerHour += fleetHourlyMaintenance(def, entry.count, entry.level, discount);
    }
    return Math.round(propMaintPerSec * 3600 + fleetMaintPerHour);
  },

  tick: () => {
    const now = Date.now();
    const state = get();
    const { lastTickTime, incomePerSecond, drawnCard, lastNetWorthSnap, netWorthHistory, wantedLevel, bustUntil } = state;
    const loans = (state as any).loans || [];
    const legalNotifications = (state as any).legalNotifications || [];
    
    // Loans: collect from cash when due; what cash can't cover turns overdue
    // (one late fee) and is withheld from income below (data/loans.ts).
    if (loans.length > 0) {
      const settled = settleDueLoans(loans, toNumberSafe(state.money), now);
      if (settled.cleared.length || settled.defaulted.length) {
        const notes = [
          ...settled.cleared.map(l => ({ id: `loan_collected_${l.id}`, timestamp: now, type: 'info',
            title: 'Loan repaid automatically', message: `$${Math.floor(l.totalDue).toLocaleString()} was collected from your cash on the due date.`, read: false })),
          ...settled.defaulted.map(l => ({ id: `loan_overdue_${l.id}`, timestamp: now, type: 'warning',
            title: 'Loan overdue', message: `Cash didn't cover it. $${Math.floor(l.totalDue).toLocaleString()} (with a ${Math.round(LOAN_LATE_FEE * 100)}% late fee) is now taken from ${Math.round(LOAN_GARNISH_RATE * 100)}% of your income until paid.`, read: false })),
        ];
        set(s => ({ loans: settled.loans, money: Decimal.max(D(0), s.money.subtract(settled.paid)),
          legalNotifications: [...notes, ...legalNotifications].slice(0, 30) } as any));
      }
    }

    // Cap foreground-tick delta at 5s - anything larger belongs to offline earnings
    const elapsedMs  = Math.max(0, Math.min(now - lastTickTime, 5_000));
    const elapsed    = elapsedMs / 1000;
    let incomeRate = toNumberSafe(incomePerSecond());
    const vehicles = FLEET_CATALOG.reduce((sum, fleet) => sum + operatingFleetCount(state, fleet.id), 0);
    if (vehicles > 0 && elapsed > 0) {
      const sinceFuelTick = Math.max(0, (now - elapsedMs - state.lastTransportTick) / 1000);
      const remainingFuel = Math.max(0, state.fuelReserve - vehicles * sinceFuelTick);
      const running = Math.min(elapsed, remainingFuel / vehicles);
      if (running < elapsed) {
        const transportRate = state.transportIncomePerSec();
        incomeRate = incomePerSecondOf({ ...state, transportIncomePerSec: () => transportRate * running / elapsed }).toNumber();
      }
    }
    const gross = incomeRate / garnishMultiplier(state.taxArrears) * elapsed;
    // Accumulate actual elapsed ms as active seconds (not a fixed integer per tick)
    const activeIncrement = drawnCard ? 0 : elapsed;

    // Wanted-level police pressure: active drain per second while not in custody.
    // Star 1-2 = $50/s, star 3-4 = $300/s, star 5 = $1 500/s (bodyguard bribes, safe houses, etc.)
    const wantedDrainRate = bustUntil > now ? 0
      : wantedLevel >= 5 ? 1_500
      : wantedLevel >= 3 ? 300
      : wantedLevel >= 1 ? 50
      : 0;
    const wantedDrain = wantedDrainRate * elapsed;

    // Net worth snapshot every 5 min (max 288 entries = 24h)
    const snapInterval = 5 * 60 * 1000;
    let nwUpdates: Partial<GameState> = {};
    if (now - lastNetWorthSnap >= snapInterval) {
      const nw = get().netWorth();
      const newHistory = [...netWorthHistory, { t: now, v: nw }].slice(-288);
      nwUpdates = { netWorthHistory: newHistory, lastNetWorthSnap: now };
    }

    set(s => {
      const credit = creditTaxIncome(s, gross, now - elapsedMs, now);
      // Overdue loans take a capped share of what just landed, never all of it.
      const collection = s.loans.some(l => l.overdue) ? collectOverdue(s.loans, credit.net) : null;
      return { ...credit.patch,
        ...(collection ? { loans: collection.loans } : {}),
        money: Decimal.max(D(0), (credit.patch.money ?? s.money).subtract(wantedDrain + (collection?.withheld ?? 0))),
        totalEarned: s.totalEarned.add(credit.gross), lastTickTime: now,
        powerCardActiveSec: s.powerCardActiveSec + activeIncrement, ...nwUpdates,
      };
    });
  },

  addMoney: (amount) => set(s => ({ money: s.money.add(amount), totalEarned: s.totalEarned.add(amount) })),
  setEmpireNamee: (name: string) => set({ empireNamee: name }),
  setAvatarId: (id: string) => set({ avatarId: id }),
  setPlayerBio: (bio: string) => set({ playerBio: bio }),

  dismissOfflineEarnings: () => set({ offlineEarnings: null, offlineSeconds: null }),

  snoozeNotification: (id: string, until: number) =>
    set((s: GameState) => ({ notifSnoozes: { ...s.notifSnoozes, [id]: until } })),
  setNotifSnoozes: (next: Record<string, number>) => set({ notifSnoozes: next }),

  recordAnalystOutcome: (taken, shown) =>
    set((s: GameState) => ({
      analystAffinity: applyAnalystOutcome(s.analystAffinity ?? {}, taken, shown),
    })),

  setHasHydrated: (v) => set({ _hasHydrated: v }),
  setAnalyticsConsent: (v: boolean) => set({ analyticsConsent: v }),
  setMusicEnabled:    (v: boolean) => set({ musicEnabled: v }),
  setSfxEnabled:      (v: boolean) => set({ sfxEnabled: v }),
  setHapticsEnabled:  (v: boolean) => set({ hapticsEnabled: v }),
  setReducedMotion:   (v: boolean) => set({ reducedMotion: v }),
  setGraphicsQuality: (v: GraphicsQuality) => set({ graphicsQuality: sanitizeGraphics(v) }),
  toggleChatMute: (code: string) => set(s => {
    if (typeof code !== 'string' || !code) return {};
    const list = s.chatMutedCodes ?? [];
    return { chatMutedCodes: list.includes(code) ? list.filter(c => c !== code) : [...list, code].slice(-200) };
  }),
  advanceTutorial: () => {
    set((s: GameState) => ({ tutorialStep: s.tutorialStep + 1 }));
    track('tutorial_step', { bucket: tutorialBucket(get().tutorialStep) });
  },
  resetTutorial:   () => set({ tutorialStep: 0 }),
  setNotificationsEnabled: (v: boolean) => set({ notificationsEnabled: v }),

  _logTx: (type, label, amount) => {
    const tx = { id: `${Date.now()}_${Math.random()}`, type, label, amount, t: Date.now() };
    set(s => ({ transactions: [tx, ...s.transactions].slice(0, 50) }));
  },
});
