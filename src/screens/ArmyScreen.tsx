import { ArmyForcesSummary } from '../components/army/ArmyForcesSummary';
import React, { useState, useMemo, useEffect, useCallback, memo } from 'react';
import { FeatureGuide } from '../components/FeatureGuide';
import { AdvancedOptions } from '../components/AdvancedOptions';
import { useGuidedView } from '../hooks/useGuidedView';
import { View, StyleSheet, ScrollView } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { DistrictScreen, DistrictStats } from '../components/town/DistrictScreen';
import { LocalArmyDistrict,OnlineArmyDistrict } from '../components/districts/DistrictBriefs';
import { useFacilityBack,useFacilityRoute } from '../components/districts/FacilityDistrict';
import { useDirectEntryBack } from '../hooks/useDirectEntryBack';
import { useIsFocused } from '@react-navigation/native';
import { useScreenNow } from '../context/ClockContext';
import { useGameStore } from '../store/gameStore';
import { useFocusSection } from '../lib/navFocus';
import { AdRescueButton } from '../components/AdRescueButton';
import { ActionCue } from '../components/ActionCue';
import { CommsModal } from '../components/CommsModal';
import { WorldModal, WorldCommand } from '../components/world/WorldModal';
import { useAuthStore } from '../store/authStore';
import { ARMY_HOME, armyDestination, offlineArmySection, type ArmyDestination } from '../lib/armyNavigation';
import type { NotifFocus } from '../data/notifications';
import { WorldBrief } from '../components/world/WorldBrief';
import { WorldMilitaryBrief, type WorldDestination } from '../components/world/WorldMilitaryBrief';
import type { WarRoomSection } from '../components/world/WorldWarRoom';
import { ProfileModal } from '../components/ProfileModal';
import { useToast } from '../components/ui';
import { resolveMaterial } from '../theme/skin';
import { useSkinTheme } from '../theme/skinTheme';
import {
  Tabs3D, Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Surface3D, Modal3D, Divider3D,
  Icon3D, HeroPortrait, TroopPortrait, T3D, Value, ValueSm, Caption, Label, glyphOn,
  type MaterialName, type InkRole, type GlyphName, type PortraitFlourish,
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
import { WARLORD_CATALOG, WARLORD_BY_ID, ARMY_CAMPAIGNS, campaignLock, warlordLootPool, deriveGhostArmy, type GhostSource } from '../data/warlords';
import { ATTACK_STANCES, attackStanceMods, formatArmyModifier, type AttackStance } from '../data/armyDoctrine';
import { ArmyCommandDesk } from '../components/army/ArmyCommandDesk';
import { ArmySectionCard } from '../components/army/ArmySectionCard';
import { ControlNetworkBrief } from '../components/ControlNetwork';
import {
  threatFromRatio, bestCounter, haulFraction, haulShortfall, suggestForce,
  THREAT_LABEL, THREAT_BLURB, type ThreatLevel,
  espionageForecast, spiesForTier, INTEL_TIER_FOR_VERDICT,
  SPY_VERDICT_LABEL, INTEL_TIER_UNLOCK, type SpyVerdict,
} from '../data/warRoom';
import {
  healingCost, healingDurationSec, marchSupplyCost,
  SPY_INFLUENCE_PER_UNIT, type BattleReport, type TrainingBatch, type IntelDossier,
} from '../store/slices/armySlice';
import {
  HERO_CATALOG, HERO_BY_ID, RARITY_MATERIAL, RARITY_LABEL,
  MAX_STAR, LEVEL_CAP_BY_STAR, RECRUIT_SHARD_COST, EVOLVE_SHARD_COST, MAX_ACTIVE_HEROES,
  HERO_BONUS_CAP, heroStatsAt, heroPowerOf, heroLevelUpCost, heroLevelUpCostRange, poolOdds, heroVeterancy,
  RECRUIT_COST, RECRUIT_FREE_INTERVAL_SEC, POOL_LABEL, SHARDS_PER_PULL,
  type HeroDef, type HeroRarity, type RecruitPool,
} from '../data/heroes';
import { rosterContributions, activeBays, suggestSwap } from '../data/heroRoster';
import { DESERTION_RATE_PER_MIN } from '../data/armyTick';
import { isShieldedUntil } from '../data/shield';
import { fetchLeaderboard, type LeaderboardRow } from '../hooks/useCloudSync';
import { toNumberSafe } from '../lib/num';
import { recommendTraining, TRAINING_DOCTRINES, type TrainingDoctrine } from '../data/armyPlanning';
import { t } from "../i18n";
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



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

/** The `green` accent's own rim/edge, for the keyline on an equipped card. */
const GREEN = resolveMaterial('green');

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
  spy: 'spy',
  heavy: 'shield',
  air: 'plane',
};

/** A troop-class glyph at any size, always from the class's own material. */
function TroopIcon3D({ id, size = 20, material }: {
  id: TroopClassId; size?: number; material?: MaterialName;
}) {
  return <Icon3D name={TROOP_GLYPH[id]} size={size} material={material ?? TROOP_BY_ID[id].material} />;
}

/**
 * Warlord glyphs by TIER, not by warlord.
 *
 * The eight NPC targets are read as a ranked ladder — you pick one by how
 * dangerous it is, not by which one has an anchor in its logo — so the glyph
 * escalates with the threat tier the material already colours. Deliberately
 * avoids every troop glyph: this list also shows enemy COMPOSITIONS, and a
 * target marked with a helmet next to a row of helmets is unreadable.
 */
const WARLORD_TIER_GLYPH: Record<number, GlyphName> = {
  1: 'store',    // street crew — a corner operation
  2: 'truck',    // dockside / border — they move things
  3: 'factory',  // industrial scale
  4: 'globe',    // regional power
  5: 'crown',    // kingpin
};

/**
 * Research glyphs by TARGET — the stat the node moves.
 *
 * Nodes in a branch all do "make numbers bigger", so the useful grouping is
 * WHICH number: three attack nodes across three branches should read alike.
 */
const RESEARCH_GLYPH: Record<string, GlyphName> = {
  attack: 'dagger', health: 'medal', defense: 'shield', range: 'crosshair',
  trainSpeed: 'dumbbell', trainCapacity: 'helmet',
  reviveSpeed: 'clock', reviveCapacity: 'user', survival: 'shield', evacChance: 'truck',
  supplies: 'store', upkeep: 'money', marchSpeed: 'bolt', tradecraft: 'spy',
};

/**
 * What each research target actually DOES in a battle, in one line.
 *
 * The cards printed "+3% → +5%" against a name like "Entrenchment" and left
 * the player to guess what 5% of what was being changed, and whether it
 * mattered before or after the volley. This is the missing half of the card.
 */
const RESEARCH_EFFECT_BLURB: Record<string, string> = {
  attack:        'Raises the damage every unit deals, in both the volley and melee.',
  health:        'Raises every unit\'s hit points, so fewer die per round.',
  defense:       'Mitigates incoming damage before it reaches health.',
  range:         'More units qualify for the opening volley, firing before melee starts.',
  marchSpeed:    'Shortens the round trip to a target and back.',
  trainSpeed:    'Cuts the time a recruitment batch takes in the barracks.',
  trainCapacity: 'Raises the maximum size of a single training batch.',
  supplies:      'Raises the stockpile ceiling your empire can hold.',
  upkeep:        'Lowers the supplies your standing army eats every minute.',
  tradecraft:    'Improves Operative success and the intel tier they bring home.',
  survival:      'More of the fallen arrive at the hospital instead of being lost.',
  reviveSpeed:   'Cuts the time wounded troops spend in a hospital bed.',
  reviveCapacity:'Raises how many wounded can be treated at once.',
  evacChance:    'Improves the odds a wounded unit is evacuated at all.',
};

/**
 * Hero glyphs — one per commander, because a roster IS a set of individuals.
 *
 * This is the one place in the app where a per-row glyph is right rather than
 * a per-category one: there are eight heroes, they never grow into hundreds,
 * and their whole appeal is that they are named characters you collect.
 */
/**
 * The five hub cards. Section identity, not category — these five are read
 * side by side on the landing page and are the app's map of the Army tab.
 */
const SECTION_GLYPH: Record<string, GlyphName> = {
  barracks: 'helmet',
  hospital: 'medal',
  war:      'army',
  research: 'research',
  heroes:   'crown',
};

/** Share-of-available presets in the attack planner. */
const FORCE_PRESETS = [0.25, 0.5, 0.75, 1] as const;

/** ±10% of what you hold, so a big roster isn't a hundred taps. */
const stepFor = (have: number) => Math.max(1, Math.floor(have / 10));

/** `+18%` / `—` — a combat multiplier as the bonus it represents. */
const pctMod = formatArmyModifier;

/** Threat verdict → the skin's own risk ramp. See data/warRoom.ts. */
const THREAT_MATERIAL: Record<ThreatLevel, MaterialName> = {
  walkover: 'green', favoured: 'teal', even: 'gold',
  hard: 'orange', suicide: 'red', unknown: 'slate',
};
const THREAT_INK: Record<ThreatLevel, InkRole> = {
  walkover: 'good', favoured: 'good', even: 'warn',
  hard: 'warn', suicide: 'bad', unknown: 'soft',
};
const THREAT_GLYPH: Record<ThreatLevel, GlyphName> = {
  walkover: 'crown', favoured: 'shield', even: 'crosshair',
  hard: 'warning', suicide: 'warning', unknown: 'eye',
};

/** Warlord id → tier, so the card can pick its escalation glyph. */
const TIER_OF: Record<string, number> = Object.fromEntries(
  WARLORD_CATALOG.map(w => [w.id, w.tier]),
);

/**
 * Heroes get PORTRAITS, not glyphs — see `ui3d/HeroPortrait.tsx`.
 *
 * They used to borrow one `Icon3D` mark each: the Quartermaster wore the
 * transport fleet's `truck`, the Field Medic wore the season ladder's `medal`,
 * the Street Boss wore the crew screen's `wheel`. Every one of those is
 * authored to say a CATEGORY, which is right on a tab bar and wrong on a named
 * character with a biography and a level curve — and two of them were doing
 * double duty in the avatar picker at the same time.
 *
 * Rarity still picks the frame's ceremony, so the portrait carries the tier as
 * a second signal on top of the material.
 */
const RARITY_FLOURISH: Record<HeroRarity, PortraitFlourish> = {
  rare: 'none', epic: 'spokes', legendary: 'burst',
};

/**
 * The handle a hero is known by, for places too narrow for the full name —
 * the 3 equip bays, the swap button, the results strip. Quoted nickname if
 * they have one ("Two-Time"), otherwise the surname, which is what actually
 * distinguishes "Iron Marta Kessler" from "Dana Volkov" in 90px.
 */
function shortName(def: HeroDef): string {
  const quoted = def.name.match(/[“"]([^”"]+)[”"]/);
  if (quoted) return quoted[1];
  const parts = def.name.split(' ');
  return parts[parts.length - 1];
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

/**
 * ⚠️ A `desc` has a HARD BUDGET of ~95 characters.
 *
 * The card gives it a ~185px column and `numberOfLines={3}` at 12px, which is
 * about 32 characters a line at 360dp. Every string here ran 105–140, so all
 * five cards ended in an ellipsis and two of them cut mid-word ("and a
 * bette…", "for more …") — the tail of each sentence, which is where the
 * second half of the pitch lived, was never readable on a phone at all.
 * Raising `numberOfLines` is not the fix: the card is one row of a five-card
 * hub and every extra line pushes the next section further off-screen.
 * Say the whole thing in one sentence; the drill-down explains the rest.
 */
const SECTIONS: SectionDef[] = [
  {
    id: 'barracks', icon: 'barracks', title: 'Barracks', badge: 'Recruitment',
    desc: 'Recruit seven roles, from Enforcers to Drones. Expand barracks to unlock units and training queues.',
    material: 'blue',
  },
  {
    id: 'hospital', icon: 'hospital', title: 'Field Hospital', badge: 'Recovery',
    desc: 'Treat the wounded and return them to duty. Upgrade for beds and faster recovery.',
    material: 'green',
  },
  {
    id: 'war', icon: 'battle', title: 'War Room', badge: 'Combat',
    desc: 'Scout rivals, plan a raid, and read the after-action reports.',
    material: 'red',
  },
  {
    id: 'research', icon: 'researchLab', title: 'Military Research', badge: 'Doctrine',
    desc: 'Permanent multipliers on every combat stat. Costs money and real time.',
    material: 'purple',
  },
  {
    id: 'heroes', icon: 'crown', title: 'Heroes', badge: 'Command',
    desc: `Recruit commanders from shards. Equip up to ${MAX_ACTIVE_HEROES} to buff the whole army.`,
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

function Cell({ value, label, ink = 'primary', wrapLabel = false }: { value: string; label: string; ink?: InkRole; wrapLabel?: boolean }) {
  return (
    <Well style={s.flex1} contentStyle={s.cell}>
      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label localize size={wrapLabel ? 8 : 9} align="center" numberOfLines={wrapLabel ? 2 : 1}
        containerStyle={wrapLabel ? { minHeight: 22, justifyContent: 'center', alignSelf: 'stretch' } : undefined}>{label}</Label>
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
      <T3D localize variant="label" size={compact ? 8 : 9} stroke={0} numberOfLines={1}>{label}</T3D>
    </Surface3D>
  );
}

function SectionTitle({ title, action }: { title: string; action?: string }) {
  return (
    <View style={s.sectionRow}>
      <T3D localize variant="heading" size={15} containerStyle={s.shrink} numberOfLines={1}>{title}</T3D>
      {!!action && <Caption localize size={11}>{action}</Caption>}
    </View>
  );
}

function CompositionRow({ army, empty = '—' }: { army: ArmyComposition; empty?: string }) {
  const parts = COMBAT_CLASSES.filter(id => (army[id] ?? 0) > 0);
  if (parts.length === 0) return <Caption localize size={11}>{empty}</Caption>;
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
 * ⚠️ THE QUEUE WAS FOUR EQUAL COLUMNS, AND THE EQUALITY WAS THE DEFECT.
 *
 * `MAX_QUEUE_SLOTS` bays sat in a `flexDirection: 'row'` strip, every one the
 * same width whether it held a live batch or nothing at all. On a 360dp phone
 * that is ~54px of inner width each — so a player with one batch running spent
 * three quarters of the strip on placeholders reading "BARRACKS L3 / L6 / L9"
 * (three restatements of one fact: buy a bigger barracks) and one quarter on
 * the only bay with anything to say.
 *
 * At 54px that bay could not say it either. Its head row is a 24px medallion
 * plus a 20px cancel button, which leaves ~10px for the CLASS — so the strip
 * printed a bare "×10" with no way to tell ten Enforcers from ten Raiders, the
 * countdown shrank to 9px, and the progress bar was 10px tall across 54px: a
 * dark sliver that reads as broken rather than as nearly-empty. The bay's own
 * header comment recorded fighting this ("the label column was handed NEGATIVE
 * space"), which is the sign the layout was wrong rather than the padding.
 *
 * A training queue is a LIST of at most four things, not a grid of fixed cells.
 * Each live batch gets the full width now, and the capacity that cost three
 * columns is one line of text that names every tier at once.
 */
function QueueRow({
  batch, index, speed, first, onCancel,
}: {
  batch: TrainingBatch;
  index: number;
  speed: number;
  first?: boolean;
  onCancel: (i: number) => void;
}) {
  const def = TROOP_BY_ID[batch.classId];
  const totalMs = batch.startedAt !== undefined ? batch.completesAt - batch.startedAt
    : trainingDurationSec(batch.classId, batch.count, speed) * 1000;

  return (
    <Panel.Row first={first}>
      <View style={s.queueHead}>
        {/* 40px, so the class is a PORTRAIT rather than a flat glyph — the
            kit's own threshold is 34px, and "which five characters are these"
            is exactly the compare-them-in-a-row case portraits exist for. */}
        <TroopPortrait troop={batch.classId} size={40} material={def.material} />
        <View style={s.shrink}>
          <ValueSm localize size={13} numberOfLines={1}>{def.name}</ValueSm>
          <Caption localize size={11} numberOfLines={1}><GameLocalizedMessage2 message={"×{{v1}} in training"} values={{v1: (batch.count.toLocaleString())}} /></Caption>
        </View>
        {/* Cancel is a destructive control on a batch the player paid for, so
            it keeps `red` — but at 26px beside a 40px portrait rather than
            crowding one at the same size, which is what made the old bay read
            as an error state. */}
        <IconBtn3D
          icon={<Icon3D name="close" size={11} material="paper" />}
          size={26}
          material="red"
          onPress={() => onCancel(index)}
          accessibilityLabel={`Cancel ${batch.count} ${def.name}`}
        />
      </View>
      <QueueProgress
        completesAt={batch.completesAt}
        totalMs={totalMs}
        material={def.material}
      />
    </Panel.Row>
  );
}

/**
 * Fill and countdown from ONE clock subscription.
 *
 * `Countdown` and `BatchProgress` are separate components, so the old bay paid
 * two `useScreenNow(1000)` subscriptions per batch to render two halves of the
 * same fact. `Bar3D` already draws an outlined centre label, so the remaining
 * time belongs inside the bar it describes — one subscriber, one element, and
 * the bar gets the full row width instead of 54px.
 */
function QueueProgress({
  completesAt, totalMs, material,
}: { completesAt: number; totalMs: number; material: MaterialName }) {
  const now = useScreenNow(1000);
  const remaining = Math.max(0, completesAt - now);
  const pct  = totalMs > 0 ? Math.min(1, Math.max(0, 1 - remaining / totalMs)) : 1;
  const done = remaining <= 0;
  return (
    <Bar3D
      value={done ? 1 : pct}
      material={done ? 'green' : material}
      height={18}
      label={done ? 'Ready — collecting' : fmtDuration(remaining)}
      style={s.mt8}
    />
  );
}

/**
 * The capacity the four placeholder columns used to spend the row on.
 *
 * Free slots and locked slots are two different statements and get one line
 * each. The locked line names EVERY tier at once ("Barracks L3 · L6 · L9"),
 * which is the same information three columns carried and is the form the
 * player can act on — it is a goal, so it says the number, and it is genuinely
 * unavailable, so `dim` is honest here rather than the misuse the
 * action-button rule warns about.
 */
function QueueCapacity({ free, lockedTiers }: { free: number; lockedTiers: number[] }) {
  if (free <= 0 && lockedTiers.length === 0) return null;
  return (
    <>
      {free > 0 && (
        <Panel.Row style={s.queueCapRow}>
          <Icon3D name="plus" size={14} material="blue" flat />
          <Caption localize size={11} ink="primary" containerStyle={s.shrink}><GameLocalizedMessage2 message="Queue slots available: {{count}}" values={{count: free}} /></Caption>
        </Panel.Row>
      )}
      {lockedTiers.length > 0 && (
        <Panel.Row style={s.queueCapRow}>
          <Icon3D name="locked" size={14} material="dim" flat />
          <Caption localize size={11} containerStyle={s.shrink}><GameLocalizedMessage2 message="Additional queue slots: {{count}} / Barracks: {{levels}}" values={{count: lockedTiers.length, levels: lockedTiers.map(l => `L${l}`).join(' · ')}} /></Caption>
        </Panel.Row>
      )}
    </>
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
      <T3D localize variant="label" size={9} stroke={0} numberOfLines={1}>{TROOP_BY_ID[id].name}</T3D>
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
      <Caption localize size={11} style={s.mt6} numberOfLines={2}>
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
          <T3D localize variant="label" size={9} stroke={0}><GameLocalizedMessage2 message={"+{{v1}}% DEF AT HOME"} values={{v1: (Math.round((WARDEN_HOME_DEFENSE - 1) * 100))}} /></T3D>
        </Surface3D>
        <Caption localize size={10} ink="soft" containerStyle={s.shrink} numberOfLines={2}>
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
/**
 * Materials and fuel beside the food bar: stock and hourly rate. Its own
 * component on a 5s tick, so the Barracks list never re-renders for a
 * resource trickle (rates are read imperatively; selectors return primitives).
 */
const ResourceStockRow = memo(function ResourceStockRow() {
  useScreenNow(5_000);
  const st = useGameStore.getState();
  const rates = st.armyResourceRates();
  const row = (label: string, stock: number, perSec: number, glyph: GlyphName, material: MaterialName) => (
    <View style={s.resourceCell} key={label}>
      <Icon3D name={glyph} size={18} material={material} flat />
      <View style={s.shrink}>
        <ValueSm size={13}>{fmtN(Math.floor(stock))}</ValueSm>
        <Caption size={10}>{t('{{v1}} · +{{v2}}/h', { v1: t(label), v2: fmtN(Math.floor(perSec * 3600)) })}</Caption>
      </View>
    </View>
  );
  return <View style={[s.resourceRow, s.mt8]}>
    {row('Materials', st.materials ?? 0, rates.materials, 'factory', 'blue')}
    {row('Fuel', st.fuel ?? 0, rates.fuel, 'truck', 'orange')}
  </View>;
});

function EmptyIn({ seconds }: { seconds: number }) {
  useScreenNow(1000);
  return <ValueSm localize size={12} ink="bad"><GameLocalizedMessage2 message={"Stockpile empty in {{v1}}"} values={{v1: (fmtDuration(seconds * 1000))}} /></ValueSm>;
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
          <Caption localize size={11} numberOfLines={3}>{blurb}</Caption>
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
            <Caption localize size={11}>{r.label}</Caption>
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
          <ValueSm localize size={12} align="center" ink="money">Fully upgraded</ValueSm>
        </Well>
      ) : activeUpgrade ? (
        <>
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <View style={s.rowBetween}>
              <ValueSm localize size={12}><GameLocalizedMessage2 message={"Upgrading to Level {{v1}}"} values={{v1: (activeUpgrade.toLevel)}} /></ValueSm>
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
      titleIcon={<Icon3D name="army" size={20} material="paper" flat />}
      headerTone="orange"
      scrollable
      maxWidth={420}
      footer={<Btn3D label="Let's go!" material="orange" size="lg" fullWidth glow onPress={dismiss} />}
    >
      <Caption localize size={12} style={s.mt8}>
        Train troops, care for the wounded, and prepare your next campaign.
      </Caption>
      {SECTIONS.map(def => (
        <View key={def.id} style={[s.row, s.mt10]}>
          <Slot3D size={38} material={def.material}
            icon={<Icon3D name={SECTION_GLYPH[def.id] ?? 'army'} size={19} material={def.material} />} />
          <View style={s.shrink}>
            <ValueSm localize size={13}>{def.title}</ValueSm>
            <Caption localize size={11} numberOfLines={2}>{def.desc}</Caption>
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
      <DistrictStats items={[{value:fmtN(armyPower()),label:'Local power',ink:'warn'},{value:fmtN(troopsInBarracks()),label:'Local troops'},
        {value:fmtN(Math.floor(supplies)),label:'Local supplies',ink:'money'},{value:`${net>=0?'+':''}${net.toFixed(1)}/s`,label:'Net supply',ink:netInk}]} />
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
            <ValueSm localize size={12} ink="good" numberOfLines={1}>Local campaign shield active</ValueSm>
            <Caption localize size={11}><GameLocalizedMessage2 message={"Local campaign protection: {{v1}} remaining. Shared-world protection is managed separately in Multiplayer."} values={{v1: (fmtDuration(until! - now))}} /></Caption>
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
  const [tab, setTab] = useState<'train' | 'upgrade' | 'discharge'>('train');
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
          onChange={k => setTab(k as 'train' | 'upgrade' | 'discharge')}
          material="blue"
        />
      </View>
      {tab === 'train' ? <TrainTroopsTab /> : tab === 'discharge' ? <DischargeTroopsTab /> : <BarracksUpgradeTab />}
    </View>
  );
}

function TrainTroopsTab() {
  const toast = useToast();
  const troops           = useGameStore(st => st.troops);
  const trainingQueue    = useGameStore(st => st.trainingQueue);
  const money            = useGameStore(st => st.money);
  const supplies         = useGameStore(st => st.supplies);
  const materials        = useGameStore(st => Math.floor(st.materials ?? 0));
  const fuel             = useGameStore(st => Math.floor(st.fuel ?? 0));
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
  const [doctrine, setDoctrine] = useState<TrainingDoctrine>('balanced');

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
  const recommendation = recommendTraining(troops,
    TROOP_CATALOG.filter(def => isTroopUnlocked(def.id)).map(def => def.id), doctrine, batchCap);
  const recommendedClass = recommendation && TROOP_BY_ID[recommendation.classId];
  const recommendedMax = recommendation
    ? maxTrainable(recommendation.classId, batchCap, toNumberSafe(money), supplies, materials, fuel)
    : null;
  const recommendedCount = recommendation && recommendedMax
    ? Math.min(recommendedMax.max, Math.max(1, Math.ceil(recommendation.deficit))) : 0;

  return (
    <FlashList
      data={TROOP_CATALOG}
      keyExtractor={(def: typeof TROOP_CATALOG[0]) => def.id}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <>
      {/*
        Logistics as three READOUTS plus one bar, not four label/value rows in
        three different formats. The numbers here answer three separate
        questions — how big is the army, how big a batch can I start, how much
        kit do I have — and putting them in `Cell`s matches how the same three
        facts already read in the Army hero strip one screen up.
      */}
      <Panel padding={12} title="Logistics"
        titleIcon={<Icon3D name="truck" size={18} material="paper" flat />}>
        <Caption localize size={11}>Choose a troop, set the quantity and check the cash and supplies cost before starting training.</Caption>
        <Caption localize size={11}>Your properties and fleet produce supplies over time. Troops consume supplies, so expand production if the net rate is negative.</Caption>
        {prod <= 0 && <Caption localize size={11} ink="warn">Buy a property or vehicle to start producing supplies, then return here to train troops.</Caption>}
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
            label={`${fmtN(Math.floor(supplies))} / ${fmtN(suppliesCap())} ${t('food')}`}
            height={22}
          />
        </View>
        <ResourceStockRow />
        {/* Net rate in per-MINUTE units. Upkeep is authored per minute and a
            supply swing reads as a rounding error at /s (−0.05/s vs −3.1/min). */}
        <View style={[s.rowBetween, s.mt8]}>
          <Caption localize size={11} containerStyle={s.shrink} numberOfLines={2}><GameLocalizedMessage2 message={"Empire makes {{v1}}/min · army eats {{v2}}/min"} values={{v1: ((prod * 60).toFixed(1)), v2: ((upkeep * 60).toFixed(1))}} /></Caption>
          <Chip
            label={`${net >= 0 ? '+' : ''}${(net * 60).toFixed(1)}/min`}
            material={net > 0 ? 'green' : net < 0 ? 'red' : 'slate'}
          />
        </View>
      </Panel>

      <Panel padding={10} title="Tactical Combat Advantage"
        titleIcon={<Icon3D name="shield" size={18} material="red" flat />}>
        <Caption size={11}>Deploying counter units grants up to +35% attack bonus in raids and defenses:</Caption>
        <View style={s.compRow}>
          <Caption size={10} ink="primary">🛡️ Enforcers beat Raiders (+35%)</Caption>
          <Caption size={10} ink="primary">⚡ Raiders beat Sharpshooters (+35%)</Caption>
          <Caption size={10} ink="primary">🎯 Sharpshooters beat Enforcers (+35%)</Caption>
        </View>
      </Panel>

      {net < 0 && (
        <Panel padding={12} title="Supply crisis" headerTone="red">
          <View style={s.row}>
            <Slot3D size={38} material="red" icon={<Icons.warning size={18} color="#FFFFFF" />} />
            <View style={s.shrink}>
              {supplies <= 0
                ? <ValueSm localize size={12} ink="bad">Stockpile empty — troops are deserting now</ValueSm>
                : <EmptyIn seconds={supplies / -net} />}
              <Caption localize size={11}><GameLocalizedMessage2 message={"Deserters leave cheapest-first, {{v1}}% of the roster per minute, until upkeep fits production again."} values={{v1: (Math.round(DESERTION_RATE_PER_MIN * 100))}} /></Caption>
            </View>
          </View>
        </Panel>
      )}

      <Well contentStyle={s.trainingPlan}>
        <View style={s.rowBetween}>
          <View style={s.shrink}>
            <Label localize size={9}>RECRUITMENT FOCUS</Label>
            <ValueSm localize size={14}>Shape the next batch</ValueSm>
          </View>
          <Icon3D name="target" size={21} material="blue" />
        </View>
        <Tabs3D tabs={TRAINING_DOCTRINES.map(d => ({ key: d.key, label: d.label }))}
          active={doctrine} onChange={key => setDoctrine(key as TrainingDoctrine)}
          material="blue" scrollable />
        <Caption size={11}>{TRAINING_DOCTRINES.find(d => d.key === doctrine)?.purpose}</Caption>
        {recommendedClass && (
          <View style={s.rowBetween}>
            <View style={s.shrink}>
              <ValueSm localize size={13} numberOfLines={1}>{recommendedClass.name}</ValueSm>
              <Caption size={10} numberOfLines={2}>
                {slotsFull ? 'Training queues are full'
                  : recommendedCount > 0 ? `${recommendedCount.toLocaleString()} suggested for your current roster`
                  : recommendedMax ? TRAIN_GATE_LABEL[recommendedMax.gate] : 'Not available'}
              </Caption>
            </View>
            <Btn3D label="Set batch" size="sm" material={recommendedCount > 0 && !slotsFull ? 'blue' : 'dim'}
              disabled={recommendedCount <= 0 || slotsFull} muted={recommendedCount <= 0 || slotsFull}
              onPress={() => setCounts(c => ({ ...c, [recommendedClass.id]: recommendedCount }))} />
          </View>
        )}
      </Well>

      <SectionTitle title="Training queues" action={`${trainingQueue.length} of ${slots} in use`} />
      <Panel flush>
        {trainingQueue.length === 0 && (
          <Panel.Row first style={s.queueHead}>
            <TroopPortrait troop="_unknown" size={40} material="slate" silhouette />
            <View style={s.shrink}>
              <ValueSm localize size={13} ink="soft">Nothing in training</ValueSm>
              <Caption localize size={11}>Pick a class below and start a batch.</Caption>
            </View>
          </Panel.Row>
        )}

        {trainingQueue.map((batch, i) => (
          <QueueRow
            key={`bay-${i}`}
            batch={batch}
            index={i}
            first={i === 0}
            speed={speed}
            onCancel={idx => {
              cancelTraining(idx);
              toast.show({ variant: 'warning', title: 'Batch cancelled', subtitle: 'Half the cash refunded' });
            }}
          />
        ))}

        <QueueCapacity
          free={Math.max(0, slots - trainingQueue.length)}
          lockedTiers={Array.from({ length: MAX_QUEUE_SLOTS }, (_, i) => i)
            .filter(i => i >= slots)
            .map(i => tierForQueueSlot(i + 1))
            .filter(l => l > 0)}
        />
      </Panel>

      <SectionTitle title="Recruit" action={`up to ${batchCap.toLocaleString()} per batch`} />
      </>}
      renderItem={({ item: def }: { item: typeof TROOP_CATALOG[0] }) => {
        const unlocked = isTroopUnlocked(def.id);
        const reqLevel = unlockLevelFor(def.id);
        const n = counts[def.id] ?? 0;
        const cost = trainingCost(def.id, n);
        const affordable = !money.lt(cost.money) && supplies >= cost.supplies && materials >= cost.materials && fuel >= cost.fuel;
        const canTrain = unlocked && !slotsFull && n > 0 && n <= batchCap && affordable;

        const per = trainingCost(def.id, 1);
        // Cap AND the reason for it come from the domain layer — the component
        // never recomputes an affordability rule (§2).
        const { max: maxN, gate } = maxTrainable(def.id, batchCap, toNumberSafe(money), supplies, materials, fuel);

        /**
         * Why the button is dim. A dead-end disabled control is the single most
         * confusing thing this screen could ship: four independent gates can
         * block a batch and only one of them is ever the real answer.
         */
        const blocker =
          slotsFull       ? 'Every training queue is busy'
          : n === 0       ? (maxN > 0 ? `You can afford up to ${maxN.toLocaleString()}` : TRAIN_GATE_LABEL[gate])
          : n > batchCap  ? `Max ${batchCap.toLocaleString()} per batch`
          : supplies < cost.supplies ? t('Short {{v1}} food', { v1: Math.ceil(cost.supplies - supplies).toLocaleString() })
          : materials < cost.materials ? t('Short {{v1}} materials', { v1: (cost.materials - materials).toLocaleString() })
          : fuel < cost.fuel ? t('Short {{v1}} fuel', { v1: (cost.fuel - fuel).toLocaleString() })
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

            {/*
              The card LEADS with the character now.

              It used to open on a two-line flavour caption, with the only art
              an 18px glyph in the header band — so five cards the player picks
              between by feel opened identically, as a wall of text. The recruit
              list is a character select: the portrait is the thing being
              chosen, so it gets the size that says so, with the pitch and the
              counter matchup reading beside it instead of above the stats.
            */}
            <View style={s.recruitHero}>
              <TroopPortrait troop={def.id} size={74} material={def.material} flourish="spokes" />
              <View style={s.recruitPitch}>
                <Caption localize size={11} numberOfLines={3}>{def.flavour}</Caption>
                <CounterHintRow id={def.id} />
              </View>
            </View>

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
                <Caption localize size={11}>Cash</Caption>
                <ValueSm size={12} ink={n > 0 && money.lt(cost.money) ? 'bad' : 'money'}>
                  {n > 0 ? fmt(cost.money) : `${fmt(per.money)} ea`}
                </ValueSm>
              </View>
              <View style={[s.rowBetween, s.mt4]}>
                <Caption localize size={11}>Food</Caption>
                <ValueSm localize size={12} ink={n > 0 && supplies < cost.supplies ? 'bad' : 'primary'}>
                  {n > 0 ? cost.supplies.toLocaleString() : <GameLocalizedMessage message={"{{v1}} ea"} values={{v1: (per.supplies)}} />}
                </ValueSm>
              </View>
              {per.materials > 0 && <View style={[s.rowBetween, s.mt4]}>
                <Caption localize size={11}>Materials</Caption>
                <ValueSm localize size={12} ink={n > 0 && materials < cost.materials ? 'bad' : 'primary'}>
                  {n > 0 ? cost.materials.toLocaleString() : <GameLocalizedMessage message={"{{v1}} ea"} values={{v1: (per.materials)}} />}
                </ValueSm>
              </View>}
              {per.fuel > 0 && <View style={[s.rowBetween, s.mt4]}>
                <Caption localize size={11}>Fuel</Caption>
                <ValueSm localize size={12} ink={n > 0 && fuel < cost.fuel ? 'bad' : 'primary'}>
                  {n > 0 ? cost.fuel.toLocaleString() : <GameLocalizedMessage message={"{{v1}} ea"} values={{v1: (per.fuel)}} />}
                </ValueSm>
              </View>}
              <View style={[s.rowBetween, s.mt4]}>
                <Caption localize size={11}>Time</Caption>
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
              <Caption localize size={11} ink={n === 0 && maxN > 0 ? 'soft' : 'warn'}
                align="center" style={s.mt4}>{blocker}</Caption>
            )}
          </Panel>
        );
      }}
      ListFooterComponent={<View style={s.bottomPad} />}
    />
  );
}


function DischargeTroopsTab() {
  const troops = useGameStore(st => st.troops);
  const dismissTroops = useGameStore(st => st.dismissTroops);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const toast = useToast();

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={12} title="Discharge Troops" headerTone="red">
        <Caption localize size={11}>
          Discharging troops instantly removes them from your roster. Use this to manage your upkeep if supplies are running low.
        </Caption>
      </Panel>
      {COMBAT_CLASSES.map(id => {
        const def = TROOP_BY_ID[id];
        const held = troops[id] ?? 0;
        if (held <= 0) return null;
        
        const n = counts[id] ?? 0;
        return (
          <Panel key={id} padding={12} headerTone="red" title={def.name}>
             <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12}}>
               <Chip label={`${held.toLocaleString()} HELD`} material="slate" />
               <Btn3D label="Max" size="sm" material="gold" onPress={() => setCounts(c => ({...c, [id]: held}))} />
             </View>
             <View style={s.stepper}>
                <IconBtn3D icon={<Icons.minus size={14} color="#FFFFFF" />} size={30} material="slate" onPress={() => setCounts(c => ({ ...c, [id]: Math.max(0, (c[id]??0) - 100) }))} />
                <Bar3D value={held > 0 ? n / held : 0} material="red" height={16} style={s.flex1} label={`${n.toLocaleString()} / ${held.toLocaleString()}`} />
                <IconBtn3D icon={<Icons.plus size={14} color="#FFFFFF" />} size={30} material="blue" onPress={() => setCounts(c => ({ ...c, [id]: Math.min(held, (c[id]??0) + 100) }))} />
             </View>
             <Btn3D label={n > 0 ? `Discharge ${n.toLocaleString()}` : "Discharge"} material={n > 0 ? "red" : "dim"} disabled={n <= 0} fullWidth style={s.mt8} onPress={() => {
                const ok = dismissTroops(id as any, n);
                if (ok) {
                   toast.show({ variant: 'success', title: 'Troops Discharged' });
                   setCounts(c => ({...c, [id]: 0}));
                }
             }} />
          </Panel>
        );
      })}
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
              <Label localize size={9}>Also unlocks</Label>
              <View style={s.compRow}>
                {next.unlocks.map(id => {
                  const TroopIcon = Icons[TROOP_BY_ID[id].icon];
                  return (
                    <View key={id} style={s.compItem}>
                      <TroopIcon size={13} color="#FFFFFF" />
                      <Caption localize size={11} ink="good">{TROOP_BY_ID[id].name}</Caption>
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
              {/* A portrait draws its own surface — never nest it in a Slot3D,
                  same rule HeroPortrait and AvatarEmblem carry. A class you
                  cannot recruit yet gets `silhouette` rather than a padlock:
                  the tier chip on the right already says it is locked, and a
                  flattened bust reads "not met yet" where a lock reads
                  "disabled". */}
              <TroopPortrait troop={def.id} size={42} silhouette={!have}
                material={have ? def.material : 'slate'} />
              <View style={s.shrink}>
                <ValueSm localize size={13}>{def.name}</ValueSm>
                <Caption localize size={11}>
                  {have ? 'Recruitable now' : <GameLocalizedMessage message={"Unlocks at Barracks L{{v1}}"} values={{v1: (lvl)}} />}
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
      {/* `primary` — see HeroStatPip: `soft` at 8px is 3.08:1 on a light well. */}
      <Label localize size={8} align="center" ink="primary">{label}</Label>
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
        <TroopPortrait troop={id} size={38} material="slate" silhouette />
        <View style={s.shrink}>
          <ValueSm localize size={13} ink="muted" numberOfLines={1}>{def.name}</ValueSm>
          {/* No flavour line. At 360dp this row has ~172px of text column and
              the shortest flavour in the catalogue needs 192 — every one of
              them ellipsised mid-sentence. The row's job is "this exists, here
              is the tier that opens it"; the pitch arrives when it unlocks. */}
          <Caption localize size={10} numberOfLines={1}>Locked until you upgrade</Caption>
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
  const healAllWounded   = useGameStore(st => st.healAllWounded);
  const hospitalLevel    = useGameStore(st => st.hospitalLevel);
  const hospitalCapacity = useGameStore(st => st.hospitalCapacity);
  const healSpeedMult    = useGameStore(st => st.healSpeedMult);
  const researchLevels   = useGameStore(st => st.militaryResearchLevels);

  const [counts, setCounts] = useState<Record<string, number>>({});
  const cap = hospitalCapacity();
  const wounded = COMBAT_CLASSES.reduce((sum, id) => sum + (hospital[id] ?? 0), 0);
  const inTreatment = activeHealing.reduce((sum, batch) => sum + batch.count, 0);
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
          value={cap > 0 ? Math.min(1, (wounded + inTreatment) / cap) : 0}
          material={wounded + inTreatment >= cap ? 'red' : 'green'}
          label={`${(wounded + inTreatment).toLocaleString()} / ${cap.toLocaleString()} beds occupied`}
          height={22}
        />
        {wounded > 0 && (
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <Label localize size={9}>By class</Label>
            <CompositionRow army={hospital} />
          </Well>
        )}
        <Caption localize size={11} style={s.mt8}>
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
                if (healAllWounded()) {
                  toast.show({ variant: 'success', title: 'Treating everyone', subtitle: `${wounded.toLocaleString()} wounded` });
                  setCounts({});
                } else toast.show({ variant: 'error', title: 'Treatment unavailable', subtitle: 'Check cash and medical supplies' });
              }}
            />
            {!!treatAllBlocker && (
              <Caption localize size={11} ink="warn" align="center" style={s.mt4}>{treatAllBlocker}</Caption>
            )}
          </>
        )}
      </Panel>

      {activeHealing.length > 0 && (
        <>
          <SectionTitle title="In treatment" />
          {activeHealing.map((batch, i) => {
            const def = TROOP_BY_ID[batch.classId];
            const totalMs = batch.startedAt !== undefined ? batch.readyAt - batch.startedAt
              : healingDurationSec(batch.classId, batch.count, speed) * 1000;
            return (
              <Panel key={`${batch.classId}-${batch.readyAt}-${i}`} padding={12}>
                <View style={s.row}>
                  <Slot3D size={38} material="green"
                    icon={<TroopIcon3D id={batch.classId} size={19} material="green" />} />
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
          <Caption localize size={11} align="center">No casualties. Keep it that way.</Caption>
        </Panel>
      ) : (
        COMBAT_CLASSES.filter(id => (hospital[id] ?? 0) > 0).map(id => {
          const def = TROOP_BY_ID[id];
          const have = hospital[id] ?? 0;
          const n = Math.min(have, counts[id] ?? 0);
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
                  icon={<TroopIcon3D id={id} size={19} material={def.material} />} />
                <View style={s.shrink}>
                  <View style={s.titleRow}>
                    <ValueSm localize size={13} numberOfLines={1} containerStyle={s.shrink}>{def.name}</ValueSm>
                    <Chip label={`${survivalPct}% survival`} material={survivalPct >= 50 ? 'green' : 'orange'} />
                  </View>
                  <Caption localize size={11}><GameLocalizedMessage message={"{{v1}} wounded"} values={{v1: (have.toLocaleString())}} /></Caption>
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
                  <Caption localize size={11} ink={supplies < cost.supplies ? 'bad' : 'soft'}><GameLocalizedMessage message={"{{v1}} kit"} values={{v1: (cost.supplies.toLocaleString())}} /></Caption>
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
                <Caption localize size={11} ink="warn" align="center" style={s.mt4}>{blocker}</Caption>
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
        <Caption localize size={11}>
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
  /** One-way march seconds; the round trip is twice this. */
  marchSec: number;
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
/**
 * `open` is a one-shot request from the hub, carried as `{ tab, seq }`.
 *
 * ⚠️ Not a `key` remount and not a plain prop. Remounting would re-run the
 * leaderboard fetch this component exists to hoist (see the note above), and a
 * plain prop cannot fire twice for the same value — "3 unread battle reports"
 * has to land on Reports every time it is tapped, including when the player is
 * already standing in the War Room on Targets. The counter is what makes a
 * repeat request distinguishable from no request.
 */
type WarTab = 'multiplayer' | 'campaigns' | 'targets' | 'spy' | 'reports';
function WarSection({ open }: { open?: { tab: WarTab; seq: number } }) {
  const [tab, setTab] = useState<WarTab>(open?.tab ?? 'multiplayer');
  const [commsOpen, setCommsOpen] = useState(false);
  const [worldOpen, setWorldOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [contactCode, setContactCode] = useState('');
  const [scoutTarget, setScoutTarget] = useState('');
  const [worldQuery, setWorldQuery] = useState('');
  const [worldTab, setWorldTab] = useState<'map' | 'forces' | 'reports'>('map');
  const [warSection, setWarSection] = useState<WarRoomSection>('command');
  const openMilitaryProfile = useCallback(() => setProfileOpen(true), []);
  const openMilitary = useCallback((destination: WorldDestination) => {
    setWorldQuery('');
    setWorldTab(destination === 'map' || destination === 'reports' ? destination : 'forces');
    if (destination !== 'map' && destination !== 'reports') setWarSection(destination);
    setWorldOpen(true);
  }, []);
  const openSeq = open?.seq ?? 0;
  const openTab = open?.tab;
  useEffect(() => {
    if (openSeq > 0 && openTab) setTab(openTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSeq]);
  const reports     = useGameStore(st => st.battleReports);
  const spyMissions = useGameStore(st => st.spyMissions);
  const totalEarned = useGameStore(st => st.totalEarned);
  const now = useScreenNow(5_000);

  const [ghosts, setGhosts] = useState<LeaderboardRow[]>([]);
  const [ghostsLoading, setGhostsLoading] = useState(true);
  const [localTargetsRequested, setLocalTargetsRequested] = useState(tab === 'targets' || tab === 'spy');
  useEffect(() => { if (tab === 'targets' || tab === 'spy') setLocalTargetsRequested(true); }, [tab]);

  useEffect(() => {
    if (!localTargetsRequested) return;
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
  }, [localTargetsRequested]);

  const targets: TargetVM[] = useMemo(() => {
    const npc: TargetVM[] = WARLORD_CATALOG.map(w => ({
      id: w.id, kind: 'npc', name: w.name, subtitle: w.title, icon: w.icon,
      material: TIER_MATERIAL[w.tier], power: compositionPower(w.army),
      lootPool: warlordLootPool(w, toNumberSafe(totalEarned)), army: w.army,
      defSpies: w.spies, marchSec: w.marchSec,
    }));
    const ghost: TargetVM[] = ghosts.map(row => {
      const g = deriveGhostArmy(row);
      return {
        id: g.id, kind: 'ghost', name: row.username, subtitle: 'Local rival simulation', icon: 'user',
        material: 'teal', power: g.power, lootPool: g.lootPool, army: g.army,
        defSpies: g.spies, marchSec: g.marchSec,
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
            { key: 'multiplayer', label: 'Multiplayer', glyph: 'shield' as const },
            { key: 'campaigns', label: 'Campaign', glyph: 'medal' as const },
            { key: 'targets', label: 'Skirmishes', glyph: 'target' as const },
            { key: 'spy',     label: 'Local intel', glyph: 'spy' as const, badge: spyBadge },
            { key: 'reports', label: 'Reports', glyph: 'ledger' as const, badge: unread },
          ]}
          active={tab}
          onChange={k => setTab(k as typeof tab)}
          material="red"
          scrollable
        />
      </View>
      {tab !== 'multiplayer' && <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
        <WorldBrief compact onOpen={() => openMilitary('command')} />
        <Caption localize size={10} style={{ marginVertical: 8 }}>Targets below are local simulations. Shared-world missions use your verified roster.</Caption>
      </View>}
      {tab === 'multiplayer' && <WorldMilitaryBrief onOpen={openMilitary} onProfile={openMilitaryProfile} />}
      {tab === 'campaigns' && <TargetsTab targets={targets.filter(target => !!WARLORD_BY_ID[target.id]?.campaign)} ghostsLoading={false} campaign onScout={id => { setScoutTarget(id); setTab('spy'); }} />}
      {tab === 'targets' && <TargetsTab targets={targets.filter(target => !WARLORD_BY_ID[target.id]?.campaign)} ghostsLoading={ghostsLoading} />}
      {tab === 'spy'     && <EspionageTab targets={targets} ghostsLoading={ghostsLoading} scoutTarget={scoutTarget} />}
      {tab === 'reports' && <ReportsTab />}
      <View style={{ paddingHorizontal: 12, paddingVertical: 8 }}><Btn3D label="Comms" sublabel="Players / Friends / Messages"
        material="teal" size="sm" fullWidth onPress={() => { setContactCode(''); setCommsOpen(true); }} /></View>
      {worldOpen && <WorldModal initialPlayerCode={worldQuery} initialTab={worldTab} initialWarSection={warSection} onClose={() => setWorldOpen(false)}
        onContact={code => { setContactCode(code); setCommsOpen(true); }} onOpenProfile={() => setProfileOpen(true)} />}
      {profileOpen && <ProfileModal visible onClose={() => setProfileOpen(false)}
        onOpenWorld={() => { setProfileOpen(false); openMilitary('command'); }} />}
      {commsOpen && <CommsModal visible initialQuery={contactCode} initialContactCode={contactCode} onClose={() => setCommsOpen(false)}
        onOpenWorld={code => { setCommsOpen(false); setWorldQuery(code); setWorldTab('map'); setWorldOpen(true); }} />}
    </View>
  );
}

/**
 * The threat verdict, as a real material.
 *
 * ⚠️ This replaced a `<View>` whose background and border were chosen by a
 * SIX-BRANCH ternary chain — written out twice, once for each theme — mapping
 * a `MaterialName` back to a hardcoded pastel. Twelve literals restating what
 * `resolveMaterial()` already publishes, and the chain covered only five of
 * `THREAT_MATERIAL`'s six values: `slate` (unknown) fell through to a neutral
 * default, so the ramp happened to look right while being one retune away from
 * silently mis-colouring a verdict.
 *
 * It is drawn at full saturation deliberately. The verdict is the answer to the
 * only question this card exists to ask, so it should be the most saturated
 * thing on it — the pods below are recessed and neutral for the same reason.
 */
function VerdictPill({ threat }: { threat: ThreatLevel }) {
  const mat = THREAT_MATERIAL[threat];
  return (
    <Surface3D material={mat} radius={8} depth={2} stroke={1.5} grow={false}
      contentStyle={s.verdictPill}>
      {/* `Icon3D` does not flip itself off SurfaceContext the way `T3D` does. */}
      <Icon3D name={THREAT_GLYPH[threat]} size={11} material={glyphOn(mat)} flat />
      <T3D variant="label" size={9} stroke={0} numberOfLines={1}>
        {THREAT_LABEL[threat].toUpperCase()}
      </T3D>
    </Surface3D>
  );
}

/** One recessed figure on a target card. See the pod comment in `renderTarget`. */
function StatPod({ glyph, glyphMaterial, label, value, ink }: {
  glyph: GlyphName; glyphMaterial: MaterialName; label: string; value: string; ink: InkRole;
}) {
  return (
    <Well style={s.flex1} contentStyle={s.targetStatPod}>
      <View style={s.targetStatEyebrow}>
        <Icon3D name={glyph} size={11} material={glyphMaterial} flat />
        {/* `primary` — see HeroStatPip: `soft` at 8px is 3.08:1 on a light well. */}
        <Label localize size={8} ink="primary" numberOfLines={1}>{label}</Label>
      </View>
      <ValueSm size={14} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</ValueSm>
    </Well>
  );
}

function TargetsTab({ targets, ghostsLoading, campaign = false, onScout }: {
  targets: TargetVM[]; ghostsLoading: boolean; campaign?: boolean; onScout?: (id: string) => void;
}) {
  const toast = useToast();
  const troops       = useGameStore(st => st.troops);
  const supplies     = useGameStore(st => st.supplies);
  const activeMarch  = useGameStore(st => st.activeMarch);
  const additionalMarches = useGameStore(st => st.additionalMarches);
  const cooldowns    = useGameStore(st => st.targetCooldowns);
  const dossiers     = useGameStore(st => st.intelDossiers);
  const launchAttack = useGameStore(st => st.launchAttack);
  const ownSideMods  = useGameStore(st => st.ownSideMods);
  const barracksLevel = useGameStore(st => st.barracksLevel);
  const campaignWins = useGameStore(st => st.armyCampaignWins);
  const researchLevels = useGameStore(st => st.militaryResearchLevels);
  const activeHeroes = useGameStore(st => st.activeHeroIds);
  const ownedHeroes = useGameStore(st => st.ownedHeroes);
  const heroXp = useGameStore(st => st.heroXp);
  const facilities = useGameStore(st => st.facilities);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- The structural signature contains every scene flag; counters must not rebuild the scene.
  const combatMods = useMemo(() => ownSideMods(false), [ownSideMods, researchLevels,
    activeHeroes, ownedHeroes, heroXp, facilities]);
  const now = useScreenNow(5_000);

  const [picked, setPicked] = useState<TargetVM | null>(null);

  const marches = activeMarch ? [activeMarch, ...additionalMarches] : additionalMarches;

  const npcTargets = targets.filter(t => t.kind === 'npc');
  const ghostTargets = targets.filter(t => t.kind === 'ghost');

  // Your whole standing army, as the yardstick every card is measured against.
  const myPower = compositionPower(troops as ArmyComposition);

  const renderTarget = (t: TargetVM) => {
    const cd = (cooldowns[t.id] ?? 0) - now;
    const inFlight = marches.some(m => m.targetId === t.id);
    const intel = dossiers[t.id];
    const hasIntel = !!intel && intel.expiresAt > now && intel.tier >= 2;
    const threat = threatFromRatio(myPower, t.power, hasIntel);
    const counter = hasIntel ? bestCounter(t.army) : null;
    const isNpc = t.kind === 'npc';
    const wDef = isNpc ? WARLORD_BY_ID[t.id] : null;
    const locked = wDef ? campaignLock(wDef, barracksLevel, campaignWins) : null;
    const needsIntel = !!wDef?.campaign?.intelRequired && !(intel?.expiresAt > now);
    const tierNum = TIER_OF[t.id] ?? 1;
    const tierMat = TIER_MATERIAL[tierNum] ?? 'slate';
    const headerTone: MaterialName = isNpc
      ? (threat === 'unknown' ? tierMat : THREAT_MATERIAL[threat])
      : 'teal';

    return (
      <Panel
        key={t.id}
        padding={14}
        headerTone={headerTone}
        title={t.name}
        titleIcon={
          <Icon3D
            name={isNpc ? (WARLORD_TIER_GLYPH[tierNum] ?? 'crosshair') : 'user'}
            size={18}
            material="paper"
            flat
          />
        }
        titleRight={
          isNpc ? (
            <Chip label={wDef?.campaign ? (campaignWins[t.id] > 0 ? 'CLEARED' : `CH ${wDef.campaign.chapter}`) : `TIER ${tierNum}`} material={campaignWins[t.id] > 0 ? 'green' : tierMat} compact />
          ) : (
            <Chip label="PLAYER" material="teal" compact />
          )
        }
      >
        {/* Top Dossier Header */}
        <View style={s.targetDossierRow}>
          <Slot3D
            size={48}
            material={threat === 'unknown' ? tierMat : THREAT_MATERIAL[threat]}
            icon={
              <Icon3D
                name={isNpc ? ((wDef?.icon as any) ?? THREAT_GLYPH[threat]) : 'user'}
                size={24}
                material={threat === 'unknown' ? tierMat : THREAT_MATERIAL[threat]}
              />
            }
          />
          <View style={s.shrink}>
            {/* Verdict FIRST. The flavour tag used to lead and the answer to
                "can I win this" trailed it. */}
            <View style={s.targetTagRow}>
              <VerdictPill threat={threat} />
              <Chip
                label={isNpc ? t.subtitle.toUpperCase() : 'RIVAL EMPIRE'}
                material={isNpc ? 'slate' : 'teal'}
                compact
              />
            </View>
            <Caption size={11} numberOfLines={2} style={s.mt4}>
              {isNpc && wDef?.backstory ? wDef.backstory : THREAT_BLURB[threat]}
            </Caption>
          </View>
        </View>

        {/*
          ⚠️ These three pods carried SIX hand-written palettes — three light
          ones in the stylesheet and three dark ones inline behind `isDark` —
          i.e. eighteen literal colours re-deriving what a `Material` already
          publishes. A `Well` is the kit's recessed pod and follows the theme by
          itself; meaning is carried by the glyph and by semantic ink, which is
          the rule the kit states ("say what text MEANS, never what colour it
          is"). The verdict pill above is then the only saturated thing on the
          card, which is correct — it is the answer.

          Two of the three marks were BITMAPS. `Icons.money` and `Icons.swords`
          are `createImageGameIcon` overrides, so `size={11}` drew a 26px
          picture in an unclipped 11px box and the `color` prop was discarded
          outright — which meant the swords' `hasIntel ? gold : grey`, the only
          thing distinguishing a real enemy-force reading from a guess, never
          rendered at all.
        */}
        <View style={s.targetStatGrid}>
          <StatPod
            glyph="money" glyphMaterial="gold" label="EST. LOOT"
            value={fmt(t.lootPool)} ink="money"
          />
          <StatPod
            glyph="crosshair" glyphMaterial={hasIntel ? 'red' : 'slate'} label="THEIR FORCE"
            value={hasIntel ? fmtN(t.power) : '???'} ink={hasIntel ? 'warn' : 'muted'}
          />
          {/* The ratio, not your power. `threatFromRatio` branches on exactly
              this number, so printing it makes the verdict above checkable and
              shows how far off the next band you are — the bands are 0.6 /
              1.15 / 1.6 / 2.5, and `even` starts at 1.15 rather than parity
              because the defender holds DEFENDER_HOME_DEFENSE. */}
          <StatPod
            glyph="target" glyphMaterial={hasIntel ? THREAT_MATERIAL[threat] : 'slate'} label="VS YOU"
            value={!hasIntel ? '???' : t.power <= 0 ? '∞' : `${(myPower / t.power).toFixed(2)}×`}
            ink={hasIntel ? THREAT_INK[threat] : 'muted'}
          />
        </View>

        {/* Intel / Composition Counter */}
        {hasIntel ? (
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <View style={s.rowBetween}>
              <Label localize size={9}>DEFENDING GARRISON</Label>
              <Chip label="INTEL ACTIVE" material="teal" compact />
            </View>
            <CompositionRow army={t.army} />
            {/* ⚠️ Deliberately NOT its own saturated surface. This replaced a
                mint `#ECFDF5` box (plus a hand-written dark twin), and the
                obvious swap — a `green` Surface3D — measured 1.5:1 on its own
                caption: `green`'s face is a light one, so the `soft` ink a
                Caption takes on a dark-tone material lands mid-grey on top of
                it. Two lines of advice do not need a background to be found
                inside a well that holds nothing else; the glyph and the inked
                class name carry it, which is what the recon callout below and
                the rest of this screen already do. */}
            {counter && (
              <View style={[s.counterRow, s.mt6]}>
                <TroopIcon3D id={counter} size={18} />
                <Caption size={11} containerStyle={s.shrink} numberOfLines={2}>
                  Bring <Caption localize size={11} ink="good">{TROOP_BY_ID[counter].name}</Caption>{' '}
                  — they counter this garrison.
                </Caption>
              </View>
            )}
          </Well>
        ) : (
          <Well contentStyle={s.reconCallout} style={s.mt8}>
            <Icon3D name="spy" size={20} material="purple" flat />
            <Caption size={11} containerStyle={s.shrink} numberOfLines={2}>
              Unscouted. Send Operatives from the <Caption localize size={11} ink="good">Espionage</Caption>{' '}
              tab to reveal their garrison and unlock the win estimate.
            </Caption>
          </Well>
        )}

        {wDef?.campaign && <View style={s.mt8}>
          <Label localize size={9}>MISSION OBJECTIVE</Label>
          <Caption localize size={11} style={s.mt4}>{wDef.campaign.objective}</Caption>
          {wDef.enemyMods && <Caption localize size={10} ink="warn" style={s.mt4}>Fortified: +20% defense / +10% health</Caption>}
        </View>}
        {locked ? <Btn3D label={locked} material="dim" fullWidth disabled style={s.mt10} />
        : needsIntel ? <Btn3D label="Scout before deploying" material="purple" fullWidth style={s.mt10} onPress={() => onScout?.(t.id)} />
        : inFlight || marches.length >= 3 ? (
          <Btn3D
            label={inFlight ? 'Operation in progress' : 'All operation slots in use'}
            material="dim"
            size="md"
            fullWidth
            disabled
            style={s.mt10}
          />
        ) : cd > 0 ? (
          <CooldownButton readyAt={cooldowns[t.id]} />
        ) : (
          <Btn3D
            label="Plan attack"
            material="red"
            size="md"
            fullWidth
            style={s.mt10}
            accessibilityLabel={`Plan attack on ${t.name}`}
            onPress={() => setPicked(t)}
          />
        )}
      </Panel>
    );
  };

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {campaign && <View style={{ gap: 8, paddingVertical: 8 }}>
        <Value localize size={20}>District Liberation</Value>
        <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} / {{v2}} chapters secured"} values={{v1: (ARMY_CAMPAIGNS.filter(mission => campaignWins[mission.id] > 0).length), v2: (ARMY_CAMPAIGNS.length)}} /></Caption>
        <Bar3D value={ARMY_CAMPAIGNS.filter(mission => campaignWins[mission.id] > 0).length / ARMY_CAMPAIGNS.length} material="teal" height={12} />
      </View>}
      {marches.length > 0 && (
        <Panel padding={14} title={`Operations in the field · ${marches.length}/3`} headerTone="orange">
          {marches.map((march, index) => (
            <View key={`${march.targetId}:${march.returnsAt}`} style={index > 0 ? s.mt10 : undefined}>
              <View style={s.row}>
                <Slot3D size={44} material="orange" icon={<Icon3D name="army" size={21} material="orange" />} />
                <View style={s.shrink}>
                  <Value size={15}>{march.targetName}</Value>
                  <Countdown target={march.returnsAt} prefix="Returns in " ink="warn" />
                </View>
              </View>
              <CompositionRow army={march.army} />
            </View>
          ))}
          <Caption localize size={11} style={s.mt8}>
            Troops in the field are reserved. Raids strike only the garrison left at home.
          </Caption>
        </Panel>
      )}
      {/*
        The tab opens on YOUR side of every fight.

        ⚠️ "Your power" used to be the third stat pod on EVERY target card —
        the same number reprinted 28 times down a scrolling list, because a
        standing army does not vary by who you point it at. It belongs here,
        once, as the yardstick the cards below are measured against; the pod it
        vacated now carries the RATIO, which is the per-target figure
        `threatFromRatio` actually branches on. Troops and supplies join it
        because those are the other two things that can stop a march, and both
        used to be discoverable only from inside the planner modal.

        This also replaced a hand-rolled cream card (`#FFFDF9` on `#CBD5E1`,
        with its own `isDark &&` colour branch and a 6px dot named "pulse" that
        never pulsed) whose entire content was the fair-play notice — a
        boilerplate disclaimer rendered as the largest, brightest element on the
        screen, sitting above the targets it was a footnote to.
      */}
      <Panel padding={12} title="Your standing army" headerTone="blue"
        titleIcon={<Icon3D name="army" size={18} material="paper" flat />}>
        <View style={s.heroRow}>
          <Cell value={fmtN(myPower)} label="Power" ink={myPower > 0 ? 'good' : 'bad'} />
          <Cell value={fmtN(compositionTotal(troops as ArmyComposition))} label="Troops" />
          <Cell value={fmtN(Math.floor(supplies))} label="Supplies" ink="warn" />
        </View>
        {myPower === 0 && (
          <Caption localize size={11} ink="warn" style={s.mt8} numberOfLines={2}>
            Nothing to send. Recruit a force in the Barracks before picking a target.
          </Caption>
        )}
        {/* The ghost-PvP guarantee. `deriveGhostArmy` builds a rival's force
            from their public leaderboard row and their save is never read or
            written — that promise has to keep being made on screen. */}
        <Caption size={11} style={s.mt8}>
          Rival raids are simulated from public standings — their save is never read or
          written. Your <Caption localize size={11} ink="good">Legal Vault</Caption> is never
          lootable, and shielded accounts never appear here.
        </Caption>
      </Panel>

      <SectionTitle title={campaign ? 'Campaign chapters' : 'Warlords'} action={`${Math.max(0, 3 - marches.length)} operation slots free`} />
      {npcTargets.map(renderTarget)}

      {!campaign && <><SectionTitle title="Rival Empires" action={ghostsLoading ? 'loading…' : `${ghostTargets.length} on the board`} />
      {ghostsLoading ? (
        <Panel padding={16}>
          <Caption localize size={11} align="center">Pulling the global leaderboard…</Caption>
        </Panel>
      ) : ghostTargets.length === 0 ? (
        <Panel padding={16}>
          <Caption localize size={11} align="center">No rival empires on the leaderboard yet.</Caption>
        </Panel>
      ) : ghostTargets.map(renderTarget)}</>}
      <View style={s.bottomPad} />

      {picked && (
        <AttackPlanner
          target={picked}
          troops={troops}
          supplies={supplies}
          hasIntel={!!dossiers[picked.id] && dossiers[picked.id].expiresAt > Date.now() && dossiers[picked.id].tier >= 2}
          mods={combatMods}
          onClose={() => setPicked(null)}
          onLaunch={(force, stance) => {
            if (launchAttack(picked.id, picked.kind, force, picked.ghost, stance)) {
              toast.show({ variant: 'success', title: 'Army on the march', subtitle: picked.name });
              setPicked(null);
            } else {
              toast.show({ variant: 'error', title: 'Cannot launch', subtitle: 'Check intel, cooldown, slots and available troops' });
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
  onLaunch: (army: ArmyComposition, stance: AttackStance) => void;
}) {
  const suggest = () => suggestForce(troops, hasIntel ? target.army : emptyComposition(), marchSupplyCost, Math.max(1, Math.floor(supplies)));
  const [force, setForce] = useState<ArmyComposition>(suggest);
  const [stance, setStance] = useState<AttackStance>('balanced');
  const [confirmedPlan, setConfirmedPlan] = useState<string | null>(null);
  const planKey = `${target.id}:${stance}:${COMBAT_CLASSES.map(id => force[id]).join(',')}`;
  const shieldConfirmed = confirmedPlan === planKey;
  const shielded = useGameStore(st => st.isShielded)();
  const researchLevels = useGameStore(st => st.militaryResearchLevels);
  const garrisonLeft = COMBAT_CLASSES.reduce((sum, id) => sum + Math.max(0, (troops[id] ?? 0) - force[id]), 0);
  const combatMods = useMemo(() => attackStanceMods(mods, stance), [mods, stance]);
  const enemyMods = WARLORD_BY_ID[target.id]?.enemyMods ?? NO_MODS;
  const armyPresets = useGameStore(st => st.armyPresets) ?? {};
  const saveArmyPreset = useGameStore(st => st.saveArmyPreset);
  const deleteArmyPreset = useGameStore(st => st.deleteArmyPreset);
  const toast = useToast();

  const total = compositionTotal(force);
  const supplyCost = marchSupplyCost(force);
  const validForce = COMBAT_CLASSES.every(id => Number.isSafeInteger(force[id])
    && force[id] >= 0 && force[id] <= (troops[id] ?? 0));
  const canLaunch = total > 0 && supplies >= supplyCost && validForce;

  // The force the player has PICKED, not their whole army — the briefing has
  // to describe the march they are about to launch, not the one they could.
  const myPower = compositionPower(force);
  const threat = threatFromRatio(myPower, target.power, hasIntel);
  const capacity = COMBAT_CLASSES.reduce((sum, id) => sum + force[id] * TROOP_BY_ID[id].carryCapacity, 0);
  const shortfall = haulShortfall(capacity, target.lootPool);
  const anyTroops = COMBAT_CLASSES.some(id => (troops[id] ?? 0) > 0);
  const noBonuses = mods.attackMult <= 1 && mods.defenseMult <= 1 && mods.healthMult <= 1;

  /**
   * Bounded Monte Carlo trials, seeded off the exact force + target — so nudging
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
    let losses = 0;
    let haul = 0;
    const TRIALS = 48;
    for (let i = 0; i < TRIALS; i++) {
      const result = resolveBattle(force, combatMods, target.army, enemyMods, rng);
      losses += compositionTotal(result.attackerLosses);
      if (result.outcome === 'attacker_win') {
        wins++;
        haul += Math.floor(Math.min(result.lootCapacity, target.lootPool * result.marginOfVictory));
      }
    }
    return {
      winPct: Math.round((wins / TRIALS) * 100),
      expectedLosses: Math.round(losses / TRIALS),
      expectedHaul: Math.round(haul / TRIALS),
    };
  }, [force, hasIntel, combatMods, enemyMods, target.army, target.id, target.lootPool, total]);

  // The "which class should I bring" answer now lives in data/warRoom.ts as
  // `bestCounter`, so the TARGET CARD can show it too — advice that only
  // existed one modal deep gave the list a number and no reason to act on it.

  return (
    <Modal3D
      visible
      onClose={onClose}
      // Just the name. "Attack The Scrapyard Kings" is 26 characters and the
      // header has room for about 20 at 360dp — measured, it ellipsised. The
      // red band and the crossed-swords glyph already say "attack".
      title={target.name}
      titleIcon={<Icon3D name="army" size={20} material="paper" flat />}
      headerTone="red"
      scrollable
      maxWidth={420}
      footer={
        <Btn3D
          label={
            total === 0 ? 'Select a force'
            : !validForce ? 'Adjust force to available troops'
            : supplies < supplyCost ? t('Need {{v1}} more supplies', {v1: Math.ceil(supplyCost - supplies).toLocaleString()})
            : shielded && !shieldConfirmed ? 'Confirm: end protection and march'
            : `March — ${total.toLocaleString()} troops`
          }
          material={actionMaterial(canLaunch, 'red')}
          size="lg" fullWidth muted={!canLaunch} disabled={!canLaunch} glow={canLaunch}
          onPress={() => {
            if (shielded && !shieldConfirmed) { setConfirmedPlan(planKey); return; }
            onLaunch(force, stance);
          }}
        />
      }
    >
      <Label localize size={10}>ATTACK STANCE</Label>
      <Tabs3D tabs={Object.entries(ATTACK_STANCES).map(([key, rule]) => ({ key, label: rule.label }))}
        active={stance} onChange={key => { setStance(key as AttackStance); setConfirmedPlan(null); }} material="red" style={s.mt6} />
      <Caption localize size={11} style={s.mt6}>
        {stance === 'assault' ? '+15% attack / -15% defense' : stance === 'cautious' ? '-10% attack / +20% defense / 20% longer journey' : 'Standard attack, defense and journey time'}
      </Caption>
      {shielded && <Caption localize size={11} ink="warn" style={s.mt8}>Launching an attack permanently ends your new-player protection.</Caption>}
      <View style={s.mt10}><Divider3D horizontal /></View>
      {/*
        The briefing, ABOVE the pickers.
        The modal used to open straight onto four steppers with no statement of
        what the player was walking into — the win estimate was below the fold,
        under the fold's own fold. You decide whether to fight, then how.
      */}
      <Panel padding={12} headerTone={THREAT_MATERIAL[threat]}
        title={THREAT_LABEL[threat]}
        titleIcon={<Icon3D name={THREAT_GLYPH[threat]} size={18} material="paper" flat />}>
        <Caption localize size={11}>{THREAT_BLURB[threat]}</Caption>
        <View style={[s.heroRow, s.mt8]}>
          <Cell value={fmtN(myPower)} label="Your force" ink={myPower > 0 ? 'good' : 'muted'} />
          <Cell value={hasIntel ? fmtN(target.power) : '???'} label="Their force" ink={hasIntel ? 'warn' : 'muted'} />
          <Cell
            value={!hasIntel ? '—' : total === 0 ? '—' : `${prediction?.winPct}%`}
            label="Win chance"
            ink={!hasIntel || total === 0 ? 'muted' : prediction!.winPct >= 60 ? 'good' : prediction!.winPct >= 35 ? 'warn' : 'bad'}
          />
        </View>
        {prediction && (
          <View style={[s.rowBetween, s.mt8]}>
            <View style={s.shrink}>
              <Label localize size={9}>EXPECTED HAUL</Label>
              <ValueSm size={13} ink="money">{fmt(prediction.expectedHaul)}</ValueSm>
            </View>
            <View style={s.alignEnd}>
              <Label localize size={9}>AVG. LOSSES</Label>
              <ValueSm localize size={13} ink={prediction.expectedLosses > total * .2 ? 'bad' : 'warn'}><GameLocalizedMessage2 message={"{{v1}} troops"} values={{v1: (fmtN(prediction.expectedLosses))}} /></ValueSm>
            </View>
          </View>
        )}
      </Panel>

      {/*
        Your multipliers, ATTRIBUTED.
        `ownSideMods()` folds Military Research and equipped Heroes into one
        set of numbers that silently decide every battle — so a player who had
        spent hours on both had no way to see either of them working, and no
        reason to believe the investment mattered. Naming the two sources also
        makes this modal the place that points at the other two sections.
      */}
      <Well contentStyle={s.wellPad} style={s.mt10}>
        <View style={s.rowBetween}>
          <Label localize size={9}>Your combat bonuses</Label>
          <Caption localize size={10} ink="soft" containerStyle={s.shrink} align="right">Research / Heroes / Industry / Stance</Caption>
        </View>
        <View style={[s.heroRow, s.mt6]}>
          <Cell value={pctMod(combatMods.attackMult)}  label="Attack"  ink={combatMods.attackMult > 1 ? 'good' : combatMods.attackMult < 1 ? 'bad' : 'muted'} />
          <Cell value={pctMod(combatMods.defenseMult)} label="Defense" ink={combatMods.defenseMult > 1 ? 'good' : combatMods.defenseMult < 1 ? 'bad' : 'muted'} />
          <Cell value={pctMod(combatMods.healthMult)}  label="Health"  ink={combatMods.healthMult  > 1 ? 'good' : 'muted'} />
        </View>
        {noBonuses && (
          <Caption localize size={10} ink="soft" style={s.mt6} numberOfLines={2}>
            No research or commander bonuses assigned. Stance modifiers still apply.
          </Caption>
        )}
      </Well>

      <SectionTitle title="Choose your force" action={`${total.toLocaleString()} marching`} />
        {Object.keys(armyPresets ?? {}).length > 0 && (
           <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8}}>
             {Object.keys(armyPresets ?? {}).map(presetName => (
               <Btn3D key={presetName} label={presetName} material="gold" size="sm" onPress={() => {
                 const saved = armyPresets[presetName];
                 setForce(Object.fromEntries(COMBAT_CLASSES.map(id =>
                   [id, Math.min(troops[id] ?? 0, Math.max(0, Math.floor(saved?.[id] || 0)))])) as ArmyComposition);
               }} onLongPress={() => {
                 deleteArmyPreset(presetName);
                 toast.show({ variant: 'info', title: 'Preset deleted' });
               }} />
             ))}
           </View>
        )}

      {/*
        One tap instead of four steppers.
        Weighted toward whatever counters their composition, and it always
        leaves a fifth of each class at home — an empty barracks is what turns
        a counter-raid from annoying into catastrophic. See suggestForce().
      */}
      <View style={s.presetRow}>
        <Btn3D
          label="Use affordable formation"
          size="sm" material={anyTroops ? 'blue' : 'dim'}
          muted={!anyTroops} disabled={!anyTroops}
          style={s.flex1}
          onPress={() => { setForce(suggest()); setConfirmedPlan(null); }}
        />
        <Btn3D
            label="Clear" size="sm" material="slate" style={s.flex1}
            onPress={() => setForce(emptyComposition())}
          />
          <Btn3D
            label="Save Preset" size="sm" material="green" style={s.flex1} disabled={total === 0}
            onPress={() => {
               if (Object.keys(armyPresets).length >= 12) {
                 toast.show({ variant: 'error', title: 'Formation library full', subtitle: 'Remove a formation before saving another' });
                 return;
               }
               let num = 1;
               while (armyPresets[`Preset ${num}`]) num++;
               saveArmyPreset(`Preset ${num}`, force);
               toast.show({ variant: 'success', title: 'Preset saved', subtitle: 'Long press preset to delete' });
            }}
          />
      </View>

      {COMBAT_CLASSES.map(id => {
        const def = TROOP_BY_ID[id];
        const have = troops[id] ?? 0;
        const picked = force[id];
        // Counter score against THIS enemy, so the row can say whether the
        // class is a good idea here rather than just how many you own.
        const matchup = !hasIntel ? null
          : COMBAT_CLASSES.reduce((sum, t) => sum + (target.army[t] ?? 0) * COUNTER_MATRIX[id][t], 0)
            / Math.max(1, COMBAT_CLASSES.reduce((n, t) => n + (target.army[t] ?? 0), 0));

        return (
          <Panel key={id} padding={10} style={have === 0 ? s.dim : undefined}>
            <View style={s.row}>
              <Slot3D size={34} material={have > 0 ? def.material : 'dim'}
                icon={<TroopIcon3D id={id} size={17} material={have > 0 ? def.material : 'dim'} />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <ValueSm localize size={13} numberOfLines={1} containerStyle={s.shrink}>{def.name}</ValueSm>
                  {matchup !== null && matchup > 1.02 && <Chip label="STRONG HERE" material="green" compact />}
                  {matchup !== null && matchup < 0.98 && <Chip label="COUNTERED" material="red" compact />}
                </View>
                <Caption localize size={10}>
                  {have === 0 ? 'None in the barracks' : <GameLocalizedMessage message={"{{v1}} available"} values={{v1: (have.toLocaleString())}} />}
                </Caption>
              </View>
              <Value size={16} ink={picked > 0 ? 'primary' : 'muted'}>{picked.toLocaleString()}</Value>
            </View>

            {have > 0 && (
              // Full-width controls on their OWN line.
              // The shared Stepper sat in the third column of this row, roughly
              // 90px wide — its preset labels clipped to bare slivers and the
              // "+" was pushed off the card entirely. Nothing in a modal this
              // narrow may assume it has room beside a medallion and a label.
              <>
                <View style={[s.presetRow, s.mt8]}>
                  {FORCE_PRESETS.map(pc => (
                    <Btn3D
                      key={pc}
                      label={pc === 1 ? 'ALL' : `${Math.round(pc * 100)}%`}
                      size="sm" style={s.flex1}
                      material={picked === Math.floor(have * pc) && picked > 0 ? 'green' : 'slate'}
                      onPress={() => setForce(f => ({ ...f, [id]: Math.floor(have * pc) }))}
                    />
                  ))}
                </View>
                <View style={[s.stepper, s.mt6]}>
                  <IconBtn3D icon={<Icons.minus size={14} color="#FFFFFF" />} size={30} material="slate"
                    accessibilityLabel={`Fewer ${def.name}`}
                    onPress={() => setForce(f => ({ ...f, [id]: Math.max(0, f[id] - stepFor(have)) }))} />
                  <Bar3D value={have > 0 ? picked / have : 0} material={def.material} height={16}
                    style={s.flex1} label={`${picked.toLocaleString()} / ${have.toLocaleString()}`} />
                  <IconBtn3D icon={<Icons.plus size={14} color="#FFFFFF" />} size={30} material="blue"
                    accessibilityLabel={`More ${def.name}`}
                    onPress={() => setForce(f => ({ ...f, [id]: Math.min(have, f[id] + stepFor(have)) }))} />
                </View>
              </>
            )}
          </Panel>
        );
      })}

      <SectionTitle title="The march" />
      <Well contentStyle={s.wellPad}>
        <View style={s.rowBetween}>
          <Caption localize size={11}>Supplies needed</Caption>
          <ValueSm size={12} ink={supplies >= supplyCost ? 'primary' : 'bad'}>
            {supplyCost.toLocaleString()} / {Math.floor(supplies).toLocaleString()}
          </ValueSm>
        </View>
        <View style={[s.rowBetween, s.mt4]}>
          <Caption localize size={11}>Round trip</Caption>
          <ValueSm size={12} ink="warn">{fmtDuration(Math.round(target.marchSec * 2 * 1000
            * ATTACK_STANCES[stance].travel * (1 - researchTargetTotal(researchLevels, 'marchSpeed'))))}</ValueSm>
        </View>
        <View style={[s.rowBetween, s.mt4]}>
          <Caption localize size={11}>Combat troops left at home</Caption>
          <ValueSm size={12} ink={garrisonLeft === 0 && total > 0 ? 'bad' : 'good'}>{fmtN(garrisonLeft)}</ValueSm>
        </View>
        {garrisonLeft === 0 && total > 0 && <Caption localize size={11} ink="bad" style={s.mt6}>An empty garrison cannot defend your unprotected cash.</Caption>}
        {/*
          Haul capacity vs the pool. `carryCapacity` is per unit and the loot
          pool is fixed, so it is entirely possible to WIN and leave most of
          the money on the floor — a rule the planner never mentioned, which
          made the payout on a won raid look like a bug.
        */}
        <View style={[s.rowBetween, s.mt4]}>
          <Caption localize size={11}>Can carry home</Caption>
          <ValueSm localize size={12} ink={shortfall > 0 ? 'warn' : 'money'}><GameLocalizedMessage2 message={"{{v1}} of {{v2}}"} values={{v1: (fmt(capacity)), v2: (fmt(target.lootPool))}} /></ValueSm>
        </View>
        <Bar3D value={haulFraction(capacity, target.lootPool)}
          material={shortfall > 0 ? 'orange' : 'gold'} height={12} style={s.mt6}
          label={`${Math.round(haulFraction(capacity, target.lootPool) * 100)}% of the pool`} />
        {shortfall > 0 && total > 0 && (
          <Caption localize size={10} ink="warn" style={s.mt6} numberOfLines={2}><GameLocalizedMessage2 message={"{{v1}} would be left behind — Raiders haul the most per unit."} values={{v1: (fmt(shortfall))}} /></Caption>
        )}
      </Well>

      {!hasIntel && (
        <View style={[s.row, s.mt10]}>
          <Icon3D name="spy" size={18} material="slate" flat />
          <Caption localize size={11} containerStyle={s.shrink} numberOfLines={3}>
            Marching blind. Operatives from the Espionage tab reveal their composition,
            which unlocks the win estimate and the matchup tags above.
          </Caption>
        </View>
      )}

      {/* The counter ring, so the matchup tags above are explainable without
          leaving the modal. Derived from COUNTER_MATRIX via counterHint(),
          never hand-authored, so it cannot drift from a balance change.
          Wardens correctly contribute no row — they have no hard counter, and
          a legend must not imply one that does not exist. */}
      <Well contentStyle={s.wellPad} style={s.mt10}>
        <Label localize size={9}>Counter ring</Label>
        {COMBAT_CLASSES.filter(id => counterHint(id).beats.length > 0).map((id, i) => {
          const atk = TROOP_BY_ID[id];
          const beats = counterHint(id).beats.map(b => TROOP_BY_ID[b].name);
          return (
            <View key={id} style={[s.row, i > 0 && s.mt6]}>
              <Slot3D size={26} material={atk.material} icon={<TroopIcon3D id={id} size={13} material="paper" />} />
              <View style={s.shrink}>
                <ValueSm localize size={12}>{atk.name}</ValueSm>
                <Caption localize size={11}><GameLocalizedMessage2 message={"beats {{v1}}"} values={{v1: (beats.join(' & '))}} /></Caption>
              </View>
            </View>
          );
        })}
      </Well>
    </Modal3D>
  );
}

function EspionageTab(
{ targets, ghostsLoading, scoutTarget }: { targets: TargetVM[]; ghostsLoading: boolean; scoutTarget?: string }) {
  const toast = useToast();
  const troops           = useGameStore(st => st.troops);
  const influence        = useGameStore(st => st.influence);
  const spyMissions      = useGameStore(st => st.spyMissions);
  const dossiers         = useGameStore(st => st.intelDossiers);
  const launchSpyMission = useGameStore(st => st.launchSpyMission);
  const isTroopUnlocked  = useGameStore(st => st.isTroopUnlocked);
  const researchLevels   = useGameStore(st => st.militaryResearchLevels);
  const barracksLevel = useGameStore(st => st.barracksLevel);
  const campaignWins = useGameStore(st => st.armyCampaignWins);

  const [send, setSend] = useState<Record<string, number>>({});
  const unlocked = isTroopUnlocked('spy');
  const spies = troops.spy ?? 0;

  if (!unlocked) {
    return (
      <ScrollView contentContainerStyle={s.content}>
        <Panel padding={14}>
          <View style={s.row}>
            {/* `Icons.eye` was a `createImageGameIcon` BITMAP: it fits its PNG
                at 2.4× the requested size inside an unclipped box and ignores
                `color` entirely, so a `size={20} color="#FFFFFF"` request drew
                a 48px picture in its own palette, spilling out of the 44px
                slot meant to contain it. */}
            <Slot3D size={44} material="dim" locked
              icon={<Icon3D name="spy" size={20} material={glyphOn('dim')} />} />
            <View style={s.shrink}>
              <Value localize size={15}>Espionage locked</Value>
              <Caption localize size={11}><GameLocalizedMessage2 message={"Operatives are recruited from Barracks Level {{v1}}. Upgrade the barracks to open the clandestine wing."} values={{v1: (unlockLevelFor('spy'))}} /></Caption>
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
        <Caption localize size={11} style={s.mt8}>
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
                <Slot3D size={38} material="purple"
                  icon={<Icon3D name="spy" size={18} material="purple" />} />
                <View style={s.shrink}>
                  <ValueSm size={13}>{m.targetName}</ValueSm>
                  <Caption localize size={11}><GameLocalizedMessage2 message="Operatives in the field: {{count}}" values={{count: m.spies}} /></Caption>
                </View>
                <Countdown target={m.returnsAt} />
              </View>
            </Panel>
          ))}
        </>
      )}

      <SectionTitle title="Run a mission" action={`${SPY_INFLUENCE_PER_UNIT} influence each`} />

      {/* The rule the whole tab hinged on and never printed. It is stated ONCE
          here rather than repeated on every card — 28 copies of a paragraph is
          the wall of grey the Targets tab's fair-play notice was demoted for. */}
      <Well contentStyle={s.wellPad}>
        <View style={s.row}>
          <Icon3D name="target" size={16} material="blue" flat />
          <Caption localize size={10} containerStyle={s.shrink} numberOfLines={3}><GameLocalizedMessage2 message={"Team size is judged against their counter-intelligence, not your barracks. Tier {{v1}} is what unlocks the win estimate on Targets — a smaller team can succeed and still leave the card unscouted."} values={{v1: (INTEL_TIER_FOR_VERDICT)}} /></Caption>
        </View>
      </Well>

      {(['npc', 'ghost'] as const).map(kind => {
        const group = targets.filter(t => t.kind === kind && (!WARLORD_BY_ID[t.id]
          || !campaignLock(WARLORD_BY_ID[t.id], barracksLevel, campaignWins)))
          .sort((a, b) => Number(b.id === scoutTarget) - Number(a.id === scoutTarget));
        if (kind === 'ghost' && group.length === 0) return null;
        return (
          <View key={kind}>
            {/* Sectioned to match the Targets tab. One flat list of 8 warlords
                followed by up to 20 ghosts read as an undifferentiated stack of
                28 identical panels. */}
            <SectionTitle
              title={kind === 'npc' ? 'Warlords' : 'Rival Empires'}
              action={`${group.length} ${kind === 'npc' ? 'known' : 'on the board'}`}
            />
            {group.map(t => (
              <SpyTargetCard
                key={t.id}
                t={t}
                n={Math.min(send[t.id] ?? 0, spies)}
                onPick={v => setSend(c => ({ ...c, [t.id]: v }))}
                spies={spies}
                influence={influence}
                tradecraft={researchLevels.spy_tradecraft ?? 0}
                busy={spyMissions.length >= 3 || spyMissions.some(m => m.targetId === t.id)}
                intel={dossiers[t.id]}
                onSend={n => {
                  if (launchSpyMission(t.id, n, t.kind, t.ghost)) {
                    toast.show({ variant: 'success', title: 'Operatives deployed', subtitle: `${n} sent to ${t.name}` });
                    setSend(c => ({ ...c, [t.id]: 0 }));
                  } else toast.show({ variant: 'error', title: 'Scouting unavailable', subtitle: 'Check influence, operatives and mission slots' });
                }}
              />
            ))}
          </View>
        );
      })}

      {ghostsLoading && (
        <Caption localize size={11} align="center" style={s.mt4}>Loading rival empires…</Caption>
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

/** Spy verdict → the same risk ramp the threat verdict uses, for the same reason. */
const SPY_MATERIAL: Record<SpyVerdict, MaterialName> = {
  none: 'slate', blown: 'red', risky: 'orange',
  even: 'gold', likely: 'teal', certain: 'green',
};
const SPY_INK: Record<SpyVerdict, InkRole> = {
  none: 'soft', blown: 'bad', risky: 'warn',
  even: 'warn', likely: 'good', certain: 'good',
};

/**
 * One espionage target.
 *
 * ⚠️ This replaced a bare `Stepper` from 0 to N with an "Infiltrate" button
 * under it. That control asked the player to commit operatives AND influence
 * with no odds, no expected losses, and — worst — no hint that the intel tier
 * they would come back with is decided by the RATIO against this target's
 * counter-intelligence rather than by how many operatives they own.
 *
 * The consequence was the ugliest failure state in the War Room: send a small
 * team, get a report saying the run SUCCEEDED, and find the target card still
 * reading "Unscouted" — because `TargetsTab` gates its verdict on tier 2 and a
 * thin team returns tier 1. Nothing on any screen explained that.
 *
 * So the presets are generated from `spiesForTier`, not from a fraction of the
 * barracks: each button is a named OUTCOME ("Full sweep — unlocks the win
 * estimate") priced at the exact team that reaches it against THIS target. The
 * briefing above them re-forecasts live off whatever is currently picked.
 */
function SpyTargetCard({
  t, n, onPick, spies, influence, tradecraft, busy, intel, onSend,
}: {
  t: TargetVM;
  n: number;
  onPick: (v: number) => void;
  spies: number;
  influence: number;
  tradecraft: number;
  busy: boolean;
  intel?: IntelDossier;
  onSend: (n: number) => void;
}) {
  const live = !!intel && intel.expiresAt > Date.now();
  const cost = n * SPY_INFLUENCE_PER_UNIT;
  const affordable = Math.floor(influence / SPY_INFLUENCE_PER_UNIT);
  const maxN = Math.max(0, Math.min(spies, affordable));
  const canSend = !busy && n > 0 && n <= maxN;

  const forecast = espionageForecast(n, tradecraft, t.defSpies);

  /**
   * The three rungs, priced against THIS target. A rung the player cannot
   * currently field is still SHOWN — with the number it would take — because
   * "you need 40 operatives for a full sweep" is the actionable fact, and
   * hiding the button hides the goal. It is `dim` only when genuinely
   * unreachable, which is what `dim` means.
   */
  const rungs = useMemo(() => {
    const t2 = spiesForTier(2, tradecraft, t.defSpies);
    const t3 = spiesForTier(3, tradecraft, t.defSpies);
    return [
      { key: 'probe', label: 'Probe',      sub: 'Cash only',        need: 1 },
      { key: 'sweep', label: 'Full sweep', sub: 'Unlocks estimate', need: t2 },
      { key: 'deep',  label: 'Deep run',   sub: 'Everything',       need: t3 },
    ].filter((r, i, all) => i === 0 || r.need > all[i - 1].need);
  }, [tradecraft, t.defSpies]);

  return (
    <Panel padding={12}
      title={t.name}
      headerTone={n > 0 ? SPY_MATERIAL[forecast.verdict] : 'purple'}
      titleIcon={
        <Icon3D
          name={t.kind === 'ghost' ? 'user' : (WARLORD_TIER_GLYPH[TIER_OF[t.id] ?? 1] ?? 'store')}
          size={18} material="paper" flat
        />
      }
      titleRight={t.kind === 'ghost' ? <Chip label="PLAYER" material="teal" compact /> : undefined}>

      {/* Their defence is the denominator of every number below it, so it
          leads — it used to be an 11px caption under the name. */}
      <View style={s.row}>
        <Slot3D size={38} material="purple" icon={<Icon3D name="spy" size={19} material="purple" />} />
        <View style={s.shrink}>
          <Label localize size={9}>COUNTER-INTELLIGENCE</Label>
          <ValueSm localize size={13} ink={t.defSpies > 0 ? 'warn' : 'good'}>
            {t.defSpies > 0 ? <GameLocalizedMessage message={"{{v1}} operatives on watch"} values={{v1: (t.defSpies)}} /> : 'Undefended'}
          </ValueSm>
        </View>
        {live && <Chip label={`TIER ${intel!.tier}`} material="green" compact />}
      </View>

      {live && (
        <Well contentStyle={s.wellPad} style={s.mt8}>
          {intel!.tier >= 1 && (
            <View style={s.rowBetween}>
              <Caption localize size={11}>Unprotected cash</Caption>
              <ValueSm size={12} ink="money">{fmt(intel!.cash ?? 0)}</ValueSm>
            </View>
          )}
          {intel!.tier >= 2 && intel!.army && (
            <>
              <Label localize size={9} style={s.mt4}>Composition</Label>
              <CompositionRow army={intel!.army} />
            </>
          )}
          {/* Tier 1 is a SUCCESS that leaves Targets unscouted. Saying so on
              the dossier is the only place the player can connect the two. */}
          {intel!.tier < INTEL_TIER_FOR_VERDICT && (
            <Caption localize size={10} ink="warn" style={s.mt4} numberOfLines={2}><GameLocalizedMessage2 message={"Tier {{v1}} — not enough for a win estimate. Run tier {{v2}} to unlock it."} values={{v1: (intel!.tier), v2: (INTEL_TIER_FOR_VERDICT)}} /></Caption>
          )}
          <Countdown target={intel!.expiresAt} prefix="Intel expires in " />
        </Well>
      )}

      {busy ? (
        <View style={[s.row, s.mt8]}>
          <Icon3D name="clock" size={16} material="slate" flat />
          <Caption localize size={11} containerStyle={s.shrink}>A team is already inside.</Caption>
        </View>
      ) : (
        <>
          <View style={s.presetRow2}>
            {rungs.map(r => {
              const reachable = r.need <= maxN;
              const picked = n === r.need;
              return (
                <Btn3D
                  key={r.key}
                  // `block`, not `size="sm"`: a small button keeps the kit's
                  // fixed control height, which clips a three-line stack.
                  block
                  material={picked ? 'purple' : reachable ? 'slate' : 'dim'}
                  muted={!reachable && !picked}
                  style={s.presetBtn}
                  contentStyle={s.presetBtnContent}
                  onPress={() => onPick(Math.min(r.need, maxN) || r.need)}
                  disabled={!reachable}
                  accessibilityLabel={`${r.label}: send ${r.need} operatives`}>
                  <T3D localize variant="label" size={9} stroke={0} numberOfLines={1} align="center">{r.label}</T3D>
                  <T3D variant="valueSm" size={12} numberOfLines={1} align="center">{r.need}</T3D>
                  <T3D localize variant="label" size={8} stroke={0} numberOfLines={1} align="center">{r.sub}</T3D>
                </Btn3D>
              );
            })}
          </View>

          <View style={s.mt8}>
            <Stepper value={n} max={maxN} step={Math.max(1, Math.floor(spies / 5) || 1)} onChange={onPick} />
          </View>

          {/* ── The briefing ────────────────────────────────────────────────
              Everything the player was previously asked to guess. It appears
              only once a team is picked, so an untouched card stays quiet. */}
          {n > 0 && (
            <Well contentStyle={s.wellPad} style={s.mt8}>
              <View style={s.statsRow}>
                <View style={s.stat}>
                  <ValueSm size={14} ink={SPY_INK[forecast.verdict]} numberOfLines={1} adjustsFontSizeToFit>
                    {Math.round(forecast.successChance * 100)}%
                  </ValueSm>
                  <Label localize size={9} align="center">Get in</Label>
                </View>
                <Divider3D height={22} />
                <View style={s.stat}>
                  <ValueSm localize size={14} ink={forecast.unlocksVerdict ? 'good' : 'warn'} numberOfLines={1} adjustsFontSizeToFit><GameLocalizedMessage message={"Tier {{v1}}"} values={{v1: (forecast.tier)}} /></ValueSm>
                  <Label localize size={9} align="center">If it lands</Label>
                </View>
                <Divider3D height={22} />
                <View style={s.stat}>
                  <ValueSm size={14} ink="bad" numberOfLines={1} adjustsFontSizeToFit>
                    ~{forecast.expectedLosses}
                  </ValueSm>
                  <Label localize size={9} align="center">Losses</Label>
                </View>
              </View>
              <Caption size={11} style={s.mt6} numberOfLines={2}>
                <Caption localize size={11} ink={SPY_INK[forecast.verdict]}>{SPY_VERDICT_LABEL[forecast.verdict]}</Caption>
                {' — '}{INTEL_TIER_UNLOCK[forecast.tier]}.
              </Caption>
              {!forecast.unlocksVerdict && (
                <Caption localize size={10} ink="warn" style={s.mt4} numberOfLines={2}><GameLocalizedMessage2 message={"Not enough for a win estimate — {{v1}} operatives would be."} values={{v1: (spiesForTier(2, tradecraft, t.defSpies))}} /></Caption>
              )}
            </Well>
          )}

          <Btn3D
            label={n === 0 ? 'Choose a team size'
              : n > spies ? `Only ${spies} operatives available`
              : influence < cost ? `Need ${cost} influence`
              : `Infiltrate — ${cost} influence`}
            material={actionMaterial(canSend, 'purple')}
            muted={!canSend} disabled={!canSend} glow={canSend} fullWidth style={s.mt8}
            onPress={() => onSend(n)}
          />
        </>
      )}
    </Panel>
  );
}

function fmtAgo(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return `${Math.max(1, Math.floor(diff / 1000))}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

type ReportFilter = 'all' | 'attack' | 'defense' | 'spy' | 'victories' | 'defeats';

function tacticalReadout(reports: BattleReport[]): { title: string; detail: string; filter: ReportFilter } | null {
  const combat = reports.filter(r => r.kind !== 'spy').slice(0, 8);
  if (combat.length === 0) return null;
  const bledOut = combat.reduce((sum, r) => sum + (r.bledOut ?? 0), 0);
  const lost = combat.reduce((sum, r) => sum + compositionTotal(r.ownLosses), 0);
  const survived = combat.reduce((sum, r) => sum + compositionTotal(r.ownSurvivors), 0);
  const defeats = combat.filter(r => !r.victory).length;
  if (bledOut > 0) return {
    title: `${fmtN(bledOut)} troops lost without a bed`,
    detail: 'Hospital capacity is costing survivors after battle.', filter: defeats ? 'defeats' : 'all',
  };
  if (defeats > 0 && combat.some(r => r.kind === 'defense' && !r.victory)) return {
    title: 'The home line was breached',
    detail: 'Keep a garrison and review defensive research.', filter: 'defeats',
  };
  if (combat.length >= 2 && lost / Math.max(1, lost + survived) >= .3) return {
    title: 'Attrition is running high',
    detail: 'Scout counters before committing another large force.', filter: defeats ? 'defeats' : 'all',
  };
  if (defeats > 0) return {
    title: `${defeats} recent engagement${defeats === 1 ? '' : 's'} lost`,
    detail: 'Compare the force and enemy in each report.', filter: 'defeats',
  };
  return {
    title: 'The campaign has momentum',
    detail: 'Review successful raids for efficient force compositions.', filter: 'victories',
  };
}

function ReportsTab() {
  const reports          = useGameStore(st => st.battleReports);
  const markReportsRead  = useGameStore(st => st.markReportsRead);
  const totalBattlesWon  = useGameStore(st => st.totalBattlesWon);
  const totalBattlesLost = useGameStore(st => st.totalBattlesLost);
  const totalLooted      = useGameStore(st => st.totalLooted);
  const troopsLostTotal  = useGameStore(st => st.troopsLostTotal);

  const [open, setOpen] = useState<BattleReport | null>(null);
  const [filter, setFilter] = useState<ReportFilter>('all');
  const insight = useMemo(() => tacticalReadout(reports), [reports]);

  /**
   * ⚠️ Which reports were NEW has to be captured before they are marked read.
   *
   * The tab clears the unread flag on mount — correct, since arriving here IS
   * reading them — but that also erased the only signal saying which of twenty
   * rows had just arrived. You'd get a badge reading "3" on the tab, open it,
   * and be handed an undifferentiated list with nothing marked. The ids are
   * snapshotted into a ref (never state, so re-renders can't refill it and the
   * marker can't come back after being cleared) and drive a NEW chip that lasts
   * exactly as long as this visit.
   */
  const wasUnread = React.useRef<Set<string> | null>(null);
  if (wasUnread.current === null) {
    wasUnread.current = new Set(reports.filter(r => !r.read).map(r => r.id));
  }

  useEffect(() => { markReportsRead(); }, [markReportsRead]);

  const filtered = filter === 'all' ? reports
    : filter === 'victories' ? reports.filter(r => r.kind !== 'spy' && r.victory)
    : filter === 'defeats' ? reports.filter(r => r.kind !== 'spy' && !r.victory)
    : reports.filter(r => r.kind === filter);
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
          <Cell value={fmtN(troopsLostTotal)}    label="Casualties" />
        </View>
        {/* Won and Lost were printed as two raw counts, so the one figure that
            says whether you are picking good fights — the rate between them —
            was left for the player to divide in their head. Hidden until the
            first battle: "0%" on a fresh account reads as a failure. */}
        {totalBattlesWon + totalBattlesLost > 0 && (
          <View style={s.mt8}>
            <Bar3D
              value={totalBattlesWon / (totalBattlesWon + totalBattlesLost)}
              material={totalBattlesWon >= totalBattlesLost ? 'green' : 'orange'}
              label={`${Math.round((totalBattlesWon / (totalBattlesWon + totalBattlesLost)) * 100)}% win rate`}
            />
          </View>
        )}
      </Panel>

      {insight && (
        <Well contentStyle={s.trainingPlan}>
          <Label localize size={9}>AFTER-ACTION INTELLIGENCE</Label>
          <ValueSm localize size={14} numberOfLines={2}>{insight.title}</ValueSm>
            <Caption localize size={11}>{insight.detail}</Caption>
          <Btn3D label={insight.filter === 'victories' ? 'Review victories'
            : insight.filter === 'defeats' ? 'Review defeats' : 'Review reports'}
            material={insight.filter === 'victories' ? 'green' : 'orange'} size="sm"
            fullWidth onPress={() => setFilter(insight.filter)} />
        </Well>
      )}

      {reports.length > 0 && (
        <Tabs3D
          tabs={[
            { key: 'all', label: `All (${counts.all})` },
            { key: 'attack', label: `Raids (${counts.attack})` },
            { key: 'defense', label: `Defense (${counts.defense})` },
            { key: 'spy', label: `Recon (${counts.spy})` },
            { key: 'victories', label: 'Victories' },
            { key: 'defeats', label: 'Defeats' },
          ]}
          active={filter}
          onChange={k => setFilter(k as ReportFilter)}
          material="red"
          scrollable
        />
      )}

      {filtered.length === 0 ? (
        <Panel padding={16}>
          <Caption localize size={11} align="center">
            {reports.length === 0
              ? 'No engagements yet. Recruit a force in the Barracks, then pick a target.'
              : 'Nothing in this category yet.'}
          </Caption>
        </Panel>
      ) : filtered.map(r => {
        const material: MaterialName = r.kind === 'spy' ? 'purple' : r.victory ? 'green' : 'red';
        // Report kind, as a glyph: watched / held the line / went out.
        const kindGlyph: GlyphName = r.kind === 'spy' ? 'eye' : r.kind === 'defense' ? 'shield' : 'army';
        return (
          <Panel key={r.id} padding={12}>
            <View style={s.row}>
              <Slot3D size={40} material={material} icon={<Icon3D name={kindGlyph} size={19} material={material} />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <ValueSm size={13} numberOfLines={1} containerStyle={s.shrink}>{r.targetName}</ValueSm>
                  {wasUnread.current!.has(r.id) && <Chip label="NEW" material="blue" compact />}
                  <Chip
                    label={r.kind === 'spy' ? 'Recon' : r.kind === 'defense' ? 'Defense' : 'Raid'}
                    material={r.kind === 'defense' ? 'orange' : 'slate'}
                  />
                </View>
                <Caption localize size={11} numberOfLines={2}>{r.summary}</Caption>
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
function reportEnemyVisual(targetName: string): { glyph: GlyphName; material: MaterialName } {
  const w = WARLORD_CATALOG.find(x => x.name === targetName);
  // Same tier escalation the Targets list uses, so a report is recognisably
  // about the card you attacked from.
  if (w) return { glyph: WARLORD_TIER_GLYPH[w.tier] ?? 'store', material: TIER_MATERIAL[w.tier] };
  // Ghost players are the common opponent and have no catalog entry. `user`
  // is your own side's mark, so head-to-head the two medallions would read as
  // twins — a rival empire gets `crown` and the teal material instead.
  return { glyph: 'crown', material: 'teal' };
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
      <Caption localize size={11} ink="soft" align="center" style={s.compareLabelCell}>{label}</Caption>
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
  enemyName, enemyGlyph, enemyMaterial, victory, ownLost, enemyLost,
}: {
  enemyName: string; enemyGlyph: GlyphName; enemyMaterial: MaterialName;
  victory: boolean; ownLost: number; enemyLost: number;
}) {
  return (
    <View style={s.vsSplit}>
      <Surface3D material="blue" radius={12} depth={3} stroke={2} grow={false}
        style={s.vsHalf} contentStyle={s.vsHalfInner}>
        <Slot3D size={48} material="blue" icon={<Icon3D name="army" size={23} material="blue" />} />
        <ValueSm localize size={12} align="center" numberOfLines={1}>You</ValueSm>
        <ValueSm localize size={11} ink={ownLost > 0 ? 'bad' : 'good'} align="center">
          {ownLost > 0 ? `−${fmtN(ownLost)}` : 'No losses'}
        </ValueSm>
      </Surface3D>

      <Surface3D material="red" radius={12} depth={3} stroke={2} grow={false}
        style={s.vsHalf} contentStyle={s.vsHalfInner}>
        <Slot3D size={48} material={enemyMaterial} icon={<Icon3D name={enemyGlyph} size={23} material={enemyMaterial} />} />
        <ValueSm size={12} align="center" numberOfLines={2}>{enemyName}</ValueSm>
        <ValueSm localize size={11} ink={enemyLost > 0 ? 'good' : 'soft'} align="center">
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
      titleIcon={<Icon3D name="ledger" size={20} material="paper" flat />}
      headerTone={report.victory ? 'green' : 'red'}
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
          <ValueSm size={13} numberOfLines={2}>{report.targetName}</ValueSm>
          <Caption size={10} ink="soft">{fmtStamp(report.t)}</Caption>
        </View>
      </Well>

      {report.kind !== 'spy' && (
        <View style={s.mt10}>
          <VersusBanner
            enemyName={report.targetName}
            enemyGlyph={enemyVisual.glyph}
            enemyMaterial={enemyVisual.material}
            victory={report.victory}
            ownLost={compositionTotal(report.ownLosses)}
            enemyLost={compositionTotal(report.enemyLosses)}
          />
        </View>
      )}

      <Well contentStyle={s.wellPad} style={s.mt10}>
        <ValueSm localize size={13} ink={report.victory ? 'good' : 'bad'} align="center">{report.summary}</ValueSm>
      </Well>

      {report.kind !== 'spy' && (
        <>
          <Panel flush title="Force Ledger" headerTone={report.victory ? 'green' : 'red'} style={s.mt10}>
            <View style={s.compareHead}>
              <Caption localize size={10} ink="soft" align="center" style={s.compareCell}>YOU</Caption>
              <View style={s.compareLabelCell} />
              <Caption localize size={10} ink="soft" align="center" style={s.compareCell} numberOfLines={2}>
                Enemy
              </Caption>
            </View>
            <CompareRow label="Committed" own={ownSent} enemy={enemySent} alt />
            <CompareRow
              label="Casualties"
              own={compositionTotal(report.ownLosses)} ownInk="bad"
              enemy={compositionTotal(report.enemyLosses)} enemyInk="good"
            />
            {/* Wounded and bled-out used to be prose under the class breakdown,
                which buried the one casualty figure the player can act on. */}
            <CompareRow label="Wounded" own={report.wounded ?? 0} ownInk="warn" enemy="—" alt />
            <CompareRow label="Permanent" own={Math.max(0, compositionTotal(report.ownLosses) - (report.wounded ?? 0))} ownInk="bad" enemy="—" />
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
            <Caption localize size={11} ink="bad" style={s.mt8}><GameLocalizedMessage2 message={"{{v1}} survived the fight but found no free bed — upgrade the Field Hospital."} values={{v1: ((report.bledOut ?? 0).toLocaleString())}} /></Caption>
          )}

          {report.amount > 0 && (
            <Panel padding={10} title={report.kind === 'defense' ? 'Losses' : 'Spoils'}
              headerTone={report.kind === 'defense' ? 'red' : 'gold'} style={s.mt10}>
              <View style={s.spoilsRow}>
                {/* `Icons.money` is a `createImageGameIcon` bitmap: it draws at
                    2.4× the requested size in an unclipped box and discards
                    `color`, so `size={20}` painted a 48px picture inside the
                    44px slot meant to frame it — it spilled past its own
                    medallion, in its own palette, on every spoils panel. */}
                <Slot3D
                  size={44}
                  material={report.kind === 'defense' ? 'red' : 'gold'}
                  icon={
                    <Icon3D
                      name="money" size={21}
                      material={glyphOn(report.kind === 'defense' ? 'red' : 'gold')}
                    />
                  }
                />
                <View style={s.shrink}>
                  <Caption localize size={11}>{report.kind === 'defense' ? 'Stolen from you' : 'Hauled home'}</Caption>
                  <Value size={17} ink={report.kind === 'defense' ? 'bad' : 'money'}>
                    {report.kind === 'defense' ? `−${fmt(report.amount)}` : `+${fmt(report.amount)}`}
                  </Value>
                </View>
              </View>
            </Panel>
          )}

          <Well contentStyle={s.wellPad} style={s.mt10}>
            <Label localize size={9}>Your losses by class</Label>
            <CompositionRow army={report.ownLosses} empty="None — not a scratch." />
          </Well>
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <Label localize size={9}>Enemy losses by class</Label>
            <CompositionRow army={report.enemyLosses} empty="None." />
          </Well>
        </>
      )}

      {report.kind === 'spy' && (
        <Well contentStyle={s.wellPad} style={s.mt10}>
          <View style={s.rowBetween}>
            <Caption localize size={11}>Intel tier</Caption>
            <ValueSm size={12}>{report.intelTier ?? 0}</ValueSm>
          </View>
          <View style={s.rowBetween}>
            <Caption localize size={11}>Operatives lost</Caption>
            <ValueSm size={12} ink="bad">{report.spiesLost ?? 0}</ValueSm>
          </View>
        </Well>
      )}

      {report.briefing && <View style={{ gap: 8, marginTop: 12 }}>
        <Label localize size={10}>OPERATION RECORD</Label>
        <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} / {{v2}} supplies committed"} values={{v1: (report.briefing.stance.toUpperCase()), v2: (fmtN(report.briefing.supplies))}} /></Caption>
        {report.briefing.firstClear && <Chip label="FIRST CHAPTER CLEAR" material="gold" />}
        <Caption localize size={11}><GameLocalizedMessage2 message={"Commanders: {{v1}}"} values={{v1: (report.briefing.commanders.map(id => HERO_BY_ID[id]?.name ?? id).join(', ') || 'None')}} /></Caption>
        <View style={s.heroRow}>
          <Cell label="Attack" value={pctMod(report.briefing.ownMods.attackMult)} />
          <Cell label="Defense" value={pctMod(report.briefing.ownMods.defenseMult)} />
          <Cell label="Health" value={pctMod(report.briefing.ownMods.healthMult)} />
        </View>
        {report.briefing.rounds.map((round, index) => <View key={index} style={{ gap: 4 }}>
          <Divider3D horizontal />
          <Label localize size={9}>{round.phase === 'volley' ? 'OPENING VOLLEY' : <GameLocalizedMessage message={"ENGAGEMENT {{v1}}"} values={{v1: (round.index)}} />}</Label>
          {round.events.slice(0, 8).map((event, i) => <Caption key={i} size={11}>{event}</Caption>)}
        </View>)}
      </View>}
      {!report.briefing && report.events.length > 0 && (
        <>
          <Label localize size={9} style={s.mt10}>Blow by blow</Label>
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
              <Caption localize size={10} numberOfLines={1}>{def.name}</Caption>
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
  const researchedNodes = MILITARY_RESEARCH.filter(d => (levels[d.id] ?? 0) > 0).length;
  const nodes = MILITARY_RESEARCH.filter(d => d.branch === branch);
  const branchUnlocked = barracksLevel >= BRANCH_GATE[branch];

  return (
    <View style={s.flex1}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Panel padding={12} headerTone="purple" title="The lab"
          titleIcon={<Icon3D name="research" size={18} material="paper" flat />}>
          <Caption localize size={11} numberOfLines={4}>
            Permanent multipliers on every battle you fight and every troop you train.
            One project at a time; each level costs money, supplies AND real time, and
            survives prestige.
          </Caption>
          {/* Where the numbers actually LAND. Research was a wall of percentages
              with no statement of what they multiplied — this is the line that
              ties the section to the War Room and the Barracks. */}
          <View style={[s.row, s.mt8]}>
            <Icon3D name="target" size={16} material="purple" flat />
            <Caption localize size={10} containerStyle={s.shrink} numberOfLines={3}>
              Combat levels feed the attack planner's win estimate; logistics and medical
              feed the Barracks and the Field Hospital.
            </Caption>
          </View>
          <View style={[s.heroRow, s.mt8]}>
            <Cell value={String(totalLevels)} label="Levels held" ink={totalLevels > 0 ? 'warn' : 'muted'} />
            <Cell value={String(researchedNodes)} label="Nodes opened" ink={researchedNodes > 0 ? 'good' : 'muted'} />
            <Cell value={active ? 'Busy' : 'Idle'} label="Lab status" ink={active ? 'warn' : 'good'} />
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
                  icon={<Icon3D name={def ? (RESEARCH_GLYPH[def.target] ?? 'research') : 'research'}
                    size={21} material={def?.material ?? 'purple'} />} />
                <View style={s.shrink}>
                  <Value localize size={14}><GameLocalizedMessage2 message={"{{v1}} — Level {{v2}}"} values={{v1: (def?.name ?? active.id), v2: (active.level)}} /></Value>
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
        <Caption localize size={11} style={s.mt4}>{BRANCH_BLURB[branch]}</Caption>

        {!branchUnlocked ? (
          <Well contentStyle={s.warnWell} style={s.mt8}>
            <ValueSm localize size={12} ink="warn"><GameLocalizedMessage2 message={"Requires Barracks L{{v1}}"} values={{v1: (BRANCH_GATE[branch])}} /></ValueSm>
            <Caption localize size={11}><GameLocalizedMessage2 message={"Upgrade the barracks to open {{v1}}."} values={{v1: (BRANCH_LABEL[branch])}} /></Caption>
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
                  icon={<Icon3D name={RESEARCH_GLYPH[def.target] ?? 'research'} size={21} material={def.material} />} />
                <View style={s.shrink}>
                  <View style={s.titleRow}>
                    <Value localize size={14} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                    <Chip label={`LV ${level}`} material={level > 0 ? 'green' : 'slate'} compact />
                    {isRunning && <Chip label="IN LAB" material="purple" compact />}
                  </View>
                  <Caption localize size={11} numberOfLines={2}>{def.description}</Caption>
                </View>
              </View>

              {/* WHAT IT DOES, in plain words.
                  The card used to print a name, some flavour and "+3% → +5%",
                  leaving the player to work out five percent of WHAT, applied
                  WHEN. This is the sentence that makes the percentage mean
                  something — and it is keyed on `target`, so three attack
                  nodes in three branches all explain themselves identically. */}
              <View style={[s.row, s.mt6]}>
                <Icon3D name={RESEARCH_GLYPH[def.target] ?? 'research'} size={14} material={def.material} flat />
                <Caption localize size={10} ink="soft" containerStyle={s.shrink} numberOfLines={3}>
                  {RESEARCH_EFFECT_BLURB[def.target] ?? 'Improves your army.'}
                </Caption>
              </View>

              {/* The upgrade, as a before → after the eye can compare. */}
              <Well contentStyle={s.wellPad} style={s.mt8}>
                <View style={s.rowBetween}>
                  <Caption localize size={11}>Effect</Caption>
                  <View style={s.upgradeVal}>
                    <ValueSm size={13} ink={level > 0 ? 'primary' : 'muted'}>
                      {fmtEffect(def, researchEffect(def, level))}
                    </ValueSm>
                    <Caption size={11} ink="soft">→</Caption>
                    <ValueSm size={13} ink="good">{fmtEffect(def, researchEffect(def, level + 1))}</ValueSm>
                  </View>
                </View>
                {def.curve === 'asymptotic' && delta < (def.display === 'percent' ? 0.001 : 0.5) && (
                  <Caption localize size={10} ink="warn" style={s.mt4} numberOfLines={2}>
                    Diminishing — this node is near its ceiling. Spend elsewhere first.
                  </Caption>
                )}
                <View style={[s.rowBetween, s.mt6]}>
                  <Caption localize size={11}>Cost</Caption>
                  <Caption size={11}>
                    <Caption size={11} ink={money.lt(cost) ? 'bad' : 'money'}>{fmt(cost)}</Caption>
                    {' + '}
                    <Caption localize size={11} ink={supplies < supplyCost ? 'bad' : 'soft'}><GameLocalizedMessage message={"{{v1}} kit"} values={{v1: (supplyCost.toLocaleString())}} /></Caption>
                  </Caption>
                </View>
                <View style={[s.rowBetween, s.mt4]}>
                  <Caption localize size={11}>Time in the lab</Caption>
                  <ValueSm size={12} ink="warn">{fmtDuration(durSec * 1000)}</ValueSm>
                </View>
              </Well>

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
                <Caption localize size={11} ink="warn" align="center" style={s.mt4}>{blocker}</Caption>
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
// STAR_LABEL was removed with the "Star 0 cap" line — see StarRow's note on
// why everything user-facing counts stars from ONE.

/**
 * The star row.
 *
 * ⚠️ Star 0 is a real, earned rank — a freshly recruited hero HAS one star,
 * not zero. Rendering `MAX_STAR + 1` pips filled up to `star` is correct, but
 * pairing it with the label "Star 0" made the card contradict itself: four
 * gold pips above the words "Star 0 cap". Everything user-facing now counts
 * from ONE (`starDisplay`), while the stored value keeps counting from zero.
 */
function StarRow({ star, size = 12 }: { star: number; size?: number }) {
  return (
    <View style={s.starRow}>
      {Array.from({ length: MAX_STAR + 1 }, (_, i) => (
        // An unearned star is `slate`, never `dim`. `skin.ts` defines `dim` as
        // "locked / unaffordable", and a star you are actively collecting
        // shards toward is neither — same rule the Season ladder's pips and
        // the hero roster's rarity materials both follow.
        <Icon3D key={i} name="star" size={size} material={i <= star ? 'gold' : 'slate'} flat />
      ))}
    </View>
  );
}

/** Stored star (0-based) as the number a player should read (1-based). */
const starDisplay = (star: number) => star + 1;

/**
 * A bonus fraction as a percentage.
 *
 * One decimal below 10%, none above: a single hero contributes ~0.9% early on,
 * and rounding that to "+1%" makes three different heroes print the same
 * number — which is exactly the attribution the contribution row exists to give.
 */
const pctOf = (f: number) => `+${(f * 100).toFixed(f < 0.1 ? 1 : 0)}%`;

/**
 * The four hero stats, as a glyph plus the material that colours it.
 *
 * ⚠️ THE GLYPHS ARE THE ONES `RESEARCH_GLYPH` ALREADY USES for the identical
 * four stats — attack is a dagger, defense a shield, health a medal — because
 * Military Research sits two sections up the same screen and a player who has
 * learned "dagger = attack" there must not meet a second mark for it here.
 * The old row drew `Icons.swords`, which is one of the BITMAP overrides in
 * `theme/icons.ts`: `createImageGameIcon` renders the image at 2.4x its box
 * with no clipping and discards `color` outright, so at `size={10}` the ATK
 * pip painted an uncoloured 24px picture over a 10px slot.
 */
const HERO_STAT: Record<'atk' | 'def' | 'hp' | 'pwr', { glyph: GlyphName; material: MaterialName }> = {
  atk: { glyph: 'dagger',    material: 'red'   },
  def: { glyph: 'shield',    material: 'blue'  },
  hp:  { glyph: 'medal',     material: 'green' },
  pwr: { glyph: 'bolt',      material: 'gold'  },
};

/**
 * One stat, with what the NEXT level would add.
 *
 * The card asked the player to spend money on "Level up" and then showed them
 * four numbers that had silently moved. The delta is the actual thing being
 * bought, so it belongs next to the price.
 *
 * ⚠️ It took an `isDark` PROP threaded down from the roster, and picked its
 * face from an eight-branch ternary of raw Tailwind hexes — four stats times
 * two themes. All eight are gone: `Well` follows the theme by itself and the
 * stat's identity is carried by its glyph, which is the same division of
 * labour the War Room's target pods use. Ink stays neutral on purpose — a
 * readout is not `bad` because it happens to be the attack number.
 */
function HeroStatPip({
  label,
  value,
  delta,
  type = 'atk',
}: {
  label: string;
  value: number;
  delta?: number;
  type?: 'atk' | 'def' | 'hp' | 'pwr';
}) {
  const st = HERO_STAT[type];
  return (
    <Well style={s.flex1} contentStyle={s.heroStatPip}>
      <View style={s.heroStatEyebrow}>
        {/* `Icon3D` does not flip itself off SurfaceContext the way `T3D`
            does — but a stat glyph is drawn in its OWN accent here, and every
            material's layer 1 is `m.stroke`, a near-black of that hue, so it
            keeps its outline on a light well and on a dark one. */}
        <Icon3D name={st.glyph} size={10} material={st.material} flat />
        {/* ⚠️ `primary`, not `Label`'s default `soft`. An 8px eyebrow is a
            de-emphasised caption on a paragraph and the NAME of the readout in
            a pod — and `soft` at 8px measures 3.08:1 against a light well,
            against 5.86:1 for `primary`. Measured in the browser. */}
        <Label localize size={8} ink="primary" numberOfLines={1}>{label}</Label>
      </View>
      <ValueSm size={12} align="center" ink={type === 'pwr' ? 'money' : 'primary'}
        numberOfLines={1} adjustsFontSizeToFit>
        {value.toLocaleString()}
      </ValueSm>
      {!!delta && delta > 0 && <Chip label={`+${delta.toLocaleString()}`} material="green" compact />}
    </Well>
  );
}

/**
 * One of the three army-wide percentages an equipped roster produces.
 *
 * Same shape and the same `HERO_STAT` row as the per-hero pips directly below
 * it, which is the point: "ARMY ATTACK +12%" and the hero's own "ATK 840" are
 * the same stat at two scales, and they used to be drawn by two different
 * hand-rolled boxes with two different palettes.
 */
function HeroBuffPod({ type, label, value, active }: {
  type: 'atk' | 'def' | 'hp'; label: string; value: string; active: boolean;
}) {
  const st = HERO_STAT[type];
  return (
    <Well style={s.flex1} contentStyle={s.heroStatPip}>
      <View style={s.heroStatEyebrow}>
        <Icon3D name={st.glyph} size={11} material={st.material} flat />
        <Label localize size={8} ink="primary" numberOfLines={1}>{label}</Label>
      </View>
      <ValueSm size={14} align="center" ink={active ? 'good' : 'muted'} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </ValueSm>
    </Well>
  );
}

/**
 * One of the three roster bays.
 *
 * ⚠️ The empty bay's hole was branched on the THEME, and that was wrong in
 * both directions: an empty bay's button is always `material="slate"`, and
 * `slate` is one of the two theme-independent constants this kit keeps (the
 * tab bar depends on it for exactly the same reason). So the surface behind
 * the hole is dark in light mode too, and the light branch painted a pale
 * grey socket — plus a `#475569` plus sign — onto it. The hole is recessed
 * against its BUTTON, never against the page.
 */
function EquipBay({ heroId, canFill, onPress }: {
  heroId: string | null; canFill: boolean; onPress: () => void;
}) {
  const def = heroId ? HERO_BY_ID[heroId] : null;
  return (
    <Btn3D
      material={def ? RARITY_MATERIAL[def.rarity] : 'slate'}
      size="sm" block style={s.flex1} contentStyle={s.bay}
      onPress={onPress}
      accessibilityLabel={def ? `Stand down ${def.name}` : canFill ? 'Fill this bay with your strongest hero' : 'Empty roster bay'}
    >
      {def ? (
        <>
          <HeroPortrait hero={def.id} size={42} material={RARITY_MATERIAL[def.rarity]}
            flourish={RARITY_FLOURISH[def.rarity]} />
          <T3D variant="label" size={8} align="center" numberOfLines={1} stroke={0}
            containerStyle={s.bayLabel}>
            {shortName(def)}
          </T3D>
          <Chip label="ACTIVE" material="green" compact />
        </>
      ) : (
        <>
          <View style={s.bayHole}>
            <Icon3D name="plus" size={18} material="paper" flat />
          </View>
          <T3D localize variant="label" size={8} align="center" numberOfLines={1} stroke={0}
            containerStyle={s.bayLabel}>
            {canFill ? 'TAP TO FILL' : 'EMPTY'}
          </T3D>
        </>
      )}
    </Btn3D>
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
  const heroXp = useGameStore(st => st.heroXp);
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
  const locked = HERO_CATALOG.filter(h => !ownedHeroes[h.id])
    .sort((a, b) => (heroShards[b.id] ?? 0) / RECRUIT_SHARD_COST - (heroShards[a.id] ?? 0) / RECRUIT_SHARD_COST);

  // Who is producing the bonus, who should be on the field, and which bays are
  // sitting empty — all three from `data/heroRoster.ts`, which is pure and
  // tested. See rosterContributions() for why the shares are scaled.
  const contributions = rosterContributions(activeHeroIds ?? [], ownedHeroes ?? {}, heroXp);
  const contribById = new Map(contributions.map(c => [c.id, c]));
  const bays = activeBays(activeHeroIds ?? [], MAX_ACTIVE_HEROES);
  const swap = suggestSwap(activeHeroIds ?? [], ownedHeroes ?? {}, MAX_ACTIVE_HEROES, heroXp);
  const swapIn = swap ? HERO_BY_ID[swap.inId] : null;
  const swapOut = swap?.outId ? HERO_BY_ID[swap.outId] : null;
  const capped = Math.max(heroAttackBonus(), heroDefenseBonus(), heroHealthBonus()) >= HERO_BONUS_CAP - 1e-9;

  /** Bring `inId` on, standing `outId` down first when the roster is full. */
  const applySwap = () => {
    if (!swap || !swapIn) return;
    if (swap.outId) setHeroActive(swap.outId, false);
    if (setHeroActive(swap.inId, true)) {
      toast.show({
        variant: 'success',
        title: `${shortName(swapIn)} equipped`,
        subtitle: swapOut ? `${shortName(swapOut)} stood down` : `+${fmtN(swap.gain)} hero power`,
      });
    }
  };

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {/* Active Roster Command Deck */}
      <Panel padding={12} headerTone="gold" title="Active roster"
        titleIcon={<Icon3D name="medal" size={18} material="paper" flat />}
        titleRight={<Chip label={`${activeHeroIds.length}/${MAX_ACTIVE_HEROES}`} material="gold" compact />}>
        <Caption localize size={11} numberOfLines={3}>
          Commanders never fight themselves — an equipped hero converts their own stats into
          an army-wide percentage that applies in every battle, attacking or defending.
        </Caption>

        {/* 3 Command Bays */}
        <View style={[s.bayRow, s.mt8]}>
          {bays.map((id, i) => (
            <EquipBay
              key={id ?? `empty-${i}`}
              heroId={id}
              canFill={!!swap && !swap.outId}
              onPress={() => {
                if (id) {
                  const def = HERO_BY_ID[id];
                  if (setHeroActive(id, false)) {
                    toast.show({ variant: 'warning', title: `${def ? shortName(def) : 'Hero'} stood down` });
                  }
                } else if (swap && !swap.outId) {
                  applySwap();
                } else {
                  toast.show({ variant: 'warning', title: 'Nobody on the bench', subtitle: 'Recruit or level a hero first' });
                }
              }}
            />
          ))}
        </View>

        {/* What an equipped roster is actually paying out, army-wide. */}
        <View style={s.heroBuffGrid}>
          <HeroBuffPod type="atk" label="ARMY ATTACK"
            value={`+${Math.round(heroAttackBonus() * 100)}%`} active={heroAttackBonus() > 0} />
          <HeroBuffPod type="def" label="ARMY DEFENSE"
            value={`+${Math.round(heroDefenseBonus() * 100)}%`} active={heroDefenseBonus() > 0} />
          <HeroBuffPod type="hp" label="ARMY HEALTH"
            value={`+${Math.round(heroHealthBonus() * 100)}%`} active={heroHealthBonus() > 0} />
        </View>

        <View style={[s.row, s.mt8]}>
          <Icon3D name="target" size={15} material="gold" flat />
          <Caption localize size={10} ink="soft" containerStyle={s.shrink} numberOfLines={2}>
            {activeHeroIds.length === 0
              ? 'Nothing equipped — these three are all at zero until you bring someone on.'
              : capped
                ? <GameLocalizedMessage message={"Roster bonus is at its {{v1}}% ceiling. {{v2}} hero power on the field."} values={{v1: (Math.round(HERO_BONUS_CAP * 100)), v2: (fmtN(totalActiveHeroPower()))}} />
                : <GameLocalizedMessage message={"Stacks with Military Research, and the attack planner shows the combined figure. {{v1}} hero power on the field."} values={{v1: (fmtN(totalActiveHeroPower()))}} />}
          </Caption>
        </View>

        {/* Tactical Swap Suggestion */}
        {swap && swapIn ? (
          // ⚠️ Not a saturated gold surface, however much an advisory card
          // wants one. `gold`'s face is a LIGHT one, and the `soft` ink a
          // `Caption` takes on a dark-tone material lands mid-grey on top of
          // it — measured at 1.5:1 when the same swap was tried on the War
          // Room's counter callout. The gold is carried by the medallion, the
          // "+N PWR" chip and the button, all of which draw their own ground.
          <Well contentStyle={s.heroSwapAdvisor} style={s.mt10}>
            <View style={s.heroSwapAdvisorTop}>
              {/* `glyphOn`, not the slot's own material — a glyph drawn in the
                  material its container is painted from traces that container's
                  outline and reads as a blank square. */}
              <Slot3D size={36} material="gold" icon={<Icon3D name="crown" size={18} material={glyphOn('gold')} />} />
              <View style={s.shrink}>
                <View style={s.rowBetween}>
                  {/* `primary`, not `warn`: amber at 9px on a light well
                      measures 3.35:1, and the gold is already carried by the
                      medallion, the PWR chip and the button. */}
                  <Label localize size={9} ink="primary">TACTICAL UPGRADE SUGGESTION</Label>
                  <Chip label={`+${fmtN(swap.gain)} PWR`} material="gold" compact />
                </View>
                <Caption localize size={11} style={s.mt4}>
                  {swapOut
                    ? <GameLocalizedMessage message={"Deploy {{v1}} to replace {{v2}} for increased army power."} values={{v1: (shortName(swapIn)), v2: (shortName(swapOut))}} />
                    : <GameLocalizedMessage message={"Deploy {{v1}} into your empty command bay."} values={{v1: (shortName(swapIn))}} />}
                </Caption>
              </View>
            </View>
            <Btn3D
              label={swapOut
                ? `Swap in ${shortName(swapIn)} (+${fmtN(swap.gain)} power)`
                : `Deploy ${shortName(swapIn)} (+${fmtN(swap.gain)} power)`}
              material="gold" size="sm" fullWidth style={s.mt8}
              accessibilityLabel={`Equip ${swapIn.name}`}
              onPress={applySwap}
            />
          </Well>
        ) : owned.length > MAX_ACTIVE_HEROES ? (
          <Caption localize size={10} ink="good" style={s.mt8} numberOfLines={2}><GameLocalizedMessage2 message={"This is the strongest {{v1}} you own — level or evolve someone to move the needle."} values={{v1: (MAX_ACTIVE_HEROES)}} /></Caption>
        ) : null}
      </Panel>

      {owned.length === 0 && (
        <Panel padding={16}>
          <View style={s.emptyRoster}>
            <HeroPortrait hero="_unknown" size={54} material="slate" silhouette />
            <Caption localize size={11} align="center" numberOfLines={3}><GameLocalizedMessage2 message={"No heroes recruited yet — collect {{v1}} shards of the same hero on the Recruit tab to bring them on."} values={{v1: (RECRUIT_SHARD_COST)}} /></Caption>
          </View>
        </Panel>
      )}

      {owned.map(def => {
        const o = ownedHeroes[def.id]!;
        const stats = heroStatsAt(def, o.level, o.star);
        const xp = heroXp[def.id] ?? 0;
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

        // What the next level actually buys, so the delta sits beside the price.
        const nextStats = atCap ? null : heroStatsAt(def, o.level + 1, o.star);
        const contrib = contribById.get(def.id);

        return (
          <Panel
            key={def.id}
            padding={12}
            headerTone={RARITY_MATERIAL[def.rarity]}
            // The equipped card wears a green keyline. Both colours come off
            // the `green` material itself rather than a pair of hand-picked
            // Tailwind hexes per theme — `green` is a theme-independent accent,
            // so there was never a second version of it to pick.
            style={isActive ? { borderColor: GREEN.rim, borderBottomColor: GREEN.edge } : undefined}
          >
            <View style={s.heroHead}>
              <HeroPortrait hero={def.id} size={62} material={RARITY_MATERIAL[def.rarity]}
                flourish={RARITY_FLOURISH[def.rarity]} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <Value localize size={14} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                  {isActive && <Chip label="ACTIVE COMMANDER" material="green" compact />}
                </View>
                <View style={s.titleRow}>
                  <Chip label={RARITY_LABEL[def.rarity].toUpperCase()} material={RARITY_MATERIAL[def.rarity]} compact />
                  <Caption localize size={11} numberOfLines={1} containerStyle={s.shrink}>{def.title}</Caption>
                </View>
                <StarRow star={o.star} />
                  <Caption localize size={10} style={{marginTop: 4}}><GameLocalizedMessage2 message={"Veterancy +{{v1}}% / {{v2}} XP"} values={{v1: (Math.round(heroVeterancy(xp) * 100)), v2: (xp)}} /></Caption>
              </View>
            </View>

            <Caption localize size={11} style={s.mt6} numberOfLines={2}>{def.description}</Caption>

            {/* 4-Stat Tactical Matrix */}
            <View style={s.statStrip}>
              <HeroStatPip label="ATK" value={stats.attack} delta={nextStats ? nextStats.attack - stats.attack : undefined} type="atk" />
              <HeroStatPip label="DEF" value={stats.defense} delta={nextStats ? nextStats.defense - stats.defense : undefined} type="def" />
              <HeroStatPip label="HP" value={stats.health} delta={nextStats ? nextStats.health - stats.health : undefined} type="hp" />
              <HeroStatPip label="PWR" value={power} type="pwr" />
            </View>

            {/* Battle Contribution Hub */}
            {isActive && contrib && (
              <Well contentStyle={s.wellPad} style={s.mt8}>
                <View style={s.rowBetween}>
                  <Label localize size={9}>Adding to every battle</Label>
                  <Caption localize size={10} ink="soft">their share of the roster</Caption>
                </View>
                <View style={[s.contribRow, s.mt4]}>
                  <ValueSm localize size={11} ink="good"><GameLocalizedMessage2 message={"{{v1}} attack"} values={{v1: (pctOf(contrib.attack))}} /></ValueSm>
                  <ValueSm localize size={11} ink="good"><GameLocalizedMessage2 message={"{{v1}} defense"} values={{v1: (pctOf(contrib.defense))}} /></ValueSm>
                  <ValueSm localize size={11} ink="good"><GameLocalizedMessage2 message={"{{v1}} health"} values={{v1: (pctOf(contrib.health))}} /></ValueSm>
                </View>
              </Well>
            )}

            {/* Level (money) and star (shards) are two separate progressions,
                so they get two separate tracks in one recessed area. */}
            <Well contentStyle={s.heroDualTrack} style={s.mt8}>
              <View style={s.rowBetween}>
                <Caption localize size={11}>Level Mastery</Caption>
                <ValueSm size={12} ink={atCap ? 'warn' : 'primary'}>
                  {o.level} / {cap}{atCap ? ' — at star ceiling' : ''}
                </ValueSm>
              </View>
              <Bar3D value={cap > 0 ? o.level / cap : 0} material={RARITY_MATERIAL[def.rarity]} height={10} style={s.mt4} />

              <View style={[s.rowBetween, s.mt8]}>
                <Caption localize size={11}><GameLocalizedMessage2 message={"Star Ascension ({{v1}} / {{v2}})"} values={{v1: (starDisplay(o.star)), v2: (starDisplay(MAX_STAR))}} /></Caption>
                <ValueSm localize size={12} ink={!atMaxStar && shards >= evolveCost ? 'good' : 'soft'}>
                  {atMaxStar ? 'Max Star Reached' : <GameLocalizedMessage message={"{{v1}} / {{v2}} shards"} values={{v1: (shards.toLocaleString()), v2: (evolveCost)}} />}
                </ValueSm>
              </View>
              {!atMaxStar && (
                <>
                  <Bar3D value={evolveCost > 0 ? Math.min(1, shards / evolveCost) : 0}
                    material="purple" height={10} style={s.mt4} />
                  <Caption localize size={10} ink="soft" style={s.mt4} numberOfLines={2}><GameLocalizedMessage2 message={"Ascending to Star {{v1}} elevates level cap to {{v2}}."} values={{v1: (starDisplay(o.star + 1)), v2: (LEVEL_CAP_BY_STAR[o.star + 1])}} /></Caption>
                </>
              )}
            </Well>

            <Btn3D
              label={isActive ? 'Stood Down' : 'Equip in Active Bay'}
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
                  label={canLevelUp ? `Level up · ${fmt(nextLevelCost)}` : `Need ${fmt(nextLevelCost)}`}
                  material={actionMaterial(canLevelUp, 'blue')}
                  muted={!canLevelUp} disabled={!canLevelUp} fullWidth style={s.mt8}
                  accessibilityLabel={`Level up ${def.name}`}
                  onPress={() => { if (levelUpHero(def.id, 1)) toast.show({ variant: 'success', title: `${def.name} → Lv ${o.level + 1}` }); }}
                />
                {cap - o.level > 1 && (
                  <Btn3D
                    label={canLevelMax ? `Max to Lv ${cap} · ${fmt(maxLevelCost)}` : `Max · need ${fmt(maxLevelCost)}`}
                    material={actionMaterial(canLevelMax, 'blue')}
                    muted={!canLevelMax} disabled={!canLevelMax} size="sm" fullWidth style={s.mt6}
                    accessibilityLabel={`Level ${def.name} to the cap`}
                    onPress={() => { if (levelUpHero(def.id, cap - o.level)) toast.show({ variant: 'success', title: `${def.name} → Lv ${cap}` }); }}
                  />
                )}
              </>
            ) : atMaxStar ? (
              <Well contentStyle={s.wellPad} style={s.mt8}>
                <ValueSm localize size={12} align="center" ink="money">Max star, max level</ValueSm>
              </Well>
            ) : (
              <Btn3D
                label={shards >= evolveCost ? `Evolve Star · ${evolveCost} shards` : `Need ${evolveCost} shards (have ${shards})`}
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
          <SectionTitle title="Not yet recruited" action={`closest first · ${locked.length} left`} />
          {locked.map(def => {
            const shards = heroShards[def.id] ?? 0;
            const ready = shards >= RECRUIT_SHARD_COST;
            return (
              <Panel key={def.id} padding={12} headerTone={ready ? RARITY_MATERIAL[def.rarity] : 'slate'}>
                <View style={s.heroHead}>
                  <HeroPortrait hero={def.id} size={50}
                    material={RARITY_MATERIAL[def.rarity]}
                    flourish={ready ? RARITY_FLOURISH[def.rarity] : 'none'}
                    silhouette={!ready} />
                  <View style={s.shrink}>
                    <View style={s.titleRow}>
                      <ValueSm localize size={13} numberOfLines={1} containerStyle={s.shrink}
                        ink={ready ? 'primary' : 'soft'}>{def.name}</ValueSm>
                      <Chip label={RARITY_LABEL[def.rarity].toUpperCase()} material={RARITY_MATERIAL[def.rarity]} compact />
                      {ready && <Chip label="READY" material="green" compact />}
                    </View>
                    <Caption localize size={11} numberOfLines={1}>{def.title}</Caption>
                    <Caption localize size={11} ink={ready ? 'good' : 'soft'}><GameLocalizedMessage2 message={"{{v1}} / {{v2}} shards collected"} values={{v1: (shards.toLocaleString()), v2: (RECRUIT_SHARD_COST)}} /></Caption>
                  </View>
                </View>
                <Bar3D value={Math.min(1, shards / RECRUIT_SHARD_COST)}
                  material={ready ? RARITY_MATERIAL[def.rarity] : 'slate'} height={10} style={s.mt8} />
                <Btn3D
                  label={ready ? `Recruit ${shortName(def)}` : `Need ${RECRUIT_SHARD_COST - shards} more shards`}
                  material={actionMaterial(ready, 'green')}
                  muted={!ready} disabled={!ready} fullWidth style={s.mt8}
                  accessibilityLabel={`Recruit ${def.name}`}
                  onPress={() => { if (recruitFromShards(def.id)) toast.show({ variant: 'success', title: `${def.name} recruited!`, subtitle: def.title }); }}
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
const POOL_MATERIAL: Record<RecruitPool, MaterialName> = { standard: 'blue', premium: 'gold' };
/** Rarest first — the row is read top-down as "what are my chances of the good one". */
const RARITY_ODDS_ORDER: HeroRarity[] = ['legendary', 'epic', 'rare'];

function HeroRecruitTab() {
  const toast = useToast();
  const money         = useGameStore(st => st.money);
  const nextFreeAt    = useGameStore(st => st.nextFreeRecruitAt);
  const recruitDraw   = useGameStore(st => st.recruitDraw);
  const lastResult    = useGameStore(st => st.lastHeroRecruitResult);
  const clearResult   = useGameStore(st => st.clearHeroRecruitResult);
  const heroShards    = useGameStore(st => st.heroShards);
  const ownedHeroes   = useGameStore(st => st.ownedHeroes);

  const haul = useMemo(() => {
    if (!lastResult) return [];
    const byHero = new Map<string, number>();
    for (const p of lastResult.pulls) byHero.set(p.heroId, (byHero.get(p.heroId) ?? 0) + p.shards);
    return [...byHero.entries()]
      .map(([id, shards]) => ({ def: HERO_BY_ID[id], shards }))
      .filter(r => !!r.def)
      .sort((a, b) => RARITY_ORDER[b.def.rarity] - RARITY_ORDER[a.def.rarity]);
  }, [lastResult]);

  /* The three you are closest to owning — what a pull is actually FOR. */
  const closest = HERO_CATALOG
    .filter(h => !ownedHeroes[h.id])
    .map(def => ({ def, shards: heroShards[def.id] ?? 0 }))
    .sort((a, b) => b.shards - a.shards)
    .slice(0, 3)
    .filter(r => r.shards > 0);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {lastResult && haul.length > 0 && (
        <Panel padding={12} title="Recruitment results" headerTone={POOL_MATERIAL[lastResult.pool]}
          titleIcon={<Icon3D name={lastResult.pool === 'premium' ? 'gem' : 'gift'} size={18} material="paper" flat />}>
          <View style={s.haulRow}>
            {haul.map(({ def, shards }) => {
              const held = heroShards[def.id] ?? 0;
              const isOwned = !!ownedHeroes[def.id];
              return (
                <View key={def.id} style={s.haulItem}>
                  <HeroPortrait hero={def.id} size={52} material={RARITY_MATERIAL[def.rarity]}
                    flourish={RARITY_FLOURISH[def.rarity]} silhouette={!isOwned} />
                  <T3D variant="label" size={8} align="center" numberOfLines={1} stroke={0}>
                    {shortName(def)}
                  </T3D>
                  <ValueSm size={11} align="center" ink="money">+{shards}</ValueSm>
                  {!isOwned && (
                    <Caption localize size={10} align="center" ink={held >= RECRUIT_SHARD_COST ? 'good' : 'soft'}>
                      {held >= RECRUIT_SHARD_COST ? 'READY' : `${held}/${RECRUIT_SHARD_COST}`}
                    </Caption>
                  )}
                </View>
              );
            })}
          </View>
          <Caption localize size={10} ink="soft" style={s.mt6} numberOfLines={2}><GameLocalizedMessage2 message={"Shards stack per hero. Recruit them from the Roster tab once one of them reaches {{v1}}."} values={{v1: (RECRUIT_SHARD_COST)}} /></Caption>
          <Btn3D label="Dismiss" material="slate" size="sm" fullWidth style={s.mt8} onPress={clearResult} />
        </Panel>
      )}

      {closest.length > 0 && (
        <Panel padding={12} title="Closest to recruiting" headerTone="purple"
          titleIcon={<Icon3D name="target" size={18} material="paper" flat />}>
          {closest.map(({ def, shards }, i) => (
            <View key={def.id} style={i > 0 ? s.mt8 : undefined}>
              <View style={s.row}>
                <HeroPortrait hero={def.id} size={34} material={RARITY_MATERIAL[def.rarity]}
                  silhouette={shards < RECRUIT_SHARD_COST} />
                <View style={s.shrink}>
                  <ValueSm localize size={12} numberOfLines={1}>{def.name}</ValueSm>
                  <Caption localize size={11}>{def.title}</Caption>
                </View>
                <ValueSm size={12} ink={shards >= RECRUIT_SHARD_COST ? 'good' : 'soft'}>
                  {shards}/{RECRUIT_SHARD_COST}
                </ValueSm>
              </View>
              <Bar3D value={Math.min(1, shards / RECRUIT_SHARD_COST)}
                material={RARITY_MATERIAL[def.rarity]} height={8} style={s.mt4} />
            </View>
          ))}
        </Panel>
      )}

      {(['standard', 'premium'] as RecruitPool[]).map(pool => {
        const freeReady = Date.now() >= (nextFreeAt[pool] ?? 0);
        const cost = RECRUIT_COST[pool];
        const canAfford1 = !money.lt(cost);
        const canAfford10 = !money.lt(cost * 10);
        const odds = poolOdds(pool);
        return (
          <Panel key={pool} padding={12} title={POOL_LABEL[pool]} headerTone={POOL_MATERIAL[pool]}
            titleIcon={<Icon3D name={pool === 'premium' ? 'gem' : 'gift'} size={18} material="paper" flat />}>
            <View style={s.row}>
              <Slot3D size={44} material={POOL_MATERIAL[pool]}
                icon={<Icon3D name={pool === 'premium' ? 'gem' : 'gift'} size={21} material={POOL_MATERIAL[pool]} />} />
              <View style={s.shrink}>
                <Caption localize size={11} numberOfLines={3}><GameLocalizedMessage2 message={"{{v1}} shards per pull, spread across the catalogue.{{v2}} of one hero recruits them; {{v3}} more raises their star."} values={{v1: (SHARDS_PER_PULL), v2: (RECRUIT_SHARD_COST), v3: (EVOLVE_SHARD_COST[0])}} /></Caption>
              </View>
            </View>

            {/* The published odds. Each pod carries its RARITY material rather
                than one shared grey — the three are read across as a ladder,
                and `poolOdds` is the thing that makes the ladder checkable. */}
            <View style={s.heroOddsGrid}>
              {RARITY_ODDS_ORDER.map(r => (
                <Well key={r} style={s.flex1} contentStyle={s.heroStatPip}>
                  {/* The same rarity chip the hero cards wear, not a glyph:
                      the label is already one word, so a mark beside it would
                      buy an <Svg> to repeat what the word said — while the
                      chip's material is the rarity colour these pods were
                      missing entirely. */}
                  <Chip label={RARITY_LABEL[r].toUpperCase()} material={RARITY_MATERIAL[r]} compact />
                  <ValueSm size={12} align="center" numberOfLines={1} adjustsFontSizeToFit
                    ink={r === 'legendary' ? 'money' : r === 'epic' ? 'warn' : 'soft'}>
                    {(odds[r] * 100).toFixed(odds[r] < 0.1 ? 1 : 0)}%
                  </ValueSm>
                </Well>
              ))}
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

            {/* One extra STANDARD pull a day, on the same free path the
                cooldown recruit uses — so the odds, the shard maths and the
                result modal are the published ones and not a second
                implementation. Premium is deliberately not offered: it is the
                priced pool, and a daily free premium draw would undo the
                re-anchor that made a chased legendary cost ~0.7B. */}
            {pool === 'standard' && (
              <AdRescueButton
                boost="heroShard"
                material="purple"
                label="One more standard draw"
                sublabel="Same odds as the free recruit"
                successTitle="Draw claimed"
                successSubtitle="Shards added to your roster."
              />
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
    <Caption localize size={11} ink={left <= 0 ? 'good' : 'warn'} numberOfLines={1}>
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
            <ValueSm localize size={12} ink="bad" numberOfLines={1}>
              {supplies <= 0
                ? 'Supplies exhausted — troops are deserting'
                : <GameLocalizedMessage message={"Supplies empty in {{v1}}"} values={{v1: (fmtDuration(secondsLeft * 1000))}} />}
            </ValueSm>
            <Caption localize size={11} numberOfLines={2}><GameLocalizedMessage2 message={"Your army eats {{v1}}/s more than the empire makes. Buy property or dismiss troops."} values={{v1: ((-net).toFixed(1))}} /></Caption>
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
  return <ArmySectionCard title={def.title} tag={def.badge} description={def.desc}
    glyph={SECTION_GLYPH[def.id] ?? 'army'} material={def.material} stats={stats} badge={badge}
    nextUp={nextUp ? <NextUp at={nextUp.at} verb={nextUp.verb} /> : undefined} onPress={onPress} />;
}

function LocalArmyScreen({ initialFocus, routeSeq = 0, legacy = false, onExit, entryFacility, onOpenMap }: {
  initialFocus?: NotifFocus; routeSeq?: number; legacy?: boolean; onExit?: () => void; entryFacility?: 'command' | 'walls' | 'supplies'; onOpenMap?: () => void;
}) {
  const { guided } = useGuidedView();
  const [active, setActive] = useState<Section | null>(null);
  const [warOpen, setWarOpen] = useState<{ tab: WarTab; seq: number }>(
    { tab: 'campaigns', seq: 0 },
  );

  // The one two-level destination in the app: `reports` names a tab inside a
  // section, so it opens the War Room AND puts it on Reports. Everything else
  // is a section on this hub. See lib/navFocus.ts.
  useEffect(() => {
    const f = initialFocus;
    if (f === 'campaigns') {
      setActive('war');
      setWarOpen(p => ({ tab: 'campaigns', seq: p.seq + 1 }));
      return;
    }
    if (f === 'reports') {
      setActive('war');
      setWarOpen(p => ({ tab: 'reports', seq: p.seq + 1 }));
      return;
    }
    if (f === 'barracks' || f === 'hospital' || f === 'war' || f === 'research' || f === 'heroes') setActive(f);
  }, [initialFocus, routeSeq]);

  const troops          = useGameStore(st => st.troops);
  const trainingQueue   = useGameStore(st => st.trainingQueue);
  const hospital        = useGameStore(st => st.hospital);
  const activeHealing   = useGameStore(st => st.activeHealing);
  const activeMarch     = useGameStore(st => st.activeMarch);
  const additionalMarches = useGameStore(st => st.additionalMarches);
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
      { val: `${wounded + activeHealing.reduce((sum, batch) => sum + batch.count, 0)}/${hospitalCapacity()}`, ink: wounded > 0 ? 'bad' : 'muted', lbl: 'Occupied beds' },
    ],
    war: [
      { val: String(totalBattlesWon), ink: 'good', lbl: 'Local wins' },
      { val: activeMarch ? `${1 + additionalMarches.length}/3` : 'HOME', ink: activeMarch ? 'warn' : 'muted', lbl: 'Local ops' },
      { val: unread > 0 ? String(unread) : '—', ink: unread > 0 ? 'warn' : 'muted', lbl: 'Local reports' },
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
    ...additionalMarches.map(m => m.returnsAt),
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
      <DistrictScreen district="Army" compact title={legacy ? `Offline ${SECTION_LABEL[active]}` : SECTION_LABEL[active]} onBack={() => {if(onExit&&!legacy)onExit();else setActive(null);}}>
        <View style={s.flex1}>
          {active === 'barracks' && <BarracksSection />}
          {active === 'hospital' && <HospitalSection />}
          {active === 'war'      && <WarSection open={warOpen} />}
          {active === 'research' && <ResearchSection />}
          {active === 'heroes'   && <HeroesSection />}
        </View>
      </DistrictScreen>
    );
  }

  if(entryFacility)return <DistrictScreen district="Army" compact title={entryFacility==='walls'?'Defenses':entryFacility==='supplies'?'Supply Depot':'Army Command'} eyebrow="Military Compound" onBack={onExit}>
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <ArmyHero/><StarvationBanner/><ShieldBanner/>
      <ArmyCommandDesk onOpen={destination=>{if(destination==='campaigns'||destination==='spy'||destination==='reports'){setWarOpen(p=>({tab:destination,seq:p.seq+1}));setActive('war');}else setActive(destination);}}/>
    </ScrollView>
  </DistrictScreen>;
  // ── Landing ───────────────────────────────────────────────────────────────
  return (
    <DistrictScreen district="Army" eyebrow={legacy ? 'PRESERVED OFFLINE PROGRESS' : 'Military'} title={legacy ? 'Offline Campaign Command' : 'Army Command'} onBack={onExit}>
      <ArmyIntroModal />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <ArmyHero />
        <ArmyForcesSummary />
        <ShieldBanner />
        <StarvationBanner />
        <FeatureGuide message="Train a small force first. Scout before a raid, keep supplies available and treat wounded troops afterward." />
        <AdvancedOptions key={guided ? 'guided-command' : 'full-command'} title="Command details" initiallyOpen={!guided}>
        <ControlNetworkBrief compact />
        <ArmyCommandDesk onOpen={destination => {
          if (destination === 'campaigns' || destination === 'spy' || destination === 'reports') {
            setWarOpen(p => ({ tab: destination, seq: p.seq + 1 })); setActive('war');
          } else setActive(destination);
        }} />
        </AdvancedOptions>
        <Panel padding={10} headerTone={activeMarch ? 'gold' : 'teal'}
          title={activeMarch ? 'Active World Expedition' : 'World Operations & Map'}
          titleIcon={<Icon3D name="target" size={18} material="paper" flat />}
          titleRight={onOpenMap ? <Btn3D label={activeMarch ? 'Track on Map' : 'View World Map'} size="xs" material={activeMarch ? 'gold' : 'teal'} onPress={onOpenMap} /> : undefined}>
          <Caption size={11} ink={activeMarch ? 'warn' : 'soft'}>
            {activeMarch
              ? `A force is currently deployed on the world map (${1 + additionalMarches.length}/3 marches active). Track their movement or manage operations.`
              : `${fmtN(totalTroops)} troops ready in garrison. Scout rival estates, raid silver mines, or deploy reinforcements.`}
          </Caption>
        </Panel>
        <ActionCue
          eyebrow="COMMAND BOARD"
          title={unread > 0 ? `${unread} new field report${unread === 1 ? '' : 's'}`
            : wounded > 0 ? `${fmtN(wounded)} troops need treatment`
            : trainingQueue.length === 0 ? 'Barracks are idle'
            : !activeResearch ? 'Research lab is idle' : activeMarch ? 'A force is on the march'
            : 'Choose your next operation'}
          detail={unread > 0 ? 'Review the result and adjust your next force.'
            : wounded > 0 ? 'Return survivors to duty before the next raid.'
            : trainingQueue.length === 0 ? 'Set a recruitment focus and fill the queue.'
            : !activeResearch ? 'Invest in permanent combat or logistics gains.'
            : activeMarch ? 'Track the operation from the War Room.'
            : 'Scout a target, then assemble a force.'}
          action={unread > 0 ? 'Open Reports' : wounded > 0 ? 'Open Hospital'
            : trainingQueue.length === 0 ? 'Open Barracks'
            : !activeResearch ? 'Open Research' : 'Open War Room'}
          glyph={unread > 0 ? 'ledger' : wounded > 0 ? 'medal'
            : trainingQueue.length === 0 ? 'helmet' : !activeResearch ? 'research' : 'target'}
          material={unread > 0 ? 'gold' : wounded > 0 ? 'red'
            : trainingQueue.length === 0 ? 'blue' : !activeResearch ? 'purple' : 'teal'}
          onPress={() => {
            if (unread > 0) {
              setWarOpen(p => ({ tab: 'reports', seq: p.seq + 1 }));
              setActive('war');
            } else setActive(wounded > 0 ? 'hospital' : trainingQueue.length === 0 ? 'barracks'
              : !activeResearch ? 'research' : 'war');
          }}
        />
        <WorldBrief onOpen={() => { setWarOpen(p => ({ tab: 'multiplayer', seq: p.seq + 1 })); setActive('war'); }} />
        <View style={s.quickActions}>
          <Btn3D label="Train" material="blue" size="sm" style={s.flex1}
            onPress={() => setActive('barracks')} />
          <Btn3D label="Plan Raid" material="red" size="sm" style={s.flex1}
            onPress={() => { setWarOpen(p => ({ tab: 'targets', seq: p.seq + 1 })); setActive('war'); }} />
          <Btn3D label="Reports" material="gold" size="sm" style={s.flex1}
            onPress={() => {
              setWarOpen(p => ({ tab: 'reports', seq: p.seq + 1 }));
              setActive('war');
            }} />
        </View>
        <View style={s.sectorList}>
          {SECTIONS.filter(def => !guided || !['research', 'heroes'].includes(def.id)).map(def => (
            <SectionCard
              key={def.id}
              def={def}
              stats={stats[def.id]}
              badge={badges[def.id]}
              nextUp={nextUp[def.id]}
              onPress={() => setActive(def.id)}
            />
          ))}
          {guided && <AdvancedOptions title="Command and research" forceOpen={!!activeResearch}>
            {SECTIONS.filter(def => ['research', 'heroes'].includes(def.id)).map(def => (
              <SectionCard key={def.id} def={def} stats={stats[def.id]} badge={badges[def.id]}
                nextUp={nextUp[def.id]} onPress={() => setActive(def.id)} />
            ))}
          </AdvancedOptions>}
        </View>
        <View style={s.bottomPad} />
      </ScrollView>
    </DistrictScreen>
  );
}

export default function ArmyScreen() {
  const [districtOpen, setDistrictOpen] = useState(false), [mapOpen, setMapOpen] = useState(false);
  const [localFacility, setLocalFacility] = useState<'command' | 'walls' | 'supplies'>();
  useFacilityRoute(districtOpen);
  const exitSection = useDirectEntryBack(() => setDistrictOpen(false));
  useFacilityBack(!districtOpen, exitSection);
  const userId = useAuthStore(s => s.user?.id);
  const [destination, setDestination] = useState<ArmyDestination>(ARMY_HOME);
  const [sequence, setSequence] = useState(0);
  const [localFocus, setLocalFocus] = useState<NotifFocus>();
  const [legacy, setLegacy] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [contact, setContact] = useState<string | null>(null);
  const [targetCode, setTargetCode] = useState('');
  useEffect(() => {
    setDistrictOpen(false); setMapOpen(false); setLocalFacility(undefined);
    setLegacy(false); setDestination(ARMY_HOME); setLocalFocus(undefined);
    setTargetCode(''); setContact(null); setProfileOpen(false);
  }, [userId]);
  useFocusSection('Army', focus => {
    setLocalFacility(undefined);
    setDistrictOpen(false);
    setSequence(n => n + 1);
    const offline = offlineArmySection(focus);
    if (userId && (offline || focus === 'campaigns' || focus === 'heroes')) {
      setLegacy(true); setLocalFocus(offline ?? focus); return;
    }
    setLegacy(false); setDestination(armyDestination(focus));
    setLocalFocus(focus.startsWith('world_') ? focus === 'world_reports' ? 'reports'
      : focus === 'world_training' ? 'barracks' : focus === 'world_medical' ? 'hospital'
        : focus === 'world_development' ? 'research' : undefined : focus);
  }, () => { setDistrictOpen(false); setMapOpen(false); setLocalFacility(undefined); setLegacy(false); setDestination(ARMY_HOME); setLocalFocus(undefined); setTargetCode(''); setContact(null); setProfileOpen(false); });
  const openFacility = (id: string) => {
    if (id === 'gate' && !userId) { setMapOpen(true); return; }
    setLegacy(false); setLocalFacility(!userId && (id === 'command' || id === 'walls' || id === 'supplies') ? id : undefined); setSequence(n => n + 1);
    if (userId) { setDestination(id === 'inventory' || id === 'mines' || id === 'generals' ? { ...ARMY_HOME, section: id } : id === 'reports' ? { ...ARMY_HOME, tab: 'reports' } : id === 'activity' ? { ...ARMY_HOME, tab: 'activity' } : id === 'gate' ? { ...ARMY_HOME, tab: 'map' } : id === 'barracks' ? { ...ARMY_HOME, section: 'training' } : id === 'hospital' ? { ...ARMY_HOME, section: 'medical' } : id === 'research' || id === 'walls' ? { ...ARMY_HOME, section: 'development' } : id === 'supplies' ? { ...ARMY_HOME, section: 'treasury' } : ARMY_HOME); }
    else setLocalFocus(id === 'command' || id === 'walls' || id === 'supplies' ? undefined : id as NotifFocus);
    setDistrictOpen(false);
  };
  const openList = () => { setLegacy(false); setLocalFacility(undefined); setDestination(ARMY_HOME); setLocalFocus(undefined); setSequence(n => n + 1); setDistrictOpen(false); };
  return <>
    {districtOpen ? (userId ? <OnlineArmyDistrict onEnter={openFacility} onList={openList} /> : <LocalArmyDistrict onEnter={openFacility} onList={openList} />)
      : (!userId || legacy ? <LocalArmyScreen initialFocus={localFocus} routeSeq={sequence} legacy={!!userId} entryFacility={!userId ? localFacility : undefined}
        onExit={() => { setLegacy(false); setDestination(ARMY_HOME); exitSection(); }} onOpenMap={() => setMapOpen(true)} />
        : <WorldCommand embedded initialTab={destination.tab} initialWarSection={destination.section} initialPlayerCode={targetCode} routeSeq={sequence}
          onClose={() => {}} onContact={setContact} onOpenProfile={() => setProfileOpen(true)}
          onOpenHub={exitSection}
          onOpenLegacy={() => { setLocalFocus(undefined); setLegacy(true); }} />)}
    {mapOpen&&<WorldModal initialTab="map" onClose={()=>setMapOpen(false)}
      onCampaign={() => { setMapOpen(false); setLocalFocus('campaigns'); setSequence(n => n + 1); }} onContact={code=>{setMapOpen(false);setContact(code);}} onOpenProfile={()=>setProfileOpen(true)}/>}
    {profileOpen && <ProfileModal visible onClose={() => setProfileOpen(false)} onOpenWorld={() => { setProfileOpen(false);setMapOpen(false);setDistrictOpen(false); setLegacy(false); setDestination({ ...ARMY_HOME, tab: 'map' }); setSequence(n => n + 1); }} />}
    {contact !== null && <CommsModal visible initialQuery={contact} initialContactCode={contact} onClose={() => setContact(null)}
      onOpenWorld={code => { setContact(null);setDistrictOpen(false); setTargetCode(code); setDestination({ ...ARMY_HOME, tab: 'map' }); setSequence(n => n + 1); }} />}
  </>;
}

const s = StyleSheet.create({
  safe:    { flex: 1 },
  resourceRow: { flexDirection: 'row', gap: 10 },
  resourceCell: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },
  scroll:  { paddingHorizontal: 12, paddingTop: 4, gap: 10 },

  flex1:  { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  alignEnd: { alignItems: 'flex-end' },
  quickActions: { flexDirection: 'row', gap: 7 },

  heroWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  queueCapRow:    { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9 },
  // Portrait · name+count column · cancel — see the note above QueueRow.
  queueHead:      { flexDirection: 'row', alignItems: 'center', gap: 10 },
  deltaWrap:      { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trainingPlan: { padding: 12, gap: 8 },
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

  // The recruit card's character shot. `alignItems: 'center'` rather than
  // 'flex-start' so a one-line flavour still centres against a 74px portrait
  // instead of hanging off its top edge.
  recruitHero:  { flexDirection: 'row', alignItems: 'center', gap: 12 },
  recruitPitch: { flex: 1, minWidth: 0, gap: 6 },
  // Wraps: six matchup pills never occur, but two plus a caption can exceed
  // 360dp, and a clipped "Weak vs" is worse than a second line.
  matchRow:  { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  matchPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3 },
  upgradeVal: { flexDirection: 'row', alignItems: 'center', gap: 5 },

  compRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  // Tighter than compRow: four star pips read as one rank, not four icons.
  starRow:  { flexDirection: 'row', gap: 3, marginTop: 3 },
  compItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  // Heroes. `heroHead` is `row` with a tighter gap and top alignment — a 62px
  // portrait beside three stacked lines centres badly, and the name must sit
  // level with the top of the frame.
  heroHead:  { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  bayRow:    { flexDirection: 'row', gap: 6 },
  // ⚠️ Btn3D's content wrapper is a ROW. Without `flexDirection: column` the
  // portrait and its label sit side by side, which leaves the label 43px of a
  // 95px bay and ellipsises "TAP TO FILL" — measured at 360dp. `alignSelf:
  // stretch` on both the content box and the label is what makes the column
  // take the button's full width rather than shrink-wrapping the 40px disc.
  bay: {
    alignSelf: 'stretch', flexDirection: 'column', alignItems: 'center',
    paddingVertical: 8, paddingHorizontal: 4, gap: 4,
  },
  bayLabel: { alignSelf: 'stretch' },
  // A recessed hole, so an empty bay reads as a socket rather than a blank
  // button. Circular to match the portrait it is waiting for.
  bayHole: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.16)',
  },
  // Wraps at 360dp: "+2.4% attack +1.8% defense +3.1% health" is ~34 characters
  // and a clipped percentage is worse than a second line.
  contribRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  emptyRoster: { alignItems: 'center', gap: 10 },
  haulRow:     { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  haulItem:    { alignItems: 'center', gap: 2, width: 60 },

  stepperWrap: { gap: 6 },
  presetRow:   { flexDirection: 'row', gap: 6 },
  // The espionage rung row. `flex: 1` on three buttons rather than fixed
  // widths: the longest sub-label ("Unlocks estimate") has to survive 360dp,
  // and `Btn3D`'s content wrapper is a ROW, so the column direction is
  // explicit — the same trap the hero equip bays document.
  presetRow2:       { flexDirection: 'row', gap: 6, marginTop: 10 },
  presetBtn:        { flex: 1, minWidth: 0 },
  presetBtnContent: { flexDirection: 'column', alignSelf: 'stretch', alignItems: 'center', gap: 1, paddingVertical: 5, paddingHorizontal: 2 },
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

  sectorList:   { gap: 10 },
  statsRow:     { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 6 },
  stat:         { flex: 1, alignItems: 'center', gap: 2 },

  bottomPad: { height: 24 },

  // ── War Room · Targets ─────────────────────────────────────────────────────
  // GEOMETRY ONLY. Every colour these rules used to carry — a cream briefing
  // card, three pastel stat pods with three hand-written dark twins, a mint
  // counter box and a lilac recon callout, ~30 literals in all — now comes from
  // a `Material` via `Well` / `Surface3D`, so the whole tab follows the theme
  // without a single `isDark` branch.
  targetDossierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  targetTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  verdictPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },

  targetStatGrid: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
    marginBottom: 4,
  },
  targetStatPod: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  targetStatEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  reconCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  // Heroes. GEOMETRY ONLY — every face, border and extrusion in this section
  // used to be a pair of literal palettes chosen by `isDark`: four stat pips,
  // three buff pods, three odds pods, the swap advisory, the dual-track well
  // and the empty bay hole, all hand-painted twice. They are `Well`s now, so
  // the theme is followed by construction and these rules only decide spacing.
  heroBuffGrid: { flexDirection: 'row', gap: 6, marginTop: 8, marginBottom: 4 },
  // Shared by the stat pips, the buff pods and the odds pods — three rows that
  // are read as the same kind of readout and were three different boxes.
  heroStatPip:     { paddingVertical: 6, paddingHorizontal: 4, alignItems: 'center', gap: 3 },
  heroStatEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  heroSwapAdvisor:    { padding: 10 },
  heroSwapAdvisorTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },

  heroDualTrack: { paddingVertical: 8, paddingHorizontal: 10, gap: 4 },

  heroOddsGrid: { flexDirection: 'row', gap: 6, marginTop: 8 },
});
