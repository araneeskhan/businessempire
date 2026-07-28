import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useScreenNow } from '../context/ClockContext';
import { View, StyleSheet, ScrollView, Pressable, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useGameStore, PROPERTY_CATALOG, STOCK_CATALOG,
  ECONOMIC_PHASES, OPERATION_CATALOG,
  getMilestoneMultiplier, getMaintenanceRate,
  PREMIUM_MEGA_TIERS, PREMIUM_HIGH_TIERS,
  CONTRACT_CATALOG, VENTURE_CATALOG, LOAN_TIERS,
} from '../store/gameStore';
import { CHALLENGE_POOL } from '../data/challenges';
import { PowerCardWidget } from '../components/PowerCardModal';
import { ProfileModal, AvatarCircle } from '../components/ProfileModal';
import { getAvatar } from '../data/avatars';
import SettingsScreen from './SettingsScreen';
import { MarketEventBanner } from '../components/MarketEventBanner';
import {
  accent, semantic, gold, text as T,
  fmt, fmtIPS, fmtTime, fmtMult,
} from '../theme/tokens';
import { haptics } from '../theme/haptics';
import { Icons, type IconName } from '../theme/icons';
import { EmojiIcon } from '../components/ui';
import {
  Panel, Well, Btn3D, IconBtn3D, Bar3D, Chip3D, Slot3D, Modal3D,
  T3D, Title, Value, ValueSm, Body, BodyBold, Caption, Label,
  materials, inkOnDark, inkOnLight,
  type MaterialName, type InkRole,
} from '../components/ui3d';
import { useSkinThemeName, toggleSkinTheme } from '../theme/skinTheme';
import { ALL_GOALS, getGoalProgress } from '../data/goals';

// ─── helpers (logic unchanged) ────────────────────────────────────────────────

function getLevel(xp: number) { return Math.floor(xp / 500) + 1; }
function xpPct(xp: number)    { return (xp % 500) / 500; }

function getTitle(level: number): string {
  if (level >= 20) return 'Tycoon Legend';
  if (level >= 15) return 'Mega Billionaire';
  if (level >= 10) return 'Property Mogul';
  if (level >= 7)  return 'Rising Tycoon';
  if (level >= 4)  return 'Smart Investor';
  if (level >= 2)  return 'Junior Investor';
  return 'Novice Investor';
}

function getTitleIcon(level: number) {
  if (level >= 20) return Icons.crown;
  if (level >= 15) return Icons.sparkles;
  if (level >= 10) return Icons.property;
  if (level >= 7)  return Icons.chart;
  if (level >= 4)  return Icons.briefcase;
  return Icons.coins;
}

// REMOVED: fmtCd() — duplicate of fmtTime() from tokens. All countdown
// displays now use fmtTime(ms) directly.

// Hero money: custom formatter for the large display (not in tokens — proposed extension)
const HERO_TIERS = [
  { threshold: 1e12, suffix: 'T' }, { threshold: 1e9, suffix: 'B' },
  { threshold: 1e6,  suffix: 'M' }, { threshold: 1e3, suffix: 'K' },
];
function fmtHero(n: number): { whole: string; suffix: string; cents: string } {
  for (const { threshold, suffix } of HERO_TIERS) {
    if (n >= threshold) {
      const val = n / threshold;
      return { whole: `$${val < 100 ? val.toFixed(1) : Math.round(val).toString()}`, suffix, cents: '' };
    }
  }
  const abs   = Math.abs(n);
  const whole = Math.floor(abs);
  const cents = String(Math.round((abs - whole) * 100)).padStart(2, '0');
  return { whole: `$${whole.toLocaleString('en-US')}`, suffix: '', cents: `.${cents}` };
}

const MILESTONES = [
  1_000, 10_000, 100_000, 1_000_000, 10_000_000,
  100_000_000, 1_000_000_000, 10_000_000_000,
];

// Hero card deep background: dark brand tones. Not in tokens — see proposed
// extension: add gradients.heroCard to tokens.ts.
const HERO_BG: [string, string] = ['#2D3A5C', '#1F2B47'];

const RANK_COLORS = [gold.base, T.secondary, '#CD7F32'] as const;

// ─── component ────────────────────────────────────────────────────────────────

export default function DashboardScreen() {
  // ── selectors (unchanged) ──────────────────────────────────────────────────
  const money              = useGameStore(s => s.money);
  const totalEarned        = useGameStore(s => s.totalEarned);
  const xp                 = useGameStore(s => s.xp);
  const ownedProperties    = useGameStore(s => s.ownedProperties);
  const ownedSubBusinesses = useGameStore(s => s.ownedSubBusinesses);
  const incomePerSecond          = useGameStore(s => s.incomePerSecond);
  const maintenanceCostPerSecond = useGameStore(s => s.maintenanceCostPerSecond);
  const netWorth           = useGameStore(s => s.netWorth);
  const stockPortfolioValue= useGameStore(s => s.stockPortfolioValue);
  const stockPrices        = useGameStore(s => s.stockPrices);
  const enterprises        = useGameStore(s => s.enterprises);
  const activeContracts    = useGameStore(s => s.activeContracts);
  const totalStockProfit   = useGameStore(s => s.totalStockProfit);
  const dailyStreak        = useGameStore(s => s.dailyStreak);
  const reputation         = useGameStore(s => s.reputation);
  const economicPhase      = useGameStore(s => s.economicPhase);
  const economicPhaseEndsAt= useGameStore(s => s.economicPhaseEndsAt);
  const activeOperations   = useGameStore(s => s.activeOperations);
  const unlockedRegions    = useGameStore(s => s.unlockedRegions);
  const hiredAdvisors      = useGameStore(s => s.hiredAdvisors);
  const activeResearch     = useGameStore(s => s.activeResearch);
  const claimedGoalIds     = useGameStore(s => s.claimedGoalIds);
  const loans              = useGameStore(s => s.loans);
  const claimDailyBonus    = useGameStore(s => s.claimDailyBonus);
  const isDailyBonusReady  = useGameStore(s => s.isDailyBonusReady);
  const activeCeoEvent     = useGameStore(s => s.activeCeoEvent);
  const respondToCeoEvent  = useGameStore(s => s.respondToCeoEvent);
  const activeAuction      = useGameStore(s => s.activeAuction);
  const activeSurges       = useGameStore(s => s.activeSurges);
  const empireNamee        = useGameStore(s => s.empireNamee);
  const avatarId           = useGameStore(s => s.avatarId);
  const placeBid           = useGameStore(s => s.placeBid);
  const blackMarketDeals   = useGameStore(s => s.blackMarketDeals);
  const govTrust           = useGameStore(s => s.govTrust);
  const taxDueAt           = useGameStore(s => s.taxDueAt);
  const taxBillAmount      = useGameStore(s => s.taxBillAmount);
  const auditActive        = useGameStore(s => s.auditActive);
  const auditEndsAt        = useGameStore(s => s.auditEndsAt);
  const suspicionPoints    = useGameStore(s => s.suspicionPoints);
  const legalAlerts                  = useGameStore(s => s.legalNotifications);
  const authorityInvestigationEndsAt = useGameStore(s => s.authorityInvestigationEndsAt);
  const activeVentures               = useGameStore(s => s.activeVentures);
  const wantedLevel                  = useGameStore(s => s.wantedLevel);
  const hiredCrew                    = useGameStore(s => s.hiredCrew);
  const assignedCrew                 = useGameStore(s => s.assignedCrew);
  const activeChallenges             = useGameStore(s => s.activeChallenges);
  const completedChallengeIds        = useGameStore(s => s.completedChallengeIds);
  const activeBoosts                 = useGameStore(s => s.activeBoosts);
  const completedResearch            = useGameStore(s => s.completedResearch);
  const activeSynergies              = useGameStore(s => s.activeSynergies);
  const ownedFleets                  = useGameStore(s => s.ownedFleets);
  const activeRoutes                 = useGameStore(s => s.activeRoutes);
  const prestigeTokens               = useGameStore(s => s.prestigeTokens);
  const stockHoldings                = useGameStore(s => s.stockHoldings);

  const now = useScreenNow();
  const themeName = useSkinThemeName();

  // ── UI state ───────────────────────────────────────────────────────────────
  const navigation = useNavigation<any>();
  const [profileOpen,    setProfileOpen]    = useState(false);
  const [settingsOpen,   setSettingsOpen]   = useState(false);
  const [ceoEventOpen,   setCeoEventOpen]   = useState(false);
  const [notifPanelOpen, setNotifPanelOpen] = useState(false);
  const [dismissedNotifs, setDismissedNotifs] = useState<Set<string>>(new Set());

  const goTab = useCallback((tab: string) => {
    setNotifPanelOpen(false);
    navigation.navigate(tab);
  }, [navigation]);

  // Open CEO event modal whenever a new event fires
  useEffect(() => {
    if (activeCeoEvent) setCeoEventOpen(true);
  }, [activeCeoEvent?.id]);

  // XP bar animation now lives inside <Bar3D>, which springs its own fill and
  // already honours the reduced-motion preference.

  // ── derived values (unchanged) ─────────────────────────────────────────────
  const ips       = incomePerSecond();
  const maintenance = maintenanceCostPerSecond();
  const level     = getLevel(xp);
  const title     = getTitle(level);
  const totalProps = Object.values(ownedProperties).reduce((acc, p) => acc + p.count, 0);
  const nw        = netWorth();
  const spv       = stockPortfolioValue();

  const numMoney = typeof money === 'number' ? money : (money as any).toNumber?.() ?? 0;
  const numNw = typeof nw === 'number' ? nw : (nw as any).toNumber?.() ?? 0;
  const numSpv = typeof spv === 'number' ? spv : (spv as any).toNumber?.() ?? 0;
  const numIps = typeof ips === 'number' ? ips : (ips as any).toNumber?.() ?? 0;

  const phaseDef  = ECONOMIC_PHASES[economicPhase];
  const heroMoney = fmtHero(numMoney);

  const cashPct  = numNw > 0 ? Math.round((numMoney / numNw) * 100) : 100;
  const propPct  = numNw > 0 ? Math.round(((numNw - numMoney - numSpv) / numNw) * 100) : 0;
  const stockPct = numNw > 0 ? Math.round((numSpv / numNw) * 100) : 0;

  const nextMs = MILESTONES.find(m => numMoney < m) ?? MILESTONES[MILESTONES.length - 1];
  const prevMs = MILESTONES[MILESTONES.indexOf(nextMs) - 1] ?? 0;
  const msPct  = Math.min((numMoney - prevMs) / (nextMs - prevMs), 1);
  const msEta  = numIps > 0 ? fmtTime((nextMs - numMoney) / numIps * 1000) : null;

  const liveSurges  = activeSurges.filter(s => s.expiresAt > now);
  const surgeMult   = liveSurges.length > 0 ? Math.max(...liveSurges.map(s => s.mult)) : 1;
  const surgeExpiry = liveSurges.length > 0 ? Math.max(...liveSurges.map(s => s.expiresAt)) : 0;

  const repColor   = reputation >= 70 ? semantic.positive : reputation >= 40 ? semantic.warning : semantic.negative;
  const dailyReady = isDailyBonusReady();

  const ownedCatalogIdxs = Object.keys(ownedProperties)
    .filter(id => (ownedProperties[id]?.count ?? 0) > 0)
    .map(id => PROPERTY_CATALOG.findIndex(p => p.id === id))
    .filter(i => i >= 0);
  const ownedTierSet     = new Set(ownedCatalogIdxs.map(i => PROPERTY_CATALOG[i]?.tier).filter(Boolean));
  const maxOwnedIdx      = ownedCatalogIdxs.length > 0 ? Math.max(...ownedCatalogIdxs) : -1;
  const unlockableCount  = PROPERTY_CATALOG.filter((p, i) =>
    !(ownedProperties[p.id]?.count > 0) && i <= maxOwnedIdx + 1
  ).length;

  const topPerformers = Object.values(ownedProperties)
    .map(owned => {
      const def = PROPERTY_CATALOG.find(p => p.id === owned.id);
      if (!def) return null;
      const upgBase = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.06 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.08 : 1.4;
      const upgradeMult   = Math.pow(upgBase, owned.upgradeLevel);
      const managerBonus  = owned.hasManager ? 2 : 1;
      const rawMilestone  = getMilestoneMultiplier(owned.count);
      const milestoneCap  = PREMIUM_MEGA_TIERS.has(def.tier) ? 2 : PREMIUM_HIGH_TIERS.has(def.tier) ? 4 : Infinity;
      const milestoneMult = Math.min(rawMilestone, milestoneCap);
      const isEnt         = enterprises.includes(owned.id);
      const entBonus      = isEnt ? 2 : 1;
      const maintRate     = getMaintenanceRate(def.tier, owned.count);
      const gross = def.baseIncome * owned.count * upgradeMult * managerBonus * milestoneMult * entBonus;
      return { def, owned, income: gross * (1 - maintRate) };
    })
    .filter(Boolean)
    .sort((a, b) => b!.income - a!.income)
    .slice(0, 3) as { def: typeof PROPERTY_CATALOG[0]; owned: any; income: number }[];

  const movers = STOCK_CATALOG.map(s => {
    const sp = stockPrices[s.id];
    if (!sp || sp.history.length < 2) return null;
    const change = ((sp.price - sp.history[0]) / sp.history[0]) * 100;
    return { ...s, change };
  }).filter(Boolean).sort((a, b) => Math.abs(b!.change) - Math.abs(a!.change)).slice(0, 4) as any[];

  const progressState = {
    totalEarned: typeof totalEarned === 'number' ? totalEarned : (totalEarned as any).toNumber?.() ?? 0,
    incomePerSecond: numIps,
    propertyCount: totalProps, subCount: Object.keys(ownedSubBusinesses).length,
    upgradeCount: 0,
    netWorth: numNw,
    stockProfit: typeof totalStockProfit === 'number' ? totalStockProfit : (totalStockProfit as any).toNumber?.() ?? 0,
    stockValue: numSpv,
  };
  const activeGoals = ALL_GOALS
    .filter(g => !claimedGoalIds.includes(g.id))
    .map(g => ({ ...g, progress: getGoalProgress(g, progressState) }))
    .filter(g => g.progress > 0 && g.progress < g.targetValue)
    .slice(0, 2);

  const auctionRemaining  = activeAuction ? Math.max(0, activeAuction.endsAt - now) : 0;
  const auctionIsUrgent   = auctionRemaining < 30_000;
  const auctionNPCLeading = activeAuction?.bidLeader === 'npc';

  // ── Notification items for the bell panel ─────────────────────────────────
  interface NotifItem { id: string; icon: keyof typeof Icons; iconColor: string; title: string; body: string; action: () => void }
  const notifItems: NotifItem[] = [];

  if (dailyReady) {
    notifItems.push({
      id: 'daily',
      icon: 'sparkles',
      iconColor: gold.base,
      title: 'Daily Bonus Ready',
      body: `Day ${dailyStreak + 1} reward is waiting — claim it now!`,
      action: () => { setNotifPanelOpen(false); claimDailyBonus(); },
    });
  }

  const researchDone = activeResearch && activeResearch.completesAt <= now;
  if (researchDone) {
    notifItems.push({
      id: 'research',
      icon: 'research',
      iconColor: accent.hq.main,
      title: 'Research Complete',
      body: 'Your research has finished. Collect it in HQ → R&D.',
      action: () => goTab('HQ'),
    });
  }

  if (liveSurges.length > 0) {
    notifItems.push({
      id: 'surge',
      icon: 'income',
      iconColor: semantic.warning,
      title: `${fmtMult(surgeMult)} Income Surge Active`,
      body: `Expires in ${fmtTime(surgeExpiry - now)}`,
      action: () => goTab('Dashboard'),
    });
  }

  if (activeAuction && auctionNPCLeading) {
    notifItems.push({
      id: 'auction',
      icon: 'crown',
      iconColor: gold.base,
      title: 'Outbid at Auction',
      body: `An NPC is winning "${activeAuction.name}". ${fmtTime(auctionRemaining)} left.`,
      action: () => goTab('Empire'),
    });
  }

  if (blackMarketDeals.length > 0) {
    notifItems.push({
      id: 'blackmarket',
      icon: 'danger',
      iconColor: semantic.danger,
      title: 'Black Market Deals',
      body: `${blackMarketDeals.length} deal${blackMarketDeals.length > 1 ? 's' : ''} available on the black market`,
      action: () => goTab('Empire'),
    });
  }

  if (activeCeoEvent) {
    notifItems.push({
      id: 'ceo',
      icon: 'briefcase',
      iconColor: accent.portfolio.main,
      title: 'CEO Decision Required',
      body: activeCeoEvent.title,
      action: () => { setNotifPanelOpen(false); setCeoEventOpen(true); },
    });
  }

  // ── Legal notifications ────────────────────────────────────────────────────
  if (auditActive) {
    notifItems.push({
      id: 'audit',
      icon: 'locked',
      iconColor: semantic.danger,
      title: 'Accounts Under Audit',
      body: `Vault frozen. Resolves in ${fmtTime(Math.max(0, auditEndsAt - now))}.`,
      action: () => goTab('Legal'),
    });
  } else if (taxBillAmount > 0 && now > taxDueAt) {
    notifItems.push({
      id: 'tax_overdue',
      icon: 'warning',
      iconColor: semantic.danger,
      title: 'Tax Payment Overdue',
      body: `${fmt(taxBillAmount)} overdue — penalties accumulating.`,
      action: () => goTab('Legal'),
    });
  } else if (taxBillAmount > 0 && (taxDueAt - now) < 4 * 60 * 60 * 1000) {
    notifItems.push({
      id: 'tax_due_soon',
      icon: 'warning',
      iconColor: semantic.warning,
      title: 'Tax Due Soon',
      body: `${fmt(taxBillAmount)} due in ${fmtTime(taxDueAt - now)}.`,
      action: () => goTab('Legal'),
    });
  }
  if (suspicionPoints >= 70 && !auditActive) {
    notifItems.push({
      id: 'suspicion_high',
      icon: 'heat',
      iconColor: semantic.danger,
      title: 'High Government Suspicion',
      body: `Suspicion at ${Math.round(suspicionPoints)}%. Audit risk critical.`,
      action: () => goTab('Legal'),
    });
  }
  if (govTrust < 20 && !auditActive) {
    notifItems.push({
      id: 'trust_low',
      icon: 'incomeDown',
      iconColor: semantic.danger,
      title: 'Trust Score Critical',
      body: `Trust at ${govTrust}/100. Tax surcharges active.`,
      action: () => goTab('Legal'),
    });
  }
  const latestLegalAlert = legalAlerts.find(n => !n.read && n.type !== 'tax_paid' && n.type !== 'vault_interest');
  if (latestLegalAlert && !auditActive) {
    notifItems.push({
      id: `legal_${latestLegalAlert.id}`,
      icon: 'resilience',
      iconColor: semantic.warning,
      title: latestLegalAlert.title,
      body: latestLegalAlert.body,
      action: () => goTab('Legal'),
    });
  }

  // ── Contracts expiring ───────────────────────────────────────────────────────
  const expiringSoonContracts = activeContracts.filter(c => {
    const def = CONTRACT_CATALOG.find(x => x.id === c.contractId);
    if (!def) return false;
    const expiresAt = c.acceptedAt + def.durationMs;
    return expiresAt - now < 30 * 60_000 && expiresAt > now;
  });
  if (expiringSoonContracts.length > 0) {
    const def = CONTRACT_CATALOG.find(x => x.id === expiringSoonContracts[0].contractId);
    const expiresAt = expiringSoonContracts[0].acceptedAt + (def?.durationMs ?? 0);
    notifItems.push({
      id: 'contracts_expiring',
      icon: 'briefcase',
      iconColor: semantic.warning,
      title: `${expiringSoonContracts.length} Contract${expiringSoonContracts.length > 1 ? 's' : ''} Expiring Soon`,
      body: `"${def?.name ?? 'Contract'}" expires in ${fmtTime(expiresAt - now)}.`,
      action: () => goTab('Empire'),
    });
  }

  // ── Ventures ─────────────────────────────────────────────────────────────────
  const completedVentures = activeVentures.filter(v => {
    const def = VENTURE_CATALOG.find(x => x.id === v.ventureId);
    if (!def) return false;
    return v.investedAt + def.durationHours * 3_600_000 <= now;
  });
  if (completedVentures.length > 0) {
    notifItems.push({
      id: 'ventures_done',
      icon: 'chart',
      iconColor: semantic.positive,
      title: `${completedVentures.length} Venture${completedVentures.length > 1 ? 's' : ''} Complete`,
      body: `Collect your returns in Empire → Ventures.`,
      action: () => goTab('Empire'),
    });
  }

  // ── Operations ───────────────────────────────────────────────────────────────
  const completedOps = activeOperations.filter(op => op.completesAt <= now);
  if (completedOps.length > 0) {
    notifItems.push({
      id: 'ops_done',
      icon: 'target',
      iconColor: accent.hq.main,
      title: `${completedOps.length} Operation${completedOps.length > 1 ? 's' : ''} Complete`,
      body: `Collect results in HQ → Operations.`,
      action: () => goTab('HQ'),
    });
  }

  // ── Loans outstanding ────────────────────────────────────────────────────────
  if (loans.length > 0) {
    const totalDue = loans.reduce((s, l) => s + l.totalDue, 0);
    notifItems.push({
      id: 'loans_outstanding',
      icon: 'warning',
      iconColor: semantic.warning,
      title: `${loans.length} Active Loan${loans.length > 1 ? 's' : ''}`,
      body: `${fmt(totalDue)} outstanding. Repay in Portfolio → Loans.`,
      action: () => goTab('Portfolio'),
    });
  }

  // ── Stocks: big movers ───────────────────────────────────────────────────────
  const heldTickers = Object.entries(stockHoldings).filter(([, qty]) => qty > 0);
  const bigMover = heldTickers.map(([id]) => {
    const sp = stockPrices[id];
    if (!sp || sp.history.length < 2) return null;
    const pct = ((sp.price - sp.history[0]) / sp.history[0]) * 100;
    return { id, pct };
  }).filter(Boolean).sort((a, b) => Math.abs(b!.pct) - Math.abs(a!.pct))[0];
  if (bigMover && Math.abs(bigMover.pct) >= 15) {
    const up = bigMover.pct > 0;
    notifItems.push({
      id: `stock_move_${bigMover.id}`,
      icon: up ? 'income' : 'incomeDown',
      iconColor: up ? semantic.positive : semantic.danger,
      title: `Stock ${up ? 'Surge' : 'Crash'} — ${bigMover.id.toUpperCase()}`,
      body: `${up ? '+' : ''}${bigMover.pct.toFixed(1)}% move. Check Portfolio → Stocks.`,
      action: () => goTab('Portfolio'),
    });
  }

  // ── Crime: high wanted level ─────────────────────────────────────────────────
  if (wantedLevel >= 3) {
    notifItems.push({
      id: `wanted_${wantedLevel}`,
      icon: 'wanted',
      iconColor: semantic.danger,
      title: `${wantedLevel}★ Wanted Level`,
      body: `Police pressure draining money. Lay low or bribe officials.`,
      action: () => goTab('Crime'),
    });
  }

  // ── Crime: crew idle ─────────────────────────────────────────────────────────
  const idleCrew = hiredCrew.filter(id => !assignedCrew[id]);
  if (idleCrew.length > 0) {
    notifItems.push({
      id: 'crew_idle',
      icon: 'users',
      iconColor: T.secondary,
      title: `${idleCrew.length} Crew Member${idleCrew.length > 1 ? 's' : ''} Idle`,
      body: `Assign them to crimes for passive income in Crime tab.`,
      action: () => goTab('Crime'),
    });
  }

  // ── Authority investigation ───────────────────────────────────────────────────
  if (authorityInvestigationEndsAt > now) {
    notifItems.push({
      id: 'authority_investigation',
      icon: 'locked',
      iconColor: semantic.danger,
      title: 'Real Estate Under Investigation',
      body: `Property income frozen for ${Math.ceil((authorityInvestigationEndsAt - now) / 60_000)} more min.`,
      action: () => goTab('Dashboard'),
    });
  }

  // ── Active synergy ───────────────────────────────────────────────────────────
  const activeSynIds = Object.entries(activeSynergies).filter(([, exp]) => exp > now);
  if (activeSynIds.length > 0) {
    const [synId, synExp] = activeSynIds[0];
    notifItems.push({
      id: `synergy_${synId}`,
      icon: 'sparkles',
      iconColor: semantic.positive,
      title: 'Synergy Boost Active',
      body: `Income bonus running — expires in ${fmtTime(synExp - now)}.`,
      action: () => goTab('Portfolio'),
    });
  }

  // ── Transport: fleet idle ────────────────────────────────────────────────────
  const hasFleet  = Object.values(ownedFleets).some(f => f.count > 0);
  const hasRoutes = activeRoutes.length > 0;
  if (hasFleet && !hasRoutes) {
    notifItems.push({
      id: 'fleet_idle',
      icon: 'truck',
      iconColor: accent.empire.main,
      title: 'Fleet Sitting Idle',
      body: `You own vehicles with no active routes. Assign routes in Empire → Transport.`,
      action: () => goTab('Empire'),
    });
  }

  // ── Prestige tokens available ────────────────────────────────────────────────
  if (prestigeTokens >= 3) {
    notifItems.push({
      id: 'prestige_tokens',
      icon: 'crown',
      iconColor: gold.base,
      title: `${prestigeTokens} Prestige Tokens Banked`,
      body: `Spend them on permanent upgrades in HQ → Legacy.`,
      action: () => goTab('HQ'),
    });
  }

  // ── Challenges: completable ──────────────────────────────────────────────────
  const completableChallenges = activeChallenges.filter(c => !c.claimed);
  if (completableChallenges.length > 0) {
    notifItems.push({
      id: 'challenges_complete',
      icon: 'trophy',
      iconColor: gold.base,
      title: `${completableChallenges.length} Challenge${completableChallenges.length > 1 ? 's' : ''} Complete`,
      body: `Claim your rewards in Portfolio → Daily.`,
      action: () => goTab('Portfolio'),
    });
  }

  // ── Economic phase: recession warning ────────────────────────────────────────
  if (economicPhase === 'contraction' || economicPhase === 'trough') {
    notifItems.push({
      id: `econ_${economicPhase}`,
      icon: 'incomeDown',
      iconColor: semantic.warning,
      title: economicPhase === 'trough' ? 'Recession — Buy Cheap Now' : 'Economy Contracting',
      body: economicPhase === 'trough'
        ? `Income suppressed. Great time to buy properties at a discount.`
        : `Downturn incoming in ${fmtTime(economicPhaseEndsAt - now)}. Prepare your portfolio.`,
      action: () => goTab('Dashboard'),
    });
  }

  const notifCount = notifItems.filter(n => !dismissedNotifs.has(n.id)).length;

  // ── render ─────────────────────────────────────────────────────────────────
  const av = getAvatar(avatarId);
  const TitleIcon = getTitleIcon(level);

  return (
    <SafeAreaView style={s.safe} edges={['top']}>

      {/* ══ HUD HEADER ══════════════════════════════════════════════════════ */}
      <View style={s.headerWrap}>
        <Panel tone="steel" padding={10} elevation="md">
          <View style={s.hudRow}>
            {/* Avatar → profile */}
            {/* AvatarCircle is itself a 3D surface — don't nest it in a Slot3D. */}
            <Pressable onPress={() => { haptics.tap(); setProfileOpen(true); }} accessibilityLabel="Open profile">
              <AvatarCircle avatarId={avatarId} size={52} />
            </Pressable>

            {/* Identity */}
            <View style={s.hudIdentity}>
              <Value size={16} numberOfLines={1}>{empireNamee || 'My Empire'}</Value>
              <View style={s.hudRankRow}>
                <TitleIcon size={12} color={inkOnDark.money} />
                <Caption size={11} numberOfLines={1} containerStyle={s.shrink}>{title}</Caption>
                <Chip3D value={`LV ${level}`} height={20} tone="well" style={s.lvChip} />
              </View>
            </View>

            {/* Actions */}
            <View style={s.hudActions}>
              {/* TEMP — theme A/B switch. Remove once dark vs light is decided. */}
              {__DEV__ && (
                <IconBtn3D
                  icon={<T3D variant="button" size={16} stroke={0}>{themeName === 'dark' ? '☀️' : '🌙'}</T3D>}
                  material={themeName === 'dark' ? 'gold' : 'purple'}
                  size={38}
                  shape="squircle"
                  accessibilityLabel="Toggle light/dark skin"
                  onPress={toggleSkinTheme}
                />
              )}
              <IconBtn3D
                icon={<Icons.bell size={18} color="#FFFFFF" />}
                material={notifCount > 0 ? 'gold' : 'steel'}
                size={38}
                shape="squircle"
                badge={notifCount > 0 ? notifCount : undefined}
                glow={notifCount > 0}
                accessibilityLabel="Notifications"
                onPress={() => { haptics.tap(); setNotifPanelOpen(true); }}
              />
              <IconBtn3D
                icon={<Icons.settings size={18} color="#FFFFFF" />}
                material="steel"
                size={38}
                shape="squircle"
                accessibilityLabel="Settings"
                onPress={() => { haptics.tap(); setSettingsOpen(true); }}
              />
            </View>
          </View>

          {/* XP */}
          <Bar3D
            value={xpPct(xp)}
            material="gold"
            height={16}
            label={`${xp % 500} / 500 XP`}
            style={s.xpBar}
          />
        </Panel>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* ══ HERO — CASH ON HAND ═══════════════════════════════════════════ */}
        <Panel tone="steel" padding={16} elevation="lg">
          <Label>{empireNamee ? `${empireNamee} · ` : ''}Cash on hand</Label>

          <View style={s.moneyRow}>
            <T3D variant="hero" size={40} ink="money" numberOfLines={1} adjustsFontSizeToFit>
              {heroMoney.whole}{heroMoney.cents}
            </T3D>
            {!!heroMoney.suffix && (
              <T3D variant="hero" size={26} ink="money" style={s.moneySuffix}>{heroMoney.suffix}</T3D>
            )}
          </View>

          {/* Net-worth allocation */}
          <Well contentStyle={s.allocWell}>
            <View style={s.allocRow}>
              <AllocPill label="Cash"   pct={cashPct}  color={materials.blue.face[0]} />
              <AllocPill label="Props"  pct={propPct}  color={materials.green.face[0]} />
              <AllocPill label="Stocks" pct={stockPct} color={materials.gold.face[0]} />
              <ValueSm size={13} ink="soft">{fmt(numNw)}</ValueSm>
            </View>
          </Well>

          {/* Milestone */}
          <View style={s.msRow}>
            <Caption size={11}>Next milestone</Caption>
            <ValueSm size={12} ink="money">{fmt(nextMs)}</ValueSm>
          </View>
          <Bar3D
            value={msPct}
            material="blue"
            height={20}
            label={`${Math.round(msPct * 100)}%${msEta ? `  ·  ~${msEta}` : ''}`}
          />
        </Panel>

        {/* ══ ALERT BANNERS ═════════════════════════════════════════════════ */}
        {authorityInvestigationEndsAt > now && (
          <AlertPanel
            material="red"
            icon="danger"
            title="Authorities investigating"
            body={`All property income frozen — clears in ${fmtTime(authorityInvestigationEndsAt - now)}`}
          />
        )}

        <MarketEventBanner />

        {liveSurges.length > 0 && (
          <AlertPanel
            material="gold"
            icon="income"
            title={`${fmtMult(surgeMult)} Income Surge`}
            body={`Expires in ${fmtTime(surgeExpiry - now)}`}
          />
        )}

        {/* ══ AUCTION ═══════════════════════════════════════════════════════ */}
        {activeAuction && (
          <Panel
            tone="steel"
            title={activeAuction.name}
            titleIcon={<EmojiIcon emoji={activeAuction.emoji} size={20} color="#FFFFFF" fallback="trophy" />}
            headerTone={auctionNPCLeading ? (auctionIsUrgent ? 'red' : 'gold') : 'green'}
          >
            <View style={s.auctionRow}>
              <View style={s.shrink}>
                <ValueSm size={13} ink={auctionNPCLeading ? (auctionIsUrgent ? 'bad' : 'warn') : 'good'}>
                  {auctionNPCLeading ? 'NPC outbidding you' : "You're winning"}
                </ValueSm>
                <Caption size={11}>{fmtTime(auctionRemaining)} remaining</Caption>
              </View>
              {auctionNPCLeading && (
                <Btn3D
                  label="BID +5%"
                  material="gold"
                  size="sm"
                  glow={auctionIsUrgent}
                  onPress={() => {
                    const ok = placeBid(Math.ceil(activeAuction.currentBid * 1.05));
                    haptics[ok ? 'success' : 'error']();
                  }}
                />
              )}
            </View>
          </Panel>
        )}

        <PowerCardWidget />

        {/* ══ KPI GRID ══════════════════════════════════════════════════════ */}
        <View style={s.kpiGrid}>
          <StatCell icon="property"   value={String(totalProps)}                 label="Properties"  ink="primary" />
          <StatCell icon="income"     value={fmt(numIps)}                        label="Income/sec"  ink="good"    />
          {maintenance > 0 && (
            <StatCell icon="incomeDown" value={fmt(maintenance)}                 label="Maintenance" ink="bad"     />
          )}
          <StatCell icon="star"       value={String(Math.round(reputation))}     label="Reputation"
            ink={reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad'} />
        </View>

        {/* ══ STATUS ROW ════════════════════════════════════════════════════ */}
        <View style={s.statusRow}>
          <Well style={s.flex1} contentStyle={s.statusCell}>
            <EmojiIcon emoji={phaseDef.emoji} size={20} color={phaseDef.color} fallback="income" />
            <View style={s.shrink}>
              <Label size={9}>Economy</Label>
              <ValueSm size={12} numberOfLines={1}>{phaseDef.label}</ValueSm>
            </View>
            <Caption size={10}>{fmtTime(Math.max(0, economicPhaseEndsAt - now))}</Caption>
          </Well>

          <Well style={s.flex1} contentStyle={s.statusCell}>
            <Icons.globe size={20} color={inkOnDark.soft} />
            <View style={s.shrink}>
              <Label size={9}>Regions</Label>
              <ValueSm size={12} numberOfLines={1}>{unlockedRegions.length} unlocked</ValueSm>
            </View>
            <Caption size={10}>{hiredAdvisors.length} adv</Caption>
          </Well>
        </View>

        {/* ══ ACTIVE RESEARCH ═══════════════════════════════════════════════ */}
        {activeResearch && (() => {
          const { RESEARCH_CATALOG } = require('../store/gameStore');
          const def = RESEARCH_CATALOG.find((r: any) => r.id === activeResearch.id);
          if (!def) return null;
          const remaining = Math.max(0, activeResearch.completesAt - now);
          const pct = Math.max(0, 1 - remaining / (def.durationSec * 1000));
          return (
            <TaskPanel
              icon={<Icons.research size={20} color="#FFFFFF" />}
              iconMaterial="blue"
              label="Researching"
              name={def.name}
              meta={fmtTime(remaining)}
              progress={pct}
              barMaterial="blue"
            />
          );
        })()}

        {/* ══ ACTIVE OPERATIONS ═════════════════════════════════════════════ */}
        {activeOperations.map(op => {
          const def = OPERATION_CATALOG.find(o => o.id === op.id);
          if (!def) return null;
          const remaining = Math.max(0, op.completesAt - now);
          const pct = Math.max(0, 1 - remaining / (def.durationSec * 1000));
          return (
            <TaskPanel
              key={op.id}
              icon={<Icons.briefcase size={20} color="#FFFFFF" />}
              iconMaterial="gold"
              label={`${Math.round(def.riskPct * 100)}% risk · ${fmt(op.payout)}`}
              name={def.name}
              meta={fmtTime(remaining)}
              progress={pct}
              barMaterial="gold"
            />
          );
        })}

        {/* ══ ACTIVE GOALS ══════════════════════════════════════════════════ */}
        {activeGoals.length > 0 && (
          <Panel tone="steel" title="Active Goals" titleIcon={<Icons.target size={18} color="#FFFFFF" />} flush>
            {activeGoals.map((goal, i) => {
              const pct = Math.min(goal.progress / goal.targetValue, 1);
              return (
                <Panel.Row key={goal.id} first={i === 0}>
                  <View style={s.goalTop}>
                    <ValueSm size={14} numberOfLines={1} containerStyle={s.shrink}>{goal.title}</ValueSm>
                    <ValueSm size={13} ink="money">{fmt(goal.rewardCash)}</ValueSm>
                  </View>
                  <Caption size={11} numberOfLines={1} style={s.goalDesc}>{goal.description}</Caption>
                  <Bar3D
                    value={pct}
                    material="green"
                    height={18}
                    label={`${fmt(goal.progress, { noPrefix: true })} / ${fmt(goal.targetValue, { noPrefix: true })}  ·  ${Math.round(pct * 100)}%`}
                  />
                </Panel.Row>
              );
            })}
          </Panel>
        )}

        {/* ══ MARKET TICKER ═════════════════════════════════════════════════ */}
        {movers.length > 0 && (
          <Panel tone="steel" title="Market" titleIcon={<Icons.chart size={18} color="#FFFFFF" />} padding={12}>
            <View style={s.tickerRow}>
              {movers.map(m => {
                const up = m.change >= 0;
                return (
                  <View key={m.ticker} style={s.tickerCell}>
                    <Label size={10}>{m.ticker}</Label>
                    <View style={s.tickerChange}>
                      {up
                        ? <Icons.arrowUp size={13} color={inkOnDark.good} />
                        : <Icons.arrowDown size={13} color={inkOnDark.bad} />}
                      <ValueSm size={13} ink={up ? 'good' : 'bad'}>
                        {Math.abs(m.change).toFixed(1)}%
                      </ValueSm>
                    </View>
                  </View>
                );
              })}
            </View>
          </Panel>
        )}

        {/* ══ TOP PERFORMERS ════════════════════════════════════════════════ */}
        {topPerformers.length > 0 && (
          <Panel tone="steel" title="Top Performers" titleIcon={<Icons.trophy size={18} color="#FFFFFF" />} flush>
            {topPerformers.map(({ def, owned, income }, idx) => {
              const isEnt = enterprises.includes(def.id);
              return (
                <Panel.Row key={def.id} first={idx === 0}>
                  <View style={s.perfRow}>
                    <Slot3D
                      size={40}
                      material={(['gold', 'slate', 'blue'] as const)[idx] ?? 'slate'}
                      icon={isEnt
                        ? <Icons.crown size={18} color="#FFFFFF" />
                        : <Icons.property size={18} color="#FFFFFF" />}
                      qty={idx + 1}
                    />
                    <View style={s.shrink}>
                      <ValueSm size={14} numberOfLines={1}>{def.name}</ValueSm>
                      <Caption size={11} numberOfLines={1}>
                        {owned.count} owned{owned.upgradeLevel > 0 ? ` · lv${owned.upgradeLevel}` : ''}
                        {isEnt ? ' · enterprise' : ''}
                      </Caption>
                    </View>
                    <ValueSm size={13} ink="good">{fmtIPS(income)}</ValueSm>
                  </View>
                </Panel.Row>
              );
            })}
          </Panel>
        )}

        {/* ══ LOANS ═════════════════════════════════════════════════════════ */}
        {loans.length > 0 && (
          <AlertPanel
            material="red"
            icon="warning"
            title={`${loans.length} active loan${loans.length > 1 ? 's' : ''}`}
            body="Repay in Portfolio → Loans to stop the interest drain"
          />
        )}

        {/* ══ DAILY STREAK ══════════════════════════════════════════════════ */}
        {dailyStreak > 0 && (
          <Panel tone="steel" padding={12}>
            <View style={s.streakRow}>
              <Slot3D size={44} material="gold" icon={<Icons.sparkles size={22} color="#FFFFFF" />} />
              <View style={s.shrink}>
                <Value size={15}>{dailyStreak}-Day Streak</Value>
                <Caption size={11}>Log in daily for bigger rewards</Caption>
              </View>
              {dailyReady && (
                <Btn3D
                  label="CLAIM"
                  material="green"
                  size="sm"
                  glow
                  haptic="success"
                  onPress={() => claimDailyBonus()}
                />
              )}
            </View>
          </Panel>
        )}

        {/* ══ PRESTIGE READY ════════════════════════════════════════════════ */}
        {(typeof totalEarned === 'number' ? totalEarned : (totalEarned as any).toNumber?.() ?? 0) >= 1_000_000_000 && (
          <AlertPanel
            material="gold"
            icon="crown"
            title="Ready to Prestige"
            body="HQ → Legacy resets your empire for a permanent multiplier"
          />
        )}

        {/* ══ EMPTY STATE ═══════════════════════════════════════════════════ */}
        {totalProps === 0 && (
          <Panel tone="steel" padding={22}>
            <View style={s.emptyBox}>
              <Slot3D size={64} material="blue" icon={<Icons.property size={30} color="#FFFFFF" />} />
              <Title align="center">Build Your Empire</Title>
              <Caption align="center">Head to Empire → Real Estate to buy your first asset</Caption>
            </View>
          </Panel>
        )}
      </ScrollView>

      {/* ══ CEO EVENT ═══════════════════════════════════════════════════════ */}
      {activeCeoEvent && (
        <Modal3D
          visible={ceoEventOpen}
          onClose={() => { respondToCeoEvent(false); setCeoEventOpen(false); }}
          title={activeCeoEvent.title}
          titleIcon={<EmojiIcon emoji={activeCeoEvent.emoji} size={22} color="#FFFFFF" fallback="star" />}
          footer={
            <View style={s.dualBtn}>
              <Btn3D
                label={activeCeoEvent.declineLabel}
                material="slate"
                size="md"
                style={s.flex1}
                onPress={() => { respondToCeoEvent(false); setCeoEventOpen(false); }}
              />
              <Btn3D
                label={activeCeoEvent.acceptLabel}
                material="green"
                size="md"
                style={s.flex1}
                haptic="success"
                onPress={() => { respondToCeoEvent(true); setCeoEventOpen(false); }}
              />
            </View>
          }
        >
          <Body>{activeCeoEvent.situation}</Body>
        </Modal3D>
      )}

      {/* Mounted only once actually opened. Both are full screens' worth of
          tree (Profile alone pulls in Prestige, DailyBonus, GuestUpgrade and
          two ConfirmDialogs), and they were rendering on every Dashboard
          render while invisible. */}
      {profileOpen && <ProfileModal visible onClose={() => setProfileOpen(false)} />}
      {settingsOpen && (
        <Modal visible animationType="slide" onRequestClose={() => setSettingsOpen(false)}>
          <SettingsScreen onBack={() => setSettingsOpen(false)} />
        </Modal>
      )}

      {/* ══ NOTIFICATIONS ═══════════════════════════════════════════════════ */}
      <Modal3D
        visible={notifPanelOpen}
        onClose={() => setNotifPanelOpen(false)}
        title="Notifications"
        titleIcon={<Icons.bell size={20} color="#FFFFFF" />}
        scrollable
        footer={<Btn3D label="Close" material="slate" size="md" fullWidth onPress={() => setNotifPanelOpen(false)} />}
      >
        {notifItems.filter(n => !dismissedNotifs.has(n.id)).length === 0 ? (
          <View style={s.emptyBox}>
            <Slot3D size={56} material="slate" icon={<Icons.bell size={26} color="#FFFFFF" />} />
            <BodyBold align="center">All caught up</BodyBold>
            <Caption align="center">No new notifications right now.</Caption>
          </View>
        ) : (
          notifItems.filter(n => !dismissedNotifs.has(n.id)).map(item => {
            const ItemIcon = Icons[item.icon];
            return (
              <Pressable key={item.id} onPress={() => item.action()}>
                <Well material="paperWell" contentStyle={s.notifRow}>
                  <View style={[s.notifIcon, { backgroundColor: item.iconColor + '22', borderColor: item.iconColor + '55' }]}>
                    <ItemIcon size={16} color={item.iconColor} />
                  </View>
                  <View style={s.shrink}>
                    <BodyBold size={13} numberOfLines={1}>{item.title}</BodyBold>
                    <Caption size={11}>{item.body}</Caption>
                  </View>
                  <Pressable
                    hitSlop={10}
                    onPress={() => setDismissedNotifs(prev => new Set([...prev, item.id]))}
                    style={s.notifDismiss}
                  >
                    <Icons.close size={13} color={inkOnLight.muted} />
                  </Pressable>
                </Well>
              </Pressable>
            );
          })
        )}
      </Modal3D>
    </SafeAreaView>
  );
}

// ─── local presentational helpers ────────────────────────────────────────────

/** Coloured dot + "Label NN%" — the net-worth allocation pills. */
function AllocPill({ label, pct, color }: { label: string; pct: number; color: string }) {
  return (
    <View style={s.allocPill}>
      <View style={[s.allocDot, { backgroundColor: color }]} />
      <Caption size={11} ink="soft">{label} {pct}%</Caption>
    </View>
  );
}

/** One cell of the KPI grid. */
function StatCell({
  icon, value, label, ink,
}: { icon: IconName; value: string; label: string; ink: InkRole }) {
  const Ic = Icons[icon];
  return (
    <Well style={s.kpiCell} contentStyle={s.kpiInner}>
      <Ic size={20} color={inkOnDark.soft} />
      <Value size={17} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label size={9} align="center" numberOfLines={1}>{label}</Label>
    </Well>
  );
}

/** Severity banner — icon medallion, copy, coloured header band. */
function AlertPanel({
  material, icon, title, body,
}: { material: MaterialName; icon: IconName; title: string; body: string }) {
  const Ic = Icons[icon];
  return (
    <Panel tone="steel" padding={12}>
      <View style={s.alertRow}>
        <Slot3D size={40} material={material} icon={<Ic size={19} color="#FFFFFF" />} />
        <View style={s.shrink}>
          <ValueSm size={14} numberOfLines={1}>{title}</ValueSm>
          <Caption size={11}>{body}</Caption>
        </View>
      </View>
    </Panel>
  );
}

/** Timed task card — research, operations. */
function TaskPanel({
  icon, iconMaterial, label, name, meta, progress, barMaterial,
}: {
  icon: React.ReactNode; iconMaterial: MaterialName; label: string;
  name: string; meta: string; progress: number; barMaterial: MaterialName;
}) {
  return (
    <Panel tone="steel" padding={12}>
      <View style={s.taskRow}>
        <Slot3D size={40} material={iconMaterial} icon={icon} />
        <View style={s.shrink}>
          <Label size={9}>{label}</Label>
          <ValueSm size={14} numberOfLines={1}>{name}</ValueSm>
        </View>
        <ValueSm size={13} ink="money">{meta}</ValueSm>
      </View>
      <Bar3D value={progress} material={barMaterial} height={16} style={s.taskBar} />
    </Panel>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safe:    { flex: 1 },
  scroll:  { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 12 },

  flex1:  { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },

  // HUD header
  headerWrap: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 2 },
  hudRow:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hudIdentity:{ flex: 1, minWidth: 0, gap: 3 },
  hudRankRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lvChip:     { marginLeft: 'auto' },
  hudActions: { flexDirection: 'row', gap: 8 },
  xpBar:      { marginTop: 10 },

  // Hero
  moneyRow:    { flexDirection: 'row', alignItems: 'baseline', gap: 2, marginTop: 2, marginBottom: 10 },
  moneySuffix: { marginLeft: 1 },
  allocWell:   { paddingHorizontal: 10, paddingVertical: 8 },
  allocRow:    { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  allocPill:   { flexDirection: 'row', alignItems: 'center', gap: 5 },
  allocDot:    { width: 7, height: 7, borderRadius: 4 },
  msRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 6 },

  // Auction
  auctionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },

  // KPI
  kpiGrid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpiCell:  { flexGrow: 1, flexBasis: '22%', minWidth: 78 },
  kpiInner: { alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, gap: 4 },

  // Status
  statusRow:  { flexDirection: 'row', gap: 8 },
  statusCell: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 10 },

  // Alerts / tasks
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  taskRow:  { flexDirection: 'row', alignItems: 'center', gap: 12 },
  taskBar:  { marginTop: 10 },

  // Goals
  goalTop:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  goalDesc: { marginTop: 1, marginBottom: 8 },

  // Ticker
  tickerRow:    { flexDirection: 'row', justifyContent: 'space-between' },
  tickerCell:   { alignItems: 'center', gap: 3, flex: 1 },
  tickerChange: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  // Performers
  perfRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },

  // Streak
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },

  // Empty
  emptyBox: { alignItems: 'center', gap: 10, paddingVertical: 8 },

  // Notifications
  notifRow:     { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  notifIcon:    { width: 32, height: 32, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  notifDismiss: { padding: 4 },

  dualBtn: { flexDirection: 'row', gap: 10 },
});
