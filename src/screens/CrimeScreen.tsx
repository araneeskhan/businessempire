import { getPlayerLevel } from '../data/properties';
import React, { useState, memo } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { useScreenNow } from '../context/ClockContext';
import { useGameStore } from '../store/gameStore';
import { useFocusSection } from '../lib/navFocus';
import { OperationBoard, RiskBrief } from '../components/RiskDesk';
import { OperationsBrief } from '../components/EmpireOperations';
import { ActionCue } from '../components/ActionCue';
import { AdRescueButton } from '../components/AdRescueButton';
import {
  CRIME_CATALOG,
  TIER_LABEL,
  calcSuccessRate,
  TRAINING_CATALOG,
  CREW_CATALOG,
  CORRUPT_OFFICIALS,
  CRIME_ITEMS,
  CRAFTED_ITEMS,
  CONSUMABLES,
  calcBailCost,
  calcLawyerCost,
} from '../store/gameStore';
import type { CrimeTier, CrimeStatType } from '../data/crimes';
import type { CrewRole } from '../data/crewMembers';
import type { TrainStat } from '../data/crimeTraining';
import { CrimeResultModal, CrimeResult } from '../components/CrimeResultModal';
// No `EmojiIcon` here any more — every icon on this screen is either an
// `Icon3D` glyph or one of the icon-FONT wrappers in `theme/icons` (energy,
// stealth, success, error, info, history). The remaining `Icons.*` are
// deliberately left: they are vector, so they carry none of the aspect-ratio
// drift that makes bitmaps unusable in a compared row.
//
// ⚠️ THAT IS A PER-NAME FACT, NOT A PROPERTY OF `Icons`. `theme/icons.ts`
// builds the whole map from FontAwesome and then OVERRIDES ~70 names with
// `createImageGameIcon` bitmaps (money, clock, locked, star, crown, heat,
// trophy, the troop classes …). This comment used to assert the safety of
// "the remaining `Icons.*`" as a group, and it was already false when written:
// `Icons.money` was a bitmap being drawn at `size * 2.4` in a 10px box in the
// payout pod. Before adding an `Icons.X` here, check X against the override
// list at the bottom of `theme/icons.ts` — or just use `Icon3D`.
import { useToast, EmptyState } from '../components/ui';
import { fmt } from '../theme/tokens';
import { Icons } from '../theme/icons';
import { useSkinThemeName } from '../theme/skinTheme';
import {
  Header3D, Tabs3D, Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Surface3D, Modal3D,
  Icon3D, T3D, Value, ValueSm, Caption, Label,
  useInk, type MaterialName, type InkRole, type GlyphName,
} from '../components/ui3d';

const CRIME_MATERIAL: MaterialName = 'purple';
const INFAMY_MATERIAL: MaterialName = 'pink';

// ─── Colour maps (game data ships hex; the skin wants materials) ──────────────
const TIER_MATERIAL: Record<CrimeTier, MaterialName> = {
  petty: 'slate',
  street: 'gold',
  organized: 'red',
  elite: 'purple',
};
const ROLE_MATERIAL: Record<CrewRole, MaterialName> = {
  lookout: 'green',
  muscle: 'red',
  hacker: 'blue',
  wheelman: 'gold',
  fixer: 'purple',
  mastermind: 'orange',
};
const STAT_MATERIAL: Record<TrainStat, MaterialName> = {
  strength: 'red',
  iq: 'blue',
  agility: 'green',
  charisma: 'purple',
};
/**
 * Stats and roles as VECTOR glyphs.
 *
 * The four stat icons were PNGs (`icon_crew_strength.png` et al) piped through
 * `createImageGameIcon`, which fits a bitmap with `resizeMode: contain` — so
 * their rendered size came from each file's own aspect ratio, and they sit in a
 * ROW in the stat header being compared against each other. That is the exact
 * case CLAUDE.md says must be `Icon3D`.
 *
 * `bolt` for agility and `star` for mixed are reuses, not gaps: `theme/icons.ts`
 * has mapped agility→bolt since before this screen existed, and re-teaching the
 * player a second symbol for a stat they already recognise costs more than it
 * buys.
 */
const STAT_GLYPH: Record<TrainStat, GlyphName> = {
  strength: 'fist',
  iq:       'brain',
  agility:  'bolt',
  charisma: 'speech',
};
/** Crimes add `mixed` — a job that leans on no single stat. */
const CRIME_STAT_GLYPH: Record<CrimeStatType, GlyphName> = {
  ...STAT_GLYPH,
  mixed: 'star',
};
/**
 * The crew glyph says what someone DOES, which is the only thing that matters
 * when picking who to send on a job. Portrait emoji said what they looked like.
 */
const ROLE_GLYPH: Record<CrewRole, GlyphName> = {
  lookout:    'eye',
  muscle:     'fist',
  hacker:     'terminal',
  wheelman:   'wheel',
  fixer:      'key',
  mastermind: 'crown',
};
const ITEM_RARITY_MATERIAL: Record<string, MaterialName> = {
  common: 'slate',
  rare: 'blue',
  legendary: 'gold',
};
/**
 * Loot by RARITY, not by item.
 *
 * There are far more loot items than there are readable 20px silhouettes, and
 * an item's identity is already spelled out next to it. What the grid needs to
 * separate at a glance is what something is WORTH — so the glyph escalates with
 * the same rarity the slot material already carries, and the two reinforce
 * instead of competing.
 */
const ITEM_RARITY_GLYPH: Record<string, GlyphName> = {
  common:    'coins',
  rare:      'gem',
  legendary: 'crown',
};

// ─── formatters ──────────────────────────────────────────────────────────────
function fmtDur(min: number): string {
  if (min === 0) return 'Instant';
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60), m = min % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}
function fmtCountdown(ms: number): string {
  if (ms <= 0) return 'Ready';
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

// ─── Street Gear: one-time permanent illegal stat boosts ─────────────────────
const STREET_GEAR = [
  { id: 'brass_knuckles', cost: 5_000, stat: 'strength' as const, bonus: 2, emoji: '🥊', name: 'Brass Knuckles', tier: 'basic', desc: '+2 STR permanently' },
  { id: 'hacking_rig', cost: 8_000, stat: 'iq' as const, bonus: 2, emoji: '💻', name: 'Hacking Rig', tier: 'basic', desc: '+2 IQ permanently' },
  { id: 'parkour_gear', cost: 6_000, stat: 'agility' as const, bonus: 2, emoji: '🧤', name: 'Parkour Gear', tier: 'basic', desc: '+2 AGI permanently' },
  { id: 'silk_suit', cost: 7_500, stat: 'charisma' as const, bonus: 2, emoji: '🕴️', name: 'Silk Suit', tier: 'basic', desc: '+2 CHA permanently' },
  { id: 'steroid_cycle', cost: 30_000, stat: 'strength' as const, bonus: 5, emoji: '💉', name: 'Steroid Cycle', tier: 'enhanced', desc: '+5 STR — illegal pharma' },
  { id: 'neural_chip', cost: 50_000, stat: 'iq' as const, bonus: 5, emoji: '🧠', name: 'Neural Chip', tier: 'enhanced', desc: '+5 IQ — black market tech' },
  { id: 'exo_legs', cost: 40_000, stat: 'agility' as const, bonus: 5, emoji: '🦿', name: 'Exo-Legs', tier: 'enhanced', desc: '+5 AGI — stolen tech' },
  { id: 'voice_mod', cost: 35_000, stat: 'charisma' as const, bonus: 5, emoji: '🎭', name: 'Vocal Modifier', tier: 'enhanced', desc: '+5 CHA — voice synthesizer' },
  { id: 'military_exo', cost: 150_000, stat: 'strength' as const, bonus: 10, emoji: '🛡️', name: 'Military Exo-Suit', tier: 'elite', desc: '+10 STR — mil-grade contraband' },
  { id: 'quantum_brain', cost: 250_000, stat: 'iq' as const, bonus: 10, emoji: '⚡', name: 'Quantum Brain', tier: 'elite', desc: '+10 IQ — experimental implant' },
  { id: 'reflex_mods', cost: 200_000, stat: 'agility' as const, bonus: 10, emoji: '🤖', name: 'Reflex Mods', tier: 'elite', desc: '+10 AGI — cybernetic reflexes' },
  { id: 'charm_implant', cost: 175_000, stat: 'charisma' as const, bonus: 10, emoji: '💎', name: 'Charm Implant', tier: 'elite', desc: '+10 CHA — subliminal transmitter' },
] as const;

type GearTier = 'basic' | 'enhanced' | 'elite';
const GEAR_TIER_MATERIAL: Record<GearTier, MaterialName> = {
  basic: 'green',
  enhanced: 'indigo',
  elite: 'gold',
};

// ─── Infamy Perks: spend infamy for passive bonuses ───────────────────────────
const INFAMY_PERKS = [
  { id: 'street_rep', cost: 10, emoji: '🏚️', name: 'Street Rep', desc: '+15% payout on all crimes', type: 'payout' as const },
  { id: 'ghost_protocol', cost: 25, emoji: '👻', name: 'Ghost Protocol', desc: '−25% heat gained per crime', type: 'heat' as const },
  { id: 'underground_network', cost: 50, emoji: '🕸️', name: 'Underground Network', desc: 'Crew earns +30% per auto-run', type: 'crew' as const },
  { id: 'iron_will', cost: 75, emoji: '🧱', name: 'Iron Will', desc: 'Bust cooldown −40% shorter', type: 'bust' as const },
  { id: 'enforcer_rep', cost: 100, emoji: '⚔️', name: 'Enforcer Rep', desc: '+25% payout on all crimes (stacks)', type: 'payout' as const },
  { id: 'kingpin', cost: 200, emoji: '👑', name: 'Kingpin', desc: '+50% payout on all crimes (stacks)', type: 'payout' as const },
];
const PERK_TYPE_MATERIAL: Record<string, MaterialName> = {
  payout: 'gold',
  heat: 'green',
  crew: 'indigo',
  bust: 'blue',
};
/** A perk's glyph says what it BUYS you — more cash, less heat, better crew,
 *  a shorter lockup — which is the only axis these four differ on. */
const PERK_TYPE_GLYPH: Record<string, GlyphName> = {
  payout: 'money',
  heat:   'warning',
  crew:   'user',
  bust:   'locked',
};

// ─── sub-tabs ─────────────────────────────────────────────────────────────────
type SubTab = 'overview' | 'operations' | 'crimes' | 'training' | 'shop' | 'crew' | 'loot';

/** Which `NotifFocus` values name a tab on THIS screen. See useFocusSection. */
const CRIME_FOCUS = new Set<string>(['overview', 'operations', 'crimes', 'training', 'crew']);
const SUB_TABS = [
  { key: 'overview', label: 'Overview', glyph: 'trending' as const },
  { key: 'operations', label: 'Operations', glyph: 'spy' as const },
  { key: 'crimes',   label: 'Crimes',   glyph: 'crime'    as const },
  { key: 'training', label: 'Training', glyph: 'dumbbell' as const },
  { key: 'shop',     label: 'Shop',     glyph: 'store'    as const },
  { key: 'crew',     label: 'Crew',     glyph: 'user'     as const },
  { key: 'loot',     label: 'Loot',     glyph: 'gem'      as const },
];

const TIER_TABS = ['all', 'best', 'petty', 'street', 'organized', 'elite'] as const;
type TierFilter = (typeof TIER_TABS)[number];

const STAT_MILESTONES = [
  { stat: 'strength' as const, threshold: 5, label: 'Street Fighter', desc: '+15% payout on robbery & assault crimes' },
  { stat: 'strength' as const, threshold: 10, label: 'Iron Enforcer', desc: '+30% payout + intimidate witnesses always works' },
  { stat: 'iq' as const, threshold: 5, label: 'Script Kiddie', desc: '+15% payout on hacking & fraud crimes' },
  { stat: 'iq' as const, threshold: 10, label: 'Cyber Phantom', desc: '+30% payout + −20% bust cooldown timer' },
  { stat: 'agility' as const, threshold: 5, label: 'Ghost Runner', desc: '+10% escape success rate on all crimes' },
  { stat: 'agility' as const, threshold: 10, label: 'Shadow Step', desc: '+20% escape + no energy cost on failed crimes' },
  { stat: 'charisma' as const, threshold: 5, label: 'Silver Tongue', desc: 'Paying witnesses costs 20% less' },
  { stat: 'charisma' as const, threshold: 10, label: 'Master Manipulator', desc: '+25% payout on con/scam crimes + free witness pay once/day' },
];

const TIER_INTERVAL_MS: Record<string, number> = {
  petty: 5 * 60_000,
  street: 12 * 60_000,
  organized: 25 * 60_000,
  elite: 60 * 60_000,
};
const TIER_INTERVAL_LABEL: Record<string, string> = {
  petty: 'every 5 min',
  street: 'every 12 min',
  organized: 'every 25 min',
  elite: 'every 60 min',
};

// ─── Shared presentation ──────────────────────────────────────────────────────

/** A recessed KPI cell. */
function Cell({ value, label, ink = 'primary' }: { value: string; label: string; ink?: InkRole }) {
  return (
    <Well style={s.flex1} contentStyle={s.cell}>
      <ValueSm size={14} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</ValueSm>
      <Label size={9} align="center" numberOfLines={1}>{label}</Label>
    </Well>
  );
}

/** Small material-tinted status chip. */
function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

/** Lowest un-reached STAT_MILESTONES threshold for a stat, or null once both are cleared. */
function nextStatMilestone(stat: TrainStat, value: number): number | null {
  const remaining = STAT_MILESTONES
    .filter(m => m.stat === stat && value < m.threshold)
    .map(m => m.threshold)
    .sort((a, b) => a - b);
  return remaining[0] ?? null;
}

function getStatTheme(stat: TrainStat, isDark: boolean) {
  if (isDark) {
    switch (stat) {
      case 'strength':
        return {
          bg: 'rgba(239, 68, 68, 0.14)',
          border: 'rgba(239, 68, 68, 0.35)',
          bottomBorder: '#B91C1C',
          chipBg: 'rgba(239, 68, 68, 0.22)',
          ink: 'bad' as InkRole,
          title: 'STRENGTH',
        };
      case 'iq':
        return {
          bg: 'rgba(59, 130, 246, 0.14)',
          border: 'rgba(59, 130, 246, 0.35)',
          bottomBorder: '#1D4ED8',
          chipBg: 'rgba(59, 130, 246, 0.22)',
          ink: 'good' as InkRole,
          title: 'INTELLECT',
        };
      case 'agility':
        return {
          bg: 'rgba(34, 197, 94, 0.14)',
          border: 'rgba(34, 197, 94, 0.35)',
          bottomBorder: '#15803D',
          chipBg: 'rgba(34, 197, 94, 0.22)',
          ink: 'good' as InkRole,
          title: 'AGILITY',
        };
      case 'charisma':
        return {
          bg: 'rgba(168, 85, 247, 0.14)',
          border: 'rgba(168, 85, 247, 0.35)',
          bottomBorder: '#7E22CE',
          chipBg: 'rgba(168, 85, 247, 0.22)',
          ink: 'primary' as InkRole,
          title: 'CHARISMA',
        };
    }
  } else {
    switch (stat) {
      case 'strength':
        return {
          bg: '#FEF2F2',
          border: '#FECACA',
          bottomBorder: '#F87171',
          chipBg: 'rgba(239, 68, 68, 0.10)',
          ink: 'bad' as InkRole,
          title: 'STRENGTH',
        };
      case 'iq':
        return {
          bg: '#EFF6FF',
          border: '#BFDBFE',
          bottomBorder: '#60A5FA',
          chipBg: 'rgba(59, 130, 246, 0.10)',
          ink: 'good' as InkRole,
          title: 'INTELLECT',
        };
      case 'agility':
        return {
          bg: '#F0FDF4',
          border: '#BBF7D0',
          bottomBorder: '#4ADE80',
          chipBg: 'rgba(34, 197, 94, 0.10)',
          ink: 'good' as InkRole,
          title: 'AGILITY',
        };
      case 'charisma':
        return {
          bg: '#FAF5FF',
          border: '#E9D5FF',
          bottomBorder: '#C084FC',
          chipBg: 'rgba(168, 85, 247, 0.10)',
          ink: 'primary' as InkRole,
          title: 'CHARISMA',
        };
    }
  }
}

/**
 * A luxury 3D stat tile — icon medallion, current level counter, and progress
 * towards the next perk with glowing thematic background.
 */
function StatTile({ stat, value }: { stat: TrainStat; value: number }) {
  const isDark = useSkinThemeName() === 'dark';
  const material = STAT_MATERIAL[stat];
  const target = nextStatMilestone(stat, value);
  const pct = target ? Math.min(1, value / target) : 1;
  const theme = getStatTheme(stat, isDark);

  return (
    <View style={[s.statTileCard, { backgroundColor: theme.bg, borderColor: theme.border, borderBottomColor: theme.bottomBorder }]}>
      {/* Top Header Row with Medallion & Label */}
      <View style={s.statTileHeader}>
        <Slot3D
          size={38}
          material={material}
          icon={<Icon3D name={STAT_GLYPH[stat]} size={20} material={material} />}
        />
        <View style={s.shrink}>
          <Label size={8} ink={theme.ink} style={s.statTileEyebrow}>{theme.title}</Label>
          <View style={s.statTileLvlRow}>
            <Value size={18} ink="primary" style={s.statTileVal}>{value}</Value>
            <View style={s.statLvlBadge}>
              <T3D variant="label" size={7} ink="primary" stroke={0}>PTS</T3D>
            </View>
          </View>
        </View>
      </View>

      {/* Progress to Next Perk */}
      <View style={s.statTileProgressWrap}>
        <View style={s.rowBetween}>
          <Caption size={9} ink="muted" style={s.statProgressLabel}>Perk Progress</Caption>
          <Caption size={9} ink={target ? 'primary' : 'good'} style={{ fontWeight: '700' }}>
            {target ? `${value}/${target}` : 'MAX'}
          </Caption>
        </View>
        <Bar3D value={pct} material={material} height={8} style={s.statBar3D} />
      </View>

      {/* Bottom Perk Milestone Chip */}
      <View style={[s.statMilestoneChip, { backgroundColor: theme.chipBg }]}>
        <Icon3D name="star" size={10} material={material} flat />
        <Caption size={9} ink={target ? 'primary' : 'good'} numberOfLines={1} style={s.statMilestoneText}>
          {target ? `Next perk at ${target}` : 'All perks unlocked'}
        </Caption>
      </View>
    </View>
  );
}

/** Two-line label/value pair used inside a stat row. */
function StatCol({ label, value, ink = 'primary' }: { label: string; value: string; ink?: InkRole }) {
  return (
    <View style={s.statCol}>
      <Label size={9}>{label}</Label>
      <ValueSm size={13} ink={ink}>{value}</ValueSm>
    </View>
  );
}

function EnergyRow({ crimeEnergy, crimeMaxEnergy }: { crimeEnergy: number; crimeMaxEnergy: number }) {
  const isDark = useSkinThemeName() === 'dark';
  const isFull = crimeEnergy >= crimeMaxEnergy;
  const pct = Math.min(1, crimeEnergy / Math.max(1, crimeMaxEnergy));

  return (
    <View style={[
      s.energyCoreBox,
      isDark
        ? { backgroundColor: 'rgba(234, 179, 8, 0.12)', borderColor: 'rgba(234, 179, 8, 0.35)', borderBottomColor: '#A16207' }
        : { backgroundColor: '#FFFDF9', borderColor: '#FDE047', borderBottomColor: '#EAB308' }
    ]}>
      <Slot3D size={42} material="gold" icon={<Icons.energy size={22} color="#FFFFFF" />} />
      <View style={s.shrink}>
        <View style={s.rowBetween}>
          <View style={s.energyTitleRow}>
            <Label size={9} ink="primary" style={s.energyLabel}>ENERGY RESERVE</Label>
            {isFull && <Chip label="FULL" material="gold" />}
          </View>
          <View style={s.energyValueRow}>
            <ValueSm size={14} ink={crimeEnergy > 0 ? 'warn' : 'bad'}>
              {crimeEnergy}
            </ValueSm>
            <Caption size={11} ink="muted">/{crimeMaxEnergy}</Caption>
          </View>
        </View>
        <Bar3D value={pct} material="gold" height={12} style={s.mt4} />
      </View>
    </View>
  );
}

/** Effective stats including temporary consumable boosts */
function useBoostedStats() {
  const crimeStats      = useGameStore(s => s.crimeStats);
  const statBoostExpiry = useGameStore(s => s.statBoostExpiry);
  const statBoostAmount = useGameStore(s => s.statBoostAmount);
  const now = Date.now();
  return {
    strength: crimeStats.strength + (statBoostExpiry.strength > now ? statBoostAmount.strength : 0),
    iq: crimeStats.iq + (statBoostExpiry.iq > now ? statBoostAmount.iq : 0),
    agility: crimeStats.agility + (statBoostExpiry.agility > now ? statBoostAmount.agility : 0),
    charisma: crimeStats.charisma + (statBoostExpiry.charisma > now ? statBoostAmount.charisma : 0),
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// BUST CARD — premium in-custody UI with crime-scaled bail/lawyer costs
// ═══════════════════════════════════════════════════════════════════════════════
interface BustCardProps {
  bustUntil: number;
  bustedCrimeDef: import('../data/crimes').CrimeDef | null;
  bailCost: number;
  lawyerCost: number;
  hasJudge: boolean;
  wantedLevel: number;
  onBail: () => void;
  onLawyer: () => void;
}

const BustCard = memo(function BustCard({
  bustUntil, bustedCrimeDef, bailCost, lawyerCost, hasJudge, wantedLevel, onBail, onLawyer,
}: BustCardProps) {
  const canBail = useGameStore(s => (typeof s.money === 'number' ? s.money : s.money.toNumber()) >= bailCost);
  const canLawyer = useGameStore(s => (typeof s.money === 'number' ? s.money : s.money.toNumber()) >= lawyerCost);
  const now = useScreenNow();
  const remaining = Math.max(0, bustUntil - now);
  if (remaining <= 0) return null;

  const remMins = Math.floor(remaining / 60_000);
  const remSecs = Math.floor((remaining % 60_000) / 1000);
  const tier = bustedCrimeDef?.tier ?? 'petty';

  const SEVERITY_LABEL = {
    petty: 'Minor Offence', street: 'Street Crime', organized: 'Serious Crime', elite: 'Federal Charges',
  } as const;

  return (
    <Panel padding={14} headerTone="red" title="In Custody"
      titleIcon={<Icon3D name="locked" size={19} material="red" flat />} elevation="lg">
      <View style={s.rowBetween}>
        <View style={s.shrink}>
          <ValueSm size={15} ink="bad">{SEVERITY_LABEL[tier]}</ValueSm>
          {!!bustedCrimeDef && <Caption size={12}>Arrested for: {bustedCrimeDef.name}</Caption>}
        </View>
        <Well contentStyle={s.timerWell}>
          <T3D variant="value" size={16} ink={remaining < 60_000 ? 'bad' : 'primary'}>
            {remMins}:{String(remSecs).padStart(2, '0')}
          </T3D>
          <Label size={8}>LEFT</Label>
        </Well>
      </View>

      <View style={s.tileRow}>
        <Cell value={TIER_LABEL[tier].toUpperCase()} label="Crime Tier" ink="bad" />
        <Cell value={`LVL ${wantedLevel}`} label="Wanted" ink={wantedLevel >= 4 ? 'bad' : wantedLevel >= 2 ? 'warn' : 'muted'} />
        {hasJudge && <Cell value="BRIBED" label="Judge" ink="good" />}
      </View>

      {/* Bail carries `money`, not a padlock: the padlock is the STATE the
          player is in, and putting it on the button that gets them OUT of it
          reads as "locked". */}
      <View style={s.actionRow}>
        <Btn3D
          label="Post Bail" sublabel={fmt(bailCost)} material="gold" size="lg" block
          icon={<Icon3D name="money" size={18} material="paper" flat />}
          muted={!canBail} haptic="success" style={s.flex1}
          onPress={onBail}
        />
        <Btn3D
          label="Hire Lawyer" sublabel={fmt(lawyerCost)} material="blue" size="lg" block
          icon={<Icon3D name="legal" size={18} material="paper" flat />}
          muted={!canLawyer} haptic="success" style={s.flex1}
          onPress={onLawyer}
        />
      </View>
      <Caption size={11} align="center" style={s.mt8}>Or wait it out — timer expires automatically</Caption>
    </Panel>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// OVERVIEW
// ═══════════════════════════════════════════════════════════════════════════════
const GoDarkButton = memo(function GoDarkButton({ heat }: { heat: number }) {
  const goDarkCost = Math.max(500_000, Math.floor(heat * 80_000));
  const canAfford = useGameStore(s => {
    const m = typeof s.money === 'number' ? s.money : (s.money as any).toNumber?.() ?? 0;
    return m >= goDarkCost;
  });
  const goDark = useGameStore(s => s.goDark);
  const toast = useToast();

  return (
    <Btn3D
      icon={<Icon3D name="mask" size={18} material={canAfford ? 'red' : 'slate'} flat />}
      label="Go Dark"
      sublabel={fmt(goDarkCost)}
      material="red" size="md" fullWidth muted={!canAfford} haptic="success"
      style={s.mt10}
      onPress={() => {
        if (!canAfford) {
          toast.show({ variant: 'error', title: 'Not enough cash', subtitle: `Need ${fmt(goDarkCost)} to go dark` });
          return;
        }
        goDark();
        toast.show({ variant: 'success', title: 'You went dark', subtitle: 'Heat dropped, wanted level reduced' });
      }}
    />
  );
});

const WitnessBanner = memo(function WitnessBanner({ crimeStats }: { crimeStats: { charisma: number; strength: number } }) {
  const witnessWindow = useGameStore(s => s.witnessWindow);
  const witnessCount = useGameStore(s => s.witnessCount);
  const witnessPayout = useGameStore(s => s.witnessPayout);
  const lastFreeWitnessPay = useGameStore(s => s.lastFreeWitnessPay);
  const dealWithWitness = useGameStore(s => s.dealWithWitness);
  const now = useScreenNow(1000);
  const toast = useToast();

  if (witnessWindow <= now || witnessCount <= 0) return null;

  const silverTongueMult = crimeStats.charisma >= 5 ? 0.8 : 1;
  const freeWitnessPayReady = crimeStats.charisma >= 10 && (now - lastFreeWitnessPay >= 24 * 3_600_000);
  const payPerWitness = Math.max(100_000, Math.floor(witnessPayout * 0.5 * silverTongueMult));
  const intimidatePerWitness = Math.max(25_000, Math.floor(witnessPayout * 0.15 * silverTongueMult));
  const witnessPayCost = freeWitnessPayReady ? 0 : witnessCount * payPerWitness;
  const witnessIntimidateCost = witnessCount * intimidatePerWitness;

  return (
    <Panel padding={12} headerTone="gold" title={`${witnessCount} Witness${witnessCount > 1 ? 'es' : ''} Spotted`}
      titleIcon={<Icon3D name="eye" size={19} material="gold" flat />}>
      <Caption size={12}>
        Pay off (guaranteed) · Intimidate (risky, needs STR 8) · Ignore (no cost beyond a small wanted bump)
      </Caption>
      <Caption size={11} ink="warn" style={s.mt4}>
        Window closes in {Math.ceil(Math.max(0, witnessWindow - now) / 60000)}m
      </Caption>
      <View style={s.actionRow}>
        <Btn3D label="Pay" sublabel={freeWitnessPayReady ? 'FREE' : fmt(witnessPayCost)} material="blue" size="sm" style={s.flex1}
          onPress={() => {
            const money = useGameStore.getState().money.toNumber();
            if (!freeWitnessPayReady && money < witnessPayCost) {
              toast.show({ variant: 'error', title: 'Cannot pay', subtitle: `Need ${fmt(witnessPayCost)}` });
              return;
            }
            dealWithWitness('pay');
            toast.show(freeWitnessPayReady
              ? { variant: 'success', title: 'Witnesses paid off — free', subtitle: 'Master Manipulator perk used' }
              : { variant: 'success', title: 'Witnesses paid off', subtitle: 'They saw nothing — cost you' });
          }}
        />
        <Btn3D label="Intimidate" sublabel={fmt(witnessIntimidateCost)} material="orange" size="sm" style={s.flex1}
          onPress={() => {
            const money = useGameStore.getState().money.toNumber();
            if (money < witnessIntimidateCost) {
              toast.show({ variant: 'error', title: 'Not enough money', subtitle: `Need ${fmt(witnessIntimidateCost)} to pull this off` });
              return;
            }
            const strongEnough = crimeStats.strength >= 8;
            dealWithWitness('intimidate');
            toast.show(
              strongEnough
                ? { variant: 'success', title: 'Intimidation worked', subtitle: `Paid ${fmt(witnessIntimidateCost)} — they're silent` }
                : { variant: 'error', title: 'Intimidation failed', subtitle: `Lost ${fmt(witnessIntimidateCost)} — they ran and talked` }
            );
          }}
        />
        <Btn3D label="Ignore" material="slate" size="sm"
          onPress={() => {
            dealWithWitness('ignore');
            toast.show({ variant: 'warning', title: 'Witnesses talked', subtitle: 'Wanted level and reputation hit — costs you later, not now' });
          }}
        />
      </View>
    </Panel>
  );
});

const TrainingInProgressPanel = memo(function TrainingInProgressPanel({ activeTraining }: { activeTraining: any }) {
  const now = useScreenNow(1000);
  const checkCrimeTraining = useGameStore(s => s.checkCrimeTraining);
  const course = TRAINING_CATALOG.find(c => c.id === activeTraining.courseId);
  const rem = activeTraining.completesAt - now;
  const total = course ? course.durationMin * 60_000 : 1;
  const isReady = rem <= 0;

  return (
    <>
      <T3D variant="heading" size={15} style={s.sectionHead}>Training In Progress</T3D>
      <Panel padding={12} headerTone={isReady ? 'green' : CRIME_MATERIAL}>
        <View style={s.row}>
          <Slot3D size={44} material={isReady ? 'green' : CRIME_MATERIAL}
            icon={<Icon3D name={course ? STAT_GLYPH[course.stat] : 'dumbbell'} size={21}
              material={isReady ? 'green' : CRIME_MATERIAL} />} />
          <View style={s.shrink}>
            <ValueSm size={14}>{course?.name}</ValueSm>
            <Caption size={12} ink={isReady ? 'good' : 'muted'}>
              {rem > 0 ? `${fmtCountdown(rem)} remaining` : 'Complete'}
            </Caption>
          </View>
        </View>
        <Bar3D value={Math.min(1, 1 - Math.max(0, rem) / total)} material={isReady ? 'green' : CRIME_MATERIAL} height={12} style={s.mt8} />
        {isReady && (
          <Btn3D label="Collect Training Bonus" material="green" size="md" fullWidth haptic="success" style={s.mt10}
            onPress={() => checkCrimeTraining()}
          />
        )}
      </Panel>
    </>
  );
});

const OverviewTab = memo(function OverviewTab({ onDrawer }: { onDrawer: () => void }) {
  const crimeStats         = useGameStore(s => s.crimeStats);
  const crimeEnergy        = useGameStore(s => s.crimeEnergy);
  const crimeMaxEnergy     = useGameStore(s => s.crimeMaxEnergy);
  const dirtyMoney         = useGameStore(s => s.dirtyMoney);
  const wantedLevel        = useGameStore(s => s.wantedLevel);
  const infamy             = useGameStore(s => s.infamy);
  const bustUntil          = useGameStore(s => s.bustUntil);
  const lastBustedCrimeId  = useGameStore(s => s.lastBustedCrimeId);
  const activeTraining     = useGameStore(s => s.activeTraining);
  const bribedOfficials    = useGameStore(s => s.bribedOfficials);
  const crimeTimeline      = useGameStore(s => s.crimeTimeline);
  const launderMoney       = useGameStore(s => s.launderMoney);
  const hiredCrew          = useGameStore(s => s.hiredCrew);
  const assignedCrew       = useGameStore(s => s.assignedCrew);
  const heat               = useGameStore(s => s.heat);
  const postBail            = useGameStore(s => s.postBail);
  const lawyerUp            = useGameStore(s => s.lawyerUp);
  const toast = useToast();
  const heatInk: InkRole = heat > 70 ? 'bad' : heat > 40 ? 'warn' : 'good';

  const hasJudge = bribedOfficials.includes('judge');
  const bailCost = calcBailCost(lastBustedCrimeId, wantedLevel, hasJudge);
  const lawyerCost = calcLawyerCost(lastBustedCrimeId, wantedLevel, hasJudge);
  const bustedCrimeDef = CRIME_CATALOG.find(c => c.id === lastBustedCrimeId) ?? null;

  const deployedCrew = hiredCrew
    .filter(id => (assignedCrew ?? {})[id])
    .map(id => ({
      id,
      member: CREW_CATALOG.find(c => c.id === id)!,
      crimeDef: CRIME_CATALOG.find(c => c.id === (assignedCrew ?? {})[id])!,
    }))
    .filter(d => d.member && d.crimeDef);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {bustUntil > 0 && (
        <BustCard
          bustUntil={bustUntil}
          bustedCrimeDef={bustedCrimeDef}
          bailCost={bailCost}
          lawyerCost={lawyerCost}
          hasJudge={hasJudge}
          wantedLevel={wantedLevel}
          onBail={() => {
            const ok = postBail();
            if (ok) toast.show({ variant: 'success', title: 'Bail Posted', subtitle: 'Sentence cut in half' });
            else toast.show({ variant: 'error', title: 'Insufficient Funds', subtitle: `You need ${fmt(bailCost)}` });
          }}
          onLawyer={() => {
            const ok = lawyerUp();
            if (ok) toast.show({ variant: 'success', title: 'Charges Dropped', subtitle: 'Your lawyer got you out' });
            else toast.show({ variant: 'error', title: 'Insufficient Funds', subtitle: `You need ${fmt(lawyerCost)}` });
          }}
        />
      )}

      <WitnessBanner crimeStats={crimeStats} />

      {/* KPI row */}
      <View style={s.tileRow}>
        <Cell value={`${heat.toFixed(0)}%`} label="Heat" ink={heatInk} />
        <Cell value={`${Math.ceil(wantedLevel)}/5`} label="Wanted" ink="bad" />
        <Cell value={String(infamy)} label="Infamy" ink="primary" />
      </View>

      {heat > 10 && (
        <Panel padding={12} headerTone="red" title="Go Dark" titleIcon={<Icons.stealth size={18} color="#FFFFFF" />}>
          <Caption size={12}>Vanish for a while: −30 heat, −1 wanted level.</Caption>
          <GoDarkButton heat={heat} />
          {/* Going dark costs cash and takes 30 heat off; this takes ALL of it
              and costs none. Both are shortcuts past a number that decays on
              its own — neither is the only way down. */}
          <AdRescueButton
            boost="heatWipe"
            material="purple"
            label="Bribe your informant — wipe all heat"
            sublabel="Heat straight to 0%"
            successTitle="Heat wiped"
            successSubtitle="Your informant buried the file. You are off the board."
          />
        </Panel>
      )}

      <Panel padding={12} headerTone="gold" title="Energy" titleIcon={<Icons.energy size={18} color="#FFFFFF" />}>
        {/* ⚠️ The count rides ON the bar, not beside the caption.
            A 58-character sentence and "10 / 10" sharing one `space-between`
            row at 360dp leaves the number ~33px: it wrapped after the slash,
            and pinning it with flexShrink only turned the wrap into "10 …".
            `Bar3D` already draws an outlined centre label — that is the slot
            for the exact figure, and it puts the number on the thing it
            describes instead of at the far end of a line of prose. */}
        <Caption size={12}>Refills on its own — a full tank takes about an hour</Caption>
        <Bar3D
          value={crimeEnergy / crimeMaxEnergy}
          material="gold"
          height={18}
          label={`${crimeEnergy} / ${crimeMaxEnergy}`}
          style={s.mt8}
        />
        <AdRescueButton
          boost="energy"
          material="gold"
          label="Refill the tank now"
          sublabel={`Back to ${crimeMaxEnergy} / ${crimeMaxEnergy}`}
          canRun={crimeEnergy < crimeMaxEnergy}
          blockedLabel="Tank is already full"
          successTitle="Energy restored"
          successSubtitle="Full tank. Go and use it."
        />
      </Panel>

      <T3D variant="heading" size={15} style={s.sectionHead}>Operative Stats</T3D>
      <View style={s.tileGrid}>
        {(['strength', 'iq', 'agility', 'charisma'] as const).map(st => (
          <StatTile key={st} stat={st} value={crimeStats[st]} />
        ))}
      </View>

      <View style={s.sectionRow}>
        <T3D variant="heading" size={15}>Operative Perks</T3D>
        <Chip
          label={`${STAT_MILESTONES.filter(m => crimeStats[m.stat] >= m.threshold).length} / ${STAT_MILESTONES.length} UNLOCKED`}
          material={STAT_MILESTONES.some(m => crimeStats[m.stat] >= m.threshold) ? 'gold' : 'slate'}
        />
      </View>

      <View style={s.perkList}>
        {STAT_MILESTONES.map((m, i) => {
          const isDark = useSkinThemeName() === 'dark';
          const current = crimeStats[m.stat] ?? 0;
          const unlocked = current >= m.threshold;
          const material = STAT_MATERIAL[m.stat];
          const theme = getStatTheme(m.stat, isDark);
          const ptsLeft = Math.max(0, m.threshold - current);
          const progressPct = Math.min(1, current / m.threshold);

          return (
            <View
              key={i}
              style={[
                s.perkCard,
                unlocked
                  ? { backgroundColor: theme.bg, borderColor: theme.border, borderBottomColor: theme.bottomBorder }
                  : isDark
                    ? { backgroundColor: 'rgba(255, 255, 255, 0.05)', borderColor: 'rgba(255, 255, 255, 0.12)', borderBottomColor: '#1E293B' }
                    : s.perkCardLocked
              ]}
            >
              <View style={s.perkMainRow}>
                {/* `slate`, not `dim` — a milestone you are training toward is
                    not a dead control, and a `dim` glyph inside a `dim` slot has
                    so little tonal separation that the mark disappears into its
                    own container. The threshold chip and the progress bar below
                    already say it is not yours yet. */}
                <Slot3D
                  size={42}
                  material={unlocked ? material : 'slate'}
                  icon={
                    <Icon3D
                      name={STAT_GLYPH[m.stat]}
                      size={20}
                      material={unlocked ? material : 'slate'}
                    />
                  }
                />
                <View style={s.shrink}>
                  <View style={s.perkTitleRow}>
                    <ValueSm size={14} ink={unlocked ? 'primary' : 'muted'}>
                      {m.label}
                    </ValueSm>
                    {unlocked && (
                      <View style={[s.activePerkBadge, isDark && { backgroundColor: 'rgba(34, 197, 94, 0.20)', borderColor: '#22C55E' }]}>
                        <Icon3D name="star" size={9} material="gold" flat />
                        <T3D variant="label" size={7} ink="good" stroke={0}>ACTIVE</T3D>
                      </View>
                    )}
                  </View>
                  <Caption size={11} ink={unlocked ? 'primary' : 'muted'} style={s.mt2}>
                    {m.desc}
                  </Caption>
                </View>

                {unlocked ? (
                  <Chip label="UNLOCKED" material={material} />
                ) : (
                  <View style={s.perkReqBox}>
                    <Chip label={`${m.stat.slice(0, 3).toUpperCase()} ${m.threshold}`} material="dim" />
                    <Caption size={9} ink="muted" align="center" style={s.mt2}>
                      Need +{ptsLeft}
                    </Caption>
                  </View>
                )}
              </View>

              {!unlocked && (
                <View style={s.perkProgressBarWrap}>
                  <Bar3D value={progressPct} material={material} height={5} />
                </View>
              )}
            </View>
          );
        })}
      </View>

      {dirtyMoney > 0 && (
        <>
          <T3D variant="heading" size={15} style={s.sectionHead}>Dirty Money</T3D>
          <Panel padding={12} headerTone="red" title="Dirty Money"
            titleIcon={<Icon3D name="money" size={19} material="red" flat />}>
            <View style={s.rowBetween}>
              <T3D variant="hero" size={22} ink="bad">{fmt(dirtyMoney)}</T3D>
              <Chip label="20% Launder Fee" material="red" />
            </View>
            <View style={s.actionRow}>
              <Btn3D label={`Launder 50% (${fmt(Math.floor((dirtyMoney / 2) * 0.8))})`} material="blue" size="sm" style={s.flex1}
                onPress={() => launderMoney(Math.floor(dirtyMoney / 2))}
              />
              <Btn3D label={`Launder All (${fmt(Math.floor(dirtyMoney * 0.8))})`} material="red" size="sm" style={s.flex1}
                onPress={() => launderMoney(dirtyMoney)}
              />
            </View>
          </Panel>
        </>
      )}

      {activeTraining && <TrainingInProgressPanel activeTraining={activeTraining} />}

      {bribedOfficials.length > 0 && (
        <>
          <T3D variant="heading" size={15} style={s.sectionHead}>On Payroll</T3D>
          <Panel flush>
            {bribedOfficials.map((id, idx) => {
              const off = CORRUPT_OFFICIALS.find(o => o.id === id);
              if (!off) return null;
              return (
                <Panel.Row key={id} first={idx === 0}>
                  <View style={s.row}>
                    {/* Officials are all one thing — someone on the payroll.
                        Their identity is the name and the title beside it. */}
                    <Slot3D
                      size={40}
                      material="green"
                      image={off.image}
                      icon={<Icon3D name="legal" size={19} material="green" />}
                    />
                    <View style={s.shrink}>
                      <ValueSm size={13}>{off.name}</ValueSm>
                      <Caption size={11} ink="good">{off.benefit}</Caption>
                    </View>
                    <Chip label="ACTIVE" material="green" />
                  </View>
                </Panel.Row>
              );
            })}
          </Panel>
        </>
      )}

      {crimeTimeline.length > 0 && (
        <>
          <View style={s.sectionRow}>
            <T3D variant="heading" size={15} containerStyle={s.shrink}>Recent Ops</T3D>
            <Pressable onPress={onDrawer} hitSlop={8} accessibilityRole="button" accessibilityLabel="See all crime history">
              <Caption size={11} ink="primary">See all →</Caption>
            </Pressable>
          </View>
          <Panel flush>
            {crimeTimeline.slice(0, 6).map((entry, i) => {
              const def = CRIME_CATALOG.find(c => c.id === entry.crimeId);
              const material = def ? TIER_MATERIAL[def.tier] : 'slate';
              return (
                <Panel.Row key={i} first={i === 0}>
                  <View style={s.row}>
                    <Slot3D size={36} material={entry.success ? 'green' : 'red'}
                      icon={entry.success ? <Icons.success size={16} color="#FFFFFF" /> : <Icons.error size={16} color="#FFFFFF" />} />
                    <View style={s.shrink}>
                      <ValueSm size={13} numberOfLines={1}>{def?.name ?? entry.crimeId}</ValueSm>
                      <View style={s.titleRow}>
                        {!!def && <Chip label={TIER_LABEL[def.tier]} material={material} />}
                        <Caption size={10}>{fmtCountdown(Date.now() - entry.t)} ago</Caption>
                      </View>
                    </View>
                    <ValueSm size={13} ink={entry.success ? 'good' : 'bad'}>
                      {entry.success ? `+${fmt(entry.payout)}` : entry.failCost ? `-${fmt(entry.failCost)}` : 'FAILED'}
                    </ValueSm>
                  </View>
                </Panel.Row>
              );
            })}
          </Panel>
        </>
      )}

      {deployedCrew.length > 0 && (
        <>
          <T3D variant="heading" size={15} style={s.sectionHead}>Auto-Running</T3D>
          <Panel flush>
            {deployedCrew.map(({ id, member, crimeDef }, i) => (
              <DeployedCrewRow key={id} id={id} member={member} crimeDef={crimeDef} first={i === 0} />
            ))}
          </Panel>
        </>
      )}

      <Btn3D label="Crime History" material="steel" size="md" fullWidth style={s.mt10} onPress={onDrawer} />
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

const DeployedCrewRow = memo(function DeployedCrewRow({
  id,
  member,
  crimeDef,
  first,
}: {
  id: string;
  member: (typeof CREW_CATALOG)[number];
  crimeDef: (typeof CRIME_CATALOG)[number];
  first: boolean;
}) {
  const crewLastRun = useGameStore(s => s.crewLastRun);
  const now = useScreenNow(1000);
  const intervalMs = TIER_INTERVAL_MS[crimeDef.tier] ?? 5 * 60_000;
  const lastRun = (crewLastRun ?? {})[id] || now;
  const remaining = lastRun + intervalMs - now;
  const pct = Math.max(0, Math.min(1, 1 - remaining / intervalMs));

  return (
    <Panel.Row first={first}>
      <View style={s.row}>
        <Slot3D size={36} material={ROLE_MATERIAL[member.role]}
          icon={<Icon3D name={ROLE_GLYPH[member.role]} size={17} material={ROLE_MATERIAL[member.role]} />} />
        <View style={s.shrink}>
          <ValueSm size={13}>{member.name} — {crimeDef.name}</ValueSm>
          <Bar3D value={pct} material={CRIME_MATERIAL} height={8} style={s.mt4}
            label={remaining <= 0 ? 'Running now' : fmtCountdown(remaining)} />
        </View>
      </View>
    </Panel.Row>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// CRIMES
// ═══════════════════════════════════════════════════════════════════════════════
const CrimesTab = memo(function CrimesTab() {
  const crimeEnergy      = useGameStore(s => s.crimeEnergy);
  const crimeMaxEnergy   = useGameStore(s => s.crimeMaxEnergy);
  const bustUntil        = useGameStore(s => s.bustUntil);
  const crimeProficiency = useGameStore(s => s.crimeProficiency);
  const policeIntel      = useGameStore(s => s.policeIntel);
  const wantedLevel      = useGameStore(s => s.wantedLevel);
  const attemptCrime     = useGameStore(s => s.attemptCrime);
  const hiredCrew        = useGameStore(s => s.hiredCrew);
  const plannedOperation = useGameStore(s => s.plannedOperation);
  const availableCrew = hiredCrew.filter(id => !plannedOperation?.crew.includes(id));
  const xp = useGameStore(s => s.xp);
  const playerLevel = getPlayerLevel(xp);
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [crimeResult, setCrimeResult] = useState<CrimeResult | null>(null);
  const toast = useToast();
  const boosted = useBoostedStats();
  const isBusted = bustUntil > Date.now();
  const isDark = useSkinThemeName() === 'dark';

  function attempt(crimeId: string) {
    const curNow = Date.now();
    if (bustUntil > curNow) {
      toast.show({ variant: 'error', title: "You're in custody", subtitle: `Release in ${fmtCountdown(bustUntil - curNow)}` });
      return;
    }
    // Your whole crew backs you up on every job you personally run — you're
    // already paying their weekly salary, so there's no separate "deploy" step.
    const r = attemptCrime(crimeId, availableCrew);
    if (r.outcome !== 'blocked') setCrimeResult({ crimeId, ...r });
  }

  /** Mirrors attemptCrime's own crew-bonus math so the preview rate matches reality. */
  function crewBonusFor(tier: string): number {
    return availableCrew.reduce((acc, crewId) => {
      const cm = CREW_CATALOG.find(c => c.id === crewId);
      if (!cm) return acc;
      const isSpecial = cm.specialTiers.includes(tier as any);
      return acc + cm.successBonus * (isSpecial ? 2 : 1);
    }, 0);
  }

  const filtered = tierFilter === 'best'
    ? CRIME_CATALOG.filter(c => !isBusted && playerLevel >= c.minPlayerLevel && crimeEnergy >= c.energyCost
        && boosted.strength >= c.minStrength && boosted.iq >= c.minIQ
        && boosted.agility >= c.minAgility && boosted.charisma >= c.minCharisma)
      .sort((a, b) => {
        const score = (c: typeof CRIME_CATALOG[number]) =>
          calcSuccessRate(c, boosted, Math.min((crimeProficiency[c.id] ?? 0) / 20, 1),
            policeIntel[c.id] ?? 0, wantedLevel, crewBonusFor(c.tier))
          * (c.cashMin + c.cashMax) / 2 / Math.max(1, c.energyCost);
        return score(b) - score(a);
      })
    : CRIME_CATALOG.filter(c => tierFilter === 'all' || c.tier === tierFilter);

  return (
    <View style={s.flex1}>
      <CrimeResultModal result={crimeResult} onDismiss={() => setCrimeResult(null)} />

      <View style={s.stickyHeader}>
        <EnergyRow crimeEnergy={crimeEnergy} crimeMaxEnergy={crimeMaxEnergy} />
        <Tabs3D
          tabs={TIER_TABS.map(t => ({ key: t, label: t === 'all' ? 'All'
            : t === 'best' ? 'Best Fit' : TIER_LABEL[t] }))}
          active={tierFilter}
          onChange={k => setTierFilter(k as TierFilter)}
          material={tierFilter === 'all' ? CRIME_MATERIAL
            : tierFilter === 'best' ? 'green' : TIER_MATERIAL[tierFilter]}
          scrollable
          style={s.mt10}
        />
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {tierFilter === 'best' && (
          <Well contentStyle={{ padding: 12 }}>
            <Label size={9}>JOB BOARD</Label>
            <ValueSm size={13}>Expected payout per energy</ValueSm>
            <Caption size={11}>Available jobs only. Success estimates include your skills, crew and current police attention.</Caption>
          </Well>
        )}
        {tierFilter === 'best' && filtered.length === 0 && (
          <Panel padding={14}>
            <Caption size={12} align="center">
              {isBusted ? 'Jobs resume after release. Return to Overview to post bail or wait it out.'
                : 'No job is available right now. Recover energy or train to unlock more options.'}
            </Caption>
          </Panel>
        )}
        {filtered.map(crime => {
          const levelLocked = playerLevel < crime.minPlayerLevel;
          const material = TIER_MATERIAL[crime.tier];

          if (levelLocked) {
            /**
             * ⚠️ A LOCKED CRIME IS A GOAL, NOT A DEAD CONTROL.
             *
             * This card stacked FOUR dimming mechanisms on the same content:
             * `s.dim` (0.55 opacity) on the Panel, `material="dim"` on the slot,
             * `dim` AGAIN on the glyph inside that dim slot — whose outline then
             * almost traces the container's own — and `locked`, which paints
             * Slot3D's 62%-black scrim plus a padlock straight over
             * `crime.image`. The art was under a scrim under a padlock at 55%
             * opacity, i.e. invisible, and `skin.ts` defines `dim` as "locked /
             * unaffordable", so the whole row read as BROKEN rather than as
             * something you are working toward.
             *
             * Same defect the hero roster, the avatar picker, the Daily Bonus
             * calendar, the season ladder and the fleet card all carried, and the
             * same fix: keep the TIER material, show the art, and let the words
             * carry the requirement. The padlock is redundant three times over —
             * the level chip, the "Unlocks in" row and the missing Execute button
             * all say it already.
             */
            const levelsToGo = crime.minPlayerLevel - playerLevel;
            return (
              <Panel key={crime.id} padding={14} headerTone={material}>
                <View style={s.row}>
                  <Slot3D
                    size={44}
                    material={material}
                    image={crime.image}
                    icon={<Icon3D name={CRIME_STAT_GLYPH[crime.primaryStat]} size={21} material={material} />}
                  />
                  <View style={s.shrink}>
                    <Value size={15} numberOfLines={1} containerStyle={s.shrink}>{crime.name}</Value>
                    <View style={s.titleRow}>
                      <Chip label={TIER_LABEL[crime.tier]} material={material} />
                      <Chip label={`LEVEL ${crime.minPlayerLevel}`} material="dim" />
                    </View>
                  </View>
                </View>

                {/* The card used to print the crime's NAME and nothing else — not
                    what the job is, not what it pays. A locked row that states
                    only its own gate gives the player no reason to want it. Same
                    call the War Room makes for an espionage rung it cannot yet
                    afford: show the goal WITH the number it takes, because hiding
                    the figure hides the goal. */}
                <Caption size={12} style={s.mt8}>{crime.description}</Caption>

                <View style={[s.rowBetween, s.mt8]}>
                  <Label size={9}>Est. Payout</Label>
                  <ValueSm size={12} ink="money">{`${fmt(crime.cashMin)}–${fmt(crime.cashMax)}`}</ValueSm>
                </View>
                <View style={s.rowBetween}>
                  <Label size={9}>Unlocks In</Label>
                  <ValueSm size={12} ink="warn">
                    {`${levelsToGo} level${levelsToGo === 1 ? '' : 's'}`}
                  </ValueSm>
                </View>
              </Panel>
            );
          }

          const rate = calcSuccessRate(crime, boosted, Math.min((crimeProficiency[crime.id] ?? 0) / 20, 1), policeIntel[crime.id] ?? 0, wantedLevel, crewBonusFor(crime.tier));
          const ratePct = rate * 100;
          const canEnergy = crimeEnergy >= crime.energyCost;
          const meetsStats = boosted.strength >= crime.minStrength && boosted.iq >= crime.minIQ
            && boosted.agility >= crime.minAgility && boosted.charisma >= crime.minCharisma;
          const canAttempt = canEnergy && meetsStats && !isBusted;
          const rateInk: InkRole = ratePct >= 60 ? 'good' : ratePct >= 35 ? 'warn' : 'bad';
          const rateMaterial: MaterialName = ratePct >= 60 ? 'green' : ratePct >= 35 ? 'gold' : 'red';
          const prof = crimeProficiency[crime.id] ?? 0;
          const masteryLabel = prof >= 50 ? 'MASTER' : prof >= 20 ? 'EXPERT' : prof >= 5 ? 'SKILLED' : null;

          return (
            <Panel key={crime.id} padding={14} headerTone={material}>
              <View style={s.row}>
                <Slot3D
                  size={44}
                  material={material}
                  image={crime.image}
                  icon={<Icon3D name={CRIME_STAT_GLYPH[crime.primaryStat]} size={22} material={material} />}
                />
                <View style={s.shrink}>
                  <Value size={15} numberOfLines={1} containerStyle={s.shrink}>{crime.name}</Value>
                  <View style={s.titleRow}>
                    <Chip label={TIER_LABEL[crime.tier]} material={material} />
                    {!!masteryLabel && <Chip label={masteryLabel} material="gold" />}
                  </View>
                </View>
              </View>

              <Caption size={12} style={s.mt8}>{crime.description}</Caption>

              <View style={s.mt8}>
                <View style={s.rowBetween}>
                  <Label size={9}>Success Rate</Label>
                  <ValueSm size={12} ink={rateInk}>{ratePct.toFixed(0)}%</ValueSm>
                </View>
                <Bar3D value={rate} material={rateMaterial} height={14} style={s.mt4} />
                <Caption size={10} style={s.mt4}>
                  {crime.tier === 'elite' ? 'Elite crimes: max 52% even fully trained'
                    : crime.tier === 'organized' ? 'Organized crime: max 65% ceiling'
                    : crime.tier === 'street' ? 'Street crime: max 78% ceiling'
                    : 'Improved by stats, crew & proficiency'}
                </Caption>
              </View>

              {/* 3D Triple Inset Hub */}
              <View style={s.crimeStatGrid}>
                {/* Payout */}
                <View style={[
                  s.crimeStatPod,
                  isDark
                    ? { backgroundColor: 'rgba(34, 197, 94, 0.14)', borderColor: 'rgba(34, 197, 94, 0.35)', borderBottomColor: '#15803D' }
                    : s.crimeStatPodPayout
                ]}>
                  {/* ⚠️ This was `Icons.money`, and the header comment's claim
                      that the surviving `Icons.*` are all vector is FALSE for
                      exactly this one: `theme/icons.ts` overrides `money` with
                      `createImageGameIcon`, which renders an <Image> at
                      `size * 2.4` inside a `size x size` View with no
                      `overflow: hidden`. `size={10}` therefore painted a 24px
                      bitmap in a 10px box — spilling 7px on every side into the
                      label beside it, silently ignoring `color`, and sitting in a
                      row of three pods whose third mark is a correctly-sized 10px
                      `Icon3D star`. Two of three pods agreed; the money one was
                      two and a half times bigger than both.
                      (`energy` below is genuinely FontAwesome — not overridden —
                      so it stays: `bolt` is this screen's AGILITY stat and would
                      collide with the medallion on an agility crime's own card.) */}
                  <View style={s.crimeStatEyebrow}>
                    <Icon3D name="money" size={10} material="green" flat />
                    <Label size={8} ink="good" style={s.crimeStatLabel}>EST. PAYOUT</Label>
                  </View>
                  <ValueSm size={13} ink="money" numberOfLines={1} adjustsFontSizeToFit>
                    {`${fmt(crime.cashMin)}–${fmt(crime.cashMax)}`}
                  </ValueSm>
                </View>

                {/* Energy */}
                <View style={[
                  s.crimeStatPod,
                  isDark
                    ? { backgroundColor: 'rgba(234, 179, 8, 0.14)', borderColor: 'rgba(234, 179, 8, 0.35)', borderBottomColor: '#A16207' }
                    : s.crimeStatPodEnergy
                ]}>
                  <View style={s.crimeStatEyebrow}>
                    <Icons.energy size={10} color={canEnergy ? '#F59E0B' : '#EF4444'} />
                    <Label size={8} style={s.crimeStatLabel}>ENERGY</Label>
                  </View>
                  <ValueSm size={13} ink={canEnergy ? 'warn' : 'bad'} numberOfLines={1} adjustsFontSizeToFit>
                    {`${crime.energyCost} Energy`}
                  </ValueSm>
                </View>

                {/* XP */}
                <View style={[
                  s.crimeStatPod,
                  isDark
                    ? { backgroundColor: 'rgba(59, 130, 246, 0.14)', borderColor: 'rgba(59, 130, 246, 0.35)', borderBottomColor: '#1D4ED8' }
                    : s.crimeStatPodXP
                ]}>
                  <View style={s.crimeStatEyebrow}>
                    <Icon3D name="star" size={10} material="blue" flat />
                    <Label size={8} style={s.crimeStatLabel}>REWARD</Label>
                  </View>
                  <ValueSm size={13} ink="primary" numberOfLines={1} adjustsFontSizeToFit>
                    {`+${crime.xpGain} XP`}
                  </ValueSm>
                </View>
              </View>

              {!meetsStats && (
                <View style={[
                  s.statWarningAlert,
                  isDark && { backgroundColor: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.35)' }
                ]}>
                  <Icon3D name="warning" size={14} material="red" flat />
                  <Caption size={11} ink="bad" containerStyle={s.shrink} numberOfLines={2}>
                    Requires STR {crime.minStrength} · IQ {crime.minIQ} · AGI {crime.minAgility} · CHA {crime.minCharisma}
                  </Caption>
                </View>
              )}

              {/* Colour encodes AVAILABILITY, not crime tier. Tier identity is
                  already carried by the medallion, the chip and the header band —
                  reusing it here made every petty crime's Execute button 'slate'
                  grey, which reads as 'disabled' even when it is perfectly usable. */}
              <Btn3D
                label={isBusted ? 'In Custody' : !meetsStats ? 'Stats Too Low' : !canEnergy ? 'Not Enough Energy' : `Execute ${crime.name}`}
                material={canAttempt ? 'green' : 'dim'} size="md" fullWidth
                muted={!canAttempt} disabled={!canAttempt} glow={canAttempt}
                haptic="heavy" style={s.mt10}
                onPress={() => attempt(crime.id)}
              />
            </Panel>
          );
        })}
        <View style={s.bottomPad} />
      </ScrollView>
    </View>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// TRAINING
const CourseRow = memo(function CourseRow({ course, stat, material, first, crimeStats, activeTraining }: any) {
  const toast = useToast();
  const startCrimeTraining = useGameStore(s => s.startCrimeTraining);
  const canAfford = useGameStore(s => typeof s.money === 'number' ? s.money >= course.cost : (s.money as any).gte?.(course.cost) ?? false);

  const locked = crimeStats[stat] < course.requiresStat;
  const busy = !!activeTraining;
  const canStart = !locked && canAfford && !busy;

  return (
    <Panel.Row first={first}>
      <View style={s.row}>
        <Slot3D size={36} material={locked ? 'slate' : material}
          icon={<Icon3D name={STAT_GLYPH[stat as keyof typeof STAT_GLYPH] as any} size={17} material={locked ? 'slate' : material} />} />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <ValueSm size={13} ink={locked ? 'muted' : 'primary'}>{course.name}</ValueSm>
            {course.riskInjury && <Chip label="RISK" material="red" />}
          </View>
          <Caption size={11} ink={locked ? 'muted' : 'primary'}>
            +{course.statGain} {stat} · {fmtDur(course.durationMin)}
            {locked ? ` · needs ${stat} ${course.requiresStat}` : ''}
          </Caption>
        </View>
        <Btn3D
          label={locked ? 'LOCKED' : busy ? 'BUSY' : course.cost === 0 ? 'FREE' : `${fmt(course.cost)}`}
          material={material} size="sm" muted={!canStart}
          onPress={() => {
            const ok = startCrimeTraining(course.id);
            if (ok) toast.show({ variant: 'success', title: 'Training started', subtitle: `${course.name} — ${fmtDur(course.durationMin)}` });
            else toast.show({ variant: 'error', title: 'Cannot start', subtitle: locked ? 'Stat too low' : busy ? 'Already training' : 'Not enough money' });
          }}
        />
      </View>
    </Panel.Row>
  );
});

const ActiveTrainingPanel = memo(function ActiveTrainingPanel({ activeTraining }: any) {
  const checkCrimeTraining = useGameStore(s => s.checkCrimeTraining);
  const now = useScreenNow();
  const toast = useToast();

  const course = TRAINING_CATALOG.find(c => c.id === activeTraining.courseId);
  const rem = activeTraining.completesAt - now;
  const total = course ? course.durationMin * 60_000 : 1;
  const isReady = rem <= 0;
  const material = course ? STAT_MATERIAL[course.stat as keyof typeof STAT_MATERIAL] : CRIME_MATERIAL;
  const glyph = course ? STAT_GLYPH[course.stat as keyof typeof STAT_GLYPH] : 'dumbbell';

  return (
    <Panel padding={12} headerTone={isReady ? 'green' : material}>
      <View style={s.row}>
        <Slot3D size={44} material={isReady ? 'green' : material}
          icon={<Icon3D name={glyph as any} size={22} material={isReady ? 'green' : material} />} />
        <View style={s.shrink}>
          <Label size={9} ink={isReady ? 'good' : 'muted'}>{isReady ? 'TRAINING COMPLETE' : 'IN TRAINING…'}</Label>
          <ValueSm size={14}>{course?.name}</ValueSm>
          <Caption size={11} ink="primary">+{course?.statGain} {course?.stat} · {fmtDur(course?.durationMin ?? 0)}</Caption>
        </View>
        {!isReady && (
          <View style={s.alignEnd}>
            <T3D variant="value" size={17} ink="primary">{fmtCountdown(rem)}</T3D>
            <Label size={8}>LEFT</Label>
          </View>
        )}
      </View>
      <Bar3D value={Math.min(1, 1 - Math.max(0, rem) / total)} material={isReady ? 'green' : material} height={12} style={s.mt10} />
      {isReady && (
        <Btn3D label="Collect Training Bonus" material="green" size="md" fullWidth haptic="success" style={s.mt10}
          onPress={checkCrimeTraining}
        />
      )}
    </Panel>
  );
});

const ConsumableRow = memo(function ConsumableRow({ item, first }: any) {
  const toast = useToast();
  const useConsumable = useGameStore(s => s.useConsumable);
  const canAfford = useGameStore(s => typeof s.money === 'number' ? s.money >= item.cost : (s.money as any).gte?.(item.cost) ?? false);

  return (
    <Panel.Row first={first}>
      <View style={s.row}>
        <Slot3D size={38} material="blue" icon={<Icons.energy size={17} color="#FFFFFF" />} />
        <View style={s.shrink}>
          <ValueSm size={13}>{item.name}</ValueSm>
          <Caption size={11} ink="primary">{item.description}</Caption>
        </View>
        <Btn3D label={item.cost === 0 ? 'FREE' : `${fmt(item.cost)}`} material="blue" size="sm" muted={!canAfford}
          onPress={() => {
            const ok = useConsumable(item.id);
            if (ok) toast.show({ variant: 'success', title: `${item.name} used`, subtitle: item.description });
            else toast.show({ variant: 'error', title: 'Cannot use', subtitle: 'Not enough money or energy is full' });
          }}
        />
      </View>
    </Panel.Row>
  );
});

const TrainingTab = memo(function TrainingTab() {
  const crimeStats         = useGameStore(s => s.crimeStats);
  const activeTraining     = useGameStore(s => s.activeTraining);
  const crimeEnergy        = useGameStore(s => s.crimeEnergy);
  const crimeMaxEnergy     = useGameStore(s => s.crimeMaxEnergy);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.tileGrid}>
        {(['strength', 'iq', 'agility', 'charisma'] as const).map(st => (
          <StatTile key={st} stat={st} value={crimeStats[st]} />
        ))}
      </View>

      {activeTraining && <ActiveTrainingPanel activeTraining={activeTraining} />}

      <T3D variant="heading" size={15} style={s.sectionHead}>Energy & Consumables</T3D>
      <EnergyRow crimeEnergy={crimeEnergy} crimeMaxEnergy={crimeMaxEnergy} />
      <Panel flush style={s.mt10}>
        {CONSUMABLES.map((item, idx) => (
          <ConsumableRow key={item.id} item={item} first={idx === 0} />
        ))}
      </Panel>

      {(['strength', 'iq', 'agility', 'charisma'] as const).map(stat => {
        const material = STAT_MATERIAL[stat];
        const courses = TRAINING_CATALOG.filter(c => c.stat === stat);
        return (
          <React.Fragment key={stat}>
            <T3D variant="heading" size={15} style={s.sectionHead}>{stat.toUpperCase()} Courses</T3D>
            <Panel flush>
              {courses.map((course, idx) => (
                <CourseRow
                  key={course.id}
                  course={course}
                  stat={stat}
                  material={material}
                  first={idx === 0}
                  crimeStats={crimeStats}
                  activeTraining={activeTraining}
                />
              ))}
            </Panel>
          </React.Fragment>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// SHOP
// ═══════════════════════════════════════════════════════════════════════════════

const GearCard = memo(function GearCard({ gear, isOwned, crimeStats }: any) {
  const buyStreetGear = useGameStore(s => s.buyStreetGear);
  const toast = useToast();
  const canAfford = useGameStore(s => {
    return typeof s.money === 'number' ? s.money >= gear.cost : (s.money as any).gte?.(gear.cost) ?? false;
  });
  const material = GEAR_TIER_MATERIAL[gear.tier as GearTier];
  const statMaterial = STAT_MATERIAL[gear.stat as keyof typeof STAT_MATERIAL];

  return (
    <Panel padding={12} headerTone={material} style={s.mt10}>
      <View style={s.row}>
        <Slot3D size={44} material={statMaterial}
          icon={<Icon3D name={STAT_GLYPH[gear.stat as keyof typeof STAT_GLYPH] as any} size={21} material={statMaterial} />} />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{gear.name}</Value>
            <Chip label={gear.tier} material={material} />
          </View>
          <Caption size={11} ink="primary">{gear.desc}</Caption>
          <Caption size={11}>
            Current {gear.stat}: {crimeStats[gear.stat]}{!isOwned ? `  →  ${crimeStats[gear.stat] + gear.bonus}` : ''}
          </Caption>
        </View>
      </View>
      {isOwned ? (
        <Chip label="OWNED" material={statMaterial} />
      ) : (
        <Btn3D
          label={canAfford ? 'Buy' : 'Not enough cash'}
          sublabel={fmt(gear.cost)}
          material={statMaterial} size="md" fullWidth muted={!canAfford} haptic="success" style={s.mt10}
          onPress={() => {
            const ok = buyStreetGear(gear.id);
            if (ok) toast.show({ variant: 'success', title: `${gear.name} acquired`, subtitle: gear.desc });
            else toast.show({ variant: 'error', title: 'Cannot buy', subtitle: 'Not enough cash' });
          }}
        />
      )}
    </Panel>
  );
});
const MoneyCell = memo(function MoneyCell() {
  const money = useGameStore(s => s.money.toNumber());
  return <Cell value={fmt(money)} label="Cash" ink="money" />;
});

const ShopTab = memo(function ShopTab() {
  const infamy              = useGameStore(s => s.infamy);
  const ownedStreetGear     = useGameStore(s => s.ownedStreetGear);
  const unlockedInfamyPerks = useGameStore(s => s.unlockedInfamyPerks);
  const buyStreetGear       = useGameStore(s => s.buyStreetGear);
  const purchaseInfamyPerk  = useGameStore(s => s.purchaseInfamyPerk);
  const crimeStats          = useGameStore(s => s.crimeStats);
  const toast = useToast();
  const [gearFilter, setGearFilter] = useState<GearTier | 'all'>('all');

  const owned = ownedStreetGear ?? [];
  const perks = unlockedInfamyPerks ?? [];
  const filteredGear = STREET_GEAR.filter(g => gearFilter === 'all' || g.tier === gearFilter);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.tileRow}>
        <MoneyCell />
        <Cell value={String(infamy)} label="Infamy" ink="primary" />
        <Cell value={String(owned.length)} label="Gear Owned" ink="good" />
      </View>

      <T3D variant="heading" size={15} style={s.sectionHead}>Street Gear — Permanent Stat Upgrades</T3D>
      <Tabs3D
        tabs={(['all', 'basic', 'enhanced', 'elite'] as const).map(t => ({ key: t, label: t === 'all' ? 'All' : t.charAt(0).toUpperCase() + t.slice(1) }))}
        active={gearFilter}
        onChange={k => setGearFilter(k as typeof gearFilter)}
        material={gearFilter === 'all' ? CRIME_MATERIAL : GEAR_TIER_MATERIAL[gearFilter as GearTier]}
        scrollable
      />

      {filteredGear.map(gear => {
        const isOwned = owned.includes(gear.id);
        return <GearCard key={gear.id} gear={gear} isOwned={isOwned} crimeStats={crimeStats} />;
      })}

      <T3D variant="heading" size={15} style={s.sectionHead}>Infamy Perks</T3D>
      <Caption size={12}>Spend infamy points on permanent criminal bonuses. Infamy is earned by committing crimes.</Caption>

      {INFAMY_PERKS.map(perk => {
        const isUnlocked = perks.includes(perk.id);
        const canUnlock = infamy >= perk.cost && !isUnlocked;
        const material = PERK_TYPE_MATERIAL[perk.type] ?? INFAMY_MATERIAL;
        return (
          <Panel key={perk.id} padding={12} style={s.mt10}>
            <View style={s.row}>
              {/* An unbought Infamy perk is a thing you are EARNING toward — the
                  cost line and the priced button carry that. `dim` made the
                  whole perk list read as a wall of dead controls. */}
              <Slot3D size={44} material={isUnlocked ? material : 'slate'}
                icon={<Icon3D name={PERK_TYPE_GLYPH[perk.type] ?? 'star'} size={21}
                  material={isUnlocked ? material : 'slate'} />} />
              <View style={s.shrink}>
                <ValueSm size={14}>{perk.name}</ValueSm>
                <Caption size={11} ink={isUnlocked ? 'primary' : 'muted'}>{perk.desc}</Caption>
                {!isUnlocked && <Caption size={11} ink={canUnlock ? 'primary' : 'muted'}>{perk.cost} infamy required</Caption>}
              </View>
              {isUnlocked ? (
                <Chip label="ACTIVE" material={material} />
              ) : (
                <Btn3D label={`${perk.cost} inf`} material={INFAMY_MATERIAL} size="sm" muted={!canUnlock}
                  onPress={() => {
                    const ok = purchaseInfamyPerk(perk.id);
                    if (ok) toast.show({ variant: 'success', title: `${perk.name} unlocked`, subtitle: perk.desc });
                    else toast.show({ variant: 'error', title: 'Cannot unlock', subtitle: 'Not enough infamy' });
                  }}
                />
              )}
            </View>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// CREW
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * The "this crew member is on this job" tick.
 *
 * ⚠️ It was `color={inkOnDark.good}` — the good ink for a DARK surface. This
 * renders inside a <Well> inside a Modal3D, and Modal3D pins `paper`, so the
 * brightest green in the palette was being painted on the lightest surface in
 * the app. It has to be its own component rather than a colour picked at
 * CrimePicker's top level: `useInk()` reads the surface at the point it is
 * CALLED, and CrimePicker's body sits outside the modal's own SurfaceProvider.
 */
function AssignedTick() {
  const ink = useInk();
  return <Icons.success size={18} color={ink.good} />;
}

function CrimePicker({ crewId, onSelect, onClose }: { crewId: string; onSelect: (crimeId: string) => void; onClose: () => void }) {
  const crimeProficiency = useGameStore(s => s.crimeProficiency);
  const policeIntel      = useGameStore(s => s.policeIntel);
  const wantedLevel      = useGameStore(s => s.wantedLevel);
  const assignedCrew     = useGameStore(s => s.assignedCrew);
  const boosted = useBoostedStats();
  const cm = CREW_CATALOG.find(c => c.id === crewId);
  const currentCrimeId = assignedCrew[crewId];

  return (
    <Modal3D visible onClose={onClose} title={`Assign ${cm?.name ?? 'Crew'}`} headerTone={CRIME_MATERIAL} scrollable maxWidth={460}>
      <Caption size={12}>Pick a crime to auto-run while you're away</Caption>

      {!!currentCrimeId && (
        <Btn3D label="Unassign" sublabel="Remove from auto-run" material="red" size="lg" block fullWidth
          onPress={() => { onSelect(''); onClose(); }}
        />
      )}

      {(['petty', 'street', 'organized', 'elite'] as const).map(tier => {
        const crimes = CRIME_CATALOG.filter(c => c.tier === tier);
        const material = TIER_MATERIAL[tier];
        return (
          <View key={tier}>
            <View style={s.titleRow}>
              <Chip label={TIER_LABEL[tier]} material={material} />
              <Caption size={11}>{TIER_INTERVAL_LABEL[tier]}</Caption>
            </View>
            {crimes.map(crime => {
              const isAssigned = currentCrimeId === crime.id;
              const isSpecial = cm?.specialTiers.includes(crime.tier) ?? false;
              const crewBonus = cm ? cm.successBonus * (isSpecial ? 2 : 1) : 0;
              const proficiency = Math.min((crimeProficiency[crime.id] ?? 0) / 20, 1);
              const rate = calcSuccessRate(crime, boosted, proficiency, policeIntel[crime.id] ?? 0, wantedLevel, crewBonus);
              const rateInk: InkRole = rate >= 0.7 ? 'good' : rate >= 0.4 ? 'warn' : 'bad';

              return (
                <Pressable
                  key={crime.id}
                  onPress={() => { onSelect(crime.id); onClose(); }}
                  accessibilityRole="button"
                  accessibilityLabel={crime.name}
                >
                  <Well style={s.mt8} contentStyle={s.row}>
                    <Slot3D size={36} material={material}
                      icon={<Icon3D name={CRIME_STAT_GLYPH[crime.primaryStat]} size={17} material={material} />} />
                    <View style={s.shrink}>
                      <View style={s.titleRow}>
                        <ValueSm size={13} ink={isAssigned ? 'good' : 'primary'}>{crime.name}</ValueSm>
                        {isSpecial && <Chip label="BONUS" material="gold" />}
                      </View>
                      <Caption size={11}>
                        <Caption size={11} ink={rateInk}>{Math.round(rate * 100)}% success</Caption>
                        {'  ·  '}{fmt(crime.cashMin)}–{fmt(crime.cashMax)}
                      </Caption>
                    </View>
                    {isAssigned && <AssignedTick />}
                  </Well>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </Modal3D>
  );
}

const CrewCountdown = memo(function CrewCountdown({
  crewId,
  intervalMs,
}: {
  crewId: string;
  intervalMs: number;
}) {
  const now = useScreenNow(1000);
  const crewLastRun = useGameStore(s => s.crewLastRun);
  const lastRun = (crewLastRun ?? {})[crewId] || now;
  const remaining = lastRun + intervalMs - now;
  return (
    <Caption size={11} ink="primary">
      {remaining <= 0 ? 'Running now' : fmtCountdown(remaining)}
    </Caption>
  );
});

interface HiredCrewCardProps {
  member: typeof CREW_CATALOG[number];
  crimeId: string | undefined;
  onAssign: (crewId: string) => void;
  onFire: (crewId: string, name: string) => void;
}

const HiredCrewCard = memo(function HiredCrewCard({
  member,
  crimeId,
  onAssign,
  onFire,
}: HiredCrewCardProps) {
  const reserved = useGameStore(st => st.plannedOperation?.crew.includes(member.id) ?? false);
  const roleMaterial = ROLE_MATERIAL[member.role];
  const crimeDef = crimeId ? CRIME_CATALOG.find(c => c.id === crimeId) : null;
  const isDeployed = !!crimeId;
  const intervalMs = crimeDef ? (TIER_INTERVAL_MS[crimeDef.tier] ?? 5 * 60_000) : 5 * 60_000;

  return (
    <Panel padding={12} headerTone={isDeployed ? CRIME_MATERIAL : 'steel'} style={s.mt10}>
      <View style={s.row}>
        <Slot3D size={44} material={roleMaterial}
          icon={<Icon3D name={ROLE_GLYPH[member.role]} size={21} material={roleMaterial} />} />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{member.name}</Value>
            <Chip label={member.role} material={roleMaterial} />
          </View>
          {isDeployed && crimeDef ? (
            <View style={s.row}>
              <Caption size={11} ink="primary">{crimeDef.name} · </Caption>
              <CrewCountdown crewId={member.id} intervalMs={intervalMs} />
            </View>
          ) : (
            <Caption size={11} ink={reserved ? 'good' : 'muted'}>{reserved ? 'Deployed on a planned operation' : 'Idle — not assigned'}</Caption>
          )}
        </View>
      </View>

      <View style={s.tileRow}>
        <StatCol label="SUCCESS" value={`+${(member.successBonus * 100).toFixed(0)}%`} ink="good" />
        <StatCol label="PAYOUT" value={`×${member.payoutMult.toFixed(2)}`} ink="money" />
        <StatCol label="SALARY/WK" value={fmt(member.weeklySalary)} ink="bad" />
      </View>

      <View style={s.actionRow}>
        <Btn3D label={reserved ? 'Deployed' : isDeployed ? 'Change Job' : 'Assign'} disabled={reserved} material={CRIME_MATERIAL} size="md" style={s.flex1}
          onPress={() => onAssign(member.id)}
        />
        <Btn3D label="Fire" disabled={reserved} material="red" size="md"
          onPress={() => onFire(member.id, member.name)}
        />
      </View>
    </Panel>
  );
});

const AvailableCrewCard = memo(function AvailableCrewCard({
  member,
}: {
  member: typeof CREW_CATALOG[number];
}) {
  const hireCrew = useGameStore(s => s.hireCrew);
  const canAfford = useGameStore(s => {
    return typeof s.money === 'number' ? s.money >= member.hiringCost : (s.money as any).gte?.(member.hiringCost) ?? false;
  });
  const toast = useToast();
  const roleMaterial = ROLE_MATERIAL[member.role];

  return (
    <Panel key={member.id} padding={12} style={s.mt10}>
      <View style={s.row}>
        <Slot3D size={44} material={roleMaterial}
          icon={<Icon3D name={ROLE_GLYPH[member.role]} size={21} material={roleMaterial} />} />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{member.name}</Value>
            <Chip label={member.role} material={roleMaterial} />
          </View>
          <Caption size={11}>{member.description}</Caption>
        </View>
      </View>

      <View style={s.tileRow}>
        <StatCol label="SUCCESS" value={`+${(member.successBonus * 100).toFixed(0)}%`} ink="good" />
        <StatCol label="PAYOUT" value={`×${member.payoutMult.toFixed(2)}`} ink="money" />
        <StatCol label="SALARY/WK" value={fmt(member.weeklySalary)} ink="bad" />
      </View>

      <Btn3D
        label={canAfford ? `Hire · ${fmt(member.hiringCost)}` : 'Insufficient cash'}
        sublabel={fmt(member.hiringCost)}
        material={roleMaterial} size="md" fullWidth muted={!canAfford} haptic="success" style={s.mt10}
        onPress={() => {
          const ok = hireCrew(member.id);
          if (ok) toast.show({ variant: 'success', title: `${member.name} hired`, subtitle: `${fmt(member.weeklySalary)}/wk salary` });
          else toast.show({ variant: 'error', title: 'Cannot hire', subtitle: 'Insufficient funds' });
        }}
      />
    </Panel>
  );
});

const CrewTab = memo(function CrewTab() {
  const hiredCrew        = useGameStore(s => s.hiredCrew);
  const plannedOperation = useGameStore(s => s.plannedOperation);
  const fireCrew         = useGameStore(s => s.fireCrew);
  const assignedCrew     = useGameStore(s => s.assignedCrew);
  const assignCrewToCrime = useGameStore(s => s.assignCrewToCrime);
  const unassignCrew     = useGameStore(s => s.unassignCrew);
  const toast = useToast();
  const [pickerCrewId, setPickerCrewId] = useState<string | null>(null);

  const totalSalary = CREW_CATALOG.filter(c => hiredCrew.includes(c.id)).reduce((sum, c) => sum + c.weeklySalary, 0);
  const deployedCount = new Set([...Object.keys(assignedCrew ?? {}), ...(plannedOperation?.crew ?? [])].filter(id => hiredCrew.includes(id))).size;
  const hiredMembers = CREW_CATALOG.filter(c => hiredCrew.includes(c.id));
  const availableMembers = CREW_CATALOG.filter(c => !hiredCrew.includes(c.id));

  return (
    <View style={s.flex1}>
      {!!pickerCrewId && (
        <CrimePicker
          crewId={pickerCrewId}
          onSelect={crimeId => {
            if (crimeId) assignCrewToCrime(pickerCrewId, crimeId);
            else unassignCrew(pickerCrewId);
            setPickerCrewId(null);
          }}
          onClose={() => setPickerCrewId(null)}
        />
      )}

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.tileRow}>
          <Cell value={`${hiredCrew.length}/${CREW_CATALOG.length}`} label="Hired" ink="primary" />
          <Cell value={`${deployedCount}/${hiredCrew.length || 0}`} label="Deployed" ink={deployedCount > 0 ? 'good' : 'muted'} />
          <Cell value={totalSalary > 0 ? fmt(totalSalary) : '—'} label="Salary/wk" ink={totalSalary > 0 ? 'bad' : 'muted'} />
        </View>

        {hiredCrew.length > 0 && deployedCount === 0 && (
          <Panel padding={12} headerTone="blue" title="Assign crew to auto-crimes" titleIcon={<Icons.info size={18} color="#FFFFFF" />}>
            <Caption size={12}>Deployed crew run jobs on their own — even while the app is closed. Tap Assign on any crew member.</Caption>
          </Panel>
        )}

        {hiredMembers.length > 0 && (
          <>
            <T3D variant="heading" size={15} style={s.sectionHead}>Your Crew</T3D>
            {hiredMembers.map(member => (
              <HiredCrewCard
                key={member.id}
                member={member}
                crimeId={(assignedCrew ?? {})[member.id]}
                onAssign={id => setPickerCrewId(id)}
                onFire={(id, name) => {
                  fireCrew(id);
                  toast.show({ variant: 'warning', title: `${name} fired`, subtitle: 'Off the payroll' });
                }}
              />
            ))}
          </>
        )}

        {availableMembers.length > 0 && (
          <>
            <T3D variant="heading" size={15} style={s.sectionHead}>Available For Hire</T3D>
            {availableMembers.map(member => (
              <AvailableCrewCard key={member.id} member={member} />
            ))}
          </>
        )}
        <View style={s.bottomPad} />
      </ScrollView>
    </View>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// LOOT
// ═══════════════════════════════════════════════════════════════════════════════
const LootTab = memo(function LootTab() {
  const crimeInventory = useGameStore(s => s.crimeInventory);
  const sellLootItem   = useGameStore(s => s.sellLootItem);
  const craftItems     = useGameStore(s => s.craftItems);
  const haggleLootItem = useGameStore(s => s.haggleLootItem);
  const toast = useToast();

  const allItems = [...CRIME_ITEMS, ...CRAFTED_ITEMS];
  const inventory = crimeInventory
    .filter(i => i.qty > 0)
    .map(i => ({ ...i, def: allItems.find(d => d.id === i.itemId) }))
    .filter(i => i.def);

  if (inventory.length === 0) {
    // No `iconColor`. It was `inkOnDark.primary` — i.e. `#FFFFFF` — passed to a
    // prop that does not take an ink at all: EmptyState funnels it through
    // `materialForColor()` to choose the SLOT's material. White carries no hue,
    // so that lands in the near-grey branch and returns `slate`, and the glyph is
    // then drawn in white on top of it — ~3.2:1, the dullest pairing available,
    // and the same neutral this screen uses to mean "not yours yet". Dropping
    // the prop takes the component's own `blue` default instead.
    return (
      <EmptyState
        icon="package"
        title="No loot yet"
        caption="Commit crimes to acquire items. Fence them for cash or combine matching pairs to craft rarer goods."
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Caption size={12}>
        Fencing pays ~70% of value. Haggling can beat that — or spook the buyer. Combine pairs to craft rarer items.
      </Caption>

      {inventory.map(({ itemId, qty, def }) => {
        if (!def) return null;
        const material = ITEM_RARITY_MATERIAL[def.rarity] ?? 'slate';
        const source = CRIME_ITEMS.find(i => i.id === itemId);
        const pairId = source?.combinePair;
        const canCraft = !!pairId && (crimeInventory.find(i => i.itemId === pairId)?.qty ?? 0) > 0;
        const fencePrice = Math.floor(def.baseSellValue * 0.7);

        return (
          <Panel key={itemId} padding={12} headerTone={material} style={s.mt10}>
            <View style={s.row}>
              <Slot3D size={44} material={material} qty={qty}
                icon={<Icon3D name={ITEM_RARITY_GLYPH[def.rarity] ?? 'coins'} size={21} material={material} />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                  <Chip label={def.rarity} material={material} />
                </View>
                <Caption size={11}>{def.description}</Caption>
                <Caption size={11} ink="money">Fence value: {fmt(fencePrice)} each</Caption>
              </View>
            </View>

            <View style={s.actionRow}>
              <Btn3D label={`Fence ${fmt(fencePrice)}`} material="gold" size="sm" style={s.flex1}
                onPress={() => {
                  sellLootItem(itemId, 1);
                  toast.show({ variant: 'success', title: `+${fmt(fencePrice)}`, subtitle: `${def.name} fenced` });
                }}
              />
              <Btn3D label="Haggle" material="blue" size="sm" style={s.flex1}
                onPress={() => {
                  const r = haggleLootItem(itemId);
                  if (r.bust) toast.show({ variant: 'error', title: 'Deal fell through', subtitle: `Buyer spooked — lost ${def.name} (${fmt(fencePrice)} value)` });
                  else if (r.success) toast.show({ variant: 'success', title: `+${fmt(r.newPrice)} negotiated`, subtitle: `${Math.round((r.newPrice / fencePrice - 1) * 100)}% above fence price` });
                }}
              />
              {canCraft && (
                <Btn3D label="Craft" material="purple" size="sm"
                  onPress={() => {
                    const ok = craftItems(itemId);
                    if (ok) toast.show({ variant: 'success', title: 'Crafted', subtitle: 'Pair combined into a rarer item' });
                    else toast.show({ variant: 'error', title: 'Craft failed', subtitle: 'Need a matching pair' });
                  }}
                />
              )}
            </View>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// CRIME HISTORY (formerly a side drawer — now a scrollable modal)
// ═══════════════════════════════════════════════════════════════════════════════
function CrimeHistoryModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const crimeTimeline = useGameStore(st => st.crimeTimeline);
  const [filter, setFilter] = useState<'all' | 'success' | 'failed'>('all');

  const totalEarned = crimeTimeline.filter(e => e.success).reduce((sum, e) => sum + e.payout, 0);
  const successCount = crimeTimeline.filter(e => e.success).length;
  const successRate = crimeTimeline.length > 0 ? Math.round((successCount / crimeTimeline.length) * 100) : 0;
  const filtered = crimeTimeline.filter(e => {
    if (filter === 'success') return e.success;
    if (filter === 'failed') return !e.success;
    return true;
  });

  function fmtAgo(ts: number) {
    const diff = Date.now() - ts;
    if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
    return `${Math.floor(diff / 3_600_000)}h ago`;
  }

  return (
    <Modal3D visible={visible} onClose={onClose} title="Crime History" headerTone={CRIME_MATERIAL}
      titleIcon={<Icon3D name="clock" size={19} material={CRIME_MATERIAL} flat />} scrollable maxWidth={480}>
      {crimeTimeline.length === 0 ? (
        <View style={s.emptyBox}>
          {/* An ABSENCE is not a disabled control — the same call the empty hero
              roster and the avatar picker's unpicked slots make. */}
          <Slot3D size={54} material="slate" icon={<Icon3D name="clock" size={27} material="slate" />} />
          <Value size={14} align="center">No Operations Yet</Value>
          <Caption size={12} align="center">Your crime history will appear here.</Caption>
        </View>
      ) : (
        <>
          <View style={s.tileRow}>
            <Cell value={fmt(totalEarned)} label="Total Earned" ink="money" />
            <Cell value={String(successCount)} label="Successes" ink="good" />
            <Cell value={`${successRate}%`} label="Win Rate" ink={successRate >= 60 ? 'good' : successRate >= 35 ? 'warn' : 'bad'} />
          </View>

          <Tabs3D
            tabs={[
              { key: 'all', label: `All · ${crimeTimeline.length}` },
              { key: 'success', label: 'Wins' },
              { key: 'failed', label: 'Losses' },
            ]}
            active={filter}
            onChange={k => setFilter(k as typeof filter)}
            material={CRIME_MATERIAL}
            style={s.mt10}
          />

          <Panel flush style={s.mt10}>
            {filtered.map((entry, i) => {
              const def = CRIME_CATALOG.find(c => c.id === entry.crimeId);
              const material = def ? TIER_MATERIAL[def.tier] : 'slate';
              return (
                <Panel.Row key={i} first={i === 0}>
                  <View style={s.row}>
                    <Slot3D size={36} material={entry.success ? 'green' : 'red'}
                      icon={entry.success ? <Icons.success size={16} color="#FFFFFF" /> : <Icons.error size={16} color="#FFFFFF" />} />
                    <View style={s.shrink}>
                      <ValueSm size={13} numberOfLines={1}>{def?.name ?? entry.crimeId}</ValueSm>
                      <View style={s.titleRow}>
                        {!!def && <Chip label={TIER_LABEL[def.tier]} material={material} />}
                        <Caption size={10}>{fmtAgo(entry.t)}</Caption>
                      </View>
                    </View>
                    <ValueSm size={13} ink={entry.success ? 'good' : 'bad'}>
                      {entry.success ? `+${fmt(entry.payout)}` : entry.failCost ? `-${fmt(entry.failCost)}` : 'FAILED'}
                    </ValueSm>
                  </View>
                </Panel.Row>
              );
            })}
          </Panel>
        </>
      )}
    </Modal3D>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// OFFLINE CRIME REPORT MODAL
// ═══════════════════════════════════════════════════════════════════════════════
interface OfflineCrimeReport {
  gapSeconds: number;
  totalEarned: number;
  heatGained: number;
  runs: { crewId: string; crimeId: string; count: number; successes: number; payout: number }[];
}

function OfflineCrimeReportModal({ report, onDismiss }: { report: OfflineCrimeReport; onDismiss: () => void }) {
  const hours = Math.floor(report.gapSeconds / 3600);
  const minutes = Math.floor((report.gapSeconds % 3600) / 60);
  const timeAway = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;

  return (
    <Modal3D
      visible onClose={onDismiss} title="While You Were Away" headerTone={CRIME_MATERIAL}
      titleIcon={<Icon3D name="clock" size={19} material={CRIME_MATERIAL} flat />} scrollable dismissible={false}
      footer={<Btn3D label="Collect & Continue" material={CRIME_MATERIAL} size="md" fullWidth haptic="success" onPress={onDismiss} />}
    >
      <Caption size={12} align="center">Your crew worked for {timeAway}</Caption>

      {report.runs.map((run, i) => {
        const member = CREW_CATALOG.find(c => c.id === run.crewId);
        const crimeDef = CRIME_CATALOG.find(c => c.id === run.crimeId);
        if (!member || !crimeDef) return null;
        const failCount = run.count - run.successes;
        return (
          <Well key={i} style={s.mt8} contentStyle={s.row}>
            <Slot3D size={36} material={ROLE_MATERIAL[member.role]}
              icon={<Icon3D name={ROLE_GLYPH[member.role]} size={17} material={ROLE_MATERIAL[member.role]} />} />
            <View style={s.shrink}>
              <ValueSm size={13}>{member.name} — {crimeDef.name}</ValueSm>
              <Caption size={11}>
                {run.successes} success{run.successes !== 1 ? 'es' : ''}
                {failCount > 0 ? ` · ${failCount} fail${failCount !== 1 ? 's' : ''}` : ''}
              </Caption>
            </View>
            <ValueSm size={13} ink="money">+{fmt(run.payout)}</ValueSm>
          </Well>
        );
      })}

      <View style={s.tileRow}>
        <Cell value={`+${fmt(report.totalEarned)}`} label="Earned" ink="money" />
        {report.heatGained > 0 && <Cell value={`+${report.heatGained.toFixed(0)}`} label="Heat" ink="bad" />}
      </View>
    </Modal3D>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// HERO
// ═══════════════════════════════════════════════════════════════════════════════
function HeroCard({ onDrawer }: { onDrawer: () => void }) {
  const totalCrimeEarnings = useGameStore(st => st.totalCrimeEarnings);
  const dirtyMoney = useGameStore(st => st.dirtyMoney);
  const wantedLevel = useGameStore(st => st.wantedLevel);

  return (
    <Panel padding={14} headerTone={CRIME_MATERIAL} elevation="lg">
      <View style={s.row}>
        <View style={s.shrink}>
          <Label size={9}>Criminal Underworld</Label>
          <View style={s.heroValueRow}>
            <T3D variant="hero" size={22} ink="money">{fmt(totalCrimeEarnings)}</T3D>
            <Caption size={11}>earned</Caption>
          </View>
          <View style={s.pillsRow}>
            {dirtyMoney > 0 && <Chip label={`${fmt(dirtyMoney)} dirty`} material="red" />}
            {/*
              ⚠️ Two defects in one chip. It was ★ (U+2605) and ☆ (U+2606) —
              both outside Nunito's coverage, so the filled and hollow stars
              fell back to the system font and drew at a different size and
              weight from every other chip on the card. And it was GOLD: this
              screen reserves gold for payouts and `red` for heat / wanted /
              busted, so the one indicator meaning "the police are closing in"
              was painted in the reward colour.
            */}
            {wantedLevel > 0 && (
              <View style={s.wantedRow}>
                <Label size={9} ink="bad">WANTED</Label>
                {[0, 1, 2, 3, 4].map(i => (
                  <Icon3D key={i} name="star" size={11}
                    material={i < Math.ceil(wantedLevel) ? 'red' : 'slate'} flat />
                ))}
              </View>
            )}
          </View>
        </View>
        <IconBtn3D
          icon={<Icons.history size={19} color="#FFFFFF" />}
          material="purple"
          size={40}
          shape="squircle"
          onPress={onDrawer}
          accessibilityLabel="Crime history"
        />
      </View>
    </Panel>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ROOT
// ═══════════════════════════════════════════════════════════════════════════════
export default function CrimeScreen() {
  const offlineCrimeReport = useGameStore(st => st.offlineCrimeReport);
  const dismissOfflineCrimeReport = useGameStore(st => st.dismissOfflineCrimeReport);
  const heat = useGameStore(st => st.heat);
  const wantedLevel = useGameStore(st => st.wantedLevel);
  const energy = useGameStore(st => st.crimeEnergy);
  const activeTraining = useGameStore(st => st.activeTraining);
  const crewCount = useGameStore(st => st.hiredCrew.length);
  // The offline report is written by the resume pass, whatever tab the player
  // is on. CrimeScreen stays mounted after its first visit and a <Modal>
  // portals to the root, so without this the report — which is
  // `dismissible={false}` — could appear over an unrelated tab. It lives in
  // the store until dismissed, so gating only defers it to the Crime tab.
  const isFocused = useIsFocused();
  const [activeTab, setActiveTab] = useState<SubTab>('overview');

  // "3 crew members idle" lands on Crew. Guarded — see lib/navFocus.ts.
  useFocusSection('Crime', f => {
    if (CRIME_FOCUS.has(f)) setActiveTab(f as SubTab);
  });
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Header3D eyebrow="UNDERWORLD OPS" title="Crime" />

      {activeTab === 'overview' && <View style={s.heroWrap}>
        <HeroCard onDrawer={() => setDrawerOpen(true)} />
      </View>}

      {activeTab === 'overview' && <View style={s.cueWrap}><RiskBrief /></View>}

      {activeTab === 'overview' && wantedLevel < 4 && heat < 70 && <View style={s.cueWrap}>
        <ActionCue
          eyebrow="UNDERWORLD PRIORITY"
          title={activeTraining ? 'Training in progress'
            : crewCount === 0 ? 'Build your first crew'
            : energy > 0 ? 'A job is ready to run' : 'Use the downtime'}
          detail={activeTraining ? 'See the current course and your next stat milestone.'
            : crewCount === 0 ? 'A crew opens up automated operations.'
            : energy > 0 ? 'Pick a job that fits your skills and risk tolerance.'
            : 'Train a skill while energy recovers.'}
          action={activeTraining ? 'Open Training' : crewCount === 0 ? 'Open Crew'
            : energy > 0 ? 'Open Crimes' : 'Open Training'}
          glyph={activeTraining ? 'dumbbell'
            : crewCount === 0 ? 'user' : energy > 0 ? 'crime' : 'brain'}
          material="purple"
          onPress={() => setActiveTab(activeTraining ? 'training' : crewCount === 0 ? 'crew'
            : energy > 0 ? 'crimes' : 'training')}
        />
      </View>}

      <View style={s.tabsWrap}>
        <Tabs3D tabs={SUB_TABS} active={activeTab} onChange={k => setActiveTab(k as SubTab)} material={CRIME_MATERIAL} scrollable />
      </View>

      <View style={s.flex1}>
        {activeTab === 'overview' && <OverviewTab onDrawer={() => setDrawerOpen(true)} />}
        {activeTab === 'operations' && <View style={s.flex1}><View style={s.cueWrap}><OperationsBrief section="stories" /></View><OperationBoard /></View>}
        {activeTab === 'crimes' && <CrimesTab />}
        {activeTab === 'training' && <TrainingTab />}
        {activeTab === 'shop' && <ShopTab />}
        {activeTab === 'crew' && <CrewTab />}
        {activeTab === 'loot' && <LootTab />}
      </View>

      <CrimeHistoryModal visible={drawerOpen} onClose={() => setDrawerOpen(false)} />

      {offlineCrimeReport && isFocused && (
        <OfflineCrimeReportModal report={offlineCrimeReport} onDismiss={dismissOfflineCrimeReport} />
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe: { flex: 1 },
  flex1: { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  noShrink: { flexShrink: 0 },
  alignEnd: { alignItems: 'flex-end', gap: 1 },
  dim: { opacity: 0.55 },

  heroWrap: { paddingHorizontal: 12, paddingBottom: 4 },
  cueWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  tabsWrap: { paddingHorizontal: 12, paddingBottom: 4 },
  stickyHeader: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8 },

  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },

  cell: { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 2 },
  chip: { paddingHorizontal: 7, paddingVertical: 2 },
  tileRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tileHalf: { flexBasis: '47%', flexGrow: 1, alignItems: 'center', paddingVertical: 10, gap: 2 },
  statTile: { alignItems: 'center', paddingVertical: 10, gap: 2, width: '100%' },
  statBar:  { alignSelf: 'stretch', marginTop: 4 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6, marginLeft: 4 },
  sectionHead: { marginTop: 6, marginLeft: 4 },

  statCol: { flex: 1, gap: 3, alignItems: 'center' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },

  heroValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 2 },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 },
  wantedRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  timerWell: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, gap: 1 },

  emptyBox: { alignItems: 'center', gap: 10, paddingVertical: 8 },

  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  bottomPad: { height: 24 },

  // Stat tile luxury 3D styles
  statTileCard: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
    gap: 8,
  },
  statTileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statTileEyebrow: {
    letterSpacing: 0.5,
    fontWeight: '800',
  },
  statTileLvlRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  statTileVal: {
    fontSize: 18,
    lineHeight: 20,
    fontWeight: '900',
  },
  statLvlBadge: {
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(30, 41, 59, 0.08)',
  },
  statTileProgressWrap: {
    gap: 3,
  },
  statProgressLabel: {
    fontSize: 9,
  },
  statBar3D: {
    width: '100%',
  },
  statMilestoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statMilestoneText: {
    fontSize: 9,
    fontWeight: '700',
  },

  // Energy Core Box
  energyCoreBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFDF9',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FDE047',
    borderBottomWidth: 3.5,
    borderBottomColor: '#EAB308',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  energyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  energyLabel: {
    letterSpacing: 0.5,
    fontWeight: '800',
  },
  energyValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },

  // Crime Inset Stat Pods
  crimeStatGrid: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
  },
  crimeStatPod: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    alignItems: 'center',
    gap: 2,
  },
  crimeStatPodPayout: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
    borderBottomColor: '#86EFAC',
  },
  crimeStatPodEnergy: {
    backgroundColor: '#FEFCE8',
    borderColor: '#FEF08A',
    borderBottomColor: '#FDE047',
  },
  crimeStatPodXP: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderBottomColor: '#93C5FD',
  },
  crimeStatEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  crimeStatLabel: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  statWarningAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
  },

  // Stat Perks 3D Styles
  perkList: {
    gap: 8,
    marginTop: 4,
  },
  perkCard: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
    gap: 6,
  },
  perkCardLocked: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderBottomColor: '#94A3B8',
  },
  perkMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  perkTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activePerkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  perkReqBox: {
    alignItems: 'center',
  },
  perkProgressBarWrap: {
    marginTop: 2,
    paddingHorizontal: 2,
  },
  mt2: {
    marginTop: 2,
  },
});
