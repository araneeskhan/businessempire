import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, TextInput, Modal } from 'react-native';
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
  T3D, Value, ValueSm, Caption, Label,
  inkOnDark, materialForColor, resolveMaterial,
  type MaterialName, type InkRole,
} from './ui3d';
import { useSkinTheme } from '../theme/skinTheme';
import { Icons, type IconName } from '../theme/icons';
import { fmt, fmtIPS, fmtMult } from '../theme/tokens';
import { AVATAR_DEFS, getAvatar } from '../data/avatars';
import { D } from '../lib/num';

interface Props { visible: boolean; onClose: () => void; }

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

/** Each avatar carries its own identity colour — map it to a material once. */
function avatarMaterial(avatarId: string): MaterialName {
  return materialForColor(getAvatar(avatarId).color, 'blue');
}

// ─────────────────────────────────────────────────────────────────────────────
// AVATAR CIRCLE — exported; DashboardScreen renders it in the HUD
// ─────────────────────────────────────────────────────────────────────────────
export function AvatarCircle({ avatarId, size = 72 }: { avatarId: string; size?: number }) {
  const av = getAvatar(avatarId);
  const Ic = Icons[av.icon];
  return (
    <Surface3D
      material={avatarMaterial(avatarId)}
      radius={size / 2}
      depth={3}
      stroke={2}
      contentStyle={[avc.content, { width: size, height: size }]}
    >
      <Ic size={Math.round(size * 0.46)} color="#FFFFFF" />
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
  return (
    <View style={s.pickerWrap}>
      <Label>Choose your identity</Label>
      <View style={s.pickerGrid}>
        {AVATAR_DEFS.map(av => {
          const active = selected === av.id;
          const Ic = Icons[av.icon];
          return (
            <Pressable key={av.id} onPress={() => onSelect(av.id)} style={s.pickerCell}>
              <Slot3D
                size={54}
                material={active ? avatarMaterial(av.id) : 'dim'}
                selected={active}
                icon={<Ic size={24} color="#FFFFFF" />}
              />
              <ValueSm size={10} align="center" ink={active ? 'primary' : 'muted'} numberOfLines={1}>
                {av.label}
              </ValueSm>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SHARED CELLS
// ─────────────────────────────────────────────────────────────────────────────
function Cell({ icon, value, label, ink = 'primary' }: {
  icon: IconName; value: string; label: string; ink?: InkRole;
}) {
  const Ic = Icons[icon];
  return (
    <Well style={s.cellWrap} contentStyle={s.cell}>
      <Ic size={18} color={inkOnDark.soft} />
      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label size={9} align="center" numberOfLines={1}>{label}</Label>
    </Well>
  );
}

function Chip({ label, icon, material }: { label: string; icon?: IconName; material: MaterialName }) {
  const m = resolveMaterial(material);
  const Ic = icon ? Icons[icon] : null;
  return (
    <Surface3D material={m} radius={9} depth={2} stroke={1.5} contentStyle={s.chip}>
      {Ic && <Ic size={11} color="#FFFFFF" />}
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN MODAL
// ─────────────────────────────────────────────────────────────────────────────
export function ProfileModal({ visible, onClose }: Props) {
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
  const ownedTypes  = Object.values(ownedProperties).filter(p => p.count > 0).length;
  const totalShares = Object.values(stockHoldings).reduce((sum, n) => sum + n, 0);
  const playTimeMs  = gameStartTime > 0 ? Date.now() - gameStartTime : 0;
  const repInk: InkRole = reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad';

  const ipsNum = typeof ips() === 'number' ? ips() : (ips() as any).toNumber?.() ?? 0;

  const unlockedAchs = ACHIEVEMENT_DEFS.filter(d => unlocked.includes(d.id)).reverse();
  const displayAchs  = showAllAchs ? unlockedAchs : unlockedAchs.slice(0, 4);

  const playerName = user
    ? (user.user_metadata?.username || user.email?.split('@')[0])
    : (empireNamee || 'Guest Player');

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
      await pushSave(user.id);
      toast.show({ variant: 'success', title: 'Saved to cloud', subtitle: 'Your progress is backed up' });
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
      loans: [], dailyStreak: 0, lastDailyBonus: 0,
      claimedGoalIds: [], xp: 0, reputation: 50,
      stockPrices: Object.fromEntries(
        STOCK_CATALOG.map(st => [st.id, { price: st.basePrice, history: Array(20).fill(st.basePrice) }])
      ),
      stockHoldings: {}, stockAvgCost: {}, totalStockProfit: 0,
      enterprises: [], activeContracts: [], completedContractIds: [],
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
                    <Value size={18} numberOfLines={1}>{empireNamee || playerName}</Value>
                    {empireNamee && empireNamee !== playerName && (
                      <Caption size={12} numberOfLines={1}>{playerName}</Caption>
                    )}
                    {!!playerBio && <Caption size={12} numberOfLines={2}>{playerBio}</Caption>}

                    <View style={s.badgeRow}>
                      <Chip label={av.label} icon={av.icon} material={avatarMaterial(avatarId)} />
                      <Chip label={currentTitle.title} icon="crown" material="gold" />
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
              <View style={s.actionCol}>
                <Btn3D label="Edit Profile" material="blue" size="md" fullWidth
                  icon={<Icons.user size={16} color="#FFFFFF" />} onPress={openEdit} />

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

                <Btn3D
                  label={user ? 'Sign Out' : isGuest ? 'Sign In' : 'Close'}
                  material="slate" size="md" fullWidth
                  icon={<Icons.logout size={16} color="#FFFFFF" />}
                  onPress={() => {
                    if (user) setSignOutDialog(true);
                    else if (isGuest) signOut();
                    else onClose();
                  }}
                />
              </View>

              {/* ══ EDIT IDENTITY ═════════════════════════════════════════════ */}
              {editingProfile && (
                <Panel title="Edit Identity" titleIcon={<Icons.user size={18} color="#FFFFFF" />} padding={14}>
                  <Label>Empire Name</Label>
                  <Well contentStyle={s.inputWell} style={s.inputSpacing}>
                    <Icons.crown size={14} color={inkOnDark.muted} />
                    <TextInput
                      style={s.input}
                      value={draftName}
                      onChangeText={setDraftName}
                      placeholder="Your empire's name"
                      placeholderTextColor={inkOnDark.muted}
                      maxLength={24}
                    />
                  </Well>

                  <Label>Bio</Label>
                  <Well contentStyle={[s.inputWell, s.inputWellTall]} style={s.inputSpacing}>
                    <Icons.user size={14} color={inkOnDark.muted} style={s.inputIconTop} />
                    <TextInput
                      style={[s.input, s.inputMultiline]}
                      value={draftBio}
                      onChangeText={setDraftBio}
                      placeholder="Tell the streets who you are…"
                      placeholderTextColor={inkOnDark.muted}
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
                <Cell icon="money"    value={fmt(nw)}                                        label="Net Worth"  ink="money" />
                <Cell icon="income"   value={fmtIPS(ipsNum)}                                 label="Per Sec"    ink="good" />
                <Cell icon="sparkles" value={String(dailyStreak)}                            label="Day Streak" ink="money" />
                <Cell icon="clock"    value={playTimeMs > 0 ? fmtPlayTime(playTimeMs) : '—'} label="Play Time" />
              </View>

              {/* ══ EMPIRE OVERVIEW ═══════════════════════════════════════════ */}
              <T3D variant="heading" size={15} style={s.sectionHead}>Empire Overview</T3D>
              <View style={s.grid}>
                <Cell icon="property" value={String(totalProps)}                    label={`Props · ${ownedTypes}`} />
                <Cell icon="income"   value={fmt(ipsNum * 3600)}                     label="Income / hr" ink="good" />
                <Cell icon="star"     value={`${Math.round(reputation)}/100`}        label="Reputation"  ink={repInk} />
                <Cell icon="chart"    value={fmt(totalShares)}                       label="Stocks"      ink="money" />
                <Cell icon="store"    value={String(Object.keys(ownedSubs).length)}  label="Sub-Biz" />
                <Cell icon="globe"    value={String(unlockedRegions.length)}         label="Regions" />
                <Cell icon="manager"  value={String(hiredAdvisors.length)}           label="Advisors" />
                <Cell icon="research" value={String(completedResearch.length)}       label="Research" />
              </View>

              {/* ══ ACTIONS ═══════════════════════════════════════════════════ */}
              <T3D variant="heading" size={15} style={s.sectionHead}>Actions</T3D>

              <Btn3D material="steel" size="md" block fullWidth
                onPress={() => setDailyOpen(true)} contentStyle={s.blockBody}>
                <View style={s.rowGap}>
                  <Slot3D size={44} material={dailyReady ? 'gold' : 'dim'}
                    icon={<Icons.sparkles size={21} color="#FFFFFF" />} />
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
                    icon={<Icons.crown size={21} color="#FFFFFF" />} />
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
                <Btn3D label="Settings" material="blue" size="sm" style={s.flex1}
                  onPress={() => toast.show({ variant: 'info', title: 'Settings', subtitle: 'Coming soon' })} />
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
              <Panel flush title="Wealth Milestones" titleIcon={<Icons.coins size={18} color="#FFFFFF" />}
                headerTone="gold" style={s.sectionHead}>
                {WEALTH_MILESTONES.map((m, i) => {
                  const reached  = totalEarned.gte(m.threshold);
                  const progress = Math.min(1, totalEarned.toNumber() / m.threshold);
                  return (
                    <Panel.Row key={m.label} first={i === 0}>
                      <View style={s.rowGap}>
                        <Slot3D size={36} material={reached ? 'gold' : 'dim'}
                          icon={<Icons.coins size={17} color="#FFFFFF" />} />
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
                        <Slot3D size={40} material="gold" icon={<Icons.trophy size={19} color="#FFFFFF" />} />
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
                <Panel flush title="Active Debt" titleIcon={<Icons.warning size={18} color="#FFFFFF" />}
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
  input: {
    flex: 1,
    color: '#FFFFFF',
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

  bottomPad: { height: 24 },
});
