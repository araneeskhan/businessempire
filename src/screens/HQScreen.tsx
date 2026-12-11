import React, { useState, useRef, memo, useCallback, useMemo } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { DistrictScreen, DistrictStats } from '../components/town/DistrictScreen';
import {HeadquartersDistrict} from '../components/districts/ExecutiveDistricts';
import {useFacilityBack,useFacilityRoute} from '../components/districts/FacilityDistrict';
import {useDirectEntryBack} from '../hooks/useDirectEntryBack';
import { useNavigation } from '@react-navigation/native';
import { useScreenNow } from '../context/ClockContext';
import { CommandTab } from '../components/CommandTab';
import { PropertyWorkProgress } from '../components/PropertyWorkProgress';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import {
  useGameStore, ADVISOR_CATALOG, RESEARCH_CATALOG, ECONOMIC_PHASES,
  PRESTIGE_UPGRADES, GLOBAL_UPGRADES,
} from '../store/gameStore';
import { useFocusSection } from '../lib/navFocus';
import { ActionCue } from '../components/ActionCue';
import { FeatureGuide } from '../components/FeatureGuide';
import { useGuidedView } from '../hooks/useGuidedView';
import { ProgressiveTabs } from '../components/ProgressiveTabs';
import { AdvancedOptions } from '../components/AdvancedOptions';
import { AdRescueButton } from '../components/AdRescueButton';
import { useBannerPlacement } from '../hooks/useBannerPlacement';
import { RESEARCH_RUSH_MS } from '../data/adBoosts';
import { ResearchDef, type EconomicPhase } from '../data/research';
import { researchBenefits, researchMultiplier, researchProjectQuote } from '../data/researchProgress';
import { PrestigeUpgradeDef } from '../data/prestigeUpgrades';
import { useToast } from '../components/ui';
import {
  Tabs3D, Panel, Well, Btn3D, Bar3D, Slot3D, Surface3D, Icon3D,
  T3D, Value, ValueSm, BodyBold, Caption, Label,
  materialForColor, glyphOn, useInk,
  type MaterialName, type InkRole, type GlyphName,
} from '../components/ui3d';
import { Icons, type IconName } from '../theme/icons';
import { fmt, fmtMult } from '../theme/tokens';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";
import { toNumberSafe } from '../lib/num';



type Tab = 'command' | 'economy' | 'advisors' | 'research' | 'upgrades' | 'legacy';

/** Which `NotifFocus` values name a tab on THIS screen. See useFocusSection. */
const HQ_FOCUS = new Set<string>(['command', 'economy', 'advisors', 'research', 'upgrades', 'legacy']);

/** Boost durations by research tier (ms) — must match researchSlice.ts's BOOST_MS. */
const BOOST_DURATION_MS: Record<number, number> = {
  1: 3 * 3_600_000,
  2: 5 * 3_600_000,
  3: 8 * 3_600_000,
};

/**
 * Short names for the five business-cycle pips.
 *
 * ⚠️ Two defects in one line. The row printed `phase.label.split(' ')[0]`, so
 * "Market Peak" rendered as **"Market"** — the word carrying the meaning was
 * the one thrown away — and "Contraction" still overflowed its cell anyway
 * (measured 65px of text in a 62px cell at 360dp). Keying the table on
 * `EconomicPhase` makes a new phase a compile error rather than a silent clip.
 * Every value is ≤ 9 characters.
 */
const CYCLE_SHORT: Record<EconomicPhase, string> = {
  expansion:   'Growth',
  peak:        'Peak',
  contraction: 'Slowdown',
  trough:      'Recession',
  recovery:    'Recovery',
};

/**
 * ⚠️ The five cycle pips were `EmojiIcon` BITMAPS — the compare-them-in-a-row
 * case the nav-icon note in CLAUDE.md documents, in its purest form.
 *
 * The row is five phases of ONE cycle, read side by side, and the single fact
 * a player takes from it is which way the economy is pointing. What shipped
 * was a green bar-chart PNG, a detective, a warning triangle, a boxed "1" and
 * a second bar chart — five unrelated pictures at five different effective
 * sizes (each PNG's own aspect ratio under `resizeMode: contain`), one of them
 * repeated, and none of them carrying direction.
 *
 * These read as a sequence now: rise → top → fall → bottom → rise again, with
 * `trendingDown` authored for the pair. Keyed on `EconomicPhase` so a new
 * phase is a compile error rather than a silent fallback, exactly like
 * `CYCLE_SHORT` above.
 */
export const CYCLE_GLYPH: Record<EconomicPhase, GlyphName> = {
  expansion:   'trending',
  peak:        'crown',
  contraction: 'trendingDown',
  trough:      'warning',
  recovery:    'sparkle',
};

const TIER_MATERIAL: Record<number, MaterialName> = { 1: 'blue', 2: 'purple', 3: 'gold' };
const TIER_LABEL: Record<number, string> = {
  1: 'Tier 1 — Foundations',
  2: 'Tier 2 — Advanced Systems',
  3: 'Tier 3 — Breakthroughs',
};

const PRESTIGE_TIER_MATERIAL: Record<number, MaterialName> = { 1: 'blue', 2: 'purple', 3: 'orange', 4: 'gold' };
const PRESTIGE_TIER_LABEL: Record<number, string> = {
  1: 'Tier 1 — Foundations',
  2: 'Tier 2 — Specializations',
  3: 'Tier 3 — Convergence',
  4: 'Tier 4 — Pinnacle',
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function useCountdown(targetMs: number) {
  const now = useScreenNow();
  return Math.max(0, targetMs - now);
}

function fmtDuration(ms: number) {
  const s = Math.ceil(ms / 1000);
  if (s <= 0)   return '0s';
  if (s < 60)   return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

// ── Shared presentation ───────────────────────────────────────────────────────

/** A recessed KPI cell. */
function Cell({ value, label, ink = 'primary' }: { value: string; label: string; ink?: InkRole }) {
  return (
    <Well style={s.flex1} contentStyle={s.cell}>
      <Value localize size={13} ink={ink} align="center" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{value}</Value>
      <Label localize size={9} align="center" numberOfLines={2}>{label}</Label>
    </Well>
  );
}

/** Small material-tinted status chip. */
function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D localize variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

/**
 * A summary pod — the accent tile that heads the C-Suite and R&D tabs.
 *
 * ⚠️ All five of these were hand-rolled: a bare `<View>` carrying a raw-hex
 * `backgroundColor` / `borderColor` / `borderBottomColor` triple picked by a
 * manual `isDark ? {…} : {…}` branch, fourteen of them across the two tabs.
 * That is the one thing skin v1 exists to stop — a flat tinted rectangle with
 * a fake bottom border is not the five-layer sandwich every other raised
 * element in the app is made of, so the pods read as stickers pasted onto a
 * lit screen, and a material retune moved every button in the tab while
 * leaving them behind.
 *
 * Each pod also carried a status `Chip` that repeated its own value word for
 * word — "IDLE" over "Ready for Tech", "3 ACTIVE" over "3 Boosted", "ACTIVE"
 * over "-25% Cost". Dropping it is what makes three pods fit across 360dp:
 * eyebrow plus chip measured 118px into a 92px content box.
 */
function StatPod({
  material, glyph, label, value,
}: { material: MaterialName; glyph: GlyphName; label: string; value: string }) {
  return (
    <Surface3D material={material} radius={12} depth={3} stroke={1.5} style={s.flex1} contentStyle={s.podBox}>
      <View style={s.podHead}>
        <Icon3D name={glyph} size={13} material={glyphOn(material)} flat />
        <T3D localize variant="label" size={8} stroke={0} numberOfLines={2} containerStyle={s.shrink}>{label}</T3D>
      </View>
      <ValueSm localize size={15} numberOfLines={2} adjustsFontSizeToFit>{value}</ValueSm>
    </Surface3D>
  );
}

/** Icon + copy notice, used for the various inline states. */
function Notice({
  icon, material, title, subtitle,
}: { icon: IconName; material: MaterialName; title: string; subtitle?: string }) {
  const Ic = Icons[icon];
  return (
    <Panel padding={12}>
      <View style={s.row}>
        <Slot3D size={38} material={material} icon={<Ic size={18} color="#FFFFFF" />} />
        <View style={s.shrink}>
          <ValueSm localize size={13} numberOfLines={2}>{title}</ValueSm>
          {!!subtitle && <Caption localize size={11} numberOfLines={2}>{subtitle}</Caption>}
        </View>
      </View>
    </Panel>
  );
}

function SectionTitle({ title, action }: { title: string; action?: string }) {
  return (
    <View style={s.sectionRow}>
      <T3D localize variant="heading" size={15} containerStyle={s.shrink} numberOfLines={2}>{title}</T3D>
      {!!action && <Caption localize size={11}>{action}</Caption>}
    </View>
  );
}

// ── Hero ──────────────────────────────────────────────────────────────────────
const HQHero = memo(function HQHero() {
  const navigation = useNavigation<any>();
  const economicPhase   = useGameStore(st => st.economicPhase);
  const activeDecision = useGameStore(st => st.activeCeoEvent);
  const incomePerSecond = useGameStore(st => st.incomePerSecond);
  const reputation      = useGameStore(st => st.reputation);
  const prestigeTokens  = useGameStore(st => st.prestigeTokens);

  const phaseDef = ECONOMIC_PHASES[economicPhase];
  const ips = toNumberSafe(incomePerSecond());
  const repInk: InkRole = reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad';
  const phaseMult = phaseDef.incomeMult >= 1
    ? `+${Math.round((phaseDef.incomeMult - 1) * 100)}%`
    : `${Math.round((phaseDef.incomeMult - 1) * 100)}%`;

  return (
    <View style={s.heroWrap}>
      <DistrictStats items={[{value:CYCLE_SHORT[economicPhase],label:phaseMult},{value:`${fmt(ips)}/s`,label:'Income',ink:'good'},
        {value:String(Math.round(reputation)),label:'Reputation',ink:repInk},{value:String(prestigeTokens),label:'Tokens',ink:'money'}]} />
      {activeDecision && (
        <Panel padding={12} title="Decision pending" headerTone="orange" style={{ marginTop: 10 }}>
          <Value localize size={14}>{activeDecision.title}</Value>
          <Caption localize size={11} numberOfLines={2} style={{ marginTop: 4, marginBottom: 10 }}>
            {activeDecision.situation}
          </Caption>
          <Btn3D label="Review decision" size="sm" material="orange" fullWidth
            onPress={() => navigation.navigate('Dashboard',{view:'town'})} />
        </Panel>
      )}
    </View>
  );
});

// ── ADVISORS (C-SUITE) ────────────────────────────────────────────────────────
/**
 * Department + accent for each seat.
 *
 * ⚠️ This table used to carry a `renderIcon: (isDark) => <Icons.crown size={22}
 * color="#FFFFFF" />` per advisor — ten `createImageGameIcon` BITMAPS in a
 * scrolling list of cards read side by side, which is exactly the case the
 * nav-icon note in CLAUDE.md documents: `resizeMode: contain` makes the
 * on-screen glyph size a function of each PNG's own aspect ratio and baked-in
 * transparent margin, and the `color` prop is ignored outright. `AdvisorDef`
 * has carried a `glyph: AdvisorGlyph` field the whole time and this table
 * simply bypassed it, so the data said one thing and the screen drew another.
 * The `isDark` parameter every signature took was never read by a single
 * implementation.
 */
const ADVISOR_META: Record<string, { material: MaterialName; department: string }> = {
  ceo:          { material: 'gold',   department: 'EXECUTIVE LEADERSHIP' },
  cfo:          { material: 'green',  department: 'CORPORATE FINANCE' },
  cmo:          { material: 'purple', department: 'BRAND & GROWTH' },
  cto:          { material: 'blue',   department: 'TECH & R&D' },
  risk:         { material: 'teal',   department: 'RISK & COMPLIANCE' },
  acquisitions: { material: 'orange', department: 'M&A & VENTURES' },
  economist:    { material: 'purple', department: 'MACRO STRATEGY' },
  cdo:          { material: 'gold',   department: 'ENTERPRISE DATA' },
  clo:          { material: 'teal',   department: 'GLOBAL LOGISTICS' },
  vp_transport: { material: 'blue',   department: 'FLEET OPERATIONS' },
};

const ADVISOR_FALLBACK = { material: 'purple' as MaterialName, department: 'CORPORATE MANAGEMENT' };

const AdvisorCard = memo(function AdvisorCard({
  advisor,
  hired,
  onHire,
}: {
  advisor: (typeof ADVISOR_CATALOG)[number];
  hired: boolean;
  onHire: (advisor: (typeof ADVISOR_CATALOG)[number]) => void;
}) {
  const canAfford = useGameStore(st => {
    const m = st.money;
    return typeof m === 'number' ? m >= advisor.cost : (m as any).gte?.(advisor.cost) ?? false;
  });
  const meta = ADVISOR_META[advisor.id] ?? ADVISOR_FALLBACK;

  return (
    <Panel
      key={advisor.id}
      padding={12}
      bodyStyle={s.cardBody}
      headerTone={meta.material}
      title={advisor.name}
      titleIcon={<Icon3D name={advisor.glyph} size={20} material={glyphOn(meta.material)} />}
      titleRight={hired ? <Chip label="HIRED" material="green" /> : undefined}
    >
      <View style={s.eyebrowRow}>
        <Label size={8} ink="muted" numberOfLines={1} containerStyle={s.shrink}>{meta.department}</Label>
        <Caption localize size={11} numberOfLines={1}>{advisor.title}</Caption>
      </View>

      <Well contentStyle={s.insetBox}>
        <View style={s.insetRow}>
          <Icon3D name="sparkle" size={13} material="green" flat />
          <ValueSm size={12} ink="good" containerStyle={s.shrink} numberOfLines={2}>
            {advisor.bonus}
          </ValueSm>
        </View>
        <View style={s.insetSplit}>
          <View style={s.insetRow}>
            <Icon3D name="clock" size={12} material="red" flat />
            <Label localize size={8} ink="bad">Salary</Label>
          </View>
          <ValueSm localize size={12} ink="bad"><GameLocalizedMessage2 message={"{{v1}} / min"} values={{v1: (fmt(advisor.monthlySalary))}} /></ValueSm>
        </View>
      </Well>

      {hired ? (
        <Well contentStyle={s.statusRow}>
          <Icon3D name="crown" size={14} material="gold" flat />
          <T3D localize variant="label" size={9} ink="good" stroke={0}>On the board · buffs active</T3D>
        </Well>
      ) : (
        <Btn3D
          label={`Hire ${advisor.name.split(' ').slice(-1)[0]}`}
          sublabel={canAfford ? fmt(advisor.cost) : `Need ${fmt(advisor.cost)}`}
          material={canAfford ? meta.material : 'dim'}
          size="md"
          fullWidth
          muted={!canAfford}
          haptic="success"
          onPress={() => onHire(advisor)}
        />
      )}
    </Panel>
  );
});

const AdvisorsTab = memo(function AdvisorsTab() {
  const hiredAdvisors = useGameStore(st => st.hiredAdvisors);
  const hireAdvisor   = useGameStore(st => st.hireAdvisor);
  const toast         = useToast();

  const totalSalary = ADVISOR_CATALOG
    .filter(a => hiredAdvisors.includes(a.id))
    .reduce((sum, a) => sum + a.monthlySalary, 0);

  const isFullBoard = hiredAdvisors.length === ADVISOR_CATALOG.length;

  const handleHire = useCallback((advisor: (typeof ADVISOR_CATALOG)[number]) => {
    if (hireAdvisor(advisor.id)) {
      toast.show({
        variant: 'success',
        title: `${advisor.name} Hired!`,
        subtitle: `${advisor.title} joined your executive board.`,
      });
    } else {
      toast.show({ variant: 'error', title: 'Insufficient funds' });
    }
  }, [hireAdvisor, toast]);

  const renderAdvisor = useCallback(({ item: advisor }: { item: (typeof ADVISOR_CATALOG)[number] }) => {
    const hired = hiredAdvisors.includes(advisor.id);
    return <AdvisorCard advisor={advisor} hired={hired} onHire={handleHire} />;
  }, [hiredAdvisors, handleHire]);

  return (
    <FlashList
      data={ADVISOR_CATALOG}
      keyExtractor={advisor => advisor.id}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <>
          <View style={s.podRow}>
            <StatPod
              material={isFullBoard ? 'gold' : 'blue'}
              glyph="user"
              label="Board seats"
              value={`${hiredAdvisors.length} / ${ADVISOR_CATALOG.length}`}
            />
            <StatPod
              material={totalSalary > 0 ? 'red' : 'slate'}
              glyph="money"
              label="Payroll / min"
              value={totalSalary > 0 ? `-${fmt(totalSalary)}` : '$0'}
            />
          </View>

          {isFullBoard && (
            <Surface3D material="gold" radius={10} depth={3} stroke={1.5} contentStyle={s.bannerBox}>
              <Icon3D name="crown" size={20} material={glyphOn('gold')} />
              <View style={s.shrink}>
                <ValueSm localize size={12}>FULL C-SUITE ASSEMBLED</ValueSm>
                <Caption localize size={10}>Every seat is filled — the board is running at maximum synergy.</Caption>
              </View>
            </Surface3D>
          )}
        </>
      }
      renderItem={renderAdvisor}
      ListFooterComponent={<View style={s.bottomPad} />}
    />
  );
});

// ── RESEARCH (R&D) ───────────────────────────────────────────────────────────
/**
 * The department line under each node's name.
 *
 * ⚠️ This table used to carry a `renderIcon` per node — sixteen
 * `createImageGameIcon` BITMAPS in three tier lists read side by side, which is
 * the compare-them-in-a-row case the nav-icon note in CLAUDE.md documents. Two
 * pairs of them were also literally the same picture: `autonomous_fleet` and
 * `fleet_telematics` both drew `Icons.truck`, `quantum_computing` and
 * `automation` both drew `Icons.cpu`. `ResearchDef` has carried a
 * `glyph: ResearchGlyph` field the whole time, which separates all four
 * (`wheel`/`truck`, `brain`/`terminal`) — this table simply bypassed it, so the
 * data said one thing and the screen drew another.
 */
const RESEARCH_CATEGORY: Record<string, string> = {
  accounting:         'FINANCIAL OPS',
  market_research:    'MARKET INTEL',
  hr_training:        'WORKFORCE',
  lean_ops:           'PROCESS OPT',
  ai_analytics:       'ARTIFICIAL INTEL',
  automation:         'ROBOTICS & AUTO',
  market_algorithms:  'QUANT TRADING',
  supply_chain:       'SUPPLY CHAIN',
  fleet_telematics:   'FLEET TELEMETRY',
  route_optimization: 'DISPATCH AI',
  autonomous_fleet:   'AUTONOMOUS TRANSIT',
  hyperlogistics:     'HYPERLOOP & AIR',
  quantum_computing:  'QUANTUM TECH',
  global_network:     'GLOBAL SYNERGY',
  dark_pool:          'INSTITUTIONAL',
  singularity:        'SINGULARITY TITAN',
};

function BoostCountdown({ node }: { node: any }) {
  const now = useScreenNow();
  const activeBoosts = useGameStore(s => s.activeBoosts);
  const remaining = Math.max(0, (activeBoosts[node.id] ?? 0) - now);
  const totalMs   = BOOST_DURATION_MS[node.tier];
  const boostPct  = remaining / totalMs;

  return (
    <View>
      <Bar3D value={boostPct} material="green" height={12} />
      <Caption localize size={10} ink="good" style={s.mt4}><GameLocalizedMessage2 message={"Full effect / {{v1}} remaining"} values={{v1: (fmtDuration(remaining))}} /></Caption>
    </View>
  );
}

const ResearchNodeCard = memo(function ResearchNodeCard({
  node, prereqsMet, activeResearch, cost, durationMs
}: {
  node: ResearchDef;
  prereqsMet: boolean;
  activeResearch: any;
  cost: number;
  durationMs: number;
}) {
  const activeBoosts = useGameStore(s => s.activeBoosts);
  const completedResearch = useGameStore(s => s.completedResearch);
  const startResearch = useGameStore(s => s.startResearch);
  const toast = useToast();
  // We can just use Date.now() here for checking if it's expired/boosted initially,
  // but to update the UI when it expires, we DO need a ticking clock IF it's currently boosted.
  const isBoostedRaw = (activeBoosts[node.id] ?? 0) > Date.now();
  // We tick every 1s if boosted, else we don't tick!
  const now = useScreenNow(isBoostedRaw ? 1000 : 60000);

  const boosted    = (activeBoosts[node.id] ?? 0) > now;
  const expired    = completedResearch.includes(node.id) && !boosted;
  const isRunning  = activeResearch?.id === node.id;
  const locked     = !prereqsMet;
  const slotBusy   = !!activeResearch && !isRunning;

  const canStart = useGameStore(s => {
    const isAffordable = typeof s.money === 'number' ? s.money >= cost : (s.money as any).gte?.(cost) ?? false;
    return !activeResearch && prereqsMet && isAffordable;
  });

  const material: MaterialName = locked ? 'dim'
    : boosted ? 'green'
    : expired ? 'teal'
    : isRunning ? 'blue'
    : TIER_MATERIAL[node.tier];

  let btnLabel = 'Start research';
  if (locked)         btnLabel = 'Prerequisites needed';
  else if (slotBusy)  btnLabel = 'Lab occupied';
  else if (!canStart) btnLabel = 'Insufficient funds';
  else if (boosted)   btnLabel = 'Refresh boost';
  else if (expired)   btnLabel = 'Refresh full effect';

  return (
    <Panel
      padding={12}
      bodyStyle={s.cardBody}
      headerTone={material}
      titleIcon={
        <View style={s.band}>
          <Icon3D
            name={locked ? 'locked' : node.glyph}
            size={18}
            material={glyphOn(material)}
          />
          <T3D variant="label" size={9} stroke={0} numberOfLines={1} containerStyle={s.shrink}>
            {RESEARCH_CATEGORY[node.id] ?? 'RESEARCH LAB'}
          </T3D>
        </View>
      }
      titleRight={
        <>
          {boosted   && <Chip label="BOOSTED" material="green" />}
          {expired   && <Chip label="LEARNED" material="teal" />}
          {isRunning && <Chip label="IN LAB" material="blue" />}
          <Chip label={`T${node.tier}`} material={TIER_MATERIAL[node.tier]} />
        </>
      }
    >
      <Value localize size={16} numberOfLines={2}>{node.name}</Value>

      <Well contentStyle={s.insetBox}>
        <View style={s.insetRow}>
          <Icon3D name="sparkle" size={13} material="green" flat />
          <ValueSm localize size={12} ink="good" containerStyle={s.shrink} numberOfLines={2}>
            {node.description}
          </ValueSm>
        </View>
        <View style={s.insetSplit}>
          <View style={s.insetRow}>
            <Icon3D name="clock" size={12} material="slate" flat />
            <Caption size={10}>{fmtDuration(durationMs)} {completedResearch.includes(node.id) ? 'refresh' : 'research'}</Caption>
          </View>
          <View style={s.insetRow}>
            <Icon3D name="bolt" size={12} material="orange" flat />
            <Caption localize size={10} ink="warn"><GameLocalizedMessage2 message={"{{v1}} boost"} values={{v1: (fmtDuration(BOOST_DURATION_MS[node.tier]))}} /></Caption>
          </View>
        </View>
      </Well>
      {completedResearch.includes(node.id) && <Caption localize size={11} ink="good"><GameLocalizedMessage2 message={"Permanent: {{v1}}"} values={{v1: (researchBenefits(node))}} /></Caption>}

      {/* Prerequisites */}
      {!boosted && !expired && !isRunning && node.requires.length > 0 && (
        <View style={s.reqRow}>
          <Caption localize size={10}>Requires:</Caption>
          {node.requires.map(req => {
            const r = RESEARCH_CATALOG.find(x => x.id === req);
            const isMet = completedResearch.includes(req);
            return (
              <Chip
                key={req}
                label={r?.name ?? req}
                material={isMet ? 'green' : 'slate'}
              />
            );
          })}
        </View>
      )}

      {/* Boost Countdown */}
      {boosted && <BoostCountdown node={node} />}

      {/* Start Action */}
      {!isRunning && (
        <Btn3D
          label={btnLabel}
          sublabel={canStart ? fmt(cost) : locked || slotBusy ? undefined : `Need ${fmt(cost)}`}
          material={canStart ? (boosted ? 'green' : expired ? 'gold' : TIER_MATERIAL[node.tier]) : 'dim'}
          size="md"
          fullWidth
          disabled={!canStart}
          haptic="success"
          onPress={() => {
            if (!canStart) return;
            const ok = startResearch(node.id);
            if (ok) {
              toast.show({
                variant: 'success',
                title: `Research Started: ${node.name}`,
                subtitle: `Completes in ${fmtDuration(durationMs)} / full effect lasts ${fmtDuration(BOOST_DURATION_MS[node.tier])}`,
              });
            }
          }}
        />
      )}
    </Panel>
  );
});

function ActiveResearchPod({ activeResearch }: { activeResearch: any }) {
  const now = useScreenNow();
  const researchRemaining = Math.max(0, (activeResearch?.completesAt ?? 0) - now);
  return (
    <StatPod
      material={activeResearch ? 'blue' : 'gold'}
      glyph="research"
      label="Lab status"
      value={activeResearch ? fmtDuration(researchRemaining) : 'Idle'}
    />
  );
}

const ResearchTab = memo(function ResearchTab() {
  const completedResearch = useGameStore(st => st.completedResearch);
  const activeBoosts      = useGameStore(st => st.activeBoosts);
  const activeResearch    = useGameStore(st => st.activeResearch);
  const hiredAdvisors     = useGameStore(st => st.hiredAdvisors);
  const purchasedPrestigeUpgrades = useGameStore(st => st.purchasedPrestigeUpgrades);
  const industryDiscount = useGameStore(st => st.getDomesticIndustryBuffs?.().techResearchDiscount ?? 0);
  const megatechReputation = useGameStore(st => st.factionReputation?.megatech ?? 0);
  const cancelResearch    = useGameStore(st => st.cancelResearch);
  const now   = useScreenNow(1000);
  const toast = useToast();

  const researchRemaining = Math.max(0, (activeResearch?.completesAt ?? 0) - now);
  const isComplete = activeResearch !== null && researchRemaining <= 0;

  const quoteContext = { completedResearch, hiredAdvisors, purchasedPrestigeUpgrades, industryDiscount, megatechReputation };
  const quoteFor = (r: ResearchDef) => researchProjectQuote(r, quoteContext);
  const totalDiscount = quoteFor(RESEARCH_CATALOG[0]).discount;

  const boostedIds = completedResearch.filter(id => (activeBoosts[id] ?? 0) > now);
  const expiredIds = completedResearch.filter(id => (activeBoosts[id] ?? 0) <= now);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.podRow}>
        {/* An IDLE lab is unspent throughput, so it wears the attention accent
            and the busy one wears the neutral "in progress" blue — the rule the
            Command board states ("`idle` is not a synonym for `ok`"). What
            shipped had it backwards: idle was GREEN, which reads as "all fine,
            nothing to do here". */}
        <ActiveResearchPod activeResearch={activeResearch} />
        <StatPod
          material={totalDiscount > 0 ? 'green' : 'slate'}
          glyph="ledger"
          label="R&D discount"
          value={totalDiscount > 0 ? `-${Math.round(totalDiscount * 100)}%` : 'None'}
        />
        <StatPod
          material={boostedIds.length > 0 ? 'purple' : 'slate'}
          glyph="bolt"
          label="Running buffs"
          value={`${boostedIds.length} / ${RESEARCH_CATALOG.length}`}
        />
      </View>

      {/* ── Active Lab Chamber ── */}
      {activeResearch && (() => {
        const def = RESEARCH_CATALOG.find(r => r.id === activeResearch.id);
        if (!def) return null;
        const total   = activeResearch.durationMs ?? quoteFor(def).durationMs;
        const elapsed = Math.max(0, total - researchRemaining);
        const pct     = Math.min(1, elapsed / total);
        const material: MaterialName = isComplete ? 'green' : 'blue';

        return (
          <Panel
            title={isComplete ? 'Breakthrough ready' : 'In the lab'}
            titleIcon={<Icon3D name="research" size={20} material={glyphOn(material)} />}
            titleRight={<Chip label={isComplete ? 'Done' : fmtDuration(researchRemaining)} material={material} />}
            headerTone={material}
            padding={12}
            bodyStyle={s.cardBody}
          >
            <View style={s.eyebrowRow}>
              <Label size={8} ink="muted" numberOfLines={1} containerStyle={s.shrink}>
                {RESEARCH_CATEGORY[def.id] ?? 'RESEARCH LAB'}
              </Label>
              <Chip label={`TIER ${def.tier}`} material={TIER_MATERIAL[def.tier]} />
            </View>

            <Value localize size={17} numberOfLines={2}>{def.name}</Value>
            <Bar3D value={pct} material={material} height={16} />

            {isComplete ? (
              <Caption localize size={11} align="center" ink="good"><GameLocalizedMessage2 message={"Applying on the next tick — boost lasts {{v1}}"} values={{v1: (fmtDuration(BOOST_DURATION_MS[def.tier] ?? 0))}} /></Caption>
            ) : (
              <>
              {/* Buys back up to 30 minutes of a wait that ends on its own.
                  Never below a second from now: a project pulled into the past
                  would complete with no completion path having run. */}
              <AdRescueButton
                boost="researchRush"
                material="blue"
                size="sm"
                label={researchRemaining > RESEARCH_RUSH_MS
                  ? "Rush the lab — skip 30 minutes"
                  : "Rush the lab — finish it now"}
                sublabel="Cuts the wait, keeps the result"
                successTitle="Lab rushed"
                successSubtitle="Overtime paid. The project moved forward 30 minutes."
              />
              <Btn3D
                label="Abort research"
                sublabel="No refund"
                material="red"
                size="sm"
                fullWidth
                style={s.mt8}
                onPress={() => {
                  cancelResearch();
                  toast.show({ variant: 'warning', title: 'Research cancelled', subtitle: `${def.name} — cost forfeited` });
                }}
              />
              </>
            )}
          </Panel>
        );
      })()}

      {/* ── Active Boosts ── */}
      {boostedIds.length > 0 && (
        <>
          <SectionTitle title="Active R&D Boosts" action={`${boostedIds.length} running`} />
          {boostedIds.map(id => {
            const def = RESEARCH_CATALOG.find(r => r.id === id);
            if (!def) return null;
            const remaining = Math.max(0, (activeBoosts[id] ?? 0) - now);
            const totalMs   = BOOST_DURATION_MS[def.tier] ?? 2 * 3_600_000;
            const pct       = Math.max(0, remaining / totalMs);
            const barMat: MaterialName =
              remaining < totalMs * 0.25 ? 'red' : remaining < totalMs * 0.5 ? 'gold' : 'green';

            return (
              <Panel
                key={id}
                padding={12}
                bodyStyle={s.cardBody}
                headerTone="green"
                title={def.name}
                titleIcon={<Icon3D name={def.glyph} size={20} material={glyphOn('green')} />}
                titleRight={<Chip label={fmtDuration(remaining)} material={barMat} />}
              >
                <Caption localize size={11} numberOfLines={2}>{def.description}</Caption>
                <Bar3D value={pct} material={barMat} height={12} />
              </Panel>
            );
          })}
        </>
      )}

      {expiredIds.length > 0 && (
        <Notice
          icon="research"
          material="teal"
          title={`${expiredIds.length} permanent knowledge benefit${expiredIds.length > 1 ? 's' : ''}`}
          subtitle={expiredIds.map(id => RESEARCH_CATALOG.find(r => r.id === id)?.name).filter(Boolean).join(', ')}
        />
      )}

      {/* ── Tiers ── */}
      {([1, 2, 3] as const).map(tier => {
        const tierNodes   = RESEARCH_CATALOG.filter(r => r.tier === tier);
        const unlocked    = tierNodes.filter(r => completedResearch.includes(r.id)).length;

        return (
          <View key={tier} style={s.tierBlock}>
            <SectionTitle
              title={TIER_LABEL[tier]}
              action={`${unlocked}/${tierNodes.length} unlocked`}
            />

            {tierNodes.map(node => {
              const prereqsMet = node.requires.every(req => completedResearch.includes(req));
              const quote = quoteFor(node);

              return (
                <ResearchNodeCard
                  key={node.id}
                  node={node}
                  prereqsMet={prereqsMet}
                  activeResearch={activeResearch}
                  cost={quote.cost}
                  durationMs={quote.durationMs}
                />
              );
            })}
          </View>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ── ECONOMY ───────────────────────────────────────────────────────────────────
const CharityDonateButton = memo(function CharityDonateButton({
  lastDonationAt,
  donateGain,
  donateToCharity,
}: {
  lastDonationAt: number;
  donateGain: number;
  donateToCharity: (amt: number) => boolean;
}) {
  const toast = useToast();
  const isCoolingDown = Date.now() - lastDonationAt < 300_000;
  const now = useScreenNow(isCoolingDown ? 1000 : 60_000);
  const donateCooldownMs = Math.max(0, 300_000 - (now - lastDonationAt));
  const canAfford = useGameStore(st => {
    const m = st.money;
    return typeof m === 'number' ? m >= 50_000 : (m as any).gte?.(50_000) ?? false;
  });

  return (
    <Btn3D
      label={donateCooldownMs > 0 ? fmtDuration(donateCooldownMs) : 'Donate $50K'}
      sublabel={donateCooldownMs > 0 ? 'Recharging' : `+${donateGain} rep`}
      material="blue"
      size="sm"
      style={s.flex1}
      muted={!canAfford || donateCooldownMs > 0}
      onPress={() => {
        const ok = donateToCharity(50_000);
        if (ok) toast.show({ variant: 'success', title: `+${donateGain} Reputation`, subtitle: 'Donation complete' });
      }}
    />
  );
});

const PRCampaignButton = memo(function PRCampaignButton({
  lastPRCampaignAt,
  runPRCampaign,
}: {
  lastPRCampaignAt: number;
  runPRCampaign: () => boolean;
}) {
  const toast = useToast();
  const isCoolingDown = Date.now() - lastPRCampaignAt < 900_000;
  const now = useScreenNow(isCoolingDown ? 1000 : 60_000);
  const prCooldownMs = Math.max(0, 900_000 - (now - lastPRCampaignAt));
  const canAfford = useGameStore(st => {
    const m = st.money;
    return typeof m === 'number' ? m >= 600_000 : (m as any).gte?.(600_000) ?? false;
  });

  return (
    <Btn3D
      label={prCooldownMs > 0 ? fmtDuration(prCooldownMs) : 'PR Campaign'}
      sublabel={prCooldownMs > 0 ? 'Recharging' : '$600K · +20 rep'}
      material="blue"
      size="sm"
      style={s.flex1}
      muted={!canAfford || prCooldownMs > 0}
      onPress={() => {
        const ok = runPRCampaign();
        if (ok) toast.show({ variant: 'success', title: '+20 Reputation', subtitle: 'PR campaign launched' });
        else    toast.show({ variant: 'error', title: 'Cannot launch', subtitle: 'Need $600,000' });
      }}
    />
  );
});

const ReputationPanel = memo(function ReputationPanel() {
  const reputation       = useGameStore(st => st.reputation);
  const lastDonationAt   = useGameStore(st => st.lastDonationAt);
  const lastPRCampaignAt = useGameStore(st => st.lastPRCampaignAt);
  const donateToCharity  = useGameStore(st => st.donateToCharity);
  const runPRCampaign    = useGameStore(st => st.runPRCampaign);

  const repInk: InkRole = reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad';
  const repLabel = reputation >= 80 ? 'Excellent' : reputation >= 60 ? 'Good' : reputation >= 40 ? 'Fair' : reputation >= 20 ? 'Poor' : 'Critical';
  const repMaterial: MaterialName = reputation >= 70 ? 'green' : reputation >= 40 ? 'gold' : 'red';

  const diminish = Math.max(0.1, 1 - reputation / 100);
  const donateGain = Math.round(Math.min(20, Math.floor(50_000 / 5_000)) * diminish * 10) / 10;

  return (
    <Panel padding={12} headerTone={repMaterial}>
      <View style={s.row}>
        <Slot3D size={48} material={repMaterial} icon={
          reputation >= 70 ? <Icons.trophy size={22} color="#FFFFFF" /> : reputation >= 40 ? <Icons.star size={22} color="#FFFFFF" /> : <Icons.warning size={22} color="#FFFFFF" />
        } />
        <View style={s.shrink}>
          <Label localize>Corporate Reputation</Label>
          <T3D variant="hero" size={22} ink={repInk}>{Math.round(reputation)}<T3D variant="caption" size={13} stroke={0}> /100</T3D></T3D>
          <Caption localize size={12} ink={repInk}><GameLocalizedMessage2 message={"{{v1}} · {{v2}} income mult"} values={{v1: (repLabel), v2: (fmtMult(0.5 + reputation / 100))}} /></Caption>
        </View>
      </View>
      <Bar3D value={reputation / 100} material={repMaterial} height={16} style={s.mt10} />
      <View style={s.actionRow}>
        <CharityDonateButton
          lastDonationAt={lastDonationAt}
          donateGain={donateGain}
          donateToCharity={donateToCharity}
        />
        <PRCampaignButton
          lastPRCampaignAt={lastPRCampaignAt}
          runPRCampaign={runPRCampaign}
        />
      </View>
    </Panel>
  );
});

const PhasePanel = memo(function PhasePanel({
  economicPhase,
  economicPhaseEndsAt,
}: {
  economicPhase: EconomicPhase;
  economicPhaseEndsAt: number;
}) {
  const now = useScreenNow(1000);
  const phaseRemaining = Math.max(0, economicPhaseEndsAt - now);
  const phaseDef       = ECONOMIC_PHASES[economicPhase];
  const nextPhaseDef   = ECONOMIC_PHASES[phaseDef.next];
  const phaseMaterial = materialForColor(phaseDef.color, 'blue');
  const phasePct = Math.max(0, phaseDef.durationSec * 1000 - phaseRemaining) / (phaseDef.durationSec * 1000);

  return (
    <Panel
      title={phaseDef.label}
      titleIcon={<Icon3D name={CYCLE_GLYPH[economicPhase]} size={20} material="paper" flat />}
      headerTone={phaseMaterial}
      padding={12}
    >
      <View style={s.row}>
        <View style={s.shrink}>
          <Label localize size={9}>Current phase</Label>
          <Caption localize size={12} numberOfLines={2}>{phaseDef.description}</Caption>
        </View>
        <View style={s.alignEnd}>
          <Label localize size={9}>Mult</Label>
          <Value size={18} ink={phaseDef.incomeMult >= 1 ? 'good' : 'bad'}>
            {phaseDef.incomeMult >= 1 ? '+' : ''}{Math.round((phaseDef.incomeMult - 1) * 100)}%
          </Value>
        </View>
      </View>

      <Bar3D
        value={phasePct}
        material={phaseMaterial}
        height={18}
        label={fmtDuration(phaseRemaining)}
        style={s.mt10}
      />

      <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
        <Well style={s.flex1} contentStyle={{ alignItems: 'center', paddingVertical: 4 }}>
          <Label localize size={8}>Fed Rate</Label>
          <ValueSm size={11} ink="primary">{(phaseDef.fedRate * 100).toFixed(1)}%</ValueSm>
        </Well>
        <Well style={s.flex1} contentStyle={{ alignItems: 'center', paddingVertical: 4 }}>
          <Label localize size={8}>Property Mkdn</Label>
          <ValueSm localize size={11} ink={phaseDef.propertyDiscount > 0 ? 'good' : 'muted'}>
            {phaseDef.propertyDiscount > 0 ? `-${Math.round(phaseDef.propertyDiscount * 100)}%` : 'Standard'}
          </ValueSm>
        </Well>
        <Well style={s.flex1} contentStyle={{ alignItems: 'center', paddingVertical: 4 }}>
          <Label localize size={8}>Safe Haven</Label>
          <ValueSm localize size={11} ink={phaseDef.safeHavenBonus > 1 ? 'good' : 'muted'}>
            {phaseDef.safeHavenBonus > 1 ? <GameLocalizedMessage message={"{{v1}}× Gold"} values={{v1: (phaseDef.safeHavenBonus.toFixed(1))}} /> : '1.0×'}
          </ValueSm>
        </Well>
      </View>

      <View style={s.nextRow}>
        <Caption localize size={11}>Next:</Caption>
        <Icon3D name={CYCLE_GLYPH[nextPhaseDef.id]} size={13}
          material={materialForColor(nextPhaseDef.color, 'blue')} flat />
        <Caption localize size={11}>{nextPhaseDef.label}</Caption>
      </View>
    </Panel>
  );
});

const ResearchMultiplierRow = memo(function ResearchMultiplierRow({
  completedResearch,
  activeBoosts,
}: {
  completedResearch: string[];
  activeBoosts: Record<string, number>;
}) {
  const now = useScreenNow(5000);
  const activeBoostCount = completedResearch.filter(id => (activeBoosts[id] ?? 0) > now).length;
  const researchIncomeMult = completedResearch.reduce((acc: number, id: string) => {
    const r = RESEARCH_CATALOG.find(x => x.id === id);
    return acc * researchMultiplier(r?.incomeMult, activeBoosts[id], now);
  }, 1);

  return (
    <MultRow label={`Research (${completedResearch.length} learned / ${activeBoostCount} boosted)`} value={fmtMult(researchIncomeMult)} active={researchIncomeMult > 1} />
  );
});

const ForeclosureDealCard = memo(function ForeclosureDealCard({
  deal,
  onBuy,
}: {
  deal: { id: string; propertyId: string; propertyName: string; discountPct: number; originalCost: number; discountedCost: number; claimed: boolean };
  onBuy: (id: string, name: string, orig: number, disc: number) => void;
}) {
  const canAfford = useGameStore(st => {
    const m = st.money;
    return typeof m === 'number' ? m >= deal.discountedCost : (m as any).gte?.(deal.discountedCost) ?? false;
  });
  const purchase = useGameStore(st => st.pendingPropertyPurchases[deal.propertyId]);
  const repair = useGameStore(st => st.propertyRefurbishments[deal.propertyId]);
  const upgrade = useGameStore(st => st.propertyUpgrades[deal.propertyId]);

  return (
    <Panel key={deal.id} padding={12} style={{ marginBottom: 8 }}>
      <View style={s.row}>
        <View style={s.shrink}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <BodyBold size={13}>{deal.propertyName}</BodyBold>
            <Chip label={`-${Math.round(deal.discountPct * 100)}% OFF`} material="gold" />
          </View>
          <Caption localize size={11} style={s.mt4}><GameLocalizedMessage2 message={"Mkt: {{v1}} · Deal: {{v2}}"} values={{v1: (fmt(deal.originalCost)), v2: (fmt(deal.discountedCost))}} /></Caption>
        </View>
        <Btn3D
          material={deal.claimed ? 'slate' : canAfford ? 'gold' : 'dim'}
          size="sm"
          label={purchase ? 'CLOSING' : deal.claimed ? 'ACQUIRED' : repair ? 'REPAIRING' : upgrade ? 'UPGRADING' : 'ACQUIRE'}
          disabled={deal.claimed || !!purchase || !!repair || !!upgrade || !canAfford}
          onPress={() => onBuy(deal.id, deal.propertyName, deal.originalCost, deal.discountedCost)}
        />
      </View>
      <PropertyWorkProgress propertyId={deal.propertyId} />
    </Panel>
  );
});

const EconomyTab = memo(function EconomyTab() {
  const { guided } = useGuidedView();
  const economicPhase       = useGameStore(st => st.economicPhase);
  const economicPhaseEndsAt = useGameStore(st => st.economicPhaseEndsAt);
  const incomePerSecond     = useGameStore(st => st.incomePerSecond);
  const hiredAdvisors       = useGameStore(st => st.hiredAdvisors);
  const completedResearch   = useGameStore(st => st.completedResearch);
  const activeBoosts        = useGameStore(st => st.activeBoosts);
  const foreclosureDeals    = useGameStore(st => st.foreclosureDeals);
  const buyForeclosureDeal  = useGameStore(st => st.buyForeclosureDeal);
  const toast               = useToast();

  const handleBuyDeal = useCallback((id: string, propertyName: string, originalCost: number, discountedCost: number) => {
    const ok = buyForeclosureDeal(id);
    if (ok) {
      toast.show({
        variant: 'success',
        title: `Closing started: ${propertyName}`,
        subtitle: `Saved ${fmt(originalCost - discountedCost)} · ownership activates after handover`,
      });
    } else {
      toast.show({ variant: 'warning', title: 'Deal unavailable', subtitle: 'Check cash, expiry and current property work' });
    }
  }, [buyForeclosureDeal, toast]);

  const phaseDef       = ECONOMIC_PHASES[economicPhase];
  const ips = toNumberSafe(incomePerSecond());

  const CYCLE = [
    ECONOMIC_PHASES.expansion, ECONOMIC_PHASES.peak,
    ECONOMIC_PHASES.contraction, ECONOMIC_PHASES.trough, ECONOMIC_PHASES.recovery,
  ];

  const currentIdx = CYCLE.findIndex(p => p.id === economicPhase);

  const advisorIncomeMult = hiredAdvisors.reduce((acc: number, id: string) => {
    const a = ADVISOR_CATALOG.find(x => x.id === id);
    return acc * (a?.incomeMult ?? 1);
  }, 1);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {/* Reputation — always shown; Guided view used to move it inside the fold below. */}
      <ReputationPanel />

      {/* Phase */}
      <PhasePanel economicPhase={economicPhase} economicPhaseEndsAt={economicPhaseEndsAt} />

      {/* Distressed Foreclosure Fire-Sales (Only during recession or if deals active) */}
      {foreclosureDeals.length > 0 && (
        <>
          <SectionTitle title="🏛️ Distressed Foreclosure Fire-Sales" action="Recession Opportunity" />
          {foreclosureDeals.map(deal => (
            <ForeclosureDealCard key={deal.id} deal={deal} onBuy={handleBuyDeal} />
          ))}
        </>
      )}

      {/* Business cycle */}
      <AdvancedOptions key={guided ? 'guided-economy' : 'full-economy'} initiallyOpen={!guided}>
      <SectionTitle title="Business Cycle" />
      <Panel padding={12}>
        <View style={s.cycleRow}>
          {CYCLE.map((phase, i) => {
            const isCurrent = phase.id === economicPhase;
            const isPast    = i < currentIdx;
            return (
              <View key={phase.id} style={s.cycleCell}>
                {/*
                  A phase you have not reached yet is not LOCKED — the cycle
                  rotates on its own and every pip is guaranteed. `dim` means
                  "locked / unaffordable" in skin.ts, so the upcoming half of
                  the cycle read as unearnable. `slate` is "not now".
                */}
                <Slot3D
                  size={isCurrent ? 40 : 32}
                  material={isCurrent || isPast ? materialForColor(phase.color, 'blue') : 'slate'}
                  selected={isCurrent}
                  icon={<Icon3D name={CYCLE_GLYPH[phase.id]} size={isCurrent ? 20 : 16}
                    material={isCurrent || isPast ? materialForColor(phase.color, 'blue') : 'slate'} flat />}
                />
                <Label size={8} align="center" ink={isCurrent ? 'primary' : 'muted'} numberOfLines={1}>
                  {CYCLE_SHORT[phase.id]}
                </Label>
                <ValueSm size={11} ink={phase.incomeMult >= 1 ? 'good' : 'bad'}>
                  {phase.incomeMult >= 1 ? '+' : ''}{Math.round((phase.incomeMult - 1) * 100)}%
                </ValueSm>
              </View>
            );
          })}
        </View>
      </Panel>

      {/* Tips */}
      <SectionTitle title={`Strategy for ${phaseDef.label}`} />
      <Panel flush>
        {getTips(economicPhase).map((tip, i) => (
          <Panel.Row key={tip.text} first={i === 0}>
            <View style={s.tipRow}>
              <Icon3D name={tip.glyph} size={18} material={tip.material} />
              <Caption size={12} containerStyle={s.shrink} style={s.shrink}>{tip.text}</Caption>
            </View>
          </Panel.Row>
        ))}
      </Panel>

      {/* Multipliers */}
      <SectionTitle title="Active Multipliers" />
      <Panel flush>
        <MultRow first label="Economic Cycle"                             value={fmtMult(phaseDef.incomeMult)} active />
        <MultRow       label={`Advisors (${hiredAdvisors.length} hired)`} value={fmtMult(advisorIncomeMult)}   active={advisorIncomeMult > 1} />
        <ResearchMultiplierRow completedResearch={completedResearch} activeBoosts={activeBoosts} />
        <Panel.Row>
          <View style={s.rowBetween}>
            <Label localize>Income / sec</Label>
            <Value size={18} ink="money">{fmt(ips)}</Value>
          </View>
        </Panel.Row>
      </Panel>
      </AdvancedOptions>

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

function MultRow({ label, value, active = true, first }: {
  label: string; value: string; active?: boolean; first?: boolean;
}) {
  const ink = useInk();
  return (
    <Panel.Row first={first}>
      <View style={s.rowBetween}>
        <View style={s.multLabel}>
          <View style={[s.multDot, { backgroundColor: active ? ink.good : ink.muted }]} />
          <Caption size={12} ink={active ? 'soft' : 'muted'}>{label}</Caption>
        </View>
        <ValueSm size={14} ink={active ? 'good' : 'muted'}>{value}</ValueSm>
      </View>
    </Panel.Row>
  );
}

interface Tip { glyph: GlyphName; material: MaterialName; text: string }

/**
 * ⚠️ Glyph + material, not an emoji string.
 *
 * These were `EmojiIcon` bitmaps, and a three-row advice list is compared top
 * to bottom: 💰 rendered as a full-colour PNG at its own aspect ratio while
 * ⚠️ and 🛡️ fell back to pale grey vectors, so the row a player should read
 * FIRST (the warning) looked like the least important one on the panel. The
 * material now carries the tip's tone — gold for "spend", orange/red for
 * "careful", blue/green for "prepare" — so the list ranks itself.
 *
 * Keyed on `EconomicPhase`: a new phase is a compile error rather than a
 * silently empty strategy panel, matching `CYCLE_SHORT` and `CYCLE_GLYPH`.
 */
function getTips(phase: EconomicPhase): Tip[] {
  const tips: Record<EconomicPhase, Tip[]> = {
    expansion: [
      { glyph: 'property',     material: 'indigo', text: 'Growth is steady — invest in properties now to maximise milestone bonuses.' },
      { glyph: 'trending',     material: 'green',  text: 'Buy stocks aggressively; rising markets amplify gains.' },
      { glyph: 'research',     material: 'purple', text: 'Good time to start long research projects before the peak.' },
    ],
    peak: [
      { glyph: 'money',        material: 'gold',   text: 'Income is at maximum. Prioritise expensive upgrades and research right now.' },
      { glyph: 'warning',      material: 'orange', text: 'Peak is brief — contraction is next. Sell overvalued stocks soon.' },
      { glyph: 'shield',       material: 'blue',   text: 'Consider hiring the Chief Risk Officer before the downturn hits.' },
    ],
    contraction: [
      { glyph: 'warning',      material: 'orange', text: 'Slow down property purchases — prices stay fixed but income is shrinking.' },
      { glyph: 'research',     material: 'purple', text: "Use this time to complete research so you're ready for recovery." },
      { glyph: 'trendingDown', material: 'red',    text: 'Sell stocks or hold — avoid buying into a falling market.' },
    ],
    trough: [
      { glyph: 'store',        material: 'teal',   text: 'Recession = best time to buy properties cheaply and prepare for the boom.' },
      { glyph: 'target',       material: 'blue',   text: 'Focus on milestone goals — even small income matters at low multipliers.' },
      { glyph: 'brain',        material: 'purple', text: 'Hire advisors now — their bonuses will amplify the upcoming recovery.' },
    ],
    recovery: [
      { glyph: 'sparkle',      material: 'green',  text: 'Markets stabilising — begin buying properties to maximise expansion gains.' },
      { glyph: 'trending',     material: 'teal',   text: 'Good entry point for stocks before expansion lifts prices.' },
      { glyph: 'research',     material: 'purple', text: 'Start Tier-2 research now — results will land during the next expansion.' },
    ],
  };
  return tips[phase] ?? [];
}

// ── UPGRADES ──────────────────────────────────────────────────────────────────
const UPGRADE_CATEGORY: Record<string, string> = {
  better_contracts:   'COMMERCIAL CONTRACTS',
  efficient_ops:      'OPERATIONAL EFFICIENCY',
  advanced_analytics: 'BUSINESS ANALYTICS',
  ai_management:      'AI MANAGEMENT',
  monopoly_power:     'MARKET MONOPOLY',
  quantum_finance:    'QUANTUM SYSTEMS',
};

const UpgradeCard = memo(function UpgradeCard({
  u,
  i,
  done,
  isNext,
}: {
  u: typeof GLOBAL_UPGRADES[0];
  i: number;
  done: boolean;
  isNext: boolean;
}) {
  const buy   = useGameStore(st => st.buyGlobalUpgrade);
  const toast = useToast();
  const canBuy = useGameStore(st => {
    if (!isNext) return false;
    return typeof st.money === 'number' ? st.money >= u.cost : (st.money as any).gte?.(u.cost) ?? false;
  });
  const material: MaterialName = done ? 'green' : isNext ? 'blue' : 'dim';

  return (
    <Panel
      key={u.id}
      padding={12}
      bodyStyle={s.cardBody}
      headerTone={material}
      title={u.name}
      titleIcon={<Icon3D name={u.glyph} size={20} material={glyphOn(material)} />}
      titleRight={
        done ? <Chip label="OWNED" material="green" />
          : isNext ? <Chip label="NEXT" material="blue" />
          : <Chip label="LOCKED" material="dim" />
      }
    >
      <View style={s.eyebrowRow}>
        <Label size={8} ink="muted" numberOfLines={1} containerStyle={s.shrink}>
          {UPGRADE_CATEGORY[u.id] ?? 'ENTERPRISE TECH'}
        </Label>
        <Caption localize size={11}><GameLocalizedMessage2 message={"Step {{v1}} of {{v2}}"} values={{v1: (i + 1), v2: (GLOBAL_UPGRADES.length)}} /></Caption>
      </View>

      <Well contentStyle={s.insetBox}>
        <View style={s.insetRow}>
          <Icon3D name="sparkle" size={13} material="green" flat />
          <ValueSm localize size={12} ink="good" containerStyle={s.shrink} numberOfLines={2}><GameLocalizedMessage2 message={"{{v1}} to all income, permanently"} values={{v1: (fmtMult(u.multiplier))}} /></ValueSm>
        </View>
      </Well>

      {done ? (
        <Well contentStyle={s.statusRow}>
          <Icon3D name="star" size={14} material="gold" flat />
          <T3D localize variant="label" size={9} ink="good" stroke={0}><GameLocalizedMessage2 message={"Active permanently · {{v1}} to all assets"} values={{v1: (fmtMult(u.multiplier))}} /></T3D>
        </Well>
      ) : (
        <Btn3D
          label={isNext ? 'Acquire upgrade' : 'Finish the previous step'}
          sublabel={isNext ? (canBuy ? fmt(u.cost) : `Need ${fmt(u.cost)}`) : undefined}
          material={canBuy ? 'blue' : 'dim'}
          size="md"
          fullWidth
          disabled={!canBuy}
          haptic="success"
          onPress={() => {
            if (!canBuy) return;
            const ok = buy(u.id);
            if (ok) toast.show({ variant: 'success', title: `${u.name} purchased`, subtitle: `${fmtMult(u.multiplier)} to all income, permanently` });
            else    toast.show({ variant: 'error', title: 'Cannot buy', subtitle: 'Not enough money' });
          }}
        />
      )}
    </Panel>
  );
});

const UpgradesTab = memo(function UpgradesTab() {
  const purchased = useGameStore(st => st.purchasedUpgrades);
  const totalDone = purchased.length;
  const maxed     = totalDone === GLOBAL_UPGRADES.length;

  const totalMultiplier = GLOBAL_UPGRADES
    .filter(u => purchased.includes(u.id))
    .reduce((acc, u) => acc * u.multiplier, 1);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.podRow}>
        <StatPod material="blue" glyph="trending" label="Global multiplier" value={fmtMult(totalMultiplier)} />
        <StatPod
          material={maxed ? 'gold' : 'slate'}
          glyph="upgrade"
          label="Steps owned"
          value={`${totalDone} / ${GLOBAL_UPGRADES.length}`}
        />
      </View>

      {GLOBAL_UPGRADES.map((u: typeof GLOBAL_UPGRADES[0], i: number) => {
        const done   = purchased.includes(u.id);
        const isNext = !done && GLOBAL_UPGRADES.slice(0, i).every(
          (g: typeof GLOBAL_UPGRADES[0]) => purchased.includes(g.id),
        );
        return <UpgradeCard key={u.id} u={u} i={i} done={done} isNext={isNext} />;
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ── LEGACY (PRESTIGE) ─────────────────────────────────────────────────────────
const PRESTIGE_CATEGORY: Record<string, string> = {
  golden_touch:       'INCOME ESSENCE',
  scientific_legacy:  'R&D VELOCITY',
  bulk_buyer:         'ACQUISITION POWER',
  respected_name:     'REPUTATION',
  milestone_mastery:  'MILESTONE SPEED',
  dynasty_seed:       'STARTING CAPITAL',
  diplomatic_network: 'WORLD DIPLOMACY',
  dynasty_legacy:     'DYNASTY OVERDRIVE',
  quantum_mastery:    'QUANTUM SINGULARITY',
  empire_eternal:     'EMPIRE PINNACLE',
  endless_legacy:     'ENDLESS TRANSCENDENCE',
};

const LegacyTab = memo(function LegacyTab() {
  const prestigeTokens = useGameStore(st => st.prestigeTokens);
  const purchased      = useGameStore(st => st.purchasedPrestigeUpgrades);
  const buy            = useGameStore(st => st.buyPrestigeUpgrade);
  const prestigeCount  = useGameStore(st => st.prestigeCount);
  const toast          = useToast();

  const uniqueOwned = new Set(purchased).size;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.podRow}>
        <StatPod
          material={prestigeTokens > 0 ? 'gold' : 'slate'}
          glyph="gem"
          label="Tokens"
          value={String(prestigeTokens)}
        />
        <StatPod
          material={uniqueOwned > 0 ? 'purple' : 'slate'}
          glyph="trophy"
          label="Legacy tree"
          value={`${uniqueOwned} / ${PRESTIGE_UPGRADES.length}`}
        />
        <StatPod
          material={prestigeCount > 0 ? 'blue' : 'slate'}
          glyph="upgrade"
          label="Resets"
          value={`${prestigeCount}×`}
        />
      </View>

      {/* Prestige Notice */}
      {prestigeCount === 0 ? (
        <Notice
          icon="info"
          material="blue"
          title="Legacy unlocks after your first Prestige reset"
          subtitle="Tokens earned from resetting your empire are spent here on permanent, game-changing passive bonuses."
        />
      ) : (
        <Notice
          icon="gem"
          material="gold"
          title={`Dynasty active · ${prestigeCount} Prestige Reset${prestigeCount > 1 ? 's' : ''}`}
          subtitle="Purchased upgrades persist through all future resets."
        />
      )}

      {/* ── Tiers ── */}
      {([1, 2, 3, 4] as const).map(tier => {
        const tierNodes   = PRESTIGE_UPGRADES.filter(u => u.tier === tier);
        const ownedCount  = tierNodes.filter(u => purchased.includes(u.id)).length;

        return (
          <View key={tier} style={s.tierBlock}>
            <SectionTitle
              title={PRESTIGE_TIER_LABEL[tier]}
              action={`${ownedCount}/${tierNodes.length} acquired`}
            />

            {tierNodes.map(node => {
              const count = purchased.filter(id => id === node.id).length;
              const level = count;
              const cost  = node.tokenCost;
              const owned = count > 0;
              const locked = !node.requires.every(req => purchased.includes(req));
              const canAfford = prestigeTokens >= cost;

              return (
                <Panel
                  key={node.id}
                  padding={12}
                  bodyStyle={s.cardBody}
                  headerTone={owned ? 'gold' : locked ? 'dim' : PRESTIGE_TIER_MATERIAL[node.tier]}
                  title={node.name}
                  titleIcon={<Icon3D name={node.glyph} size={20} material={glyphOn(owned ? 'gold' : PRESTIGE_TIER_MATERIAL[node.tier])} />}
                  titleRight={
                    node.repeatable && level > 0 ? <Chip label={`LV ${level} · ∞`} material="gold" />
                      : owned ? <Chip label="OWNED" material="gold" />
                      : locked ? <Chip label="LOCKED" material="dim" />
                      : <Chip label={`T${node.tier}`} material={PRESTIGE_TIER_MATERIAL[node.tier]} />
                  }
                >
                  <View style={s.eyebrowRow}>
                    <Label size={8} ink="muted" numberOfLines={1} containerStyle={s.shrink}>
                      {PRESTIGE_CATEGORY[node.id] ?? 'LEGACY BUFF'}
                    </Label>
                    <Caption localize size={11}><GameLocalizedMessage message={"Tier {{v1}}"} values={{v1: (node.tier)}} /></Caption>
                  </View>

                  <Value localize size={16} numberOfLines={2}>{node.description}</Value>

                  {/* Prerequisites */}
                  {locked && node.requires.length > 0 && (
                    <View style={s.reqRow}>
                      <Caption localize size={10}>Requires:</Caption>
                      {node.requires.map(req => {
                        const r = PRESTIGE_UPGRADES.find(x => x.id === req);
                        const isMet = purchased.includes(req);
                        return (
                          <Chip
                            key={req}
                            label={r?.name ?? req}
                            material={isMet ? 'green' : 'slate'}
                          />
                        );
                      })}
                    </View>
                  )}

                  {/* Action Button */}
                  {!locked && (!owned || node.repeatable) && (
                    <Btn3D
                      label={node.repeatable && level > 0 ? `Ascend to Lv ${level + 1}` : `Claim ${node.name}`}
                      sublabel={
                        canAfford
                          ? `${cost} token${cost !== 1 ? 's' : ''}`
                          : `Need ${cost} token${cost !== 1 ? 's' : ''}`
                      }
                      material={canAfford ? 'gold' : 'dim'}
                      size="md"
                      fullWidth
                      disabled={!canAfford}
                      haptic="success"
                      onPress={() => {
                        if (!canAfford) return;
                        const ok = buy(node.id);
                        if (ok) toast.show({ variant: 'success', title: `${node.name} acquired`, subtitle: node.description });
                      }}
                    />
                  )}
                </Panel>
              );
            })}
          </View>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ── Main Screen ───────────────────────────────────────────────────────────────
const HQTabsBar = memo(function HQTabsBar({
  activeTab,
  onChangeTab,
  tabsRef,
}: {
  activeTab: Tab;
  onChangeTab: (k: Tab) => void;
  tabsRef: React.RefObject<View | null>;
}) {
  const activeResearch = useGameStore(st => st.activeResearch);
  const auditActive    = useGameStore(st => st.auditActive);
  const taxBill        = useGameStore(st => st.taxBillAmount);
  const taxDueAt       = useGameStore(st => st.taxDueAt);
  const caseCount      = useGameStore(st => Number(!!st.activeLegalCase) + Number(st.legalDebt > 0));
  const decisionDue    = useGameStore(st => st.plannedOperation?.phase === 'decision');
  const now = useScreenNow(5000);

  const researchBadge = (activeResearch && activeResearch.completesAt <= now) ? 1 : 0;
  const noResearch    = !activeResearch;
  const commandBadge =
    caseCount + Number(decisionDue)
    +
    (auditActive ? 1 : 0)
    + (taxBill > 0 && taxDueAt <= now ? 1 : 0)
    + (noResearch ? 1 : 0);

  const tabs = useMemo(() => [
    { key: 'command',  label: 'Command',  glyph: 'bolt'     as const, badge: commandBadge },
    { key: 'economy',  label: 'Economy',  glyph: 'money'    as const },
    { key: 'advisors', label: 'Advisors', glyph: 'user'     as const },
    { key: 'research', label: 'Research', glyph: 'research' as const, badge: researchBadge },
    { key: 'upgrades', label: 'Upgrades', glyph: 'upgrade'  as const },
    { key: 'legacy',   label: 'Legacy',   glyph: 'gem'      as const },
  ], [commandBadge, researchBadge]);

  return (
    <View style={s.tabsWrap} ref={tabsRef}>
      <ProgressiveTabs primary={['economy', 'research', 'upgrades']}
        tabs={tabs}
        active={activeTab}
        onChange={k => onChangeTab(k as Tab)}
        material="blue"
      />
    </View>
  );
});

export default function HQScreen() {
  const step=useGameStore(s=>s.tutorialStep);
  const [districtOpen,setDistrictOpen]=useState(false);
  const immersive=districtOpen;
  useFacilityRoute(immersive);
  const exitSection=useDirectEntryBack();
  useFacilityBack(!districtOpen,exitSection);
  const { guided } = useGuidedView();
  const [activeTab, setActiveTab] = useState<Tab>('economy');
  useBannerPlacement(immersive?null:activeTab === 'economy' ? 'hqEconomy' : activeTab === 'advisors' ? 'hqAdvisors'
    : activeTab === 'research' ? 'hqResearch' : activeTab === 'legacy' ? 'hqLegacy' : null);
  const activeResearch = useGameStore(st => st.activeResearch);
  const auditActive = useGameStore(st => st.auditActive);
  const hiredAdvisors = useGameStore(st => st.hiredAdvisors);

  const handleTabChange = useCallback((nextTab: Tab) => {
    setDistrictOpen(false);
    setActiveTab(nextTab);
  }, []);

  // "Research complete" lands on R&D. Guarded — see lib/navFocus.ts.
  useFocusSection('HQ', f => {
    if (HQ_FOCUS.has(f)) handleTabChange(f as Tab);
  }, () => setDistrictOpen(false));

  // New-player tour step 8 — spotlights this whole sub-tab row.
  const tabsRef = useRef<View>(null);
  useRegisterCoachmark(!immersive && step===8 ? 'hq-highlight' : null, tabsRef);

  if(immersive)return <HeadquartersDistrict onEnter={id=>{if(HQ_FOCUS.has(id))handleTabChange(id as Tab);}} onList={()=>setDistrictOpen(false)}/>;
  return (
    <DistrictScreen district="HQ" eyebrow="Headquarters" title="Empire HQ" onBack={exitSection}>
      <HQHero />

      {guided && <FeatureGuide message="Grow your property income first. Research and advisors are optional ways to improve it later." />}
      {!guided && activeTab === 'economy' && <View style={s.cueWrap}>
        <ActionCue
          eyebrow="EXECUTIVE PRIORITY"
          title={auditActive ? 'Audit underway' : !activeResearch ? 'R&D team is idle'
            : hiredAdvisors.length === 0 ? 'Build your C-Suite' : 'Expand your infrastructure'}
          detail={auditActive ? 'Coordinate the response from Command.'
            : !activeResearch ? 'Start a project to keep permanent improvements moving.'
            : hiredAdvisors.length === 0 ? 'A specialist can change the economics of every purchase.'
            : 'Choose a permanent upgrade for this run.'}
          action={auditActive ? 'Open Command' : !activeResearch ? 'Open R&D'
            : hiredAdvisors.length === 0 ? 'Open C-Suite' : 'Open Upgrades'}
          glyph={auditActive ? 'warning' : !activeResearch ? 'research'
            : hiredAdvisors.length === 0 ? 'user' : 'upgrade'}
          material={auditActive ? 'red' : !activeResearch ? 'purple' : 'blue'}
          onPress={() => handleTabChange(auditActive ? 'command' : !activeResearch ? 'research'
            : hiredAdvisors.length === 0 ? 'advisors' : 'upgrades')}
        />
      </View>}

      <HQTabsBar
        activeTab={activeTab}
        onChangeTab={handleTabChange}
        tabsRef={tabsRef}
      />

      <View style={s.tabPane}>
        {activeTab === 'command' && <CommandTab />}
        {activeTab === 'economy' && <EconomyTab />}
        {activeTab === 'advisors' && <AdvisorsTab />}
        {activeTab === 'research' && <ResearchTab />}
        {activeTab === 'upgrades' && <UpgradesTab />}
        {activeTab === 'legacy' && <LegacyTab />}
      </View>
    </DistrictScreen>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:    { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },
  tabPane: { flex: 1 },

  flex1:    { flex: 1 },
  shrink:   { flex: 1, minWidth: 0 },
  alignEnd: { alignItems: 'flex-end', gap: 1 },

  heroWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  cueWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  heroRow:  { flexDirection: 'row', gap: 6 },
  tabsWrap: { paddingHorizontal: 12, paddingBottom: 4 },

  cell:    { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 2 },

  row:        { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionRow:  { flexDirection: 'row', gap: 8, marginTop: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  reqRow:     { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginTop: 3 },

  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginLeft: 4 },
  tierBlock:  { gap: 10 },

  chip: { paddingHorizontal: 7, paddingVertical: 2 },

  mt4:  { marginTop: 4 },
  mt10: { marginTop: 10 },

  nextRow:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 8 },
  cycleRow:  { flexDirection: 'row', alignItems: 'flex-start' },
  cycleCell: { flex: 1, alignItems: 'center', gap: 4 },

  tipRow:    { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  multLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  multDot:   { width: 8, height: 8, borderRadius: 4 },

  // ── C-Suite / R&D ──
  // Every surface below is a kit primitive; these carry LAYOUT only. The
  // versions they replaced carried colour too, which is what pinned both tabs
  // to a hand-picked palette that ignored the theme.
  podRow:  { flexDirection: 'row', gap: 8 },
  podBox:  { paddingVertical: 9, paddingHorizontal: 9, gap: 3 },
  podHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },

  bannerBox: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9 },

  // A header band with no `title` string needs its icon slot to take the row,
  // or Panel's `titleRight` collapses against it instead of pinning right.
  band: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 },

  cardBody:   { gap: 10 },
  mt8:        { marginTop: 8 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },

  insetBox:   { padding: 9, gap: 7 },
  insetRow:   { flexDirection: 'row', alignItems: 'center', gap: 7 },
  insetSplit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  statusRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 9 },

  bottomPad: { height: 24 },
});
