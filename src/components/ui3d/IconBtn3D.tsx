/**
 * IconBtn3D — square/circular extruded icon button.
 * The close ✕, the + on a resource chip, the 🔍 magnifiers, tool tiles.
 */

import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Surface3D } from './Surface3D';
import { Badge3D } from './Badge3D';
import {
  resolveMaterial, materials, press as PRESS, PRESS_DELAY_MS, cast, glowOf,
  type Material, type MaterialName,
} from '../../theme/skin';
import { haptics } from '../../theme/haptics';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export interface IconBtn3DProps {
  icon: React.ReactNode;
  onPress?: () => void;
  material?: MaterialName | Material;
  /** Diameter / side length of the face in px. */
  size?: number;
  shape?: 'circle' | 'squircle';
  depth?: number;
  stroke?: number;
  disabled?: boolean;
  glow?: string | boolean;
  /** Red count bubble pinned to the top-right corner. */
  badge?: number | string;
  /** Small dot instead of a count. */
  dot?: boolean;
  haptic?: 'tap' | 'success' | 'error' | 'heavy' | 'none';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function IconBtn3D({
  icon,
  onPress,
  material = 'blue',
  size = 40,
  shape = 'circle',
  depth = 4,
  stroke = 2,
  disabled = false,
  glow,
  badge,
  dot,
  haptic = 'tap',
  accessibilityLabel,
  style,
  testID,
}: IconBtn3DProps) {
  const m = resolveMaterial(disabled ? materials.dim : material);
  const reduced = useReducedMotion();
  const radius = shape === 'circle' ? size / 2 : Math.round(size * 0.3);

  const y = useSharedValue(0);
  const faceStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  const onPressIn = useCallback(() => {
    if (disabled) return;
    if (haptic !== 'none') haptics[haptic]?.();
    y.value = reduced ? depth : withSpring(depth, PRESS.down);
  }, [disabled, haptic, reduced, depth, y]);

  const onPressOut = useCallback(() => {
    y.value = reduced ? 0 : withSpring(0, PRESS.up);
  }, [reduced, y]);

  const glowColor = glow === true ? m.face[0] : typeof glow === 'string' ? glow : null;

  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      // Defer the depress so dragging over a card in a list never triggers it.
      unstable_pressDelay={PRESS_DELAY_MS}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={[s.wrap, disabled && s.disabled, style]}
    >
      <Surface3D
        material={m}
        radius={radius}
        depth={depth}
        stroke={stroke}
        faceStyle={faceStyle}
        style={[cast.sm, glowColor ? glowOf(glowColor, 0.6) : null]}
        contentStyle={[s.content, { width: size, height: size }]}
      >
        {icon}
      </Surface3D>

      {(badge !== undefined || dot) && (
        <View style={s.badge} pointerEvents="none">
          <Badge3D value={badge} dot={dot} />
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { alignSelf: 'flex-start' },
  disabled: { opacity: 0.55 },
  content: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -6, right: -6 },
});

export default IconBtn3D;
