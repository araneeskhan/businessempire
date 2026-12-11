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
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Btn3D, Caption, Icon3D, Modal3D, T3D, ValueSm, Well } from '../ui3d';
import { GLASS, GLASS_INK } from '../ui/glass';
import { CITY_GROUND as GROUNDS, resolveMaterial } from '../../theme/skin';
import { useSkinThemeName } from '../../theme/skinTheme';
import { layoutCity, type CityPlan } from './cityPlan';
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
import {  hqLevelDef, HQ_MAX_LEVEL } from '../../data/empireHQ';
import { canBuildWall, MAX_WALL_LEVEL, WALL_DEFENSE_STEP } from '../../data/cityWall';
import { upgradeQuote, WORLD_UPGRADES } from '../../data/worldMilitary';
import type { WorldAccount, WorldJob, WorldUpgrade } from '../../data/world';
import { CITY_BUILDING, CITY_BUILDINGS, CITY_PLOTS, buildFor, builderCount, builderIssue, busyBuilds, canPlace, hqBuildSeconds, plotOccupant, plotUnlockHQ,
  plotsUnlocked, wallBuildSeconds, type CityBuild, type CityBuildingId, type CityStructure } from '../../data/cityBuilder';
import { CityBuildingArt, EmptyPlotArt, LandmarkArt, ScaffoldArt, type CityLandmarkArt } from './CityBuildingArt';
import type { TownDestination } from '../../data/town';
import { featureUnlockLevel, isFeatureUnlocked, type HQFeature } from '../../data/empireHQ';
import { userMessage } from '../../lib/userMessage';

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

export const CityBuilder = memo(function CityBuilder({ width, height, topInset, bottomInset, leftInset = 76, onOpenHQ, onWorld, onMarket, onLandmark, buildRequest = 0 }: {
  width: number; height: number; topInset: number; bottomInset: number; leftInset?: number;
  /** Bump to open the Build menu on the first free plot (the task card's "Place your first building"). */
  buildRequest?: number;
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
  useEffect(() => {
    if (!buildRequest) return;
    const s = useGameStore.getState();
    const free = CITY_PLOTS.slice(0, plotsUnlocked(s.hqLevel ?? 1)).find(p => !plotOccupant(s.cityPlots ?? {}, s.cityBuilds, p));
    if (free) setSheet({ kind: 'plot', plot: free });
  }, [buildRequest]);

  // Pure and tested (cityPlan.test.ts): nothing overlaps at any phone size.
  const layout = useMemo(() => layoutCity(width, height, { top: topInset, bottom: bottomInset, left: leftInset }, !!onLandmark),
    [width, height, topInset, bottomInset, leftInset, onLandmark]);

  if (width <= 0 || height <= 0) return null;
  const open = plotsUnlocked(hqLevel);
  const hqJob = buildFor(builds, 'hq');
  return <View style={StyleSheet.absoluteFill} testID="city-builder">
    <CityGround width={width} height={height} layout={layout} />
    {onLandmark && LANDMARKS.map(mark => {
      const at = layout.corners[mark.corner];
      const locked = !!mark.feature && !isFeatureUnlocked(hqLevel, mark.feature, hqLegacy);
      return <PlotButton key={mark.id} x={at.x} y={at.y} size={layout.mark} labelW={layout.labelW} testID={`city-landmark-${mark.id}`}
        art={<LandmarkArt kind={mark.art} size={layout.mark} />} muted={locked}
        label={translateLabel(mark.label)} lockHQ={locked && mark.feature ? featureUnlockLevel(mark.feature) : undefined}
        onPress={() => { haptics.tap(); onLandmark(mark.id); }} />;
    })}
    <PlotButton x={layout.cx} y={layout.cy} size={layout.hq} labelW={layout.labelW} testID="city-plot-hq"
      art={<CityBuildingArt id="hq" level={hqLevel} size={layout.hq} />}
      label={translateLabel('Empire HQ')} level={hqLevel} endsAt={hqJob?.endsAt}
      onPress={() => { haptics.tap(); setSheet({ kind: 'building', building: 'hq' }); }} />
    {layout.spots.map(({ x, y }, index) => {
      const plot = CITY_PLOTS[index];
      const locked = index >= open;
      const occupant = locked ? null : plotOccupant(plots ?? {}, builds, plot);
      if (!occupant) return <PlotButton key={plot} x={x} y={y} size={layout.size} labelW={layout.labelW} testID={`city-plot-${plot}`}
        art={<EmptyPlotArt size={layout.size} locked={locked} />}
        label={locked ? t('HQ {{v1}}', { v1: plotUnlockHQ(index) }) : translateLabel('Build')} muted={locked}
        onPress={() => { haptics.tap(); if (!locked) setSheet({ kind: 'plot', plot }); }} />;
      const id = occupant.building;
      const placing = occupant.building_now ? (builds ?? []).find(b => b.plot === plot) : undefined;
      const local = id === 'wall' ? buildFor(builds, 'wall') : undefined;
      const endsAt = placing?.endsAt ?? local?.endsAt ?? (worldBuildEnd(id, jobs, offset) || undefined);
      return <PlotButton key={plot} x={x} y={y} size={layout.size} labelW={layout.labelW} testID={`city-plot-${plot}`}
        art={placing ? <ScaffoldArt id={id} size={layout.size} /> : <CityBuildingArt id={id} level={buildingLevel(id, hqLevel, wallLevel, account) ?? 1} size={layout.size} />}
        label={translateLabel(CITY_BUILDING[id].name)} level={placing ? null : buildingLevel(id, hqLevel, wallLevel, account)} endsAt={endsAt}
        onPress={() => { haptics.tap(); setSheet({ kind: 'building', building: id, plot }); }} />;
    })}
    <BuilderBadge builds={builds} hqLevel={hqLevel} at={layout.badge} />
    {sheet?.kind === 'plot' && <BuildMenu plot={sheet.plot} worldReady={!!account} onClose={() => setSheet(null)} onWorld={onWorld} />}
    {sheet?.kind === 'building' && <BuildingSheet building={sheet.building} plot={sheet.plot} account={account} jobs={jobs} offset={offset}
      onClose={() => setSheet(null)} onOpenHQ={onOpenHQ} onWorld={onWorld} onMarket={onMarket} />}
  </View>;
});

/** Grass and roads: a ring road (or, in the grid, two streets and an avenue) with spokes to every plot. Static. */
const CityGround = memo(function CityGround({ width, height, layout }: { width: number; height: number; layout: CityPlan }) {
  const { cx, cy, rx, ry, spots, mode } = layout;
  const CITY_GROUND = GROUNDS[useSkinThemeName() === 'dark' ? 'dark' : 'light'];
  const trees = useMemo(() => Array.from({ length: 18 }, (_, i) => {
    const a = (i * 137.5) * Math.PI / 180, r = 1.35 + ((i * 53) % 40) / 100;
    return { x: cx + Math.cos(a) * rx * r, y: cy + Math.sin(a) * ry * r, s: 7 + (i % 4) * 2 };
  }).filter(p => p.x > 0 && p.x < width && p.y > 0 && p.y < height
    // Never under a building, landmark or name tag: a tree there reads as part of it.
    && ![...spots, ...Object.values(layout.corners)].some(q => Math.abs(q.x - p.x) < layout.labelW / 2 + p.s && Math.abs(q.y - p.y) < layout.size / 2 + 24 + p.s)
    && !(Math.abs(cx - p.x) < layout.hq / 2 + p.s + 10 && Math.abs(cy - p.y) < layout.hq / 2 + 30)),
  [cx, cy, rx, ry, width, height, spots, layout.corners, layout.labelW, layout.size, layout.hq]);
  return <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
    <Defs>
      <LinearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={CITY_GROUND.grassTop} /><Stop offset="1" stopColor={CITY_GROUND.grassBottom} /></LinearGradient>
      <RadialGradient id="cl" cx="50%" cy="45%" r="60%"><Stop offset="0" stopColor={CITY_GROUND.light} stopOpacity="0.28" /><Stop offset="1" stopColor={CITY_GROUND.light} stopOpacity="0" /></RadialGradient>
    </Defs>
    <Rect width={width} height={height} fill="url(#cg)" />
    <Rect width={width} height={height} fill="url(#cl)" />
    {spots.map((p, i) => <Path key={i} d={`M${cx} ${cy}L${p.x} ${p.y}`} stroke={CITY_GROUND.road} strokeWidth={10} strokeLinecap="round" />)}
    {mode === 'ring' ? <>
      <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={CITY_GROUND.kerb} strokeWidth={14} />
      <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={CITY_GROUND.paving} strokeWidth={9} />
    </> : <>
      {[spots[0].y, spots[3].y].map((y, i) => <Path key={i} d={`M${spots[0].x - rx / 2} ${y}H${spots[2].x + rx / 2}`} stroke={CITY_GROUND.paving} strokeWidth={9} strokeLinecap="round" />)}
    </>}
    <Ellipse cx={cx} cy={cy + 6} rx={layout.hq * 0.62} ry={layout.hq * 0.42} fill={CITY_GROUND.paving} />
    {trees.map((tr, i) => <React.Fragment key={i}>
      <Ellipse cx={tr.x} cy={tr.y + tr.s * 0.9} rx={tr.s * 0.8} ry={tr.s * 0.3} fill={CITY_GROUND.shadow} />
      <Circle cx={tr.x} cy={tr.y} r={tr.s} fill={CITY_GROUND.treeDark} /><Circle cx={tr.x - tr.s * 0.3} cy={tr.y - tr.s * 0.3} r={tr.s * 0.55} fill={CITY_GROUND.treeLight} />
    </React.Fragment>)}
  </Svg>;
});

const LEVEL = resolveMaterial('gold');

const PlotButton = memo(function PlotButton({ x, y, size, labelW = 64, art, label, level, endsAt, muted, lockHQ, onPress, testID }: {
  x: number; y: number; size: number; labelW?: number; art: React.ReactNode; label: string; level?: number | null; endsAt?: number; muted?: boolean;
  /** HQ level that opens it: drawn as the tab bar's lock chip, not appended to the name. */
  lockHQ?: number;
  onPress: () => void; testID?: string;
}) {
  // The hit area is as wide as the name tag (at least the plan's name-tag width), so a long name is
  // never clipped to the art's width and the target is never under 44px.
  const width = Math.max(size, labelW);
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={level ? `${label}, ${t('Level {{v1}}', { v1: level })}` : label}
    onPress={onPress} hitSlop={size < 44 ? (44 - size) / 2 : 0}
    style={({ pressed }) => [st.plot, { left: x - width / 2, top: y - size / 2, width }, pressed && st.pressed]}>
    <View style={{ width: size, height: size }}>{art}</View>
    {level != null && level > 0 && <View style={[st.level, { right: (width - size) / 2 + 2, backgroundColor: LEVEL.face[0], borderColor: LEVEL.edge }]}>
      <T3D size={11} stroke={0} color={LEVEL.stroke} style={st.levelText}>{String(level)}</T3D></View>}
    {!!lockHQ && <View style={[st.lock, { left: (width - size) / 2 }]} testID={testID ? `${testID}-lock` : undefined}>
      <Icon3D name="locked" material="paper" size={9} flat />
      <T3D size={8.5} stroke={0} color={GLASS_INK.primary} style={st.levelText}>{`HQ ${lockHQ}`}</T3D>
    </View>}
    {/* A tag may run a little past a narrow hit area rather than clip the name. */}
    <View style={[GLASS, st.label, { maxWidth: width + 16, paddingHorizontal: width < 84 ? 5 : 8 }, muted && st.labelMuted]}>
      <T3D size={width < 84 ? 9 : 10} stroke={0} color={muted ? GLASS_INK.soft : GLASS_INK.primary} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={st.labelText}>{label}</T3D>
    </View>
    {!!endsAt && <BuildTimer endsAt={endsAt} />}
  </Pressable>;
});

/** Countdown chip under a building that is being built or upgraded. */
function BuildTimer({ endsAt }: { endsAt: number }) {
  const now = useScreenNow(1000);
  // The level lands on the next game tick; never show a blank chip meanwhile.
  return <View style={[GLASS, st.timer]}><Icon3D name="hammer" material="gold" size={11} flat />
    <T3D size={10} stroke={0} color={GLASS_INK.money} style={st.timerText}>{endsAt > now ? fmtDuration(endsAt - now) : t('Finishing…')}</T3D></View>;
}

function BuilderBadge({ builds, hqLevel, at }: { builds: CityBuild[] | undefined; hqLevel: number; at: { x: number; y: number } }) {
  const now = useScreenNow(1000);
  const busy = busyBuilds(builds, now).length, total = builderCount(hqLevel);
  return <View pointerEvents="none" style={[GLASS, st.builders, { top: at.y - 12, left: at.x - 60 }]} testID="city-builders">
    <Icon3D name="hammer" material={busy >= total ? 'red' : 'green'} size={13} flat />
    <T3D size={11} stroke={0} color={GLASS_INK.primary} numberOfLines={1} style={st.timerText}>{t('Builders {{v1}}/{{v2}}', { v1: total - busy, v2: total })}</T3D>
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
    return { def, ok: verdict.ok && !wallReason, reason: wallReason ?? verdict.reason, built, cost, seconds, standing };
  }).filter(r => !r.built)
    // What can be built now first, then by the HQ level that opens it.
    .sort((a, b) => Number(b.ok) - Number(a.ok) || a.def.minHQ - b.def.minHQ);
  const needsWorld = !worldReady && rows.some(r => r.reason === 'Enter the World first');
  const build = (id: CityBuildingId) => {
    const r = place(plot, id, worldReady);
    if (r.ok) { haptics.success(); toast.show({ variant: 'success', title: id === 'wall' && wallLevel > 0 ? t('Wall placed')
      : t('Construction started: {{v1}}', { v1: translateLabel(CITY_BUILDING[id].name) }) }); onClose(); }
    else { haptics.tap(); toast.show({ variant: 'warning', title: translateLabel(r.reason) }); }
  };
  return <Modal3D visible onClose={onClose} title="Build" headerTone="green" scrollable maxWidth={440}>
    <View style={st.stack}>
      {!rows.length && <Caption localize align="center">Every building is already standing.</Caption>}
      {needsWorld && <Well contentStyle={st.menuRow}>
        <Icon3D name="globe" material="blue" size={28} />
        <Caption localize size={12} style={st.flex}>Army buildings belong to your estate in the shared World. Enter the World to place them.</Caption>
        <Btn3D label="World" size="sm" material="blue" onPress={() => { onClose(); onWorld(); }} />
      </Well>}
      {rows.map(({ def, ok, reason, cost, seconds, standing }) => <Well key={def.id} contentStyle={st.menuRow}>
        <CityBuildingArt id={def.id} size={64} />
        <View style={st.flex}>
          <ValueSm size={15}>{standing ? t('Place your wall (level {{v1}})', { v1: wallLevel }) : translateLabel(def.name)}</ValueSm>
          <Caption localize size={11} numberOfLines={2}>{def.blurb}</Caption>
          <View style={st.meta}>
            <Caption size={11} ink={cost ? (cash >= cost ? 'good' : 'bad') : 'good'}>{cost ? fmt(cost) : t('Free')}</Caption>
            {seconds > 0 && <><Icon3D name="clock" material="steel" size={13} /><Caption size={11}>{fmtDuration(seconds * 1000)}</Caption></>}
          </View>
          {!ok && !!reason && reason !== 'Enter the World first' && <Caption localize size={10} ink="warn">{reason}</Caption>}
        </View>
        <Btn3D label={standing ? 'Place' : 'Build'} size="sm" material={ok ? 'green' : 'dim'} disabled={!ok} onPress={() => build(def.id)} testID={`city-build-${def.id}`} />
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
      {/* Only local work uses builders (the World's buildings run on its own queue), and only until the second one joins. */}
      {!placing && building === 'wall' && builderCount(hqLevel) < 2 && <Caption localize size={10} align="center">Upgrades take time. One builder works at a time; a second joins at HQ 6.</Caption>}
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
        <Icon3D name="clock" material="steel" size={14} /><Caption size={12}>{fmtDuration(hqBuildSeconds(next) * 1000)}</Caption></View>
      {!verdict.ok && <Caption size={11} ink="warn">{translateLabel(verdict.reason)}</Caption>}
    </Well>
    <View style={st.row}>
      <Btn3D label="Requirements" size="sm" material="steel" style={st.flex} onPress={onOpenHQ} />
      <Btn3D label="Upgrade" size="sm" material={verdict.ok ? 'green' : 'dim'} disabled={!verdict.ok} style={st.flex} testID="city-upgrade-hq"
        onPress={() => {
          const r = upgradeHQ();
          if (r.ok) { haptics.success(); toast.show({ variant: 'success', title: t('HQ construction started · ready in {{v1}}', { v1: fmtDuration(hqBuildSeconds(r.level) * 1000) }) }); }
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
        <Icon3D name="clock" material="steel" size={14} /><Caption size={12}>{fmtDuration(wallBuildSeconds(verdict.to.level) * 1000)}</Caption></View>}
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
    } catch (e) { toast.show({ variant: 'warning', title: translateLabel('Action unavailable'), subtitle: userMessage(e, '') || undefined }); }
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
          <Caption size={12}>{t('Level {{v1}} of {{v2}}', { v1: quote.level, v2: WORLD_MAX_LEVEL })}</Caption></View>
        <Caption localize size={11}>{rule.benefit}</Caption>
        {job && end > now ? <View style={st.meta}><Icon3D name="hammer" material="gold" size={12} flat /><Caption size={12} ink="warn">{fmtDuration(end - now)}</Caption></View>
          : !done && <View style={st.meta}><Caption size={12} ink={account.credits >= quote.credits ? 'good' : 'bad'}>{t('{{v1}} credits', { v1: quote.credits.toLocaleString() })}</Caption>
            <Icon3D name="clock" material="steel" size={14} /><Caption size={12}>{fmtDuration(quote.seconds * 1000)}</Caption></View>}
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
  level: { position: 'absolute', top: 4, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  levelText: { fontFamily: 'Nunito_900Black' },
  label: { marginTop: -10, paddingVertical: 2, borderRadius: 8, alignSelf: 'center' },
  lock: { position: 'absolute', top: 2, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 7, backgroundColor: 'rgba(12,30,24,0.86)' },
  labelMuted: { opacity: 0.85 },
  labelText: { fontFamily: 'Nunito_800ExtraBold' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 7 },
  timerText: { fontFamily: 'Nunito_800ExtraBold', fontVariant: ['tabular-nums'] },
  builders: { position: 'absolute', width: 120, height: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 12 },
});
