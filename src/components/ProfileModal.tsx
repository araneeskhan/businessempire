import { getPlayerLevel, xpLevelPct, xpToNextLevel, xpIntoLevel } from '../data/properties';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { View, StyleSheet, ScrollView, Pressable, Keyboard, useWindowDimensions } from 'react-native';
import { GameModal as Modal, useOverlayDismissal } from "./GameModal";
import { Pencil,Settings,LogOut,RotateCcw,X,UserRound,KeyRound,UserRoundPen,CloudUpload,Trophy } from 'lucide-react-native';
import { DistrictScreen } from './town/DistrictScreen';
import { t,useLanguage } from '../i18n';
import { OperationsRecord } from './EmpireOperations';
import { SaveRecoveryPanel } from './SaveRecoveryPanel';
import { CloudConflictPanel } from './CloudConflictPanel';
import { RiskCareerPanel } from './RiskDesk';
import { EventsModal } from './EventsModal';
import { EventCareerPanel, ProfileFinancialOverview, ProfileIncomeHour, ProfileConnectionPanel } from './ProfilePanels';
import { WorldBrief } from './world/WorldBrief';
import { ProfileIdentityEditor } from './ProfileIdentityEditor';
import SettingsScreen from '../screens/SettingsScreen';
import {
  useGameStore, resetGameToFresh, ACHIEVEMENT_DEFS, LOAN_TIERS,
} from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { useWorldInbox } from '../store/worldStore';
import { worldArmyCount } from '../data/world';
import { pushSave, useSyncStore } from '../hooks/useCloudSync';
import { PrestigeModal } from './PrestigeModal';
import { DailyBonusModal } from './DailyBonusModal';
import { GuestUpgradeModal } from './GuestUpgradeModal';
import { LeaderboardModal } from './LeaderboardModal';
import { ActionCue } from './ActionCue';
import { useToast, ToastPortal } from './ui';
import {
  Header3D, Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Surface3D,
  Icon3D, AvatarEmblem, T3D, Value, ValueSm, Caption, Label, SurfaceProvider, Tabs3D, glyphOn,
  materialForColor, resolveMaterial,
  type MaterialName, type InkRole, type GlyphName,
} from './ui3d';
import { useSkinTheme } from '../theme/skinTheme';
import { useScreenNow } from '../context/ClockContext';
import { haptics } from '../theme/haptics';
import { Icons } from '../theme/icons';
import { fmt, fmtMult, fmtTime } from '../theme/tokens';
import { empireName, empireNameError, normalizeIdentityName, normalizePlayerBio, EMPIRE_NAME_MAX } from '../utils/playerName';
import { usePlayerName } from '../hooks/usePlayerProfile';
import { getAvatar } from '../data/avatars';
import { SYNERGIES } from '../data/synergies';
import {
  MAX_LOANS_PER_HOUR,
  getRecentLoanTimestamps,
  getTimeUntilNextLoan,
  loanPrincipal,
  loanTotalDue,
  loanDueAt,
  canTakeTier,
  LOAN_GARNISH_RATE,
  type ActiveLoan,
} from '../data/loans';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



const EMPTY_ARRAY: any[] = [];
const EMPTY_PROPERTY_RECORD = { totalProps: 0, totalRenovations: 0, avgCondition: 100, conditionMaterial: 'green' as MaterialName };

interface Props {
  visible: boolean;
  onClose: () => void;
  onOpenSettings?: () => void;
  onOpenLeaderboard?: () => void;
  onOpenEvents?: () => void;
  onOpenWorld?: () => void;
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
  { minLevel: 10, title: 'Regional Operator'   },
  { minLevel: 15, title: 'Empire Strategist' },
  { minLevel: 20, title: 'Tycoon Legend'    },
];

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
    <View style={[s.cellWrap,s.cell]}>
      <Icon3D name={glyph} size={28} material={material} />
      <View style={s.shrink}>
        <Value size={17} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
        <Caption localize size={11} numberOfLines={2}>{label}</Caption>
      </View>
    </View>
  );
});

const Chip = React.memo(function Chip({ label, glyph, material }: { label: string; glyph?: GlyphName; material: MaterialName }) {
  const m = resolveMaterial(material);
  return (
    <Surface3D material={m} radius={9} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      {glyph && <Icon3D name={glyph} size={12} material={glyphOn(material)} flat />}
      <T3D localize variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
});

function trophyTierFor(reward: number): { material: MaterialName; tierLabel: string } {
  if (reward >= 1_000_000_000) return { material: 'purple', tierLabel: 'MYTHIC' };
  if (reward >= 10_000_000) return { material: 'teal', tierLabel: 'LEGEND' };
  if (reward >= 25_000) return { material: 'gold', tierLabel: 'GOLD' };
  if (reward >= 2_000) return { material: 'steel', tierLabel: 'SILVER' };
  return { material: 'orange', tierLabel: 'BRONZE' };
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
  busy = false,
}: {
  visible: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  const window = useWindowDimensions();
  useOverlayDismissal(visible, () => { if (!busy) onCancel(); });
  if (!visible) return null;
  const mat: MaterialName = variant === 'danger' ? 'red' : 'orange';

  return (
    <View style={s.inModalScrim} accessibilityViewIsModal onAccessibilityEscape={busy?undefined:onCancel}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Cancel')} style={StyleSheet.absoluteFill} onPress={busy ? undefined : onCancel} />
      <ScrollView style={[s.inModalCard,{maxHeight:window.height-64}]} contentContainerStyle={{paddingBottom:8}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Panel padding={16} elevation="lg">
        <View style={s.inModalHeader}>
          <Slot3D size={38} material={mat} icon={<Icon3D name="warning" size={19} material={glyphOn(mat)} />} />
          <View style={s.shrink}>
            <T3D localize variant="title" size={16}>{title}</T3D>
            <Caption localize size={12} style={s.mt4}>{description}</Caption>
          </View>
        </View>
        <View style={[s.inModalActions, (window.width < 340 || window.fontScale > 1.25) && s.stackedConfirmActions]}>
          <Btn3D label={cancelLabel} material="slate" size="sm" style={s.flex1} disabled={busy} onPress={onCancel} />
          <Btn3D label={busy ? 'Please wait...' : confirmLabel} material={mat} size="sm" style={s.flex1} disabled={busy} onPress={onConfirm} />
        </View>
      </Panel>
      </ScrollView>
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
                  <ValueSm localize size={14} ink={reached ? 'money' : 'primary'}>{m.label}</ValueSm>
                  {reached
                    ? <ValueSm localize size={12} ink="good">Reached</ValueSm>
                    : <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} away"} values={{v1: (fmt(m.threshold - totalEarned.toNumber()))}} /></Caption>}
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
  const cardMaterial = useSkinTheme().panel;
  const totalEarned = useGameStore(s => s.totalEarned);
  const prestigeCount = useGameStore(s => s.prestigeCount);
  const prestigeMultiplier = useGameStore(s => s.prestigeMultiplier);

  const canPrestige = totalEarned.gte(1_000_000_000_000);
  const nextPrestigeMult = 1 + (prestigeCount + 1) * 0.1;

  return (
    <Btn3D material={cardMaterial} size="md" block fullWidth
      disabled={!canPrestige}
      onPress={canPrestige ? onPress : undefined}
      contentStyle={s.blockBody}>
      <View style={s.rowGap}>
        <Slot3D size={44} material={canPrestige ? 'gold' : 'dim'}
          icon={<Icon3D name="crown" size={23} material={canPrestige ? 'gold' : 'dim'} />} />
        <View style={s.shrink}>
          <Value localize size={15}>Prestige Reset</Value>
          <Caption localize size={12} ink="primary" numberOfLines={2}>
            {canPrestige
              ? <GameLocalizedMessage message={"Ready — resets for {{v1}} permanent income"} values={{v1: (fmtMult(nextPrestigeMult))}} />
              : <GameLocalizedMessage message={"Needs {{v1}} lifetime · {{v2}} away"} values={{v1: (fmt(1_000_000_000_000)), v2: (fmt(Math.max(0, 1_000_000_000_000 - totalEarned.toNumber())))}} />}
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
  const now = useScreenNow(30_000);
  const totalDebt = useMemo(() => loans.reduce((sum, l) => sum + l.totalDue, 0), [loans]);

  if (totalDebt <= 0) return null;

  return (
    <Panel flush title="Active Debt" titleIcon={<Icon3D name="warning" size={20} material="red" />}
      headerTone="red" style={s.sectionHead}>
      <Panel.Row first>
        <View style={s.rowBetween}>
          <Caption localize size={13}>Total outstanding</Caption>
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
                <ValueSm localize size={13}><GameLocalizedMessage2 message={"{{v1}} · owe {{v2}}"} values={{v1: (tier?.name ?? 'Loan'), v2: (fmt(loan.totalDue))}} /></ValueSm>
                {loan.overdue
                  ? <Caption localize size={11} ink="bad"><GameLocalizedMessage2 message={"Overdue · {{v1}}% of income withheld"} values={{v1: (Math.round(LOAN_GARNISH_RATE * 100))}} /></Caption>
                  : <Caption localize size={11}><GameLocalizedMessage2 message={"Due in {{v1}} · collected from cash"} values={{v1: (fmtTime(Math.max(0, loanDueAt(loan) - now)))}} /></Caption>}
                {!canRepay && (
                  <Caption localize size={11}><GameLocalizedMessage2 message={"Short by {{v1}}"} values={{v1: (fmt(loan.totalDue - money.toNumber()))}} /></Caption>
                )}
              </View>
              <Btn3D
                label={canRepay ? 'Repay' : 'No Funds'}
                material="green" size="sm" muted={!canRepay} disabled={!canRepay}
                onPress={() => {
                  const ok = repayLoan(loan.id);
                  toast.show(ok ? { variant: 'success', title: 'Loan repaid', subtitle: `${tier?.name ?? 'Loan'} cleared` }
                    : { variant: 'warning', title: 'Repayment declined', subtitle: 'Your available cash or loan balance changed' });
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
  takeLoan,
  toast,
}: {
  loans: ActiveLoan[];
  recentLoanTimestamps: number[];
  takeLoan: (tierId: string) => boolean;
  toast: { show: (opts: any) => void };
}) {
  const now = useScreenNow(1000);
  const ips = useGameStore(s => s.incomePerSecond().toNumber());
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
        <Caption localize size={11} ink={isHourlyCapped || atActiveCap ? 'warn' : 'soft'}>
          {isHourlyCapped ? <GameLocalizedMessage message={"Limit 0/{{v1}}"} values={{v1: (MAX_LOANS_PER_HOUR)}} /> : <GameLocalizedMessage message={"{{v1}}/{{v2}} available"} values={{v1: (remainingThisHour), v2: (MAX_LOANS_PER_HOUR)}} />}
        </Caption>
      }
      style={s.sectionHead}
    >
      {isHourlyCapped ? (
        <Panel.Row first>
          <View style={s.rowGap}>
            <Slot3D size={34} material="gold" icon={<Icon3D name="clock" size={17} material="gold" />} />
            <View style={s.shrink}>
              <ValueSm localize size={13} ink="money">Hourly Limit Reached (4/4)</ValueSm>
              <Caption localize size={11} ink="warn"><GameLocalizedMessage2 message={"Next loan available in {{v1}}"} values={{v1: (timerStr)}} /></Caption>
            </View>
          </View>
        </Panel.Row>
      ) : atActiveCap ? (
        <Panel.Row first>
          <View style={s.rowGap}>
            <Slot3D size={34} material="red" icon={<Icon3D name="warning" size={17} material="red" />} />
            <View style={s.shrink}>
              <ValueSm localize size={13} ink="bad">Active Loan Limit (4/4)</ValueSm>
              <Caption localize size={11}>Repay an existing loan above to borrow more.</Caption>
            </View>
          </View>
        </Panel.Row>
      ) : null}

      {LOAN_TIERS.map((tier, i) => {
        const amount = loanPrincipal(tier, ips);
        const taken = !canTakeTier(loans, tier.id);
        const disabled = taken || atActiveCap || isHourlyCapped || amount <= 0;
        const totalDue = loanTotalDue(tier, amount);
        const btnLabel = taken
          ? 'Active'
          : atActiveCap
          ? 'At Cap'
          : isHourlyCapped
          ? 'Wait'
          : amount <= 0
          ? 'Need income'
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
                <ValueSm localize size={14}>{tier.name}</ValueSm>
                <Caption localize size={11} numberOfLines={2}><GameLocalizedMessage2 message={"Borrow {{v1}} · repay {{v2}} within 4h ({{v3}}%)"} values={{v1: (fmt(amount)), v2: (fmt(totalDue)), v3: ((tier.interestRate * 100).toFixed(0))}} /></Caption>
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
                      subtitle: 'One loan of each kind at a time, and you need income',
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
function ProfileModalComponent({ visible, onClose, onOpenSettings, onOpenLeaderboard, onOpenEvents, onOpenWorld }: Props) {
  useLanguage();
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
  const [profileTab, setProfileTab] = useState('overview');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const mounted = useRef(false);
  const editOwner = useRef<string | null>(null);
  const saveInFlight = useRef(false);
  const signOutInFlight = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [profileTab]);
  const openEvents = () => onOpenEvents ? onOpenEvents() : setEventsOpen(true);

  const profileTheme = useSkinTheme();
  const { width, fontScale } = useWindowDimensions();
  const compactIdentity = width < 390 || fontScale > 1.2;
  const showOverviewStats = profileTab === 'overview' && ready && !settingsOpen;
  const cardMaterial = profileTheme.panel;

  const toast   = useToast();
  const user    = useAuthStore(s => s.user);
  const signOut = useAuthStore(s => s.signOut);
  const openGuestSignIn = useAuthStore(s => s.openGuestSignIn);
  const syncStatus = useSyncStore(s => s.status);
  const hasCloudConflict = useSyncStore(s => !!user && s.conflict?.userId === user.id);
  const saveChoiceOpen = useSyncStore(s => s.choiceOpen);
  useEffect(() => { if (saveChoiceOpen) onClose(); }, [saveChoiceOpen, onClose]);
  const cloudBusy = syncStatus === 'saving' || syncStatus === 'loading';
  const accountBusy = savingCloud || authBusy || cloudBusy;

  useEffect(() => {
    setEditingProfile(false);
    setSignOutDialog(false);
    setConfirmResetOpen(false);
    setUpgradeOpen(false);
    setSettingsOpen(false);
  }, [user?.id]);

  // NOTE: money and totalEarned are DELIBERATELY not subscribed here to prevent
  // the entire profile modal from re-rendering on every 1-second passive income tick.
  const unlocked           = useGameStore(s => s.unlockedAchievements);
  const dailyStreak        = useGameStore(s => s.dailyStreak);
  const dailyReady         = useGameStore(s => s.isDailyBonusReady());
  const pendingEventTitle  = useGameStore(s => s.activeCeoEvent?.title ?? null);
  const loans              = useGameStore(s => s.loans);
  const recentLoanTimestamps = useGameStore(s => s.recentLoanTimestamps ?? EMPTY_ARRAY);
  const takeLoan           = useGameStore(s => s.takeLoan);
  const repayLoan          = useGameStore(s => s.repayLoan);
  const xp                 = useGameStore(s => s.xp);
  const reputation         = useGameStore(s => s.reputation);
  const ownedSubs          = useGameStore(s => s.ownedSubBusinesses);
  const stockHoldings      = useGameStore(s => s.stockHoldings);
  const unlockedRegions    = useGameStore(s => s.unlockedRegions);
  const hiredAdvisors      = useGameStore(s => s.hiredAdvisors);
  const completedResearch  = useGameStore(s => s.completedResearch);
  const empireNamee        = useGameStore(s => s.empireNamee);
  const avatarId           = useGameStore(s => s.avatarId);
  const playerBio          = useGameStore(s => s.playerBio);

  const hasCrimeEarnings = useGameStore(s => showOverviewStats && (s.totalCrimeEarnings > 0 || s.dirtyMoney > 0));
  const totalCrimeEarnings = useGameStore(s => showOverviewStats ? fmt(s.totalCrimeEarnings) : '');
  const dirtyMoney = useGameStore(s => showOverviewStats ? fmt(s.dirtyMoney) : '');
  const infamy             = useGameStore(s => s.infamy);
  const hiredCrew          = useGameStore(s => s.hiredCrew);
  const ownedFleets        = useGameStore(s => s.ownedFleets);
  const activeRoutes       = useGameStore(s => s.activeRoutes);
  const builtHubs          = useGameStore(s => (s as any).builtHubs ?? EMPTY_ARRAY);
  const seizedFleets       = useGameStore(s => (s as any).seizedFleets ?? EMPTY_ARRAY);
  const hasTransportEarnings = useGameStore(s => showOverviewStats && s.totalTransportEarned > 0);
  const totalTransportEarned = useGameStore(s => showOverviewStats ? fmt(s.totalTransportEarned) : '');
  const troops             = useGameStore(s => s.troops);
  const totalBattlesWon    = useGameStore(s => s.totalBattlesWon);
  const totalBattlesLost   = useGameStore(s => s.totalBattlesLost);
  const totalLooted        = useGameStore(s => s.totalLooted);
  const ownedHeroes        = useGameStore(s => s.ownedHeroes);

  const level            = getPlayerLevel(xp);
  const xpPct            = xpLevelPct(xp);
  const xpToNext         = xpToNextLevel(xp);

  const currentTitle = useMemo(() => [...TITLES].reverse().find(t => level >= t.minLevel) ?? TITLES[0], [level]);

  const { totalProps, totalRenovations, avgCondition, conditionMaterial } = useGameStore(useShallow(state => {
    if (!showOverviewStats) return EMPTY_PROPERTY_RECORD;
    let totalProps = 0, totalRenovations = 0, conditionSum = 0;
    for (const property of Object.values(state.ownedProperties ?? {})) {
      if (property.count <= 0) continue;
      totalProps += property.count;
      totalRenovations += property.renovationIds?.length ?? 0;
      conditionSum += Math.max(0, Math.min(100, property.condition ?? 100)) * property.count;
    }
    const condition = totalProps > 0 ? conditionSum / totalProps : 100;
    const conditionMaterial: MaterialName = condition < 50 ? 'red' : condition < 80 ? 'orange' : 'green';
    return { totalProps, totalRenovations, avgCondition: Math.round(condition), conditionMaterial };
  }));
  const totalShares = useMemo(() => Object.values(stockHoldings ?? {}).reduce((sum, n) => sum + n, 0), [stockHoldings]);
  const activeSynergyCount = useGameStore(state => showOverviewStats ? SYNERGIES.filter(syn => (state.activeSynergies[syn.id] ?? 0) > Date.now()).length : 0);

  const totalFleet   = useMemo(() => Object.values(ownedFleets ?? {}).reduce((sum, f) => sum + f.count, 0), [ownedFleets]);
  const totalTroops  = useMemo(() => Object.values(troops ?? {}).reduce((sum, n) => sum + n, 0), [troops]);
  const heroCount    = useMemo(() => Object.keys(ownedHeroes ?? {}).length, [ownedHeroes]);
  const totalBattles = totalBattlesWon + totalBattlesLost;
  const winRate      = totalBattles > 0 ? Math.round((totalBattlesWon / totalBattles) * 100) : null;

  const showUnderworld = hasCrimeEarnings || infamy > 0 || hiredCrew.length > 0;
  const showLogistics  = totalFleet > 0 || hasTransportEarnings;
  const showWarfare    = totalTroops > 0 || totalBattles > 0 || heroCount > 0 || totalLooted > 0;
  const repInk: InkRole = reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad';


  const unlockedAchs = useMemo(() => ACHIEVEMENT_DEFS.filter(d => unlocked.includes(d.id)).reverse(), [unlocked]);
  const displayAchs  = useMemo(() => showAllAchs ? unlockedAchs : unlockedAchs.slice(0, 4), [showAllAchs, unlockedAchs]);

  const shownEmpireName = empireName(empireNamee);
  const playerName      = usePlayerName();

  const av    = getAvatar(avatarId);
  const profileChanged = normalizeIdentityName(draftName) !== shownEmpireName
    || normalizePlayerBio(draftBio) !== playerBio || getAvatar(draftAvatar).id !== av.id;
  const canSaveProfile = profileChanged && !empireNameError(draftName) && !accountBusy && !hasCloudConflict;
  const closeEditor = () => {
    Keyboard.dismiss();
    setEditingProfile(false);
  };

  const openEdit = () => {
    if (accountBusy || hasCloudConflict) return;
    editOwner.current = user?.id ?? null;
    setDraftName(empireName(empireNamee));
    setDraftBio(playerBio);
    setDraftAvatar(avatarId);
    setEditingProfile(true);
  };
  const saveEdit = () => {
    if (!canSaveProfile || editOwner.current !== (useAuthStore.getState().user?.id ?? null)) return;
    if (useSyncStore.getState().conflict || ['saving', 'loading'].includes(useSyncStore.getState().status)) return;
    const name = normalizeIdentityName(draftName);
    if (empireNameError(name)) {
      toast.show({ variant: 'warning', title: 'Check your empire name', subtitle: `Use 2 to ${EMPIRE_NAME_MAX} characters` });
      return;
    }
    const bio = normalizePlayerBio(draftBio);
    useGameStore.setState({ empireNamee: name, playerBio: bio, avatarId: getAvatar(draftAvatar).id });
    setEditingProfile(false);
    haptics.success();
    toast.show({ variant: 'success', title: 'Profile updated', subtitle: name });
    if (user) void pushSave(user.id).then(ok => {
      if (!ok && mounted.current && useAuthStore.getState().user?.id === user.id) {
        toast.show({ variant: 'warning', title: 'Saved on this device', subtitle: 'Cloud update is pending. Retry Save to Cloud.' });
      }
    });
  };

  const handleCloudSave = async () => {
    if (!user || saveInFlight.current || accountBusy || hasCloudConflict || useAuthStore.getState().user?.id !== user.id) return;
    const ownerId = user.id;
    saveInFlight.current = true;
    setSavingCloud(true);
    try {
      const ok = await pushSave(ownerId);
      if (!mounted.current || useAuthStore.getState().user?.id !== ownerId) return;
      if (ok) {
        haptics.success();
        toast.show({ variant: 'success', title: 'Saved to cloud', subtitle: 'Your progress is backed up' });
      } else {
        const conflict = useSyncStore.getState().conflict?.userId === ownerId;
        toast.show({ variant: conflict ? 'warning' : 'error', title: conflict ? 'Choose a progress copy' : 'Save pending',
          subtitle: conflict ? 'Resolve the cloud conflict in Account first.' : 'Your local progress is kept. Reconnect and try again.' });
      }
    } catch {
      if (mounted.current && useAuthStore.getState().user?.id === ownerId) {
        toast.show({ variant: 'error', title: 'Save pending', subtitle: 'Your local progress is kept. Reconnect and try again.' });
      }
    } finally {
      saveInFlight.current = false;
      if (mounted.current) setSavingCloud(false);
    }
  };

  const handleSignOut = async () => {
    if (!user || signOutInFlight.current || accountBusy || hasCloudConflict || useAuthStore.getState().user?.id !== user.id) return;
    const ownerId = user.id;
    signOutInFlight.current = true;
    setAuthBusy(true);
    try {
      const ok = await signOut();
      const currentId = useAuthStore.getState().user?.id;
      if (!mounted.current || (currentId && currentId !== ownerId)) return;
      if (ok) { setSignOutDialog(false); onClose(); }
      else toast.show({ variant: 'warning', title: 'Sign-out paused', subtitle: 'Cloud backup failed. Your local progress has been kept.' });
    } catch {
      if (mounted.current && useAuthStore.getState().user?.id === ownerId) {
        toast.show({ variant: 'error', title: 'Could not sign out', subtitle: 'Your progress has been kept. Try again when connected.' });
      }
    } finally {
      signOutInFlight.current = false;
      if (mounted.current) setAuthBusy(false);
    }
  };

  const doReset = () => {
    if (accountBusy || hasCloudConflict) return;
    const { avatarId, empireNamee, playerBio, musicEnabled, sfxEnabled, hapticsEnabled, reducedMotion, analyticsConsent, notificationsEnabled } = useGameStore.getState();
    resetGameToFresh();
    useGameStore.setState({ avatarId, empireNamee, playerBio, saveOwnerId: useAuthStore.getState().user?.id ?? null,
      musicEnabled, sfxEnabled, hapticsEnabled, reducedMotion, analyticsConsent, notificationsEnabled });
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
      <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={() => {
        if (authBusy) return;
        if (signOutDialog) setSignOutDialog(false);
        else if (confirmResetOpen) setConfirmResetOpen(false);
        else if (editingProfile) closeEditor();
        else if (settingsOpen) setSettingsOpen(false);
        else onClose();
      }}>
        <ToastPortal />
        {settingsOpen ? <SettingsScreen onBack={() => setSettingsOpen(false)} /> : <DistrictScreen district="Portfolio" title="Profile" hideHeader compact style={s.profilePage}>
            <View style={s.flex1} pointerEvents={editingProfile ? 'none' : 'auto'}
              accessibilityElementsHidden={editingProfile} importantForAccessibility={editingProfile ? 'no-hide-descendants' : 'auto'}>
            <Header3D
              title="Profile"
              eyebrow="Your Empire"
              style={s.pageWidth}
              actions={
                <>
                <IconBtn3D icon={<Settings size={18} color="#FFFFFF"/>} material="steel" shape="circle" size={38}
                  accessibilityLabel="Settings" disabled={authBusy} onPress={()=>onOpenSettings?onOpenSettings():setSettingsOpen(true)}/>
                <IconBtn3D
                  icon={<X size={18} color="#FFFFFF" />}
                  material="steel"
                  size={40}
                  shape="circle"
                  accessibilityLabel="Close"
                  disabled={authBusy}
                  onPress={onClose}
                />
                </>
              }
            />

            <View style={s.pageWidth}>
              <Tabs3D tabs={[{ key: 'overview', label: 'Overview' }, { key: 'record', label: 'Record' }, { key: 'account', label: 'Account' }]}
                active={profileTab} onChange={setProfileTab} material="blue" style={s.tabs} />
            </View>
            <ScrollView ref={scrollRef} style={s.flex1} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>

              {/* ══ ID CARD ═════════════════════════════════════════════════════ */}
              <View style={[s.identitySection, compactIdentity && s.identityCompact, {backgroundColor:profileTheme.name==='light'?'#F4F7EB':'#213F32',borderColor:profileTheme.name==='light'?'#B6C7A7':'#58755C'}]} testID="profile-identity-section">
                <View pointerEvents="none" style={[s.identityGlow,{backgroundColor:profileTheme.name==='light'?'#D8E4C5':'#32563C'}]} />
                <View style={s.idBody}>
                  <View style={[s.idTop, compactIdentity && s.idTopCompact]}>
                    <View style={s.avatarWrap}>
                      <Pressable onPress={openEdit} accessibilityRole="button" accessibilityLabel={t('Edit profile')}
                        disabled={accountBusy || hasCloudConflict} accessibilityState={{ disabled: accountBusy || hasCloudConflict }}>
                        <AvatarCircle avatarId={avatarId} size={profileTab === 'overview' ? compactIdentity ? 64 : 80 : 56} />
                        <View pointerEvents="none" style={s.editBadge}><Pencil size={12} color="#F9EDCB" /></View>
                      </Pressable>
                      <View style={s.lvBadge} pointerEvents="none">
                        <Surface3D material="gold" radius={10} depth={2} stroke={2} grow={false}
                          contentStyle={s.lvBadgeBody}>
                          <T3D localize variant="badge" size={10} stroke={0}><GameLocalizedMessage message={"LV {{v1}}"} values={{v1: (level)}} /></T3D>
                        </Surface3D>
                      </View>
                    </View>

                    <View style={s.idInfo}>
                      <Value size={profileTab==='overview'?24:20} numberOfLines={2}>{shownEmpireName}</Value>
                      <View style={s.bannerRow}><Icon3D name="crown" size={15} material="gold" flat/><Caption localize size={12} ink="money" numberOfLines={2} style={s.titleCopy}>{currentTitle.title}</Caption></View>
                      {!!playerName && playerName !== shownEmpireName && (
                        <Caption localize={!user} size={12} numberOfLines={1}>{playerName}</Caption>
                      )}

                      {profileTab === 'account' && <Caption localize size={11}>{av.label}</Caption>}
                    </View>
                  </View>
                  {profileTab==='overview'&&!!playerBio && <Caption size={12} numberOfLines={3} style={s.bioText}>{playerBio}</Caption>}

                  {profileTab==='overview'&&<><View style={s.xpLabels}>
                    <Label localize size={10}><GameLocalizedMessage2 message={"XP {{v1}}"} values={{v1: (xpIntoLevel(xp))}} /></Label>
                    <Label localize size={10}><GameLocalizedMessage2 message={"{{v1}} to Lv {{v2}}"} values={{v1: (xpToNext), v2: (level + 1)}} /></Label>
                  </View>
                  <Bar3D value={xpPct} material="gold" height={8} /></>}
                </View>
              </View>

              {profileTab === 'overview' && <ActionCue
                eyebrow="EMPIRE MOMENT"
                title={dailyReady ? 'Your daily bonus is ready' : pendingEventTitle ?? 'Your event desk is clear'}
                detail={dailyReady ? `${dailyStreak}-day streak`
                  : pendingEventTitle ? 'A decision is waiting on your desk.' : 'No unanswered offers.'}
                action={dailyReady ? 'Claim Daily' : 'Open Events'}
                glyph={dailyReady ? 'gift' : 'contract'}
                material={dailyReady ? 'gold' : 'blue'}
                onPress={() => {
                  if (dailyReady) setDailyOpen(true);
                  else openEvents();
                }}
              />}

              {profileTab === 'account' && <>
              <ProfileConnectionPanel />
              <CloudConflictPanel />
              <SaveRecoveryPanel />
              {onOpenWorld && <WorldBrief compact onOpen={onOpenWorld} />}
              {/* ══ QUICK ACTIONS ═════════════════════════════════════════════ */}
              <View style={s.actionCol}>
                {user ? (
                  <Btn3D
                    label={savingCloud || syncStatus === 'saving' ? 'Saving...' : syncStatus === 'loading' ? 'Syncing...' : 'Save to Cloud'}
                    material="green" size="md" fullWidth disabled={accountBusy || hasCloudConflict}
                    icon={<CloudUpload size={18} color="#FFFFFF" />}
                    onPress={handleCloudSave}
                  />
                ) : (
                  <>
                    <Btn3D label="Create Account" material="green" size="md" fullWidth
                      icon={<UserRound size={18} color="#FFFFFF" />}
                      onPress={() => setUpgradeOpen(true)} />
                    <Btn3D label="Sign In" sublabel="Use an existing account" material="blue" size="md" fullWidth
                      icon={<KeyRound size={18} color="#FFFFFF" />}
                      onPress={() => { onClose(); openGuestSignIn(); }} />
                  </>
                )}

                <View style={s.actionRow}>
                  <Btn3D label="Edit Profile" material="blue" size="md" style={s.accountAction} disabled={accountBusy || hasCloudConflict}
                    icon={<UserRoundPen size={18} color="#FFFFFF" />} onPress={openEdit} />

                  <Btn3D
                    label={user ? 'Sign Out' : 'Back to Empire'}
                    material={user ? 'red' : 'steel'}
                    size="md" style={s.accountAction} disabled={accountBusy || hasCloudConflict}
                    icon={<LogOut size={16} color="#FFFFFF" />}
                    onPress={() => {
                      if (user) setSignOutDialog(true);
                      else onClose();
                    }}
                  />
                </View>
              </View>

              </>}

              {profileTab === 'overview' && <ProfileFinancialOverview />}

              {/* ══ PHASE 2: BELOW-THE-FOLD SECTIONS (Rendered smoothly after 60ms) ═ */}
              {profileTab === 'overview' && <RiskCareerPanel />}
              {profileTab === 'record' && <><EventCareerPanel onOpen={openEvents} /><OperationsRecord /></>}
              {ready && (
                <>
                  {profileTab === 'overview' && <>
                  {/* ══ REAL ESTATE ═════════════════════════════════════════════ */}
                  {totalProps > 0 && (
                    <>
                      <View style={s.sectionRow}>
                        <Icon3D name="property" size={16} material="indigo" flat />
                        <T3D localize variant="heading" size={15}>Real Estate</T3D>
                      </View>
                      <View style={s.grid}>
                        <Cell glyph="property"  material="indigo" value={String(totalProps)}                    label="Properties" />
                        <Cell glyph="store"     material="orange" value={String(Object.keys(ownedSubs ?? {}).length)} label="Sub-Biz" />
                        <Cell glyph="upgrade"   material="blue"   value={String(totalRenovations)}              label="Renovations" />
                        <Cell glyph="star"      material="green"  value={String(activeSynergyCount)}            label="Active Synergies" />
                        <Cell glyph="shield"    material={conditionMaterial} value={`${avgCondition}%`} label="Avg Condition" ink={conditionMaterial === 'red' ? 'bad' : 'primary'} />
                      </View>
                    </>
                  )}

                  {/* ══ EMPIRE OVERVIEW ════════════════════════════════════════════ */}
                  <View style={s.sectionRow}>
                    <Icon3D name="hq" size={16} material="teal" flat />
                    <T3D localize variant="heading" size={15}>Empire Overview</T3D>
                  </View>
                  <View style={s.grid}>
                    <ProfileIncomeHour />
                    <Cell glyph="star"      material="gold"   value={`${Math.round(reputation)}/100`}        label="Reputation"  ink={repInk} />
                    <Cell glyph="portfolio" material="teal"   value={totalShares.toLocaleString()}          label="Shares"      ink="money" />
                    <Cell glyph="globe"     material="teal"   value={String(unlockedRegions.length)}         label="Regions" />
                    <Cell glyph="user"      material="blue"   value={String(hiredAdvisors.length)}           label="Advisors" />
                    <Cell glyph="research"  material="purple" value={String(completedResearch.length)}       label="Research" />
                  </View>

                  <ActiveDebtSection loans={loans} repayLoan={repayLoan} toast={toast} />
                  <LoansSection loans={loans} recentLoanTimestamps={recentLoanTimestamps} takeLoan={takeLoan} toast={toast} />

                  {/* ══ UNDERWORLD ═════════════════════════════════════════════════ */}
                  {showUnderworld && (
                    <>
                      <View style={s.sectionRow}>
                        <Icon3D name="crime" size={16} material="purple" flat />
                        <T3D localize variant="heading" size={15}>Underworld</T3D>
                      </View>
                      <View style={s.grid}>
                        <Cell glyph="crime" material="purple" value={totalCrimeEarnings} label="Crime Earned" ink="money" />
                        <Cell glyph="money" material="purple" value={dirtyMoney}         label="Dirty Money"  ink="money" />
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
                        <T3D localize variant="heading" size={15}>Logistics</T3D>
                      </View>
                      <View style={s.grid}>
                        <Cell glyph="empire"   material="blue"  value={String(totalFleet)}            label="Fleet Units" />
                        <Cell glyph="globe"    material="teal"  value={String(activeRoutes.length)}   label="Routes" />
                        <Cell glyph="factory"  material="gold"  value={String(builtHubs.length)}      label="Hubs" />
                        {seizedFleets.length > 0 && (
                          <Cell glyph="warning" material="red" value={String(seizedFleets.length)} label="Seized" ink="bad" />
                        )}
                        <Cell glyph="trending" material="green" value={totalTransportEarned}     label="Hauled" ink="good" />
                      </View>
                    </>
                  )}

                  {user && <VerifiedMilitaryRecord userId={user.id} />}
                  {/* ══ WARFARE ═════════════════════════════════════════════════════ */}
                  {showWarfare && (
                    <>
                      <View style={s.sectionRow}>
                        <Icon3D name="army" size={16} material="orange" flat />
                        <T3D localize variant="heading" size={15}>{user ? 'Offline Campaign Record' : 'Warfare'}</T3D>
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

                  </>}
                  {profileTab === 'record' && <>
                  {/* ══ ACTIONS ═════════════════════════════════════════════════════ */}
                  <View style={s.sectionRow}>
                    <Icon3D name="sparkle" size={16} material="gold" flat />
                    <T3D localize variant="heading" size={15}>Actions</T3D>
                  </View>

                  <Btn3D material={cardMaterial} size="md" block fullWidth
                    onPress={() => setDailyOpen(true)} contentStyle={s.blockBody}>
                    <View style={s.rowGap}>
                      <Slot3D size={44} material={dailyReady ? 'gold' : 'dim'}
                        icon={<Icon3D name="sparkle" size={23} material={dailyReady ? 'gold' : 'dim'} />} />
                      <View style={s.shrink}>
                        <Value localize size={15} ink={dailyReady ? 'money' : 'primary'}>
                          {dailyReady ? 'Daily Bonus Ready' : 'Daily Bonus'}
                        </Value>
                        <Caption localize size={12} ink="primary"><GameLocalizedMessage2 message={"{{v1}}-day streak · log in daily for rewards"} values={{v1: (dailyStreak)}} /></Caption>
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
                          <T3D localize variant="heading" size={15} containerStyle={s.shrink}>Trophies & Milestones</T3D>
                        </View>
                        <Chip
                          label={`${unlockedAchs.length} / ${ACHIEVEMENT_DEFS.length} EARNED`}
                          material="gold"
                        />
                      </View>

                      <View style={s.trophyGrid}>
                        {displayAchs.map(def => {
                          const tier = trophyTierFor(def.reward);
                          return (
                            <Surface3D key={def.id} material={cardMaterial} radius={8} depth={3} stroke={1.5}
                              style={s.trophyCard3D} contentStyle={s.trophyContent}>
                              <View style={s.trophySlotWrap}>
                                <Slot3D
                                  size={42}
                                  material={tier.material}
                                  icon={<Icon3D name={def.glyph as GlyphName} size={22} material={glyphOn(tier.material)} />}
                                />
                              </View>
                              <Chip label={tier.tierLabel} material={tier.material} />
                              <ValueSm localize size={13} align="center" numberOfLines={2} style={s.trophyName}>
                                {def.name}
                              </ValueSm>
                                <ValueSm localize size={12} ink="money" numberOfLines={1} adjustsFontSizeToFit>
                                  {def.reward > 0 ? `+${fmt(def.reward)}` : 'COMPLETED'}
                                </ValueSm>
                            </Surface3D>
                          );
                        })}
                      </View>

                      {unlockedAchs.length > 4 && (
                        <Btn3D
                          label={showAllAchs ? 'Show Less' : `All Trophies (${unlockedAchs.length})`}
                          icon={showAllAchs ? <Icons.chevronUp size={14} color="#FFFFFF" /> : <Icons.chevronDown size={14} color="#FFFFFF" />}
                          material="slate"
                          size="sm"
                          fullWidth
                          style={s.mt4}
                          onPress={() => setShowAllAchs(v => !v)}
                        />
                      )}
                    </>
                  )}

                  </>}
                  {profileTab === 'account' && <>
                  {/* ══ SETTINGS & DATA ═══════════════════════════════════════════ */}
                  <T3D localize variant="heading" size={15} style={s.sectionHead}>Settings & Data</T3D>
                  <View style={s.accountActions}>
                    <Btn3D
                      label="Leaderboard"
                      material="gold"
                      size="sm"
                      style={s.accountAction}
                      icon={<Trophy size={16} color="#FFFFFF" />}
                      onPress={() => {
                        if (onOpenLeaderboard) {
                          onOpenLeaderboard();
                        } else {
                          setLeaderboardOpen(true);
                        }
                      }}
                    />
                    <Btn3D label="Settings" material="blue" size="sm" style={s.accountAction} disabled={authBusy}
                      icon={<Settings size={16} color="#FFFFFF" />}
                      onPress={() => onOpenSettings ? onOpenSettings() : setSettingsOpen(true)} />
                    <Btn3D label="Restart Empire" material="red" size="sm" style={s.accountAction} disabled={accountBusy || hasCloudConflict}
                      icon={<RotateCcw size={16} color="#FFFFFF" />}
                      haptic="heavy" onPress={() => setConfirmResetOpen(true)} />
                  </View>
                  </>}
                </>
              )}

              <View style={s.bottomPad} />
            </ScrollView>
            </View>
            {editingProfile && <ProfileIdentityEditor name={draftName} bio={draftBio} avatarId={draftAvatar}
              canSave={canSaveProfile} onChangeName={setDraftName} onChangeBio={setDraftBio} onChangeAvatar={setDraftAvatar}
              saveStatus={hasCloudConflict ? 'Cloud copies differ. Profile changes are paused.' : accountBusy ? 'Cloud sync in progress...' : undefined}
              onSave={saveEdit} onClose={closeEditor} />}
      {/* In-Modal Confirmation Dialogs (Instant 0ms open & close, zero WindowManager lockup) */}
      <InModalConfirmDialog
        visible={signOutDialog}
        variant="warning"
        title="Sign Out?"
        description="We will back up your progress before signing out. If backup fails, your local empire stays here."
        confirmLabel="Sign Out"
        busy={accountBusy}
        onConfirm={handleSignOut}
        onCancel={() => setSignOutDialog(false)}
      />

      <InModalConfirmDialog
        visible={confirmResetOpen}
        variant="danger"
        title="Restart Your Empire?"
        description={user
          ? 'Resets this empire and offline campaign progress. Your account, profile, and verified World Army stay. The next cloud save replaces this empire with the new run.'
          : 'Resets money, properties, crew, research, fleet, offline army, and achievements. Your profile and preferences stay. This cannot be undone.'}
        confirmLabel="Restart"
        onConfirm={doReset}
        onCancel={() => setConfirmResetOpen(false)}
      />


        </DistrictScreen>}
      </Modal>

      {/* Modal dialogs only mounted when actively opened */}
      {eventsOpen && <EventsModal visible onClose={() => setEventsOpen(false)} />}
      {prestigeOpen && <PrestigeModal     visible onClose={() => setPrestigeOpen(false)} />}
      {dailyOpen    && <DailyBonusModal   visible onClose={() => setDailyOpen(false)} />}
      {upgradeOpen  && <GuestUpgradeModal visible onClose={() => setUpgradeOpen(false)} />}
      {leaderboardOpen && <LeaderboardModal visible onClose={() => setLeaderboardOpen(false)} />}
    </>
  );
}

export const ProfileModal = React.memo(function ProfileModal(props: Props) {
  return props.visible ? <ProfileModalComponent {...props} /> : null;
});

const VerifiedMilitaryRecord = React.memo(function VerifiedMilitaryRecord({ userId }: { userId: string }) {
  const account = useWorldInbox(state => state.userId === userId ? state.snapshot?.account : null);
  if (!account) return null;
  return <>
    <View style={s.sectionRow}><Icon3D name="army" size={16} material="teal" flat />
      <T3D localize variant="heading" size={15}>Verified Army</T3D></View>
    <View style={s.grid}>
      <Cell glyph="army" material="orange" value={account.power.toLocaleString()} label="Military Power" />
      <Cell glyph="user" material="teal" value={worldArmyCount(account.troops).toLocaleString()} label="Troops At Home" />
      <Cell glyph="user" material="red" value={worldArmyCount(account.wounded).toLocaleString()} label="Awaiting Care" />
      <Cell glyph="trophy" material="gold" value={`${account.wins}/${account.wins + account.losses}`} label="Raids Won" />
      <Cell glyph="coins" material="green" value={account.looted_total.toLocaleString()} label="Military Loot" ink="good" />
    </View>
  </>;
});

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  stackedConfirmActions: { flexDirection: 'column' },
  root:    { flex: 1 },
  safe:    { flex: 1 },
  profilePage:{maxWidth:'100%'},
  pageWidth: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  tabs: { marginHorizontal: 12, marginBottom: 10 },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 4, gap: 12, paddingBottom: 40 },

  flex1:   { flex: 1 },
  shrink:  { flex: 1, minWidth: 0 },
  alignEnd: { alignItems: 'flex-end', gap: 2 },

  // ID card
  idBanner:  { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderBottomWidth: 2 },
  bannerRim: { ...StyleSheet.absoluteFillObject, borderTopWidth: 1.5 },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  identitySection:{padding:14,paddingBottom:17,gap:10,borderWidth:1,borderBottomWidth:3,borderRadius:16,overflow:'hidden'},
  identityGlow:{position:'absolute',width:180,height:180,borderRadius:90,top:-68,end:-48,opacity:.65},bioText:{marginTop:14,lineHeight:19},
  titleCopy:{flexShrink:1},
  idBody:    { paddingHorizontal: 6, paddingTop: 6, paddingBottom: 4 },
  idTop:     { flexDirection: 'row', alignItems: 'center', gap: 16 },
  idTopCompact: { gap: 12 },
  identityCompact: { paddingHorizontal: 10, paddingVertical: 12 },
  avatarWrap: { marginTop: 0 },
  idInfo:    { flex: 1, minWidth: 0, gap: 3 },
  editBadge: { position: 'absolute', top: -3, end: -5, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#2E634D', borderColor: '#D1DEC3', borderWidth: 1 },
  lvBadge:   { position: 'absolute', bottom: -4, left: -4 },
  lvBadgeBody: { paddingHorizontal: 7, paddingVertical: 2 },
  badgeRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  xpLabels:  { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, marginTop: 14, marginBottom: 6 },

  // Actions
  actionCol: { gap: 8 },
  accountActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  accountAction: { flexGrow: 1, flexBasis: '46%', minWidth: 130 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  blockBody: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
  rowGap:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween:{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  barTop:    { marginTop: 10 },
  barTopSm:  { marginTop: 6 },
  dimRow:    { opacity: 0.45 },

  // Grid cells
  grid:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cellWrap:   { flexGrow: 1, flexBasis: '46%', minWidth: 128 },
  cell:       {flexDirection:'row',alignItems:'center',minHeight:76,paddingVertical:12,paddingHorizontal:6,gap:10},

  // 3D Trophy Showcase Styles
  trophyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  trophyCard3D: {
    flexBasis: '46%',
    flexGrow: 1,
    minWidth: 130,
  },
  trophyContent: { minHeight: 160, padding: 10, alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  trophySlotWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginTop: 2,
    marginBottom: 4,
  },
  trophyName: {
    paddingHorizontal: 2,
    minHeight: 28,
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

  bottomPad: { height: 32 },
  sectionHead: { marginTop: 6 },
  sectionRow:  { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 6 },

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
