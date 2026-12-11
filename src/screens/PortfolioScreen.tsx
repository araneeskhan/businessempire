import { getPlayerLevel, getPropertyBaseNetPerSecond } from '../data/properties';
import { StatStrip, statCellStyle } from '../components/ui/StatStrip';
import { OperatingMetrics } from '../components/OperatingMetrics';
import { useGuidedView } from '../hooks/useGuidedView';
import { AdvancedOptions } from '../components/AdvancedOptions';
import { ProgressiveTabs } from '../components/ProgressiveTabs';
import { VenueCapitalRecord } from '../components/world/VenuePanel';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { View, StyleSheet, ScrollView, ActivityIndicator, Animated, Pressable } from 'react-native';
import { DistrictScreen, DistrictStats } from '../components/town/DistrictScreen';
import {PortfolioDistrict} from '../components/districts/ExecutiveDistricts';
import {useFacilityBack,useFacilityRoute} from '../components/districts/FacilityDistrict';
import {useDirectEntryBack} from '../hooks/useDirectEntryBack';
import {
  useGameStore, PROPERTY_CATALOG, ACHIEVEMENT_DEFS,
  SYNERGIES, STOCK_CATALOG, RIVAL_CATALOG, getRivalNW,
} from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { usePlayerName } from '../hooks/usePlayerProfile';
import { currentPlayerName } from '../store/playerProfileStore';
import { fetchLeaderboard, fetchMyRank, type LeaderboardRow } from '../hooks/useCloudSync';
import {
  ALL_GOALS, formatGoalAmount, getActiveGoals, getGuidedGoals, getClaimableGoals, getGoalProgress,
  getSystemGoals, getCurrentChapter, GOAL_CHAPTERS, GOAL_SYSTEMS, type GoalDef, type GoalSystem,
} from '../data/goals';
import { activeChallengeFor, getChallengeProgress, type ChallengeSnapshot, type ChallengeType } from '../data/challenges';
import { goalProgressState } from '../store/goalSelector';
import { challengeSnapshot } from '../store/slices/dailyChallengesSlice';
import { DailyBonusModal } from '../components/DailyBonusModal';
import { requestFocus, useFocusSection } from '../lib/navFocus';
import { ClockActivityProvider, useScreenNow } from '../context/ClockContext';
import { useBannerPlacement } from '../hooks/useBannerPlacement';
import { LedgerTab } from '../components/LedgerTab';
import { StrategyPlanner } from '../components/StrategyPlanner';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import { useToast } from '../components/ui';
import { TIER_GLYPH } from '../components/glyphs';
import { ChronicleTab } from '../components/ChronicleTab';
import {
  Tabs3D, Panel, Well, Btn3D, Bar3D, Slot3D,
  Icon3D, glyphOn, AvatarCircle,
  T3D, Title, Value, ValueSm, BodyBold, Caption, Label,
  type MaterialName, type InkRole, type GlyphName,
} from '../components/ui3d';
import { resolveAvatarId } from '../data/avatars';
import { Icons } from '../theme/icons';
import { fmt, fmtIPS, fmtMult } from '../theme/tokens';
import { ActionCue } from '../components/ActionCue';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";
import { toNumberSafe } from '../lib/num';



/** The screen's identity colour, as a material. */
const ACCENT: MaterialName = 'teal';

// ── Types ────────────────────────────────────────────────────────────────────
type Tab = 'goals' | 'challenges' | 'stats' | 'ledger' | 'strategy' | 'rivals' | 'achievements' | 'chronicle';

/** Which `NotifFocus` values name a tab on THIS screen. See useFocusSection. */
const PORTFOLIO_FOCUS = new Set<string>(['goals', 'challenges', 'stats', 'ledger', 'strategy', 'rivals', 'chronicle']);

const DIFF_MATERIAL: Record<string, MaterialName> = {
  easy: 'blue',
  medium: 'gold',
  hard: 'red',
  epic: 'purple',
};

/**
 * The mark a goal wears — its `targetType`, exhaustive over the union so a new
 * metric is a compile error rather than a silent fallback.
 *
 * ⚠️ This is the "carry the CATEGORY, never the item" rule applied to the longest
 * catalogue on the screen. The thirty goals each shipped their own emoji, drawn
 * through `EmojiIcon` → `createImageGameIcon`, which fits its PNG at 2.4× the
 * requested size inside an unclipped box and ignores `color` — so a 22px request
 * painted a 53px bitmap out of a 44px `Slot3D` in the file's own palette. Half of
 * them (♾️ 🌊 🛸 🏗️ 🏰) had no mapping at all and collapsed onto one generic
 * fallback, so the list drew the same picture several rows running.
 *
 * The metric is also the more useful fact: eight cash goals differ only in the
 * number already printed beside them, while the metric says which screen to go
 * and play.
 */
const GOAL_GLYPH: Record<GoalDef['targetType'], GlyphName> = {
  totalEarned:        'money',
  ips:                'trending',
  propertyCount:      'property',
  subCount:           'store',
  upgradeCount:       'upgrade',
  netWorth:           'ledger',
  stockProfit:        'coins',
  stockValue:         'portfolio',
  contractsCompleted: 'contract',
  fleetCount:         'wheel',
  routeCount:         'pin',
  troopCount:         'helmet',
  battlesWon:         'army',
  wildTiles:          'globe',
  crimeEarnings:      'mask',
  infamy:             'crime',
  territoryCount:     'globe',
  vaultBalance:       'locked',
  researchCount:      'research',
  prestigeCount:      'crown',
};

/** Same rule as `GOAL_GLYPH`, keyed on the challenge's `type`. */
const CHALLENGE_GLYPH: Record<ChallengeType, GlyphName> = {
  earn_cash:        'money',
  buy_properties:   'property',
  reach_ips:        'trending',
  complete_contract:'contract',
  buy_stocks:       'coins',
  upgrade_property: 'upgrade',
  collect_daily:    'gift',
  reach_networth:   'ledger',
};

const DIFF_INK: Record<string, InkRole> = {
  easy: 'soft',
  medium: 'warn',
  hard: 'bad',
  epic: 'money',
};

// ── Shared challenge progress (single source of truth) ──────────────────────
function getChallengeSnapshotFromStore(): ChallengeSnapshot {
  return challengeSnapshot(useGameStore.getState());
}

function computePortfolioBadges(
  claimedGoalIds: string[],
  dailyChallenges: { id: string; type: string; target: number }[],
  activeChallenges: { defId: string; startValue: number }[],
  completedChallengeIds: string[],
): Partial<Record<Tab, number>> {
  const progState = goalProgressState(useGameStore.getState());
  const goalsBadge = getClaimableGoals(claimedGoalIds, progState).length;

  const snap = getChallengeSnapshotFromStore();
  let challengesBadge = 0;
  for (let i = 0; i < dailyChallenges.length; i++) {
    const def = dailyChallenges[i];
    if (completedChallengeIds.includes(def.id)) continue;
    if (getChallengeProgress(def, activeChallengeFor(def.id, activeChallenges), snap) >= def.target) challengesBadge++;
  }

  return {
    goals: goalsBadge > 0 ? goalsBadge : undefined,
    challenges: challengesBadge > 0 ? challengesBadge : undefined,
  };
}

function usePortfolioBadges(): Partial<Record<Tab, number>> {
  const claimedGoalIds        = useGameStore(s => s.claimedGoalIds);
  const dailyChallenges       = useGameStore(s => s.dailyChallenges);
  const activeChallenges      = useGameStore(s => s.activeChallenges);
  const completedChallengeIds = useGameStore(s => s.completedChallengeIds);

  const [badges, setBadges] = useState<Partial<Record<Tab, number>>>(() =>
    computePortfolioBadges(claimedGoalIds, dailyChallenges, activeChallenges, completedChallengeIds)
  );

  useEffect(() => {
    const update = () => {
      const next = computePortfolioBadges(claimedGoalIds, dailyChallenges, activeChallenges, completedChallengeIds);
      setBadges(prev => {
        if (prev.goals === next.goals && prev.challenges === next.challenges) return prev;
        return next;
      });
    };
    update();
    const timer = setInterval(update, 5000);
    return () => clearInterval(timer);
  }, [claimedGoalIds, dailyChallenges, activeChallenges, completedChallengeIds]);

  return badges;
}

// ─────────────────────────────────────────────────────────────────────────────
// SHARED PRESENTATION
// ─────────────────────────────────────────────────────────────────────────────

/** Which material an icon wears so it agrees with the number under it. */
const INK_MATERIAL: Record<InkRole, MaterialName> = {
  primary: 'slate',
  soft:    'slate',
  muted:   'slate',
  good:    'green',
  bad:     'red',
  warn:    'orange',
  money:   'gold',
  ambient: 'slate',
};

/**
 * ⚠️ `Icon3D`, not `theme/icons.ts` — these tiles are a ROW that gets compared.
 *
 * Two defects came out of one line (`<Ic size={18} color={inkOnDark.soft} />`):
 *
 * 1. `inkOnDark.soft` (#BBD0EA) is hard-coded DARK-theme ink. The Well under it
 *    is `paperWell` in the shipping light theme, so the Active and Completed
 *    marks were pale blue on near-white — visible as ghosts, not icons.
 * 2. `Icons.trophy` is a `createImageGameIcon` BITMAP, so it ignored the tint
 *    entirely *and* fitted itself with `resizeMode: contain` at its own aspect
 *    ratio. Beside two 18px vectors it rendered gold and roughly double-height,
 *    overlapping the value printed beneath it. This is the exact failure the
 *    nav-icon note in CLAUDE.md documents, in a three-tile row.
 *
 * `Icon3D` derives its whole palette from a Material, so the mark now agrees
 * with its own number's ink and is the same size as its neighbours by
 * construction.
 *
 * A recessed KPI cell. Used in every tab's stat strip.
 */
function Cell({
  icon, value, label, ink = 'primary',
}: { icon?: GlyphName; value: string; label: string; ink?: InkRole }) {
  return (
    <View style={statCellStyle}>
      {icon && <Icon3D name={icon} size={18} material={INK_MATERIAL[ink]} />}
      <Value localize size={16} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label localize size={9} align="center" numberOfLines={1}>{label}</Label>
    </View>
  );
}

/** Small outlined status chip — difficulty, lock state, timers. */
function Chip({ label, ink = 'soft' }: { label: string; ink?: InkRole }) {
  return (
    <Well radius={8} style={s.chipWrap} contentStyle={s.chip}>
      <T3D localize variant="label" size={9} ink={ink}>{label}</T3D>
    </Well>
  );
}

/** Key/value row for the stat lists. */
function StatRow({ label, value, ink = 'primary', first }: {
  label: string; value: string; ink?: InkRole; first?: boolean;
}) {
  return (
    <Panel.Row first={first}>
      <View style={s.rowBetween}>
        <Caption localize size={13}>{label}</Caption>
        <ValueSm localize size={14} ink={ink}>{value}</ValueSm>
      </View>
    </Panel.Row>
  );
}

/** Pulsing claim CTA — the pulse is the only cue that a reward is waiting. */
function ClaimButton({ onPress }: { onPress: () => void }) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.03, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1,    duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View style={{ transform: [{ scale: pulse }] }}>
      <Btn3D
        label="Claim Reward"
        material="green"
        size="md"
        fullWidth
        glow
        haptic="success"
        onPress={onPress}
      />
    </Animated.View>
  );
}

/**
 * One row per game system, each showing its nearest unclaimed goal.
 *
 * Compact on purpose — it sits above the three featured goals and is a map of
 * "what does each part of the game want from me", not a third goal list.
 */
const SystemGoalStrip = React.memo(function SystemGoalStrip({
  claimed, progState,
}: { claimed: string[]; progState: ReturnType<typeof goalProgressState> }) {
  const rows = getSystemGoals(claimed, progState);
  if (rows.length === 0) return null;

  return (
    <Panel title="Every system" headerTone={ACCENT} flush>
      {rows.map(({ system, goal }, i) => {
        const cur = getGoalProgress(goal, progState);
        const pct = Math.min(1, cur / goal.targetValue);
        const done = cur >= goal.targetValue;
        return (
          <Panel.Row key={system.id} first={i === 0}>
            <View style={s.sysRow}>
              <Icon3D
                name={system.glyph as GlyphName}
                size={24}
                material={done ? 'green' : DIFF_MATERIAL[goal.difficulty]}
                flat
              />
              <View style={s.shrink}>
                <View style={s.rowBetween}>
                  <Label size={9}>{system.label.toUpperCase()}</Label>
                  <ValueSm localize size={11} ink={done ? 'good' : 'soft'}>
                    {done ? 'Ready' : `${Math.round(pct * 100)}%`}
                  </ValueSm>
                </View>
                <Caption localize size={11} numberOfLines={1}>{goal.description}</Caption>
                <Bar3D
                  value={pct}
                  material={done ? 'green' : DIFF_MATERIAL[goal.difficulty]}
                  height={8}
                  style={s.sysBar}
                />
              </View>
            </View>
          </Panel.Row>
        );
      })}
    </Panel>
  );
});

// ── Portfolio hero strip ─────────────────────────────────────────────────────
const PortfolioHero = React.memo(function PortfolioHero() {
  const netWorth        = useGameStore(s => s.netWorth);
  const incomePerSecond = useGameStore(s => s.incomePerSecond);
  const claimedGoalIds  = useGameStore(s => s.claimedGoalIds);
  const unlockedAchs    = useGameStore(s => s.unlockedAchievements);

  const nw  = netWorth();
  const ips = toNumberSafe(incomePerSecond());

  return (
    <View style={s.heroWrap}>
      <DistrictStats items={[{value:fmt(nw),label:'Net Worth'},{value:fmtIPS(ips),label:'Per Sec',ink:'good'},
        {value:String(claimedGoalIds.length),label:'Goals',ink:'money'},{value:String(unlockedAchs.length),label:'Trophies',ink:'money'}]} />
    </View>
  );
});

// ── Portfolio Tabs Bar ────────────────────────────────────────────────────────
const PortfolioTabsBar = React.memo(function PortfolioTabsBar({
  active,
  onChange,
  tabsRef,
  badges,
}: {
  active: Tab;
  onChange: (tab: Tab) => void;
  tabsRef: React.RefObject<View | null>;
  badges: Partial<Record<Tab, number>>;
}) {
  const heat        = useGameStore(st => st.heat);
  const wantedLevel = useGameStore(st => st.wantedLevel);
  const auditActive = useGameStore(st => st.auditActive);
  const legalRisk = useGameStore(st => !!st.activeLegalCase || st.legalDebt > 0);
  const ledgerBadge = (heat >= 66 || wantedLevel >= 4 || auditActive || legalRisk) ? 1 : undefined;

  const tabItems = useMemo(() => [
    { key: 'goals',        label: 'Goals',    glyph: 'target'   as const, badge: badges.goals },
    { key: 'challenges',   label: 'Daily',    glyph: 'clock'    as const, badge: badges.challenges },
    { key: 'stats',        label: 'Stats',    glyph: 'trending' as const },
    { key: 'ledger',       label: 'Ledger',   glyph: 'ledger'   as const, badge: ledgerBadge },
    { key: 'strategy',     label: 'Strategy', glyph: 'trending' as const },
    { key: 'rivals',       label: 'Rivals',   glyph: 'crown'    as const },
    { key: 'chronicle',    label: 'Chronicle', glyph: 'globe'     as const },
    { key: 'achievements', label: 'Trophies', glyph: 'trophy'   as const },
  ], [badges.goals, badges.challenges, ledgerBadge]);

  return (
    <View style={s.tabsWrap} ref={tabsRef}>
      <ProgressiveTabs primary={['goals', 'challenges', 'stats']}
        tabs={tabItems}
        active={active}
        onChange={k => onChange(k as Tab)}
        material={ACCENT}
      />
    </View>
  );
});

// ── Root screen ──────────────────────────────────────────────────────────────
type ChallengeDestination = 'properties' | 'stocks' | 'contracts';
export default function PortfolioScreen({ navigation, route }: {
  navigation?: { navigate: (name: string, params?: object) => void };
  route?: { params?: { townEntry?: string } };
} = {}) {
  const openChallengeBusiness = useCallback((focus: ChallengeDestination) => {
    if (!navigation) return;
    requestFocus({ tab: 'Empire', focus });
    navigation.navigate('Empire', { challengeEntry: focus, challengeFromTown: route?.params?.townEntry === 'challenges' });
  }, [navigation, route?.params?.townEntry]);
  const step=useGameStore(s=>s.tutorialStep);
  const [districtOpen,setDistrictOpen]=useState(false);
  const immersive=districtOpen;
  useFacilityRoute(immersive);
  const exitSection=useDirectEntryBack();
  useFacilityBack(!districtOpen,exitSection);
  const { guided } = useGuidedView();
  const [active, setActive] = useState<Tab>('goals');
  useBannerPlacement(immersive?null:active === 'goals' ? 'portfolioGoals' : active === 'stats' ? 'portfolioStats'
    : active === 'ledger' ? 'portfolioLedger' : active === 'achievements' ? 'portfolioAchievements' : null);
  const [visitedTabs, setVisitedTabs] = useState<Set<Tab>>(() => new Set<Tab>(['goals']));
  const badges = usePortfolioBadges();

  const handleTabChange = useCallback((tab: Tab) => {
    setDistrictOpen(false);
    setActive(tab);
    setVisitedTabs(prev => (prev.has(tab) ? prev : new Set(prev).add(tab)));
  }, []);

  // "2 goals ready to claim" from the bell lands on Goals, not on whichever
  // tab was last open. Guarded rather than cast — `NotifFocus` spans every tab.
  useFocusSection('Portfolio', f => {
    if (PORTFOLIO_FOCUS.has(f)) {
      handleTabChange(f as Tab);
    }
  }, () => setDistrictOpen(false));

  // New-player tour step 6 — spotlights this whole sub-tab row.
  const tabsRef = useRef<View>(null);
  useRegisterCoachmark(!immersive && step===6 ? 'portfolio-highlight' : null, tabsRef);

  if(immersive)return <PortfolioDistrict badges={badges} onEnter={id=>{if(PORTFOLIO_FOCUS.has(id)||id==='achievements')handleTabChange(id as Tab);}} onList={()=>setDistrictOpen(false)}/>;
  return (
    <DistrictScreen district="Portfolio" eyebrow="Goals & rewards" title="Quests">

      <PortfolioHero />

      {active === 'goals' && (!guided || badges.challenges) && <View style={s.cueWrap}>
        <ActionCue
          eyebrow="NEXT MOVE"
          title={badges.challenges ? `${badges.challenges} daily reward${badges.challenges === 1 ? '' : 's'} ready`
            : 'Plan your next investment'}
          detail={badges.challenges ? 'Collect today\'s progress before the rotation.'
            : 'Compare purchase payback under different market conditions.'}
          action={badges.challenges ? 'Open Daily' : 'Open Strategy'}
          glyph={badges.challenges ? 'clock' : 'trending'}
          material={badges.challenges ? 'gold' : 'teal'}
          onPress={() => handleTabChange(badges.challenges ? 'challenges' : 'strategy')}
        />
      </View>}

      <PortfolioTabsBar active={active} onChange={handleTabChange} tabsRef={tabsRef} badges={badges} />

      <View style={[s.tabPane, active !== 'goals' && s.hidden]}>
        <ClockActivityProvider active={active === 'goals'}>
          {visitedTabs.has('goals') && <GoalsTab active={active === 'goals'} />}
        </ClockActivityProvider>
      </View>
      <View style={[s.tabPane, active !== 'challenges' && s.hidden]}>
        <ClockActivityProvider active={active === 'challenges'}>
          {visitedTabs.has('challenges') && <ChallengesTab active={active === 'challenges'} onOpenBusiness={openChallengeBusiness} />}
        </ClockActivityProvider>
      </View>
      <View style={[s.tabPane, active !== 'stats' && s.hidden]}>
        <ClockActivityProvider active={active === 'stats'}>
          {visitedTabs.has('stats') && <StatsTab active={active === 'stats'} />}
        </ClockActivityProvider>
      </View>
      <View style={[s.tabPane, active !== 'ledger' && s.hidden]}>
        <ClockActivityProvider active={active === 'ledger'}>
          {visitedTabs.has('ledger') && <LedgerTab />}
        </ClockActivityProvider>
      </View>
      <View style={[s.tabPane, active !== 'strategy' && s.hidden]}>
        {active === 'strategy' && <StrategyPlanner />}
      </View>
      <View style={[s.tabPane, active !== 'rivals' && s.hidden]}>
        <ClockActivityProvider active={active === 'rivals'}>
          {visitedTabs.has('rivals') && <RivalsTab active={active === 'rivals'} />}
        </ClockActivityProvider>
      </View>
      <View style={[s.tabPane, active !== 'chronicle' && s.hidden]}>
        <ClockActivityProvider active={active === 'chronicle'}>
          {visitedTabs.has('chronicle') && <ChronicleTab />}
        </ClockActivityProvider>
      </View>
      <View style={[s.tabPane, active !== 'achievements' && s.hidden]}>
        <ClockActivityProvider active={active === 'achievements'}>
          {visitedTabs.has('achievements') && <AchievementsTab active={active === 'achievements'} />}
        </ClockActivityProvider>
      </View>
    </DistrictScreen>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// GOALS TAB
// ────────────────────────────────────────────────────────────────────────────
/** One goal card. Shared by the ready-to-claim list and the rotation. */
const GoalCard = React.memo(function GoalCard({ goal, cur }: { goal: GoalDef; cur: number }) {
  const claimGoal = useGameStore(st => st.claimGoal);
  const toast = useToast();

  // Clamped both ends — stockProfit can go negative on a realized loss,
  // and an unclamped negative pct fed into Bar3D was an unhandled edge case.
  const pct  = Math.max(0, Math.min(cur / goal.targetValue, 1));
  const done = pct >= 1;
  const goalMat: MaterialName = done ? 'green' : DIFF_MATERIAL[goal.difficulty] ?? 'slate';

  return (
    <Panel padding={12}>
      <View style={s.itemHead}>
        <Slot3D
          size={44}
          material={goalMat}
          icon={<Icon3D name={GOAL_GLYPH[goal.targetType]} size={22} material={glyphOn(goalMat)} />}
        />
        <View style={s.shrink}>
          <View style={s.rowBetween}>
            <Value localize size={15} numberOfLines={1} containerStyle={s.shrink}>{goal.title}</Value>
            <Chip label={goal.difficulty} ink={DIFF_INK[goal.difficulty] ?? 'soft'} />
          </View>
          <Caption localize size={12} numberOfLines={2}>{goal.description}</Caption>
        </View>
      </View>

      <Bar3D
        value={pct}
        material={done ? 'green' : ACCENT}
        height={20}
        label={`${formatGoalAmount(goal, Math.min(cur, goal.targetValue))} / ${formatGoalAmount(goal, goal.targetValue)}`}
        style={s.bar}
      />

      <View style={s.rewardRow}>
        <ValueSm size={13} ink="money">{fmt(goal.rewardCash)}</ValueSm>
        <ValueSm localize size={13} ink="soft"><GameLocalizedMessage message={"+{{v1}} XP"} values={{v1: (goal.rewardXP)}} /></ValueSm>
        <View style={s.spacer} />
        <ValueSm localize size={13} ink={done ? 'good' : 'muted'}>
          {done ? 'Complete' : `${(pct * 100).toFixed(0)}%`}
        </ValueSm>
      </View>

      {done && (
        <View style={s.claimWrap}>
          <ClaimButton onPress={() => {
            claimGoal(goal.id);
            toast.show({
              variant: 'success',
              title: `${goal.title} claimed`,
              subtitle: `+${fmt(goal.rewardCash)} · +${goal.rewardXP} XP`,
            });
          }} />
        </View>
      )}
    </Panel>
  );
}, (prev, next) => prev.goal.id === next.goal.id && prev.cur === next.cur);

function SynergyCountdownChip({ expiresAt }: { expiresAt: number }) {
  const now = useScreenNow();
  const remainMs  = Math.max(0, expiresAt - now);
  const remainMin = Math.floor(remainMs / 60_000);
  const remainSec = Math.floor((remainMs % 60_000) / 1000);
  return <Chip label={`${remainMin}m ${remainSec}s`} ink="good" />;
}

function SynergyProgressBar({ expiresAt, durationMin }: { expiresAt: number; durationMin: number }) {
  const now = useScreenNow();
  const remainMs = Math.max(0, expiresAt - now);
  return (
    <Bar3D
      value={remainMs / (durationMin * 60_000)}
      material="green"
      height={14}
      style={s.bar}
    />
  );
}

const SynergyCard = React.memo(function SynergyCard({
  syn,
  ownedProperties,
  expiresAt,
}: {
  syn: typeof SYNERGIES[number];
  ownedProperties: Record<string, { count: number; tier?: number }>;
  expiresAt: number;
}) {
  const ownedCount  = syn.requiredProperties.filter(pid => ownedProperties[pid]).length;
  const allOwned    = ownedCount === syn.requiredProperties.length;
  const isLocked    = ownedCount === 0;
  const isBoosted   = expiresAt > Date.now();
  /*
    ⚠️ A synergy you own none of is a GOAL, not a locked control.
    It shipped as `dim` inside a panel at `opacity: 0.45` — the doubled
    fade that the hero roster and the Daily Bonus calendar both document,
    and the reason the bottom of this list read as inert furniture rather
    than as the things worth going and buying. The `0/3` chip and the pip
    row below already say how far off it is.
  */
  const material: MaterialName = isBoosted ? 'green' : allOwned ? 'gold' : isLocked ? 'slate' : ACCENT;

  return (
    <Panel key={syn.id} padding={12}>
      <View style={s.itemHead}>
        <Slot3D
          size={44}
          material={material}
          icon={<Icon3D name={syn.glyph} size={22} material={glyphOn(material)} />}
        />

        <View style={s.shrink}>
          <View style={s.rowBetween}>
            {/* Two lines: "Mega Logistics Conglomerate" is 200px of text
                in a 187px column at 360dp once the chip beside it has
                taken its width. */}
            <Value localize size={15} numberOfLines={2} containerStyle={s.shrink}>{syn.name}</Value>
            {isBoosted
              ? <SynergyCountdownChip expiresAt={expiresAt} />
              : !allOwned
                ? <Chip label={isLocked ? 'Locked' : `${ownedCount}/${syn.requiredProperties.length}`} ink="muted" />
                : null}
          </View>
          <Caption localize size={12} numberOfLines={2}>{syn.description}</Caption>

          <View style={s.synRow}>
            {syn.requiredProperties.map(pid => {
              const owned = !!ownedProperties[pid];
              const def   = PROPERTY_CATALOG.find(p => p.id === pid);
              return (
                <Slot3D
                  key={pid}
                  size={26}
                  // A property you have not bought yet is `slate`: this
                  // row is a shopping list, and every entry on it is
                  // purchasable from the Empire tab right now.
                  material={owned ? 'green' : 'slate'}
                  icon={def
                    ? <Icon3D name={TIER_GLYPH[def.tier]} size={13} material={glyphOn(owned ? 'green' : 'slate')} />
                    : <T3D variant="caption" size={11} stroke={0}>?</T3D>}
                />
              );
            })}
          </View>
        </View>

        <Well radius={10} contentStyle={s.multBadge}>
          <ValueSm size={15} ink={isBoosted ? 'good' : allOwned ? 'money' : 'primary'}>
            {fmtMult(syn.incomeMultiplier)}
          </ValueSm>
          <Label localize size={8}><GameLocalizedMessage2 message={"{{v1}}min"} values={{v1: (syn.durationMin)}} /></Label>
        </Well>
      </View>

      {isBoosted && (
        <SynergyProgressBar expiresAt={expiresAt} durationMin={syn.durationMin} />
      )}
    </Panel>
  );
});

const ChapterRoadmapPanel = React.memo(function ChapterRoadmapPanel({ claimedCount }: { claimedCount: number }) {
  const chapterInfo = getCurrentChapter(claimedCount);
  const current = chapterInfo.current;
  const next = chapterInfo.next;

  return (
    <Panel padding={14} elevation="md" headerTone={current.material}>
      <View style={s.itemHead}>
        <Slot3D
          size={44}
          material={current.material}
          icon={<Icon3D name={current.glyph as GlyphName} size={22} material={glyphOn(current.material)} />}
        />
        <View style={s.shrink}>
          <View style={s.rowBetween}>
            <Value localize size={15} numberOfLines={1} containerStyle={s.shrink}>{current.title}</Value>
            <Chip label={`Tier ${current.chapter}`} ink={current.material === 'gold' ? 'money' : 'soft'} />
          </View>
          <Caption localize size={12} numberOfLines={1}>{current.codename}</Caption>
        </View>
      </View>

      <Well radius={10} contentStyle={s.perkWell} style={s.perkWrap}>
        <Icon3D name="sparkle" size={16} material="gold" />
        <View style={s.shrink}>
          <Label localize size={9}>ACTIVE EXECUTIVE PERK</Label>
          <BodyBold localize size={12} numberOfLines={1}>{current.perkDescription}</BodyBold>
        </View>
      </Well>

      {next ? (
        <View style={s.nextChapterSection}>
          <View style={s.rowBetween}>
            <Caption localize size={11}><GameLocalizedMessage2 message={"Roadmap to {{v1}}"} values={{v1: (next.title.split(':')[0])}} /></Caption>
            <ValueSm localize size={11} ink="soft"><GameLocalizedMessage2 message={"{{v1}} / {{v2}} Goals"} values={{v1: (claimedCount), v2: (next.requiredClaims)}} /></ValueSm>
          </View>
          <Bar3D
            value={chapterInfo.progress}
            material={next.material}
            height={10}
            style={s.bar}
          />
          <Caption localize size={10} ink="muted"><GameLocalizedMessage2 message={"Next Perk: {{v1}}"} values={{v1: (next.perkDescription)}} translateValues={["v1"]} /></Caption>
        </View>
      ) : (
        <Caption localize size={11} ink="good" align="center" style={s.maxChapterNotice}>
          Apex Syndicate Status Achieved — All Corporate Perks Active
        </Caption>
      )}
    </Panel>
  );
});

const GoalsTab = React.memo(function GoalsTab({ active = true }: { active?: boolean }) {
  const { guided } = useGuidedView();
  const claimed             = useGameStore(st => st.claimedGoalIds);
  const ownedProperties     = useGameStore(st => st.ownedProperties);
  const activeSynergies     = useGameStore(st => st.activeSynergies);
  const totalUpgradesDone   = useGameStore(st => st.totalUpgradesDone);
  const contractsCompleted  = useGameStore(st => st.contractsCompleted);
  const claimAllGoals       = useGameStore(st => st.claimAllGoals);
  const toast               = useToast();

  const [selectedSystem, setSelectedSystem] = useState<string>('all');
  // Three claim cards, then the rest behind one button: Claim All already
  // covers the pile, so seventeen full cards only pushed the goals below away.
  const [allClaimable, setAllClaimable] = useState(false);

  // Lazy refresh progState every 3s so goal bars advance smoothly without 1s thrashing
  // Only tick when GoalsTab is active
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setTick(t => t + 1), 3000);
    return () => clearInterval(timer);
  }, [active]);

  const progState = useMemo(() => {
    return goalProgressState(useGameStore.getState());
  // eslint-disable-next-line react-hooks/exhaustive-deps -- This sampling key refreshes a getState() snapshot without subscribing the whole screen to every tick.
  }, [claimed, ownedProperties, totalUpgradesDone, contractsCompleted, tick]);

  /*
    ⚠️ THE BADGE AND THIS LIST ARE THE SAME ARRAY.

    Reported: "there were 3 goals i claimed them but the top bar still has 3".
    The badge counted every finished-and-unclaimed goal across all 56, while
    this tab drew only the three `getActiveGoals` features — and `pickRotating`
    chooses those by category rotation without ever looking at progress. So the
    goals the badge was counting were, in general, not the goals on screen: the
    player claimed three and the badge went on pointing at three others they
    could not see. Every claimable goal is now drawn, at the top, and the
    rotation below excludes them so nothing appears twice.
  */
  const claimable = useMemo(() => getClaimableGoals(claimed, progState), [claimed, progState]);
  const claimableIds = useMemo(() => new Set(claimable.map(g => g.id)), [claimable]);
  const activeGoals = useMemo(() => (guided ? getGuidedGoals(claimed, progState) : getActiveGoals(claimed))
    .filter(g => !claimableIds.has(g.id)), [guided, claimed, progState, claimableIds]);

  const displayedGoals = useMemo(() => {
    if (selectedSystem === 'all') return activeGoals;
    const sys = GOAL_SYSTEMS.find(s => s.id === selectedSystem);
    if (!sys) return activeGoals;
    return ALL_GOALS.filter(g => sys.types.includes(g.targetType) && !claimed.includes(g.id) && !claimableIds.has(g.id));
  }, [selectedSystem, activeGoals, claimed, claimableIds]);

  const claimableTotalCash = useMemo(() => claimable.reduce((sum, g) => sum + g.rewardCash, 0), [claimable]);
  const claimableTotalXP = useMemo(() => claimable.reduce((sum, g) => sum + g.rewardXP, 0), [claimable]);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {/* UI redesign: what you can claim, then what to work on (with the area
          filter always visible), then the long view. The filter used to sit
          inside a collapsed section in Guided view, under a row of count tiles. */}
      {claimable.length > 0 && (
        <View style={s.claimableSection}>
          <View style={s.batchClaimRow}>
            <View style={s.shrink}>
              <T3D localize variant="heading" size={15}><GameLocalizedMessage2 message={"Ready to claim · {{v1}}"} values={{v1: (claimable.length)}} /></T3D>
              <Caption localize size={11} ink="good"><GameLocalizedMessage2 message={"Bounty: +{{v1}} · +{{v2}} XP"} values={{v1: (fmt(claimableTotalCash)), v2: (claimableTotalXP)}} /></Caption>
            </View>
            <Btn3D
              label={`Claim All (${claimable.length})`}
              material="green"
              size="sm"
              glow
              haptic="success"
              onPress={() => {
                const res = claimAllGoals();
                if (res.claimedCount > 0) {
                  toast.show({
                    variant: 'success',
                    title: `Claimed ${res.claimedCount} Goals!`,
                    subtitle: `+${fmt(res.totalCash)} · +${res.totalXP} XP`,
                  });
                }
              }}
            />
          </View>
          {(allClaimable ? claimable : claimable.slice(0, 3)).map(goal => <GoalCard key={goal.id} goal={goal} cur={getGoalProgress(goal, progState)} />)}
          {claimable.length > 3 && !allClaimable && <Btn3D label="Show more" sublabel={`+${claimable.length - 3}`} material="blue" size="sm" fullWidth onPress={() => setAllClaimable(true)} />}
        </View>
      )}

      {/* Category Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterScroll}>
        <Pressable
          onPress={() => setSelectedSystem('all')}
          style={[s.filterPill, selectedSystem === 'all' && s.filterPillActive]}
        >
          <T3D localize variant="label" size={11} ink={selectedSystem === 'all' ? 'good' : 'soft'}>ALL</T3D>
        </Pressable>
        {GOAL_SYSTEMS.map(sys => {
          const active = selectedSystem === sys.id;
          return (
            <Pressable
              key={sys.id}
              onPress={() => setSelectedSystem(sys.id)}
              style={[s.filterPill, active && s.filterPillActive]}
            >
              <Icon3D name={sys.glyph as GlyphName} size={12} material={active ? 'teal' : 'slate'} flat />
              <T3D variant="label" size={11} ink={active ? 'good' : 'soft'}>{sys.label.toUpperCase()}</T3D>
            </Pressable>
          );
        })}
      </ScrollView>

      {displayedGoals.length === 0 ? (
        <Panel padding={20}>
          <View style={s.emptyBox}>
            <Slot3D size={48} material="gold" icon={<Icon3D name="crown" size={24} material="gold" />} />
            <Title localize align="center">Sector Complete</Title>
            <Caption localize align="center">
              {selectedSystem === 'all'
                ? "You've conquered every mission. Legendary status achieved."
                : 'All goals in this sector completed! Switch categories to view more.'}
            </Caption>
          </View>
        </Panel>
      ) : (
        displayedGoals.map(goal => <GoalCard key={goal.id} goal={goal} cur={getGoalProgress(goal, progState)} />)
      )}


      {/* One live objective per SYSTEM. The three featured goals above rotate by
          difficulty and, on a fresh save, break ties by declaration order — so
          without this, Transport / Army / Crime / Banking goals stay invisible
          no matter how many exist. See getSystemGoals(). */}
      <AdvancedOptions key={guided ? 'guided-goals' : 'full-goals'} title="Goals in other areas" initiallyOpen={!guided}>
      <SystemGoalStrip claimed={claimed} progState={progState} />

      </AdvancedOptions>

      <AdvancedOptions key={guided ? 'guided-chapters' : 'full-chapters'} title="Long-term progress" initiallyOpen={!guided}>
        <ChapterRoadmapPanel claimedCount={claimed.length} />
      </AdvancedOptions>

      <AdvancedOptions key={guided ? 'guided-synergy' : 'full-synergy'} title="Business combinations" initiallyOpen={!guided}>
      <T3D localize variant="heading" size={15} style={s.sectionGap}>Synergies</T3D>

      {SYNERGIES.map(syn => (
        <SynergyCard
          key={syn.id}
          syn={syn}
          ownedProperties={ownedProperties}
          expiresAt={activeSynergies[syn.id] ?? 0}
        />
      ))}
      </AdvancedOptions>

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

const fmtProgress = (def: { type: string }, cur: number, target: number): string => {
  const safeTarget=Number.isFinite(target)?Math.max(0,target):0;
  const progress=Number.isFinite(cur)?Math.max(0,Math.min(cur,safeTarget)):0;
  if (def.type === 'earn_cash' || def.type === 'reach_networth')
    return `${fmt(progress)} / ${fmt(safeTarget)}`;
  if (def.type === 'reach_ips')
    return `${fmtIPS(progress)} / ${fmtIPS(safeTarget)}`;
  return `${progress.toFixed(0)} / ${safeTarget}`;
};

const ChallengeCountdownCell = React.memo(function ChallengeCountdownCell() {
  const nowMs = useScreenNow(60_000);
  const now = new Date(nowMs);
  const msToMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
  const hh = Math.floor(msToMidnight / 3600_000);
  const mm = Math.floor((msToMidnight % 3600_000) / 60_000);
  return <Cell icon="clock" value={`${hh}h ${mm}m`} label="Resets In" ink="warn" />;
});

const ChallengeCard = React.memo(function ChallengeCard({
  def,
  cur,
  claimed,
  onClaim, onGo,
}: {
  onGo: (type: ChallengeType) => void;
  def: { id: string; title: string; description: string; difficulty: string; type: ChallengeType; target: number; rewardCash: number; rewardXP: number };
  cur: number;
  claimed: boolean;
  onClaim: (id: string, title: string, cash: number, xp: number) => void;
}) {
  const pct = def.target > 0 && Number.isFinite(cur) ? Math.max(0, Math.min(cur / def.target, 1)) : 0;
  const ready = pct >= 1 && !claimed;
  const chMat: MaterialName = claimed ? 'green' : ready ? 'gold' : DIFF_MATERIAL[def.difficulty] ?? 'slate';

  return (
    <Panel key={def.id} padding={12} style={claimed ? s.claimedDim : undefined}>
      <View style={s.itemHead}>
        <Slot3D
          size={44}
          material={chMat}
          icon={<Icon3D name={CHALLENGE_GLYPH[def.type]} size={22} material={glyphOn(chMat)} />}
        />
        <View style={s.shrink}>
          <View style={s.rowBetween}>
            <Value localize size={15} numberOfLines={1} containerStyle={s.shrink}>{def.title}</Value>
            <Chip label={def.difficulty} ink={DIFF_INK[def.difficulty] ?? 'soft'} />
          </View>
          <Caption localize size={12} numberOfLines={2}>{def.description}</Caption>
        </View>
      </View>

      <Bar3D
        value={pct}
        material={claimed ? 'green' : ready ? 'gold' : ACCENT}
        height={20}
        label={fmtProgress(def, cur, def.target)}
        style={s.bar}
      />

      <View style={s.rewardRow}>
        <View style={s.challengeReward}><Icon3D name="coins" size={17} material="gold" flat/><ValueSm size={13} ink="money">{fmt(def.rewardCash)}</ValueSm></View>
        <View style={s.challengeReward}><Icon3D name="star" size={17} material="blue" flat/><ValueSm localize size={13} ink="soft"><GameLocalizedMessage message={"+{{v1}} XP"} values={{v1: (def.rewardXP)}} /></ValueSm></View>
        <View style={s.spacer} />
        <ValueSm localize size={13} ink={claimed ? 'good' : ready ? 'money' : 'muted'}>
          {claimed ? 'Claimed' : ready ? 'Ready' : `${(pct * 100).toFixed(0)}%`}
        </ValueSm>
      </View>

      {!claimed && !ready && <Btn3D label={def.type === 'buy_stocks' ? 'Stock exchange' : def.type === 'complete_contract' ? 'Contracts'
        : def.type === 'collect_daily' ? 'Daily reward' : 'Real Estate'} size="sm" material="teal" onPress={() => onGo(def.type)} />}
      {ready && (
        <View style={s.claimWrap}>
          <ClaimButton onPress={() => onClaim(def.id, def.title, def.rewardCash, def.rewardXP)} />
        </View>
      )}
    </Panel>
  );
}, (prev, next) => (
  prev.def === next.def && prev.onGo === next.onGo && prev.onClaim === next.onClaim &&
  prev.cur === next.cur && prev.claimed === next.claimed
));

const ChallengesTab = React.memo(function ChallengesTab({ active = true, onOpenBusiness }: { active?: boolean; onOpenBusiness: (focus: ChallengeDestination) => void }) {
  const [bonusOpen, setBonusOpen] = useState(false);
  const goToTask = useCallback((type: ChallengeType) => {
    if (type === 'collect_daily') setBonusOpen(true);
    else onOpenBusiness(type === 'buy_stocks' ? 'stocks' : type === 'complete_contract' ? 'contracts' : 'properties');
  }, [onOpenBusiness]);
  const dailyChallenges       = useGameStore(st => st.dailyChallenges);
  const activeChallenges      = useGameStore(st => st.activeChallenges);
  const completedChallengeIds = useGameStore(st => st.completedChallengeIds);
  const claimChallenge        = useGameStore(st => st.claimChallenge);
  const refreshChallenges     = useGameStore(st => st.refreshDailyChallenges);
  const toast = useToast();

  useEffect(() => { refreshChallenges(); }, [refreshChallenges]);

  // Lazy refresh snapshot every 2s when active, pausing when inactive
  const [snap, setSnap] = useState<ChallengeSnapshot>(getChallengeSnapshotFromStore);
  useEffect(() => {
    if (!active) return;
    setSnap(getChallengeSnapshotFromStore());
    const timer = setInterval(() => {
      setSnap(getChallengeSnapshotFromStore());
    }, 2000);
    return () => clearInterval(timer);
  }, [active]);

  useEffect(() => {
    setSnap(getChallengeSnapshotFromStore());
  }, [dailyChallenges, activeChallenges, completedChallengeIds]);

  const handleClaim = useCallback((id: string, title: string, cash: number, xp: number) => {
    if (!claimChallenge(id)) return;
    toast.show({
      variant: 'success',
      title: `${title} complete`,
      subtitle: `+${fmt(cash)} · +${xp} XP`,
    });
  }, [claimChallenge, toast]);

  const done  = dailyChallenges.filter(def => completedChallengeIds.includes(def.id)).length;
  const total = dailyChallenges.length;
  const claimAll = () => {
    for (const def of dailyChallenges) {
      if (!completedChallengeIds.includes(def.id) && getChallengeProgress(def, activeChallengeFor(def.id, activeChallenges), snap) >= def.target)
        claimChallenge(def.id);
    }
  };
  const claimableNow = useMemo(() => dailyChallenges.reduce((sum, def) => {
    if (completedChallengeIds.includes(def.id)) return sum;
    return getChallengeProgress(def, activeChallengeFor(def.id, activeChallenges), snap) >= def.target ? sum + def.rewardCash : sum;
  }, 0), [dailyChallenges, completedChallengeIds, activeChallenges, snap]);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {bonusOpen && <DailyBonusModal visible onClose={() => setBonusOpen(false)} />}
      <Panel title="Daily challenges" headerTone="blue" padding={12}>
        <View style={s.challengeSummary}>
          <View style={s.challengeSummaryHeading}>
            <View style={s.shrink}><Caption localize size={12}>Complete challenges and collect rewards.</Caption></View>
            <ValueSm size={16} ink="good">{done}/{total}</ValueSm>
          </View>
          <Bar3D value={total ? done / total : 0} material="green" height={10} />
          {claimableNow > 0 && <Btn3D label="Claim all" material="gold" size="sm" onPress={claimAll} />}
          <View style={s.challengeSteps} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {dailyChallenges.map(def => {
              const claimed=completedChallengeIds.includes(def.id);
              const ready=!claimed&&getChallengeProgress(def,activeChallengeFor(def.id,activeChallenges),snap)>=def.target;
              const material:MaterialName=claimed?'green':ready?'gold':'slate';
              return <Slot3D key={def.id} size={34} material={material} icon={<Icon3D name={CHALLENGE_GLYPH[def.type]} size={16} material={glyphOn(material)} flat/>}/>;
            })}
          </View>
        </View>
      </Panel>
      <StatStrip>
        <Cell icon="star"    value={`${done}/${total}`}   label="Done" />
        <ChallengeCountdownCell />
        <Cell icon="coins"   value={fmt(claimableNow)}    label="Ready"     ink="money" />
      </StatStrip>

      {dailyChallenges.length === 0 ? (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Title localize align="center">Loading Challenges</Title>
            <Caption localize align="center">Your daily challenges are being generated…</Caption>
          </View>
        </Panel>
      ) : (
        dailyChallenges.map(def => (
          <ChallengeCard
            key={def.id}
            def={def}
            onGo={goToTask}
            cur={getChallengeProgress(def, activeChallengeFor(def.id, activeChallenges), snap)}
            claimed={completedChallengeIds.includes(def.id)}
            onClaim={handleClaim}
          />
        ))
      )}

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// STATS TAB
// ────────────────────────────────────────────────────────────────────────────
function NWChart({ history }: { history: { t: number; v: number }[] }) {
  if (history.length < 2) {
    return <Caption localize align="center" style={s.chartEmpty}>Building history… check back in 5 minutes</Caption>;
  }

  const vals  = history.map(h => h.v);
  const min   = Math.min(...vals);
  const max   = Math.max(...vals);
  const range = max - min || 1;
  const up    = vals[vals.length - 1] >= vals[0];
  const pct   = ((vals[vals.length - 1] - vals[0]) / (vals[0] || 1)) * 100;
  const barColor = up ? '#5EE07A' : '#FF7A6B';

  return (
    <View style={s.chartBox}>
      <View style={s.rowBetween}>
        <Label localize>Net Worth History</Label>
        <ValueSm size={13} ink={up ? 'good' : 'bad'}>{up ? '+' : ''}{pct.toFixed(1)}%</ValueSm>
      </View>

      <Well contentStyle={s.chartWell}>
        <View style={s.chartBars}>
          {vals.map((v, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                borderRadius: 2,
                backgroundColor: i === vals.length - 1 ? barColor : barColor + '66',
                height: Math.max(3, ((v - min) / range) * 50),
              }}
            />
          ))}
        </View>
      </Well>

      <View style={s.rowBetween}>
        <Caption size={11}>{fmt(min)}</Caption>
        <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}}m ago → now"} values={{v1: (history.length * 5)}} /></Caption>
        <Caption size={11}>{fmt(max)}</Caption>
      </View>
    </View>
  );
}

const StatsNetWorthHero = React.memo(function StatsNetWorthHero() {
  const totalEarned = useGameStore(st => st.totalEarned).toNumber();
  const nw          = useGameStore(st => st.netWorth)();
  return (
    <Panel padding={16} elevation="lg">
      <Label localize>Net Worth</Label>
      <T3D variant="hero" size={34} numberOfLines={1} adjustsFontSizeToFit>{fmt(nw)}</T3D>
      <Caption localize size={12}><GameLocalizedMessage2 message={"{{v1}} total earned"} values={{v1: (fmt(totalEarned))}} /></Caption>
    </Panel>
  );
});

const SessionEarnedCell = React.memo(function SessionEarnedCell({ sessionStart }: { sessionStart: { totalEarned: number; time: number } }) {
  const totalEarned   = useGameStore(st => st.totalEarned).toNumber();
  const sessionEarned = Math.max(0, totalEarned - sessionStart.totalEarned);
  const sessionMins   = Math.max(1, Math.floor((Date.now() - sessionStart.time) / 60_000));
  return <Cell icon="trending" value={`+${fmt(sessionEarned)}`} label={`Session · ${sessionMins}m`} ink="good" />;
});

const StatsPrestigeProgress = React.memo(function StatsPrestigeProgress({ ips }: { ips: number }) {
  const nw          = useGameStore(st => st.netWorth)();
  const PRESTIGE_THRESHOLD = 1_000_000_000_000;
  const needed        = Math.max(0, PRESTIGE_THRESHOLD - nw);
  const secsToPrestg  = ips > 0 ? needed / ips : Infinity;
  const prestgEta     = secsToPrestg === Infinity ? '—'
    : secsToPrestg < 60   ? `${Math.ceil(secsToPrestg)}s`
    : secsToPrestg < 3600 ? `${Math.floor(secsToPrestg / 60)}m`
    : `${(secsToPrestg / 3600).toFixed(1)}h`;
  const prestgPct     = Math.min(nw / PRESTIGE_THRESHOLD, 1);
  const prestgReady   = nw >= PRESTIGE_THRESHOLD;

  return (
    <Panel padding={12}>
      <View style={s.rowBetween}>
        <Label localize>Prestige Progress</Label>
        <ValueSm localize size={13} ink={prestgReady ? 'money' : 'muted'}>
          {prestgReady ? 'Ready' : <GameLocalizedMessage message={"ETA {{v1}}"} values={{v1: (prestgEta)}} />}
        </ValueSm>
      </View>
      <Bar3D
        value={prestgPct}
        material={prestgReady ? 'gold' : ACCENT}
        height={20}
        label={`${fmt(nw)} / ${fmt(PRESTIGE_THRESHOLD)}`}
        style={s.bar}
      />
    </Panel>
  );
});

const CashStatRow = React.memo(function CashStatRow({ first }: { first?: boolean }) {
  const money = useGameStore(st => st.money).toNumber();
  return <StatRow first={first} label="Cash" value={fmt(money)} ink="money" />;
});

const TotalEarnedStatRow = React.memo(function TotalEarnedStatRow() {
  const totalEarned = useGameStore(st => st.totalEarned).toNumber();
  return <StatRow label="Total Earned" value={fmt(totalEarned)} ink="primary" />;
});

const NetWorthStatRow = React.memo(function NetWorthStatRow() {
  const nw = useGameStore(st => st.netWorth)();
  return <StatRow label="Net Worth" value={fmt(nw)} ink="primary" />;
});

const StatsTab = React.memo(function StatsTab({ active: _active = true }: { active?: boolean }) {
  const ips             = useGameStore(st => st.incomePerSecond)().toNumber();
  const xp              = useGameStore(st => st.xp);
  const ps              = useGameStore(st => st.prestigeMultiplier);
  const streak          = useGameStore(st => st.dailyStreak);
  const ownedProperties = useGameStore(st => st.ownedProperties);
  const ownedSubs       = useGameStore(st => st.ownedSubBusinesses);
  const stockHoldings   = useGameStore(st => st.stockHoldings);
  const stockPrices     = useGameStore(st => st.stockPrices);
  const reputation      = useGameStore(st => st.reputation);
  const unlockedRegions = useGameStore(st => st.unlockedRegions);
  const prestigeCount   = useGameStore(st => st.prestigeCount);
  const netWorthHistory = useGameStore(st => st.netWorthHistory);
  const enterprises     = useGameStore(st => st.enterprises);
  const totalProps      = useMemo(() => Object.values(ownedProperties).reduce((sum, p) => sum + p.count, 0), [ownedProperties]);

  // Session tracker — measure earned via totalEarned delta, not money
  const [sessionStart] = useState(() => ({
    totalEarned: toNumberSafe(useGameStore.getState().totalEarned),
    time: Date.now(),
  }));

  // Property income share — memoized
  const propertyBaseNet = useMemo(() => {
    return PROPERTY_CATALOG.reduce((sum, p) => {
      const o = ownedProperties[p.id];
      if (!o || o.count === 0) return sum;
      return sum + getPropertyBaseNetPerSecond(p, o, enterprises.includes(p.id));
    }, 0);
  }, [ownedProperties, enterprises]);

  const propIps = Math.min(ips, propertyBaseNet);
  const subIps = Math.max(0, ips - propIps);
  const stockDivPerSec = useMemo(() => {
    return STOCK_CATALOG.reduce((sum, stock) => {
      const held  = stockHoldings[stock.id] || 0;
      const price = stockPrices[stock.id]?.price ?? stock.basePrice;
      return sum + (held * price * stock.dividendPct) / 60;
    }, 0);
  }, [stockHoldings, stockPrices]);

  const totalSourceIps = Math.max(propIps + subIps, 1);

  const repInk: InkRole = reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad';
  const lvl = getPlayerLevel(xp);

  const staticStatRows: { l: string; v: string; ink: InkRole }[] = useMemo(() => [
    { l: 'Income / sec',    v: fmtIPS(ips),                           ink: 'good'    },
    { l: 'Income / hr',     v: '+' + fmt(ips * 3600),                 ink: 'good'    },
    { l: 'Properties',      v: String(totalProps),                    ink: 'primary' },
    { l: 'Sub-Businesses',  v: String(Object.keys(ownedSubs).length), ink: 'primary' },
    { l: 'Reputation',      v: `${Math.round(reputation)}/100`,       ink: repInk    },
    { l: 'Regions',         v: String(unlockedRegions.length),        ink: 'primary' },
    { l: 'Level',           v: `LVL ${lvl}`,                          ink: 'primary' },
    { l: 'Prestige',        v: `#${prestigeCount} · ${fmtMult(ps)}`,  ink: 'money'   },
    { l: 'Daily Streak',    v: `${streak} days`,                      ink: 'warn'    },
  ], [ips, totalProps, ownedSubs, reputation, repInk, unlockedRegions.length, lvl, prestigeCount, ps, streak]);

  const sources: { label: string; value: number; color: string }[] = useMemo(() => [
    { label: 'Property base net', value: propIps, color: '#5EEAD4' },
    { label: 'Other & bonuses', value: subIps, color: '#909CFF' },
    { label: 'Dividends / sec',    value: stockDivPerSec, color: '#FFD24A' },
  ], [propIps, subIps, stockDivPerSec]);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {/* Net worth hero */}
      <StatsNetWorthHero />
      <OperatingMetrics />
      <VenueCapitalRecord />

      {netWorthHistory.length >= 2 && (
        <Panel padding={12}><NWChart history={netWorthHistory} /></Panel>
      )}

      <StatStrip>
        <SessionEarnedCell sessionStart={sessionStart} />
        <Cell icon="coins" value={`+${fmt(stockDivPerSec * 600)}`} label="Div / 10 min" ink="money" />
      </StatStrip>

      {/* Income source breakdown */}
      <Panel title="Income Sources" titleIcon={<Icons.chart size={18} color="#FFFFFF" />} padding={12}>
        <Well radius={6} contentStyle={s.incomeBar}>
          {sources.slice(0, 2).map(src => (
            <View key={src.label} style={{ flex: Math.max(0.001, src.value / totalSourceIps), backgroundColor: src.color }} />
          ))}
        </Well>

        {sources.map(({ label, value, color }) => (
          <View key={label} style={s.sourceRow}>
            <View style={[s.sourceDot, { backgroundColor: color }]} />
            <Caption localize size={12} containerStyle={s.shrink} style={s.shrink}>{label}</Caption>
            <ValueSm size={13} color={color}>{fmtIPS(value)}</ValueSm>
          </View>
        ))}
      </Panel>

      {/* Prestige progress */}
      <StatsPrestigeProgress ips={ips} />

      {/* Stat grid */}
      <Panel flush title="Breakdown" titleIcon={<Icons.list size={18} color="#FFFFFF" />}>
        <CashStatRow first />
        <TotalEarnedStatRow />
        <NetWorthStatRow />
        {staticStatRows.map(r => (
          <StatRow key={r.l} label={r.l} value={r.v} ink={r.ink} />
        ))}
      </Panel>

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// RIVALS TAB
// ────────────────────────────────────────────────────────────────────────────
type BoardEntry = {
  id: string;
  name: string;
  glyph?: GlyphName;
  avatarId: string;
  title: string;
  nw: number;
  prestige: number;
  isPlayer: boolean;
};

/**
 * Medal material for the top three, neutral below.
 */
const rankMaterial = (rank: number): MaterialName =>
  rank === 1 ? 'gold' : rank === 2 ? 'slate' : rank === 3 ? 'orange' : 'steel';

const RivalRow = React.memo(function RivalRow({
  entry,
  displayRank,
  first,
}: {
  entry: BoardEntry;
  displayRank: number;
  first: boolean;
}) {
  return (
    <Panel.Row first={first} style={entry.isPlayer ? s.playerRow : undefined}>
      <View style={s.boardRow}>
        <ValueSm size={14} ink={displayRank <= 3 ? 'money' : 'muted'} containerStyle={s.rankNum}>
          #{displayRank}
        </ValueSm>
        <AvatarCircle avatarId={entry.avatarId} size={36} />
        <View style={s.shrink}>
          <ValueSm size={14} numberOfLines={1}>
            {entry.name}{entry.isPlayer ? ' · You' : ''}
          </ValueSm>
          <Caption size={11} numberOfLines={1}>
            {entry.title}{entry.prestige > 0 ? ` · ×${entry.prestige} prestige` : ''}
          </Caption>
        </View>
        <ValueSm size={14} ink={entry.isPlayer ? 'good' : 'soft'}>{fmt(entry.nw)}</ValueSm>
      </View>
    </Panel.Row>
  );
}, (prev, next) => (
  prev.entry.id === next.entry.id &&
  prev.entry.nw === next.entry.nw &&
  prev.displayRank === next.displayRank &&
  prev.entry.isPlayer === next.entry.isPlayer &&
  prev.entry.name === next.entry.name &&
  prev.entry.avatarId === next.entry.avatarId &&
  prev.entry.prestige === next.entry.prestige &&
  prev.first === next.first
));

const RivalIncomePacePanel = React.memo(function RivalIncomePacePanel({ ips }: { ips: number }) {
  const totalEarned = useGameStore(st => st.totalEarned).toNumber();
  return (
    <Panel flush title="Income Pace" titleIcon={<Icons.income size={18} color="#FFFFFF" />} style={s.sectionGap}>
      <StatRow first label="Your income / sec"  value={fmtIPS(ips)}          ink="good" />
      <StatRow       label="Your income / hour" value={'+' + fmt(ips * 3600)} ink="good" />
      <StatRow       label="Total earned"       value={fmt(totalEarned)}      ink="money" />
    </Panel>
  );
});

const RivalsTab = React.memo(function RivalsTab({ active = true }: { active?: boolean }) {
  const nw             = useGameStore(st => st.netWorth)();
  const lastPrestigeAt = useGameStore(st => st.lastPrestigeAt);
  const ips            = useGameStore(st => st.incomePerSecond)().toNumber();
  const prestigeCount  = useGameStore(st => st.prestigeCount);
  const user           = useAuthStore(st => st.user);

  const [cloudBoard, setCloudBoard]     = useState<LeaderboardRow[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError,   setCloudError]   = useState(false);
  const [cloudFetched, setCloudFetched] = useState(false);
  const [projectedRank, setProjectedRank] = useState<number | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setCloudLoading(true);
    setCloudError(false);
    setProjectedRank(null);
    fetchLeaderboard()
      .then(({ rows, error }) => {
        if (cancelled) return;
        setCloudBoard(rows);
        setCloudError(error);
        setCloudFetched(true);
        // Player wasn't in the top-100 window — look up their real global
        // rank instead of just silently appending them to a 101-row list.
        const currentUsername = useAuthStore.getState().user ? currentPlayerName() : null;
        const inWindow = currentUsername ? rows.some(r => r.username === currentUsername) : false;
        const currentNW = useGameStore.getState().netWorth();
        if (!error && rows.length > 0 && !inWindow && currentUsername && currentNW > 0) {
          fetchMyRank(currentNW).then(rank => { if (!cancelled) setProjectedRank(rank); }).catch(() => {});
        }
      })
      .catch(() => { if (!cancelled) { setCloudError(true); setCloudFetched(true); } })
      .finally(() => { if (!cancelled) setCloudLoading(false); });
    return () => { cancelled = true; };
  }, [user?.id, active]);

  const playerUsername = usePlayerName();
  const myAvatarId = useGameStore(st => st.avatarId) ?? 'don';

  // Cloud mode is "we successfully fetched, whether or not it had rows" —
  // an empty top-100 (e.g. a brand new leaderboard) is still real cloud
  // data, not a reason to fall back to the simulated rivals.
  const isCloudMode = cloudFetched && !cloudError;

  const board = useMemo(() => {
    const player: BoardEntry = {
      id: 'player', name: playerUsername, avatarId: myAvatarId,
      title: 'Business Tycoon', nw, prestige: prestigeCount, isPlayer: true,
    };

    if (isCloudMode) {
      const cloudEntries = cloudBoard.map((e, i) => ({
        id: `cloud_${i}`, name: e.username ?? 'Anonymous',
        avatarId: resolveAvatarId(e.avatar_id, e.username),
        title: e.empire_name || 'Empire Builder', nw: e.net_worth, prestige: e.prestige_count ?? 0,
        isPlayer: e.username === playerUsername,
      }));
      const alreadyIn = cloudEntries.some(e => e.isPlayer);
      const combined = alreadyIn ? cloudEntries : [...cloudEntries, player];
      return combined.sort((a, b) => b.nw - a.nw);
    } else {
      const rivals = RIVAL_CATALOG.map(r => ({
        id: r.id, name: r.name, glyph: r.glyph as GlyphName,
        avatarId: resolveAvatarId(null, r.name),
        title: r.title,
        nw: getRivalNW(r, lastPrestigeAt), prestige: 0, isPlayer: false,
      }));
      return [...rivals, player].sort((a, b) => b.nw - a.nw);
    }
  }, [isCloudMode, cloudBoard, playerUsername, myAvatarId, nw, prestigeCount, lastPrestigeAt]);

  const localRank    = board.findIndex(e => e.isPlayer) + 1;
  const playerRank  = projectedRank ?? localRank;
  const publishedPlayer = isCloudMode && cloudBoard.some(row => row.username === playerUsername);
  const abovePlayer = projectedRank === null ? board[localRank - 2] : undefined;

  let etaStr = '—';
  if (abovePlayer && !abovePlayer.isPlayer && ips > 0) {
    const gap = abovePlayer.nw - nw;
    if (gap > 0) {
      const secs = gap / ips;
      etaStr = secs < 60 ? `${Math.ceil(secs)}s` : secs < 3600 ? `${Math.floor(secs / 60)}m` : `${(secs / 3600).toFixed(1)}h`;
    } else {
      etaStr = 'Now';
    }
  }

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {/* Player rank card */}
      <Panel padding={14} elevation="lg">
        <View style={s.itemHead}>
          <Slot3D
            size={54}
            material={rankMaterial(playerRank)}
            icon={<T3D variant="value" size={18}>#{playerRank}</T3D>}
          />
          <View style={s.shrink}>
            <Value localize size={16}>Your Rank</Value>
            <Caption localize size={12}>
              {projectedRank !== null ? 'Projected from your current net worth'
                : isCloudMode && !publishedPlayer ? 'Preview against published leaders'
                : isCloudMode ? <GameLocalizedMessage message={"of top {{v1}} published players"} values={{v1: (cloudBoard.length)}} />
                : <GameLocalizedMessage message={"of {{v1}} competitors"} values={{v1: (board.length)}} />}
            </Caption>
          </View>
          <View style={s.alignEnd}>
            <Label localize size={9}>Net Worth</Label>
            <ValueSm size={15}>{fmt(nw)}</ValueSm>
          </View>
        </View>

        {abovePlayer && !abovePlayer.isPlayer && (
          <Caption localize size={12} style={s.overtake}><GameLocalizedMessage2 message={"Overtake {{v1}} in {{v2}}"} values={{v1: (abovePlayer.name), v2: (etaStr)}} /></Caption>
        )}
        {playerRank === 1 && (
          <ValueSm localize size={13} ink="money" style={s.overtake}>
            {isCloudMode && !publishedPlayer ? 'Projected #1 — sync your progress to compete.' : "You're #1 — defend your empire."}
          </ValueSm>
        )}
      </Panel>

      {prestigeCount > 0 && (
        <Panel padding={12}>
          <View style={s.itemHead}>
            <Slot3D size={40} material="gold" icon={<Icons.crown size={19} color="#FFFFFF" />} />
            <View style={s.shrink}>
              <Value localize size={14}><GameLocalizedMessage2 message="Prestige runs: {{count}}" values={{count: prestigeCount}} /></Value>
              <Caption localize size={11}>Your rivals can't match your legacy.</Caption>
            </View>
          </View>
        </Panel>
      )}

      {cloudError && !cloudLoading && (
        <Panel padding={12}>
          <View style={s.itemHead}>
            <Slot3D size={40} material="gold" icon={<Icons.warning size={19} color="#FFFFFF" />} />
            <View style={s.shrink}>
              <Value localize size={14}>Cloud leaderboard unavailable</Value>
              <Caption localize size={11}>Showing the simulated rival board instead.</Caption>
            </View>
          </View>
        </Panel>
      )}

      <View style={s.leaderHead}>
        <T3D localize variant="heading" size={15} containerStyle={s.shrink}>Leaderboard</T3D>
        {cloudLoading
          ? <ActivityIndicator size="small" color="#FFFFFF" />
          : <Chip label={isCloudMode ? 'Global' : 'Simulated'} ink={isCloudMode ? 'good' : 'muted'} />}
      </View>

      <Panel flush>
        {board.map((entry, i) => {
          const rank = i + 1;
          const displayRank = entry.isPlayer && projectedRank !== null ? projectedRank : rank;
          return (
            <RivalRow
              key={entry.id}
              entry={entry}
              displayRank={displayRank}
              first={i === 0}
            />
          );
        })}
      </Panel>

      <RivalIncomePacePanel ips={ips} />

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// ACHIEVEMENTS TAB
// ────────────────────────────────────────────────────────────────────────────
const AchievementCard = React.memo(function AchievementCard({
  def,
  done,
}: {
  def: typeof ACHIEVEMENT_DEFS[number];
  done: boolean;
}) {
  return (
    <Panel
      padding={12}
      style={s.achCell}
      bodyStyle={s.achBody}
    >
      <Slot3D
        size={48}
        material={done ? 'gold' : 'slate'}
        icon={<Icon3D name={def.glyph} size={24} material={glyphOn(done ? 'gold' : 'slate')} />}
      />
      <ValueSm localize size={13} align="center" ink={done ? 'primary' : 'muted'} numberOfLines={2}>
        {def.name}
      </ValueSm>
      <Caption localize size={10} align="center" numberOfLines={2}>{def.description}</Caption>
      {def.reward > 0 && (
        <ValueSm size={13} ink={done ? 'money' : 'muted'}>+{fmt(def.reward)}</ValueSm>
      )}
    </Panel>
  );
}, (prev, next) => prev.def.id === next.def.id && prev.done === next.done);

const AchievementsTab = React.memo(function AchievementsTab({ active: _active = true }: { active?: boolean }) {
  const unlocked = useGameStore(st => st.unlockedAchievements);
  const unlockedSet = useMemo(() => new Set(unlocked), [unlocked]);
  const pct      = unlocked.length / ACHIEVEMENT_DEFS.length;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      <Panel padding={14} elevation="lg">
        <Label localize>Unlocked</Label>
        <View style={s.achCount}>
          <T3D variant="hero" size={44} ink="money">{unlocked.length}</T3D>
          <Caption size={14}>/ {ACHIEVEMENT_DEFS.length}</Caption>
        </View>
        <Bar3D
          value={pct}
          material="gold"
          height={22}
          label={`${(pct * 100).toFixed(0)}% complete`}
          style={s.bar}
        />
      </Panel>

      <View style={s.achGrid}>
        {ACHIEVEMENT_DEFS.map(def => (
          <AchievementCard
            key={def.id}
            def={def}
            done={unlockedSet.has(def.id)}
          />
        ))}
      </View>

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// STYLES
// ────────────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:    { flex: 1 },
  content: { padding: 12, gap: 12 },
  tabPane: { flex: 1 },
  hidden:  { display: 'none' },

  flex1:   { flex: 1 },
  shrink:  { flex: 1, minWidth: 0 },
  spacer:  { flex: 1 },
  alignEnd: { alignItems: 'flex-end', gap: 1 },

  // Hero
  heroWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  cueWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  heroRow:  { flexDirection: 'row', gap: 6 },
  tabsWrap: { paddingHorizontal: 12, paddingBottom: 4 },

  // Cells
  cell:    { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 3 },
  tileRow: { flexDirection: 'row', gap: 8 },
  challengeSummary:{gap:10},challengeSummaryHeading:{flexDirection:'row',alignItems:'center',gap:10},challengeSteps:{flexDirection:'row',alignItems:'center',gap:8},

  // Item cards
  itemHead:   { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bar:        { marginTop: 10 },
  rewardRow:  { flexDirection: 'row', flexWrap:'wrap', alignItems: 'center', gap: 12, marginTop: 8 },
  challengeReward:{flexDirection:'row',alignItems:'center',gap:4},
  claimWrap:  { marginTop: 10 },
  claimedDim: { opacity: 0.82 },
  emptyBox:   { alignItems: 'center', gap: 10, paddingVertical: 8 },
  sectionGap: { marginTop: 8, marginLeft: 4 },

  // Chips
  sysRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sysBar: { marginTop: 4 },
  chipWrap: { alignSelf: 'flex-start' },
  chip:     { paddingHorizontal: 7, paddingVertical: 3 },

  // Chapters & Goals 2.0
  perkWrap: { marginTop: 8 },
  perkWell: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8 },
  nextChapterSection: { marginTop: 10, gap: 4 },
  maxChapterNotice: { marginTop: 8 },
  claimableSection: { gap: 8 },
  batchClaimRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 4 },
  filterScroll: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  filterPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  filterPillActive: {
    backgroundColor: 'rgba(20,184,166,0.18)',
    borderColor: '#14B8A6',
  },

  // Synergies
  synRow:    { flexDirection: 'row', gap: 5, flexWrap: 'wrap', marginTop: 6 },
  multBadge: { alignItems: 'center', paddingHorizontal: 9, paddingVertical: 6, gap: 1 },

  // Stats
  chartBox:   { gap: 8 },
  chartEmpty: { paddingVertical: 16 },
  chartWell:  { padding: 8 },
  chartBars:  { flexDirection: 'row', alignItems: 'flex-end', height: 52, gap: 1 },
  incomeBar:  { flexDirection: 'row', height: 10, marginVertical: 10 },
  sourceRow:  { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  sourceDot:  { width: 9, height: 9, borderRadius: 5 },

  // Rivals
  overtake:   { marginTop: 10 },
  leaderHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, marginLeft: 4 },
  boardRow:   { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankNum:    { width: 32 },
  playerRow:  { backgroundColor: 'rgba(94,234,212,0.10)' },

  // Achievements
  achCount: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  achGrid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  achCell:  { flexBasis: '47%', flexGrow: 1 },
  achBody:  { alignItems: 'center', gap: 6, minHeight: 128, justifyContent: 'center' },

  bottomPad: { height: 24 },
});
