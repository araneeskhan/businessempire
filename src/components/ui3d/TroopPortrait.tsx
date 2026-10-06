/**
 * TroopPortrait - material-tinted cameos for all seven troop classes.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * The five classes were drawn with `Icon3D` glyphs borrowed from the shared
 * vocabulary: `helmet`, `crosshair`, `dagger`, `shield`, `spy`. Three of those
 * five are doing double duty elsewhere in the SAME screen — `dagger` is the
 * attack stat on every research card, `shield` is the defense stat AND the
 * `favoured` threat verdict, `crosshair` is the range stat AND the `even`
 * verdict. So a battle report could print a row of Raiders under a stat header
 * marked with the identical blade, and the Warden card wore the mark its own
 * defense stat was already using.
 *
 * A troop class is not a stat and it is not a category — it is WHO you are
 * sending. These are the five characters of the army loop, compared against
 * each other constantly (down the recruit list, across the queue bays, in every
 * battle report's composition row), which is exactly the case `HeroPortrait`
 * was built for. This is that treatment applied to the roster the player
 * actually spends money on.
 *
 * ── Same cameo contract as HeroPortrait ────────────────────────────────────
 * The frame and SVG fallback use three tones from the troop's material.
 * Authored raster portraits take precedence when available; locked units use
 * silhouettes. Heavy and air units have distinct SVG artwork, not reused faces.
 *
 * ── Reading at 28px ────────────────────────────────────────────────────────
 * SILHOUETTE does all the work, and the five are deliberately separated by
 * HEADGEAR — the one region of a bust that survives being shrunk:
 *
 *   Enforcer     · rounded riot dome, full visor band
 *   Sharpshooter · peaked cap + a rifle barrel crossing the shoulder line
 *   Raider       · a spiked mohawk crest — the only jagged top in the set
 *   Warden       · flat-topped great helm above a tower shield
 *   Operative    · NO headgear at all, bare crown + earpiece wire
 *
 * That last one is the deliberate odd-one-out: four distinct hat shapes plus
 * one bare head separate faster at 28px than five variations on a hat would.
 *
 * ── Adding a class ─────────────────────────────────────────────────────────
 * Add a `BustFn` to TROOP_BUSTS keyed on the `TroopClassId`. It takes
 * `(sil, det, hi)` — darkest / mid / brightest, all derived from the material —
 * and must never hard-code a colour. Keep the mass inside the r=25 well circle
 * at (32,32); anything past it is cropped by the frame, which is what makes the
 * shoulders read as a bust rather than a sticker.
 */
import React from 'react';
import { View, Image, type ViewStyle } from 'react-native';
import Svg, {
  G, Path, Rect, Circle, Ellipse, Polygon, Defs, LinearGradient, RadialGradient, Stop, ClipPath,
} from 'react-native-svg';
import { resolveMaterial, type MaterialName, type Material } from '../../theme/skin';
import { TROOP_IMAGES, type TroopClassId } from '../../data/troops';

let _troopPortraitCounter = 0;

/** Authoring grid — double `Icon3D`'s 32, matching HeroPortrait. */
const VB = 64;
/** Outer medallion radius. */
const R_OUTER = 30.2;
/** The recessed disc the bust sits in. The frame band is the difference. */
const R_WELL = 25.2;

type BustFn = (sil: string, det: string, hi: string) => React.ReactNode;

/** Shoulders + neck. Every bust starts here so the five share a body line. */
const body = (sil: string) => (
  <>
    <Rect x={28.2} y={32.8} width={7.6} height={8.4} rx={2.2} fill={sil} />
    <Path d="M13 60 Q13.4 45.6 24.6 41.6 H39.4 Q50.6 45.6 51 60 Z" fill={sil} />
  </>
);

/** The face mass. Drawn after the body so the jaw sits over the neck. */
const head = (sil: string, rx = 9.2) => (
  <Ellipse cx={32} cy={26.4} rx={rx} ry={10.4} fill={sil} />
);

export const TROOP_BUSTS = {
  /**
   * Enforcers — riot dome + full visor band, slab pauldrons.
   * The heaviest, most closed silhouette in the set: no face is visible at all,
   * which is the point of the class (a wall of identical helmets).
   */
  infantry: (sil, det, hi) => (
    <>
      {body(sil)}
      {/* Slab pauldrons — mass on the shoulder line reads as armour at 28px. */}
      <Path d="M14.6 52 Q15.4 43.4 24.4 41.4 L26 48.6 Q19.4 50 18.2 56 Z" fill={det} />
      <Path d="M49.4 52 Q48.6 43.4 39.6 41.4 L38 48.6 Q44.6 50 45.8 56 Z" fill={det} />
      {head(sil)}
      {/* The dome comes down past the ears — a closed curve, no brim, no peak. */}
      <Path d="M21.4 28.4 Q21.4 12.6 32 12.6 Q42.6 12.6 42.6 28.4 Q42.6 31 40 31 H24 Q21.4 31 21.4 28.4 Z" fill={sil} />
      {/* Visor band. The single brightest horizontal in the set. */}
      <Rect x={22.2} y={22.4} width={19.6} height={4.6} rx={2.3} fill={hi} />
      <Rect x={21.4} y={20.4} width={21.2} height={2.4} rx={1.2} fill={det} />
      {/* Crest ridge over the crown. */}
      <Rect x={30.6} y={12.4} width={2.8} height={8} rx={1.4} fill={det} />
    </>
  ),

  /**
   * Sharpshooters — peaked cap and a scoped barrel crossing the shoulder.
   * The barrel is the identifier: it is the only bust whose outline breaks the
   * head/shoulder envelope with a long straight, so it reads even when the cap
   * itself is three pixels tall.
   */
  ranged: (sil, det, hi) => (
    <>
      {body(sil)}
      {/* Barrel first, so the head and cap sit over it. */}
      <G transform="translate(32,40) rotate(-38)">
        <Rect x={-3} y={-1.7} width={30} height={3.4} rx={1.6} fill={det} />
        {/* Scope block + a bright lens cap at the muzzle end. */}
        <Rect x={7.4} y={-4.6} width={9} height={3.4} rx={1.4} fill={sil} />
        <Rect x={8.4} y={-4} width={7} height={1.5} rx={0.75} fill={hi} />
        <Circle cx={27.6} cy={0} r={1.9} fill={hi} />
      </G>
      {head(sil)}
      {/* Cap crown + a forward peak — a wedge, deliberately not a curve. */}
      <Path d="M22.2 21.8 Q22.2 12.8 32 12.8 Q41.8 12.8 41.8 21.8 Z" fill={sil} />
      <Path d="M20.4 21.4 H43.2 L45.8 25.4 Q45.8 26.6 43.6 26.4 L20.4 24 Z" fill={det} />
      {/* Shooting glass over the leading eye. */}
      <Circle cx={36.8} cy={28.4} r={3.2} fill={det} />
      <Circle cx={36.8} cy={28.4} r={1.6} fill={hi} />
    </>
  ),

  /**
   * Raiders — a spiked mohawk crest. The ONLY jagged crown in the five, which
   * is what makes it survive the queue bays at 24px; the bandana and blade are
   * bonuses at 46px+, never the identifier.
   */
  raider: (sil, det, hi) => (
    <>
      {body(sil)}
      {/* Blade slung across the back, pointing away from the mohawk's diagonal
          so the two spiky elements don't merge into one shape. */}
      <G transform="translate(32,46) rotate(24)">
        <Rect x={-16} y={-1.5} width={22} height={3} rx={1.2} fill={det} />
        <Polygon points="6,-2.6 15.6,0 6,2.6" fill={hi} />
      </G>
      {head(sil)}
      {/* The crest — five spikes of falling height, front to back. */}
      <Polygon points="29.4,20.4 31.4,8.6 33.4,20.4" fill={sil} />
      <Polygon points="26.2,21.4 27.8,11.4 30.2,21.4" fill={sil} />
      <Polygon points="32.8,20.6 35,10.4 36.8,21" fill={sil} />
      <Polygon points="23.6,23 24.8,15 27.2,22.4" fill={sil} />
      <Polygon points="36.2,21.6 38.4,13.8 39.6,23.4" fill={sil} />
      {/* War-paint band across the eyes. */}
      <Rect x={22.8} y={24.6} width={18.4} height={3.6} rx={1.1} fill={det} />
      <Rect x={26.4} y={25.4} width={3.2} height={2} rx={0.9} fill={hi} />
      <Rect x={34.4} y={25.4} width={3.2} height={2} rx={0.9} fill={hi} />
    </>
  ),

  /**
   * Wardens — flat-topped great helm behind a tower shield.
   * The shield is drawn LAST and sits over the chest, so the bust is the only
   * one in the set whose lower half is a hard geometric block rather than
   * shoulders. Defensive identity, stated as a silhouette.
   */
  guard: (sil, det, hi) => (
    <>
      {body(sil)}
      {head(sil, 8.6)}
      {/* Great helm: a flat crown, straight sides, one vertical sight slit.
          Squared off on purpose — the Enforcer's dome is the round one. */}
      <Path d="M22.6 30 V19.4 Q22.6 13 32 13 Q41.4 13 41.4 19.4 V30 Q41.4 31.6 39.4 31.6 H24.6 Q22.6 31.6 22.6 30 Z" fill={sil} />
      <Rect x={21.8} y={12.4} width={20.4} height={3} rx={1.4} fill={det} />
      <Rect x={30.8} y={19.4} width={2.4} height={10.6} rx={1.2} fill={hi} />
      {/*
        Heater shield across the chest.

        The first build drew a full-height tower shield planted from y=42.6 to
        the bottom of the 64 grid — but the well only reaches y≈57.2, so the
        frame cropped the point clean off and what survived was a rounded
        rectangle with a dot in it. Rendered at 74px that read as a household
        appliance, not a shield. It is sized to finish INSIDE the well now, so
        the taper actually resolves into a point.
      */}
      <Path d="M18.8 38.6 H45.2 V46.6 Q45.2 54.4 32 58.6 Q18.8 54.4 18.8 46.6 Z" fill={det} />
      <Path d="M21.8 41.2 H42.2 V46.4 Q42.2 52.4 32 55.6 Q21.8 52.4 21.8 46.4 Z" fill={sil} />
      {/*
        A heraldic CHEVRON, never a cross. A vertical bar crossed by a
        horizontal one is a medic mark — which is exactly what Dana Volkov's
        hero portrait wears, and the hero strip sits on this same screen. Same
        collision the Okafor crate comment in HeroPortrait documents.
      */}
      <Polygon points="32,43.4 39.4,51.4 36,51.4 32,47 28,51.4 24.6,51.4" fill={hi} />
    </>
  ),

  /**
   * Operatives — no headgear at all. Bare crown, dark shades, an earpiece with
   * the wire running into a popped collar.
   *
   * The deliberate odd-one-out. Four hat shapes plus one bare head separate at
   * a glance; five hats would not. Kept distinct from the Wraith hero's cowl
   * (which hides a face inside a hood) — this one shows the whole head and
   * hides only the eyes, because the character is "plausibly a civilian", not
   * "faceless".
   */
  spy: (sil, det, hi) => (
    <>
      {body(sil)}
      {/* Popped collar — two wedges rising past the jaw line. */}
      <Path d="M24.6 41.6 L32 50.6 L22.2 46.4 Q22 43 24.6 41.6 Z" fill={det} />
      <Path d="M39.4 41.6 L32 50.6 L41.8 46.4 Q42 43 39.4 41.6 Z" fill={det} />
      {head(sil, 8.8)}
      {/* Slicked crown — a HAIRLINE, not a cap. The first build spanned the
          full skull width and read as a fifth piece of headgear, which throws
          away the whole point of this bust being the bare-headed one. It sits
          inside the head's silhouette and leaves the crown edge showing. */}
      <Path d="M25.4 21.4 Q26.6 16.8 32 16.8 Q37.4 16.8 38.6 21.4 Q35.4 19 32 19 Q28.6 19 25.4 21.4 Z" fill={det} />
      {/* Shades: one continuous bar, so it reads as eyewear and not as eyes. */}
      <Path d="M23.4 25.6 H40.6 V27.2 Q40.6 30.8 36.4 30.8 Q33.4 30.8 32.8 28.2 H31.2 Q30.6 30.8 27.6 30.8 Q23.4 30.8 23.4 27.2 Z" fill={det} />
      <Rect x={25} y={26.4} width={4.4} height={1.5} rx={0.75} fill={hi} />
      {/* Earpiece + wire — the one bright curve, running down into the collar. */}
      <Circle cx={41.2} cy={28.4} r={2} fill={hi} />
      <Path d="M41.8 30.4 Q43.4 35.6 40.2 41.4" fill="none" stroke={hi} strokeWidth={1.5} strokeLinecap="round" />
    </>
  ),

  /** Juggernauts: an enclosed exosuit with broad, squared shoulders. */
  heavy: (sil, det, hi) => (
    <>
      <Path d="M14 58 V36 L23 31 H41 L50 36 V58 Z" fill={sil} />
      <Rect x={13} y={32} width={12} height={16} rx={3} fill={det} />
      <Rect x={39} y={32} width={12} height={16} rx={3} fill={det} />
      <Path d="M22 32 V17 L27 12 H37 L42 17 V32 L37 37 H27 Z" fill={sil} />
      <Rect x={25} y={20} width={14} height={5} rx={1} fill={hi} />
      <Path d="M25 39 H39 L36 53 H28 Z" fill={det} />
      <Rect x={29} y={41} width={6} height={4} rx={1} fill={hi} />
      <Path d="M16 38 H22 M42 38 H48 M16 43 H22 M42 43 H48" stroke={hi} strokeWidth={2} />
    </>
  ),

  /** Drones: four rotors and a central camera, distinct from human operatives. */
  air: (sil, det, hi) => (
    <>
      <Path d="M19 19 L45 45 M45 19 L19 45" stroke={sil} strokeWidth={7} strokeLinecap="round" />
      {[ [19, 19], [45, 19], [19, 45], [45, 45] ].map(([cx, cy]) => (
        <G key={`${cx}_${cy}`}>
          <Circle cx={cx} cy={cy} r={8} fill={sil} />
          <Circle cx={cx} cy={cy} r={5.5} fill="none" stroke={det} strokeWidth={2} />
          <Path d={`M${cx - 4} ${cy} H${cx + 4}`} stroke={hi} strokeWidth={2} />
        </G>
      ))}
      <Path d="M25 25 L32 22 L39 25 V38 L32 42 L25 38 Z" fill={det} />
      <Circle cx={32} cy={34} r={5} fill={sil} />
      <Circle cx={32} cy={34} r={2.5} fill={hi} />
    </>
  ),

  /** Anything the catalogue gains before it gets a bust of its own. */
  _unknown: (sil, det) => (
    <>
      {body(sil)}
      {head(sil)}
      <Path d="M22.4 24 Q22 14 32 14 Q42 14 41.6 24 Z" fill={det} />
    </>
  ),
} satisfies Record<string, BustFn>;

export type TroopBustName = keyof typeof TROOP_BUSTS;

/**
 * How much ceremony the frame gets. Used to mark a class you cannot recruit
 * yet versus one that is carrying your army — the same second-signal role
 * `PortraitFlourish` plays for hero rarity.
 */
export type TroopFlourish = 'none' | 'spokes' | 'burst';

export interface TroopPortraitProps {
  /** Troop class id. Unknown ids fall back to the anonymous bust, never crash. */
  troop: string;
  size?: number;
  /** Any skin material — the whole portrait's palette derives from it. */
  material?: MaterialName | Material;
  flourish?: TroopFlourish;
  /**
   * Not yet unlocked: one flat tone, no interior detail. Deliberately not an
   * opacity drop, which reads as "disabled" rather than "not yet available" —
   * the same distinction the action-button rule draws.
   */
  silhouette?: boolean;
  style?: ViewStyle;
}

/** Radiating spokes behind the bust. Clipped to the well, so they crop cleanly. */
function rays(count: number, opacity: number) {
  return Array.from({ length: count }, (_, i) => (
    <G key={i} transform={`translate(32,32) rotate(${(360 / count) * i})`}>
      <Polygon points="-1.5,0 1.5,0 4.8,-32 -4.8,-32" fill="#FFFFFF" opacity={opacity} />
    </G>
  ));
}

export function TroopPortrait({
  troop, size = 46, material = 'slate', flourish = 'none', silhouette = false, style,
}: TroopPortraitProps) {
  const m = resolveMaterial(material);
  const bust = (TROOP_BUSTS as Record<string, BustFn>)[troop] ?? TROOP_BUSTS._unknown;
  const imageSource = !silhouette ? TROOP_IMAGES[troop as TroopClassId] : undefined;

  // Collision-free monotonic ID to ensure unique SVG gradient/clip namespaces on web
  const [instanceId] = React.useState(() => ++_troopPortraitCounter);
  const ringId = `tpr_${troop}_${instanceId}`;
  const wellId = `tpw_${troop}_${instanceId}`;
  const haloId = `tph_${troop}_${instanceId}`;
  const glossId = `tpg_${troop}_${instanceId}`;
  const clipId = `tpc_${troop}_${instanceId}`;

  // Three tones, all from the material.
  const sil = m.stroke;
  const det = silhouette ? m.stroke : m.edge;
  const hi = silhouette ? m.stroke : m.face[0];

  const wellDiameter = size * (R_WELL * 2 / VB);

  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]} pointerEvents="none">
      <Svg width={size} height={size} viewBox={`0 0 ${VB} ${VB}`}>
        <Defs>
          <LinearGradient id={ringId} x1="0" y1="0" x2="0" y2={VB} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={m.face[0]} stopOpacity={1} />
            <Stop offset="1" stopColor={m.face[1]} stopOpacity={1} />
          </LinearGradient>
          {/* The well is lit top-down — brightest exactly where the head is. */}
          <LinearGradient id={wellId} x1="0" y1={4} x2="0" y2={VB} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={m.face[0]} stopOpacity={1} />
            <Stop offset="0.62" stopColor={m.face[1]} stopOpacity={1} />
            <Stop offset="1" stopColor={m.edge} stopOpacity={1} />
          </LinearGradient>
          <RadialGradient id={haloId} cx="32" cy="27" r="17" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.4} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id={glossId} x1="0" y1="0" x2="0" y2={VB} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.42 + m.gloss * 0.34} />
            <Stop offset="0.44" stopColor="#FFFFFF" stopOpacity={0.08} />
            <Stop offset="0.62" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
          <ClipPath id={clipId}>
            <Circle cx={32} cy={32} r={R_WELL} />
          </ClipPath>
        </Defs>

        {/* 1 — keyline + hard extrusion */}
        <Circle cx={32} cy={34} r={R_OUTER + 1.3} fill={m.stroke} opacity={0.9} />
        <Circle cx={32} cy={32} r={R_OUTER + 1.3} fill={m.stroke} />
        <Circle cx={32} cy={32.9} r={R_OUTER} fill={m.edge} />

        {/* 2 — frame band */}
        <Circle cx={32} cy={32} r={R_OUTER} fill={`url(#${ringId})`} />

        {/* 3 — recessed well */}
        <Circle cx={32} cy={32} r={R_WELL + 1.2} fill={m.stroke} opacity={0.85} />
        <Circle cx={32} cy={32} r={R_WELL} fill={`url(#${wellId})`} />

        <G clipPath={`url(#${clipId})`}>
          {flourish === 'spokes' && rays(10, 0.1)}
          {flourish === 'burst' && (
            <>
              {rays(18, 0.13)}
              <Circle cx={32} cy={27} r={17} fill={`url(#${haloId})`} />
            </>
          )}
          {!imageSource && bust(sil, det, hi)}
        </G>

        {/* 4 — rim hairline along the lit top of the frame */}
        <Circle
          cx={32} cy={32} r={R_OUTER - 0.9}
          fill="none" stroke={m.rim} strokeWidth={1.2}
          strokeDasharray="46 100" strokeDashoffset={-16}
        />

        {/* 5 — gloss over the top */}
        <Circle cx={32} cy={32} r={R_OUTER} fill={`url(#${glossId})`} />
      </Svg>

      {/* 3D Troop Character Image Render */}
      {!!imageSource && (
        <View
          style={{
            position: 'absolute',
            width: wellDiameter,
            height: wellDiameter,
            borderRadius: wellDiameter / 2,
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Image
            source={imageSource}
            style={{
              width: wellDiameter * 0.92,
              height: wellDiameter * 0.92,
            }}
            resizeMode="contain"
          />
        </View>
      )}
    </View>
  );
}

export default TroopPortrait;
