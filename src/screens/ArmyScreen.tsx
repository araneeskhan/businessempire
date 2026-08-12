import React, { useState, useMemo, useEffect } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { useScreenNow } from '../context/ClockContext';
import { useGameStore } from '../store/gameStore';
import { useToast } from '../components/ui';
import {
  Header3D, Tabs3D, Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Surface3D, Modal3D, Badge3D,
  Icon3D, T3D, Value, ValueSm, Caption, Label,
  type MaterialName, type InkRole, type GlyphName,
} from '../components/ui3d';
import { Icons, type IconName } from '../theme/icons';
import { fmt } from '../theme/tokens';
import {
  TROOP_CATALOG, TROOP_BY_ID, COMBAT_CLASSES, COUNTER_MATRIX,
  trainingCost, trainingDurationSec, counterHint, maxTrainable, TRAIN_GATE_LABEL,
  type TroopClassId, type CombatClassId,
} from '../data/troops';
import {
  emptyComposition, compositionTotal, compositionPower, resolveBattle, NO_MODS,
  WARDEN_HOME_DEFENSE, rngForBattle,
  type ArmyComposition, type SideMods,
} from '../data/combat';
import {
  barracksAt, hospitalAt, nextBarracks, nextHospital, unlockLevelFor, barracksQueueSlots,
  survivalChance, maxTreatable, TREAT_GATE_LABEL,
  MAX_BARRACKS_LEVEL, MAX_QUEUE_SLOTS, MAX_HOSPITAL_LEVEL,
} from '../data/facilities';
import {
  MILITARY_RESEARCH, RESEARCH_BY_ID, BRANCH_LABEL, BRANCH_BLURB, BRANCH_GATE,
  researchCost, researchDuration, researchSupplies, researchEffect, researchEffectDelta,
  researchTargetTotal, REDUCING_TARGETS,
  type MilitaryResearchDef, type ResearchBranch,
} from '../data/militaryResearch';
import { WARLORD_CATALOG, warlordLootPool, deriveGhostArmy, type GhostSource } from '../data/warlords';
import {
  healingCost, healingDurationSec, marchSupplyCost,
  SPY_INFLUENCE_PER_UNIT, type BattleReport, type TrainingBatch,
} from '../store/slices/armySlice';
import {
  HERO_CATALOG, HERO_BY_ID, RARITY_MATERIAL, RARITY_LABEL,
  MAX_STAR, LEVEL_CAP_BY_STAR, RECRUIT_SHARD_COST, EVOLVE_SHARD_COST, MAX_ACTIVE_HEROES,
  heroStatsAt, heroPowerOf, heroLevelUpCost, heroLevelUpCostRange,
  RECRUIT_COST, RECRUIT_FREE_INTERVAL_SEC, POOL_LABEL, SHARDS_PER_PULL,
  type HeroRarity, type RecruitPool,
} from '../data/heroes';
import { DESERTION_RATE_PER_MIN } from '../data/armyTick';
import { isShieldedUntil } from '../data/shield';
import { fetchLeaderboard, type LeaderboardRow } from '../hooks/useCloudSync';
import { toNumberSafe } from '../lib/num';

/**
 * Counts, not currency — power, troops and supplies must not render as $, and
 * must not carry cents either.
 *
 * Stripping the prefix off `fmt` was only half the job: its `abs < 1` branch
 * returns `toFixed(2)`, which is right for a cash balance and wrong for a
 * headcount — the Reports tab rendered "0.00" under "FALLEN". Below 1000 a
 * count is just its own digits; above that the K/M/B tiers still read better.
 */
const fmtN = (n: number) => {
  const v = Math.round(n);
  return Math.abs(v) < 1000 ? v.toLocaleString() : fmt(v, { noPrefix: true });
};

/** Renders a data-driven IconName field. Every catalog icon goes through this. */
function DataIcon({ icon, size = 20, color = '#FFFFFF' }: { icon: IconName; size?: number; color?: string }) {
  const Ic = Icons[icon];
  return <Ic size={size} color={color} />;
}

/**
 * The five troop classes as VECTOR glyphs.
 *
 * `TroopClassDef.icon` still points at `icon_troop_*.png`, and those bitmaps go
 * through `createImageGameIcon`, which fits each file with `resizeMode:
 * contain` — so the rendered glyph size is a function of each PNG's own aspect
 * ratio. These five are compared against each other constantly: down the
 * recruit list, across four queue bays at 12px, and in every battle report's
 * composition row. That is precisely the case CLAUDE.md says must be `Icon3D`.
 */
const TROOP_GLYPH: Record<TroopClassId, GlyphName> = {
  infantry: 'helmet',
  ranged:   'crosshair',
  raider:   'dagger',
  guard:    'shield',
  spy:      'spy',
};

/** A troop-class glyph at any size, always from the class's own material. */
function TroopIcon3D({ id, size = 20, material }: {
  id: TroopClassId; size?: number; material?: MaterialName;
}) {
  return <Icon3D name={TROOP_GLYPH[id]} size={size} material={material ?? TROOP_BY_ID[id].material} />;
}

/**
 * The stat ceiling across the whole catalogue, per stat.
 *
 * Recruit cards used to print six bare numbers per troop — thirty numbers down
 * the list — and a bare "90" answers nothing without the other four cards in
 * front of you. Normalising against the catalogue max turns each into a bar you
 * can compare by eye. Computed once from the data, so retuning a troop or
 * adding a class can never leave a hand-written denominator behind.
 */
const STAT_MAX = {
  attack:        Math.max(...TROOP_CATALOG.map(t => t.attack)),
  health:        Math.max(...TROOP_CATALOG.map(t => t.health)),
  defense:       Math.max(...TROOP_CATALOG.map(t => t.defense)),
  speed:         Math.max(...TROOP_CATALOG.map(t => t.speed)),
  range:         Math.max(...TROOP_CATALOG.map(t => t.range)),
  carryCapacity: Math.max(...TROOP_CATALOG.map(t => t.carryCapacity)),
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// SECTIONS
//
// Mirrors the EmpireScreen hub: a landing page of sector cards that drill down
// into full-screen content. Four sections, each self-contained:
//
//   barracks → recruit + upgrade the building that limits recruiting
//   hospital → treat the wounded + upgrade the building that limits treating
//   war      → everything about attacking (targets, espionage, reports)
//   research → the slow, permanent multipliers on all of the above
// ─────────────────────────────────────────────────────────────────────────────
type Section = 'barracks' | 'hospital' | 'war' | 'research' | 'heroes';

interface SectionDef {
  id: Section;
  icon: IconName;
  title: string;
  badge: string;
  desc: string;
  material: MaterialName;
}

const SECTIONS: SectionDef[] = [
  {
    id: 'barracks', icon: 'barracks', title: 'Barracks', badge: 'Recruitment',
    desc: 'Train Enforcers, Raiders, Sharpshooters and Wardens. Upgrade the barracks for more capacity, more queues and faster drilling.',
    material: 'blue',
  },
  {
    id: 'hospital', icon: 'hospital', title: 'Field Hospital', badge: 'Recovery',
    desc: 'Treat the wounded and return them to duty. Upgrade for more beds, faster recovery and a better survival rate.',
    material: 'green',
  },
  {
    id: 'war', icon: 'battle', title: 'War Room', badge: 'Combat',
    desc: 'Scout rivals, plan a raid, and read the after-action reports. Everything about attacking lives here.',
    material: 'red',
  },
  {
    id: 'research', icon: 'researchLab', title: 'Military Research', badge: 'Doctrine',
    desc: 'Permanent multipliers on attack, health, defense, speed, range, training and recovery. Costs money and real time.',
    material: 'purple',
  },
  {
    id: 'heroes', icon: 'crown', title: 'Heroes', badge: 'Command',
    desc: `Recruit commanders from shards and level them up. Equip up to ${MAX_ACTIVE_HEROES} to buff your whole army's Attack, Defense and Health.`,
    material: 'gold',
  },
];

const SECTION_LABEL: Record<Section, string> = {
  barracks: 'Barracks',
  hospital: 'Field Hospital',
  war: 'War Room',
  research: 'Military Research',
  heroes: 'Heroes',
};

/**
 * Warlord threat ramp — green (easy) through red (lethal).
 *
 * Tier 1 was `slate`. Grey is this skin's "unavailable" colour, so the two
 * EASIEST targets in the game — the ones a new commander should attack first —
 * rendered with grey medallions and grey rank chips, reading as locked content
 * rather than as a soft opening. Exactly the trap CrimeScreen hit when its
 * Execute button inherited a petty crime's slate tier material.
 *
 * Green says "low threat"; it never says "disabled" the way grey does, and it
 * makes the five tiers an actual escalating scale instead of "grey, then
 * colours".
 */
const TIER_MATERIAL: Record<number, MaterialName> = {
  1: 'green', 2: 'blue', 3: 'purple', 4: 'orange', 5: 'red',
};

// ─────────────────────────────────────────────────────────────────────────────
// BUTTON COLOUR RULE
//
// An action button's colour communicates AVAILABILITY, never category. A grey
// button reads as "you can't press this", so a perfectly usable action must
// never be grey just because its category happens to map to a neutral material.
// Category identity is already carried by the medallion, the chip and the
// header band.
//
//   can act        → its own accent (green/blue/red)
//   cannot act yet → 'dim' + a label saying WHY
// ─────────────────────────────────────────────────────────────────────────────
function actionMaterial(enabled: boolean, accent: MaterialName = 'green'): MaterialName {
  return enabled ? accent : 'dim';
}

// ── Shared bits ──────────────────────────────────────────────────────────────
function fmtDuration(ms: number) {
  const sec = Math.ceil(ms / 1000);
  if (sec <= 0)   return 'ready';
  if (sec < 60)   return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
}

/**
 * Live countdown. Deliberately its own component so the ticking clock only
 * re-renders this label — calling useScreenNow() at screen level would re-render
 * every list on the Army screen once a second, and this screen has four
 * concurrent timer sources.
 */
function Countdown({
  target, prefix = '', ink = 'soft', size = 11,
}: { target: number; prefix?: string; ink?: InkRole; size?: number }) {
  const now = useScreenNow();
  return <Caption size={size} ink={ink} numberOfLines={1}>{prefix}{fmtDuration(target - now)}</Caption>;
}

function Cell({ value, label, ink = 'primary' }: { value: string; label: string; ink?: InkRole }) {
  return (
    <Well style={s.flex1} contentStyle={s.cell}>
      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label size={9} align="center" numberOfLines={1}>{label}</Label>
    </Well>
  );
}

/**
 * `compact` is for chips that sit BESIDE a primary label rather than on their
 * own line — currently the section cards' category tag. Surface3D is
 * `grow={false}` (flexShrink 0), so in a tight row the chip never yields and
 * the title next to it is the only thing that can clip. A point smaller with
 * tighter padding gives the title back ~14px and reads as correct hierarchy.
 * The other 17 call sites keep the standard size — they're standalone status
 * chips (VICTORY/DEFEAT, rarity, intel tier), not competing with a title.
 */
function Chip({ label, material = 'slate', compact = false }: {
  label: string; material?: MaterialName; compact?: boolean;
}) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false}
      contentStyle={compact ? s.chipCompact : s.chip}>
      <T3D variant="label" size={compact ? 8 : 9} stroke={0} numberOfLines={1}>{label}</T3D>
    </Surface3D>
  );
}

function SectionTitle({ title, action }: { title: string; action?: string }) {
  return (
    <View style={s.sectionRow}>
      <T3D variant="heading" size={15} containerStyle={s.shrink} numberOfLines={1}>{title}</T3D>
      {!!action && <Caption size={11}>{action}</Caption>}
    </View>
  );
}

function CompositionRow({ army, empty = '—' }: { army: ArmyComposition; empty?: string }) {
  const parts = COMBAT_CLASSES.filter(id => (army[id] ?? 0) > 0);
  if (parts.length === 0) return <Caption size={11}>{empty}</Caption>;
  return (
    <View style={s.compRow}>
      {parts.map(id => (
        <View key={id} style={s.compItem}>
          <TroopIcon3D id={id} size={13} />
          <Caption size={11}>{army[id].toLocaleString()}</Caption>
        </View>
      ))}
    </View>
  );
}

/** Quick-pick jumps offered above the stepper, smallest first. */
const QUANTITY_PRESETS = [10, 50, 100] as const;

/**
 * Quantity picker: presets on top, fine adjustment underneath.
 *
 * The old control was `− [n] + Max` at step 10 and nothing else, so every
 * quantity between 10 and the cap was either a dozen taps on `+` or the whole
 * cap. Presets cover the middle, `Max` covers the top, `±` covers the rest.
 *
 * A preset above what the player can afford is DIMMED rather than hidden:
 * disappearing buttons make the row jump around as money changes, and "100 is
 * out of reach right now" is itself information worth showing.
 */
function Stepper({
  value, onChange, max, step = 10,
}: { value: number; onChange: (n: number) => void; max: number; step?: number }) {
  return (
    <View style={s.stepperWrap}>
      <View style={s.presetRow}>
        {QUANTITY_PRESETS.map(p => {
          const reachable = p <= max;
          return (
            <Btn3D
              key={p}
              label={`${p}`}
              size="sm"
              style={s.flex1}
              material={reachable ? (value === p ? 'green' : 'slate') : 'dim'}
              muted={!reachable}
              disabled={!reachable}
              onPress={() => onChange(p)}
            />
          );
        })}
        <Btn3D
          label="MAX"
          size="sm"
          style={s.flex1}
          material={max > 0 ? (value === max && max > 0 ? 'green' : 'blue') : 'dim'}
          muted={max <= 0}
          disabled={max <= 0}
          onPress={() => onChange(max)}
        />
      </View>
      <View style={s.stepper}>
        <IconBtn3D icon={<Icons.minus size={14} color="#FFFFFF" />} size={30} material="slate"
          accessibilityLabel={`Fewer, minus ${step}`}
          onPress={() => onChange(Math.max(0, value - step))} />
        <View style={s.stepperVal}>
          <Value size={16} align="center" numberOfLines={1} adjustsFontSizeToFit>
            {value.toLocaleString()}
          </Value>
        </View>
        <IconBtn3D icon={<Icons.plus size={14} color="#FFFFFF" />} size={30} material="blue"
          accessibilityLabel={`More, plus ${step}`}
          onPress={() => onChange(Math.min(max, value + step))} />
      </View>
    </View>
  );
}

/**
 * Live progress bar for an in-flight batch (training / healing / research).
 * `totalMs` is recomputed from the current speed multiplier rather than
 * stored at creation time — a deliberate approximation (no schema change,
 * no save-migration risk) that's indistinguishable from exact in practice,
 * since the only consequence of drift is a fractionally-off fill percentage
 * on a bar that's cosmetic, never read by any gating logic.
 */
function BatchProgress({
  completesAt, totalMs, material = 'gold',
}: { completesAt: number; totalMs: number; material?: MaterialName }) {
  const now = useScreenNow(1000);
  const remaining = Math.max(0, completesAt - now);
  const pct = totalMs > 0 ? Math.min(1, Math.max(0, 1 - remaining / totalMs)) : 1;
  return <Bar3D value={pct} material={material} height={10} style={s.mt6} />;
}

/** A disabled button showing a live "ready in Xm" countdown as its own label. */
function CooldownButton({ readyAt }: { readyAt: number }) {
  const now = useScreenNow(1000);
  return (
    <Btn3D
      label={`Ready in ${fmtDuration(Math.max(0, readyAt - now))}`}
      material="dim" muted disabled fullWidth style={s.mt8}
    />
  );
}

/**
 * One queue slot: a filled batch, an empty bay, or a bay this tier hasn't
 * bought yet. Its own component because the filled state needs a live
 * countdown, and only this slot should re-render for it.
 */
function QueueSlot({
  batch, index, speed, onCancel,
}: {
  batch?: TrainingBatch;
  index: number;
  speed: number;
  onCancel: (i: number) => void;
}) {
  if (!batch) {
    return (
      <Well style={s.queueBay} contentStyle={s.queueBayInner}>
        <Icon3D name="upgrade" size={15} material="slate" flat />
        <Label size={8} align="center">Empty</Label>
      </Well>

    );
  }

  const def = TROOP_BY_ID[batch.classId];
  const totalMs = trainingDurationSec(batch.classId, batch.count, speed) * 1000;

  // ── Why this stacks instead of sitting in a row ──────────────────────────
  // A maxed barracks shows FOUR bays side by side. On a 360dp phone that is
  // ~54px of inner width each, and the old head row asked for a 30px medallion
  // + a 24px cancel button + 12px of gaps = 66px. The label column was handed
  // NEGATIVE space, so "×20" and the countdown wrapped one character per line
  // and the cancel button sat on top of the medallion.
  //
  // Nothing here may assume it has room for two things side by side except the
  // medallion and the cancel button, which together are 44px — the only pair
  // that fits with margin to spare. Everything else gets the full width.
  return (
    <Well style={s.queueBay} contentStyle={s.queueBayFilled}>
      <View style={s.queueHead}>
        <Slot3D size={24} material={def.material} icon={<TroopIcon3D id={batch.classId} size={13} material="paper" />} />
        <View style={s.flex1} />
        <IconBtn3D
          icon={<Icons.close size={10} color="#FFFFFF" />}
          size={20}
          material="red"
          onPress={() => onCancel(index)}
          accessibilityLabel={`Cancel ${batch.count} ${def.name}`}
        />
      </View>
      <ValueSm size={11} align="center" numberOfLines={1} adjustsFontSizeToFit>
        ×{batch.count.toLocaleString()}
      </ValueSm>
      <Countdown target={batch.completesAt} size={9} />
      <BatchProgress completesAt={batch.completesAt} totalMs={totalMs} material={def.material} />
    </Well>
  );
}

/** A locked queue bay, with the tier that opens it. */
function LockedBay({ level }: { level: number }) {
  return (
    // The four bays are a single compared strip — filled, empty and locked all
    // sit side by side, so the lock has to be the same KIND of mark as the
    // troop glyph two bays over, not a bitmap with its own optical weight.
    <Well style={s.queueBay} contentStyle={s.queueBayInner}>
      <Icon3D name="locked" size={15} material="dim" flat />
      <Label size={8} align="center" numberOfLines={1}>Barracks L{level}</Label>
    </Well>
  );
}

/** The barracks tier at which an Nth queue slot first exists (0 = never). */
function tierForQueueSlot(n: number): number {
  for (let L = 1; L <= MAX_BARRACKS_LEVEL; L++) {
    if (barracksQueueSlots(L) >= n) return L;
  }
  return 0;
}

/**
 * "Strong vs X · Weak vs Y", derived from COUNTER_MATRIX via the data layer —
 * never typed out, so it cannot drift when the matrix is retuned.
 *
 * Wardens sit outside the counter triangle and get an honest statement of what
 * they ARE instead of two empty lists.
 */
/** One "▲ beats X" / "▼ loses to X" pill, with the opposing class's own glyph. */
function MatchupPill({ id, good }: { id: CombatClassId; good: boolean }) {
  return (
    <Surface3D
      material={good ? 'green' : 'red'}
      radius={8} depth={2} stroke={1.5} grow={false}
      contentStyle={s.matchPill}
    >
      <T3D variant="label" size={9} stroke={0}>{good ? '▲' : '▼'}</T3D>
      <Icon3D name={TROOP_GLYPH[id]} size={12} material="paper" flat />
      <T3D variant="label" size={9} stroke={0} numberOfLines={1}>{TROOP_BY_ID[id].name}</T3D>
    </Surface3D>
  );
}

/**
 * The counter triangle, as PILLS rather than a sentence.
 *
 * This is the single most decision-relevant fact on a recruit card — it is
 * worth ±25% damage in `COUNTER_MATRIX` — and it used to be the least visible
 * thing on it: an 11px two-line caption in the same weight as the flavour text
 * directly above. Read down five cards, the player was parsing ten class names
 * out of prose.
 *
 * Still derived from `counterHint()`, never typed out, so it cannot drift when
 * the matrix is retuned. Wardens sit outside the ring and get an honest
 * statement of what they ARE instead of two empty lists.
 */
function CounterHintRow({ id }: { id: TroopClassId }) {
  if (id === 'spy') {
    return (
      <Caption size={11} style={s.mt6} numberOfLines={2}>
        Never fights in a battle. Only ever killed by other Operatives.
      </Caption>
    );
  }

  const { beats, losesTo } = counterHint(id as CombatClassId);
  if (beats.length === 0 && losesTo.length === 0) {
    return (
      <View style={[s.matchRow, s.mt6]}>
        <Surface3D material="blue" radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.matchPill}>
          <Icon3D name="shield" size={12} material="paper" flat />
          <T3D variant="label" size={9} stroke={0}>
            +{Math.round((WARDEN_HOME_DEFENSE - 1) * 100)}% DEF AT HOME
          </T3D>
        </Surface3D>
        <Caption size={10} ink="soft" containerStyle={s.shrink} numberOfLines={2}>
          Outside the counter ring — pure staying power
        </Caption>
      </View>
    );
  }

  return (
    <View style={[s.matchRow, s.mt6]}>
      {beats.map(x => <MatchupPill key={`b-${x}`} id={x} good />)}
      {losesTo.map(x => <MatchupPill key={`l-${x}`} id={x} good={false} />)}
    </View>
  );
}

/** Live "stockpile empty in …" — its own component so only this label ticks. */
function EmptyIn({ seconds }: { seconds: number }) {
  useScreenNow(1000);
  return <ValueSm size={12} ink="bad">Stockpile empty in {fmtDuration(seconds * 1000)}</ValueSm>;
}

/** A green "+95 bunks" style delta between the current tier and the next. */
function DeltaChip({ from, to, fmtVal, lowerIsBetter = false }: {
  from: number; to: number; fmtVal: (n: number) => string; lowerIsBetter?: boolean;
}) {
  if (from === to) return null;
  const better = lowerIsBetter ? to < from : to > from;
  const diff = to - from;
  return (
    <Chip
      label={`${diff > 0 ? '+' : ''}${fmtVal(diff)}`}
      material={better ? 'green' : 'red'}
    />
  );
}

/** Shared "upgrade this building" card — same shape for barracks and hospital. */
function FacilityCard({
  icon, tierName, level, maxLevel, blurb, rows, nextRows, upgradeCost, upgradeSec,
  canAfford, atMax, material, activeUpgrade, onUpgrade, onCancelUpgrade,
}: {
  icon: IconName; tierName: string; level: number; maxLevel: number; blurb: string;
  rows: { label: string; value: string }[];
  nextRows: { label: string; value: string }[] | null;
  upgradeCost: number | null;
  /** Real seconds the NEXT upgrade takes — shown on the buy button. */
  upgradeSec: number | null;
  canAfford: boolean; atMax: boolean; material: MaterialName;
  /** Present while an upgrade is queued — replaces the buy button with progress. */
  activeUpgrade: { toLevel: number; completesAt: number } | null;
  onUpgrade: () => void;
  onCancelUpgrade: () => void;
}) {
  const FacilityIcon = Icons[icon];
  return (
    <Panel padding={12} title={`${tierName} — Level ${level}`} headerTone={material}>
      <View style={s.row}>
        <Slot3D size={46} material={material}
          icon={<FacilityIcon size={22} color="#FFFFFF" />} />
        <View style={s.shrink}>
          <Caption size={11} numberOfLines={3}>{blurb}</Caption>
          <Bar3D
            value={level / maxLevel}
            material={material}
            label={`Tier ${level} of ${maxLevel}`}
            height={18}
            style={s.mt4}
          />
        </View>
      </View>

      <Well contentStyle={s.wellPad} style={s.mt10}>
        {rows.map((r, i) => (
          <View key={r.label} style={s.rowBetween}>
            <Caption size={11}>{r.label}</Caption>
            <View style={s.upgradeVal}>
              <ValueSm size={12}>{r.value}</ValueSm>
              {nextRows && nextRows[i] && nextRows[i].value !== r.value && (
                <>
                  <Caption size={11} ink="soft">→</Caption>
                  <ValueSm size={12} ink="good">{nextRows[i].value}</ValueSm>
                </>
              )}
            </View>
          </View>
        ))}
      </Well>

      {atMax ? (
        <Well contentStyle={s.wellPad} style={s.mt8}>
          <ValueSm size={12} align="center" ink="money">Fully upgraded</ValueSm>
        </Well>
      ) : activeUpgrade ? (
        <>
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <View style={s.rowBetween}>
              <ValueSm size={12}>Upgrading to Level {activeUpgrade.toLevel}</ValueSm>
              <Countdown target={activeUpgrade.completesAt} prefix="Ready in " ink="warn" />
            </View>
            <BatchProgress
              completesAt={activeUpgrade.completesAt}
              totalMs={(upgradeSec ?? 0) * 1000}
              material={material}
            />
          </Well>
          <Btn3D
            label="Abort upgrade — no refund"
            material="red" size="sm" fullWidth style={s.mt8}
            onPress={onCancelUpgrade}
          />
        </>
      ) : (
        <Btn3D
          label={canAfford
            ? `Upgrade — ${fmt(upgradeCost ?? 0)} · ${fmtDuration((upgradeSec ?? 0) * 1000)}`
            : `Need ${fmt(upgradeCost ?? 0)}`}
          material={actionMaterial(canAfford, material)}
          muted={!canAfford}
          disabled={!canAfford}
          fullWidth
          glow={canAfford}
          style={s.mt8}
          onPress={onUpgrade}
        />
      )}
    </Panel>
  );
}

// ── HERO ─────────────────────────────────────────────────────────────────────
/**
 * One-time welcome shown the first time a player opens the Army tab.
 *
 * The onboarding tutorial (CoachmarkOverlay) never mentions Army at all — it
 * ends previewing Crime at Lv 10, and Army is a whole separate level-gated
 * system (Lv 15) that could be opened hours or days later with zero
 * introduction. Reuses SECTIONS' own icon/title/material/desc rather than
 * writing new copy, so this can never drift from what the section cards
 * themselves say.
 */
function ArmyIntroModal() {
  const seen = useGameStore(st => st.armyIntroSeen);
  const dismiss = useGameStore(st => st.dismissArmyIntro);
  // ArmyScreen stays mounted after its first visit, and a <Modal> portals to
  // the root rather than into the container the navigator hides — so leaving
  // this tab with the intro still up carried it over the next tab.
  const isFocused = useIsFocused();
  if (seen || !isFocused) return null;

  return (
    <Modal3D
      visible
      onClose={dismiss}
      title="Welcome to the Army"
      titleIcon={<Icons.swords size={20} color="#FFFFFF" />}
      headerTone="orange"
      tone="steel"
      scrollable
      maxWidth={420}
      footer={<Btn3D label="Let's go!" material="orange" size="lg" fullWidth glow onPress={dismiss} />}
    >
      <Caption size={12} style={s.mt8}>
        A fifth loop on top of your empire: train troops, raid rivals, and loot their cash.
      </Caption>
      {SECTIONS.map(def => (
        <View key={def.id} style={[s.row, s.mt10]}>
          <Slot3D size={38} material={def.material} icon={<DataIcon icon={def.icon} size={18} />} />
          <View style={s.shrink}>
            <ValueSm size={13}>{def.title}</ValueSm>
            <Caption size={11} numberOfLines={2}>{def.desc}</Caption>
          </View>
        </View>
      ))}
    </Modal3D>
  );
}

function ArmyHero() {
  const armyPower        = useGameStore(st => st.armyPower);
  const troopsInBarracks = useGameStore(st => st.troopsInBarracks);
  const supplies         = useGameStore(st => st.supplies);
  const suppliesPerSec   = useGameStore(st => st.suppliesPerSec);
  const armyUpkeepPerSec = useGameStore(st => st.armyUpkeepPerSec);

  const net = suppliesPerSec() - armyUpkeepPerSec();
  const netInk: InkRole = net > 0 ? 'good' : net < 0 ? 'bad' : 'soft';

  return (
    <View style={s.heroWrap}>
      <Panel padding={10}>
        <View style={s.heroRow}>
          <Cell value={fmtN(armyPower())} label="Power" ink="warn" />
          {/* No "/cap" — there is no ceiling on total troops held, only on the
              size of a single training batch (see Barracks). */}
          <Cell value={fmtN(troopsInBarracks())} label="Troops" />
          <Cell value={fmtN(Math.floor(supplies))} label="Supplies" ink="money" />
          <Cell value={`${net >= 0 ? '+' : ''}${net.toFixed(1)}/s`} label="Net supply" ink={netInk} />
        </View>
      </Panel>
    </View>
  );
}

/**
 * New-player shield status. Only renders while actually shielded — once it
 * lapses (naturally, or by attacking) it disappears rather than switching to
 * some "shield expired" state, matching StarvationBanner's convention of
 * only ever showing up when there's something to say.
 */
function ShieldBanner() {
  const shieldUntilFn = useGameStore(st => st.shieldUntil);
  const now = useScreenNow(1000);
  const until = shieldUntilFn();
  if (!isShieldedUntil(until, now)) return null;

  return (
    <View style={s.heroWrap}>
      <Panel padding={10}>
        <View style={s.row}>
          <Slot3D size={34} material="blue" icon={<Icons.locked size={16} color="#FFFFFF" />} />
          <View style={s.shrink}>
            <ValueSm size={12} ink="good" numberOfLines={1}>New-player shield active</ValueSm>
            <Caption size={11}>
              Protected from raids for {fmtDuration(until! - now)} more — launching your own
              attack ends it early.
            </Caption>
          </View>
        </View>
      </Panel>
    </View>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 1 — BARRACKS
// ═════════════════════════════════════════════════════════════════════════════
function BarracksSection() {
  const [tab, setTab] = useState<'train' | 'upgrade'>('train');
  const trainingQueue = useGameStore(st => st.trainingQueue);
  const now = useScreenNow(5_000);
  const readyBadge = trainingQueue.filter(b => b.completesAt <= now).length;

  return (
    <View style={s.flex1}>
      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={[
            { key: 'train', label: 'Train Troops', badge: readyBadge },
            { key: 'upgrade', label: 'Upgrade Barracks' },
          ]}
          active={tab}
          onChange={k => setTab(k as 'train' | 'upgrade')}
          material="blue"
        />
      </View>
      {tab === 'train' ? <TrainTroopsTab /> : <BarracksUpgradeTab />}
    </View>
  );
}

function TrainTroopsTab() {
  const toast = useToast();
  const troops           = useGameStore(st => st.troops);
  const trainingQueue    = useGameStore(st => st.trainingQueue);
  const money            = useGameStore(st => st.money);
  const supplies         = useGameStore(st => st.supplies);
  const barracksLevel    = useGameStore(st => st.barracksLevel);
  const trainTroops      = useGameStore(st => st.trainTroops);
  const cancelTraining   = useGameStore(st => st.cancelTraining);
  const maxBatchSize     = useGameStore(st => st.maxBatchSize);
  const troopsInBarracks = useGameStore(st => st.troopsInBarracks);
  const suppliesCap      = useGameStore(st => st.suppliesCap);
  const suppliesPerSec   = useGameStore(st => st.suppliesPerSec);
  const armyUpkeepPerSec = useGameStore(st => st.armyUpkeepPerSec);
  const queueSlots       = useGameStore(st => st.queueSlots);
  const trainSpeedMult   = useGameStore(st => st.trainSpeedMult);
  const isTroopUnlocked  = useGameStore(st => st.isTroopUnlocked);

  const [counts, setCounts] = useState<Record<string, number>>({});

  // No cap on the roster — `batchCap` limits a SINGLE training run only, and
  // is independent of what's already queued or already home. Run the same
  // slot again once it frees up to keep growing past it.
  const batchCap = maxBatchSize();
  const slots    = queueSlots();
  const slotsFull = trainingQueue.length >= slots;
  const speed    = trainSpeedMult();
  const upkeep   = armyUpkeepPerSec();
  const prod     = suppliesPerSec();
  const net      = prod - upkeep;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {/*
        Logistics as three READOUTS plus one bar, not four label/value rows in
        three different formats. The numbers here answer three separate
        questions — how big is the army, how big a batch can I start, how much
        kit do I have — and putting them in `Cell`s matches how the same three
        facts already read in the Army hero strip one screen up.
      */}
      <Panel padding={12} title="Logistics"
        titleIcon={<Icon3D name="truck" size={18} material="paper" flat />}>
        <View style={s.heroRow}>
          <Cell value={fmtN(troopsInBarracks())} label="Troops held" />
          <Cell value={fmtN(batchCap)} label="Max per batch" ink="warn" />
          <Cell value={`${trainingQueue.length}/${slots}`} label="Queues busy"
            ink={slotsFull ? 'bad' : 'good'} />
        </View>
        <View style={s.mt8}>
          <Bar3D
            value={suppliesCap() > 0 ? supplies / suppliesCap() : 0}
            material="gold"
            label={`${fmtN(Math.floor(supplies))} / ${fmtN(suppliesCap())} supplies`}
            height={22}
          />
        </View>
        {/* Net rate in per-MINUTE units. Upkeep is authored per minute and a
            supply swing reads as a rounding error at /s (−0.05/s vs −3.1/min). */}
        <View style={[s.rowBetween, s.mt8]}>
          <Caption size={11} containerStyle={s.shrink} numberOfLines={2}>
            Empire makes {(prod * 60).toFixed(1)}/min · army eats {(upkeep * 60).toFixed(1)}/min
          </Caption>
          <Chip
            label={`${net >= 0 ? '+' : ''}${(net * 60).toFixed(1)}/min`}
            material={net > 0 ? 'green' : net < 0 ? 'red' : 'slate'}
          />
        </View>
      </Panel>

      {net < 0 && (
        <Panel padding={12} title="Supply crisis" headerTone="red">
          <View style={s.row}>
            <Slot3D size={38} material="red" icon={<Icons.warning size={18} color="#FFFFFF" />} />
            <View style={s.shrink}>
              {supplies <= 0
                ? <ValueSm size={12} ink="bad">Stockpile empty — troops are deserting now</ValueSm>
                : <EmptyIn seconds={supplies / -net} />}
              <Caption size={11}>
                Deserters leave cheapest-first, {Math.round(DESERTION_RATE_PER_MIN * 100)}% of the roster per minute,
                until upkeep fits production again.
              </Caption>
            </View>
          </View>
        </Panel>
      )}

      <SectionTitle title="Training queues" action={`${trainingQueue.length} of ${slots} in use`} />
      <View style={s.queueStrip}>
        {Array.from({ length: MAX_QUEUE_SLOTS }, (_, i) => {
          if (i < slots) {
            return (
              <QueueSlot
                key={`bay-${i}`}
                batch={trainingQueue[i]}
                index={i}
                speed={speed}
                onCancel={idx => {
                  cancelTraining(idx);
                  toast.show({ variant: 'warning', title: 'Batch cancelled', subtitle: 'Half the cash refunded' });
                }}
              />
            );
          }
          return <LockedBay key={`bay-${i}`} level={tierForQueueSlot(i + 1)} />;
        })}
      </View>

      <SectionTitle title="Recruit" action={`up to ${batchCap.toLocaleString()} per batch`} />
      {TROOP_CATALOG.map(def => {
        const unlocked = isTroopUnlocked(def.id);
        const reqLevel = unlockLevelFor(def.id);
        const n = counts[def.id] ?? 0;
        const cost = trainingCost(def.id, n);
        const affordable = !money.lt(cost.money) && supplies >= cost.supplies;
        const canTrain = unlocked && !slotsFull && n > 0 && n <= batchCap && affordable;

        const per = trainingCost(def.id, 1);
        // Cap AND the reason for it come from the domain layer — the component
        // never recomputes an affordability rule (§2).
        const { max: maxN, gate } = maxTrainable(def.id, batchCap, toNumberSafe(money), supplies);

        /**
         * Why the button is dim. A dead-end disabled control is the single most
         * confusing thing this screen could ship: four independent gates can
         * block a batch and only one of them is ever the real answer.
         */
        const blocker =
          slotsFull       ? 'Every training queue is busy'
          : n === 0       ? (maxN > 0 ? `You can afford up to ${maxN.toLocaleString()}` : TRAIN_GATE_LABEL[gate])
          : n > batchCap  ? `Max ${batchCap.toLocaleString()} per batch`
          : supplies < cost.supplies ? `Short ${Math.ceil(cost.supplies - supplies).toLocaleString()} supplies`
          : money.lt(cost.money)     ? `Short ${fmt(cost.money - toNumberSafe(money))}`
          : null;

        // Locked classes are a one-line upgrade pointer, not a full card.
        if (!unlocked) return <LockedTroopRow key={def.id} id={def.id} reqLevel={reqLevel} />;

        const held = troops[def.id] ?? 0;
        return (
          <Panel key={def.id} padding={12} headerTone={def.material}
            title={def.name}
            titleIcon={<TroopIcon3D id={def.id} size={18} material="paper" />}
            titleRight={<Chip label={`${held.toLocaleString()} HELD`} material={held > 0 ? 'green' : 'slate'} />}>

            <Caption size={11} numberOfLines={2}>{def.flavour}</Caption>

            <CounterHintRow id={def.id} />

            <View style={s.statStrip}>
              <StatPip label="ATK"  value={def.attack}        max={STAT_MAX.attack}        material={def.material} />
              <StatPip label="HP"   value={def.health}        max={STAT_MAX.health}        material={def.material} />
              <StatPip label="DEF"  value={def.defense}       max={STAT_MAX.defense}       material={def.material} />
              <StatPip label="SPD"  value={def.speed}         max={STAT_MAX.speed}         material={def.material} />
              <StatPip label="RNG"  value={def.range}         max={STAT_MAX.range}         material={def.material} />
              <StatPip label="HAUL" value={def.carryCapacity} max={STAT_MAX.carryCapacity} material={def.material} money />
            </View>

            <View style={s.mt10}>
              <Stepper value={n} max={maxN} step={10}
                onChange={v => setCounts(c => ({ ...c, [def.id]: v }))} />
            </View>

            {/*
              The bill, as a table rather than a run-on sentence.
              It used to be one caption that changed SHAPE with the count —
              "$2.5K + 20 kit each" at zero, "$50.0K + 400 kit · 4m" above it —
              so the numbers moved every time the stepper did and none of them
              was labelled. Now the rows are fixed, and each value tints red
              exactly when that resource is the one you are short of.
            */}
            <Well contentStyle={s.wellPad} style={s.mt8}>
              <View style={s.rowBetween}>
                <Caption size={11}>Cash</Caption>
                <ValueSm size={12} ink={n > 0 && money.lt(cost.money) ? 'bad' : 'money'}>
                  {n > 0 ? fmt(cost.money) : `${fmt(per.money)} ea`}
                </ValueSm>
              </View>
              <View style={[s.rowBetween, s.mt4]}>
                <Caption size={11}>Kit</Caption>
                <ValueSm size={12} ink={n > 0 && supplies < cost.supplies ? 'bad' : 'primary'}>
                  {n > 0 ? cost.supplies.toLocaleString() : `${per.supplies} ea`}
                </ValueSm>
              </View>
              <View style={[s.rowBetween, s.mt4]}>
                <Caption size={11}>Time</Caption>
                <ValueSm size={12} ink={n > 0 ? 'warn' : 'soft'}>
                  {fmtDuration(trainingDurationSec(def.id, Math.max(1, n), speed) * 1000)}
                  {n > 0 ? '' : ' ea'}
                </ValueSm>
              </View>
            </Well>

            <Btn3D
              label={canTrain ? `Train ${n.toLocaleString()}` : 'Train'}
              material={actionMaterial(canTrain, 'green')}
              muted={!canTrain}
              disabled={!canTrain}
              glow={canTrain}
              fullWidth
              style={s.mt8}
              accessibilityLabel={`Train ${n} ${def.name}`}
              onPress={() => {
                if (trainTroops(def.id, n)) {
                  toast.show({ variant: 'success', title: 'Recruitment started', subtitle: `${n.toLocaleString()}× ${def.name}` });
                  setCounts(c => ({ ...c, [def.id]: 0 }));
                }
              }}
            />
            {/*
              Never a dead-end dim button — always say which gate blocked it.
              But "you can afford up to 109" is not a BLOCK, it is an invitation:
              nothing is wrong, the player simply has not picked a number yet.
              It used to render in warn amber like the genuine shortfalls, so a
              perfectly healthy card looked like it had a problem.
            */}
            {!!blocker && (
              <Caption size={11} ink={n === 0 && maxN > 0 ? 'soft' : 'warn'}
                align="center" style={s.mt4}>{blocker}</Caption>
            )}
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

function BarracksUpgradeTab() {
  const toast = useToast();
  const money           = useGameStore(st => st.money);
  const barracksLevel   = useGameStore(st => st.barracksLevel);
  const activeUpgrade   = useGameStore(st => st.activeBarracksUpgrade);
  const upgradeBarracks = useGameStore(st => st.upgradeBarracks);
  const cancelUpgrade   = useGameStore(st => st.cancelBarracksUpgrade);

  const cur  = barracksAt(barracksLevel);
  const next = nextBarracks(barracksLevel);
  const atMax = !next;
  const canAfford = !!next && !money.lt(next.upgradeCost);

  const rowsFor = (d: typeof cur) => [
    { label: 'Max batch size',  value: d.maxBatchSize.toLocaleString() },
    { label: 'Training queues', value: String(d.queueSlots) },
    { label: 'Training time',   value: `${Math.round(d.trainTimeMult * 100)}%` },
    { label: 'Supply stockpile', value: fmtN(d.supplyCap) },
  ];

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <FacilityCard
        icon={cur.icon}
        tierName={cur.name}
        level={barracksLevel}
        maxLevel={MAX_BARRACKS_LEVEL}
        blurb={cur.blurb}
        rows={rowsFor(cur)}
        nextRows={next ? rowsFor(next) : null}
        upgradeCost={next?.upgradeCost ?? null}
        upgradeSec={next?.upgradeSec ?? null}
        canAfford={canAfford}
        atMax={atMax}
        material="blue"
        activeUpgrade={activeUpgrade}
        onUpgrade={() => {
          if (upgradeBarracks()) {
            toast.show({ variant: 'success', title: 'Barracks upgrade started', subtitle: next?.name });
          }
        }}
        onCancelUpgrade={() => {
          cancelUpgrade();
          toast.show({ variant: 'warning', title: 'Upgrade aborted', subtitle: 'No refund' });
        }}
      />

      {/* What the next tier actually buys, as signed deltas. A current-vs-next
          table alone makes the player do the subtraction. */}
      {next && (
        <Panel padding={12} title={`Next: ${next.name}`} headerTone="blue">
          <View style={s.deltaWrap}>
            <DeltaChip from={cur.maxBatchSize} to={next.maxBatchSize}
              fmtVal={n => `${n.toLocaleString()} max batch`} />
            <DeltaChip from={cur.queueSlots} to={next.queueSlots}
              fmtVal={n => `${n} queue${Math.abs(n) === 1 ? '' : 's'}`} />
            <DeltaChip from={cur.trainTimeMult} to={next.trainTimeMult} lowerIsBetter
              fmtVal={n => `${Math.round(n * 100)}% train time`} />
            <DeltaChip from={cur.supplyCap} to={next.supplyCap}
              fmtVal={n => `${fmtN(n)} stockpile`} />
          </View>
          {next.unlocks.length > 0 && (
            <Well contentStyle={s.wellPad} style={s.mt8}>
              <Label size={9}>Also unlocks</Label>
              <View style={s.compRow}>
                {next.unlocks.map(id => {
                  const TroopIcon = Icons[TROOP_BY_ID[id].icon];
                  return (
                    <View key={id} style={s.compItem}>
                      <TroopIcon size={13} color="#FFFFFF" />
                      <Caption size={11} ink="good">{TROOP_BY_ID[id].name}</Caption>
                    </View>
                  );
                })}
              </View>
            </Well>
          )}
        </Panel>
      )}

      <SectionTitle title="Unlock schedule" action="Which tier opens which class" />
      {TROOP_CATALOG.map(def => {
        const lvl = unlockLevelFor(def.id);
        const have = barracksLevel >= lvl;
        return (
          <Panel key={def.id} padding={12} style={have ? undefined : s.dim}>
            <View style={s.row}>
              <Slot3D size={38} material={have ? def.material : 'dim'} locked={!have}
                icon={<DataIcon icon={def.icon} size={18} />} />
              <View style={s.shrink}>
                <ValueSm size={13}>{def.name}</ValueSm>
                <Caption size={11}>
                  {have ? 'Recruitable now' : `Unlocks at Barracks L${lvl}`}
                </Caption>
              </View>
              {have
                ? <Icons.success size={18} color="#5EE07A" />
                : <Chip label={`LV ${lvl}`} material="slate" />}
            </View>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

/**
 * One stat, as a number AND a bar of its share of the catalogue maximum.
 *
 * The bar is the whole point. "HP 90" tells you nothing on its own; a bar at
 * 69% next to the Warden's full one tells you the thing you actually wanted to
 * know without holding five cards in your head. `max` comes from `STAT_MAX`,
 * derived from the catalogue, so it retunes itself.
 *
 * Height 5 and no label on the bar: this is a comparison cue, not a readout —
 * the number above it already IS the readout.
 */
function StatPip({ label, value, max, material, money = false }: {
  label: string; value: number; max: number; material: MaterialName; money?: boolean;
}) {
  return (
    <Well style={s.flex1} contentStyle={s.pip}>
      <Label size={8} align="center">{label}</Label>
      <ValueSm size={11} align="center" numberOfLines={1} adjustsFontSizeToFit>
        {money ? fmt(value) : String(value)}
      </ValueSm>
      <Bar3D value={max > 0 ? value / max : 0} material={material} height={5} style={s.pipBar} />
    </Well>
  );
}

/**
 * A troop this barracks tier cannot recruit yet, as ONE row.
 *
 * It used to render the full card — name, flavour, six stats, counter pills —
 * followed by "Requires Barracks L5". Two locked classes therefore cost ~400px
 * of a scroll whose entire job is the three you CAN recruit, and dimming them
 * (`s.dim`) made that 400px hard to read as well as useless. The upgrade path
 * is one line of information, so it gets one line.
 */
function LockedTroopRow({ id, reqLevel }: { id: TroopClassId; reqLevel: number }) {
  const def = TROOP_BY_ID[id];
  return (
    <Panel padding={10}>
      <View style={s.row}>
        <Slot3D size={34} material="dim" locked icon={<TroopIcon3D id={id} size={16} material="dim" />} />
        <View style={s.shrink}>
          <ValueSm size={13} ink="muted" numberOfLines={1}>{def.name}</ValueSm>
          {/* No flavour line. At 360dp this row has ~172px of text column and
              the shortest flavour in the catalogue needs 192 — every one of
              them ellipsised mid-sentence. The row's job is "this exists, here
              is the tier that opens it"; the pitch arrives when it unlocks. */}
          <Caption size={10} numberOfLines={1}>Locked until you upgrade</Caption>
        </View>
        <Chip label={`BARRACKS L${reqLevel}`} material="dim" />
      </View>
    </Panel>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 2 — HOSPITAL
// ═════════════════════════════════════════════════════════════════════════════
function HospitalSection() {
  const [tab, setTab] = useState<'treat' | 'upgrade'>('treat');
  const hospital = useGameStore(st => st.hospital);
  const wounded  = COMBAT_CLASSES.reduce((sum, id) => sum + (hospital[id] ?? 0), 0);

  return (
    <View style={s.flex1}>
      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={[
            { key: 'treat', label: 'Treat Wounded', badge: wounded > 0 ? 1 : 0 },
            { key: 'upgrade', label: 'Upgrade Hospital' },
          ]}
          active={tab}
          onChange={k => setTab(k as 'treat' | 'upgrade')}
          material="green"
        />
      </View>
      {tab === 'treat' ? <TreatWoundedTab /> : <HospitalUpgradeTab />}
    </View>
  );
}

function TreatWoundedTab() {
  const toast = useToast();
  const hospital         = useGameStore(st => st.hospital);
  const activeHealing    = useGameStore(st => st.activeHealing);
  const money            = useGameStore(st => st.money);
  const supplies         = useGameStore(st => st.supplies);
  const healTroops       = useGameStore(st => st.healTroops);
  const hospitalLevel    = useGameStore(st => st.hospitalLevel);
  const hospitalCapacity = useGameStore(st => st.hospitalCapacity);
  const healSpeedMult    = useGameStore(st => st.healSpeedMult);
  const researchLevels   = useGameStore(st => st.militaryResearchLevels);

  const [counts, setCounts] = useState<Record<string, number>>({});
  const cap = hospitalCapacity();
  const wounded = COMBAT_CLASSES.reduce((sum, id) => sum + (hospital[id] ?? 0), 0);
  const speed = healSpeedMult();
  const triageBonus = researchTargetTotal(researchLevels, 'survival');

  const totalCost = COMBAT_CLASSES.reduce((acc, id) => {
    const have = hospital[id] ?? 0;
    if (have === 0) return acc;
    const c = healingCost(id, have);
    return { money: acc.money + c.money, supplies: acc.supplies + c.supplies };
  }, { money: 0, supplies: 0 });
  const canTreatAll = wounded > 0 && !money.lt(totalCost.money) && supplies >= totalCost.supplies;
  const treatAllBlocker =
    wounded === 0 ? null
    : money.lt(totalCost.money) ? `Short ${fmt(totalCost.money - toNumberSafe(money))}`
    : supplies < totalCost.supplies ? `Short ${Math.ceil(totalCost.supplies - supplies).toLocaleString()} supplies`
    : null;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={12} title="Ward status">
        <Bar3D
          value={cap > 0 ? wounded / cap : 0}
          material={wounded >= cap ? 'red' : 'green'}
          label={`${wounded.toLocaleString()} / ${cap.toLocaleString()} wounded`}
          height={22}
        />
        {wounded > 0 && (
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <Label size={9}>By class</Label>
            <CompositionRow army={hospital} />
          </Well>
        )}
        <Caption size={11} style={s.mt8}>
          A full ward doesn't cost you anything sitting there — but the next battle's casualties
          have nowhere to go: anyone who can't find a bed bleeds out instead of being admitted.
        </Caption>
        {wounded > 0 && (
          <>
            <Btn3D
              label={canTreatAll ? `Treat All — ${fmt(totalCost.money)}` : 'Treat All'}
              material={actionMaterial(canTreatAll, 'green')}
              muted={!canTreatAll} disabled={!canTreatAll} glow={canTreatAll} fullWidth style={s.mt8}
              accessibilityLabel={`Treat all ${wounded} wounded`}
              onPress={() => {
                for (const id of COMBAT_CLASSES) {
                  const have = hospital[id] ?? 0;
                  if (have > 0) healTroops(id, have);
                }
                toast.show({ variant: 'success', title: 'Treating everyone', subtitle: `${wounded.toLocaleString()} wounded` });
              }}
            />
            {!!treatAllBlocker && (
              <Caption size={11} ink="warn" align="center" style={s.mt4}>{treatAllBlocker}</Caption>
            )}
          </>
        )}
      </Panel>

      {activeHealing.length > 0 && (
        <>
          <SectionTitle title="In treatment" />
          {activeHealing.map((batch, i) => {
            const def = TROOP_BY_ID[batch.classId];
            const totalMs = healingDurationSec(batch.classId, batch.count, speed) * 1000;
            return (
              <Panel key={`${batch.classId}-${batch.readyAt}-${i}`} padding={12}>
                <View style={s.row}>
                  <Slot3D size={38} material="green"
                    icon={<DataIcon icon={def.icon} size={18} />} />
                  <View style={s.shrink}>
                    <ValueSm size={13}>{batch.count.toLocaleString()}× {def.name}</ValueSm>
                    <Countdown target={batch.readyAt} prefix="Back on duty in " />
                  </View>
                </View>
                <BatchProgress completesAt={batch.readyAt} totalMs={totalMs} material="green" />
              </Panel>
            );
          })}
        </>
      )}

      <SectionTitle title="Wounded" action={wounded === 0 ? 'none' : `${wounded.toLocaleString()} awaiting care`} />
      {wounded === 0 ? (
        <Panel padding={16}>
          <Caption size={11} align="center">No casualties. Keep it that way.</Caption>
        </Panel>
      ) : (
        COMBAT_CLASSES.filter(id => (hospital[id] ?? 0) > 0).map(id => {
          const def = TROOP_BY_ID[id];
          const have = hospital[id] ?? 0;
          const n = counts[id] ?? 0;
          const cost = healingCost(id, n);
          const canHeal = n > 0 && !money.lt(cost.money) && supplies >= cost.supplies;
          const survivalPct = Math.round(survivalChance(id, hospitalLevel, triageBonus) * 100);

          const { max: maxN, gate } = maxTreatable(id, have, toNumberSafe(money), supplies);
          const blocker =
            n === 0 ? (maxN > 0 ? `You can afford up to ${maxN.toLocaleString()}` : TREAT_GATE_LABEL[gate])
            : money.lt(cost.money)     ? `Short ${fmt(cost.money - toNumberSafe(money))}`
            : supplies < cost.supplies ? `Short ${Math.ceil(cost.supplies - supplies).toLocaleString()} supplies`
            : null;

          return (
            <Panel key={id} padding={12}>
              <View style={s.row}>
                <Slot3D size={40} material={def.material}
                  icon={<DataIcon icon={def.icon} size={18} />} />
                <View style={s.shrink}>
                  <View style={s.titleRow}>
                    <ValueSm size={13} numberOfLines={1} containerStyle={s.shrink}>{def.name}</ValueSm>
                    <Chip label={`${survivalPct}% survival`} material={survivalPct >= 50 ? 'green' : 'orange'} />
                  </View>
                  <Caption size={11}>{have.toLocaleString()} wounded</Caption>
                </View>
              </View>
              <View style={s.mt8}>
                <Stepper value={n} max={maxN} step={Math.max(1, Math.floor(have / 5) || 1)}
                  onChange={v => setCounts(c => ({ ...c, [id]: v }))} />
              </View>
              {n > 0 && (
                <Caption size={11} style={s.mt4}>
                  <Caption size={11} ink={money.lt(cost.money) ? 'bad' : 'soft'}>{fmt(cost.money)}</Caption>
                  {' + '}
                  <Caption size={11} ink={supplies < cost.supplies ? 'bad' : 'soft'}>
                    {cost.supplies.toLocaleString()} kit
                  </Caption>
                  {` · ${fmtDuration(healingDurationSec(id, n, speed) * 1000)}`}
                </Caption>
              )}
              <Btn3D
                label={canHeal ? `Treat ${n.toLocaleString()}` : 'Treat'}
                material={actionMaterial(canHeal, 'green')}
                muted={!canHeal} disabled={!canHeal} glow={canHeal} fullWidth style={s.mt8}
                accessibilityLabel={`Treat ${n} ${def.name}`}
                onPress={() => {
                  if (healTroops(id, n)) {
                    toast.show({ variant: 'success', title: 'Treatment started', subtitle: `${n.toLocaleString()}× ${def.name}` });
                    setCounts(c => ({ ...c, [id]: 0 }));
                  }
                }}
              />
              {!!blocker && (
                <Caption size={11} ink="warn" align="center" style={s.mt4}>{blocker}</Caption>
              )}
            </Panel>
          );
        })
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

function HospitalUpgradeTab() {
  const toast = useToast();
  const money           = useGameStore(st => st.money);
  const hospitalLevel   = useGameStore(st => st.hospitalLevel);
  const activeUpgrade   = useGameStore(st => st.activeHospitalUpgrade);
  const upgradeHospital = useGameStore(st => st.upgradeHospital);
  const cancelUpgrade   = useGameStore(st => st.cancelHospitalUpgrade);

  const cur  = hospitalAt(hospitalLevel);
  const next = nextHospital(hospitalLevel);
  const atMax = !next;
  const canAfford = !!next && !money.lt(next.upgradeCost);

  const rowsFor = (d: typeof cur) => [
    { label: 'Bed capacity',   value: d.bedCapacity.toLocaleString() },
    { label: 'Recovery time',  value: `${Math.round(d.recoverTimeMult * 100)}%` },
    { label: 'Survival rate',  value: `${Math.round(d.survivalPct * 100)}%` },
  ];

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <FacilityCard
        icon={cur.icon}
        tierName={cur.name}
        level={hospitalLevel}
        maxLevel={MAX_HOSPITAL_LEVEL}
        blurb={cur.blurb}
        rows={rowsFor(cur)}
        nextRows={next ? rowsFor(next) : null}
        upgradeCost={next?.upgradeCost ?? null}
        upgradeSec={next?.upgradeSec ?? null}
        canAfford={canAfford}
        atMax={atMax}
        material="green"
        activeUpgrade={activeUpgrade}
        onUpgrade={() => {
          if (upgradeHospital()) {
            toast.show({ variant: 'success', title: 'Hospital upgrade started', subtitle: next?.name });
          }
        }}
        onCancelUpgrade={() => {
          cancelUpgrade();
          toast.show({ variant: 'warning', title: 'Upgrade aborted', subtitle: 'No refund' });
        }}
      />

      {next && (
        <Panel padding={12} title={`Next: ${next.name}`} headerTone="green">
          <View style={s.deltaWrap}>
            <DeltaChip from={cur.bedCapacity} to={next.bedCapacity}
              fmtVal={n => `${n.toLocaleString()} beds`} />
            <DeltaChip from={cur.recoverTimeMult} to={next.recoverTimeMult} lowerIsBetter
              fmtVal={n => `${Math.round(n * 100)}% recovery time`} />
            <DeltaChip from={cur.survivalPct} to={next.survivalPct}
              fmtVal={n => `${Math.round(n * 100)}pp survival`} />
          </View>
        </Panel>
      )}

      <Panel padding={12}>
        <Caption size={11}>
          Survival decides how many of the fallen reach a bed at ALL — the rest die outright.
          Bed capacity decides how many of those survivors your ward can actually hold; anyone
          who survives but finds no free bed bleeds out instead. Raising survival is the single
          best defence against a bad raid; raising capacity is what stops a GOOD raid from
          costing you troops it didn't have to.
        </Caption>
      </Panel>
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 3 — WAR
// ═════════════════════════════════════════════════════════════════════════════
interface TargetVM {
  id: string;
  kind: 'npc' | 'ghost';
  name: string;
  subtitle: string;
  icon: IconName;
  material: MaterialName;
  power: number;
  lootPool: number;
  army: ArmyComposition;
  defSpies: number;
  ghost?: GhostSource;
}

/**
 * WarSection owns the leaderboard fetch and the derived target list, so
 * switching between Targets/Espionage/Reports never re-fetches or flickers —
 * both tabs read the exact same list, which is also what lets Espionage
 * finally offer ghost players as spy targets (previously only NPC warlords
 * were reachable there, even though the store always supported ghost
 * missions — the UI just never listed any).
 */
function WarSection() {
  const [tab, setTab] = useState<'targets' | 'spy' | 'reports'>('targets');
  const reports     = useGameStore(st => st.battleReports);
  const spyMissions = useGameStore(st => st.spyMissions);
  const totalEarned = useGameStore(st => st.totalEarned);
  const now = useScreenNow(5_000);

  const [ghosts, setGhosts] = useState<LeaderboardRow[]>([]);
  const [ghostsLoading, setGhostsLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchLeaderboard().then(({ rows, error }) => {
      if (!alive) return;
      // Shielded accounts never appear as a raidable ghost — this is the
      // enforcement side of the new-player shield for OTHER players' War
      // Rooms; each account still keeps its own countdown in its own
      // ArmyHero (see ShieldBadge below).
      const raidable = rows.filter(row => !isShieldedUntil(row.army_shield_until, Date.now()));
      if (!error) setGhosts(raidable.slice(0, 20));
      setGhostsLoading(false);
    });
    return () => { alive = false; };
  }, []);

  const targets: TargetVM[] = useMemo(() => {
    const npc: TargetVM[] = WARLORD_CATALOG.map(w => ({
      id: w.id, kind: 'npc', name: w.name, subtitle: w.title, icon: w.icon,
      material: TIER_MATERIAL[w.tier], power: compositionPower(w.army),
      lootPool: warlordLootPool(w, toNumberSafe(totalEarned)), army: w.army,
      defSpies: w.spies,
    }));
    const ghost: TargetVM[] = ghosts.map(row => {
      const g = deriveGhostArmy(row);
      return {
        id: g.id, kind: 'ghost', name: row.username, subtitle: 'Rival empire', icon: 'user',
        material: 'teal', power: g.power, lootPool: g.lootPool, army: g.army,
        defSpies: g.spies,
        ghost: { username: row.username, net_worth: row.net_worth, prestige_count: row.prestige_count },
      };
    });
    return [...npc, ...ghost];
  }, [ghosts, totalEarned]);

  const unread = reports.filter(r => !r.read).length;
  const spyBadge = spyMissions.filter(m => m.returnsAt <= now).length;

  return (
    <View style={s.flex1}>
      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={[
            { key: 'targets', label: 'Targets',   glyph: 'target' as const },
            { key: 'spy',     label: 'Espionage', glyph: 'spy'    as const, badge: spyBadge },
            { key: 'reports', label: 'Reports',   glyph: 'ledger' as const, badge: unread },
          ]}
          active={tab}
          onChange={k => setTab(k as typeof tab)}
          material="red"
        />
      </View>
      {tab === 'targets' && <TargetsTab targets={targets} ghostsLoading={ghostsLoading} />}
      {tab === 'spy'     && <EspionageTab targets={targets} ghostsLoading={ghostsLoading} />}
      {tab === 'reports' && <ReportsTab />}
    </View>
  );
}

function TargetsTab({ targets, ghostsLoading }: { targets: TargetVM[]; ghostsLoading: boolean }) {
  const toast = useToast();
  const troops       = useGameStore(st => st.troops);
  const supplies     = useGameStore(st => st.supplies);
  const activeMarch  = useGameStore(st => st.activeMarch);
  const cooldowns    = useGameStore(st => st.targetCooldowns);
  const dossiers     = useGameStore(st => st.intelDossiers);
  const launchAttack = useGameStore(st => st.launchAttack);
  const ownSideMods  = useGameStore(st => st.ownSideMods);

  const [picked, setPicked] = useState<TargetVM | null>(null);

  if (activeMarch) {
    return (
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Panel padding={14} title="Army in the field" headerTone="orange">
          <View style={s.row}>
            <Slot3D size={44} material="orange" icon={<Icons.swords size={20} color="#FFFFFF" />} />
            <View style={s.shrink}>
              <Value size={15}>Marching on {activeMarch.targetName}</Value>
              <Countdown target={activeMarch.returnsAt} prefix="Returns in " ink="warn" />
            </View>
          </View>
          <Well contentStyle={s.wellPad} style={s.mt10}>
            <Label size={9}>Force deployed</Label>
            <CompositionRow army={activeMarch.army} />
          </Well>
          <Caption size={11} style={s.mt8}>
            Your garrison is thin while they're away — a raid landing now hits what's left at home.
          </Caption>
        </Panel>
        <View style={s.bottomPad} />
      </ScrollView>
    );
  }

  const npcTargets = targets.filter(t => t.kind === 'npc');
  const ghostTargets = targets.filter(t => t.kind === 'ghost');

  const renderTarget = (t: TargetVM) => {
    const cd = (cooldowns[t.id] ?? 0) - Date.now();
    const intel = dossiers[t.id];
    const hasIntel = !!intel && intel.expiresAt > Date.now() && intel.tier >= 2;

    return (
      <Panel key={t.id} padding={12}>
        <View style={s.row}>
          <Slot3D size={44} material={t.material}
            icon={<DataIcon icon={t.icon} size={20} />} />
          <View style={s.shrink}>
            <View style={s.titleRow}>
              <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{t.name}</Value>
              {/* The warlord's rank ("Street Crew" … "Border Warlord") carries
                  its tier material, so the list can be ranked by threat at a
                  glance. It used to be a grey caption, which made eight very
                  differently-dangerous targets look interchangeable. */}
              <Chip
                label={t.kind === 'ghost' ? 'Player' : t.subtitle}
                material={t.kind === 'ghost' ? 'teal' : t.material}
              />
            </View>
          </View>
        </View>

        {/* Loot and strength are the two numbers you actually choose a target
            on — give them the same stat treatment every other card on this
            screen uses instead of burying them in a run-on caption. */}
        <Well style={s.statsWell} contentStyle={s.statsRow}>
          <View style={s.stat}>
            <ValueSm size={14} ink="money" numberOfLines={1} adjustsFontSizeToFit>{fmt(t.lootPool)}</ValueSm>
            <Label size={9} align="center">Est. loot</Label>
          </View>
          <View style={s.statDivider} />
          <View style={s.stat}>
            <ValueSm size={14} ink={hasIntel ? 'warn' : 'muted'} numberOfLines={1} adjustsFontSizeToFit>
              {hasIntel ? fmtN(t.power) : '???'}
            </ValueSm>
            <Label size={9} align="center">Strength</Label>
          </View>
        </Well>

        {hasIntel ? (
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <Label size={9}>Defending force</Label>
            <CompositionRow army={t.army} />
          </Well>
        ) : (
          // One quiet line, not a full labelled Well repeating "???" on every
          // card — the "Strength: ???" stat above already says it's unknown.
          <Caption size={11} style={s.mt8}>Send Operatives to reveal their force.</Caption>
        )}

        {cd > 0 ? (
          <CooldownButton readyAt={cooldowns[t.id]} />
        ) : (
          // No `glow`: the skin reserves it for "ready to claim" moments, and
          // eight permanently-glowing red buttons made the whole list shout.
          <Btn3D label="Plan attack" material="red" fullWidth style={s.mt8}
            accessibilityLabel={`Plan attack on ${t.name}`}
            onPress={() => setPicked(t)} />
        )}
      </Panel>
    );
  };

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={12}>
        <Caption size={11}>
          Raids on rival empires are simulated from public leaderboard standings — their
          progress is never affected. Money in your Legal vault can never be looted. Accounts
          still under new-player shield never appear here.
        </Caption>
      </Panel>

      <SectionTitle title="Warlords" action={`${npcTargets.length} known`} />
      {npcTargets.map(renderTarget)}

      <SectionTitle title="Rival Empires" action={ghostsLoading ? 'loading…' : `${ghostTargets.length} on the board`} />
      {ghostsLoading ? (
        <Panel padding={16}>
          <Caption size={11} align="center">Pulling the global leaderboard…</Caption>
        </Panel>
      ) : ghostTargets.length === 0 ? (
        <Panel padding={16}>
          <Caption size={11} align="center">No rival empires on the leaderboard yet.</Caption>
        </Panel>
      ) : ghostTargets.map(renderTarget)}
      <View style={s.bottomPad} />

      {picked && (
        <AttackPlanner
          target={picked}
          troops={troops}
          supplies={supplies}
          hasIntel={!!dossiers[picked.id] && dossiers[picked.id].expiresAt > Date.now() && dossiers[picked.id].tier >= 2}
          mods={ownSideMods(false)}
          onClose={() => setPicked(null)}
          onLaunch={(force) => {
            if (launchAttack(picked.id, picked.kind, force, picked.ghost)) {
              toast.show({ variant: 'success', title: 'Army on the march', subtitle: picked.name });
              setPicked(null);
            } else {
              toast.show({ variant: 'error', title: 'Cannot launch', subtitle: 'Check supplies and troop counts' });
            }
          }}
        />
      )}
    </ScrollView>
  );
}

function AttackPlanner({
  target, troops, supplies, hasIntel, mods, onClose, onLaunch,
}: {
  target: TargetVM;
  troops: Record<TroopClassId, number>;
  supplies: number;
  hasIntel: boolean;
  mods: SideMods;
  onClose: () => void;
  onLaunch: (army: ArmyComposition) => void;
}) {
  const [force, setForce] = useState<ArmyComposition>(emptyComposition());

  const total = compositionTotal(force);
  const supplyCost = marchSupplyCost(force);
  const canLaunch = total > 0 && supplies >= supplyCost;

  /**
   * 200 Monte Carlo trials, seeded off the exact force + target — so nudging
   * the stepper by one unit and back gives back the SAME win%, rather than a
   * fresh random sample jittering ±5 points around the true probability.
   * Computed inside useMemo, so it only re-runs when the force actually
   * changes rather than on every render.
   */
  const prediction = useMemo(() => {
    if (!hasIntel || total === 0) return null;
    const seedKey = `predict:${target.id}:${COMBAT_CLASSES.map(id => force[id]).join(',')}`;
    const rng = rngForBattle(seedKey);
    let wins = 0;
    const TRIALS = 200;
    for (let i = 0; i < TRIALS; i++) {
      if (resolveBattle(force, mods, target.army, NO_MODS, rng).outcome === 'attacker_win') wins++;
    }
    return Math.round((wins / TRIALS) * 100);
  }, [force, hasIntel, mods, target.army, target.id, total]);

  /**
   * Which single class scores best against the KNOWN enemy composition,
   * weighted by how much of each enemy class there is — the whole point of
   * paying for tier-2 intel is that it should change what you bring, not
   * just what number appears in the prediction line.
   */
  const suggestedCounter = useMemo(() => {
    if (!hasIntel) return null;
    let best: CombatClassId | null = null;
    let bestScore = -Infinity;
    for (const c of COMBAT_CLASSES) {
      const score = COMBAT_CLASSES.reduce(
        (sum, t) => sum + (target.army[t] ?? 0) * COUNTER_MATRIX[c][t], 0,
      );
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }, [hasIntel, target.army]);

  return (
    <Modal3D
      visible
      onClose={onClose}
      title={`Attack ${target.name}`}
      titleIcon={<Icons.swords size={20} color="#FFFFFF" />}
      headerTone="red"
      tone="steel"
      scrollable
      maxWidth={420}
      footer={
        <Btn3D
          label={
            total === 0 ? 'Select a force'
            : supplies < supplyCost ? `Need ${supplyCost.toLocaleString()} supplies`
            : `March — ${total.toLocaleString()} troops`
          }
          material={actionMaterial(canLaunch, 'red')}
          size="lg" fullWidth muted={!canLaunch} disabled={!canLaunch} glow={canLaunch}
          onPress={() => onLaunch(force)}
        />
      }
    >
      {COMBAT_CLASSES.map(id => {
        const def = TROOP_BY_ID[id];
        const have = troops[id] ?? 0;
        return (
          <View key={id} style={s.plannerRow}>
            <Slot3D size={34} material={def.material}
              icon={<DataIcon icon={def.icon} size={16} />} />
            <View style={s.shrink}>
              <ValueSm size={12} numberOfLines={1}>{def.name}</ValueSm>
              <Caption size={10}>{have.toLocaleString()} available</Caption>
            </View>
            <Stepper
              value={force[id]} max={have} step={Math.max(1, Math.floor(have / 10))}
              onChange={v => setForce(f => ({ ...f, [id]: Math.min(have, v) }))}
            />
          </View>
        );
      })}

      <Well contentStyle={s.wellPad} style={s.mt10}>
        <View style={s.rowBetween}>
          <Caption size={11}>Supply cost</Caption>
          <ValueSm size={12} ink={supplies >= supplyCost ? 'primary' : 'bad'}>
            {supplyCost.toLocaleString()}
          </ValueSm>
        </View>
        <View style={s.rowBetween}>
          <Caption size={11}>Loot capacity</Caption>
          <ValueSm size={12} ink="money">
            {fmt(COMBAT_CLASSES.reduce((sum, id) => sum + force[id] * TROOP_BY_ID[id].carryCapacity, 0))}
          </ValueSm>
        </View>
        <View style={s.rowBetween}>
          <Caption size={11}>Estimated outcome</Caption>
          {/* Three distinct states — "no intel" and "no force picked" are
              different problems and must not read as the same message. */}
          {!hasIntel
            ? <ValueSm size={12} ink="soft">unknown — no intel</ValueSm>
            : total === 0
              ? <ValueSm size={12} ink="soft">pick a force</ValueSm>
              : <ValueSm size={12} ink={prediction! >= 60 ? 'good' : prediction! >= 35 ? 'warn' : 'bad'}>
                  ~{prediction}% win
                </ValueSm>}
        </View>
      </Well>

      {hasIntel && suggestedCounter ? (
        <Well contentStyle={s.wellPad} style={s.mt10}>
          <View style={s.row}>
            <Slot3D size={30} material={TROOP_BY_ID[suggestedCounter].material}
              icon={<DataIcon icon={TROOP_BY_ID[suggestedCounter].icon} size={15} />} />
            <View style={s.shrink}>
              <Caption size={11}>Best matchup against this composition:</Caption>
              <ValueSm size={12} ink="good">{TROOP_BY_ID[suggestedCounter].name}</ValueSm>
            </View>
          </View>
        </Well>
      ) : !hasIntel && (
        <Caption size={11} style={s.mt8}>
          Without tier-2 intel you're marching blind. Send Operatives from the Espionage
          tab to reveal their composition and unlock the outcome estimate.
        </Caption>
      )}

      {/* Icon-led, not a wall of grey sentences — every other row in this
          modal carries a coloured Slot3D medallion, so a plain-text legend
          here read as the one broken/unfinished part of the screen. Derived
          from COUNTER_MATRIX via counterHint(), never hand-authored, so it
          can't drift out of sync with a balance change. Wardens correctly
          contribute no row — they have no hard counter, and a legend must
          not imply one that doesn't exist. */}
      <Well contentStyle={s.wellPad} style={s.mt10}>
        <Label size={9}>Counters</Label>
        {COMBAT_CLASSES.filter(id => counterHint(id).beats.length > 0).map((id, i) => {
          const atk = TROOP_BY_ID[id];
          const beats = counterHint(id).beats.map(b => TROOP_BY_ID[b].name);
          return (
            <View key={id} style={[s.row, i > 0 && s.mt6]}>
              <Slot3D size={28} material={atk.material} icon={<DataIcon icon={atk.icon} size={14} />} />
              <View style={s.shrink}>
                <ValueSm size={12}>{atk.name}</ValueSm>
                <Caption size={11}>beats {beats.join(' & ')}</Caption>
              </View>
            </View>
          );
        })}
      </Well>
    </Modal3D>
  );
}

function EspionageTab({ targets, ghostsLoading }: { targets: TargetVM[]; ghostsLoading: boolean }) {
  const toast = useToast();
  const troops           = useGameStore(st => st.troops);
  const influence        = useGameStore(st => st.influence);
  const spyMissions      = useGameStore(st => st.spyMissions);
  const dossiers         = useGameStore(st => st.intelDossiers);
  const launchSpyMission = useGameStore(st => st.launchSpyMission);
  const isTroopUnlocked  = useGameStore(st => st.isTroopUnlocked);
  const researchLevels   = useGameStore(st => st.militaryResearchLevels);

  const [send, setSend] = useState<Record<string, number>>({});
  const unlocked = isTroopUnlocked('spy');
  const spies = troops.spy ?? 0;

  if (!unlocked) {
    return (
      <ScrollView contentContainerStyle={s.content}>
        <Panel padding={14}>
          <View style={s.row}>
            <Slot3D size={44} material="dim" locked icon={<Icons.eye size={20} color="#FFFFFF" />} />
            <View style={s.shrink}>
              <Value size={15}>Espionage locked</Value>
              <Caption size={11}>
                Operatives are recruited from Barracks Level {unlockLevelFor('spy')}. Upgrade the
                barracks to open the clandestine wing.
              </Caption>
            </View>
          </View>
        </Panel>
        <View style={s.bottomPad} />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={12} title="Clandestine service">
        <View style={s.heroRow}>
          <Cell value={spies.toLocaleString()} label="Operatives" />
          <Cell value={fmtN(influence)} label="Influence" ink="money" />
          <Cell value={String(researchLevels.spy_tradecraft ?? 0)} label="Tradecraft" ink="warn" />
        </View>
        <Caption size={11} style={s.mt8}>
          Operatives never fight in a battle and can only be killed by other operatives.
          Keep some home — idle operatives automatically counter enemy spies.
        </Caption>
      </Panel>

      {spyMissions.length > 0 && (
        <>
          <SectionTitle title="Missions in progress" />
          {spyMissions.map(m => (
            <Panel key={m.targetId} padding={12}>
              <View style={s.row}>
                <Slot3D size={38} material="purple" icon={<Icons.eye size={18} color="#FFFFFF" />} />
                <View style={s.shrink}>
                  <ValueSm size={13}>{m.targetName}</ValueSm>
                  <Caption size={11}>{m.spies} operative{m.spies > 1 ? 's' : ''} in the field</Caption>
                </View>
                <Countdown target={m.returnsAt} />
              </View>
            </Panel>
          ))}
        </>
      )}

      <SectionTitle title="Run a mission" action={`${SPY_INFLUENCE_PER_UNIT} influence each`} />
      {targets.map(t => {
        const n = send[t.id] ?? 0;
        const cost = n * SPY_INFLUENCE_PER_UNIT;
        const busy = spyMissions.some(m => m.targetId === t.id);
        const intel = dossiers[t.id];
        const live = intel && intel.expiresAt > Date.now();
        const maxByInfluence = Math.floor(influence / SPY_INFLUENCE_PER_UNIT);
        const maxN = Math.max(0, Math.min(spies, maxByInfluence));
        const canSend = !busy && n > 0 && n <= spies && influence >= cost;

        return (
          <Panel key={t.id} padding={12}>
            <View style={s.row}>
              <Slot3D size={40} material={t.material}
                icon={<DataIcon icon={t.icon} size={18} />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <ValueSm size={13} numberOfLines={1} containerStyle={s.shrink}>{t.name}</ValueSm>
                  {t.kind === 'ghost' && <Chip label="Player" material="teal" />}
                  {live && <Chip label={`Tier ${intel.tier} intel`} material="green" />}
                </View>
                <Caption size={11}>Counter-intelligence: {t.defSpies} operatives</Caption>
              </View>
            </View>

            {live && (
              <Well contentStyle={s.wellPad} style={s.mt8}>
                {intel.tier >= 1 && (
                  <View style={s.rowBetween}>
                    <Caption size={11}>Unprotected cash</Caption>
                    <ValueSm size={12} ink="money">{fmt(intel.cash ?? 0)}</ValueSm>
                  </View>
                )}
                {intel.tier >= 2 && intel.army && (
                  <>
                    <Label size={9} style={s.mt4}>Composition</Label>
                    <CompositionRow army={intel.army} />
                  </>
                )}
                <Countdown target={intel.expiresAt} prefix="Intel expires in " />
              </Well>
            )}

            {busy ? (
              <Caption size={11} style={s.mt8}>A team is already inside.</Caption>
            ) : (
              <>
                <View style={s.mt8}>
                  <Stepper value={n} max={maxN} step={Math.max(1, Math.floor(spies / 5) || 1)}
                    onChange={v => setSend(c => ({ ...c, [t.id]: v }))} />
                </View>
                <Btn3D
                  label={n === 0 ? 'Choose a team size'
                    : influence < cost ? `Need ${cost} influence`
                    : `Infiltrate — ${cost} influence`}
                  material={actionMaterial(canSend, 'purple')}
                  muted={!canSend} disabled={!canSend} glow={canSend} fullWidth style={s.mt8}
                  onPress={() => {
                    if (launchSpyMission(t.id, n, t.kind, t.ghost)) {
                      toast.show({ variant: 'success', title: 'Operatives deployed', subtitle: `${n} sent to ${t.name}` });
                      setSend(c => ({ ...c, [t.id]: 0 }));
                    }
                  }}
                />
              </>
            )}
          </Panel>
        );
      })}
      {ghostsLoading && (
        <Caption size={11} align="center" style={s.mt4}>Loading rival empires…</Caption>
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

function fmtAgo(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return `${Math.max(1, Math.floor(diff / 1000))}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

type ReportFilter = 'all' | 'attack' | 'defense' | 'spy';

function ReportsTab() {
  const reports          = useGameStore(st => st.battleReports);
  const markReportsRead  = useGameStore(st => st.markReportsRead);
  const totalBattlesWon  = useGameStore(st => st.totalBattlesWon);
  const totalBattlesLost = useGameStore(st => st.totalBattlesLost);
  const totalLooted      = useGameStore(st => st.totalLooted);
  const troopsLostTotal  = useGameStore(st => st.troopsLostTotal);

  const [open, setOpen] = useState<BattleReport | null>(null);
  const [filter, setFilter] = useState<ReportFilter>('all');

  useEffect(() => { markReportsRead(); }, [markReportsRead]);

  const filtered = filter === 'all' ? reports : reports.filter(r => r.kind === filter);
  const counts = {
    all: reports.length,
    attack: reports.filter(r => r.kind === 'attack').length,
    defense: reports.filter(r => r.kind === 'defense').length,
    spy: reports.filter(r => r.kind === 'spy').length,
  };

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={10}>
        <View style={s.heroRow}>
          <Cell value={String(totalBattlesWon)}  label="Won"  ink="good" />
          <Cell value={String(totalBattlesLost)} label="Lost" ink="bad" />
          <Cell value={fmt(totalLooted)}         label="Looted" ink="money" />
          <Cell value={fmtN(troopsLostTotal)}    label="Fallen" />
        </View>
      </Panel>

      {reports.length > 0 && (
        <Tabs3D
          tabs={[
            { key: 'all', label: `All (${counts.all})` },
            { key: 'attack', label: `Raids (${counts.attack})` },
            { key: 'defense', label: `Defense (${counts.defense})` },
            { key: 'spy', label: `Recon (${counts.spy})` },
          ]}
          active={filter}
          onChange={k => setFilter(k as ReportFilter)}
          material="red"
        />
      )}

      {filtered.length === 0 ? (
        <Panel padding={16}>
          <Caption size={11} align="center">
            {reports.length === 0
              ? 'No engagements yet. Recruit a force in the Barracks, then pick a target.'
              : 'Nothing in this category yet.'}
          </Caption>
        </Panel>
      ) : filtered.map(r => {
        const material: MaterialName = r.kind === 'spy' ? 'purple' : r.victory ? 'green' : 'red';
        const Ic = r.kind === 'spy' ? Icons.eye : r.kind === 'defense' ? Icons.landmark : Icons.swords;
        return (
          <Panel key={r.id} padding={12}>
            <View style={s.row}>
              <Slot3D size={40} material={material} icon={<Ic size={18} color="#FFFFFF" />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <ValueSm size={13} numberOfLines={1} containerStyle={s.shrink}>{r.targetName}</ValueSm>
                  <Chip
                    label={r.kind === 'spy' ? 'Recon' : r.kind === 'defense' ? 'Defense' : 'Raid'}
                    material={r.kind === 'defense' ? 'orange' : 'slate'}
                  />
                </View>
                <Caption size={11} numberOfLines={2}>{r.summary}</Caption>
                <Caption size={10} ink="soft">{fmtAgo(r.t)}</Caption>
              </View>
              <Btn3D label="Open" size="sm" material="blue" onPress={() => setOpen(r)} />
            </View>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />

      {open && <ReportModal report={open} onClose={() => setOpen(null)} />}
    </ScrollView>
  );
}

/** Best-effort visual for the enemy medallion — an exact catalog match for
 *  NPC warlords, a generic rival-empire look otherwise (ghost usernames
 *  aren't in any catalog to look up). */
function reportEnemyVisual(targetName: string): { icon: IconName; material: MaterialName } {
  const w = WARLORD_CATALOG.find(x => x.name === targetName);
  if (w) return { icon: w.icon, material: TIER_MATERIAL[w.tier] };
  // Ghost players are the common opponent and have no catalog entry. `user`
  // was the fallback, which is the same glyph family as the `users` icon on
  // your own side — head-to-head, the two medallions read as twins. A rival
  // empire gets its own mark instead.
  return { icon: 'wanted', material: 'teal' };
}

/** Absolute wall-clock stamp for a report. `fmtAgo` answers "how long ago";
 *  this answers "when", which is what you want once a report is open. */
function fmtStamp(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * One row of the "You" vs "Them" comparison table.
 *
 * Values are `string | number` so a row can print '—' for a figure we do not
 * model on the enemy's side. Printing '0' there would be a claim that the
 * enemy took no wounded, when the truth is that enemy wounded are not
 * simulated at all.
 *
 * `alt` stripes the row. With five rows of two numbers, the stripe is what
 * lets the eye track a value across to its label without a ruler.
 */
function CompareRow({
  label, own, enemy, ownInk = 'primary', enemyInk = 'primary', alt = false,
}: {
  label: string; own: string | number; enemy: string | number;
  ownInk?: InkRole; enemyInk?: InkRole; alt?: boolean;
}) {
  const show = (v: string | number) => (typeof v === 'number' ? v.toLocaleString() : v);
  return (
    <View style={[s.compareRow, alt && s.compareRowAlt]}>
      <ValueSm size={13} ink={ownInk} align="center" style={s.compareCell}>{show(own)}</ValueSm>
      <Caption size={11} ink="soft" align="center" style={s.compareLabelCell}>{label}</Caption>
      <ValueSm size={13} ink={enemyInk} align="center" style={s.compareCell}>{show(enemy)}</ValueSm>
    </View>
  );
}

/**
 * The head-to-head banner: two combatant cards butted together with the
 * outcome badge straddling the seam.
 *
 * The halves are coloured by SIDE (blue = yours, red = theirs), not by the
 * opponent's identity. Identity lives on the medallion inside. Tying the half
 * to the enemy's own material meant a teal warlord sat next to a green VICTORY
 * badge and the two blurred together; side-colour is constant, so the banner
 * reads the same way in every single report.
 *
 * Each side also states its own casualty count, which is the number a player
 * looks for first.
 */
function VersusBanner({
  enemyName, enemyIcon, enemyMaterial, victory, ownLost, enemyLost,
}: {
  enemyName: string; enemyIcon: IconName; enemyMaterial: MaterialName;
  victory: boolean; ownLost: number; enemyLost: number;
}) {
  return (
    <View style={s.vsSplit}>
      <Surface3D material="blue" radius={12} depth={3} stroke={2} grow={false}
        style={s.vsHalf} contentStyle={s.vsHalfInner}>
        <Slot3D size={48} material="blue" icon={<Icons.users size={22} color="#FFFFFF" />} />
        <ValueSm size={12} align="center" numberOfLines={1}>You</ValueSm>
        <ValueSm size={11} ink={ownLost > 0 ? 'bad' : 'good'} align="center">
          {ownLost > 0 ? `−${fmtN(ownLost)}` : 'No losses'}
        </ValueSm>
      </Surface3D>

      <Surface3D material="red" radius={12} depth={3} stroke={2} grow={false}
        style={s.vsHalf} contentStyle={s.vsHalfInner}>
        <Slot3D size={48} material={enemyMaterial} icon={<DataIcon icon={enemyIcon} size={22} />} />
        <ValueSm size={12} align="center" numberOfLines={1}>{enemyName}</ValueSm>
        <ValueSm size={11} ink={enemyLost > 0 ? 'good' : 'soft'} align="center">
          {enemyLost > 0 ? `−${fmtN(enemyLost)}` : 'No losses'}
        </ValueSm>
      </Surface3D>

      {/* Straddles the seam, so the verdict reads as belonging to the whole
          fight rather than to either combatant. */}
      <View pointerEvents="none" style={s.vsVerdict}>
        <Chip label={victory ? 'VICTORY' : 'DEFEAT'} material={victory ? 'green' : 'red'} />
      </View>
    </View>
  );
}

function ReportModal({ report, onClose }: { report: BattleReport; onClose: () => void }) {
  const enemyVisual = reportEnemyVisual(report.targetName);
  const ownSurvivors = report.ownSurvivors ?? emptyComposition();
  const enemySurvivors = report.enemySurvivors ?? emptyComposition();
  const ownSent = compositionTotal(report.ownLosses) + compositionTotal(ownSurvivors);
  const enemySent = compositionTotal(report.enemyLosses) + compositionTotal(enemySurvivors);

  return (
    <Modal3D
      visible
      onClose={onClose}
      title="Battle Report"
      titleIcon={<Icons.scroll size={20} color="#FFFFFF" />}
      headerTone={report.victory ? 'green' : 'red'}
      tone="steel"
      scrollable
      maxWidth={420}
      footer={<Btn3D label="Close" material="blue" size="lg" fullWidth onPress={onClose} />}
    >
      {/* Where and when, pinned above the fold — a report you have opened from
          a list of twenty needs to say which engagement it is. */}
      <Well contentStyle={s.reportMeta}>
        <Chip
          label={report.kind === 'spy' ? 'RECON' : report.kind === 'defense' ? 'DEFENSE' : 'RAID'}
          material={report.kind === 'defense' ? 'orange' : report.kind === 'spy' ? 'purple' : 'slate'}
        />
        <View style={s.shrink}>
          <ValueSm size={12} numberOfLines={1}>{report.targetName}</ValueSm>
        </View>
        <Caption size={10} ink="soft">{fmtStamp(report.t)}</Caption>
      </Well>

      {report.kind !== 'spy' && (
        <View style={s.mt10}>
          <VersusBanner
            enemyName={report.targetName}
            enemyIcon={enemyVisual.icon}
            enemyMaterial={enemyVisual.material}
            victory={report.victory}
            ownLost={compositionTotal(report.ownLosses)}
            enemyLost={compositionTotal(report.enemyLosses)}
          />
        </View>
      )}

      <Well contentStyle={s.wellPad} style={s.mt10}>
        <ValueSm size={13} ink={report.victory ? 'good' : 'bad'} align="center">{report.summary}</ValueSm>
      </Well>

      {report.kind !== 'spy' && (
        <>
          <Panel flush title="Force Ledger" headerTone={report.victory ? 'green' : 'red'} style={s.mt10}>
            <View style={s.compareHead}>
              <Caption size={10} ink="soft" align="center" style={s.compareCell}>YOU</Caption>
              <View style={s.compareLabelCell} />
              <Caption size={10} ink="soft" align="center" style={s.compareCell} numberOfLines={1}>
                {report.targetName.toUpperCase()}
              </Caption>
            </View>
            <CompareRow label="Committed" own={ownSent} enemy={enemySent} alt />
            <CompareRow
              label="Killed"
              own={compositionTotal(report.ownLosses)} ownInk="bad"
              enemy={compositionTotal(report.enemyLosses)} enemyInk="good"
            />
            {/* Wounded and bled-out used to be prose under the class breakdown,
                which buried the one casualty figure the player can act on. */}
            <CompareRow label="Wounded" own={report.wounded ?? 0} ownInk="warn" enemy="—" alt />
            <CompareRow
              label="Bled Out"
              own={report.bledOut ?? 0} ownInk={(report.bledOut ?? 0) > 0 ? 'bad' : 'primary'}
              enemy="—"
            />
            <CompareRow
              label="Survivors"
              own={compositionTotal(ownSurvivors)} ownInk="good"
              enemy={compositionTotal(enemySurvivors)} enemyInk="bad"
              alt
            />
          </Panel>

          {(report.bledOut ?? 0) > 0 && (
            <Caption size={11} ink="bad" style={s.mt8}>
              {(report.bledOut ?? 0).toLocaleString()} survived the fight but found no free bed — upgrade the Field Hospital.
            </Caption>
          )}

          {report.amount > 0 && (
            <Panel padding={10} title={report.kind === 'defense' ? 'Losses' : 'Spoils'}
              headerTone={report.kind === 'defense' ? 'red' : 'gold'} style={s.mt10}>
              <View style={s.spoilsRow}>
                <Slot3D
                  size={44}
                  material={report.kind === 'defense' ? 'red' : 'gold'}
                  icon={<Icons.money size={20} color="#FFFFFF" />}
                />
                <View style={s.shrink}>
                  <Caption size={11}>{report.kind === 'defense' ? 'Stolen from you' : 'Hauled home'}</Caption>
                  <Value size={17} ink={report.kind === 'defense' ? 'bad' : 'money'}>
                    {report.kind === 'defense' ? `−${fmt(report.amount)}` : `+${fmt(report.amount)}`}
                  </Value>
                </View>
              </View>
            </Panel>
          )}

          <Well contentStyle={s.wellPad} style={s.mt10}>
            <Label size={9}>Your losses by class</Label>
            <CompositionRow army={report.ownLosses} empty="None — not a scratch." />
          </Well>
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <Label size={9}>Enemy losses by class</Label>
            <CompositionRow army={report.enemyLosses} empty="None." />
          </Well>
        </>
      )}

      {report.kind === 'spy' && (
        <Well contentStyle={s.wellPad} style={s.mt10}>
          <View style={s.rowBetween}>
            <Caption size={11}>Intel tier</Caption>
            <ValueSm size={12}>{report.intelTier ?? 0}</ValueSm>
          </View>
          <View style={s.rowBetween}>
            <Caption size={11}>Operatives lost</Caption>
            <ValueSm size={12} ink="bad">{report.spiesLost ?? 0}</ValueSm>
          </View>
        </Well>
      )}

      {report.events.length > 0 && (
        <>
          <Label size={9} style={s.mt10}>Blow by blow</Label>
          {report.events.slice(0, 24).map((e, i) => (
            <Caption key={i} size={11}>· {e}</Caption>
          ))}
        </>
      )}
    </Modal3D>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 4 — MILITARY RESEARCH
// ═════════════════════════════════════════════════════════════════════════════
/** A REDUCING node's effect is a fraction taken OFF a multiplier — show it
 *  with a minus sign so "12%" doesn't read as a dial going the wrong way. */
function fmtEffect(def: MilitaryResearchDef, v: number): string {
  const sign = REDUCING_TARGETS.has(def.target) ? '-' : '+';
  return def.display === 'percent' ? `${sign}${Math.round(v * 100)}%` : `${sign}${Math.round(v)}`;
}

/**
 * Every active multiplier in one place. Idle-game players want to see the
 * whole stack without opening 14 individual cards — this is that sheet.
 * One row per node, in the same three-branch order as the tabs above it.
 */
function DoctrineSummary({ levels }: { levels: Record<string, number> }) {
  return (
    <Panel padding={12} title="Doctrine summary" headerTone="purple">
      <View style={s.summaryGrid}>
        {MILITARY_RESEARCH.map(def => {
          const level = levels[def.id] ?? 0;
          const effect = researchEffect(def, level);
          return (
            <View key={def.id} style={s.summaryCell}>
              <Caption size={10} numberOfLines={1}>{def.name}</Caption>
              <ValueSm size={12} ink={level > 0 ? 'good' : 'muted'}>{fmtEffect(def, effect)}</ValueSm>
            </View>
          );
        })}
      </View>
    </Panel>
  );
}

function ResearchSection() {
  const toast = useToast();
  const money           = useGameStore(st => st.money);
  const supplies        = useGameStore(st => st.supplies);
  const barracksLevel   = useGameStore(st => st.barracksLevel);
  const levels          = useGameStore(st => st.militaryResearchLevels);
  const active          = useGameStore(st => st.activeMilitaryResearch);
  const startResearch   = useGameStore(st => st.startMilitaryResearch);
  const cancelResearch  = useGameStore(st => st.cancelMilitaryResearch);

  const [branch, setBranch] = useState<ResearchBranch>('combat');

  const totalLevels = MILITARY_RESEARCH.reduce((sum, d) => sum + (levels[d.id] ?? 0), 0);
  const nodes = MILITARY_RESEARCH.filter(d => d.branch === branch);
  const branchUnlocked = barracksLevel >= BRANCH_GATE[branch];

  return (
    <View style={s.flex1}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Panel padding={12}>
          <Caption size={11}>
            Military research costs money, supplies AND real time, and only one project
            runs at a time. There is no level cap — every level is permanent and survives
            prestige.
          </Caption>
          <View style={[s.rowBetween, s.mt8]}>
            <Caption size={11}>Total levels researched</Caption>
            <ValueSm size={12} ink="warn">{totalLevels}</ValueSm>
          </View>
        </Panel>

        {/* Pinned above the branch tabs — an active project belongs to exactly
            one branch, but its countdown matters no matter which tab you're on. */}
        {active && (() => {
          const def = RESEARCH_BY_ID[active.id];
          return (
            <Panel padding={12} title="In the lab" headerTone="purple">
              <View style={s.row}>
                <Slot3D size={42} material={def?.material ?? 'purple'}
                  icon={<DataIcon icon={def?.icon ?? 'microscope'} size={20} />} />
                <View style={s.shrink}>
                  <Value size={14}>{def?.name ?? active.id} — Level {active.level}</Value>
                  <Countdown target={active.completesAt} prefix="Completes in " ink="warn" />
                </View>
              </View>
              {def && (
                <BatchProgress
                  completesAt={active.completesAt}
                  totalMs={researchDuration(def, active.level - 1) * 1000}
                  material="purple"
                />
              )}
              <Btn3D
                label="Abort project — no refund"
                material="red" size="sm" fullWidth style={s.mt10}
                onPress={() => {
                  cancelResearch();
                  toast.show({ variant: 'warning', title: 'Research aborted', subtitle: 'The funding is gone' });
                }}
              />
            </Panel>
          );
        })()}

        <View style={s.tabsWrap}>
          <Tabs3D
            tabs={(['combat', 'logistics', 'medical'] as const).map(b => ({
              key: b, label: BRANCH_LABEL[b],
            }))}
            active={branch}
            onChange={k => setBranch(k as ResearchBranch)}
            material="purple"
          />
        </View>
        <Caption size={11} style={s.mt4}>{BRANCH_BLURB[branch]}</Caption>

        {!branchUnlocked ? (
          <Well contentStyle={s.warnWell} style={s.mt8}>
            <ValueSm size={12} ink="warn">Requires Barracks L{BRANCH_GATE[branch]}</ValueSm>
            <Caption size={11}>Upgrade the barracks to open {BRANCH_LABEL[branch]}.</Caption>
          </Well>
        ) : nodes.map(def => {
          const level = levels[def.id] ?? 0;
          const cost = researchCost(def, level);
          const supplyCost = researchSupplies(def, level);
          const durSec = researchDuration(def, level);
          const affordable = !money.lt(cost) && supplies >= supplyCost;
          const isRunning = active?.id === def.id;
          const labBusy = !!active && !isRunning;
          const canStart = !active && affordable;
          const delta = researchEffectDelta(def, level);

          const blocker =
            isRunning ? null
            : labBusy ? 'A project is already running'
            : money.lt(cost) ? `Short ${fmt(cost - toNumberSafe(money))}`
            : supplies < supplyCost ? `Short ${Math.ceil(supplyCost - supplies).toLocaleString()} supplies`
            : null;

          return (
            <Panel key={def.id} padding={12}>
              <View style={s.row}>
                <Slot3D size={42} material={def.material}
                  icon={<DataIcon icon={def.icon} size={20} />} />
                <View style={s.shrink}>
                  <View style={s.titleRow}>
                    <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                    <Chip label={`Lv ${level}`} material={level > 0 ? 'green' : 'slate'} />
                    {isRunning && <Chip label="In lab" material="purple" />}
                  </View>
                  <Caption size={11} numberOfLines={2}>{def.description}</Caption>
                  <Caption size={11}>
                    {fmtEffect(def, researchEffect(def, level))}
                    {' → '}
                    <Caption size={11} ink="good">{fmtEffect(def, researchEffect(def, level + 1))}</Caption>
                    {def.curve === 'asymptotic' && delta < (def.display === 'percent' ? 0.001 : 0.5) && (
                      <Caption size={11} ink="soft"> (diminishing)</Caption>
                    )}
                  </Caption>
                </View>
              </View>

              <View style={s.rowBetween}>
                <Caption size={11}>
                  <Caption size={11} ink={money.lt(cost) ? 'bad' : 'soft'}>{fmt(cost)}</Caption>
                  {' + '}
                  <Caption size={11} ink={supplies < supplyCost ? 'bad' : 'soft'}>
                    {supplyCost.toLocaleString()} supplies
                  </Caption>
                </Caption>
                <Caption size={11} ink="soft">{fmtDuration(durSec * 1000)}</Caption>
              </View>

              <Btn3D
                label={isRunning ? 'Researching…' : `Research Lv ${level + 1}`}
                material={actionMaterial(canStart, 'purple')}
                muted={!canStart}
                disabled={!canStart}
                glow={canStart}
                fullWidth
                style={s.mt8}
                accessibilityLabel={`Research ${def.name} to level ${level + 1}`}
                onPress={() => {
                  if (startResearch(def.id)) {
                    toast.show({
                      variant: 'success',
                      title: `${def.name} Lv ${level + 1} started`,
                      subtitle: `Ready in ${fmtDuration(durSec * 1000)}`,
                    });
                  }
                }}
              />
              {!!blocker && (
                <Caption size={11} ink="warn" align="center" style={s.mt4}>{blocker}</Caption>
              )}
            </Panel>
          );
        })}

        <DoctrineSummary levels={levels} />
        <View style={s.bottomPad} />
      </ScrollView>
    </View>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 5 — HEROES
//
// Heroes never fight as their own unit in resolveBattle — combat.ts stays pure
// and untouched. Up to MAX_ACTIVE_HEROES equipped heroes convert their own
// Attack/Defense/Health stats into army-wide percentage bonuses (heroes.ts),
// consumed by armySlice.ownSideMods() alongside military research.
// ═════════════════════════════════════════════════════════════════════════════
const STAR_LABEL = (star: number) => `Star ${star}`;

function StarRow({ star }: { star: number }) {
  return (
    <View style={s.compRow}>
      {Array.from({ length: MAX_STAR + 1 }, (_, i) => (
        <Icons.star key={i} size={12} color={i <= star ? '#FBBF24' : 'rgba(255,255,255,0.25)'} />
      ))}
    </View>
  );
}

function HeroStatPip({ label, value, ink = 'primary' }: { label: string; value: number; ink?: InkRole }) {
  return (
    <Well style={s.flex1} contentStyle={s.pip}>
      <Label size={8} align="center">{label}</Label>
      <ValueSm size={11} align="center" ink={ink}>{value.toLocaleString()}</ValueSm>
    </Well>
  );
}

function HeroesSection() {
  const [tab, setTab] = useState<'roster' | 'recruit'>('roster');
  const heroShards   = useGameStore(st => st.heroShards);
  const ownedHeroes  = useGameStore(st => st.ownedHeroes);
  const nextFreeAt   = useGameStore(st => st.nextFreeRecruitAt);
  const now = useScreenNow(5_000);

  const recruitable = HERO_CATALOG.filter(h => !ownedHeroes[h.id] && (heroShards[h.id] ?? 0) >= RECRUIT_SHARD_COST).length;
  const evolvable = HERO_CATALOG.filter(h => {
    const o = ownedHeroes[h.id];
    return o && o.star < MAX_STAR && (heroShards[h.id] ?? 0) >= EVOLVE_SHARD_COST[o.star];
  }).length;
  const freeReady = (nextFreeAt.standard <= now ? 1 : 0) + (nextFreeAt.premium <= now ? 1 : 0);

  return (
    <View style={s.flex1}>
      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={[
            { key: 'roster', label: 'Roster', badge: recruitable + evolvable },
            { key: 'recruit', label: 'Recruit', badge: freeReady },
          ]}
          active={tab}
          onChange={k => setTab(k as 'roster' | 'recruit')}
          material="gold"
        />
      </View>
      {tab === 'roster' ? <HeroRosterTab /> : <HeroRecruitTab />}
    </View>
  );
}

function HeroRosterTab() {
  const toast = useToast();
  const heroShards      = useGameStore(st => st.heroShards);
  const ownedHeroes     = useGameStore(st => st.ownedHeroes);
  const activeHeroIds   = useGameStore(st => st.activeHeroIds);
  const money           = useGameStore(st => st.money);
  const recruitFromShards = useGameStore(st => st.recruitHeroFromShards);
  const evolveHero      = useGameStore(st => st.evolveHero);
  const levelUpHero     = useGameStore(st => st.levelUpHero);
  const setHeroActive   = useGameStore(st => st.setHeroActive);
  const heroPower       = useGameStore(st => st.heroPower);
  const totalActiveHeroPower = useGameStore(st => st.totalActiveHeroPower);
  const heroAttackBonus  = useGameStore(st => st.heroAttackBonus);
  const heroDefenseBonus = useGameStore(st => st.heroDefenseBonus);
  const heroHealthBonus  = useGameStore(st => st.heroHealthBonus);

  // Owned heroes first (rarest first — the ones worth showing off), then the
  // still-locked roster with shard progress toward recruiting them.
  const owned = HERO_CATALOG.filter(h => ownedHeroes[h.id])
    .sort((a, b) => RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity]);
  const locked = HERO_CATALOG.filter(h => !ownedHeroes[h.id]);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={12} title="Active roster">
        <View style={s.rowBetween}>
          <Caption size={11}>Equipped commanders (buff the whole army, home or marching)</Caption>
          <Chip label={`${activeHeroIds.length}/${MAX_ACTIVE_HEROES}`} material="gold" />
        </View>
        <View style={[s.statStrip, s.mt8]}>
          <HeroStatPip label="POWER" value={totalActiveHeroPower()} ink="warn" />
          <HeroStatPip label="ATK %" value={Math.round(heroAttackBonus() * 100)} ink="good" />
          <HeroStatPip label="DEF %" value={Math.round(heroDefenseBonus() * 100)} ink="good" />
          <HeroStatPip label="HP %" value={Math.round(heroHealthBonus() * 100)} ink="good" />
        </View>
      </Panel>

      {owned.length === 0 && (
        <Panel padding={16}>
          <Caption size={11} align="center">
            No heroes recruited yet — collect 10 shards of the same hero on the Recruit tab to bring them on.
          </Caption>
        </Panel>
      )}

      {owned.map(def => {
        const o = ownedHeroes[def.id]!;
        const stats = heroStatsAt(def, o.level, o.star);
        const power = heroPower(def.id);
        const cap = LEVEL_CAP_BY_STAR[o.star];
        const atCap = o.level >= cap;
        const atMaxStar = o.star >= MAX_STAR;
        const shards = heroShards[def.id] ?? 0;
        const evolveCost = atMaxStar ? 0 : EVOLVE_SHARD_COST[o.star];
        const isActive = activeHeroIds.includes(def.id);

        const nextLevelCost = atCap ? 0 : heroLevelUpCost(def.rarity, o.level);
        const canLevelUp = !atCap && !money.lt(nextLevelCost);
        const maxLevelCost = atCap ? 0 : heroLevelUpCostRange(def.rarity, o.level, cap);
        const canLevelMax = !atCap && !money.lt(maxLevelCost);

        return (
          <Panel key={def.id} padding={12}>
            <View style={s.row}>
              <Slot3D size={46} material={RARITY_MATERIAL[def.rarity]}
                icon={<DataIcon icon={def.icon} size={22} />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                  <Chip label={RARITY_LABEL[def.rarity]} material={RARITY_MATERIAL[def.rarity]} />
                </View>
                <Caption size={11} numberOfLines={1}>{def.title}</Caption>
                <StarRow star={o.star} />
              </View>
            </View>

            <View style={s.statStrip}>
              <HeroStatPip label="ATK" value={stats.attack} />
              <HeroStatPip label="DEF" value={stats.defense} />
              <HeroStatPip label="HP" value={stats.health} />
              <HeroStatPip label="PWR" value={power} ink="warn" />
            </View>

            <Well contentStyle={s.wellPad} style={s.mt8}>
              <View style={s.rowBetween}>
                <Caption size={11}>Level {o.level} of {cap} ({STAR_LABEL(o.star)} cap)</Caption>
                <Caption size={11}>{shards.toLocaleString()} shards</Caption>
              </View>
              <Bar3D value={cap > 0 ? o.level / cap : 0} material={RARITY_MATERIAL[def.rarity]} height={10} style={s.mt4} />
            </Well>

            <Btn3D
              label={isActive ? 'Unequip' : 'Equip'}
              material={isActive ? 'red' : actionMaterial(activeHeroIds.length < MAX_ACTIVE_HEROES || isActive, 'green')}
              muted={!isActive && activeHeroIds.length >= MAX_ACTIVE_HEROES}
              disabled={!isActive && activeHeroIds.length >= MAX_ACTIVE_HEROES}
              fullWidth style={s.mt8}
              accessibilityLabel={`${isActive ? 'Unequip' : 'Equip'} ${def.name}`}
              onPress={() => {
                if (setHeroActive(def.id, !isActive)) {
                  toast.show({ variant: isActive ? 'warning' : 'success', title: isActive ? `${def.name} stood down` : `${def.name} equipped` });
                } else if (!isActive) {
                  toast.show({ variant: 'warning', title: 'Roster full', subtitle: `Unequip someone first — max ${MAX_ACTIVE_HEROES}` });
                }
              }}
            />

            {!atCap ? (
              <>
                <Btn3D
                  label={canLevelUp ? `Level up — ${fmt(nextLevelCost)}` : `Need ${fmt(nextLevelCost)}`}
                  material={actionMaterial(canLevelUp, 'blue')}
                  muted={!canLevelUp} disabled={!canLevelUp} fullWidth style={s.mt8}
                  accessibilityLabel={`Level up ${def.name}`}
                  onPress={() => { if (levelUpHero(def.id, 1)) toast.show({ variant: 'success', title: `${def.name} → Lv ${o.level + 1}` }); }}
                />
                {cap - o.level > 1 && (
                  <Btn3D
                    label={canLevelMax ? `Level to ${cap} — ${fmt(maxLevelCost)}` : `Max — need ${fmt(maxLevelCost)}`}
                    material={actionMaterial(canLevelMax, 'blue')}
                    muted={!canLevelMax} disabled={!canLevelMax} size="sm" fullWidth style={s.mt6}
                    accessibilityLabel={`Level ${def.name} to the cap`}
                    onPress={() => { if (levelUpHero(def.id, cap - o.level)) toast.show({ variant: 'success', title: `${def.name} → Lv ${cap}` }); }}
                  />
                )}
              </>
            ) : atMaxStar ? (
              <Well contentStyle={s.wellPad} style={s.mt8}>
                <ValueSm size={12} align="center" ink="money">Max star, max level</ValueSm>
              </Well>
            ) : (
              <Btn3D
                label={shards >= evolveCost ? `Evolve — ${evolveCost} shards` : `Need ${evolveCost} shards (have ${shards})`}
                material={actionMaterial(shards >= evolveCost, 'purple')}
                muted={shards < evolveCost} disabled={shards < evolveCost} fullWidth style={s.mt8}
                accessibilityLabel={`Evolve ${def.name} to Star ${o.star + 1}`}
                onPress={() => { if (evolveHero(def.id)) toast.show({ variant: 'success', title: `${def.name} evolved`, subtitle: `Star ${o.star + 1} — level cap ${LEVEL_CAP_BY_STAR[o.star + 1]}` }); }}
              />
            )}
          </Panel>
        );
      })}

      {locked.length > 0 && (
        <>
          <SectionTitle title="Not yet recruited" action={`${locked.length} remaining`} />
          {locked.map(def => {
            const shards = heroShards[def.id] ?? 0;
            const ready = shards >= RECRUIT_SHARD_COST;
            return (
              <Panel key={def.id} padding={12} style={ready ? undefined : s.dim}>
                <View style={s.row}>
                  <Slot3D size={40} material={ready ? RARITY_MATERIAL[def.rarity] : 'dim'} locked={!ready}
                    icon={<DataIcon icon={def.icon} size={18} />} />
                  <View style={s.shrink}>
                    <View style={s.titleRow}>
                      <ValueSm size={13} numberOfLines={1} containerStyle={s.shrink}>{def.name}</ValueSm>
                      <Chip label={RARITY_LABEL[def.rarity]} material={RARITY_MATERIAL[def.rarity]} />
                    </View>
                    <Caption size={11}>{shards.toLocaleString()} / {RECRUIT_SHARD_COST} shards</Caption>
                  </View>
                </View>
                <Bar3D value={Math.min(1, shards / RECRUIT_SHARD_COST)} material={RARITY_MATERIAL[def.rarity]} height={10} style={s.mt8} />
                <Btn3D
                  label={ready ? 'Recruit' : `Need ${RECRUIT_SHARD_COST - shards} more shards`}
                  material={actionMaterial(ready, 'green')}
                  muted={!ready} disabled={!ready} fullWidth style={s.mt8}
                  accessibilityLabel={`Recruit ${def.name}`}
                  onPress={() => { if (recruitFromShards(def.id)) toast.show({ variant: 'success', title: `${def.name} recruited!` }); }}
                />
              </Panel>
            );
          })}
        </>
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

const RARITY_ORDER: Record<HeroRarity, number> = { legendary: 2, epic: 1, rare: 0 };
const POOL_ICON: Record<RecruitPool, IconName> = { standard: 'gift', premium: 'gem' };
const POOL_MATERIAL: Record<RecruitPool, MaterialName> = { standard: 'blue', premium: 'gold' };

function HeroRecruitTab() {
  const toast = useToast();
  const money        = useGameStore(st => st.money);
  const nextFreeAt    = useGameStore(st => st.nextFreeRecruitAt);
  const recruitDraw   = useGameStore(st => st.recruitDraw);
  const lastResult    = useGameStore(st => st.lastHeroRecruitResult);
  const clearResult   = useGameStore(st => st.clearHeroRecruitResult);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {lastResult && (
        <Panel padding={12} title="Recruitment results" headerTone={POOL_MATERIAL[lastResult.pool]}>
          <View style={s.compRow}>
            {lastResult.pulls.map((p, i) => {
              const def = HERO_BY_ID[p.heroId];
              if (!def) return null;
              return (
                <View key={`${p.heroId}-${i}`} style={s.compItem}>
                  <Slot3D size={30} material={RARITY_MATERIAL[def.rarity]} icon={<DataIcon icon={def.icon} size={14} />} />
                  <Caption size={11}>+{p.shards}</Caption>
                </View>
              );
            })}
          </View>
          <Btn3D label="Dismiss" material="slate" size="sm" fullWidth style={s.mt8} onPress={clearResult} />
        </Panel>
      )}

      {(['standard', 'premium'] as RecruitPool[]).map(pool => {
        const freeReady = Date.now() >= (nextFreeAt[pool] ?? 0);
        const cost = RECRUIT_COST[pool];
        const canAfford1 = !money.lt(cost);
        const canAfford10 = !money.lt(cost * 10);
        return (
          <Panel key={pool} padding={12} title={POOL_LABEL[pool]} headerTone={POOL_MATERIAL[pool]}>
            <View style={s.row}>
              <Slot3D size={44} material={POOL_MATERIAL[pool]} icon={<DataIcon icon={POOL_ICON[pool]} size={20} />} />
              <View style={s.shrink}>
                <Caption size={11} numberOfLines={2}>
                  {SHARDS_PER_PULL} shards per pull, weighted {pool === 'premium' ? 'toward Epic & Legendary' : 'toward Rare'} heroes.
                </Caption>
              </View>
            </View>

            {freeReady ? (
              <Btn3D
                label="Free Recruit ×1"
                material="green" glow fullWidth style={s.mt8}
                accessibilityLabel={`Free recruit from ${POOL_LABEL[pool]}`}
                onPress={() => { if (recruitDraw(pool, 1, true)) toast.show({ variant: 'success', title: 'Free recruit claimed' }); }}
              />
            ) : (
              <CooldownButton readyAt={nextFreeAt[pool] ?? 0} />
            )}

            <View style={[s.row, s.mt8]}>
              <Btn3D
                label={`Recruit ×1 — ${fmt(cost)}`}
                material={actionMaterial(canAfford1, POOL_MATERIAL[pool])}
                muted={!canAfford1} disabled={!canAfford1} style={s.flex1}
                accessibilityLabel={`Recruit once from ${POOL_LABEL[pool]}`}
                onPress={() => { if (recruitDraw(pool, 1, false)) toast.show({ variant: 'success', title: 'Recruitment complete' }); }}
              />
              <Btn3D
                label={`×10 — ${fmt(cost * 10)}`}
                material={actionMaterial(canAfford10, POOL_MATERIAL[pool])}
                muted={!canAfford10} disabled={!canAfford10} style={s.flex1}
                accessibilityLabel={`Recruit ten times from ${POOL_LABEL[pool]}`}
                onPress={() => { if (recruitDraw(pool, 10, false)) toast.show({ variant: 'success', title: 'Recruitment complete', subtitle: '×10' }); }}
              />
            </View>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SCREEN — hub + drill-down, mirroring EmpireScreen
// ═════════════════════════════════════════════════════════════════════════════
/**
 * "Ready in 4m 12s" for whatever this section finishes soonest.
 *
 * Its own component so the once-a-second clock re-renders THIS LABEL and
 * nothing else. Calling useScreenNow() up in ArmyScreen would re-render all
 * four cards, their stat wells and their medallions every single second.
 */
function NextUp({ at, verb }: { at: number; verb: string }) {
  const now = useScreenNow(1000);
  const left = at - now;
  return (
    <Caption size={11} ink={left <= 0 ? 'good' : 'warn'} numberOfLines={1}>
      {left <= 0 ? 'Ready now' : `${verb} ${fmtDuration(left)}`}
    </Caption>
  );
}

/**
 * Live "supplies run out in …" warning.
 *
 * Only rendered while the roster is actually eating more than the empire
 * produces — a permanent banner would be noise, and the number is only
 * meaningful when it is counting down toward desertion.
 */
function StarvationBanner() {
  const supplies         = useGameStore(st => st.supplies);
  const suppliesPerSec   = useGameStore(st => st.suppliesPerSec);
  const armyUpkeepPerSec = useGameStore(st => st.armyUpkeepPerSec);

  const net = suppliesPerSec() - armyUpkeepPerSec();
  if (net >= 0) return null;

  const secondsLeft = supplies / -net;
  return (
    <View style={s.heroWrap}>
      <Panel padding={10}>
        <View style={s.row}>
          <Slot3D size={34} material="red" icon={<Icons.warning size={16} color="#FFFFFF" />} />
          <View style={s.shrink}>
            <ValueSm size={12} ink="bad" numberOfLines={1}>
              {supplies <= 0
                ? 'Supplies exhausted — troops are deserting'
                : `Supplies empty in ${fmtDuration(secondsLeft * 1000)}`}
            </ValueSm>
            <Caption size={11} numberOfLines={2}>
              Your army eats {(-net).toFixed(1)}/s more than the empire makes. Buy property or dismiss troops.
            </Caption>
          </View>
        </View>
      </Panel>
    </View>
  );
}

function SectionCard({ def, stats, badge, nextUp, onPress }: {
  def: SectionDef;
  stats: { val: string; ink: InkRole; lbl: string }[];
  /** Red bubble count — something in here needs the player's attention. */
  badge?: number;
  /** Soonest completion in this section, if anything is in flight. */
  nextUp?: { at: number; verb: string };
  onPress: () => void;
}) {
  return (
    <Btn3D
      material="steel" size="md" block fullWidth onPress={onPress} contentStyle={s.cardContent}
      accessibilityLabel={`${def.title}${badge ? `, ${badge} needs attention` : ''}`}
    >
      <View style={s.cardTop}>
        <View>
          <Slot3D size={50} material={def.material}
            icon={<DataIcon icon={def.icon} size={26} />} />
          {!!badge && badge > 0 && <Badge3D value={badge} style={s.cardBadge} />}
        </View>
        <View style={s.cardBody}>
          <View style={s.cardTitleRow}>
            <Value size={16} numberOfLines={1} containerStyle={s.shrink}>{def.title}</Value>
            {/* `compact` — same rule as EmpireScreen's sector cards: the
                category tag defers to the section name. "Military Research"
                needed 128px and was clipped to 118 while "Doctrine" kept all 66. */}
            <Chip label={def.badge} material={def.material} compact />
          </View>
          {nextUp
            ? <NextUp at={nextUp.at} verb={nextUp.verb} />
            : <Caption size={12} numberOfLines={3}>{def.desc}</Caption>}
        </View>
        {/* A plain chevron, not an IconBtn3D: the whole card is already the
            press target, so a nested button adds no affordance and puts a
            <button> inside a <button> on web, which is invalid markup. */}
        <View style={s.chevron}>
          <Icons.chevronRight size={18} color="#FFFFFF" />
        </View>
      </View>

      {stats.length > 0 && (
        <Well style={s.statsWell} contentStyle={s.statsRow}>
          {stats.map((st, i) => (
            <React.Fragment key={st.lbl}>
              {i > 0 && <View style={s.statDivider} />}
              <View style={s.stat}>
                <ValueSm size={14} ink={st.ink} numberOfLines={1} adjustsFontSizeToFit>{st.val}</ValueSm>
                <Label size={9} align="center" numberOfLines={1}>{st.lbl}</Label>
              </View>
            </React.Fragment>
          ))}
        </Well>
      )}
    </Btn3D>
  );
}

export default function ArmyScreen() {
  const [active, setActive] = useState<Section | null>(null);

  const troops          = useGameStore(st => st.troops);
  const trainingQueue   = useGameStore(st => st.trainingQueue);
  const hospital        = useGameStore(st => st.hospital);
  const activeHealing   = useGameStore(st => st.activeHealing);
  const activeMarch     = useGameStore(st => st.activeMarch);
  const spyMissions     = useGameStore(st => st.spyMissions);
  const battleReports   = useGameStore(st => st.battleReports);
  const barracksLevel   = useGameStore(st => st.barracksLevel);
  const hospitalLevel   = useGameStore(st => st.hospitalLevel);
  const activeBarracksUpgrade = useGameStore(st => st.activeBarracksUpgrade);
  const activeHospitalUpgrade = useGameStore(st => st.activeHospitalUpgrade);
  const activeResearch  = useGameStore(st => st.activeMilitaryResearch);
  const researchLevels  = useGameStore(st => st.militaryResearchLevels);
  const totalBattlesWon = useGameStore(st => st.totalBattlesWon);
  const maxBatchSize     = useGameStore(st => st.maxBatchSize);
  const hospitalCapacity = useGameStore(st => st.hospitalCapacity);
  const queueSlots       = useGameStore(st => st.queueSlots);
  const heroShards       = useGameStore(st => st.heroShards);
  const ownedHeroes      = useGameStore(st => st.ownedHeroes);
  const activeHeroIds    = useGameStore(st => st.activeHeroIds);
  const nextFreeRecruitAt = useGameStore(st => st.nextFreeRecruitAt);
  const totalActiveHeroPower = useGameStore(st => st.totalActiveHeroPower);

  const totalTroops = TROOP_CATALOG.reduce((sum, d) => sum + (troops[d.id] ?? 0), 0);
  const wounded  = COMBAT_CLASSES.reduce((sum, id) => sum + (hospital[id] ?? 0), 0);
  const unread = battleReports.filter(r => !r.read).length;
  const totalResearchLevels = MILITARY_RESEARCH.reduce((sum, d) => sum + (researchLevels[d.id] ?? 0), 0);
  const heroesOwnedCount = HERO_CATALOG.filter(h => ownedHeroes[h.id]).length;
  const heroRecruitable = HERO_CATALOG.filter(h => !ownedHeroes[h.id] && (heroShards[h.id] ?? 0) >= RECRUIT_SHARD_COST).length;
  const heroEvolvable = HERO_CATALOG.filter(h => {
    const o = ownedHeroes[h.id];
    return o && o.star < MAX_STAR && (heroShards[h.id] ?? 0) >= EVOLVE_SHARD_COST[o.star];
  }).length;
  // Snapshot, not a live subscription — the hub already re-renders whenever
  // hero state changes (a claim, a purchase), and a ticking clock up here
  // would re-render all five section cards every few seconds for a badge
  // that only needs to be roughly right (see the perf rule on useNow()).
  const heroesNow = Date.now();
  const heroFreeReady = (nextFreeRecruitAt.standard <= heroesNow ? 1 : 0) + (nextFreeRecruitAt.premium <= heroesNow ? 1 : 0);

  const slots = queueSlots();

  const stats: Record<Section, { val: string; ink: InkRole; lbl: string }[]> = {
    barracks: [
      { val: `LV ${barracksLevel}`, ink: 'primary', lbl: 'Barracks' },
      { val: fmtN(totalTroops), ink: 'primary', lbl: 'Troops' },
      { val: fmtN(maxBatchSize()), ink: 'warn', lbl: 'Max batch' },
      { val: `${trainingQueue.length}/${slots}`, ink: trainingQueue.length ? 'warn' : 'muted', lbl: 'Queues' },
    ],
    hospital: [
      { val: `LV ${hospitalLevel}`, ink: 'primary', lbl: 'Hospital' },
      { val: `${wounded}/${hospitalCapacity()}`, ink: wounded > 0 ? 'bad' : 'muted', lbl: 'Wounded' },
    ],
    war: [
      { val: String(totalBattlesWon), ink: 'good', lbl: 'Won' },
      { val: activeMarch ? 'OUT' : 'HOME', ink: activeMarch ? 'warn' : 'muted', lbl: 'Army' },
      { val: unread > 0 ? String(unread) : '—', ink: unread > 0 ? 'warn' : 'muted', lbl: 'New reports' },
    ],
    research: [
      { val: String(totalResearchLevels), ink: 'warn', lbl: 'Levels' },
      { val: activeResearch ? 'BUSY' : 'IDLE', ink: activeResearch ? 'good' : 'muted', lbl: 'Lab' },
    ],
    heroes: [
      { val: `${heroesOwnedCount}/${HERO_CATALOG.length}`, ink: 'primary', lbl: 'Recruited' },
      { val: `${activeHeroIds.length}/${MAX_ACTIVE_HEROES}`, ink: 'warn', lbl: 'Equipped' },
      { val: fmtN(totalActiveHeroPower()), ink: 'good', lbl: 'Power' },
    ],
  };

  /**
   * A badge means "something in here needs you", never merely "something is
   * happening" — anything in flight already shows a countdown instead. Badging
   * work that is simply underway trains players to ignore the bubble.
   */
  const badges: Record<Section, number> = {
    barracks: 0,
    hospital: wounded,
    war: unread,
    // An idle lab is wasted real time — the one thing that can never be caught up.
    research: activeResearch ? 0 : 1,
    heroes: heroRecruitable + heroEvolvable + heroFreeReady,
  };

  /** Soonest completion per section, or undefined when nothing is in flight. */
  const soonest = (times: number[]) =>
    times.length > 0 ? Math.min(...times) : undefined;

  const trainAt = soonest([
    ...trainingQueue.map(b => b.completesAt),
    ...(activeBarracksUpgrade ? [activeBarracksUpgrade.completesAt] : []),
  ]);
  const healAt = soonest([
    ...activeHealing.map(b => b.readyAt),
    ...(activeHospitalUpgrade ? [activeHospitalUpgrade.completesAt] : []),
  ]);
  const warAt    = soonest([
    ...(activeMarch ? [activeMarch.returnsAt] : []),
    ...spyMissions.map(m => m.returnsAt),
  ]);

  // Only worth a countdown when NEITHER free pull is ready yet — one ready now
  // is an action to take, not a wait, so it surfaces via the badge instead.
  const heroFreeAt = heroFreeReady === 0
    ? soonest([nextFreeRecruitAt.standard, nextFreeRecruitAt.premium])
    : undefined;

  const nextUp: Record<Section, { at: number; verb: string } | undefined> = {
    barracks: trainAt !== undefined ? { at: trainAt, verb: activeBarracksUpgrade ? 'Upgrade ready in' : 'Next batch in' } : undefined,
    hospital: healAt  !== undefined ? { at: healAt,  verb: activeHospitalUpgrade ? 'Upgrade ready in' : 'Next treated in' } : undefined,
    war:      warAt   !== undefined ? { at: warAt,   verb: 'Returns in' } : undefined,
    research: activeResearch ? { at: activeResearch.completesAt, verb: 'Completes in' } : undefined,
    heroes:   heroFreeAt !== undefined ? { at: heroFreeAt, verb: 'Next free recruit in' } : undefined,
  };

  // ── Drill-down ────────────────────────────────────────────────────────────
  if (active !== null) {
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        <Header3D title={SECTION_LABEL[active]} onBack={() => setActive(null)} />
        <View style={s.flex1}>
          {active === 'barracks' && <BarracksSection />}
          {active === 'hospital' && <HospitalSection />}
          {active === 'war'      && <WarSection />}
          {active === 'research' && <ResearchSection />}
          {active === 'heroes'   && <HeroesSection />}
        </View>
      </SafeAreaView>
    );
  }

  // ── Landing ───────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Header3D eyebrow="Military" title="Army Command" />
      <ArmyIntroModal />
      <ArmyHero />
      <ShieldBanner />
      <StarvationBanner />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.sectorList}>
          {SECTIONS.map(def => (
            <SectionCard
              key={def.id}
              def={def}
              stats={stats[def.id]}
              badge={badges[def.id]}
              nextUp={nextUp[def.id]}
              onPress={() => setActive(def.id)}
            />
          ))}
        </View>
        <View style={s.bottomPad} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },
  scroll:  { paddingHorizontal: 12, paddingTop: 4, gap: 10 },

  flex1:  { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },

  heroWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  cardBadge: { position: 'absolute', top: -6, right: -6 },
  queueStrip:     { flexDirection: 'row', gap: 8 },
  queueBay:       { flex: 1, minHeight: 78 },
  queueBayInner:  { alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 14 },
  queueBayFilled: { padding: 6, gap: 2, alignItems: 'stretch' },
  // Holds only the medallion and the cancel button — see the note in QueueSlot.
  queueHead:      { flexDirection: 'row', alignItems: 'center' },
  deltaWrap:      { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryCell: { width: '31%', gap: 1 },
  heroRow:  { flexDirection: 'row', gap: 6 },
  tabsWrap: { paddingHorizontal: 12, paddingBottom: 4, paddingTop: 4 },

  cell: { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 2 },
  pip:  { alignItems: 'center', paddingVertical: 6, paddingHorizontal: 3, gap: 1 },
  pipBar: { width: '100%', marginTop: 2 },

  row:        { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleRow:   { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginLeft: 4 },
  tierBlock:  { gap: 10 },

  statStrip: { flexDirection: 'row', gap: 4, marginTop: 10 },
  // Wraps: six matchup pills never occur, but two plus a caption can exceed
  // 360dp, and a clipped "Weak vs" is worse than a second line.
  matchRow:  { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  matchPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3 },
  upgradeVal: { flexDirection: 'row', alignItems: 'center', gap: 5 },

  compRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  compItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  stepperWrap: { gap: 6 },
  presetRow:   { flexDirection: 'row', gap: 6 },
  stepper:     { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepperVal:  { flex: 1, minWidth: 54 },

  plannerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },

  wellPad:  { paddingVertical: 8, paddingHorizontal: 10, gap: 3 },
  warnWell: { paddingVertical: 8, paddingHorizontal: 10, gap: 2 },

  chip: { paddingHorizontal: 7, paddingVertical: 2 },
  chipCompact: { paddingHorizontal: 4, paddingVertical: 2 },
  dim:  { opacity: 0.55 },

  mt4:  { marginTop: 4 },
  mt6:  { marginTop: 6 },
  mt8:  { marginTop: 8 },
  mt10: { marginTop: 10 },

  // Battle report — metadata strip, "vs" banner, comparison table
  reportMeta:  { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8 },

  vsSplit:     { flexDirection: 'row', gap: 6 },
  vsHalf:      { flex: 1 },
  vsHalfInner: { alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 6 },
  // Stretched over both halves and vertically centred, so the verdict badge
  // sits on the seam rather than inside either combatant's card.
  vsVerdict:   { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
                 alignItems: 'center', justifyContent: 'center' },

  compareHead:      { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 10 },
  compareRow:       { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 10 },
  // A flat low-alpha wash, so the stripe darkens correctly on both the steel
  // (dark) and paper (light) panel materials without needing a theme lookup.
  compareRowAlt:    { backgroundColor: 'rgba(0,0,0,0.13)' },
  compareCell:      { flex: 1 },
  compareLabelCell: { flex: 1 },

  spoilsRow:   { flexDirection: 'row', alignItems: 'center', gap: 12 },

  // Section cards — these values mirror EmpireScreen's SectorCard exactly.
  // `alignItems: 'stretch'` on cardContent is load-bearing: without it the card's
  // children don't constrain to the card width and the whole row overflows
  // horizontally (medallion pushed off-screen, description clipped both sides).
  sectorList:   { gap: 10 },
  cardContent:  { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  cardTop:      { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardBody:     { flex: 1, minWidth: 0, gap: 3 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statsWell:    { alignSelf: 'stretch' },
  statsRow:     { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 6 },
  stat:         { flex: 1, alignItems: 'center', gap: 2 },
  statDivider:  { width: 1.5, height: 22, backgroundColor: 'rgba(255,255,255,0.12)' },
  chevron:      { alignItems: 'center', justifyContent: 'center', width: 30, height: 30 },

  bottomPad: { height: 24 },
});
