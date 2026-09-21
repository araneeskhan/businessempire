import { getPlayerLevel, xpLevelPct, xpToNextLevel, xpIntoLevel, xpLevelSpan } from '../data/properties';
import React, { useState, useMemo, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Modal, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useGameStore, ACHIEVEMENT_DEFS, STOCK_CATALOG, LOAN_TIERS,
} from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { pushSave } from '../hooks/useCloudSync';
import { PrestigeModal } from './PrestigeModal';
import { DailyBonusModal } from './DailyBonusModal';
import { GuestUpgradeModal } from './GuestUpgradeModal';
import { LeaderboardModal } from './LeaderboardModal';
import { useToast, ToastPortal } from './ui';
import {
  CanvasBackdrop, Header3D, Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Surface3D,
  Icon3D, AvatarEmblem, T3D, Value, ValueSm, Caption, Label, Input3D, SurfaceProvider,
  inkOnDark, materialForColor, resolveMaterial, useInk,
  type MaterialName, type InkRole, type GlyphName,
} from './ui3d';
import { useSkinTheme, useSkinThemeName } from '../theme/skinTheme';
import { useScreenNow } from '../context/ClockContext';
import { haptics } from '../theme/haptics';
import { Icons, type IconName } from '../theme/icons';
import { fmt, fmtIPS, fmtMult, fmtTime } from '../theme/tokens';
import { empireName, accountName } from '../utils/playerName';
import { getAvatar } from '../data/avatars';
import AvatarPicker from './AvatarPicker';
import { D } from '../lib/num';
import { SYNERGIES } from '../data/synergies';
import {
  MAX_LOANS_PER_HOUR,
  getRecentLoanTimestamps,
  getTimeUntilNextLoan,
  type ActiveLoan,
} from '../data/loans';

const EMPTY_ARRAY: any[] = [];

/**
 * A field icon that reads its colour from the recess it sits in.
 */
function WellIcon({ icon, size = 14, role = 'muted', style }: {
  icon: IconName; size?: number; role?: InkRole; style?: ViewStyle;
}) {
  const palette = useInk();
  const Ic = Icons[icon];
  return <Ic size={size} color={palette[role]} style={style} />;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onOpenSettings?: () => void;
  onOpenLeaderboard?: () => void;
}

const WEALTH_MILESTONES = [
  { label: 'First $10K',  threshold: 10_000 },
  { label: '$1 Million',  threshold: 1_000_000 },
  { label: '$1 Billion',  threshold: 1_000_000_000 },
  { label: '$1 Trillion', threshold: 1_000_000_000_000 },
];

const TITLES = [
  { minLevel: 1,  title: 'Novice Investor'  },
  { minLevel: 2,  title: 'Junior Investor'  },
  { minLevel: 4,  title: 'Smart Investor'   },
  { minLevel: 7,  title: 'Rising Tycoon'    },
  { minLevel: 10, title: 'Property Mogul'   },
  { minLevel: 15, title: 'Mega Billionaire' },
  { minLevel: 20, title: 'Tycoon Legend'    },
];

function fmtPlayTime(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0)   return `${h}h ${m}m`;
  return `${m}m`;
}

// ─────────────────────────────────────────────────────────────────────────────
// AVATAR CIRCLE — exported; DashboardScreen renders it in the HUD
// ─────────────────────────────────────────────────────────────────────────────
export function AvatarCircle({ avatarId, size = 72 }: { avatarId: string; size?: number }) {
  const av = getAvatar(avatarId);
  return <AvatarEmblem avatar={av.id} size={size} material={av.material} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// SHARED CELLS
// ─────────────────────────────────────────────────────────────────────────────
const Cell = React.memo(function Cell({ glyph, material, value, label, ink = 'primary' }: {
  glyph: GlyphName; material: MaterialName; value: string; label: string; ink?: InkRole;
}) {
  return (
    <Well style={s.cellWrap} contentStyle={s.cell}>
      <Icon3D name={glyph} size={22} material={material} />
      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label size={9} align="center" numberOfLines={1}>{label}</Label>
    </Well>
  );
});

const Chip = React.memo(function Chip({ label, glyph, material }: { label: string; glyph?: GlyphName; material: MaterialName }) {
  const m = resolveMaterial(material);
  return (
    <Surface3D material={m} radius={9} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      {glyph && <Icon3D name={glyph} size={12} material="paper" flat />}
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
});

function trophyTierFor(reward: number, isDark = false): { material: MaterialName; border: string; bg: string; bottomBorder: string; tierLabel: string } {
  if (reward >= 1_000_000_000) {
    return {
      material: 'purple',
      border: isDark ? 'rgba(168, 85, 247, 0.38)' : '#D8B4FE',
      bg: isDark ? 'rgba(168, 85, 247, 0.16)' : '#FAF5FF',
      bottomBorder: isDark ? '#7E22CE' : '#A855F7',
      tierLabel: 'MYTHIC',
    };
  }
  if (reward >= 10_000_000) {
    return {
      material: 'teal',
      border: isDark ? 'rgba(20, 184, 166, 0.38)' : '#99F6E4',
      bg: isDark ? 'rgba(20, 184, 166, 0.16)' : '#F0FDFA',
      bottomBorder: isDark ? '#0F766E' : '#14B8A6',
      tierLabel: 'LEGEND',
    };
  }
  if (reward >= 25_000) {
    return {
      material: 'gold',
      border: isDark ? 'rgba(234, 179, 8, 0.38)' : '#FDE047',
      bg: isDark ? 'rgba(234, 179, 8, 0.16)' : '#FEFCE8',
      bottomBorder: isDark ? '#A16207' : '#EAB308',
      tierLabel: 'GOLD',
    };
  }
  if (reward >= 2_000) {
    return {
      material: 'steel',
      border: isDark ? 'rgba(255, 255, 255, 0.18)' : '#CBD5E1',
      bg: isDark ? 'rgba(255, 255, 255, 0.07)' : '#F8FAFC',
      bottomBorder: isDark ? '#334155' : '#94A3B8',
      tierLabel: 'SILVER',
    };
  }
  return {
    material: 'orange',
    border: isDark ? 'rgba(249, 115, 22, 0.38)' : '#FED7AA',
    bg: isDark ? 'rgba(249, 115, 22, 0.16)' : '#FFF7ED',
    bottomBorder: isDark ? '#C2410C' : '#F97316',
    tierLabel: 'BRONZE',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// IN-MODAL CONFIRM DIALOG (Zero window manager overhead, 0ms open/close)
// ─────────────────────────────────────────────────────────────────────────────
const InModalConfirmDialog = React.memo(function InModalConfirmDialog({
  visible,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!visible) return null;
  const mat: MaterialName = variant === 'danger' ? 'red' : 'orange';

  return (
    <View style={s.inModalScrim}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
      <Panel style={s.inModalCard} padding={16} elevation="lg">
        <View style={s.inModalHeader}>
          <Slot3D size={38} material={mat} icon={<Icon3D name="warning" size={19} material={mat} />} />
          <View style={s.shrink}>
            <T3D variant="title" size={16}>{title}</T3D>
            <Caption size={12} style={s.mt4}>{description}</Caption>
          </View>
        </View>
        <View style={s.inModalActions}>
          <Btn3D label={cancelLabel} material="slate" size="sm" style={s.flex1} onPress={onCancel} />
          <Btn3D label={confirmLabel} material={mat} size="sm" style={s.flex1} onPress={onConfirm} />
        </View>
      </Panel>
    </View>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// MEMOIZED WEALTH MILESTONES (Isolates totalEarned cash ticks)
// ─────────────────────────────────────────────────────────────────────────────
const WealthMilestonesSection = React.memo(function WealthMilestonesSection() {
  const totalEarned = useGameStore(s => s.totalEarned);

  return (
    <Panel flush title="Wealth Milestones" titleIcon={<Icon3D name="coins" size={20} material="gold" />}
      headerTone="gold" style={s.sectionHead}>
      {WEALTH_MILESTONES.map((m, i) => {
        const reached  = totalEarned.gte(m.threshold);
        const progress = Math.min(1, totalEarned.toNumber() / m.threshold);
        return (
          <Panel.Row key={m.label} first={i === 0}>
            <View style={s.rowGap}>
              <Slot3D size={36} material={reached ? 'gold' : 'slate'}
                icon={<Icon3D name="coins" size={19} material={reached ? 'gold' : 'slate'} />} />
              <View style={s.shrink}>
                <View style={s.rowBetween}>
                  <ValueSm size={14} ink={reached ? 'money' : 'primary'}>{m.label}</ValueSm>
                  {reached
                    ? <ValueSm size={12} ink="good">Reached</ValueSm>
                    : <Caption size={11}>{fmt(m.threshold - totalEarned.toNumber())} away</Caption>}
                </View>
                {!reached && <Bar3D value={progress} material="gold" height={14} style={s.barTopSm} />}
              </View>
            </View>
          </Panel.Row>
        );
      })}
    </Panel>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// MEMOIZED PRESTIGE ACTION BUTTON (Isolates totalEarned cash ticks)
// ─────────────────────────────────────────────────────────────────────────────
const PrestigeActionBtn = React.memo(function PrestigeActionBtn({
  onPress,
}: {
  onPress: () => void;
}) {
  const totalEarned = useGameStore(s => s.totalEarned);
  const prestigeCount = useGameStore(s => s.prestigeCount);
  const prestigeMultiplier = useGameStore(s => s.prestigeMultiplier);

  const canPrestige = totalEarned.gte(1_000_000_000_000);
  const nextPrestigeMult = 1 + (prestigeCount + 1) * 0.1;

  return (
    <Btn3D material="steel" size="md" block fullWidth
      disabled={!canPrestige}
      onPress={canPrestige ? onPress : undefined}
      contentStyle={s.blockBody}>
      <View style={s.rowGap}>
        <Slot3D size={44} material={canPrestige ? 'gold' : 'dim'}
          icon={<Icon3D name="crown" size={23} material={canPrestige ? 'gold' : 'dim'} />} />
        <View style={s.shrink}>
          <Value size={15}>Prestige Reset</Value>
          <Caption size={12} ink="primary" numberOfLines={2}>
            {canPrestige
              ? `Ready — resets for ${fmtMult(nextPrestigeMult)} permanent income`
              : `Needs ${fmt(1_000_000_000_000)} lifetime · ${fmt(Math.max(0, 1_000_000_000_000 - totalEarned.toNumber()))} away`}
          </Caption>
        </View>
        <View style={s.alignEnd}>
          <Value size={16} ink={canPrestige ? 'money' : 'muted'}>
            {prestigeCount > 0 ? `#${prestigeCount}` : '—'}
          </Value>
          <Label size={9}>{fmtMult(prestigeMultiplier)} → {fmtMult(nextPrestigeMult)}</Label>
        </View>
      </View>
      {!canPrestige && (
        <Bar3D
          value={Math.min(totalEarned.toNumber(), 1_000_000_000_000) / 1_000_000_000_000}
          material="gold" height={16} style={s.barTop}
        />
      )}
    </Btn3D>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// MEMOIZED ACTIVE DEBT SECTION (Isolates money cash ticks)
// ─────────────────────────────────────────────────────────────────────────────
const ActiveDebtSection = React.memo(function ActiveDebtSection({
  loans,
  repayLoan,
  toast,
}: {
  loans: ActiveLoan[];
  repayLoan: (id: string) => boolean;
  toast: { show: (opts: any) => void };
}) {
  const money = useGameStore(s => s.money);
  const totalDebt = useMemo(() => loans.reduce((sum, l) => sum + l.totalDue, 0), [loans]);

  if (totalDebt <= 0) return null;

  return (
    <Panel flush title="Active Debt" titleIcon={<Icon3D name="warning" size={20} material="red" />}
      headerTone="red" style={s.sectionHead}>
      <Panel.Row first>
        <View style={s.rowBetween}>
          <Caption size={13}>Total outstanding</Caption>
          <ValueSm size={15} ink="bad">{fmt(totalDebt)}</ValueSm>
        </View>
      </Panel.Row>

      {loans.map(loan => {
        const tier     = LOAN_TIERS.find(t => t.id === loan.tierId);
        const canRepay = money.gte(loan.totalDue);
        return (
          <Panel.Row key={loan.id}>
            <View style={s.rowGap}>
              <View style={s.shrink}>
                <ValueSm size={13}>{tier?.name} · owe {fmt(loan.totalDue)}</ValueSm>
                {!canRepay && (
                  <Caption size={11}>Short by {fmt(loan.totalDue - money.toNumber())}</Caption>
                )}
              </View>
              <Btn3D
                label={canRepay ? 'Repay' : 'No Funds'}
                material="green" size="sm" muted={!canRepay} disabled={!canRepay}
                onPress={() => {
                  repayLoan(loan.id);
                  toast.show({ variant: 'success', title: 'Loan repaid', subtitle: `${tier?.name} cleared` });
                }}
              />
            </View>
          </Panel.Row>
        );
      })}
    </Panel>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// MEMOIZED LOANS SECTION (Isolated clock ticker to keep profile modal buttery-smooth)
// ─────────────────────────────────────────────────────────────────────────────
const LoansSection = React.memo(function LoansSection({
  loans,
  recentLoanTimestamps,
  nw,
  takeLoan,
  toast,
}: {
  loans: ActiveLoan[];
  recentLoanTimestamps: number[];
  nw: number;
  takeLoan: (tierId: string) => boolean;
  toast: { show: (opts: any) => void };
}) {
  const now = useScreenNow(1000);
  const recent = getRecentLoanTimestamps(recentLoanTimestamps, now);
  const remainingThisHour = Math.max(0, MAX_LOANS_PER_HOUR - recent.length);
  const msUntilNext = getTimeUntilNextLoan(recentLoanTimestamps, now);
  const timerStr = msUntilNext > 0 ? fmtTime(msUntilNext) : '';

  const atActiveCap = loans.length >= MAX_LOANS_PER_HOUR;
  const isHourlyCapped = remainingThisHour === 0;

  return (
    <Panel
      flush
      title="Commercial Loans"
      headerTone="blue"
      titleIcon={<Icon3D name="briefcase" size={18} material="blue" />}
      titleRight={
        <Caption size={11} ink={isHourlyCapped || atActiveCap ? 'warn' : 'soft'}>
          {isHourlyCapped ? `Limit 0/${MAX_LOANS_PER_HOUR}` : `${remainingThisHour}/${MAX_LOANS_PER_HOUR} available`}
        </Caption>
      }
      style={s.sectionHead}
    >
      {isHourlyCapped ? (
        <Panel.Row first>
          <View style={s.rowGap}>
            <Slot3D size={34} material="gold" icon={<Icon3D name="clock" size={17} material="gold" />} />
            <View style={s.shrink}>
              <ValueSm size={13} ink="money">Hourly Limit Reached (4/4)</ValueSm>
              <Caption size={11} ink="warn">Next loan available in {timerStr}</Caption>
            </View>
          </View>
        </Panel.Row>
      ) : atActiveCap ? (
        <Panel.Row first>
          <View style={s.rowGap}>
            <Slot3D size={34} material="red" icon={<Icon3D name="warning" size={17} material="red" />} />
            <View style={s.shrink}>
              <ValueSm size={13} ink="bad">Active Loan Limit (4/4)</ValueSm>
              <Caption size={11}>Repay an existing loan above to borrow more.</Caption>
            </View>
          </View>
        </Panel.Row>
      ) : null}

      {LOAN_TIERS.map((tier, i) => {
        const amount = Math.floor(nw * tier.netWorthRatio);
        const disabled = atActiveCap || isHourlyCapped || amount <= 0;
        const totalDue = amount + Math.ceil(amount * tier.interestRate);
        const btnLabel = atActiveCap
          ? 'At Cap'
          : isHourlyCapped
          ? 'Wait'
          : amount <= 0
          ? 'Need NW'
          : 'Borrow';

        return (
          <Panel.Row
            key={tier.id}
            first={i === 0 && !isHourlyCapped && !atActiveCap}
            style={disabled ? s.dimRow : undefined}
          >
            <View style={s.rowGap}>
              <Slot3D
                size={36}
                material={materialForColor(tier.color, 'blue')}
                icon={<Icon3D name="briefcase" size={17} material={materialForColor(tier.color, 'blue')} />}
              />
              <View style={s.shrink}>
                <ValueSm size={14}>{tier.name}</ValueSm>
                <Caption size={11} numberOfLines={2}>
                  Borrow {fmt(amount)} · repay {fmt(totalDue)} ({(tier.interestRate * 100).toFixed(0)}%)
                </Caption>
              </View>
              <Btn3D
                label={btnLabel}
                material={disabled ? 'slate' : 'blue'}
                size="sm"
                disabled={disabled}
                onPress={() => {
                  const ok = takeLoan(tier.id);
                  if (ok) {
                    toast.show({
                      variant: 'success',
                      title: `${tier.name} approved`,
                      subtitle: `${fmt(amount)} deposited`,
                    });
                  } else if (isHourlyCapped) {
                    toast.show({
                      variant: 'error',
                      title: 'Hourly Limit (4/4)',
                      subtitle: `Max 4 loans per hour. Next loan available in ${timerStr}`,
                    });
                  } else {
                    toast.show({
                      variant: 'error',
                      title: 'Loan declined',
                      subtitle: 'Check loan limit or net worth',
                    });
                  }
                }}
              />
            </View>
          </Panel.Row>
        );
      })}
    </Panel>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// MAIN MODAL
// ─────────────────────────────────────────────────────────────────────────────
function ProfileModalComponent({ visible, onClose, onOpenSettings, onOpenLeaderboard }: Props) {
  // Phase 1 (instant 0ms mount): ID card + quick actions + financial overview
  // Phase 2 (at 60ms): remaining scrollable sections below the fold
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (visible) {
      const t = setTimeout(() => setReady(true), 60);
      return () => clearTimeout(t);
    } else {
      setReady(false);
    }
  }, [visible]);

  const [prestigeOpen,     setPrestigeOpen]     = useState(false);
  const [dailyOpen,        setDailyOpen]        = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [upgradeOpen,      setUpgradeOpen]      = useState(false);
  const [leaderboardOpen,  setLeaderboardOpen]  = useState(false);
  const [showAllAchs,      setShowAllAchs]      = useState(false);
  const [savingCloud,      setSavingCloud]      = useState(false);
  const [editingProfile,   setEditingProfile]   = useState(false);
  const [draftName,        setDraftName]        = useState('');
  const [draftBio,         setDraftBio]         = useState('');
  const [draftAvatar,      setDraftAvatar]      = useState('');
  const [signOutDialog,    setSignOutDialog]    = useState(false);

  const { canvas } = useSkinTheme();
  const skinThemeName = useSkinThemeName();
  const isDark = skinThemeName === 'dark';

  const toast   = useToast();
  const user    = useAuthStore(s => s.user);
  const isGuest = useAuthStore(s => s.isGuest);
  const signOut = useAuthStore(s => s.signOut);

  // NOTE: money and totalEarned are DELIBERATELY not subscribed here to prevent
  // the entire profile modal from re-rendering on every 1-second passive income tick.
  const unlocked           = useGameStore(s => s.unlockedAchievements);
  const ips                = useGameStore(s => s.incomePerSecond);
  const dailyStreak        = useGameStore(s => s.dailyStreak);
  const isDailyReady       = useGameStore(s => s.isDailyBonusReady);
  const loans              = useGameStore(s => s.loans);
  const recentLoanTimestamps = useGameStore(s => s.recentLoanTimestamps ?? EMPTY_ARRAY);
  const netWorth           = useGameStore(s => s.netWorth);
  const takeLoan           = useGameStore(s => s.takeLoan);
  const repayLoan          = useGameStore(s => s.repayLoan);
  const xp                 = useGameStore(s => s.xp);
  const reputation         = useGameStore(s => s.reputation);
  const ownedProperties    = useGameStore(s => s.ownedProperties);
  const ownedSubs          = useGameStore(s => s.ownedSubBusinesses);
  const stockHoldings      = useGameStore(s => s.stockHoldings);
  const unlockedRegions    = useGameStore(s => s.unlockedRegions);
  const gameStartTime      = useGameStore(s => s.gameStartTime);
  const hiredAdvisors      = useGameStore(s => s.hiredAdvisors);
  const completedResearch  = useGameStore(s => s.completedResearch);
  const empireNamee        = useGameStore(s => s.empireNamee);
  const avatarId           = useGameStore(s => s.avatarId);
  const playerBio          = useGameStore(s => s.playerBio);
  const setEmpireNamee     = useGameStore(s => s.setEmpireNamee);
  const setAvatarId        = useGameStore(s => s.setAvatarId);
  const setPlayerBio       = useGameStore(s => s.setPlayerBio);

  const totalCrimeEarnings = useGameStore(s => s.totalCrimeEarnings);
  const dirtyMoney         = useGameStore(s => s.dirtyMoney);
  const infamy             = useGameStore(s => s.infamy);
  const hiredCrew          = useGameStore(s => s.hiredCrew);
  const ownedFleets        = useGameStore(s => s.ownedFleets);
  const activeRoutes       = useGameStore(s => s.activeRoutes);
  const builtHubs          = useGameStore(s => (s as any).builtHubs ?? EMPTY_ARRAY);
  const seizedFleets       = useGameStore(s => (s as any).seizedFleets ?? EMPTY_ARRAY);
  const totalTransportEarned = useGameStore(s => s.totalTransportEarned);
  const troops             = useGameStore(s => s.troops);
  const totalBattlesWon    = useGameStore(s => s.totalBattlesWon);
  const totalBattlesLost   = useGameStore(s => s.totalBattlesLost);
  const totalLooted        = useGameStore(s => s.totalLooted);
  const ownedHeroes        = useGameStore(s => s.ownedHeroes);

  const dailyReady       = isDailyReady();
  const nw               = netWorth();
  const level            = getPlayerLevel(xp);
  const xpPct            = xpLevelPct(xp);
  const xpToNext         = xpToNextLevel(xp);

  const currentTitle = useMemo(() => [...TITLES].reverse().find(t => level >= t.minLevel) ?? TITLES[0], [level]);

  const totalProps = useMemo(() => Object.values(ownedProperties ?? {}).reduce((sum, p) => sum + p.count, 0), [ownedProperties]);
  const totalShares = useMemo(() => Object.values(stockHoldings ?? {}).reduce((sum, n) => sum + n, 0), [stockHoldings]);
  const playTimeMs = gameStartTime > 0 ? Date.now() - gameStartTime : 0;

  const totalRenovations = useMemo(
    () => Object.values(ownedProperties ?? {}).reduce((sum, p: any) => sum + (p.renovationIds?.length || 0), 0),
    [ownedProperties]
  );
  const activeSynergyCount = useMemo(
    () => SYNERGIES.filter((syn: any) => syn.requiredProperties.every((pid: string) => (ownedProperties ?? {})[pid] && (ownedProperties ?? {})[pid].count > 0)).length,
    [ownedProperties]
  );
  const avgCondition = useMemo(() => {
    const propsWithCondition = Object.values(ownedProperties ?? {}).filter((p: any) => typeof p.condition === 'number');
    return propsWithCondition.length > 0 ? propsWithCondition.reduce((sum: number, p: any) => sum + p.condition, 0) / propsWithCondition.length : 100;
  }, [ownedProperties]);

  const totalFleet   = useMemo(() => Object.values(ownedFleets ?? {}).reduce((sum, f) => sum + f.count, 0), [ownedFleets]);
  const totalTroops  = useMemo(() => Object.values(troops ?? {}).reduce((sum, n) => sum + n, 0), [troops]);
  const heroCount    = useMemo(() => Object.keys(ownedHeroes ?? {}).length, [ownedHeroes]);
  const totalBattles = totalBattlesWon + totalBattlesLost;
  const winRate      = totalBattles > 0 ? Math.round((totalBattlesWon / totalBattles) * 100) : null;

  const showUnderworld = totalCrimeEarnings > 0 || dirtyMoney > 0 || infamy > 0 || hiredCrew.length > 0;
  const showLogistics  = totalFleet > 0 || totalTransportEarned > 0;
  const showWarfare    = totalTroops > 0 || totalBattles > 0 || heroCount > 0 || totalLooted > 0;
  const repInk: InkRole = reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad';

  const ipsNum = typeof ips() === 'number' ? ips() : (ips() as any).toNumber?.() ?? 0;

  const unlockedAchs = useMemo(() => ACHIEVEMENT_DEFS.filter(d => unlocked.includes(d.id)).reverse(), [unlocked]);
  const displayAchs  = useMemo(() => showAllAchs ? unlockedAchs : unlockedAchs.slice(0, 4), [showAllAchs, unlockedAchs]);

  const shownEmpireName = empireName(empireNamee);
  const playerName      = accountName(user);

  const av    = getAvatar(avatarId);
  const avMat = resolveMaterial(av.material);

  const openEdit = () => {
    setDraftName(empireNamee);
    setDraftBio(playerBio);
    setDraftAvatar(avatarId);
    setEditingProfile(true);
  };
  const saveEdit = () => {
    if (draftName.trim()) setEmpireNamee(draftName.trim());
    setPlayerBio(draftBio.trim());
    setAvatarId(draftAvatar);
    setEditingProfile(false);
  };

  const handleCloudSave = async () => {
    if (!user) return;
    setSavingCloud(true);
    try {
      const ok = await pushSave(user.id);
      if (ok) {
        haptics.success();
        toast.show({ variant: 'success', title: 'Saved to cloud', subtitle: 'Your progress is backed up' });
      } else {
        toast.show({ variant: 'error', title: 'Save failed', subtitle: 'Check your connection and try again' });
      }
    } catch {
      toast.show({ variant: 'error', title: 'Save failed', subtitle: 'Check your connection and try again' });
    } finally { setSavingCloud(false); }
  };

  const doReset = () => {
    useGameStore.setState({
      money: D(5000), totalEarned: D(5000), ownedProperties: {}, ownedSubBusinesses: {},
      purchasedUpgrades: [], unlockedAchievements: [], totalUpgradesDone: 0,
      marketEvent: null, prestigeMultiplier: 1, prestigeCount: 0, prestigeTokens: 0,
      purchasedPrestigeUpgrades: [],
      lastTickTime: Date.now(), pendingAchievement: null,
      loans: [], recentLoanTimestamps: [], dailyStreak: 0, lastDailyBonus: 0, lastDailySpinAt: 0,
      claimedGoalIds: [], xp: 0, reputation: 50,
      troops: { infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 },
      hospital: { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 },
      armyShieldBroken: false, armyIntroSeen: false,
      trainingQueue: [], activeHealing: [], activeMarch: null, spyMissions: [],
      intelDossiers: {}, battleReports: [], targetCooldowns: {},
      barracksLevel: 1, hospitalLevel: 1, activeBarracksUpgrade: null, activeHospitalUpgrade: null,
      militaryResearchLevels: {}, activeMilitaryResearch: null,
      supplies: 0, lastSupplyTick: Date.now(), lastArmyRaidCheck: Date.now(),
      totalBattlesWon: 0, totalBattlesLost: 0, totalLooted: 0, troopsLostTotal: 0,
      offlineArmyReport: null,
      heroShards: {}, ownedHeroes: {}, activeHeroIds: [],
      nextFreeRecruitAt: { standard: Date.now(), premium: Date.now() },
      lastHeroRecruitResult: null,
      stockPrices: Object.fromEntries(
        STOCK_CATALOG.map(st => [st.id, { price: st.basePrice, history: Array(20).fill(st.basePrice) }])
      ),
      stockHoldings: {}, stockAvgCost: {}, totalStockProfit: 0,
      enterprises: [], activeContracts: [], contractBoard: [], contractResults: [],
      contractBoardRefreshAt: 0, contractRerollAt: 0, contractsCompleted: 0,
      contractsFailed: 0, contractStreak: 0, contractBestStreak: 0, totalContractEarnings: 0,
      netWorthHistory: [], lastNetWorthSnap: 0,
      crimeStats: { strength: 1, iq: 1, agility: 1, charisma: 1 },
      crimeEnergy: 10, crimeMaxEnergy: 10, dirtyMoney: 0,
      heat: 0, wantedLevel: 0, bustUntil: 0, infamy: 0,
      totalCrimeEarnings: 0, totalDirtyEarned: 0,
      hiredCrew: [], assignedCrew: {}, crewLastRun: {},
      activeTraining: null, crimeTimeline: [],
      witnessWindow: 0, witnessCount: 0,
      bribedOfficials: [], ownedStreetGear: [], unlockedInfamyPerks: [],
      crimeInventory: [], crimeProficiency: {}, policeIntel: {},
      govTrust: 50, taxBillAmount: 0, taxStreak: 0, totalTaxPaid: 0,
      taxDueAt: Date.now() + 60 * 60 * 1000,
      taxArrears: 0, lastTaxGarnishAt: Date.now(),
      auditActive: false, auditEndsAt: 0, suspicionPoints: 0,
      authorityInvestigationEndsAt: 0,
      nextAuthorityInvestigationAt: Date.now() + 60 * 60 * 1000,
      legalVaultBalance: 0, lastVaultInterestTick: Date.now(),
      ownedFronts: {}, legalNotifications: [],
      lastLifestyleCheck: Date.now(), lastSuspicionDecay: Date.now(),
      lastTrustPassiveTick: Date.now(),
      ownedFleets: {}, activeRoutes: [], unlockedRegions: [],
      activeOperations: [],
      completedResearch: [], activeResearch: null,
      hiredAdvisors: [],
      economicPhase: 'expansion' as const,
      gameStartTime: Date.now(),
    });
    setConfirmResetOpen(false);
    onClose();
  };

  // If not visible, return empty modal so native window hides without destroying tree
  if (!visible) {
    return (
      <Modal visible={false} onRequestClose={onClose} animationType="slide" statusBarTranslucent />
    );
  }

  return (
    <>
      <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
        <ToastPortal />
        <View style={[s.root, { backgroundColor: canvas.gradient[1] }]}>
          <CanvasBackdrop canvas={canvas} />

          <SafeAreaView style={s.safe} edges={['top']}>
            <Header3D
              title="Profile"
              eyebrow="Your Empire"
              actions={
                <IconBtn3D
                  icon={<Icon3D name="close" size={15} material="steel" />}
                  material="steel"
                  size={40}
                  shape="squircle"
                  accessibilityLabel="Close"
                  onPress={onClose}
                />
              }
            />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>

              {/* ══ ID CARD ═════════════════════════════════════════════════════ */}
              <Panel flush elevation="lg">
                <View style={[s.idBanner, { borderBottomColor: avMat.stroke }]}>
                  <LinearGradient
                    colors={avMat.face}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <LinearGradient
                    colors={[`rgba(255,255,255,${avMat.gloss})`, 'rgba(255,255,255,0)']}
                    start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }}
                    style={[StyleSheet.absoluteFill, { bottom: '45%' }]}
                    pointerEvents="none"
                  />
                  <View pointerEvents="none" style={[s.bannerRim, { borderTopColor: avMat.rim }]} />
                  <SurfaceProvider material={avMat}>
                    <View style={s.bannerRow}>
                      <Icon3D name="crown" size={13} material={avMat.tone === 'light' ? 'steel' : 'paper'} flat />
                      <T3D variant="label" size={10} stroke={0} numberOfLines={1}>
                        {currentTitle.title}
                      </T3D>
                    </View>
                  </SurfaceProvider>
                </View>

                <View style={s.idBody}>
                  <View style={s.idTop}>
                    <Pressable onPress={openEdit} accessibilityLabel="Edit profile" style={s.avatarWrap}>
                      <AvatarCircle avatarId={avatarId} size={84} />
                      <View style={s.lvBadge}>
                        <Surface3D material="gold" radius={10} depth={2} stroke={2} grow={false}
                          contentStyle={s.lvBadgeBody}>
                          <T3D variant="badge" size={10} stroke={0}>LV {level}</T3D>
                        </Surface3D>
                      </View>
                      <View style={s.editBadge}>
                        <IconBtn3D
                          icon={<Icons.plus size={11} color="#FFFFFF" />}
                          material="green"
                          size={24}
                          depth={2}
                          accessibilityLabel="Edit"
                          onPress={openEdit}
                        />
                      </View>
                    </Pressable>

                    <View style={s.idInfo}>
                      <Value size={18} numberOfLines={1}>{shownEmpireName}</Value>
                      {!!playerName && playerName !== shownEmpireName && (
                        <Caption size={12} numberOfLines={1}>{playerName}</Caption>
                      )}
                      {!!playerBio && <Caption size={12} numberOfLines={2}>{playerBio}</Caption>}

                      <View style={s.badgeRow}>
                        <Chip label={av.label} glyph={av.glyph as GlyphName} material={av.material} />
                      </View>
                    </View>
                  </View>

                  <View style={s.xpLabels}>
                    <Label size={9}>XP {xp % 500}</Label>
                    <Label size={9}>{xpToNext} to Lv {level + 1}</Label>
                  </View>
                  <Bar3D value={xpPct} material="gold" height={18} label={`${xpIntoLevel(xp)} / ${xpLevelSpan(level)}`} />
                </View>
              </Panel>

              {/* ══ QUICK ACTIONS ═════════════════════════════════════════════ */}
              <View style={s.actionCol}>
                {user ? (
                  <Btn3D
                    label={savingCloud ? 'Saving…' : 'Cloud Save'}
                    material="green" size="md" fullWidth disabled={savingCloud}
                    icon={<Icons.savings size={16} color="#FFFFFF" />}
                    onPress={handleCloudSave}
                  />
                ) : (
                  <Btn3D label="Create Account" material="green" size="md" fullWidth
                    icon={<Icons.user size={16} color="#FFFFFF" />}
                    onPress={() => setUpgradeOpen(true)} />
                )}

                <View style={s.actionRow}>
                  <Btn3D label="Edit Profile" material="blue" size="md" fullWidth style={s.flex1}
                    icon={<Icons.editProfile size={16} color="#FFFFFF" />} onPress={openEdit} />

                  <Btn3D
                    label={user ? 'Sign Out' : isGuest ? 'Sign In' : 'Close'}
                    material={user ? 'red' : 'steel'}
                    size="md" fullWidth style={s.flex1}
                    icon={<Icons.logout size={16} color="#FFFFFF" />}
                    onPress={() => {
                      if (user) setSignOutDialog(true);
                      else if (isGuest) signOut();
                      else onClose();
                    }}
                  />
                </View>
              </View>

              {/* ══ EDIT IDENTITY ═════════════════════════════════════════════ */}
              {editingProfile && (
                <Panel
                  title="Syndicate Identity"
                  titleIcon={<Icon3D name="crown" size={18} material="gold" />}
                  titleRight={<Caption size={11} ink="soft">Profile Customizer</Caption>}
                  padding={16}
                  style={s.editPanelGlow}
                >
                  <View style={s.fieldGroup}>
                    <View style={s.fieldLabelRow}>
                      <View style={s.fieldLabelLeft}>
                        <Icon3D name="crown" size={12} material="gold" flat />
                        <Label size={11}>Empire Designation</Label>
                      </View>
                      <Caption size={10} ink="muted">{draftName.length}/24</Caption>
                    </View>
                    <Well contentStyle={s.inputWell} style={s.inputSpacing}>
                      <Slot3D size={28} material="gold" icon={<Icon3D name="crown" size={14} material="gold" />} />
                      <Input3D
                        style={s.input}
                        value={draftName}
                        onChangeText={setDraftName}
                        placeholder="Name your criminal empire…"
                        maxLength={24}
                      />
                    </Well>
                  </View>

                  <View style={s.fieldGroup}>
                    <View style={s.fieldLabelRow}>
                      <View style={s.fieldLabelLeft}>
                        <Icon3D name="portfolio" size={12} material="blue" flat />
                        <Label size={11}>Underworld Creed / Bio</Label>
                      </View>
                      <Caption size={10} ink="muted">{draftBio.length}/80</Caption>
                    </View>
                    <Well contentStyle={[s.inputWell, s.inputWellTall]} style={s.inputSpacing}>
                      <Slot3D size={28} material="blue" icon={<Icon3D name="user" size={14} material="blue" />} style={s.inputIconTop} />
                      <Input3D
                        style={[s.input, s.inputMultiline]}
                        value={draftBio}
                        onChangeText={setDraftBio}
                        placeholder="Tell the streets who you are…"
                        multiline
                        maxLength={80}
                      />
                    </Well>
                  </View>

                  <AvatarPicker selected={draftAvatar} onSelect={setDraftAvatar} />

                  <View style={s.editActions}>
                    <Btn3D
                      label="Cancel"
                      material="slate"
                      size="md"
                      style={s.flex1}
                      icon={<Icon3D name="close" size={14} material="slate" />}
                      onPress={() => setEditingProfile(false)}
                    />
                    <Btn3D
                      label="Save Identity"
                      material="green"
                      size="md"
                      style={s.flex2}
                      haptic="success"
                      icon={<Icons.success size={16} color="#FFFFFF" />}
                      onPress={saveEdit}
                    />
                  </View>
                </Panel>
              )}

              {/* ══ CORE STATS (Always rendered immediately) ══════════════════ */}
              <View style={s.sectionRow}>
                <Icon3D name="money" size={16} material="gold" flat />
                <T3D variant="heading" size={15}>Financial Overview</T3D>
              </View>
              <View style={s.grid}>
                <Cell glyph="money"    material="gold"  value={fmt(nw)}                                        label="Net Worth"  ink="money" />
                <Cell glyph="trending" material="green" value={fmtIPS(ipsNum)}                                 label="Per Sec"    ink="good" />
                <Cell glyph="sparkle"  material="gold"  value={String(dailyStreak)}                            label="Day Streak" ink="money" />
                <Cell glyph="clock"    material="blue"  value={playTimeMs > 0 ? fmtPlayTime(playTimeMs) : '—'} label="Play Time" />
              </View>

              {/* ══ PHASE 2: BELOW-THE-FOLD SECTIONS (Rendered smoothly after 60ms) ═ */}
              {ready && (
                <>
                  {/* ══ REAL ESTATE ═════════════════════════════════════════════ */}
                  {totalProps > 0 && (
                    <>
                      <View style={s.sectionRow}>
                        <Icon3D name="property" size={16} material="indigo" flat />
                        <T3D variant="heading" size={15}>Real Estate</T3D>
                      </View>
                      <View style={s.grid}>
                        <Cell glyph="property"  material="indigo" value={String(totalProps)}                    label="Properties" />
                        <Cell glyph="store"     material="orange" value={String(Object.keys(ownedSubs ?? {}).length)} label="Sub-Biz" />
                        <Cell glyph="upgrade"   material="blue"   value={String(totalRenovations)}              label="Renovations" />
                        <Cell glyph="star"      material="green"  value={String(activeSynergyCount)}            label="Synergies" />
                        <Cell glyph="shield"    material={avgCondition < 50 ? 'red' : avgCondition < 80 ? 'orange' : 'green'} value={`${Math.round(avgCondition)}%`} label="Avg Condition" ink={avgCondition < 50 ? 'bad' : 'primary'} />
                      </View>
                    </>
                  )}

                  {/* ══ EMPIRE OVERVIEW ════════════════════════════════════════════ */}
                  <View style={s.sectionRow}>
                    <Icon3D name="hq" size={16} material="teal" flat />
                    <T3D variant="heading" size={15}>Empire Overview</T3D>
                  </View>
                  <View style={s.grid}>
                    <Cell glyph="trending"  material="green"  value={fmt(ipsNum * 3600)}                     label="Income / hr" ink="good" />
                    <Cell glyph="star"      material="gold"   value={`${Math.round(reputation)}/100`}        label="Reputation"  ink={repInk} />
                    <Cell glyph="portfolio" material="teal"   value={fmt(totalShares)}                       label="Stocks"      ink="money" />
                    <Cell glyph="globe"     material="teal"   value={String(unlockedRegions.length)}         label="Regions" />
                    <Cell glyph="user"      material="blue"   value={String(hiredAdvisors.length)}           label="Advisors" />
                    <Cell glyph="research"  material="purple" value={String(completedResearch.length)}       label="Research" />
                  </View>

                  {/* ══ UNDERWORLD ═════════════════════════════════════════════════ */}
                  {showUnderworld && (
                    <>
                      <View style={s.sectionRow}>
                        <Icon3D name="crime" size={16} material="purple" flat />
                        <T3D variant="heading" size={15}>Underworld</T3D>
                      </View>
                      <View style={s.grid}>
                        <Cell glyph="crime" material="purple" value={fmt(totalCrimeEarnings)} label="Crime Earned" ink="money" />
                        <Cell glyph="money" material="purple" value={fmt(dirtyMoney)}         label="Dirty Money"  ink="money" />
                        <Cell glyph="star"  material="red"    value={String(Math.round(infamy))} label="Infamy" />
                        <Cell glyph="user"  material="purple" value={String(hiredCrew.length)} label="Crew" />
                      </View>
                    </>
                  )}

                  {/* ── LOGISTICS ── */}
                  {showLogistics && (
                    <>
                      <View style={s.sectionRow}>
                        <Icon3D name="globe" size={16} material="blue" flat />
                        <T3D variant="heading" size={15}>Logistics</T3D>
                      </View>
                      <View style={s.grid}>
                        <Cell glyph="empire"   material="blue"  value={String(totalFleet)}            label="Fleet Units" />
                        <Cell glyph="globe"    material="teal"  value={String(activeRoutes.length)}   label="Routes" />
                        <Cell glyph="factory"  material="gold"  value={String(builtHubs.length)}      label="Hubs" />
                        {seizedFleets.length > 0 && (
                          <Cell glyph="warning" material="red" value={String(seizedFleets.length)} label="Seized" ink="bad" />
                        )}
                        <Cell glyph="trending" material="green" value={fmt(totalTransportEarned)}     label="Hauled" ink="good" />
                      </View>
                    </>
                  )}

                  {/* ══ WARFARE ═════════════════════════════════════════════════════ */}
                  {showWarfare && (
                    <>
                      <View style={s.sectionRow}>
                        <Icon3D name="army" size={16} material="orange" flat />
                        <T3D variant="heading" size={15}>Warfare</T3D>
                      </View>
                      <View style={s.grid}>
                        <Cell glyph="army"   material="orange" value={String(totalTroops)}                  label="Troops" />
                        <Cell glyph="trophy" material="gold"   value={`${totalBattlesWon}/${totalBattles}`} label="Battles Won" />
                        <Cell glyph="star"   material="green"  value={winRate === null ? '—' : `${winRate}%`} label="Win Rate"
                              ink={winRate === null ? 'primary' : winRate >= 50 ? 'good' : 'bad'} />
                        <Cell glyph="coins"  material="gold"   value={fmt(totalLooted)}                     label="Looted" ink="money" />
                        <Cell glyph="crown"  material="purple" value={String(heroCount)}                    label="Heroes" />
                      </View>
                    </>
                  )}

                  {/* ══ ACTIONS ═════════════════════════════════════════════════════ */}
                  <View style={s.sectionRow}>
                    <Icon3D name="sparkle" size={16} material="gold" flat />
                    <T3D variant="heading" size={15}>Actions</T3D>
                  </View>

                  <Btn3D material="steel" size="md" block fullWidth
                    onPress={() => setDailyOpen(true)} contentStyle={s.blockBody}>
                    <View style={s.rowGap}>
                      <Slot3D size={44} material={dailyReady ? 'gold' : 'dim'}
                        icon={<Icon3D name="sparkle" size={23} material={dailyReady ? 'gold' : 'dim'} />} />
                      <View style={s.shrink}>
                        <Value size={15} ink={dailyReady ? 'money' : 'primary'}>
                          {dailyReady ? 'Daily Bonus Ready' : 'Daily Bonus'}
                        </Value>
                        <Caption size={12} ink="primary">{dailyStreak}-day streak · log in daily for rewards</Caption>
                      </View>
                      {dailyReady && <Chip label="Claim" material="gold" />}
                    </View>
                  </Btn3D>

                  {/* Prestige action button isolates cash ticks */}
                  <PrestigeActionBtn onPress={() => setPrestigeOpen(true)} />

                  {/* Wealth milestones section isolates totalEarned cash ticks */}
                  <WealthMilestonesSection />

                  {/* ══ TROPHIES ══════════════════════════════════════════════════ */}
                  {unlockedAchs.length > 0 && (
                    <>
                      <View style={s.sectionRow}>
                        <View style={s.trophyHeadTitleRow}>
                          <Icon3D name="trophy" size={18} material="gold" flat />
                          <T3D variant="heading" size={15} containerStyle={s.shrink}>Trophies & Milestones</T3D>
                        </View>
                        <Chip
                          label={`${unlocked.length} / ${ACHIEVEMENT_DEFS.length} EARNED`}
                          material="gold"
                        />
                      </View>

                      <View style={s.trophyGrid}>
                        {displayAchs.map(def => {
                          const tier = trophyTierFor(def.reward, isDark);
                          return (
                            <View
                              key={def.id}
                              style={[
                                s.trophyCard3D,
                                {
                                  backgroundColor: tier.bg,
                                  borderColor: tier.border,
                                  borderBottomColor: tier.bottomBorder,
                                },
                              ]}
                            >
                              <View style={s.trophySlotWrap}>
                                <Slot3D
                                  size={42}
                                  material={tier.material}
                                  icon={<Icon3D name={def.glyph as any} size={22} material={tier.material} />}
                                />
                                <View style={[s.trophyTierBadge, { backgroundColor: tier.border }]}>
                                  <T3D variant="label" size={6} ink="primary" stroke={0}>
                                    {tier.tierLabel}
                                  </T3D>
                                </View>
                              </View>
                              <ValueSm size={11} align="center" numberOfLines={2} style={s.trophyName}>
                                {def.name}
                              </ValueSm>
                              <View style={s.trophyRewardPill}>
                                <ValueSm size={10} ink="money" numberOfLines={1} adjustsFontSizeToFit>
                                  {def.reward > 0 ? `+${fmt(def.reward)}` : 'COMPLETED'}
                                </ValueSm>
                              </View>
                            </View>
                          );
                        })}
                      </View>

                      {unlockedAchs.length > 4 && (
                        <Btn3D
                          label={showAllAchs ? '▲ Show Less' : `▼ View All (${unlockedAchs.length} Trophies)`}
                          material="slate"
                          size="sm"
                          fullWidth
                          style={s.mt4}
                          onPress={() => setShowAllAchs(v => !v)}
                        />
                      )}
                    </>
                  )}

                  {/* ══ ACTIVE DEBT (Isolates money cash ticks) ═══════════════════ */}
                  <ActiveDebtSection loans={loans} repayLoan={repayLoan} toast={toast} />

                  {/* ══ LOANS (4 per hour with timer) ═════════════════════════════ */}
                  <LoansSection
                    loans={loans}
                    recentLoanTimestamps={recentLoanTimestamps}
                    nw={nw}
                    takeLoan={takeLoan}
                    toast={toast}
                  />

                  {/* ══ SETTINGS & DATA ═══════════════════════════════════════════ */}
                  <T3D variant="heading" size={15} style={s.sectionHead}>Settings & Data</T3D>
                  <View style={s.rowGap}>
                    <Btn3D
                      label="Leaderboard"
                      material="gold"
                      size="sm"
                      style={s.flex1}
                      icon={<Icon3D name="trophy" size={14} material="gold" />}
                      onPress={() => {
                        if (onOpenLeaderboard) {
                          onOpenLeaderboard();
                        } else {
                          setLeaderboardOpen(true);
                        }
                      }}
                    />
                    <Btn3D label="Settings" material="blue" size="sm" style={s.flex1}
                      onPress={() => onOpenSettings?.()} />
                    {user ? (
                      <Btn3D label="Log Out" material="slate" size="sm" style={s.flex1}
                        onPress={() => setSignOutDialog(true)} />
                    ) : (
                      <Btn3D label="Save Progress" material="green" size="sm" style={s.flex1}
                        onPress={() => setUpgradeOpen(true)} />
                    )}
                    <Btn3D label="Reset" material="red" size="sm" style={s.flex1}
                      haptic="heavy" onPress={() => setConfirmResetOpen(true)} />
                  </View>
                </>
              )}

              <View style={s.bottomPad} />
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>

      {/* In-Modal Confirmation Dialogs (Instant 0ms open & close, zero WindowManager lockup) */}
      <InModalConfirmDialog
        visible={signOutDialog}
        variant="warning"
        title="Sign Out?"
        description="Your progress is saved to the cloud. You can sign back in anytime."
        confirmLabel="Sign Out"
        onConfirm={() => { setSignOutDialog(false); onClose(); signOut(); }}
        onCancel={() => setSignOutDialog(false)}
      />

      <InModalConfirmDialog
        visible={confirmResetOpen}
        variant="danger"
        title="Reset All Progress"
        description="This wipes everything — money, properties, crew, research, fleet, crime stats, and all achievements. Cannot be undone."
        confirmLabel="Reset Everything"
        onConfirm={doReset}
        onCancel={() => setConfirmResetOpen(false)}
      />

      {/* Modal dialogs only mounted when actively opened */}
      {prestigeOpen && <PrestigeModal     visible onClose={() => setPrestigeOpen(false)} />}
      {dailyOpen    && <DailyBonusModal   visible onClose={() => setDailyOpen(false)} />}
      {upgradeOpen  && <GuestUpgradeModal visible onClose={() => setUpgradeOpen(false)} />}
      {leaderboardOpen && <LeaderboardModal visible onClose={() => setLeaderboardOpen(false)} />}
    </>
  );
}

export const ProfileModal = React.memo(ProfileModalComponent);

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root:    { flex: 1 },
  safe:    { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 4, gap: 12, paddingBottom: 40 },

  flex1:   { flex: 1 },
  flex2:   { flex: 2 },
  shrink:  { flex: 1, minWidth: 0 },
  alignEnd: { alignItems: 'flex-end', gap: 2 },

  // ID card
  idBanner:  { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderBottomWidth: 2 },
  bannerRim: { ...StyleSheet.absoluteFillObject, borderTopWidth: 1.5 },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  idBody:    { paddingHorizontal: 16, paddingBottom: 16 },
  idTop:     { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarWrap: { marginTop: -30 },
  idInfo:    { flex: 1, minWidth: 0, gap: 3, paddingTop: 10 },
  editBadge: { position: 'absolute', bottom: -2, right: -6 },
  lvBadge:   { position: 'absolute', bottom: -4, left: -4 },
  lvBadgeBody: { paddingHorizontal: 7, paddingVertical: 2 },
  badgeRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  xpLabels:  { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, marginBottom: 6 },

  // Actions
  actionCol: { gap: 8 },
  actionRow: { flexDirection: 'row', gap: 8 },
  blockBody: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
  rowGap:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween:{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  barTop:    { marginTop: 10 },
  barTopSm:  { marginTop: 6 },
  dimRow:    { opacity: 0.45 },

  // Grid cells
  grid:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cellWrap:   { flexGrow: 1, flexBasis: '22%', minWidth: 78 },
  cell:       { alignItems: 'center', paddingVertical: 11, paddingHorizontal: 5, gap: 3 },
  trophyCell: { alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, gap: 5, minHeight: 106, justifyContent: 'center' },

  // 3D Trophy Showcase Styles
  trophyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  trophyCard3D: {
    flexBasis: '22%',
    flexGrow: 1,
    minWidth: 76,
    minHeight: 114,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  trophySlotWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginTop: 2,
    marginBottom: 4,
  },
  trophyTierBadge: {
    position: 'absolute',
    bottom: -5,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trophyName: {
    paddingHorizontal: 2,
    minHeight: 28,
  },
  trophyRewardPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    marginTop: 2,
  },
  trophyHeadTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  mt4: {
    marginTop: 6,
  },

  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  fieldGroup: {
    marginBottom: 10,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  fieldLabelLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inputSpacing:  { marginTop: 2, marginBottom: 2 },
  inputWell:     { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8 },
  inputWellTall: { alignItems: 'flex-start', paddingTop: 10 },
  inputIconTop:  { marginTop: 2 },
  input: {
    flex: 1,
    fontFamily: 'Fredoka_500Medium',
    fontSize: 14,
    padding: 0,
  },
  inputMultiline: { height: 50, textAlignVertical: 'top' },
  editActions:    { flexDirection: 'row', gap: 10, marginTop: 14 },

  bottomPad: { height: 32 },
  sectionHead: { marginTop: 6 },
  sectionRow:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },

  editPanelGlow: {
    borderWidth: 1.5,
    borderColor: 'rgba(255, 215, 113, 0.45)',
    shadowColor: '#F0A81F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },

  // In-modal confirm dialog styles
  inModalScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    zIndex: 9999,
    elevation: 20,
  },
  inModalCard: {
    width: '100%',
    maxWidth: 380,
    gap: 14,
  },
  inModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  inModalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
});
