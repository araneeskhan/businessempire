/**
 * IconBtn3D — square/circular extruded icon button.
 * The close ✕, the + on a resource chip, the 🔍 magnifiers, tool tiles.
 */

import React, { useCallback, useEffect } from 'react';
import { Pressable, StyleSheet, View, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { cancelAnimation, useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Surface3D } from './Surface3D';
import { Badge3D } from './Badge3D';
import {
  resolveMaterial, materials, press as PRESS, PRESS_DELAY_MS, cast, glowOf,
  type Material, type MaterialName,
} from '../../theme/skin';
import { haptics } from '../../theme/haptics';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useSkinTheme } from '../../theme/skinTheme';
import { useButtonFocus } from '../../hooks/useButtonFocus';
import { translateLabel, useLanguage } from '../../i18n';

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
  shape = 'squircle',
  depth = 3,
  stroke = 1.25,
  disabled = false,
  glow,
  badge,
  dot,
  haptic = 'tap',
  accessibilityLabel,
  style,
  testID,
}: IconBtn3DProps) {
  useLanguage();
  const theme = useSkinTheme();
  const m = resolveMaterial(disabled ? (theme.name === 'light' ? materials.dimLight : materials.dim) : material);
  const reduced = useReducedMotion();
  const { focusVisible, focusProps } = useButtonFocus();
  const radius = shape === 'circle' ? size / 2 : Math.min(8, Math.round(size * 0.18));

  const y = useSharedValue(0);
  useEffect(() => () => cancelAnimation(y), [y]);
  const faceStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  const onPressIn = useCallback(() => {
    if (disabled) return;
    if (haptic !== 'none') haptics[haptic]?.();
    y.value = reduced ? depth : withSpring(depth, PRESS.down);
  }, [disabled, haptic, reduced, depth, y]);

  const onPressOut = useCallback(() => {
    y.value = reduced ? 0 : withSpring(0, PRESS.up);
  }, [reduced, y]);

  const glowColor = disabled ? null : glow === true ? m.face[0] : typeof glow === 'string' ? glow : null;

  const body = (
    <>
      <Surface3D
        material={m}
        radius={radius}
        depth={depth}
        stroke={stroke}
        faceStyle={faceStyle}
        grow={false}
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
    </>
  );

  /**
   * No handler → not a button.
   *
   * This is the decorative case: a chevron or medallion that LOOKS like an
   * affordance but whose press target is the card around it. Rendering it as a
   * Pressable anyway put an interactive `<button>` in the tree that did
   * nothing — and inside an already-pressable card it nested `<button>` in
   * `<button>`, which is invalid HTML and a hydration error on web. It also
   * added a dead stop in the keyboard tab order and a second, redundant
   * screen-reader announcement of a control the user cannot act on.
   *
   * `pointerEvents="none"` so the tap falls through to whatever owns the press.
   * A DISABLED button keeps its Pressable — that is a real control that
   * happens to be unavailable, which is a different thing entirely.
   */
  if (!onPress) {
    return (
      <View style={[s.wrap, style]} pointerEvents="none">
        {body}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      {...focusProps}
      hitSlop={Math.max(0,(44-size)/2)}
      {...(Platform.OS==='web'&&accessibilityLabel?{title:translateLabel(accessibilityLabel)}:{})}
      // Defer the depress so dragging over a card in a list never triggers it.
      unstable_pressDelay={PRESS_DELAY_MS}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ? translateLabel(accessibilityLabel) : undefined}
      accessibilityState={{ disabled }}
      style={[s.wrap, { borderRadius: radius }, style,Platform.OS==='web'&&focusVisible&&!disabled&&{outlineStyle:'solid',outlineWidth:2,outlineColor:'#C39843',outlineOffset:3}as any]}
    >
      {body}
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: {
    alignSelf: 'flex-start',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : {}),
  },
  content: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -6, right: -6 },
});

export default IconBtn3D;
