/**
 * Chip3D — the resource counter pill.
 *
 * A recessed capsule with an icon medallion overlapping its left edge, a
 * tabular value, and an optional action button hanging off the right. This is
 * the "💰 200/200 ⊕" / "⚡ 549,639" element from the HUD.
 */

import React from 'react';
import { View, StyleSheet, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { T3D } from './T3D';
import { Surface3D } from './Surface3D';
import { SurfaceProvider } from './SurfaceContext';
import {
  resolveMaterial, cast, type Material, type MaterialName, type InkRole,
} from '../../theme/skin';
import { haptics } from '../../theme/haptics';

export interface Chip3DProps {
  /** Icon element rendered inside the medallion. */
  icon?: React.ReactNode;
  /** Medallion material. */
  iconTone?: MaterialName | Material;
  value: string;
  /** Secondary text after the value — "/200". */
  suffix?: string;
  /** Capsule track material. */
  tone?: MaterialName | Material;
  height?: number;
  /** Renders a trailing element (usually a small + button). */
  action?: React.ReactNode;
  onPress?: () => void;
  minWidth?: number;
  /** Semantic colour for the value — resolved against the chip's own surface. */
  valueInk?: InkRole;
  /** Explicit override. Prefer `valueInk`. */
  valueColor?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function Chip3DBase({
  icon,
  iconTone = 'gold',
  value,
  suffix,
  tone = 'well',
  height = 28,
  action,
  onPress,
  minWidth,
  valueInk = 'primary',
  valueColor,
  style,
  testID,
}: Chip3DProps) {
  const bed = resolveMaterial(tone);
  const medal = resolveMaterial(iconTone);
  const radius = height / 2;
  const medalSize = height + 6;

  const body = (
    <View style={[s.wrap, { height, minWidth }, !!icon && { paddingLeft: medalSize * 0.62 }, style]}>
      <View
        style={[
          StyleSheet.absoluteFill,
          s.track,
          { borderRadius: radius, borderColor: bed.stroke },
        ]}
      >
        <LinearGradient
          colors={bed.face}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(0,0,0,0.32)', 'rgba(0,0,0,0)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[StyleSheet.absoluteFill, { bottom: '55%' }]}
          pointerEvents="none"
        />
      </View>

      <SurfaceProvider material={bed}>
        <T3D
          variant="valueSm"
          size={Math.max(11, height * 0.46)}
          ink={valueInk}
          color={valueColor}
          stroke={1.25}
          numberOfLines={1}
        >
          {value}
          {!!suffix && (
            <T3D variant="valueSm" size={Math.max(10, height * 0.40)} ink="soft" stroke={0}>
              {suffix}
            </T3D>
          )}
        </T3D>
      </SurfaceProvider>

      {!!icon && (
        <View style={[s.medallion, { width: medalSize, height: medalSize, left: -medalSize * 0.18 }]}>
          <Surface3D
            material={medal}
            radius={medalSize / 2}
            depth={2}
            stroke={2}
            grow={false}
            style={cast.sm}
            contentStyle={[s.medalContent, { width: medalSize - 4, height: medalSize - 4 }]}
          >
            {icon}
          </Surface3D>
        </View>
      )}

      {!!action && <View style={s.action}>{action}</View>}
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable
      testID={testID}
      onPress={() => { haptics.tap(); onPress(); }}
      style={s.press}
      accessibilityRole="button"
    >
      {body}
    </Pressable>
  );
}

const s = StyleSheet.create({
  press: { alignSelf: 'flex-start' },
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    alignSelf: 'flex-start',
  },
  track: { borderWidth: 2, overflow: 'hidden' },
  medallion: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  medalContent: { alignItems: 'center', justifyContent: 'center' },
  action: { marginLeft: 8, marginRight: -14 },
});


/** Memoised — pure given its props, and instantiated many times per screen. */
export const Chip3D = React.memo(Chip3DBase);
Chip3D.displayName = 'Chip3D';

export default Chip3D;
