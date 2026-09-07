import { getPlayerLevel } from '../data/properties';
import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, ScrollView, ActivityIndicator, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useGameStore, PROPERTY_CATALOG, ACHIEVEMENT_DEFS,
  SYNERGIES, STOCK_CATALOG, RIVAL_CATALOG, getRivalNW,
} from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { fetchLeaderboard, fetchMyRank, type LeaderboardRow } from '../hooks/useCloudSync';
import {
  ALL_GOALS, formatGoalAmount, getActiveGoals, getClaimableGoals, getGoalProgress,
  getSystemGoals, type GoalDef,
} from '../data/goals';
import type { ChallengeType } from '../data/challenges';
import { goalProgressState } from '../store/goalSelector';
import { useFocusSection } from '../lib/navFocus';
import { useScreenNow } from '../context/ClockContext';
import { LedgerTab } from '../components/LedgerTab';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import { useToast } from '../components/ui';
import { TIER_GLYPH } from '../components/glyphs';
import {
  Header3D, Tabs3D, Panel, Well, Btn3D, Bar3D, Slot3D,
  Icon3D, glyphOn,
  T3D, Title, Value, ValueSm, Caption, Label,
  type MaterialName, type InkRole, type GlyphName,
} from '../components/ui3d';
import { Icons } from '../theme/icons';
import { fmt, fmtIPS, fmtMult } from '../theme/tokens';

/** The screen's identity colour, as a material. */
const ACCENT: MaterialName = 'teal';

// ── Types ────────────────────────────────────────────────────────────────────
type Tab = 'goals' | 'challenges' | 'stats' | 'ledger' | 'rivals' | 'achievements';

/** Which `NotifFocus` values name a tab on THIS screen. See useFocusSection. */
const PORTFOLIO_FOCUS = new Set<string>(['goals', 'challenges', 'stats', 'ledger', 'rivals']);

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
interface ChallengeSnapshot {
  totalEarned: number; totalProps: number; totalUpg: number;
  contractsDone: number; totalShares: number; ips: number; nw: number;
  dailyClaimed: boolean;
}

function getChallengeProgress(
  def: { type: string },
  ac: { startValue: number } | undefined,
  snap: ChallengeSnapshot,
): number {
  if (!ac) return 0;
  switch (def.type) {
    case 'earn_cash':         return snap.totalEarned - ac.startValue;
    case 'buy_properties':    return snap.totalProps - ac.startValue;
    case 'upgrade_property':  return snap.totalUpg - ac.startValue;
    case 'complete_contract': return snap.contractsDone - ac.startValue;
    case 'buy_stocks':        return snap.totalShares - ac.startValue;
    case 'reach_ips':         return snap.ips;
    case 'reach_networth':    return snap.nw;
    case 'collect_daily':     return snap.dailyClaimed ? 1 : 0;
    default:                  return 0;
  }
}

function useChallengeSnapshot(): ChallengeSnapshot {
  const totalEarned          = useGameStore(s => s.totalEarned);
  const ownedProperties      = useGameStore(s => s.ownedProperties);
  const totalUpg             = useGameStore(s => s.totalUpgradesDone);
  const contractsCompleted = useGameStore(s => s.contractsCompleted);
  const stockHoldings        = useGameStore(s => s.stockHoldings);
  const lastDailyBonus       = useGameStore(s => s.lastDailyBonus);
  const dailyStreak          = useGameStore(s => s.dailyStreak);
  const incomePerSecond      = useGameStore(s => s.incomePerSecond);
  const netWorth             = useGameStore(s => s.netWorth);

  return {
    totalEarned: totalEarned.toNumber(),
    totalProps:    Object.values(ownedProperties).reduce((sum, p) => sum + p.count, 0),
    totalUpg,
    contractsDone: contractsCompleted,
    totalShares:   Object.values(stockHoldings).reduce((sum, n) => sum + n, 0),
    ips:           incomePerSecond().toNumber(),
    nw:            netWorth(),
    dailyClaimed:  Date.now() - lastDailyBonus < 24 * 3600_000 && dailyStreak > 0,
  };
}

// ── Badge counter hook ───────────────────────────────────────────────────────
function usePortfolioBadges(): Partial<Record<Tab, number>> {
  const claimedGoalIds        = useGameStore(s => s.claimedGoalIds);
  const dailyChallenges       = useGameStore(s => s.dailyChallenges);
  const activeChallenges      = useGameStore(s => s.activeChallenges);
  const completedChallengeIds = useGameStore(s => s.completedChallengeIds);
  const snap = useChallengeSnapshot();

  // One shared builder — see store/goalSelector.ts for why.
  const progState = goalProgressState(useGameStore.getState());

  // ⚠️ The badge is the LENGTH OF THE LIST THE TAB DRAWS, never a second count.
  // See getClaimableGoals().
  const goalsBadge = getClaimableGoals(claimedGoalIds, progState).length;

  let challengesBadge = 0;
  for (let i = 0; i < dailyChallenges.length; i++) {
    const def = dailyChallenges[i];
    if (completedChallengeIds.includes(def.id)) continue;
    if (getChallengeProgress(def, activeChallenges[i], snap) >= def.target) challengesBadge++;
  }

  const prevRef = useRef<Partial<Record<Tab, number>>>({ goals: goalsBadge, challenges: challengesBadge });
  if (prevRef.current.goals !== goalsBadge || prevRef.current.challenges !== challengesBadge) {
    prevRef.current = { goals: goalsBadge, challenges: challengesBadge };
  }
  return prevRef.current;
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
    <Well style={s.flex1} contentStyle={s.cell}>
      {icon && <Icon3D name={icon} size={18} material={INK_MATERIAL[ink]} />}
      <Value size={16} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label size={9} align="center" numberOfLines={1}>{label}</Label>
    </Well>
  );
}

/** Small outlined status chip — difficulty, lock state, timers. */
function Chip({ label, ink = 'soft' }: { label: string; ink?: InkRole }) {
  return (
    <Well radius={8} style={s.chipWrap} contentStyle={s.chip}>
      <T3D variant="label" size={9} ink={ink}>{label}</T3D>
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
        <Caption size={13}>{label}</Caption>
        <ValueSm size={14} ink={ink}>{value}</ValueSm>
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
function SystemGoalStrip({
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
                  <ValueSm size={11} ink={done ? 'good' : 'soft'}>
                    {done ? 'READY' : `${Math.round(pct * 100)}%`}
                  </ValueSm>
                </View>
                <Caption size={11} numberOfLines={1}>{goal.description}</Caption>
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
}

// ── Portfolio hero strip ─────────────────────────────────────────────────────
const PortfolioHero = React.memo(function PortfolioHero() {
  const netWorth        = useGameStore(s => s.netWorth);
  const incomePerSecond = useGameStore(s => s.incomePerSecond);
  const claimedGoalIds  = useGameStore(s => s.claimedGoalIds);
  const unlockedAchs    = useGameStore(s => s.unlockedAchievements);

  const nw  = netWorth();
  const ips = incomePerSecond().toNumber();

  return (
    <View style={s.heroWrap}>
      <Panel padding={10} elevation="md">
        <View style={s.heroRow}>
          <Cell value={fmt(nw)}      label="Net Worth"  />
          <Cell value={fmtIPS(ips)}  label="Per Sec"   ink="good"  />
          {/* "Goals Done" clipped to "GOALS DO…" in a four-across tile row at
              360dp — the label is uppercased, so it is wider than it reads in
              source. One word fits; the tile's number already says "how many". */}
          <Cell value={String(claimedGoalIds.length)} label="Goals" ink="money" />
          <Cell value={String(unlockedAchs.length)}   label="Trophies"   ink="money" />
        </View>
      </Panel>
    </View>
  );
});

// ── Root screen ──────────────────────────────────────────────────────────────
export default function PortfolioScreen() {
  const [active, setActive] = useState<Tab>('goals');
  const badges = usePortfolioBadges();

  // "2 goals ready to claim" from the bell lands on Goals, not on whichever
  // tab was last open. Guarded rather than cast — `NotifFocus` spans every tab.
  useFocusSection('Portfolio', f => {
    if (PORTFOLIO_FOCUS.has(f)) setActive(f as Tab);
  });

  // New-player tour step 6 — spotlights this whole sub-tab row.
  const tabsRef = useRef<View>(null);
  useRegisterCoachmark('portfolio-highlight', tabsRef);

  // PRIMITIVES only. The full ledger is a fresh object per call and cannot be
  // selected directly — see the selector rule at the top of LedgerTab.tsx.
  // This is just the badge: is something actively about to cost the player.
  const heat        = useGameStore(st => st.heat);
  const wantedLevel = useGameStore(st => st.wantedLevel);
  const auditActive = useGameStore(st => st.auditActive);
  const ledgerBadge = (heat >= 66 || wantedLevel >= 4 || auditActive) ? 1 : undefined;

  const tabItems = [
    { key: 'goals',        label: 'Goals',    glyph: 'target'   as const, badge: badges.goals },
    { key: 'challenges',   label: 'Daily',    glyph: 'clock'    as const, badge: badges.challenges },
    { key: 'stats',        label: 'Stats',    glyph: 'trending' as const },
    { key: 'ledger',       label: 'Ledger',   glyph: 'ledger'   as const, badge: ledgerBadge },
    { key: 'rivals',       label: 'Rivals',   glyph: 'crown'    as const },
    { key: 'achievements', label: 'Trophies', glyph: 'trophy'   as const },
  ];

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Header3D eyebrow="Overview" title="Portfolio" />

      <PortfolioHero />

      <View style={s.tabsWrap} ref={tabsRef}>
        <Tabs3D
          tabs={tabItems}
          active={active}
          onChange={k => setActive(k as Tab)}
          material={ACCENT}
          scrollable
        />
      </View>

      {active === 'goals'        && <GoalsTab />}
      {active === 'challenges'   && <ChallengesTab />}
      {active === 'stats'        && <StatsTab />}
      {active === 'ledger'       && <LedgerTab />}
      {active === 'rivals'       && <RivalsTab />}
      {active === 'achievements' && <AchievementsTab />}
    </SafeAreaView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// GOALS TAB
// ────────────────────────────────────────────────────────────────────────────
/** One goal card. Shared by the ready-to-claim list and the rotation. */
function GoalCard({ goal, progState }: { goal: GoalDef; progState: ReturnType<typeof goalProgressState> }) {
  const claimGoal = useGameStore(st => st.claimGoal);
  const toast = useToast();

  const cur  = getGoalProgress(goal, progState);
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
            <Value size={15} numberOfLines={1} containerStyle={s.shrink}>{goal.title}</Value>
            <Chip label={goal.difficulty} ink={DIFF_INK[goal.difficulty] ?? 'soft'} />
          </View>
          <Caption size={12} numberOfLines={2}>{goal.description}</Caption>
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
        <ValueSm size={13} ink="soft">+{goal.rewardXP} XP</ValueSm>
        <View style={s.spacer} />
        <ValueSm size={13} ink={done ? 'good' : 'muted'}>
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
}

function GoalsTab() {
  const claimed          = useGameStore(st => st.claimedGoalIds);
  const ownedProperties  = useGameStore(st => st.ownedProperties);
  const activeSynergies  = useGameStore(st => st.activeSynergies);
  const now              = useScreenNow();

  const progState = goalProgressState(useGameStore.getState());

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
  const claimable = getClaimableGoals(claimed, progState);
  const claimableIds = new Set(claimable.map(g => g.id));
  const activeGoals = getActiveGoals(claimed).filter(g => !claimableIds.has(g.id));

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      <View style={s.tileRow}>
        <Cell icon="target"  value={String(activeGoals.length)} label="Active" />
        <Cell icon="star"    value={String(claimed.length)}     label="Completed" ink="good" />
        <Cell icon="trophy"  value={String(ALL_GOALS.length)}   label="Total"     ink="money" />
      </View>

      {claimable.length > 0 && (
        <>
          <T3D variant="heading" size={15}>
            Ready to claim · {claimable.length}
          </T3D>
          {claimable.map(goal => <GoalCard key={goal.id} goal={goal} progState={progState} />)}
        </>
      )}

      {/* One live objective per SYSTEM. The three featured goals above rotate by
          difficulty and, on a fresh save, break ties by declaration order — so
          without this, Transport / Army / Crime / Banking goals stay invisible
          no matter how many exist. See getSystemGoals(). */}
      <SystemGoalStrip claimed={claimed} progState={progState} />

      {activeGoals.length === 0 && claimable.length === 0 ? (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <Slot3D size={64} material="gold" icon={<Icons.trophy size={30} color="#FFFFFF" />} />
            <Title align="center">All Goals Complete</Title>
            <Caption align="center">You've conquered every mission. Legendary status achieved.</Caption>
          </View>
        </Panel>
      ) : (
        activeGoals.map(goal => <GoalCard key={goal.id} goal={goal} progState={progState} />)
      )}

      <T3D variant="heading" size={15} style={s.sectionGap}>Synergies</T3D>

      {SYNERGIES.map(syn => {
        const ownedCount  = syn.requiredProperties.filter(pid => ownedProperties[pid]).length;
        const allOwned    = ownedCount === syn.requiredProperties.length;
        const isLocked    = ownedCount === 0;
        const expiresAt   = activeSynergies[syn.id] ?? 0;
        const isBoosted   = expiresAt > now;
        const remainMs    = Math.max(0, expiresAt - now);
        const remainMin   = Math.floor(remainMs / 60_000);
        const remainSec   = Math.floor((remainMs % 60_000) / 1000);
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
                  <Value size={15} numberOfLines={2} containerStyle={s.shrink}>{syn.name}</Value>
                  {isBoosted
                    ? <Chip label={`${remainMin}m ${remainSec}s`} ink="good" />
                    : !allOwned
                      ? <Chip label={isLocked ? 'Locked' : `${ownedCount}/${syn.requiredProperties.length}`} ink="muted" />
                      : null}
                </View>
                <Caption size={12} numberOfLines={2}>{syn.description}</Caption>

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
                <Label size={8}>{syn.durationMin}min</Label>
              </Well>
            </View>

            {isBoosted && (
              <Bar3D
                value={remainMs / (syn.durationMin * 60_000)}
                material="green"
                height={14}
                style={s.bar}
              />
            )}
          </Panel>
        );
      })}

      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// CHALLENGES TAB
// ────────────────────────────────────────────────────────────────────────────
function ChallengesTab() {
  const dailyChallenges       = useGameStore(st => st.dailyChallenges);
  const activeChallenges      = useGameStore(st => st.activeChallenges);
  const completedChallengeIds = useGameStore(st => st.completedChallengeIds);
  const claimChallenge        = useGameStore(st => st.claimChallenge);
  const refreshChallenges     = useGameStore(st => st.refreshDailyChallenges);
  const snap  = useChallengeSnapshot();
  const toast = useToast();

  useEffect(() => { refreshChallenges(); }, []);

  const fmtProgress = (def: { type: string }, cur: number, target: number): string => {
    if (def.type === 'earn_cash' || def.type === 'reach_networth')
      return `${fmt(Math.min(cur, target))} / ${fmt(target)}`;
    if (def.type === 'reach_ips')
      return `${fmtIPS(Math.min(cur, target))} / ${fmtIPS(target)}`;
    return `${Math.min(cur, target).toFixed(0)} / ${target}`;
  };

  const now = new Date();
  const msToMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
  const hh = Math.floor(msToMidnight / 3600_000);
  const mm = Math.floor((msToMidnight % 3600_000) / 60_000);

  const done  = completedChallengeIds.length;
  const total = dailyChallenges.length;
  const claimableNow = dailyChallenges.reduce((sum, def, i) => {
    if (completedChallengeIds.includes(def.id)) return sum;
    return getChallengeProgress(def, activeChallenges[i], snap) >= def.target ? sum + def.rewardCash : sum;
  }, 0);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      <View style={s.tileRow}>
        <Cell icon="star"    value={`${done}/${total}`}   label="Done" />
        <Cell icon="clock"   value={`${hh}h ${mm}m`}      label="Resets In" ink="warn" />
        <Cell icon="coins"   value={fmt(claimableNow)}    label="Ready"     ink="money" />
      </View>

      {dailyChallenges.length === 0 ? (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Title align="center">Loading Challenges</Title>
            <Caption align="center">Your daily challenges are being generated…</Caption>
          </View>
        </Panel>
      ) : (
        dailyChallenges.map((def, i) => {
          const claimed = completedChallengeIds.includes(def.id);
          const cur     = getChallengeProgress(def, activeChallenges[i], snap);
          const pct     = Math.min(cur / def.target, 1);
          const ready   = pct >= 1 && !claimed;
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
                    <Value size={15} numberOfLines={1} containerStyle={s.shrink}>{def.title}</Value>
                    <Chip label={def.difficulty} ink={DIFF_INK[def.difficulty] ?? 'soft'} />
                  </View>
                  <Caption size={12} numberOfLines={2}>{def.description}</Caption>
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
                <ValueSm size={13} ink="money">{fmt(def.rewardCash)}</ValueSm>
                <ValueSm size={13} ink="soft">+{def.rewardXP} XP</ValueSm>
                <View style={s.spacer} />
                <ValueSm size={13} ink={claimed ? 'good' : ready ? 'money' : 'muted'}>
                  {claimed ? 'Claimed' : ready ? 'Ready' : `${(pct * 100).toFixed(0)}%`}
                </ValueSm>
              </View>

              {ready && (
                <View style={s.claimWrap}>
                  <ClaimButton onPress={() => {
                    claimChallenge(def.id);
                    toast.show({
                      variant: 'success',
                      title: `${def.title} complete`,
                      subtitle: `+${fmt(def.rewardCash)} · +${def.rewardXP} XP`,
                    });
                  }} />
                </View>
              )}
            </Panel>
          );
        })
      )}

      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// STATS TAB
// ────────────────────────────────────────────────────────────────────────────
function NWChart({ history }: { history: { t: number; v: number }[] }) {
  if (history.length < 2) {
    return <Caption align="center" style={s.chartEmpty}>Building history… check back in 5 minutes</Caption>;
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
        <Label>Net Worth History</Label>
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
        <Caption size={11}>{history.length * 5}m ago → now</Caption>
        <Caption size={11}>{fmt(max)}</Caption>
      </View>
    </View>
  );
}

function StatsTab() {
  const money           = useGameStore(st => st.money).toNumber();
  const totalEarned     = useGameStore(st => st.totalEarned).toNumber();
  const ips             = useGameStore(st => st.incomePerSecond)().toNumber();
  const nw              = useGameStore(st => st.netWorth)();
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
  const totalProps      = Object.values(ownedProperties).reduce((sum, p) => sum + p.count, 0);

  // Session tracker — measure earned via totalEarned delta, not money
  // (money moves with spending; totalEarned only ever goes up)
  const [sessionStart] = useState(() => ({ totalEarned, time: Date.now() }));
  const sessionEarned  = Math.max(0, totalEarned - sessionStart.totalEarned);
  const sessionMins    = Math.max(1, Math.floor((Date.now() - sessionStart.time) / 60_000));

  // Property income share — full per-property formula (2^level, manager, enterprise)
  const propIps = PROPERTY_CATALOG.reduce((sum, p) => {
    const o = ownedProperties[p.id];
    if (!o || o.count === 0) return sum;
    return sum
      + p.baseIncome * o.count
      * Math.pow(2, o.upgradeLevel)
      * (o.hasManager ? 2 : 1)
      * (enterprises.includes(p.id) ? 25 : 1);
  }, 0);
  const subIps = Math.max(0, ips - propIps);
  const stockDivPerSec = STOCK_CATALOG.reduce((sum, stock) => {
    const held  = stockHoldings[stock.id] || 0;
    const price = stockPrices[stock.id]?.price ?? stock.basePrice;
    return sum + (held * price * stock.dividendPct) / 60;
  }, 0);
  const totalSourceIps = Math.max(propIps + subIps, 1);

  // Gated on net worth, matching prestige()'s actual check in prestigeSlice.ts
  // (it was totalEarned here before — money spent outside properties/stocks
  // isn't recovered in net worth, so a player could see "READY" here and have
  // the real prestige() call silently no-op).
  const PRESTIGE_THRESHOLD = 1_000_000_000;
  const needed        = Math.max(0, PRESTIGE_THRESHOLD - nw);
  const secsToPrestg  = ips > 0 ? needed / ips : Infinity;
  const prestgEta     = secsToPrestg === Infinity ? 'N/A'
    : secsToPrestg < 60   ? `${Math.ceil(secsToPrestg)}s`
    : secsToPrestg < 3600 ? `${Math.floor(secsToPrestg / 60)}m`
    : `${(secsToPrestg / 3600).toFixed(1)}h`;
  const prestgPct     = Math.min(nw / PRESTIGE_THRESHOLD, 1);
  const prestgReady   = nw >= PRESTIGE_THRESHOLD;

  const repInk: InkRole = reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad';
  const lvl = getPlayerLevel(xp);

  const statRows: { l: string; v: string; ink: InkRole }[] = [
    { l: 'Cash',            v: fmt(money),                            ink: 'money'   },
    { l: 'Total Earned',    v: fmt(totalEarned),                      ink: 'primary' },
    { l: 'Net Worth',       v: fmt(nw),                               ink: 'primary' },
    { l: 'Income / sec',    v: fmtIPS(ips),                           ink: 'good'    },
    { l: 'Income / hr',     v: '+' + fmt(ips * 3600),                 ink: 'good'    },
    { l: 'Properties',      v: String(totalProps),                    ink: 'primary' },
    { l: 'Sub-Businesses',  v: String(Object.keys(ownedSubs).length), ink: 'primary' },
    { l: 'Reputation',      v: `${Math.round(reputation)}/100`,       ink: repInk    },
    { l: 'Regions',         v: String(unlockedRegions.length),        ink: 'primary' },
    { l: 'Level',           v: `LVL ${lvl}`,                          ink: 'primary' },
    { l: 'Prestige',        v: `#${prestigeCount} · ${fmtMult(ps)}`,  ink: 'money'   },
    { l: 'Daily Streak',    v: `${streak} days`,                      ink: 'warn'    },
  ];

  const sources: { label: string; value: number; color: string }[] = [
    { label: 'Properties (base)',  value: propIps,        color: '#5EEAD4' },
    { label: 'Multipliers & Subs', value: subIps,         color: '#909CFF' },
    { label: 'Dividends / sec',    value: stockDivPerSec, color: '#FFD24A' },
  ];

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {/* Net worth hero */}
      <Panel padding={16} elevation="lg">
        <Label>Net Worth</Label>
        <T3D variant="hero" size={34} numberOfLines={1} adjustsFontSizeToFit>{fmt(nw)}</T3D>
        <Caption size={12}>{fmt(totalEarned)} total earned</Caption>
      </Panel>

      {netWorthHistory.length >= 2 && (
        <Panel padding={12}><NWChart history={netWorthHistory} /></Panel>
      )}

      <View style={s.tileRow}>
        <Cell icon="trending" value={`+${fmt(sessionEarned)}`}         label={`Session · ${sessionMins}m`} ink="good" />
        <Cell icon="coins"  value={`+${fmt(stockDivPerSec * 600)}`}  label="Div / 10 min"                ink="money" />
      </View>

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
            <Caption size={12} containerStyle={s.shrink} style={s.shrink}>{label}</Caption>
            <ValueSm size={13} color={color}>{fmtIPS(value)}</ValueSm>
          </View>
        ))}
      </Panel>

      {/* Prestige progress */}
      <Panel padding={12}>
        <View style={s.rowBetween}>
          <Label>Prestige Progress</Label>
          <ValueSm size={13} ink={prestgReady ? 'money' : 'muted'}>
            {prestgReady ? 'READY' : `ETA ${prestgEta}`}
          </ValueSm>
        </View>
        <Bar3D
          value={prestgPct}
          material={prestgReady ? 'gold' : ACCENT}
          height={20}
          label={`${fmt(totalEarned)} / ${fmt(PRESTIGE_THRESHOLD)}`}
          style={s.bar}
        />
      </Panel>

      {/* Stat grid */}
      <Panel flush title="Breakdown" titleIcon={<Icons.list size={18} color="#FFFFFF" />}>
        {statRows.map((r, i) => (
          <StatRow key={r.l} label={r.l} value={r.v} ink={r.ink} first={i === 0} />
        ))}
      </Panel>

      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// RIVALS TAB
// ────────────────────────────────────────────────────────────────────────────
function RivalsTab() {
  const nw            = useGameStore(st => st.netWorth)();
  const lastPrestigeAt = useGameStore(st => st.lastPrestigeAt);
  const ips           = useGameStore(st => st.incomePerSecond)().toNumber();
  const totalEarned   = useGameStore(st => st.totalEarned).toNumber();
  const prestigeCount = useGameStore(st => st.prestigeCount);
  const user          = useAuthStore(st => st.user);

  const [cloudBoard, setCloudBoard]     = useState<LeaderboardRow[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError,   setCloudError]   = useState(false);
  const [cloudFetched, setCloudFetched] = useState(false);
  const [trueRank, setTrueRank]         = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    setCloudLoading(true);
    setCloudError(false);
    setTrueRank(null);
    fetchLeaderboard()
      .then(({ rows, error }) => {
        setCloudBoard(rows);
        setCloudError(error);
        setCloudFetched(true);
        // Player wasn't in the top-100 window — look up their real global
        // rank instead of just silently appending them to a 101-row list.
        const inWindow = rows.some(r => r.username === (user.user_metadata?.username ?? ''));
        if (!error && rows.length > 0 && !inWindow) {
          fetchMyRank(nw).then(setTrueRank);
        }
      })
      .catch(() => { setCloudError(true); setCloudFetched(true); })
      .finally(() => setCloudLoading(false));
  }, [user?.id]);

  const playerUsername = user?.user_metadata?.username ?? 'You';
  // `glyph` is optional: only the seven simulated rivals have an industry to
  // draw. The player and every real cloud row fall back to `user`.
  type BoardEntry = { id: string; name: string; glyph?: GlyphName; title: string; nw: number; prestige: number; isPlayer: boolean };
  const player: BoardEntry = {
    id: 'player', name: playerUsername,
    title: 'Business Tycoon', nw, prestige: prestigeCount, isPlayer: true,
  };

  // Cloud mode is "we successfully fetched, whether or not it had rows" —
  // an empty top-100 (e.g. a brand new leaderboard) is still real cloud
  // data, not a reason to fall back to the simulated rivals.
  const isCloudMode = cloudFetched && !cloudError;

  let board: BoardEntry[];
  if (isCloudMode) {
    const cloudEntries = cloudBoard.map((e, i) => ({
      id: `cloud_${i}`, name: e.username ?? 'Anonymous',
      title: 'Empire Builder', nw: e.net_worth, prestige: e.prestige_count ?? 0,
      isPlayer: e.username === playerUsername,
    }));
    const alreadyIn = cloudEntries.some(e => e.isPlayer);
    board = alreadyIn ? cloudEntries : [...cloudEntries, player];
    board.sort((a, b) => b.nw - a.nw);
  } else {
    const rivals = RIVAL_CATALOG.map(r => ({
      id: r.id, name: r.name, glyph: r.glyph as GlyphName, title: r.title,
      nw: getRivalNW(r, lastPrestigeAt), prestige: 0, isPlayer: false,
    }));
    board = [...rivals, player].sort((a, b) => b.nw - a.nw);
  }

  const localRank    = board.findIndex(e => e.isPlayer) + 1;
  // When we looked up a true rank beyond the fetched window, prefer it —
  // localRank in that case is just "last position in a 101-row list", not
  // the player's real standing among every player.
  const playerRank  = trueRank ?? localRank;
  const abovePlayer = board[localRank - 2];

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

  /**
   * Medal material for the top three, neutral below.
   *
   * ⚠️ "Neutral" was `dim`, which `skin.ts` defines as "locked / unaffordable".
   * Everyone from 4th place down — including the player, most of the time —
   * therefore rendered as if their row were disabled. `steel` is the kit's
   * actual neutral raised surface, and it still reads as clearly not-a-medal
   * beside gold, slate and orange.
   */
  const rankMaterial = (rank: number): MaterialName =>
    rank === 1 ? 'gold' : rank === 2 ? 'slate' : rank === 3 ? 'orange' : 'steel';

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
            <Value size={16}>Your Rank</Value>
            <Caption size={12}>
              {trueRank !== null ? 'Global rank, across all players'
                : isCloudMode ? `of top ${board.length} globally`
                : `of ${board.length} competitors`}
            </Caption>
          </View>
          <View style={s.alignEnd}>
            <Label size={9}>Net Worth</Label>
            <ValueSm size={15}>{fmt(nw)}</ValueSm>
          </View>
        </View>

        {abovePlayer && !abovePlayer.isPlayer && (
          <Caption size={12} style={s.overtake}>
            Overtake {abovePlayer.name} in {etaStr}
          </Caption>
        )}
        {playerRank === 1 && (
          <ValueSm size={13} ink="money" style={s.overtake}>You're #1 — defend your empire.</ValueSm>
        )}
      </Panel>

      {prestigeCount > 0 && (
        <Panel padding={12}>
          <View style={s.itemHead}>
            <Slot3D size={40} material="gold" icon={<Icons.crown size={19} color="#FFFFFF" />} />
            <View style={s.shrink}>
              <Value size={14}>{prestigeCount} Prestige Run{prestigeCount > 1 ? 's' : ''}</Value>
              <Caption size={11}>Your rivals can't match your legacy.</Caption>
            </View>
          </View>
        </Panel>
      )}

      {cloudError && !cloudLoading && (
        <Panel padding={12}>
          <View style={s.itemHead}>
            <Slot3D size={40} material="gold" icon={<Icons.warning size={19} color="#FFFFFF" />} />
            <View style={s.shrink}>
              <Value size={14}>Cloud leaderboard unavailable</Value>
              <Caption size={11}>Showing the simulated rival board instead.</Caption>
            </View>
          </View>
        </Panel>
      )}

      <View style={s.leaderHead}>
        <T3D variant="heading" size={15} containerStyle={s.shrink}>Leaderboard</T3D>
        {cloudLoading
          ? <ActivityIndicator size="small" color="#FFFFFF" />
          : <Chip label={isCloudMode ? 'Global' : 'Simulated'} ink={isCloudMode ? 'good' : 'muted'} />}
      </View>

      <Panel flush>
        {board.map((entry, i) => {
          const rank = i + 1;
          // A player appended past the fetched window isn't really "#101" —
          // show their looked-up true rank instead of a meaningless local index.
          const displayRank = entry.isPlayer && trueRank !== null ? trueRank : rank;
          const rowMat: MaterialName = entry.isPlayer ? ACCENT : rankMaterial(rank);
          return (
            <Panel.Row key={entry.id} first={i === 0} style={entry.isPlayer ? s.playerRow : undefined}>
              <View style={s.boardRow}>
                <ValueSm size={14} ink={displayRank <= 3 ? 'money' : 'muted'} containerStyle={s.rankNum}>
                  #{displayRank}
                </ValueSm>
                <Slot3D
                  size={34}
                  material={rowMat}
                  icon={<Icon3D name={entry.glyph ?? 'user'} size={16} material={glyphOn(rowMat)} />}
                />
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
        })}
      </Panel>

      <Panel flush title="Income Pace" titleIcon={<Icons.income size={18} color="#FFFFFF" />} style={s.sectionGap}>
        <StatRow first label="Your income / sec"  value={fmtIPS(ips)}          ink="good" />
        <StatRow       label="Your income / hour" value={'+' + fmt(ips * 3600)} ink="good" />
        <StatRow       label="Total earned"       value={fmt(totalEarned)}      ink="money" />
      </Panel>

      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// ACHIEVEMENTS TAB
// ────────────────────────────────────────────────────────────────────────────
function AchievementsTab() {
  const unlocked = useGameStore(st => st.unlockedAchievements);
  const pct      = unlocked.length / ACHIEVEMENT_DEFS.length;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      <Panel padding={14} elevation="lg">
        <Label>Unlocked</Label>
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
        {ACHIEVEMENT_DEFS.map(def => {
          const done = unlocked.includes(def.id);
          return (
            <Panel
              key={def.id}
              padding={12}
              style={s.achCell}
              bodyStyle={s.achBody}
            >
              {/*
                ⚠️ An unearned achievement is `slate` with NO padlock. It was
                `dim` + `locked`, which is the exact defect the Daily Bonus
                calendar documents: `skin.ts` defines `dim` as "locked /
                unaffordable", so a grid of things you are actively working
                toward rendered as a wall of grey slabs, and the padlock said
                "you cannot have this" about the one screen whose whole job is
                to say "here is what to go and get". `done` is carried by gold
                plus the ink flip on the name and reward below.
              */}
              <Slot3D
                size={48}
                material={done ? 'gold' : 'slate'}
                icon={<Icon3D name={def.glyph} size={24} material={glyphOn(done ? 'gold' : 'slate')} />}
              />
              <ValueSm size={13} align="center" ink={done ? 'primary' : 'muted'} numberOfLines={2}>
                {def.name}
              </ValueSm>
              <Caption size={10} align="center" numberOfLines={2}>{def.description}</Caption>
              {def.reward > 0 && (
                <ValueSm size={13} ink={done ? 'money' : 'muted'}>+{fmt(def.reward)}</ValueSm>
              )}
            </Panel>
          );
        })}
      </View>

      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// STYLES
// ────────────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:    { flex: 1 },
  content: { padding: 12, gap: 12 },

  flex1:   { flex: 1 },
  shrink:  { flex: 1, minWidth: 0 },
  spacer:  { flex: 1 },
  alignEnd: { alignItems: 'flex-end', gap: 1 },

  // Hero
  heroWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  heroRow:  { flexDirection: 'row', gap: 6 },
  tabsWrap: { paddingHorizontal: 12, paddingBottom: 4 },

  // Cells
  cell:    { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 3 },
  tileRow: { flexDirection: 'row', gap: 8 },

  // Item cards
  itemHead:   { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bar:        { marginTop: 10 },
  rewardRow:  { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  claimWrap:  { marginTop: 10 },
  claimedDim: { opacity: 0.6 },
  emptyBox:   { alignItems: 'center', gap: 10, paddingVertical: 8 },
  sectionGap: { marginTop: 8, marginLeft: 4 },

  // Chips
  sysRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sysBar: { marginTop: 4 },
  chipWrap: { alignSelf: 'flex-start' },
  chip:     { paddingHorizontal: 7, paddingVertical: 3 },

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
