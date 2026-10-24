/**
 * Badge3D — the red notification bubble.
 * Count, "9+", or a bare dot. Always outlined so it survives on any background.
 */

import React from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { T3D } from './T3D';
import { SurfaceProvider } from './SurfaceContext';
import { resolveMaterial, cast, type Material, type MaterialName } from '../../theme/skin';

export interface Badge3DProps {
  value?: number | string;
  dot?: boolean;
  material?: MaterialName | Material;
  /** Cap numeric values, rendering "N+" beyond it. Set 0 to disable. */
  max?: number;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

function Badge3DBase({
  value,
  dot = false,
  material = 'red',
  max = 99,
  size = 20,
  style,
}: Badge3DProps) {
  const m = resolveMaterial(material);

  if (dot || value === undefined) {
    const d = Math.round(size * 0.55);
    return (
      <View
        style={[
          { width: d, height: d, borderRadius: d / 2, backgroundColor: m.face[1], borderWidth: 2, borderColor: m.stroke },
          cast.sm,
          style,
        ]}
      />
    );
  }

  const text =
    typeof value === 'number' && max > 0 && value > max ? `${max}+` : String(value);
  const wide = text.length > 1;

  return (
    <View
      style={[
        s.wrap,
        {
          height: size,
          minWidth: size,
          borderRadius: Math.min(6, size / 3),
          paddingHorizontal: wide ? 6 : 0,
          borderColor: m.stroke,
        },
        cast.sm,
        style,
      ]}
    >
      <LinearGradient
        colors={m.face}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <SurfaceProvider material={m}>
        <T3D variant="badge" stroke={0} size={size * 0.55}>{text}</T3D>
      </SurfaceProvider>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    overflow: 'hidden',
  },
});


/** Memoised — pure given its props, and instantiated many times per screen. */
export const Badge3D = React.memo(Badge3DBase);
Badge3D.displayName = 'Badge3D';

export default Badge3D;
