import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Shield, Swords, Users, Wheat } from 'lucide-react-native';
import { useIsFocused } from '@react-navigation/native';
import { useScreenNow } from '../../context/ClockContext';
import { useGameStore } from '../../store/gameStore';
import { resolveMaterial, glyphOn } from '../../theme/skin';
import { statCellStyle } from '../ui/StatStrip';
import { Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Surface3D, Modal3D, Icon3D, HeroPortrait, TroopPortrait, T3D, Value, ValueSm, Caption, Label, type MaterialName, type InkRole, type GlyphName, type PortraitFlourish } from '../ui3d';
import { Icons, type IconName } from '../../theme/icons';
import { fmt } from '../../theme/tokens';
import { TROOP_CATALOG, TROOP_BY_ID, COMBAT_CLASSES, COUNTER_MATRIX, trainingDurationSec, counterHint, type TroopClassId, type CombatClassId } from '../../data/troops';
import { WARDEN_HOME_DEFENSE, type ArmyComposition } from '../../data/combat';
import { barracksQueueSlots, MAX_BARRACKS_LEVEL, MAX_QUEUE_SLOTS } from '../../data/facilities';
import { WARLORD_CATALOG } from '../../data/warlords';
import { formatArmyModifier } from '../../data/armyDoctrine';
import { ArmySectionCard, ArmySectionTile } from './ArmySectionCard';
import { type ThreatLevel } from '../../data/warRoom';
import { type TrainingBatch } from '../../store/slices/armySlice';
import { MAX_ACTIVE_HEROES, type HeroDef, type HeroRarity } from '../../data/heroes';
import { isShieldedUntil } from '../../data/shield';
import { t } from '../../i18n';
import { LocalizedMessage as GameLocalizedMessage } from '../../i18n/LocalizedText';
import { LocalizedMessage as GameLocalizedMessage2 } from '../../i18n/LocalizedText';
import { s } from './armyStyles';




/**
 * Counts, not currency — power, troops and supplies must not render as $, and
 * must not carry cents either.
 *
 * Stripping the prefix off `fmt` was only half the job: its `abs < 1` branch
 * returns `toFixed(2)`, which is right for a cash balance and wrong for a
 * headcount — the Reports tab rendered "0.00" under "FALLEN". Below 1000 a
 * count is just its own digits; above that the K/M/B tiers still read better.
 */
export const fmtN = (n: number) => {
  const v = Math.round(n);
  return Math.abs(v) < 1000 ? v.toLocaleString() : fmt(v, { noPrefix: true });
};

/** The `green` accent's own rim/edge, for the keyline on an equipped card. */
export const GREEN = resolveMaterial('green');

/** Renders a data-driven IconName field. Every catalog icon goes through this. */
export function DataIcon({ icon, size = 20, color = '#FFFFFF' }: { icon: IconName; size?: number; color?: string }) {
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
export const TROOP_GLYPH: Record<TroopClassId, GlyphName> = {
  infantry: 'helmet',
  ranged:   'crosshair',
  raider:   'dagger',
  guard:    'shield',
  spy: 'spy',
  heavy: 'shield',
  air: 'plane',
};

/** A troop-class glyph at any size, always from the class's own material. */
export function TroopIcon3D({ id, size = 20, material }: {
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
export const WARLORD_TIER_GLYPH: Record<number, GlyphName> = {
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
export const RESEARCH_GLYPH: Record<string, GlyphName> = {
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
export const RESEARCH_EFFECT_BLURB: Record<string, string> = {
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
export const SECTION_GLYPH: Record<string, GlyphName> = {
  barracks: 'helmet',
  hospital: 'medal',
  war:      'army',
  research: 'research',
  heroes:   'crown',
};

/** Share-of-available presets in the attack planner. */
export const FORCE_PRESETS = [0.25, 0.5, 0.75, 1] as const;

/** ±10% of what you hold, so a big roster isn't a hundred taps. */
export const stepFor = (have: number) => Math.max(1, Math.floor(have / 10));

/** `+18%` / `—` — a combat multiplier as the bonus it represents. */
export const pctMod = formatArmyModifier;

/** Threat verdict → the skin's own risk ramp. See data/warRoom.ts. */
export const THREAT_MATERIAL: Record<ThreatLevel, MaterialName> = {
  walkover: 'green', favoured: 'teal', even: 'gold',
  hard: 'orange', suicide: 'red', unknown: 'slate',
};
export const THREAT_INK: Record<ThreatLevel, InkRole> = {
  walkover: 'good', favoured: 'good', even: 'warn',
  hard: 'warn', suicide: 'bad', unknown: 'soft',
};
export const THREAT_GLYPH: Record<ThreatLevel, GlyphName> = {
  walkover: 'crown', favoured: 'shield', even: 'crosshair',
  hard: 'warning', suicide: 'warning', unknown: 'eye',
};

/** Warlord id → tier, so the card can pick its escalation glyph. */
export const TIER_OF: Record<string, number> = Object.fromEntries(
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
export const RARITY_FLOURISH: Record<HeroRarity, PortraitFlourish> = {
  rare: 'none', epic: 'spokes', legendary: 'burst',
};

/**
 * The handle a hero is known by, for places too narrow for the full name —
 * the 3 equip bays, the swap button, the results strip. Quoted nickname if
 * they have one ("Two-Time"), otherwise the surname, which is what actually
 * distinguishes "Iron Marta Kessler" from "Dana Volkov" in 90px.
 */
export function shortName(def: HeroDef): string {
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
export const STAT_MAX = {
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
export type Section = 'barracks' | 'hospital' | 'war' | 'research' | 'heroes';

export interface SectionDef {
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
export const SECTIONS: SectionDef[] = [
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

export const SECTION_LABEL: Record<Section, string> = {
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
export const TIER_MATERIAL: Record<number, MaterialName> = {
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
export function actionMaterial(enabled: boolean, accent: MaterialName = 'green'): MaterialName {
  return enabled ? accent : 'dim';
}

// ── Shared bits ──────────────────────────────────────────────────────────────
import { fmtDuration } from '../../utils/formatDuration';
export { fmtDuration };

/**
 * Live countdown. Deliberately its own component so the ticking clock only
 * re-renders this label — calling useScreenNow() at screen level would re-render
 * every list on the Army screen once a second, and this screen has four
 * concurrent timer sources.
 */
export function Countdown({
  target, prefix = '', ink = 'soft', size = 11,
}: { target: number; prefix?: string; ink?: InkRole; size?: number }) {
  const now = useScreenNow();
  return <Caption size={size} ink={ink} numberOfLines={1}>{prefix}{fmtDuration(target - now)}</Caption>;
}

export function Cell({ value, label, ink = 'primary', wrapLabel = false }: { value: string; label: string; ink?: InkRole; wrapLabel?: boolean }) {
  return (
    // Plain content: every caller sits inside a StatStrip, which draws the one well.
    <View style={statCellStyle}>
      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label localize size={wrapLabel ? 8 : 9} align="center" numberOfLines={wrapLabel ? 2 : 1}
        containerStyle={wrapLabel ? { minHeight: 22, justifyContent: 'center', alignSelf: 'stretch' } : undefined}>{label}</Label>
    </View>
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
export function Chip({ label, material = 'slate', compact = false }: {
  label: string; material?: MaterialName; compact?: boolean;
}) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false}
      contentStyle={compact ? s.chipCompact : s.chip}>
      <T3D localize variant="label" size={compact ? 8 : 9} stroke={0} numberOfLines={1}>{label}</T3D>
    </Surface3D>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: string }) {
  return (
    <View style={s.sectionRow}>
      <T3D localize variant="heading" size={15} containerStyle={s.shrink} numberOfLines={1}>{title}</T3D>
      {!!action && <Caption localize size={11}>{action}</Caption>}
    </View>
  );
}

export function CompositionRow({ army, empty = '—' }: { army: ArmyComposition; empty?: string }) {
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
export const QUANTITY_PRESETS = [10, 50, 100] as const;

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
export function Stepper({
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
              material={reachable ? (value === p ? 'green' : 'blue') : 'dim'}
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
        <IconBtn3D icon={<Icons.minus size={14} color="#FFFFFF" />} size={30} material={value > 0 ? 'blue' : 'dim'} disabled={value <= 0}
          accessibilityLabel={`Fewer, minus ${step}`}
          onPress={() => onChange(Math.max(0, value - step))} />
        <View style={s.stepperVal}>
          <Value size={16} align="center" numberOfLines={1} adjustsFontSizeToFit>
            {value.toLocaleString()}
          </Value>
        </View>
        <IconBtn3D icon={<Icons.plus size={14} color="#FFFFFF" />} size={30} material={value < max ? 'blue' : 'dim'} disabled={value >= max}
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
export function BatchProgress({
  completesAt, totalMs, material = 'gold',
}: { completesAt: number; totalMs: number; material?: MaterialName }) {
  const now = useScreenNow(1000);
  const remaining = Math.max(0, completesAt - now);
  const pct = totalMs > 0 ? Math.min(1, Math.max(0, 1 - remaining / totalMs)) : 1;
  return <Bar3D value={pct} material={material} height={10} style={s.mt6} />;
}

/** A disabled button showing a live "ready in Xm" countdown as its own label. */
export function CooldownButton({ readyAt }: { readyAt: number }) {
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
export function QueueRow({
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
export function QueueProgress({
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
export function QueueCapacity({ free, lockedTiers }: { free: number; lockedTiers: number[] }) {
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
export function tierForQueueSlot(n: number): number {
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
export function MatchupPill({ id, good }: { id: CombatClassId; good: boolean }) {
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
export function CounterHintRow({ id }: { id: TroopClassId }) {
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
export const ResourceStockRow = memo(function ResourceStockRow() {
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

export function EmptyIn({ seconds }: { seconds: number }) {
  useScreenNow(1000);
  return <ValueSm localize size={12} ink="bad"><GameLocalizedMessage2 message={"Stockpile empty in {{v1}}"} values={{v1: (fmtDuration(seconds * 1000))}} /></ValueSm>;
}

/** A green "+95 bunks" style delta between the current tier and the next. */
export function DeltaChip({ from, to, fmtVal, lowerIsBetter = false }: {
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
export function FacilityCard({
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
export function ArmyIntroModal() {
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

/**
 * The Army landing opens on a COMMAND banner (docs/UI_BRIEF.md rule 4): power as
 * the hero number on a deep field gradient, with troops, food, net food and the
 * raid shield as chips. It was a pale four-number strip that read like a table,
 * plus a separate shield card that pushed the sections down by a full panel.
 */
export function ArmyHero() {
  const armyPower        = useGameStore(st => st.armyPower);
  const troopsInBarracks = useGameStore(st => st.troopsInBarracks);
  const supplies         = useGameStore(st => st.supplies);
  const suppliesPerSec   = useGameStore(st => st.suppliesPerSec);
  const armyUpkeepPerSec = useGameStore(st => st.armyUpkeepPerSec);
  const shieldUntilFn    = useGameStore(st => st.shieldUntil);
  const now = useScreenNow(60_000);
  const until = shieldUntilFn();
  const shielded = isShieldedUntil(until, now);

  const net = suppliesPerSec() - armyUpkeepPerSec();
  const netColor = net > 0 ? HERO_INK.good : net < 0 ? HERO_INK.bad : HERO_INK.soft;
  const netText = `${net >= 0 ? '+' : ''}${Math.abs(net) < 10 ? net.toFixed(1).replace(/\.0$/, '') : fmtN(net)}/s`;

  return (
    <View style={s.heroWrap}>
      <View style={hero.card} testID="army-hero">
        <LinearGradient pointerEvents="none" colors={['#465A3C', '#2A3A2C', '#1B261E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={hero.crest}><Swords size={92} color="#FFFFFF" strokeWidth={1.2} /></View>
        <T3D localize variant="caption" size={10.5} stroke={0} color={HERO_INK.money} style={hero.eyebrow}>Army power</T3D>
        <T3D variant="value" size={30} stroke={0} color={HERO_INK.primary} style={hero.power} numberOfLines={1}>{fmtN(armyPower())}</T3D>
        <View style={hero.chips}>
          <HeroChip icon={<Users size={13} color={HERO_INK.primary} />} text={t('{{v1}} troops', { v1: fmtN(troopsInBarracks()) })} />
          <HeroChip icon={<Wheat size={13} color={HERO_INK.money} />} text={t('{{v1}} food', { v1: fmtN(Math.floor(supplies)) })} />
          <HeroChip text={netText} color={netColor} />
          {shielded && <HeroChip icon={<Shield size={13} color="#9FD3F4" />} text={t('Shield {{v1}}', { v1: fmtDuration(until! - now) })} color="#CFE8F7" />}
        </View>
      </View>
    </View>
  );
}

const HERO_INK = { primary: '#F6EFDA', soft: '#B9C8B4', money: '#F4CF7E', good: '#98E0AE', bad: '#F3A58C' } as const;

function HeroChip({ icon, text, color = HERO_INK.primary }: { icon?: React.ReactNode; text: string; color?: string }) {
  return <View style={hero.chip}>{icon}<T3D size={12} stroke={0} color={color} numberOfLines={1} style={hero.chipText}>{text}</T3D></View>;
}

const hero = StyleSheet.create({
  card: { borderRadius: 18, overflow: 'hidden', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', borderTopColor: 'rgba(255,255,255,0.24)', backgroundColor: '#22301F' },
  crest: { position: 'absolute', right: -8, top: -6, opacity: 0.09 },
  eyebrow: { fontFamily: 'Nunito_800ExtraBold', letterSpacing: 0.4 },
  power: { fontFamily: 'Nunito_900Black', fontVariant: ['tabular-nums'], lineHeight: 36 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  chipText: { fontFamily: 'Nunito_800ExtraBold', fontVariant: ['tabular-nums'] },
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 1 — BARRACKS
// ═════════════════════════════════════════════════════════════════════════════
export function NextUp({ at, verb }: { at: number; verb: string }) {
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
export function StarvationBanner() {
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
                ? 'Food exhausted — troops are deserting'
                : <GameLocalizedMessage message={"Food runs out in {{v1}}"} values={{v1: (fmtDuration(secondsLeft * 1000))}} />}
            </ValueSm>
            <Caption localize size={11} numberOfLines={2}><GameLocalizedMessage2 message={"Your army eats {{v1}}/s more than the empire makes. Buy property or dismiss troops."} values={{v1: ((-net).toFixed(1))}} /></Caption>
          </View>
        </View>
      </Panel>
    </View>
  );
}

export function SectionTile({ def, stats, badge, nextUp, onPress, wide }: {
  def: SectionDef; stats: { val: string; ink: InkRole; lbl: string }[]; badge?: number;
  nextUp?: { at: number; verb: string }; onPress: () => void; wide?: boolean;
}) {
  return <ArmySectionTile title={def.title} tag={def.badge} description={def.desc} wide={wide}
    glyph={SECTION_GLYPH[def.id] ?? 'army'} material={def.material} stats={stats} badge={badge}
    nextUp={nextUp ? <NextUp at={nextUp.at} verb={nextUp.verb} /> : undefined} onPress={onPress} />;
}

export function SectionCard({ def, stats, badge, nextUp, onPress }: {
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
