/**
 * AvatarEmblem — hand-authored SVG medallions for the six player identities.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * The picker, the HUD disc and the profile chip all rendered a flat two-tone
 * `Icon3D` glyph (fedora / wolf / briefcase / mask / key / medal) dropped
 * inside a plain `Surface3D` circle. The glyphs themselves were already
 * bespoke per identity — CLAUDE.md's "Avatars are glyphs, not portraits"
 * section covers why a single OBJECT beats a face at 24px — but the object
 * sat on a flat disc with none of the lit-medallion treatment `HeroPortrait`
 * gets. This gives the identity picker the same "beautiful 2D avatar" bar:
 * the same frame band, lit well, rim hairline and gloss sweep as a hero
 * cameo, plus a third tone on the object itself so it reads as an emblem
 * rather than a flat sticker.
 *
 * ── Why an emblem, not a face ──────────────────────────────────────────────
 * The object-over-face reasoning still holds — six identities read
 * side by side in the picker grid, and a painted face is three dark smudges
 * at 26px while a silhouette survives. So the OBJECT stays the identity; what
 * changes is the frame it sits in and the tone count on the object itself.
 *
 * ── Tones ──────────────────────────────────────────────────────────────────
 * Same discipline as `HeroPortrait`: everything derives from the identity's
 * own `Material`, never a hard-coded colour, so a retuned material moves the
 * art with it. `sil` (darkest) is the object's main mass, `det` (mid) is
 * interior structure (bands, straps, ribbon), `hi` (brightest) is the accent
 * that makes it read as lit rather than flat — a lock, a lens, a star.
 *
 * ── Adding an identity ─────────────────────────────────────────────────────
 * Add an `EmblemFn` to EMBLEMS keyed on the avatar id. Keep the mass inside
 * roughly r=22 of (32,32) — the well itself is r=25.2, and unlike a bust
 * these are compact geometric objects with no reason to overflow the frame.
 */
import React from 'react';
import { View, Image, StyleSheet, type ViewStyle } from 'react-native';
import Svg, {
  G, Path, Rect, Circle, Ellipse, Polygon, Defs, LinearGradient, RadialGradient, Stop, ClipPath,
} from 'react-native-svg';
import { resolveMaterial, type MaterialName, type Material } from '../../theme/skin';
import { AVATAR_IMAGES, getAvatar } from '../../data/avatars';

const VB = 64;
const R_OUTER = 30.2;
const R_WELL = 25.2;

type EmblemFn = (sil: string, det: string, hi: string) => React.ReactNode;

/** Five-point star, used by the Commander's medal. */
function star(cx: number, cy: number, rOuter: number, rInner: number, fill: string) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = ((-90 + i * 36) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return <Polygon points={pts.join(' ')} fill={fill} />;
}

export const EMBLEMS = {
  /** The Don — a fedora, crown pinched and banded, one bright crease. */
  don: (sil, det, hi) => (
    <>
      <Ellipse cx={32} cy={39.6} rx={22.6} ry={6.4} fill={sil} />
      <Path d="M18.6 37.4 Q17.4 15.8 32 12.4 Q46.6 15.8 45.4 37.4 Z" fill={sil} />
      <Rect x={18.6} y={31.2} width={26.8} height={4.8} rx={1.4} fill={det} />
      <Rect x={30.4} y={15.4} width={3.2} height={13.6} rx={1.6} fill={hi} opacity={0.85} />
      <G transform="translate(45.2,20.8) rotate(18)">
        <Path d="M0 0 Q6.6 -1.2 8.2 -6.4 Q4.4 -1.6 0 0 Z" fill={hi} />
      </G>
    </>
  ),

  /** The Wolf — an angular head, bright eyes, a fang showing. */
  wolf: (sil, det, hi) => (
    <>
      <Polygon points="13.4,10.8 27.2,23.6 13.4,29.4" fill={sil} />
      <Polygon points="50.6,10.8 36.8,23.6 50.6,29.4" fill={sil} />
      <Polygon points="15.4,22.6 48.6,22.6 44.6,44.6 32,54.4 19.4,44.6" fill={sil} />
      <Polygon points="32,33.6 24.8,43.4 39.2,43.4" fill={det} />
      <Circle cx={25} cy={30.4} r={3.9} fill={hi} />
      <Circle cx={39} cy={30.4} r={3.9} fill={hi} />
      <Polygon points="29.4,43.4 31.6,43.4 30.4,48.2" fill={hi} />
      <Polygon points="34.6,43.4 36.8,43.4 33.4,49.4" fill={hi} />
    </>
  ),

  /** The Mogul — a briefcase, riveted, a keyhole lock catching the light. */
  mogul: (sil, det, hi) => (
    <>
      <Rect x={23.4} y={13.4} width={17.2} height={9.6} rx={3} fill={det} />
      <Rect x={27.6} y={17} width={8.8} height={5} rx={2} fill={hi} opacity={0.9} />
      <Rect x={9.4} y={21.6} width={45.2} height={31.4} rx={4.6} fill={sil} />
      <Rect x={9.4} y={33} width={45.2} height={5.4} fill={det} />
      <Circle cx={13.4} cy={26} r={1.7} fill={hi} opacity={0.7} />
      <Circle cx={50.6} cy={26} r={1.7} fill={hi} opacity={0.7} />
      <Circle cx={13.4} cy={49} r={1.7} fill={hi} opacity={0.7} />
      <Circle cx={50.6} cy={49} r={1.7} fill={hi} opacity={0.7} />
      <Rect x={26.6} y={30} width={10.8} height={10.4} rx={2.2} fill={hi} />
      <Circle cx={32} cy={34} r={1.9} fill={sil} />
      <Rect x={31.1} y={34} width={1.8} height={3.4} fill={sil} />
    </>
  ),

  /** The Phantom — a domino mask, lit eye holes, a widow's peak accent. */
  phantom: (sil, det, hi) => (
    <>
      <Polygon points="30.4,13.4 32,9.4 33.6,13.4" fill={det} />
      <Path d="M9.4 21.8 Q32 12.4 54.6 21.8 Q54.6 41.4 32 47.8 Q9.4 41.4 9.4 21.8 Z" fill={sil} />
      <Ellipse cx={21.2} cy={27.6} rx={6.4} ry={4.9} fill={hi} />
      <Ellipse cx={42.8} cy={27.6} rx={6.4} ry={4.9} fill={hi} />
      <Rect x={29.4} y={23.8} width={5.2} height={3.4} rx={1.6} fill={det} />
      <Path d="M14.6 20.8 Q21 16.4 27 19.2" stroke={det} strokeWidth={1.8} fill="none" strokeLinecap="round" />
      <Path d="M49.4 20.8 Q43 16.4 37 19.2" stroke={det} strokeWidth={1.8} fill="none" strokeLinecap="round" />
    </>
  ),

  /** The Fixer — a key, gear-notched bow, a lit bore. */
  fixer: (sil, det, hi) => (
    <>
      {Array.from({ length: 8 }, (_, i) => (
        <G key={i} transform={`translate(32,21.6) rotate(${i * 45})`}>
          <Rect x={-1.6} y={-15.2} width={3.2} height={4.4} rx={1} fill={det} />
        </G>
      ))}
      <Circle cx={32} cy={21.6} r={11.4} fill={sil} />
      <Circle cx={32} cy={21.6} r={4.8} fill={hi} />
      <Rect x={28.8} y={31.8} width={6.4} height={20.6} rx={2.2} fill={sil} />
      <Rect x={35.2} y={38.4} width={8.4} height={4.6} rx={1.6} fill={det} />
      <Rect x={35.2} y={45.6} width={6.2} height={4.6} rx={1.6} fill={det} />
    </>
  ),

  /** The Commander — a medal, crossed ribbon, a five-point star catching light. */
  commander: (sil, det, hi) => (
    <>
      <Polygon points="18.8,6.8 30,6.8 37.2,25.2 26,25.2" fill={sil} />
      <Polygon points="45.2,6.8 34,6.8 26.8,25.2 38,25.2" fill={sil} />
      <Circle cx={32} cy={38} r={16.2} fill={sil} />
      <Circle cx={32} cy={38} r={11.4} fill={det} />
      {star(32, 38, 7.2, 2.9, hi)}
    </>
  ),
} satisfies Record<string, EmblemFn>;

export type EmblemName = keyof typeof EMBLEMS;

export interface AvatarEmblemProps {
  /** Avatar id. Unknown ids fall back to the Don rather than crashing. */
  avatar: string;
  size?: number;
  /** Any skin material — the whole medallion's palette derives from it. */
  material?: MaterialName | Material;
  /** Force vector SVG icon rather than 3D character portrait. Defaults to false. */
  vectorOnly?: boolean;
  style?: ViewStyle;
}

let _emblemCounter = 0;

export function AvatarEmblem({
  avatar,
  size = 46,
  material = 'slate',
  vectorOnly = false,
  style,
}: AvatarEmblemProps) {
  const m = resolveMaterial(material);
  const emblem = (EMBLEMS as Record<string, EmblemFn>)[avatar] ?? EMBLEMS.don;
  const imageSource = !vectorOnly ? AVATAR_IMAGES[avatar] : undefined;

  // Clean, strictly alphanumeric, globally unique ID per mount instance
  const [instanceId] = React.useState(() => ++_emblemCounter);
  const ringId = `aer_${avatar}_${instanceId}`;
  const wellId = `aew_${avatar}_${instanceId}`;
  const glossId = `aeg_${avatar}_${instanceId}`;
  const clipId = `aec_${avatar}_${instanceId}`;

  const sil = m.stroke;
  const det = m.edge;
  const hi = m.face[0];

  // Exact geometric well dimensions (R_WELL = 25.2 in a 64x64 viewBox)
  const wellDiameter = Math.round(size * (50.4 / 64));
  const wellOffset = Math.round((size - wellDiameter) / 2);

  return (
    <View style={[{ width: size, height: size, position: 'relative' }, style]} pointerEvents="none">
      {/* 1. Base Medallion Frame & Well Background */}
      <Svg width={size} height={size} viewBox={`0 0 ${VB} ${VB}`} style={StyleSheet.absoluteFillObject}>
        <Defs>
          <LinearGradient id={ringId} x1="0" y1="0" x2="0" y2={VB} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={m.face[0]} />
            <Stop offset="1" stopColor={m.face[1]} />
          </LinearGradient>
          <LinearGradient id={wellId} x1="0" y1="4" x2="0" y2={VB} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={m.face[0]} />
            <Stop offset="0.62" stopColor={m.face[1]} />
            <Stop offset="1" stopColor={m.edge} />
          </LinearGradient>
          <ClipPath id={clipId}>
            <Circle cx={32} cy={32} r={R_WELL} />
          </ClipPath>
        </Defs>

        {/* Keyline + hard extrusion */}
        <Circle cx={32} cy={34} r={R_OUTER + 1.3} fill={m.stroke} opacity={0.9} />
        <Circle cx={32} cy={32} r={R_OUTER + 1.3} fill={m.stroke} />
        <Circle cx={32} cy={32.9} r={R_OUTER} fill={m.edge} />

        {/* Frame band */}
        <Circle cx={32} cy={32} r={R_OUTER} fill={`url(#${ringId})`} />

        {/* Recessed well background */}
        <Circle cx={32} cy={32} r={R_WELL + 1.2} fill={m.stroke} opacity={0.85} />
        <Circle cx={32} cy={32} r={R_WELL} fill={`url(#${wellId})`} />

        {/* Vector fallback when image is disabled or missing */}
        {!imageSource && <G clipPath={`url(#${clipId})`}>{emblem(sil, det, hi)}</G>}
      </Svg>

      {/* 2. 3D Character Portrait Image Layer */}
      {imageSource && (
        <View
          style={{
            position: 'absolute',
            left: wellOffset,
            top: wellOffset,
            width: wellDiameter,
            height: wellDiameter,
            borderRadius: wellDiameter / 2,
            overflow: 'hidden',
          }}
          pointerEvents="none"
        >
          <Image
            source={imageSource}
            style={{
              width: wellDiameter,
              height: wellDiameter,
              borderRadius: wellDiameter / 2,
            }}
            resizeMode="cover"
          />
        </View>
      )}

      {/* 3. Top Rim Hairline & Inner Keyline */}
      <Svg width={size} height={size} viewBox={`0 0 ${VB} ${VB}`} style={StyleSheet.absoluteFillObject} pointerEvents="none">
        <Defs>
          <LinearGradient id={glossId} x1="0" y1="0" x2="0" y2={VB} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.35 + m.gloss * 0.25} />
            <Stop offset="0.36" stopColor="#FFFFFF" stopOpacity={0.08} />
            <Stop offset="0.60" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="1.0" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>

        {/* Inner keyline around the well */}
        <Circle
          cx={32} cy={32} r={R_WELL}
          fill="none" stroke={m.stroke} strokeWidth={1.2} opacity={0.75}
        />

        {/* Outer rim hairline reflection */}
        <Circle
          cx={32} cy={32} r={R_OUTER - 0.9}
          fill="none" stroke={m.rim} strokeWidth={1.2}
          strokeDasharray="46 100" strokeDashoffset={-16}
        />

        {/* Medallion glass gloss sweep */}
        <Circle cx={32} cy={32} r={R_OUTER} fill={`url(#${glossId})`} />
      </Svg>
    </View>
  );
}

export function AvatarCircle({ avatarId, size = 72 }: { avatarId: string; size?: number }) {
  const av = getAvatar(avatarId);
  return <AvatarEmblem avatar={av.id} size={size} material={av.material} />;
}

export default AvatarEmblem;

