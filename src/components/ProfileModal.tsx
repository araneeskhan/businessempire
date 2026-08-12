import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Modal, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useGameStore, ACHIEVEMENT_DEFS, STOCK_CATALOG, LOAN_TIERS,
} from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { pushSave } from '../hooks/useCloudSync';
import { PrestigeModal } from './PrestigeModal';
import { DailyBonusModal } from './DailyBonusModal';
import { GuestUpgradeModal } from './GuestUpgradeModal';
import { ConfirmDialog, useToast } from './ui';
import {
  CanvasBackdrop, Header3D, Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Surface3D,
  Icon3D, T3D, Value, ValueSm, Caption, Label, Input3D,
  inkOnDark, materialForColor, resolveMaterial, useInk,
  type MaterialName, type InkRole, type GlyphName,
} from './ui3d';
import { useSkinTheme } from '../theme/skinTheme';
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
  return (
    <Surface3D
      material={av.material}
      radius={size / 2}
      depth={3}
      stroke={2}
      grow={false}
      contentStyle={[avc.content, { width: size, height: size }]}
    >
      {/* `paper` — light, so the glyph reads against whichever saturated
          material the identity wears. Painting it in the disc's OWN material
          would make it vanish into the face it sits on. */}
      <Icon3D name={av.glyph as GlyphName} size={Math.round(size * 0.46)} material="paper" />
    </Surface3D>
  );
}

const avc = StyleSheet.create({
  content: { alignItems: 'center', justifyContent: 'center' },
});

// ─────────────────────────────────────────────────────────────────────────────
// AVATAR PICKER
// ─────────────────────────────────────────────────────────────────────────────
function AvatarPicker({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const current = getAvatar(selected);
  return (
    <View style={s.pickerWrap}>
      <Label>Choose your identity</Label>
      <View style={s.pickerGrid}>
        {AVATAR_DEFS.map(av => {
          const active = selected === av.id;
          return (
            <Pressable
              key={av.id}
              onPress={() => onSelect(av.id)}
              style={s.pickerCell}
              accessibilityRole="button"
              accessibilityLabel={`${av.label} — ${av.title}`}
              accessibilityState={{ selected: active }}
            >
              {/*
                Unpicked slots were `dim`, which skin.ts defines as "locked /
                unaffordable" — so five of the six identities read as things
                the player had not earned yet, when all six are free and always
                have been. `slate` is the neutral the tab bars use for exactly
                this job: plainly pressable, plainly not the current choice.
                Selection is then carried by saturation + the ring, the same
                way it is everywhere else in the app.
              */}
              <Slot3D
                size={54}
                material={active ? av.material : 'slate'}
                selected={active}
                icon={<Icon3D name={av.glyph as GlyphName} size={26} material="paper" />}
              />
              <ValueSm size={10} align="center" ink={active ? 'primary' : 'muted'} numberOfLines={1}>
                {av.label}
              </ValueSm>
            </Pressable>
          );
        })}
      </View>

      {/*
        `title` and `flavor` have been authored for all six identities since the
        catalogue was written and were rendered nowhere — the picker showed six
        names and no reason to prefer any of them. One shared line under the
        grid costs no cell width and gives the choice its content back.
      */}
      <Well contentStyle={s.flavorWell}>
        <Icon3D name={current.glyph as GlyphName} size={20} material={current.material} flat />
        <View style={s.shrink}>
          <ValueSm size={12}>{current.title}</ValueSm>
          <Caption size={11}>{current.flavor}</Caption>
        </View>
      </Well>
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
  const level            = Math.floor(xp / 500) + 1;
  const xpPct            = (xp % 500) / 500;
  const xpToNext         = 500 - (xp % 500);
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

  const av = getAvatar(avatarId);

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
        <View style={[s.root, { backgroundColor: canvas.gradient[1] }]}>
          <CanvasBackdrop canvas={canvas} />

          <SafeAreaView style={s.safe} edges={['top']}>
            <Header3D
              title="Profile"
              eyebrow="Your Empire"
              actions={
                <IconBtn3D
                  icon={<T3D variant="button" size={16}>✕</T3D>}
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
              <Panel padding={16} elevation="lg">
                <View style={s.idTop}>
                  {/* No accessibilityRole: the "+" badge below is an IconBtn3D,
                      which always renders a real <button> on RN-Web, and a
                      <button> cannot nest another. Same rule as PropertyCard. */}
                  <Pressable onPress={openEdit} accessibilityLabel="Edit profile">
                    <AvatarCircle avatarId={avatarId} size={72} />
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
                      <Chip label={currentTitle.title} glyph="crown" material="gold" />
                    </View>
                  </View>
                </View>

                <View style={s.xpLabels}>
                  <Label size={9}>LV {level} · XP {xp % 500}</Label>
                  <Label size={9}>{xpToNext} to Lv {level + 1}</Label>
                </View>
                <Bar3D value={xpPct} material="gold" height={18} label={`${xp % 500} / 500`} />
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
                <Panel title="Edit Identity" titleIcon={<Icons.user size={18} color="#FFFFFF" />} padding={14}>
                  <Label>Empire Name</Label>
                  <Well contentStyle={s.inputWell} style={s.inputSpacing}>
                    <WellIcon icon="crown" />
                    <Input3D
                      style={s.input}
                      value={draftName}
                      onChangeText={setDraftName}
                      placeholder="Your empire's name"
                      maxLength={24}
                    />
                  </Well>

                  <Label>Bio</Label>
                  <Well contentStyle={[s.inputWell, s.inputWellTall]} style={s.inputSpacing}>
                    <WellIcon icon="user" style={s.inputIconTop} />
                    <Input3D
                      style={[s.input, s.inputMultiline]}
                      value={draftBio}
                      onChangeText={setDraftBio}
                      placeholder="Tell the streets who you are…"
                      multiline
                      maxLength={80}
                    />
                  </Well>

                  <AvatarPicker selected={draftAvatar} onSelect={setDraftAvatar} />

                  <View style={s.editActions}>
                    <Btn3D label="Cancel" material="slate" size="md" style={s.flex1}
                      onPress={() => setEditingProfile(false)} />
                    <Btn3D label="Save Identity" material="green" size="md" style={s.flex2}
                      haptic="success" onPress={saveEdit} />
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
                    <Caption size={12}>{dailyStreak}-day streak · log in daily for rewards</Caption>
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
                    <Caption size={12} numberOfLines={2}>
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

              {/* ══ SETTINGS & DATA ═══════════════════════════════════════════ */}
              <T3D variant="heading" size={15} style={s.sectionHead}>Settings & Data</T3D>
              <View style={s.rowGap}>
                {/* Was a "Coming soon" toast — a dead button sitting next to
                    two live ones, even though SettingsScreen has existed and
                    shipped all along (reachable from the Dashboard gear). */}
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

              {/* ══ WEALTH MILESTONES ═════════════════════════════════════════ */}
              <Panel flush title="Wealth Milestones" titleIcon={<Icon3D name="coins" size={20} material="gold" />}
                headerTone="gold" style={s.sectionHead}>
                {WEALTH_MILESTONES.map((m, i) => {
                  const reached  = totalEarned.gte(m.threshold);
                  const progress = Math.min(1, totalEarned.toNumber() / m.threshold);
                  return (
                    <Panel.Row key={m.label} first={i === 0}>
                      <View style={s.rowGap}>
                        <Slot3D size={36} material={reached ? 'gold' : 'dim'}
                          icon={<Icon3D name="coins" size={19} material={reached ? 'gold' : 'dim'} />} />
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
                    <T3D variant="heading" size={15} containerStyle={s.shrink}>Trophies</T3D>
                    <Caption size={12}>{unlocked.length}/{ACHIEVEMENT_DEFS.length}</Caption>
                  </View>

                  <View style={s.grid}>
                    {displayAchs.map(def => (
                      <Well key={def.id} style={s.cellWrap} contentStyle={s.trophyCell}>
                        <Slot3D size={40} material="gold" icon={<Icon3D name="trophy" size={21} material="gold" />} />
                        <ValueSm size={11} align="center" numberOfLines={2}>{def.name}</ValueSm>
                        <ValueSm size={12} ink="money">+{fmt(def.reward)}</ValueSm>
                      </Well>
                    ))}
                  </View>

                  {unlockedAchs.length > 4 && (
                    <Btn3D
                      label={showAllAchs ? 'Show Less' : `View All ${unlockedAchs.length}`}
                      material="slate" size="sm" fullWidth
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
  idTop:     { flexDirection: 'row', alignItems: 'center', gap: 14 },
  idInfo:    { flex: 1, minWidth: 0, gap: 3 },
  editBadge: { position: 'absolute', bottom: -4, right: -6 },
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

  // Chips
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3 },

  // Section headings
  sectionHead: { marginTop: 6 },
  sectionRow:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },

  // Edit form
  inputSpacing:  { marginTop: 6, marginBottom: 10 },
  inputWell:     { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  inputWellTall: { alignItems: 'flex-start', paddingTop: 12 },
  inputIconTop:  { marginTop: 3 },
  // No `color` here on purpose — Input3D resolves it from the surface.
  input: {
    flex: 1,
    fontFamily: 'Fredoka_500Medium',
    fontSize: 14,
    padding: 0,
  },
  inputMultiline: { height: 58, textAlignVertical: 'top' },
  editActions:    { flexDirection: 'row', gap: 10, marginTop: 14 },

  // Picker
  pickerWrap: { gap: 10, marginTop: 4 },
  pickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pickerCell: { alignItems: 'center', gap: 5, width: 58 },
  flavorWell: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },

  bottomPad: { height: 24 },
});
