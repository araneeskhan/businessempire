/**
 * HeroPortrait — hand-authored SVG cameo portraits for the hero roster.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * Heroes were drawn with borrowed `Icon3D` glyphs: the Quartermaster wore the
 * transport fleet's `truck`, the Field Medic wore the season ladder's `medal`,
 * the Street Boss wore the crew screen's `wheel`. Every one of those marks is
 * authored to say a CATEGORY — which is exactly right on a tab bar, on a crime
 * row and on a stock listing, and exactly wrong here. A hero is not a category.
 * Eight named characters with portraits, biographies and their own progression
 * were rendering as eight symbols that all belong to something else, and two of
 * them (`medal`, `key`) were doing double duty in the avatar picker at the same
 * time. `CLAUDE.md` already carved out heroes as "the one place a per-row glyph
 * is right" — this is that glyph finally existing.
 *
 * ── Why a cameo, not a face ────────────────────────────────────────────────
 * Painted portraits would need eight bitmaps, which reintroduces every problem
 * `Icon3D`'s header documents: per-asset aspect ratios, baked-in margins, a
 * palette that drifts from the skin the moment a material is retuned. So these
 * are CAMEOS — a near-black bust on a lit disc, three tones, all three pulled
 * from the same `Material` the card's rarity already uses. That means a hero
 * portrait is structurally incapable of clashing with the panel it sits on, and
 * a rarity retune moves the portraits with it.
 *
 * ── Reading at 30px ────────────────────────────────────────────────────────
 * These are compared side by side in the recruit results strip and in the equip
 * bays, so SILHOUETTE does all the work: a flat cap, a slumped beret, a
 * ponytail, a hood, a peaked cap, slicked hair, a riot helmet, an updo. No two
 * share an outline. Interior detail (a cigarette, a medic cross, goggles, a
 * hairpin) is a bonus at 46px+, never the thing that identifies them.
 *
 * ── Adding a hero ──────────────────────────────────────────────────────────
 * Add a `BustFn` to PORTRAITS keyed on the hero id. It takes `(sil, det, hi)`
 * — darkest / mid / brightest, all derived from the material — and must never
 * hard-code a colour. Keep the mass inside the r=25 well circle at (32,32);
 * anything past it is deliberately cropped by the frame, which is what makes
 * the shoulders read as a bust rather than a sticker.
 */
import React from 'react';
import { View, Image, StyleSheet, type ViewStyle } from 'react-native';
import Svg, {
  G, Path, Rect, Circle, Ellipse, Polygon, Defs, LinearGradient, RadialGradient, Stop, ClipPath,
} from 'react-native-svg';
import { resolveMaterial, type MaterialName, type Material } from '../../theme/skin';
import { HERO_IMAGES } from '../../data/heroes';

let _heroPortraitCounter = 0;

/** Authoring grid — double `Icon3D`'s 32, because a face needs the room. */
const VB = 64;
/** Outer medallion radius. */
const R_OUTER = 30.2;
/** The recessed disc the bust sits in. The frame band is the difference. */
const R_WELL = 25.2;

type BustFn = (sil: string, det: string, hi: string) => React.ReactNode;

/** Shoulders + neck. Every bust starts here so they share a body line. */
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

export const PORTRAITS = {
  /** Nico "Two-Time" Ruiz — flat cap, popped collar, cigarette going. */
  twotime: (sil, det, hi) => (
    <>
      {body(sil)}
      <Path d="M24.6 41.8 L32 53.4 L23.2 47.2 Z" fill={det} />
      <Path d="M39.4 41.8 L32 53.4 L40.8 47.2 Z" fill={det} />
      {head(sil)}
      <Path d="M22 21.6 Q22.6 13.6 32 13.6 Q41.4 13.6 42 21.6 Z" fill={sil} />
      <Circle cx={32} cy={13} r={1.6} fill={det} />
      <Path d="M18.4 21 H43 Q43.8 24.4 40.4 24.4 H21.4 Q17.4 24.4 18.4 21 Z" fill={det} />
      <G transform="translate(36.4,31.2) rotate(14)">
        <Rect x={0} y={-0.9} width={8} height={1.8} rx={0.9} fill={det} />
        <Circle cx={9.2} cy={0} r={1.4} fill={hi} />
      </G>
    </>
  ),

  /** Ren Okafor — slumped beret, chest strap, a crate riding the shoulder. */
  okafor: (sil, det, hi) => (
    <>
      {body(sil)}
      {head(sil)}
      <Path d="M20.8 22 Q20.8 13.2 32.4 13.2 Q44 13.2 44 19.4 Q44 22 40.4 22 Z" fill={sil} />
      <Circle cx={42.4} cy={13.4} r={1.8} fill={det} />
      <Rect x={21} y={21} width={21.6} height={2.6} rx={1.3} fill={det} />
      <G transform="translate(32,49) rotate(-28)">
        <Rect x={-15} y={-2.5} width={30} height={5} rx={2.2} fill={det} />
      </G>
      {/*
        A LID BAND plus two slats, never a centred cross.
        The first build strapped the crate with one horizontal and one vertical
        band through the middle — which is a PLUS SIGN, drawn on the same
        shoulder, in the same slate material, as Volkov's medic cross two cards
        below. Rendered side by side the Quartermaster read as a second medic.
      */}
      <Rect x={37.8} y={42.6} width={12.4} height={10.4} rx={1.8} fill={det} />
      <Rect x={37.8} y={45.4} width={12.4} height={1.9} fill={hi} />
      <Rect x={40.6} y={48} width={1.8} height={5} fill={hi} />
      <Rect x={45.4} y={48} width={1.8} height={5} fill={hi} />
    </>
  ),

  /** Dana Volkov — ponytail tied back, headband, cross on the shoulder. */
  volkov: (sil, det, hi) => (
    <>
      {body(sil)}
      <Path d="M39.6 22 Q49.6 25 48.4 34.6 Q47.4 41.6 42.4 40 Q46 34 44.4 28.6 Q43 24.4 39.6 23.6 Z" fill={sil} />
      {head(sil)}
      <Path d="M22.4 24 Q22 13.6 32 13.6 Q42 13.6 41.6 24 Q38.6 18.4 32 18.4 Q25.4 18.4 22.4 24 Z" fill={sil} />
      <Rect x={22.2} y={21.4} width={19.6} height={2.8} rx={1.4} fill={det} />
      <Rect x={38.6} y={45.2} width={9.4} height={3.2} rx={1.2} fill={hi} />
      <Rect x={41.7} y={42.1} width={3.2} height={9.4} rx={1.2} fill={hi} />
    </>
  ),

  /**
   * The Wraith — the one portrait built inverted on purpose.
   *
   * Every other bust is darkest-in-front; here the cowl takes the MID tone so
   * the hole where a face should be can be the darkest thing on the disc. Two
   * bright slits are the only feature. "Nobody's seen her face" is the
   * character, so the portrait must not show one.
   */
  wraith: (sil, det, hi) => (
    <>
      <Path d="M11.4 60 Q12.4 48 22 44.8 H42 Q51.6 48 52.6 60 Z" fill={sil} />
      <Path d="M32 11.4 Q47.4 15.4 49 35 Q49.6 45 46 52 L18 52 Q14.4 45 15 35 Q16.6 15.4 32 11.4 Z" fill={det} />
      <Path d="M32 17.6 Q42 20.2 42.6 32 Q43 40 38 44 H26 Q21 40 21.4 32 Q22 20.2 32 17.6 Z" fill={sil} />
      <G transform="translate(27.4,30.2) rotate(-9)">
        <Rect x={-3.2} y={-1.2} width={6.4} height={2.4} rx={1.2} fill={hi} />
      </G>
      <G transform="translate(36.6,30.2) rotate(9)">
        <Rect x={-3.2} y={-1.2} width={6.4} height={2.4} rx={1.2} fill={hi} />
      </G>
    </>
  ),

  /** Iron Marta Kessler — peaked cap, goggles pushed up, epaulettes. */
  ironmarta: (sil, det, hi) => (
    <>
      {body(sil)}
      <Rect x={15} y={44.8} width={9.4} height={3.6} rx={1.7} fill={det} />
      <Rect x={39.6} y={44.8} width={9.4} height={3.6} rx={1.7} fill={det} />
      {head(sil)}
      <Path d="M22 20.6 Q22 12.2 32 12.2 Q42 12.2 42 20.6 Z" fill={sil} />
      <Rect x={21.4} y={20} width={21.2} height={3.2} rx={1.4} fill={det} />
      <Path d="M17.4 23 H46.6 Q47.8 27.2 42 27.2 H22 Q16.2 27.2 17.4 23 Z" fill={sil} />
      <Circle cx={27} cy={17.2} r={3.4} fill={hi} />
      <Circle cx={37} cy={17.2} r={3.4} fill={hi} />
      <Rect x={29.6} y={16.2} width={4.8} height={2} rx={1} fill={det} />
    </>
  ),

  /** Vega Castellano — slicked hair, aviators, lapels and a tie. */
  vega: (sil, det, hi) => (
    <>
      {body(sil)}
      {head(sil)}
      <Path d="M21.6 24.4 Q21.4 13.4 32 13.4 Q42.6 13.4 42.4 24.4 Q40.4 18.6 32.6 19.2 Q25.8 19.6 21.6 24.4 Z" fill={sil} />
      <Path d="M22.4 26.2 H41.6 Q42.8 26.2 42.6 28 Q42.2 33.6 37 33.6 Q32.8 33.6 32 29.6 Q31.2 33.6 27 33.6 Q21.8 33.6 21.4 28 Q21.2 26.2 22.4 26.2 Z" fill={hi} />
      <Path d="M24.6 41.8 L32 54.4 L23.2 47.4 Z" fill={det} />
      <Path d="M39.4 41.8 L32 54.4 L40.8 47.4 Z" fill={det} />
      <Path d="M32 43.6 L34.8 47 L33.6 57 H30.4 L29.2 47 Z" fill={hi} />
    </>
  ),

  /** Colossus — the shoulders ARE the character; they overflow the frame. */
  colossus: (sil, det, hi) => (
    <>
      <Path d="M3.6 60 Q4.8 43 20 39.4 H44 Q59.2 43 60.4 60 Z" fill={sil} />
      <Path d="M4.6 57 Q6 45 17.6 41.6 Q13 48.8 13.6 57 Z" fill={det} />
      <Path d="M59.4 57 Q58 45 46.4 41.6 Q51 48.8 50.4 57 Z" fill={det} />
      <Rect x={27.6} y={31.6} width={8.8} height={8.6} rx={2.2} fill={sil} />
      <Path d="M22.6 29.6 Q22.6 14.6 32 14.6 Q41.4 14.6 41.4 29.6 Q41.4 34.8 32 34.8 Q22.6 34.8 22.6 29.6 Z" fill={sil} />
      <Path d="M23 22.6 H41 Q41.2 27.8 32 27.8 Q22.8 27.8 23 22.6 Z" fill={hi} />
      <Rect x={30.6} y={12.2} width={2.8} height={6.2} rx={1.4} fill={det} />
    </>
  ),

  /** Whisper — updo with a pin through it, high collar, one earring. */
  whisper: (sil, det, hi) => (
    <>
      {body(sil)}
      <Path d="M23.4 42.2 Q32 50.2 40.6 42.2 L43.2 46.8 Q32 56.6 20.8 46.8 Z" fill={det} />
      {head(sil, 8.7)}
      <Circle cx={41.2} cy={31.4} r={1.9} fill={hi} />
      <Path d="M22.6 24.4 Q21.6 13 32 13 Q42.4 13 41.4 24.4 Q39 17.8 32 17.8 Q25 17.8 22.6 24.4 Z" fill={sil} />
      <Circle cx={32} cy={11.6} r={5.8} fill={sil} />
      <G transform="translate(32,11.6) rotate(-34)">
        <Rect x={-7.6} y={-0.9} width={15.4} height={1.8} rx={0.9} fill={hi} />
        <Circle cx={-8.6} cy={0} r={1.9} fill={hi} />
      </G>
    </>
  ),

  /** Anyone the catalogue gains before they get a portrait of their own. */
  _unknown: (sil, det) => (
    <>
      {body(sil)}
      {head(sil)}
      <Path d="M22.4 24 Q22 14 32 14 Q42 14 41.6 24 Z" fill={det} />
    </>
  ),
} satisfies Record<string, BustFn>;

export type PortraitName = keyof typeof PORTRAITS;

/**
 * How much ceremony the frame gets. Rarity is already carried by the material,
 * so this is the SECOND signal rather than the only one — which is what stops
 * a legendary in a dim frame (an unrecruited one) from looking common.
 */
export type PortraitFlourish = 'none' | 'spokes' | 'burst';

export interface HeroPortraitProps {
  /** Hero id. Unknown ids fall back to the anonymous bust rather than crashing. */
  hero: string;
  size?: number;
  /** Any skin material — the whole portrait's palette derives from it. */
  material?: MaterialName | Material;
  flourish?: PortraitFlourish;
  /**
   * Unrecruited: one flat tone, no interior detail — a person you have not met
   * yet. Deliberately not just an opacity drop, which reads as "disabled"
   * rather than "unknown".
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

export function HeroPortrait({
  hero, size = 46, material = 'slate', flourish = 'none', silhouette = false, style,
}: HeroPortraitProps) {
  const m = resolveMaterial(material);
  const bust = (PORTRAITS as Record<string, BustFn>)[hero] ?? PORTRAITS._unknown;
  const imageSource = !silhouette ? (HERO_IMAGES as Record<string, any>)[hero] : undefined;

  // Collision-free monotonic ID to ensure unique SVG gradient/clip namespaces on web
  const [instanceId] = React.useState(() => ++_heroPortraitCounter);
  const ringId = `hpr_${hero}_${instanceId}`;
  const wellId = `hpw_${hero}_${instanceId}`;
  const haloId = `hph_${hero}_${instanceId}`;
  const glossId = `hpg_${hero}_${instanceId}`;
  const clipId = `hpc_${hero}_${instanceId}`;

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

      {/* 3D Hero Character Image Render */}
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
              width: wellDiameter * 0.96,
              height: wellDiameter * 0.96,
            }}
            resizeMode="cover"
          />
        </View>
      )}
    </View>
  );
}

export default HeroPortrait;
