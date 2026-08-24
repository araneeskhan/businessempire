import { getPlayerLevel, xpLevelPct, xpToNextLevel, xpIntoLevel, xpLevelSpan } from '../data/properties';
import React, { useState } from 'react';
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
import { ConfirmDialog, useToast, ToastPortal } from './ui';
import {
  CanvasBackdrop, Header3D, Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Surface3D,
  Icon3D, AvatarEmblem, T3D, Value, ValueSm, Caption, Label, Input3D, SurfaceProvider,
  inkOnDark, materialForColor, resolveMaterial, useInk,
  type MaterialName, type InkRole, type GlyphName,
} from './ui3d';
import { useSkinTheme, useSkinThemeName } from '../theme/skinTheme';
import { haptics } from '../theme/haptics';
import { Icons, type IconName } from '../theme/icons';
import { fmt, fmtIPS, fmtMult } from '../theme/tokens';
import { empireName, accountName } from '../utils/playerName';
import { AVATAR_DEFS, getAvatar } from '../data/avatars';
import { D } from '../lib/num';

/**
 * A field icon that reads its colour from the recess it sits in.
 *
 * Must be a component so `useInk()` runs INSIDE the <Well>. Hard-coding these
 * to `inkOnDark` is the same defect the white TextInput had — invisible the
 * moment the recess renders light.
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
  /**
   * Hand-off to the Settings screen, which the DASHBOARD owns and presents.
   *
   * Deliberately a callback rather than rendering SettingsScreen in here:
   * ProfileModal is already a native <Modal>, and SettingsScreen brings its
   * own ConfirmDialogs (also Modals). Nesting those inside this one hits the
   * react-native-web bug where a parent Modal's content keeps intercepting
   * pointer events over the child's — the same failure that made the Terms
   * screen's Back button unreachable. Closing this modal and letting the
   * Dashboard open Settings as a sibling keeps everything exactly one modal
   * deep.
   */
  onOpenSettings?: () => void;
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
  // AvatarEmblem draws its own frame/well/gloss sandwich — it IS the surface,
  // same rule as HeroPortrait. Wrapping it in another Surface3D would double
  // the extrusion.
  return <AvatarEmblem avatar={av.id} size={size} material={av.material} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// AVATAR PICKER & DOSSIER
// ─────────────────────────────────────────────────────────────────────────────
const IDENTITY_PERKS: Record<string, string> = {
  don:       'Respect & Syndicate Authority',
  wolf:      'Street Agility & Rapid Execution',
  mogul:     'Dealmaker Instinct & Capital Leverage',
  phantom:   'Ghost Protocol & Shadow Infiltration',
  fixer:     'Underworld Contacts & Clean Operations',
  commander: 'Tactical Command & Iron Discipline',
};

function AvatarPicker({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const current = getAvatar(selected);
  const currentMat = resolveMaterial(current.material);
  const currentPerk = IDENTITY_PERKS[current.id] ?? 'High Society Influence';

  return (
    <View style={s.pickerWrap}>
      <View style={s.pickerHeaderRow}>
        <View style={s.pickerHeaderLeft}>
          <Icon3D name="user" size={13} material="gold" flat />
          <Label size={11}>Choose Character Identity</Label>
        </View>
        <View style={s.pickerCountPill}>
          <Caption size={10} ink="primary">{AVATAR_DEFS.length} Archetypes</Caption>
        </View>
      </View>

      {/* 3x2 Symmetrical Grid */}
      <View style={s.pickerGrid}>
        {AVATAR_DEFS.map(av => {
          const active = selected === av.id;
          const avMat = resolveMaterial(av.material);
          return (
            <Pressable
              key={av.id}
              onPress={() => {
                haptics.tap();
                onSelect(av.id);
              }}
              style={[
                s.pickerCard,
                active
                  ? [s.pickerCardActive, { borderColor: avMat.rim, backgroundColor: avMat.face[1] + '26', borderBottomColor: avMat.stroke }]
                  : s.pickerCardInactive
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${av.label} — ${av.title}`}
              accessibilityState={{ selected: active }}
            >
              {/* Active Badge indicator */}
              {active && (
                <View style={[s.pickerActivePill, { backgroundColor: avMat.face[0], borderColor: avMat.stroke }]}>
                  <T3D variant="label" size={7} stroke={0}>ACTIVE</T3D>
                </View>
              )}

              {/* Medallion Portrait */}
              <View style={s.pickerSlot}>
                <AvatarEmblem avatar={av.id} size={50} material={active ? av.material : 'slate'} />
              </View>

              {/* Archetype Label & Role */}
              <View style={s.pickerTextCol}>
                <ValueSm size={11} align="center" ink={active ? 'primary' : 'muted'} numberOfLines={1}>
                  {av.label}
                </ValueSm>
                <Caption size={9} align="center" ink={active ? 'soft' : 'muted'} numberOfLines={1}>
                  {av.title.split(' ')[0]}
                </Caption>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* High-Tech Syndicate Dossier Card */}
      <Surface3D material={current.material} radius={16} depth={3} stroke={2} contentStyle={s.dossierBody}>
        <View style={s.dossierRow}>
          <AvatarEmblem avatar={current.id} size={48} material={current.material} />
          <View style={s.shrink}>
            <View style={s.dossierTitleRow}>
              <T3D variant="title" size={15} stroke={1.5}>{current.title}</T3D>
              <View style={s.dossierTag}>
                <T3D variant="label" size={8} stroke={0}>{current.label.toUpperCase()}</T3D>
              </View>
            </View>
            <Caption size={11} ink="primary" numberOfLines={2} style={s.dossierFlavor}>
              "{current.flavor}"
            </Caption>
            <View style={s.dossierPerkRow}>
              <Icon3D name="sparkle" size={11} material={current.material} flat />
              <Caption size={10} ink="primary" style={s.dossierPerkText} numberOfLines={1}>
                {currentPerk}
              </Caption>
            </View>
          </View>
        </View>
      </Surface3D>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SHARED CELLS
// ─────────────────────────────────────────────────────────────────────────────
/**
 * One stat tile.
 *
 * Icons are `Icon3D` glyphs, not `theme/icons` PNGs. Every icon in this grid
 * used to be a bitmap drawn through `createImageGameIcon`, which fits the
 * source image with `resizeMode: contain` — so the on-screen glyph size was a
 * function of each PNG's own aspect ratio and baked-in transparent margin, and
 * these assets range from ~0.98 to ~1.57. That is why the grid read as "some
 * big, some small". Worse, `createImageGameIcon` IGNORES the `color` prop
 * entirely, so the `inkOnDark.soft` passed here never did anything and each
 * tile kept whatever palette its bitmap happened to be painted in.
 *
 * Vector glyphs fix the sizing structurally (one 32×32 grid for all of them)
 * and let colour finally carry meaning: `material` is semantic per stat —
 * money is gold, growth is green, research is purple — instead of every tile
 * being the same dead grey.
 */
function Cell({ glyph, material, value, label, ink = 'primary' }: {
  glyph: GlyphName; material: MaterialName; value: string; label: string; ink?: InkRole;
}) {
  return (
    <Well style={s.cellWrap} contentStyle={s.cell}>
      <Icon3D name={glyph} size={22} material={material} />
      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label size={9} align="center" numberOfLines={1}>{label}</Label>
    </Well>
  );
}

/** Identity chip. Vector glyph, same reason as `Cell` above: the bitmap path
 *  ignores `color`, so the `#FFFFFF` this used to pass never applied. */
function Chip({ label, glyph, material }: { label: string; glyph?: GlyphName; material: MaterialName }) {
  const m = resolveMaterial(material);
  return (
    <Surface3D material={m} radius={9} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      {glyph && <Icon3D name={glyph} size={12} material="paper" flat />}
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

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
// MAIN MODAL
// ─────────────────────────────────────────────────────────────────────────────
export function ProfileModal({ visible, onClose, onOpenSettings }: Props) {
  const [prestigeOpen,     setPrestigeOpen]     = useState(false);
  const [dailyOpen,        setDailyOpen]        = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [upgradeOpen,      setUpgradeOpen]      = useState(false);
  const [showAllAchs,      setShowAllAchs]      = useState(false);
  const [savingCloud,      setSavingCloud]      = useState(false);
  const [editingProfile,   setEditingProfile]   = useState(false);
  const [draftName,        setDraftName]        = useState('');
  const [draftBio,         setDraftBio]         = useState('');
  const [draftAvatar,      setDraftAvatar]      = useState('');
  const [signOutDialog,    setSignOutDialog]    = useState(false);

  const { canvas } = useSkinTheme();
  const toast   = useToast();
  const user    = useAuthStore(s => s.user);
  const isGuest = useAuthStore(s => s.isGuest);
  const signOut = useAuthStore(s => s.signOut);

  const money              = useGameStore(s => s.money);
  const totalEarned        = useGameStore(s => s.totalEarned);
  const prestigeMultiplier = useGameStore(s => s.prestigeMultiplier);
  const prestigeCount      = useGameStore(s => s.prestigeCount);
  const unlocked           = useGameStore(s => s.unlockedAchievements);
  const ips                = useGameStore(s => s.incomePerSecond);
  const dailyStreak        = useGameStore(s => s.dailyStreak);
  const isDailyReady       = useGameStore(s => s.isDailyBonusReady);
  const loans              = useGameStore(s => s.loans);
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

  // Loops 2, 4 and 5 (crime, logistics, warfare) had no representation here at
  // all: the profile summarised the legit economy and stopped, so a player who
  // had run a hundred crimes or won a dozen raids saw none of it. Each section
  // below is hidden until the player has actually touched that system — an
  // all-zero "Warfare" panel on a level-1 profile is noise, and the sections
  // appearing as they unlock doubles as a hint that the system exists.
  const totalCrimeEarnings = useGameStore(s => s.totalCrimeEarnings);
  const dirtyMoney         = useGameStore(s => s.dirtyMoney);
  const infamy             = useGameStore(s => s.infamy);
  const hiredCrew          = useGameStore(s => s.hiredCrew);
  const ownedFleets        = useGameStore(s => s.ownedFleets);
  const activeRoutes       = useGameStore(s => s.activeRoutes);
  const totalTransportEarned = useGameStore(s => s.totalTransportEarned);
  const troops             = useGameStore(s => s.troops);
  const totalBattlesWon    = useGameStore(s => s.totalBattlesWon);
  const totalBattlesLost   = useGameStore(s => s.totalBattlesLost);
  const totalLooted        = useGameStore(s => s.totalLooted);
  const ownedHeroes        = useGameStore(s => s.ownedHeroes);

  const canPrestige      = totalEarned.gte(1_000_000_000);
  const dailyReady       = isDailyReady();
  const nw               = netWorth();
  const totalDebt        = loans.reduce((sum, l) => sum + l.totalDue, 0);
  const level            = getPlayerLevel(xp);
  const xpPct            = xpLevelPct(xp);
  const xpToNext         = xpToNextLevel(xp);
  const nextPrestigeMult = prestigeMultiplier * 2;

  const currentTitle = [...TITLES].reverse().find(t => level >= t.minLevel) ?? TITLES[0];

  const totalProps  = Object.values(ownedProperties).reduce((sum, p) => sum + p.count, 0);
  const totalShares = Object.values(stockHoldings).reduce((sum, n) => sum + n, 0);
  const playTimeMs  = gameStartTime > 0 ? Date.now() - gameStartTime : 0;

  const totalFleet   = Object.values(ownedFleets).reduce((sum, f) => sum + f.count, 0);
  const totalTroops  = Object.values(troops).reduce((sum, n) => sum + n, 0);
  const heroCount    = Object.keys(ownedHeroes).length;
  const totalBattles = totalBattlesWon + totalBattlesLost;
  // Win rate is only meaningful once a battle has happened — 0/0 would render
  // a confident "0%" for a player who has never fought.
  const winRate      = totalBattles > 0 ? Math.round((totalBattlesWon / totalBattles) * 100) : null;

  // Gate each section on evidence the player has used that loop.
  const showUnderworld = totalCrimeEarnings > 0 || dirtyMoney > 0 || infamy > 0 || hiredCrew.length > 0;
  const showLogistics  = totalFleet > 0 || totalTransportEarned > 0;
  const showWarfare    = totalTroops > 0 || totalBattles > 0 || heroCount > 0 || totalLooted > 0;
  const repInk: InkRole = reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad';

  const ipsNum = typeof ips() === 'number' ? ips() : (ips() as any).toNumber?.() ?? 0;

  const unlockedAchs = ACHIEVEMENT_DEFS.filter(d => unlocked.includes(d.id)).reverse();
  const displayAchs  = showAllAchs ? unlockedAchs : unlockedAchs.slice(0, 4);

  // Two DIFFERENT things, resolved by one shared helper so this screen and the
  // Dashboard HUD can't drift apart again (they used to disagree: an unnamed
  // empire read as "My Empire" on Home and "Guest Player" here).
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
      // `pushSave` REPORTS failure, it does not throw it — it swallows both the
      // Supabase error and any exception and returns false. Wrapping it in
      // try/catch and assuming success made the catch branch dead code, so a
      // save that never reached the server still told the player it was backed
      // up. Read the result. (SettingsScreen's force-push already did.)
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
      money: D(500), totalEarned: D(500), ownedProperties: {}, ownedSubBusinesses: {},
      purchasedUpgrades: [], unlockedAchievements: [], totalUpgradesDone: 0,
      marketEvent: null, prestigeMultiplier: 1, prestigeCount: 0, prestigeTokens: 0,
      purchasedPrestigeUpgrades: [],
      lastTickTime: Date.now(), pendingAchievement: null,
      loans: [], dailyStreak: 0, lastDailyBonus: 0, lastDailySpinAt: 0,
      claimedGoalIds: [], xp: 0, reputation: 50,
      // Army & warfare — a full reset wipes doctrines too, unlike prestige.
      troops: { infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0 },
      hospital: { infantry: 0, ranged: 0, raider: 0, guard: 0 },
      armyShieldBroken: false, armyIntroSeen: false,
      trainingQueue: [], activeHealing: [], activeMarch: null, spyMissions: [],
      intelDossiers: {}, battleReports: [], targetCooldowns: {},
      barracksLevel: 1, hospitalLevel: 1, activeBarracksUpgrade: null, activeHospitalUpgrade: null,
      militaryResearchLevels: {}, activeMilitaryResearch: null,
      supplies: 0, lastSupplyTick: Date.now(), lastArmyRaidCheck: Date.now(),
      totalBattlesWon: 0, totalBattlesLost: 0, totalLooted: 0, troopsLostTotal: 0,
      offlineArmyReport: null,
      // Heroes — a full reset wipes the collection too (see SettingsScreen's
      // handleResetProgress for the fuller explanation of this block).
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
      // Legal & Tax — see SettingsScreen's handleResetProgress for why every
      // one of these has to be here: without it, resetting after an audit (or
      // with low trust / high suspicion) left a "new" account still flagged.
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

  return (
    <>
      <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
        {/* "Save to Cloud" lives in this sheet; without a portal its result
            toast lands in the window underneath. See ui/Toast.tsx. */}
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

              {/* ══ ID CARD ═══════════════════════════════════════════════════ */}
              {/*
                A player card, not a stat row with a picture beside it. The
                banner takes the AVATAR'S OWN material, so choosing an identity
                re-skins the card instead of only swapping a 72px disc — which
                is the whole reason the picker has six of them. `flush` because
                the banner has to run edge-to-edge; Panel's face already clips
                to the radius, which is what lets the avatar hang over the seam.
              */}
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
                  {/* The band is its own material, so its label has to ink
                      against the band and not against the panel below it. */}
                  <SurfaceProvider material={avMat}>
                    <View style={s.bannerRow}>
                      {/* `paper` is a near-white glyph — correct on a purple or
                          blue band, invisible on the gold one. T3D already
                          flips its ink off the surface; the icon has to make
                          the same flip by hand. */}
                      <Icon3D name="crown" size={13} material={avMat.tone === 'light' ? 'steel' : 'paper'} flat />
                      <T3D variant="label" size={10} stroke={0} numberOfLines={1}>
                        {currentTitle.title}
                      </T3D>
                    </View>
                  </SurfaceProvider>
                </View>

                <View style={s.idBody}>
                  <View style={s.idTop}>
                    {/* No accessibilityRole: the "+" badge below is an IconBtn3D,
                        which always renders a real <button> on RN-Web, and a
                        <button> cannot nest another. Same rule as PropertyCard. */}
                    <Pressable onPress={openEdit} accessibilityLabel="Edit profile" style={s.avatarWrap}>
                      <AvatarCircle avatarId={avatarId} size={84} />
                      {/* Level rides ON the portrait, the way every character
                          screen this was modelled on does it — it was a 9px
                          label buried in the XP row, which is the one number a
                          player quotes about themselves. */}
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
                      {/* Account identity, shown under the empire name whenever
                          it adds information. `!!` is load-bearing on any string
                          guard here: React renders '' as a real TEXT NODE, which
                          inside a <View> is the "text node cannot be a child of
                          a <View>" error. `false` renders nothing; '' does not. */}
                      {!!playerName && playerName !== shownEmpireName && (
                        <Caption size={12} numberOfLines={1}>{playerName}</Caption>
                      )}
                      {!!playerBio && <Caption size={12} numberOfLines={2}>{playerBio}</Caption>}

                      <View style={s.badgeRow}>
                        <Chip label={av.label} glyph={av.glyph as GlyphName} material={av.material} />
                        {prestigeCount > 0 && (
                          <Chip label={`Prestige ${prestigeCount}`} glyph="sparkle" material="purple" />
                        )}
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
              {/*
                Three full-width buttons stacked cost ~180px at the top of a
                modal that already scrolls through ten sections, and gave equal
                weight to the one thing a guest should actually do. The primary
                account action keeps full width; the two secondary controls
                share a row.
              */}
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

                  {/*
                    Was `slate`. In this skin a grey button means "you cannot
                    press this" — but signing in/out is always available, so it
                    read as permanently disabled. Colour encodes availability,
                    never category: red for the consequential exit (it opens a
                    confirm dialog), steel for the benign ones.
                  */}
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
                  {/* Empire Name Field */}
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

                  {/* Bio Field */}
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

                  {/* 3x2 Character Identity Selector & Dossier */}
                  <AvatarPicker selected={draftAvatar} onSelect={setDraftAvatar} />

                  {/* Action Buttons */}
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

              {/* ══ CORE STATS ════════════════════════════════════════════════ */}
              <View style={s.grid}>
                <Cell glyph="money"    material="gold"  value={fmt(nw)}                                        label="Net Worth"  ink="money" />
                <Cell glyph="trending" material="green" value={fmtIPS(ipsNum)}                                 label="Per Sec"    ink="good" />
                <Cell glyph="sparkle"  material="gold"  value={String(dailyStreak)}                            label="Day Streak" ink="money" />
                <Cell glyph="clock"    material="blue"  value={playTimeMs > 0 ? fmtPlayTime(playTimeMs) : '—'} label="Play Time" />
              </View>

              {/* ══ EMPIRE OVERVIEW ═══════════════════════════════════════════ */}
              <T3D variant="heading" size={15} style={s.sectionHead}>Empire Overview</T3D>
              <View style={s.grid}>
                {/* The label used to append the distinct-type count, so an empty
                    empire rendered "0" above "PROPS · 0" — two different zeros
                    (total owned vs types owned) reading as one duplicated
                    number. Every other cell here has a plain noun label. */}
                <Cell glyph="property"  material="indigo" value={String(totalProps)}                    label="Properties" />
                <Cell glyph="trending"  material="green"  value={fmt(ipsNum * 3600)}                     label="Income / hr" ink="good" />
                <Cell glyph="star"      material="gold"   value={`${Math.round(reputation)}/100`}        label="Reputation"  ink={repInk} />
                <Cell glyph="portfolio" material="teal"   value={fmt(totalShares)}                       label="Stocks"      ink="money" />
                <Cell glyph="store"     material="orange" value={String(Object.keys(ownedSubs).length)}  label="Sub-Biz" />
                <Cell glyph="globe"     material="teal"   value={String(unlockedRegions.length)}         label="Regions" />
                <Cell glyph="user"      material="blue"   value={String(hiredAdvisors.length)}           label="Advisors" />
                <Cell glyph="research"  material="purple" value={String(completedResearch.length)}       label="Research" />
              </View>

              {/* ══ UNDERWORLD ════════════════════════════════════════════════ */}
              {showUnderworld && (
                <>
                  <T3D variant="heading" size={15} style={s.sectionHead}>Underworld</T3D>
                  <View style={s.grid}>
                    <Cell glyph="crime" material="purple" value={fmt(totalCrimeEarnings)} label="Crime Earned" ink="money" />
                    <Cell glyph="money" material="purple" value={fmt(dirtyMoney)}         label="Dirty Money"  ink="money" />
                    <Cell glyph="star"  material="red"    value={String(Math.round(infamy))} label="Infamy" />
                    <Cell glyph="user"  material="purple" value={String(hiredCrew.length)} label="Crew" />
                  </View>
                </>
              )}

              {/* ══ LOGISTICS ═════════════════════════════════════════════════ */}
              {showLogistics && (
                <>
                  <T3D variant="heading" size={15} style={s.sectionHead}>Logistics</T3D>
                  <View style={s.grid}>
                    <Cell glyph="empire"   material="blue"  value={String(totalFleet)}            label="Fleet Units" />
                    <Cell glyph="globe"    material="teal"  value={String(activeRoutes.length)}   label="Routes" />
                    <Cell glyph="trending" material="green" value={fmt(totalTransportEarned)}     label="Hauled" ink="good" />
                  </View>
                </>
              )}

              {/* ══ WARFARE ═══════════════════════════════════════════════════ */}
              {showWarfare && (
                <>
                  <T3D variant="heading" size={15} style={s.sectionHead}>Warfare</T3D>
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

              {/* ══ ACTIONS ═══════════════════════════════════════════════════ */}
              <T3D variant="heading" size={15} style={s.sectionHead}>Actions</T3D>

              <Btn3D material="steel" size="md" block fullWidth
                onPress={() => setDailyOpen(true)} contentStyle={s.blockBody}>
                <View style={s.rowGap}>
                  <Slot3D size={44} material={dailyReady ? 'gold' : 'dim'}
                    icon={<Icon3D name="sparkle" size={23} material={dailyReady ? 'gold' : 'dim'} />} />
                  <View style={s.shrink}>
                    <Value size={15} ink={dailyReady ? 'money' : 'primary'}>
                      {dailyReady ? 'Daily Bonus Ready' : 'Daily Bonus'}
                    </Value>
                    {/* `ink="primary"` on a `steel` face — same 1.6:1 defect
                        EmpireScreen's SectorCard documents at length. */}
                    <Caption size={12} ink="primary">{dailyStreak}-day streak · log in daily for rewards</Caption>
                  </View>
                  {dailyReady && <Chip label="Claim" material="gold" />}
                </View>
              </Btn3D>

              <Btn3D material="steel" size="md" block fullWidth
                disabled={!canPrestige}
                onPress={canPrestige ? () => setPrestigeOpen(true) : undefined}
                contentStyle={s.blockBody}>
                <View style={s.rowGap}>
                  <Slot3D size={44} material={canPrestige ? 'gold' : 'dim'}
                    icon={<Icon3D name="crown" size={23} material={canPrestige ? 'gold' : 'dim'} />} />
                  <View style={s.shrink}>
                    <Value size={15}>Prestige Reset</Value>
                    <Caption size={12} ink="primary" numberOfLines={2}>
                      {canPrestige
                        ? `Ready — resets for ${fmtMult(nextPrestigeMult)} permanent income`
                        : `Needs ${fmt(1_000_000_000)} lifetime · ${fmt(Math.max(0, 1_000_000_000 - totalEarned.toNumber()))} away`}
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
                    value={Math.min(totalEarned.toNumber(), 1_000_000_000) / 1_000_000_000}
                    material="gold" height={16} style={s.barTop}
                  />
                )}
              </Btn3D>

              {/* ══ WEALTH MILESTONES ═════════════════════════════════════════ */}
              <Panel flush title="Wealth Milestones" titleIcon={<Icon3D name="coins" size={20} material="gold" />}
                headerTone="gold" style={s.sectionHead}>
                {WEALTH_MILESTONES.map((m, i) => {
                  const reached  = totalEarned.gte(m.threshold);
                  const progress = Math.min(1, totalEarned.toNumber() / m.threshold);
                  return (
                    <Panel.Row key={m.label} first={i === 0}>
                      <View style={s.rowGap}>
                        {/* An unreached milestone is `slate`, not `dim` — the
                            row literally prints a progress bar underneath it,
                            so it is the definition of "in progress", and a
                            `dim` glyph inside a `dim` slot has almost no tonal
                            separation from its own container. */}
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
                      const isDark = useSkinThemeName() === 'dark';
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

              {/* ══ ACTIVE DEBT ═══════════════════════════════════════════════ */}
              {totalDebt > 0 && (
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
              )}

              {/* ══ LOANS ═════════════════════════════════════════════════════ */}
              <Panel flush title="Loans" titleIcon={<Icons.savings size={18} color="#FFFFFF" />}
                titleRight={<Caption size={11}>{loans.length}/5</Caption>} style={s.sectionHead}>
                {loans.length >= 5 && (
                  <Panel.Row first>
                    <View style={s.rowGap}>
                      <Icons.warning size={16} color={inkOnDark.bad} />
                      <Caption size={12} containerStyle={s.shrink} style={s.shrink}>
                        Loan limit reached (5/5). Repay existing loans to borrow more.
                      </Caption>
                    </View>
                  </Panel.Row>
                )}

                {LOAN_TIERS.map((tier, i) => {
                  const amount   = Math.floor(nw * tier.netWorthRatio);
                  const atCap    = loans.length >= 5;
                  const disabled = atCap || amount <= 0;
                  const totalDue = amount + Math.ceil(amount * tier.interestRate);
                  return (
                    <Panel.Row key={tier.id} first={i === 0 && loans.length < 5}
                      style={disabled ? s.dimRow : undefined}>
                      <View style={s.rowGap}>
                        <Slot3D size={36} material={materialForColor(tier.color, 'blue')}
                          icon={<Icons.savings size={17} color="#FFFFFF" />} />
                        <View style={s.shrink}>
                          <ValueSm size={14}>{tier.name}</ValueSm>
                          <Caption size={11} numberOfLines={2}>
                            Borrow {fmt(amount)} · repay {fmt(totalDue)} ({(tier.interestRate * 100).toFixed(0)}%)
                          </Caption>
                        </View>
                        <Btn3D
                          label={atCap ? 'At Cap' : amount <= 0 ? 'Need NW' : 'Borrow'}
                          material="blue" size="sm" disabled={disabled}
                          onPress={() => {
                            const ok = takeLoan(tier.id);
                            if (ok) toast.show({ variant: 'success', title: `${tier.name} approved`, subtitle: `${fmt(amount)} deposited` });
                            else    toast.show({ variant: 'error',   title: 'Loan declined',        subtitle: 'Check loan limit or net worth' });
                          }}
                        />
                      </View>
                    </Panel.Row>
                  );
                })}
              </Panel>

              {/* ══ SETTINGS & DATA ═══════════════════════════════════════════ */}
              <T3D variant="heading" size={15} style={s.sectionHead}>Settings & Data</T3D>
              <View style={s.rowGap}>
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

              <View style={s.bottomPad} />
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>

      <ConfirmDialog
        visible={signOutDialog}
        variant="warning"
        title="Sign Out?"
        description="Your progress is saved to the cloud. You can sign back in anytime."
        confirmLabel="Sign Out"
        onConfirm={() => { setSignOutDialog(false); onClose(); signOut(); }}
        onCancel={() => setSignOutDialog(false)}
      />
      {/* Lazily mounted — see the note in DashboardScreen. */}
      {prestigeOpen && <PrestigeModal     visible onClose={() => setPrestigeOpen(false)} />}
      {dailyOpen    && <DailyBonusModal   visible onClose={() => setDailyOpen(false)} />}
      {upgradeOpen  && <GuestUpgradeModal visible onClose={() => setUpgradeOpen(false)} />}
      <ConfirmDialog
        visible={confirmResetOpen}
        variant="danger"
        title="Reset All Progress"
        description="This wipes everything — money, properties, crew, research, fleet, crime stats, and all achievements. Cannot be undone."
        confirmLabel="Reset Everything"
        onConfirm={doReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
}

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
  // Hangs the portrait over the banner seam. The 8px of banner it still covers
  // is what stops the disc reading as a separate row below the band.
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
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  trophySlotWrap: {
    alignItems: 'center',
    position: 'relative',
  },
  trophyTierBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  trophyName: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '800',
    paddingHorizontal: 2,
  },
  trophyRewardPill: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  trophyHeadTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  mt4: {
    marginTop: 4,
  },

  // Chips
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3 },

  // Section headings
  sectionHead: { marginTop: 6 },
  sectionRow:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },

  // Edit form
  editPanelGlow: {
    borderWidth: 1.5,
    borderColor: 'rgba(255, 215, 113, 0.45)',
    shadowColor: '#F0A81F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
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
  // No `color` here on purpose — Input3D resolves it from the surface.
  input: {
    flex: 1,
    fontFamily: 'Fredoka_500Medium',
    fontSize: 14,
    padding: 0,
  },
  inputMultiline: { height: 50, textAlignVertical: 'top' },
  editActions:    { flexDirection: 'row', gap: 10, marginTop: 14 },

  // Picker
  pickerWrap: { gap: 8, marginTop: 6 },
  pickerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  pickerHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pickerCountPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  pickerCard: {
    width: '31.5%',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1.5,
    position: 'relative',
  },
  pickerCardInactive: {
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
    borderBottomWidth: 3,
    borderBottomColor: 'rgba(0, 0, 0, 0.4)',
  },
  pickerCardActive: {
    borderBottomWidth: 3.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  pickerActivePill: {
    position: 'absolute',
    top: 4,
    right: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 1,
    zIndex: 10,
  },
  pickerSlot: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  pickerTextCol: {
    alignItems: 'center',
    gap: 1,
  },
  dossierBody: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dossierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dossierTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 2,
  },
  dossierTag: {
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  dossierFlavor: {
    fontStyle: 'italic',
    lineHeight: 15,
    marginBottom: 6,
  },
  dossierPerkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  dossierPerkText: {
    fontFamily: 'Fredoka_600SemiBold',
    fontSize: 10,
  },

  bottomPad: { height: 24 },
});
