/**
 * Home's city (Dragons-of-Atlantis style): Empire HQ in the middle and a ring of
 * plots. Tap an empty plot → choose a building to build. Tap a building → its
 * level, what the next level does, and an Upgrade button with the time it takes.
 *
 * Rules: data/cityBuilder.ts. Local work (HQ, wall, placing) runs on builders in
 * citySlice; barracks · hospital · lab · fort are the World army's server
 * buildings, upgraded with war credits through the World's own timed command.
 *
 * Static SVG + RN Pressables; the only per-second work is each timer label.
 */
import React, { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Clock3, Hammer } from 'lucide-react-native';
import { Btn3D, Caption, Modal3D, T3D, ValueSm, Well } from '../ui3d';
import { useToast } from '../ui';
import { useGameStore } from '../../store/gameStore';
import { useAuthStore } from '../../store/authStore';
import { useWorldInbox } from '../../store/worldStore';
import { selectHQUpgradeState } from '../../store/hqSelector';
import { useScreenNow } from '../../context/ClockContext';
import { useArmyNavigation } from '../../hooks/useArmyNavigation';
import { syncWorldNow } from '../../hooks/useWorldArmySync';
import { commandWorld, worldRequestId } from '../../lib/world';
import { toNumberSafe } from '../../lib/num';
import { fmt } from '../../theme/tokens';
import { haptics } from '../../theme/haptics';
import { fmtDuration } from '../../utils/formatDuration';
import { t, translateLabel } from '../../i18n';
import { canUpgradeHQ, hqLevelDef, HQ_MAX_LEVEL } from '../../data/empireHQ';
import { canBuildWall, MAX_WALL_LEVEL, WALL_DEFENSE_STEP } from '../../data/cityWall';
import { upgradeQuote, WORLD_UPGRADES } from '../../data/worldMilitary';
import type { WorldAccount, WorldJob, WorldUpgrade } from '../../data/world';
import { CITY_BUILDING, CITY_BUILDINGS, CITY_PLOTS, buildFor, builderCount, builderIssue, busyBuilds, canPlace, hqBuildSeconds, plotOccupant, plotUnlockHQ,
  plotsUnlocked, wallBuildSeconds, type CityBuild, type CityBuildingId, type CityStructure } from '../../data/cityBuilder';
import { CityBuildingArt, EmptyPlotArt, LandmarkArt, ScaffoldArt, type CityLandmarkArt } from './CityBuildingArt';
import type { TownDestination } from '../../data/town';
import { featureUnlockLevel, isFeatureUnlocked, type HQFeature } from '../../data/empireHQ';

/**
 * The business half of the city (round 50: one map). Four fixed landmarks on the
 * corners open their screens; they are not built or levelled here.
 */
const LANDMARKS: readonly { id: TownDestination; label: string; art: CityLandmarkArt; corner: 'tl' | 'tr' | 'bl' | 'br'; feature?: HQFeature }[] = [
  { id: 'Empire', label: 'Business', art: 'business', corner: 'tl' },
  { id: 'Crime', label: 'Underworld', art: 'underworld', corner: 'tr', feature: 'crime' },
  { id: 'Transport', label: 'Port', art: 'port', corner: 'bl' },
  { id: 'Industry', label: 'Factory', art: 'factory', corner: 'br' },
];

const NO_JOBS: WorldJob[] = [];
const WORLD_MAX_LEVEL = 5;
type Sheet = { kind: 'plot'; plot: string } | { kind: 'building'; building: CityStructure; plot?: string } | null;

/** The World estate (server buildings) for the signed-in player, or null. */
function useWorldAccount(): { account: WorldAccount | null; jobs: WorldJob[]; offset: number } {
  const userId = useAuthStore(s => s.user?.id);
  const account = useWorldInbox(s => (userId && s.userId === userId ? s.snapshot?.account : null) ?? null);
  const jobs = useWorldInbox(s => (userId && s.userId === userId ? s.snapshot?.jobs : null) ?? NO_JOBS);
  const offset = useWorldInbox(s => s.serverOffset);
  return { account, jobs, offset };
}

function buildingLevel(id: CityStructure, hq: number, wall: number, account: WorldAccount | null): number | null {
  switch (id) {
    case 'hq': return hq;
    case 'wall': return wall;
    case 'market': return null;
    case 'barracks': return account?.barracks_level ?? null;
    case 'hospital': return account?.hospital_level ?? null;
    case 'fort': return account?.fort_level ?? null;
    case 'lab': return account ? Math.max(account.weapons_level, account.armor_level, account.logistics_level) : null;
  }
}

/** A running World upgrade for one of this building's keys, as a local-clock end time. */
function worldBuildEnd(id: CityStructure, jobs: readonly WorldJob[], offset: number): number {
  const keys = id !== 'hq' ? CITY_BUILDING[id]?.worldKeys : undefined;
  if (!keys) return 0;
  const job = jobs.find(j => j.kind === 'upgrade' && !!j.upgrade_key && keys.includes(j.upgrade_key));
  const due = job ? Date.parse(job.due_at) : NaN;
  return Number.isFinite(due) ? due - offset : 0;
}

export const CityBuilder = memo(function CityBuilder({ width, height, topInset, bottomInset, leftInset = 72, onOpenHQ, onWorld, onMarket, onLandmark }: {
  width: number; height: number; topInset: number; bottomInset: number; leftInset?: number;
  onOpenHQ: () => void; onWorld: () => void; onMarket: () => void;
  /** Opens a landmark's screen. Without it the landmarks are not drawn. */
  onLandmark?: (id: TownDestination) => void;
}) {
  const hqLegacy = useGameStore(s => s.hqLegacyAccess);
  const hqLevel = useGameStore(s => s.hqLevel ?? 1);
  const wallLevel = useGameStore(s => s.wallLevel ?? 0);
  const plots = useGameStore(s => s.cityPlots);
  const builds = useGameStore(s => s.cityBuilds);
  const { account, jobs, offset } = useWorldAccount();
  const [sheet, setSheet] = useState<Sheet>(null);

  const layout = useMemo(() => {
    const top = topInset + 8, bottom = Math.max(top + 200, height - bottomInset - 8);
    const areaH = bottom - top, usableW = Math.max(200, width - leftInset - 8);
    const size = Math.max(70, Math.min(118, Math.min(usableW, areaH) * 0.25));
    const cx = leftInset + usableW / 2, cy = top + areaH / 2;
    const mark = Math.round(size * 0.74);
    const rx = Math.max(size * 1.05, Math.min(usableW / 2 - size / 2, size * 1.9));
    // Leave the corners to the landmarks: the ring stays inside them vertically.
    const ry = Math.max(size * 0.8, Math.min(areaH / 2 - size * 0.62, size * 1.45, areaH / 2 - mark * 0.55 - 18));
    const xL = leftInset + mark / 2 + 2, xR = width - 8 - mark / 2;
    const yT = top + mark / 2 + 26, yB = bottom - mark / 2 - 12;
    const corners = { tl: { x: xL, y: yT }, tr: { x: xR, y: yT }, bl: { x: xL, y: yB }, br: { x: xR, y: yB } };
    const spots = CITY_PLOTS.map((plot, i) => {
      const angle = (-90 + 60 * i) * Math.PI / 180;
      return { plot, x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
    });
    return { cx, cy, rx, ry, size, spots, mark, corners };
  }, [width, height, topInset, bottomInset, leftInset]);

  if (width <= 0 || height <= 0) return null;
  const open = plotsUnlocked(hqLevel);
  const hqJob = buildFor(builds, 'hq');
  return <View style={StyleSheet.absoluteFill} testID="city-builder">
    <CityGround width={width} height={height} layout={layout} />
    {onLandmark && LANDMARKS.map(mark => {
      const at = layout.corners[mark.corner];
      const locked = !!mark.feature && !isFeatureUnlocked(hqLevel, mark.feature, hqLegacy);
      return <PlotButton key={mark.id} x={at.x} y={at.y} size={layout.mark} testID={`city-landmark-${mark.id}`}
        art={<LandmarkArt kind={mark.art} size={layout.mark} />} muted={locked}
        label={locked && mark.feature ? t('{{v1}} · HQ {{v2}}', { v1: translateLabel(mark.label), v2: featureUnlockLevel(mark.feature) }) : translateLabel(mark.label)}
        onPress={() => { haptics.tap(); onLandmark(mark.id); }} />;
    })}
    <PlotButton x={layout.cx} y={layout.cy} size={layout.size * 1.4} testID="city-plot-hq"
      art={<CityBuildingArt id="hq" level={hqLevel} size={layout.size * 1.4} />}
      label={translateLabel('Empire HQ')} level={hqLevel} endsAt={hqJob?.endsAt}
      onPress={() => { haptics.tap(); setSheet({ kind: 'building', building: 'hq' }); }} />
    {layout.spots.map(({ plot, x, y }, index) => {
      const locked = index >= open;
      const occupant = locked ? null : plotOccupant(plots ?? {}, builds, plot);
      if (!occupant) return <PlotButton key={plot} x={x} y={y} size={layout.size} testID={`city-plot-${plot}`}
        art={<EmptyPlotArt size={layout.size} locked={locked} />}
        label={locked ? t('HQ {{v1}}', { v1: plotUnlockHQ(index) }) : translateLabel('Build')} muted={locked}
        onPress={() => { haptics.tap(); if (!locked) setSheet({ kind: 'plot', plot }); }} />;
      const id = occupant.building;
      const placing = occupant.building_now ? (builds ?? []).find(b => b.plot === plot) : undefined;
      const local = id === 'wall' ? buildFor(builds, 'wall') : undefined;
      const endsAt = placing?.endsAt ?? local?.endsAt ?? (worldBuildEnd(id, jobs, offset) || undefined);
      return <PlotButton key={plot} x={x} y={y} size={layout.size} testID={`city-plot-${plot}`}
        art={placing ? <ScaffoldArt id={id} size={layout.size} /> : <CityBuildingArt id={id} level={buildingLevel(id, hqLevel, wallLevel, account) ?? 1} size={layout.size} />}
        label={translateLabel(CITY_BUILDING[id].name)} level={placing ? null : buildingLevel(id, hqLevel, wallLevel, account)} endsAt={endsAt}
        onPress={() => { haptics.tap(); setSheet({ kind: 'building', building: id, plot }); }} />;
    })}
    <BuilderBadge builds={builds} hqLevel={hqLevel} top={topInset + 10} right={12} />
    {sheet?.kind === 'plot' && <BuildMenu plot={sheet.plot} worldReady={!!account} onClose={() => setSheet(null)} onWorld={onWorld} />}
    {sheet?.kind === 'building' && <BuildingSheet building={sheet.building} plot={sheet.plot} account={account} jobs={jobs} offset={offset}
      onClose={() => setSheet(null)} onOpenHQ={onOpenHQ} onWorld={onWorld} onMarket={onMarket} />}
  </View>;
});

/** Grass, a ring road and spokes to every plot. Deterministic, static. */
const CityGround = memo(function CityGround({ width, height, layout }: {
  width: number; height: number; layout: { cx: number; cy: number; rx: number; ry: number; spots: { x: number; y: number }[] };
}) {
  const { cx, cy, rx, ry, spots } = layout;
  const trees = useMemo(() => Array.from({ length: 18 }, (_, i) => {
    const a = (i * 137.5) * Math.PI / 180, r = 1.35 + ((i * 53) % 40) / 100;
    return { x: cx + Math.cos(a) * rx * r, y: cy + Math.sin(a) * ry * r, s: 7 + (i % 4) * 2 };
  }).filter(p => p.x > 0 && p.x < width && p.y > 0 && p.y < height), [cx, cy, rx, ry, width, height]);
  return <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
    <Defs>
      <LinearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#7FA45A" /><Stop offset="1" stopColor="#557A3C" /></LinearGradient>
      <RadialGradient id="cl" cx="50%" cy="45%" r="60%"><Stop offset="0" stopColor="#FFF3C4" stopOpacity="0.28" /><Stop offset="1" stopColor="#FFF3C4" stopOpacity="0" /></RadialGradient>
    </Defs>
    <Rect width={width} height={height} fill="url(#cg)" />
    <Rect width={width} height={height} fill="url(#cl)" />
    {spots.map((p, i) => <Path key={i} d={`M${cx} ${cy}L${p.x} ${p.y}`} stroke="#C8B087" strokeWidth={10} strokeLinecap="round" />)}
    <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#B89C70" strokeWidth={14} />
    <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#D9C49B" strokeWidth={9} />
    <Ellipse cx={cx} cy={cy + 6} rx={rx * 0.42} ry={ry * 0.42} fill="#D9C49B" />
    {trees.map((tr, i) => <React.Fragment key={i}>
      <Ellipse cx={tr.x} cy={tr.y + tr.s * 0.9} rx={tr.s * 0.8} ry={tr.s * 0.3} fill="rgba(0,0,0,0.18)" />
      <Circle cx={tr.x} cy={tr.y} r={tr.s} fill="#3F6B34" /><Circle cx={tr.x - tr.s * 0.3} cy={tr.y - tr.s * 0.3} r={tr.s * 0.55} fill="#5C8E45" />
    </React.Fragment>)}
  </Svg>;
});

const PlotButton = memo(function PlotButton({ x, y, size, art, label, level, endsAt, muted, onPress, testID }: {
  x: number; y: number; size: number; art: React.ReactNode; label: string; level?: number | null; endsAt?: number; muted?: boolean;
  onPress: () => void; testID?: string;
}) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={level ? `${label}, ${t('Level {{v1}}', { v1: level })}` : label}
    onPress={onPress} style={({ pressed }) => [st.plot, { left: x - size / 2, top: y - size / 2, width: size }, pressed && st.pressed]}>
    <View style={{ width: size, height: size }}>{art}</View>
    {level != null && level > 0 && <View style={st.level}><T3D size={11} stroke={0} color="#3A2A08" style={st.levelText}>{String(level)}</T3D></View>}
    <View style={[st.label, muted && st.labelMuted]}>
      <T3D size={10} stroke={0} color={muted ? '#D8DCDE' : '#FFF4DA'} numberOfLines={1} style={st.labelText}>{label}</T3D>
    </View>
    {!!endsAt && <BuildTimer endsAt={endsAt} />}
  </Pressable>;
});

/** Countdown chip under a building that is being built or upgraded. */
function BuildTimer({ endsAt }: { endsAt: number }) {
  const now = useScreenNow(1000);
  if (endsAt <= now) return null;
  return <View style={st.timer}><Hammer size={10} color="#FFE7A8" /><T3D size={10} stroke={0} color="#FFE7A8" style={st.timerText}>{fmtDuration(endsAt - now)}</T3D></View>;
}

function BuilderBadge({ builds, hqLevel, top, right }: { builds: CityBuild[] | undefined; hqLevel: number; top: number; right: number }) {
  const now = useScreenNow(1000);
  const busy = busyBuilds(builds, now).length, total = builderCount(hqLevel);
  return <View pointerEvents="none" style={[st.builders, { top, right }]} testID="city-builders">
    <Hammer size={13} color={busy >= total ? '#F8B4A0' : '#BDF2C9'} />
    <T3D size={11} stroke={0} color="#FFF4DA" style={st.timerText}>{t('Builders {{v1}}/{{v2}}', { v1: total - busy, v2: total })}</T3D>
  </View>;
}

// ─── Sheets ────────────────────────────────────────────────────────────────────

function BuildMenu({ plot, worldReady, onClose, onWorld }: { plot: string; worldReady: boolean; onClose: () => void; onWorld: () => void }) {
  const toast = useToast();
  useScreenNow(2000);   // cash and builders change while the menu is open
  const s = useGameStore.getState();
  const place = useGameStore(st2 => st2.placeCityBuilding);
  const cash = toNumberSafe(s.money);
  const wall = canBuildWall(s.wallLevel ?? 0, s.hqLevel ?? 1, cash);
  const wallLevel = s.wallLevel ?? 0;
  const rows = CITY_BUILDINGS.map(def => {
    const verdict = canPlace({ plot, id: def.id, hqLevel: s.hqLevel ?? 1, cash, worldReady, plots: s.cityPlots ?? {}, builds: s.cityBuilds,
      wallCost: wall.to?.cost, wallLevel, now: Date.now() });
    const built = verdict.reason === 'Already built';
    // A wall bought before the city builder only needs a plot: free and instant.
    const standing = def.id === 'wall' && wallLevel > 0;
    const cost = standing ? 0 : def.source === 'wall' ? wall.to?.cost ?? 0 : def.placeCost;
    const seconds = standing ? 0 : def.source === 'wall' ? wallBuildSeconds(1) : def.placeSeconds;
    const wallReason = def.id === 'wall' && !standing && verdict.ok && !wall.ok ? (wall.blocker === 'hq' ? `Needs HQ ${wall.to?.minHQLevel ?? 3}` : 'Not enough cash') : null;
    return { def, ok: verdict.ok && !wallReason, reason: wallReason ?? verdict.reason, built, cost, seconds };
  }).filter(r => !r.built);
  const build = (id: CityBuildingId) => {
    const r = place(plot, id, worldReady);
    if (r.ok) { haptics.success(); toast.show({ variant: 'success', title: t('Construction started: {{v1}}', { v1: translateLabel(CITY_BUILDING[id].name) }) }); onClose(); }
    else { haptics.tap(); toast.show({ variant: 'warning', title: translateLabel(r.reason) }); }
  };
  return <Modal3D visible onClose={onClose} title="Build" headerTone="green" scrollable maxWidth={440}>
    <View style={st.stack}>
      {!rows.length && <Caption localize align="center">Every building is already standing.</Caption>}
      {rows.map(({ def, ok, reason, cost, seconds }) => <Well key={def.id} contentStyle={st.menuRow}>
        <CityBuildingArt id={def.id} size={64} />
        <View style={st.flex}>
          <ValueSm localize size={15}>{def.name}</ValueSm>
          <Caption localize size={11} numberOfLines={2}>{def.blurb}</Caption>
          <View style={st.meta}>
            <Caption size={11} ink={cost ? (cash >= cost ? 'good' : 'bad') : 'good'}>{cost ? fmt(cost) : t('Free')}</Caption>
            <Clock3 size={11} color="#8A8F94" /><Caption size={11}>{fmtDuration(seconds * 1000)}</Caption>
          </View>
          {!ok && !!reason && <Caption localize size={10} ink="warn">{reason}</Caption>}
        </View>
        {reason === 'Enter the World first'
          ? <Btn3D label="World" size="sm" material="blue" onPress={() => { onClose(); onWorld(); }} />
          : <Btn3D label="Build" size="sm" material={ok ? 'green' : 'dim'} disabled={!ok} onPress={() => build(def.id)} testID={`city-build-${def.id}`} />}
      </Well>)}
    </View>
  </Modal3D>;
}

function BuildingSheet({ building, plot, account, jobs, offset, onClose, onOpenHQ, onWorld, onMarket }: {
  building: CityStructure; plot?: string; account: WorldAccount | null; jobs: WorldJob[]; offset: number;
  onClose: () => void; onOpenHQ: () => void; onWorld: () => void; onMarket: () => void;
}) {
  const now = useScreenNow(1000);
  const s = useGameStore.getState();
  const hqLevel = useGameStore(st2 => st2.hqLevel ?? 1);
  const wallLevel = useGameStore(st2 => st2.wallLevel ?? 0);
  const builds = useGameStore(st2 => st2.cityBuilds);
  const placing = plot ? (builds ?? []).find(b => b.plot === plot && b.kind === 'place') : undefined;
  const def = building === 'hq' ? null : CITY_BUILDING[building];
  const name = building === 'hq' ? 'Empire HQ' : def!.name;
  const level = buildingLevel(building, hqLevel, wallLevel, account);
  return <Modal3D visible onClose={onClose} title={name} headerTone={building === 'hq' ? 'gold' : 'steel'} scrollable maxWidth={440}>
    <View style={st.stack}>
      <View style={st.hero}>
        {placing ? <ScaffoldArt id={building} size={96} /> : <CityBuildingArt id={building} level={level ?? 1} size={96} />}
        <View style={st.flex}>
          {level != null && <T3D variant="heading" size={18}>{t('Level {{v1}}', { v1: level })}</T3D>}
          {building === 'hq' && <Caption size={12}>{translateLabel(hqLevelDef(hqLevel).title)}</Caption>}
          <Caption localize size={12}>{building === 'hq' ? 'The heart of your empire. Its level caps everything else and opens new systems.' : def!.blurb}</Caption>
        </View>
      </View>
      {placing ? <Well contentStyle={st.pad}>
        <Caption localize size={12}>Under construction</Caption>
        <ValueSm size={16}>{fmtDuration(Math.max(0, placing.endsAt - now))}</ValueSm>
      </Well>
        : building === 'hq' ? <HQPanel now={now} onOpenHQ={() => { onClose(); onOpenHQ(); }} />
        : building === 'wall' ? <WallPanel now={now} />
        : building === 'market' ? <Btn3D label="Open markets" material="teal" fullWidth onPress={() => { onClose(); onMarket(); }} />
        : <WorldPanel building={building} account={account} jobs={jobs} offset={offset} now={now} onWorld={() => { onClose(); onWorld(); }} onClose={onClose} />}
      {!placing && s.cityPlots && building !== 'hq' && <Caption localize size={10} align="center">Upgrades take time. One builder works at a time; a second joins at HQ 6.</Caption>}
    </View>
  </Modal3D>;
}

function HQPanel({ now, onOpenHQ }: { now: number; onOpenHQ: () => void }) {
  const toast = useToast();
  const upgradeHQ = useGameStore(s => s.upgradeHQ);
  const s = useGameStore.getState();
  const level = s.hqLevel ?? 1;
  const job = buildFor(s.cityBuilds, 'hq');
  if (job) return <Well contentStyle={st.pad}>
    <Caption size={12}>{t('Upgrading to level {{v1}}', { v1: job.toLevel ?? level + 1 })}</Caption>
    <ValueSm size={16}>{fmtDuration(Math.max(0, job.endsAt - now))}</ValueSm>
  </Well>;
  if (level >= HQ_MAX_LEVEL) return <Caption localize align="center">Your HQ is at the top level.</Caption>;
  const up = selectHQUpgradeState(s, now);
  const verdict = up.ok ? { ok: true as const } : { ok: false as const, reason: up.blocker ?? 'Cannot upgrade yet' };
  const next = level + 1;
  return <View style={st.stack}>
    <Well contentStyle={st.pad}>
      <Caption size={12}>{t('Next: level {{v1}} · {{v2}}', { v1: next, v2: translateLabel(hqLevelDef(next).title) })}</Caption>
      <View style={st.meta}><Caption size={12} ink="money">{fmt(hqLevelDef(next).cost)}</Caption>
        <Clock3 size={12} color="#8A8F94" /><Caption size={12}>{fmtDuration(hqBuildSeconds(next) * 1000)}</Caption></View>
      {!verdict.ok && <Caption size={11} ink="warn">{translateLabel(verdict.reason)}</Caption>}
    </Well>
    <View style={st.row}>
      <Btn3D label="Requirements" size="sm" material="steel" style={st.flex} onPress={onOpenHQ} />
      <Btn3D label="Upgrade" size="sm" material={verdict.ok ? 'green' : 'dim'} disabled={!verdict.ok} style={st.flex} testID="city-upgrade-hq"
        onPress={() => {
          const r = upgradeHQ();
          if (r.ok) { haptics.success(); toast.show({ variant: 'success', title: t('HQ construction started · ready in {{v1}}', { v1: fmtDuration(r.endsAt - Date.now()) }) }); }
          else toast.show({ variant: 'warning', title: translateLabel(r.reason) });
        }} />
    </View>
  </View>;
}

function WallPanel({ now }: { now: number }) {
  const toast = useToast();
  const buildWall = useGameStore(s => s.buildWall);
  const s = useGameStore.getState();
  const level = s.wallLevel ?? 0;
  const job = buildFor(s.cityBuilds, 'wall');
  if (job) return <Well contentStyle={st.pad}>
    <Caption size={12}>{t('Upgrading to level {{v1}}', { v1: job.toLevel ?? level + 1 })}</Caption>
    <ValueSm size={16}>{fmtDuration(Math.max(0, job.endsAt - now))}</ValueSm>
  </Well>;
  const verdict = canBuildWall(level, s.hqLevel ?? 1, toNumberSafe(s.money));
  const busy = !!builderIssue(s.cityBuilds, s.hqLevel ?? 1, now);
  const reason = level >= MAX_WALL_LEVEL ? 'Your wall is at the top level.' : busy ? 'Your builder is busy'
    : !verdict.ok ? verdict.blocker === 'hq' ? `Needs HQ ${verdict.to?.minHQLevel}` : 'Not enough cash' : null;
  return <View style={st.stack}>
    <Well contentStyle={st.pad}>
      <Caption size={12}>{t('Home defense +{{v1}}%', { v1: Math.round(level * WALL_DEFENSE_STEP * 100) })}</Caption>
      {verdict.to && <View style={st.meta}><Caption size={12}>{t('Next: level {{v1}}', { v1: verdict.to.level })}</Caption>
        <Caption size={12} ink="money">{fmt(verdict.to.cost)}</Caption>
        <Clock3 size={12} color="#8A8F94" /><Caption size={12}>{fmtDuration(wallBuildSeconds(verdict.to.level) * 1000)}</Caption></View>}
      {!!reason && <Caption localize size={11} ink="warn">{reason}</Caption>}
    </Well>
    <Btn3D label="Upgrade" material={!reason ? 'green' : 'dim'} disabled={!!reason} fullWidth testID="city-upgrade-wall"
      onPress={() => { if (buildWall()) { haptics.success(); toast.show({ variant: 'success', title: translateLabel('Wall construction started') }); } }} />
  </View>;
}

const OPEN_SECTION: Record<string, 'training' | 'medical' | 'development'> = { barracks: 'training', hospital: 'medical', lab: 'development', fort: 'development' };

function WorldPanel({ building, account, jobs, offset, now, onWorld, onClose }: {
  building: CityStructure; account: WorldAccount | null; jobs: WorldJob[]; offset: number; now: number; onWorld: () => void; onClose: () => void;
}) {
  const toast = useToast();
  const openArmy = useArmyNavigation();
  const [busy, setBusy] = useState<WorldUpgrade | null>(null);
  const keys = building !== 'hq' ? CITY_BUILDING[building]?.worldKeys ?? [] : [];
  const project = jobs.find(j => j.kind === 'upgrade');
  const upgrade = useCallback(async (key: WorldUpgrade) => {
    if (busy) return;
    setBusy(key);
    try {
      await commandWorld('upgrade', { upgrade_key: key }, worldRequestId());
      haptics.success();
      toast.show({ variant: 'success', title: t('{{v1}} project started', { v1: translateLabel(WORLD_UPGRADES[key].name) }) });
      await syncWorldNow();
    } catch (e) { toast.show({ variant: 'warning', title: translateLabel('Action unavailable'), subtitle: e instanceof Error ? e.message : undefined }); }
    finally { setBusy(null); }
  }, [busy, toast]);
  if (!account) return <View style={st.stack}>
    <Caption localize>This building belongs to your army in the shared World. Enter the World to use it.</Caption>
    <Btn3D label="Open World map" material="blue" fullWidth onPress={onWorld} />
  </View>;
  return <View style={st.stack}>
    <Caption size={12}>{t('War credits: {{v1}}', { v1: Math.round(account.credits).toLocaleString() })}</Caption>
    {keys.map(key => {
      const quote = upgradeQuote(account, key), rule = WORLD_UPGRADES[key];
      const job = jobs.find(j => j.kind === 'upgrade' && j.upgrade_key === key);
      const end = job ? Date.parse(job.due_at) - offset : 0;
      const done = quote.level >= WORLD_MAX_LEVEL;
      const reason = done ? 'Fully developed' : quote.locked ? 'Barracks level 2 required' : project && !job ? 'Development slot occupied'
        : account.credits < quote.credits ? 'Not enough war credits' : null;
      return <Well key={key} contentStyle={st.pad}>
        <View style={st.row}><ValueSm localize size={14} style={st.flex}>{rule.name}</ValueSm>
          <Caption size={12}>{t('Level {{v1}} / {{v2}}', { v1: quote.level, v2: WORLD_MAX_LEVEL })}</Caption></View>
        <Caption localize size={11}>{rule.benefit}</Caption>
        {job && end > now ? <View style={st.meta}><Hammer size={12} color="#C9A35C" /><Caption size={12} ink="warn">{fmtDuration(end - now)}</Caption></View>
          : !done && <View style={st.meta}><Caption size={12} ink={account.credits >= quote.credits ? 'good' : 'bad'}>{t('{{v1}} credits', { v1: quote.credits.toLocaleString() })}</Caption>
            <Clock3 size={12} color="#8A8F94" /><Caption size={12}>{fmtDuration(quote.seconds * 1000)}</Caption></View>}
        {!job && !!reason && <Caption localize size={10} ink="warn">{reason}</Caption>}
        {!job && !done && <Btn3D label={busy === key ? 'Starting...' : 'Upgrade'} size="sm" material={!reason ? 'green' : 'dim'} disabled={!!reason || !!busy}
          onPress={() => { void upgrade(key); }} />}
      </Well>;
    })}
    {OPEN_SECTION[building] && <Btn3D label={building === 'barracks' ? 'Train troops' : building === 'hospital' ? 'Treat wounded' : 'Open facilities'}
      material="teal" fullWidth onPress={() => { onClose(); openArmy('forces', OPEN_SECTION[building]); }} />}
  </View>;
}

const st = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stack: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  pad: { padding: 10, gap: 5 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8 },
  plot: { position: 'absolute', alignItems: 'center' },
  pressed: { transform: [{ scale: 0.95 }] },
  level: { position: 'absolute', top: 4, right: 6, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#F2C14E', borderWidth: 2, borderColor: '#8C6A2C' },
  levelText: { fontFamily: 'Nunito_900Black' },
  label: { marginTop: -10, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: 'rgba(20,30,24,0.86)', borderWidth: 1, borderColor: '#B38A3F', maxWidth: 130 },
  labelMuted: { borderColor: 'rgba(255,255,255,0.25)', backgroundColor: 'rgba(20,24,28,0.72)' },
  labelText: { fontFamily: 'Nunito_800ExtraBold' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 7, backgroundColor: 'rgba(120,70,20,0.9)' },
  timerText: { fontFamily: 'Nunito_800ExtraBold', fontVariant: ['tabular-nums'] },
  builders: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12,
    backgroundColor: 'rgba(16,26,22,0.85)', borderWidth: 1, borderColor: '#B38A3F' },
});
