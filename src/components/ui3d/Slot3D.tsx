/**
 * Slot3D — the item / reward slot.
 *
 * A bevelled square well holding an icon, with a hexagonal quantity badge
 * clipped to its bottom edge. Rarity is carried by the material, so the same
 * component covers loot drops, gear, reward previews and shop entries.
 */

import React from 'react';
import { View, StyleSheet, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Polygon } from 'react-native-svg';
import { T3D } from './T3D';
import { Icon3D } from './Icon3D';
import { SurfaceProvider } from './SurfaceContext';
import { resolveMaterial, cast, type Material, type MaterialName } from '../../theme/skin';
import { haptics } from '../../theme/haptics';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export const RARITY_MATERIAL: Record<Rarity, MaterialName> = {
  common: 'slate',
  rare: 'blue',
  epic: 'purple',
  legendary: 'gold',
};

export interface Slot3DProps {
  /** Icon element — emoji <T3D>, lucide icon, or <Image>. */
  icon?: React.ReactNode;
  /** Quantity badge text. Omit to hide the badge. */
  qty?: string | number;
  rarity?: Rarity;
  /** Overrides `rarity`. */
  material?: MaterialName | Material;
  size?: number;
  /** Caption under the slot. */
  label?: string;
  locked?: boolean;
  selected?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function Slot3DBase({
  icon,
  qty,
  rarity = 'common',
  material,
  size = 64,
  label,
  locked = false,
  selected = false,
  onPress,
  style,
  testID,
}: Slot3DProps) {
  const m = resolveMaterial(material ?? RARITY_MATERIAL[rarity]);
  const radius = Math.round(size * 0.24);

  const inner = (
    <View style={[{ width: size }, style]}>
      {/* Outer frame stays overflow-visible so the hex badge can hang past the
          bottom edge; the inner face clips the gradients to the radius. */}
      <View style={[s.frame, { width: size, height: size }, cast.sm]}>
        <View
          style={[
            s.faceClip,
            {
              borderRadius: radius,
              borderColor: selected ? '#FFFFFF' : m.stroke,
              borderWidth: selected ? 3 : 2.5,
            },
          ]}
        >
          <LinearGradient
            colors={m.face}
            start={{ x: 0.2, y: 0 }}
            end={{ x: 0.8, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {/* Corner sheen — the diagonal catch-light on every slot in the ref art */}
          <LinearGradient
            colors={['rgba(255,255,255,0.42)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.9, y: 0.9 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { borderRadius: radius - 2, borderWidth: 1.5, borderColor: m.rim }]}
          />

          <SurfaceProvider material={m}>
            <View style={s.iconBox}>{icon}</View>
          </SurfaceProvider>

          {locked && (
            // The padlock was the literal 🔒 CHARACTER, so its size, weight and
            // colour came from whatever emoji font the device shipped — the one
            // thing this kit exists to stop. `Icon3D` draws it from a material
            // like everything else, and `paper` keeps it light against the dim
            // slot a locked item always sits in.
            <View style={[StyleSheet.absoluteFill, s.lock]} pointerEvents="none">
              <Icon3D name="locked" size={Math.round(size * 0.42)} material="paper" />
            </View>
          )}
        </View>

        {qty !== undefined && <HexBadge value={String(qty)} width={size * 0.62} />}
      </View>

      {/* The caption sits OUTSIDE the slot, so it inks against whatever the
          slot itself is sitting on — not against the slot's own material. */}
      {!!label && (
        <T3D variant="caption" ink="soft" size={11} align="center" numberOfLines={1} containerStyle={s.labelWrap}>
          {label}
        </T3D>
      )}
    </View>
  );

  if (!onPress) return inner;
  return (
    <Pressable testID={testID} onPress={() => { haptics.tap(); onPress(); }} accessibilityRole="button">
      {inner}
    </Pressable>
  );
}

/** The hexagonal count badge pinned to the bottom edge of a slot. */
function HexBadge({ value, width }: { value: string; width: number }) {
  const h = width * 0.56;
  const inset = width * 0.18;
  const points = `${inset},0 ${width - inset},0 ${width},${h / 2} ${width - inset},${h} ${inset},${h} 0,${h / 2}`;

  return (
    <View style={[s.hexWrap, { width, height: h, marginLeft: -width / 2, bottom: -h * 0.34 }]}>
      <Svg width={width} height={h} style={StyleSheet.absoluteFill}>
        <Polygon points={points} fill="#3F72C4" stroke="#152E58" strokeWidth={2} />
      </Svg>
      <T3D variant="badge" size={h * 0.52} color="#FFFFFF" strokeColor="#152E58" stroke={0}>
        {value}
      </T3D>
    </View>
  );
}

const s = StyleSheet.create({
  frame: { overflow: 'visible', alignItems: 'center', justifyContent: 'center' },
  faceClip: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  // Absolute-fill so a percentage-sized child (e.g. an <Image width:'100%'
  // height:'100%'>, as used for property photos) has a real box to resolve
  // against — a plain shrink-wrap View collapses a 100%/100% child to 0×0.
  // Icon/emoji children are unaffected since they size off their own font size.
  iconBox: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  lock: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,16,30,0.62)' },
  hexWrap: { position: 'absolute', left: '50%', alignItems: 'center', justifyContent: 'center' },
  labelWrap: { marginTop: 8, alignSelf: 'stretch' },
});


/** Memoised — pure given its props, and instantiated many times per screen. */
export const Slot3D = React.memo(Slot3DBase);
Slot3D.displayName = 'Slot3D';

export default Slot3D;
