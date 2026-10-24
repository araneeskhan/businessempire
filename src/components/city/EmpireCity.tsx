/**
 * EmpireCity — the diorama of everything you own.
 *
 * ── Why this screen exists ─────────────────────────────────────────────────
 * The game tracks 40-odd catalogs and renders all of them as panels of
 * numbers. Nothing anywhere shows the player the thing they built. This does:
 * every property is a building, and the skyline is a direct function of the
 * save. Buy an apartment and an apartment appears; upgrade it and it grows.
 *
 * ── What it does NOT do ────────────────────────────────────────────────────
 * It grants no money, consumes no resource and reads no clock the game
 * balances against. It is a pure VIEW of `ownedProperties`. Tapping a building
 * pops a coin and tells you what it is — deliberately no faucet, so the city
 * can never become a tap-to-earn mechanic that has to be balanced.
 *
 * ── Performance ────────────────────────────────────────────────────────────
 * Three things keep this cheap, all of them load-bearing:
 *
 *  1. `useScreenNow(60_000)` is called HERE, not in DashboardScreen, and at a
 *     one-minute resolution. The scene is a function of the hour, so a
 *     per-second clock would redraw ~30 SVG nodes 60× more often for a colour
 *     change no eye can see. Per CLAUDE.md: smallest component, coarsest
 *     resolution that still looks right.
 *  2. `<CityScene>` is memoised on (plan, night bucket, heat bucket). Tapping
 *     a building mutates only the coin-pop list in the PARENT, so the SVG does
 *     not re-render on tap — otherwise every tap would rebuild the skyline.
 *  3. The scene is static. All motion lives in the tap feedback, which is a
 *     Reanimated transform on an overlay <View> — never an animated SVG prop,
 *     and never a layout property.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import Svg, {
  Defs, LinearGradient, Stop, Rect, Circle, Ellipse, G, Path, Line,
} from 'react-native-svg';
import Animated, {
  cancelAnimation, Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';

import { useGameStore, PROPERTY_CATALOG } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { haptics } from '../../theme/haptics';
import { Panel, Caption, ValueSm } from '../ui3d';
import {
  planCity, rand01, CITY_W, CITY_H, HORIZON_Y, SHORE_Y,
  type CityLot, type CityPlan,
} from './cityLayout';
import { Building, paletteFor, mix } from './buildings';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";


// ─────────────────────────────────────────────────────────────────────────────
// Time of day
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 0 = high noon, 1 = midnight, smooth through dawn and dusk.
 *
 * A cosine over the 24h clock rather than a set of if-branches: branches give
 * you a city that snaps from "day" to "night" at a threshold, and the snap is
 * very visible when it lands mid-session.
 */
export function nightFactorAt(ms: number): number {
  const d = new Date(ms);
  const hours = d.getHours() + d.getMinutes() / 60;
  return (Math.cos((hours / 24) * Math.PI * 2) + 1) / 2;
}

/** Peaks at 1 during dawn/dusk, 0 at noon and midnight. Drives the warm band. */
function goldenFactor(night: number): number {
  return Math.max(0, 1 - Math.abs(night - 0.5) * 2);
}

const SKY_DAY_TOP    = '#3B82C4';
const SKY_DAY_BOTTOM = '#BBDDF2';
const SKY_NIGHT_TOP  = '#05060F';
const SKY_NIGHT_BOT  = '#1A1B3A';
const GOLDEN         = '#F97316';

// ─────────────────────────────────────────────────────────────────────────────
// Static scene
// ─────────────────────────────────────────────────────────────────────────────

interface SceneProps {
  plan: CityPlan;
  night: number;
  heat: number;
}

const STAR_COUNT = 26;

function Stars({ night }: { night: number }) {
  if (night < 0.25) return null;
  const opacity = Math.min(1, (night - 0.25) / 0.45);
  return (
    <G opacity={opacity}>
      {Array.from({ length: STAR_COUNT }).map((_, i) => {
        // Fixed seed — the constellation is the same every night, like a real one.
        const x = rand01(0xC17A, i * 3) * CITY_W;
        const y = rand01(0xC17A, i * 3 + 1) * (HORIZON_Y - 20);
        const r = 0.35 + rand01(0xC17A, i * 3 + 2) * 0.7;
        return <Circle key={i} cx={x} cy={y} r={r} fill="#FFFFFF" opacity={0.35 + r * 0.5} />;
      })}
    </G>
  );
}

function Sky({ night }: { night: number }) {
  const golden = goldenFactor(night);
  const top = mix(SKY_DAY_TOP, SKY_NIGHT_TOP, night);
  const bottom = mix(mix(SKY_DAY_BOTTOM, SKY_NIGHT_BOT, night), GOLDEN, golden * 0.42);

  // The sun and the moon are the same body on the same arc, cross-fading —
  // so they can never both be up, and neither ever pops in at a threshold.
  const arcT = 1 - night;              // 0 at midnight, 1 at noon
  const sunX = CITY_W * (0.12 + 0.76 * arcT);
  const sunY = HORIZON_Y - 18 - Math.sin(Math.PI * arcT) * 72;
  const moonX = CITY_W * (0.88 - 0.76 * arcT);
  const moonY = HORIZON_Y - 18 - Math.sin(Math.PI * night) * 72;

  return (
    <G>
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={top} />
          <Stop offset="1" stopColor={bottom} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={CITY_W} height={HORIZON_Y + 2} fill="url(#sky)" />
      <Stars night={night} />

      {night < 0.86 && (
        <G opacity={Math.min(1, (0.86 - night) / 0.3)}>
          <Circle cx={sunX} cy={sunY} r={13} fill={mix('#FFF6C2', GOLDEN, golden * 0.7)} opacity={0.28} />
          <Circle cx={sunX} cy={sunY} r={7.5} fill={mix('#FFFBEB', '#FDBA74', golden)} />
        </G>
      )}
      {night > 0.34 && (
        <G opacity={Math.min(1, (night - 0.34) / 0.3)}>
          <Circle cx={moonX} cy={moonY} r={11} fill="#E2E8F0" opacity={0.16} />
          <Circle cx={moonX} cy={moonY} r={6} fill="#F1F5F9" />
          <Circle cx={moonX + 2.4} cy={moonY - 1.6} r={5} fill={mix(SKY_NIGHT_TOP, '#1A1B3A', 0.5)} />
        </G>
      )}

      {/* haze at the horizon — the single cheapest depth cue there is */}
      <Rect
        x={0}
        y={HORIZON_Y - 26}
        width={CITY_W}
        height={28}
        fill={mix(bottom, '#FFFFFF', 0.32)}
        opacity={0.34}
      />
    </G>
  );
}

function Ground({ night }: { night: number }) {
  const land = mix('#2F3A2E', '#0C1020', night * 0.6);
  const promenade = mix('#3E4A50', '#111528', night * 0.6);
  const water = mix('#2D6E93', '#070C22', night * 0.72);
  const foam = mix(water, '#FFFFFF', 0.25);
  return (
    <G>
      <Rect x={0} y={HORIZON_Y} width={CITY_W} height={SHORE_Y - HORIZON_Y} fill={land} />
      <Rect x={0} y={SHORE_Y - 6} width={CITY_W} height={6} fill={promenade} />
      <Rect x={0} y={SHORE_Y} width={CITY_W} height={CITY_H - SHORE_Y} fill={water} />
      {/* reflection bands — horizontal only, which is what reads as calm water */}
      {Array.from({ length: 7 }).map((_, i) => {
        const y = SHORE_Y + 3 + i * 4.4;
        const w = CITY_W * (0.28 + rand01(0x5EA, i) * 0.5);
        const x = rand01(0x5EA, i + 40) * (CITY_W - w);
        return <Rect key={i} x={x} y={y} width={w} height={0.9} rx={0.45} fill={foam} opacity={0.10 + rand01(0x5EA, i + 80) * 0.12} />;
      })}
      {/* shoreline */}
      <Rect x={0} y={SHORE_Y} width={CITY_W} height={0.8} fill={foam} opacity={0.4} />
    </G>
  );
}

/**
 * Heat is the crime system leaking into the skyline: at high heat the
 * waterfront picks up a red/blue wash and a searchlight. It is the only place
 * outside the Crime tab where heat is visible at a glance, which is the point.
 */
function HeatWash({ heat }: { heat: number }) {
  if (heat < 35) return null;
  const t = Math.min(1, (heat - 35) / 55);
  return (
    <G opacity={t}>
      <Ellipse cx={CITY_W * 0.26} cy={SHORE_Y - 4} rx={70} ry={26} fill="#EF4444" opacity={0.22} />
      <Ellipse cx={CITY_W * 0.68} cy={SHORE_Y - 4} rx={70} ry={26} fill="#3B82F6" opacity={0.20} />
      <Path
        d={`M ${CITY_W * 0.5} ${SHORE_Y} L ${CITY_W * 0.34} ${HORIZON_Y - 46} L ${CITY_W * 0.56} ${HORIZON_Y - 52} Z`}
        fill="#FFFFFF"
        opacity={0.09 * t}
      />
    </G>
  );
}

/** The pre-first-property state. An empty lot you are meant to want to fill. */
function EmptyLot({ night }: { night: number }) {
  const stroke = mix('#94A3B8', '#475569', night * 0.5);
  return (
    <G>
      <Path
        d={`M 108 ${SHORE_Y - 10} L 232 ${SHORE_Y - 10} L 232 ${HORIZON_Y + 8} L 108 ${HORIZON_Y + 8} Z`}
        fill="#000000"
        opacity={0.16}
      />
      <Path
        d={`M 108 ${SHORE_Y - 10} L 232 ${SHORE_Y - 10} L 232 ${HORIZON_Y + 8} L 108 ${HORIZON_Y + 8} Z`}
        stroke={stroke}
        strokeWidth={1.4}
        strokeDasharray="5 4"
        fill="none"
      />
      {/* for-sale sign */}
      <Line x1={140} y1={SHORE_Y - 10} x2={140} y2={SHORE_Y - 26} stroke={stroke} strokeWidth={1.4} />
      <Rect x={126} y={SHORE_Y - 36} width={30} height={12} rx={1.6} fill={mix('#E2E8F0', '#334155', night * 0.55)} />
      <Line x1={131} y1={SHORE_Y - 32} x2={151} y2={SHORE_Y - 32} stroke={stroke} strokeWidth={1.1} />
      <Line x1={131} y1={SHORE_Y - 28.5} x2={145} y2={SHORE_Y - 28.5} stroke={stroke} strokeWidth={1.1} />
    </G>
  );
}

const CityScene = React.memo(function CityScene({ plan, night, heat }: SceneProps) {
  const colorById = useMemo(() => {
    const m: Record<string, string> = {};
    for (const p of PROPERTY_CATALOG) m[p.id] = p.color;
    return m;
  }, []);

  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${CITY_W} ${CITY_H}`}>
      <Sky night={night} />
      <Ground night={night} />
      {plan.lots.length === 0 && <EmptyLot night={night} />}
      {plan.lots.map(lot => (
        <Building
          key={lot.key}
          lot={lot}
          night={night}
          pal={paletteFor(colorById[lot.propId] ?? '#64748B', night)}
        />
      ))}
      <HeatWash heat={heat} />
      {/* vignette, matching CanvasBackdrop's falloff so the panel sits in the page */}
      <Defs>
        <LinearGradient id="vig" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#000000" stopOpacity={0.22} />
          <Stop offset="0.35" stopColor="#000000" stopOpacity={0} />
          <Stop offset="1" stopColor="#000000" stopOpacity={0.28} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={CITY_W} height={CITY_H} fill="url(#vig)" />
    </Svg>
  );
}, (a, b) =>
  a.plan === b.plan &&
  // Bucket the continuous inputs — a 1% change in either is not worth a redraw.
  Math.round(a.night * 40) === Math.round(b.night * 40) &&
  Math.round(a.heat / 5) === Math.round(b.heat / 5),
);

// ─────────────────────────────────────────────────────────────────────────────
// Tap feedback
// ─────────────────────────────────────────────────────────────────────────────

/** Grid units → a percentage string, so nothing here needs a measured width. */
function pct(v: number, of: number): `${number}%` {
  return `${(v / of) * 100}%`;
}

interface Pop {
  id: number;
  /** Position as a percentage of the stage — see the note in EmpireCity. */
  xPct: `${number}%`;
  yPct: `${number}%`;
  label: string;
}

function CoinPop({ pop, onDone }: { pop: Pop; onDone: (id: number) => void }) {
  const p = useSharedValue(0);

  React.useEffect(() => {
    p.value = withTiming(1, { duration: 950, easing: Easing.out(Easing.quad) }, finished => {
      if (finished) runOnJS(onDone)(pop.id);
    });
    return () => cancelAnimation(p);
  }, [onDone, p, pop.id]);

  const style = useAnimatedStyle(() => ({
    opacity: p.value < 0.12 ? p.value / 0.12 : 1 - (p.value - 0.12) / 0.88,
    transform: [
      { translateY: -40 * p.value },
      { scale: 0.6 + 0.5 * Math.min(1, p.value * 5) },
    ],
  }));

  return (
    <Animated.View pointerEvents="none" style={[s.pop, { left: pop.xPct, top: pop.yPct }, style]}>
      <View style={s.popPill}>
        <ValueSm localize size={12} ink="money">{pop.label}</ValueSm>
      </View>
    </Animated.View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Public component
// ─────────────────────────────────────────────────────────────────────────────

export interface EmpireCityProps {
  /** Fired on tap, after the local coin pop — wire to PropertyDetailModal. */
  onPressProperty?: (propId: string) => void;
  /** Panel header. Pass `false` for a bare scene. */
  title?: string | false;
}

export const EmpireCity = React.memo(function EmpireCity({ onPressProperty, title = 'Your Empire' }: EmpireCityProps) {
  const ownedProperties = useGameStore(st => st.ownedProperties);
  const heat = useGameStore(st => st.heat ?? 0);
  // One minute is the coarsest resolution the sky can move at without the
  // change being visible as a step. See the perf note at the top of the file.
  const now = useScreenNow(60_000);

  const [pops, setPops] = useState<Pop[]>([]);
  const popId = useRef(0);

  const night = nightFactorAt(now);
  const plan = useMemo(
    () => planCity(ownedProperties, PROPERTY_CATALOG),
    [ownedProperties],
  );

  const dropPop = useCallback((id: number) => {
    setPops(prev => prev.filter(p => p.id !== id));
  }, []);

  const tapLot = useCallback((lot: CityLot) => {
    haptics.tap();
    const def = PROPERTY_CATALOG.find(p => p.id === lot.propId);
    const id = ++popId.current;
    setPops(prev => [
      // Cap concurrent pops: a fast tapper should not be able to mount 50
      // Reanimated nodes at once.
      ...prev.slice(-5),
      {
        id,
        xPct: pct(lot.x, CITY_W),
        yPct: pct(lot.baseY - lot.h, CITY_H),
        // No emoji prefix: the pop is a TEXT node, so the mark would render in
        // the device's own emoji font at its own size — and the building the
        // player just tapped is already the picture.
        label: `${def?.name ?? lot.propId} ×${lot.ownedCount}`,
      },
    ]);
    onPressProperty?.(lot.propId);
  }, [onPressProperty]);

  // Everything overlaid on the scene is positioned in PERCENTAGES of the
  // stage, never in pixels measured from onLayout.
  //
  // The pixel version of this silently rendered nothing: the stage got its
  // height from `aspectRatio` and laid out correctly, but its `onLayout` never
  // delivered a width, so the `width > 0` guard stayed false forever and the
  // whole city was gated behind a measurement it never received. Percentages
  // need no measurement, so there is no guard, no first-frame gap, and no
  // resize handling — the box already scales with the viewport.
  const scene = (
    <View style={s.stage}>
      <View style={s.canvas}>
        <CityScene plan={plan} night={night} heat={heat} />
      </View>

      {/* Hit targets live in RN, not in SVG: <G onPress> hit-testing on a thin
          vector silhouette is unreliable across platforms. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {plan.lots.map(lot => (
          <Pressable
            key={lot.key}
            onPress={() => tapLot(lot)}
            accessibilityRole="button"
            accessibilityLabel={`${lot.propId}, ${lot.ownedCount} owned`}
            style={{
              position: 'absolute',
              left: pct(lot.x - lot.w / 2, CITY_W),
              top: pct(lot.baseY - lot.h, CITY_H),
              width: pct(lot.w, CITY_W),
              height: pct(lot.h, CITY_H),
            }}
          />
        ))}
      </View>

      {pops.map(p => <CoinPop key={p.id} pop={p} onDone={dropPop} />)}
    </View>
  );

  if (title === false) return scene;

  return (
    <Panel title={title} flush>
      {scene}
      <View style={s.footer}>
        <Caption localize size={11}>
          {plan.totalOwned === 0
            ? 'Empty lot — buy your first property'
            : <GameLocalizedMessage message="Properties: {{count}} / Districts: {{districts}}" values={{count: plan.totalOwned.toLocaleString(), districts: plan.distinctTiers}} />}
        </Caption>
        <Caption localize size={11}>{night > 0.55 ? 'Night' : night > 0.3 ? 'Dusk' : 'Day'}</Caption>
      </View>
    </Panel>
  );
});

const s = StyleSheet.create({
  // aspectRatio reserves the full height on the FIRST layout pass, so the
  // panel does not collapse to 0px and shove the rest of the Dashboard up for
  // a frame before `width` is known.
  //
  // Clipping belongs on the canvas, not the stage: a coin pop fired from a
  // rooftop translates 40px UP, which is outside the scene box. Clipping the
  // stage would guillotine it mid-flight.
  stage: { width: '100%', aspectRatio: CITY_W / CITY_H },
  canvas: { width: '100%', overflow: 'hidden' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
  },
  // left/top land on the building's top-centre; the margins re-centre the pill
  // on that point without needing to know the stage's pixel width.
  pop: { position: 'absolute', width: 120, marginLeft: -60, marginTop: -26, alignItems: 'center' },
  popPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    // The coin pop floats over the SVG scene, which is always a lit night/day
    // sky regardless of app theme — so this stays dark on purpose. It is
    // reading against the diorama, not against the panel behind it.
    backgroundColor: 'rgba(7,7,14,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.45)',
  },
});

export default EmpireCity;
