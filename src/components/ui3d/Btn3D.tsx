/**
 * Btn3D — the chunky extruded game button.
 *
 * Press physics: the face translates down by exactly `depth` (fast spring, no
 * bounce), and springs back with a small overshoot on release. It never scales
 * — scaling a bevelled shape distorts the bevel and reads as cheap.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, View, StyleSheet, Platform, type StyleProp, type ViewStyle, type TextStyle } from 'react-native';
import { cancelAnimation, useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Surface3D } from './Surface3D';
import { T3D } from './T3D';
import {
  resolveMaterial,
  materials,
  round as R,
  depth as DEPTH,
  strokeWidth as SW,
  controlHeight as CH,
  press as PRESS,
  PRESS_DELAY_MS,
  cast,
  glowOf,
  type Material,
  type MaterialName,
} from '../../theme/skin';
import { haptics } from '../../theme/haptics';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useSkinTheme } from '../../theme/skinTheme';
import { useButtonFocus } from '../../hooks/useButtonFocus';
import { translateLabel, useLanguage } from '../../i18n';

export type Btn3DSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface Btn3DProps {
  label?: string;
  /** Overrides the screen-reader name when the visible label is too terse
   *  to stand alone (e.g. "Train" for a button that trains 25 Enforcers). */
  accessibilityLabel?: string;
  /** Small line under the label — cost, duration, "Cuts sentence in half". */
  sublabel?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  material?: MaterialName | Material;
  size?: Btn3DSize;
  disabled?: boolean;
  /** Renders in the `dim` material but stays tappable (for "can't afford" UX). */
  muted?: boolean;
  fullWidth?: boolean;
  /**
   * Drop the fixed control height and let `children` size the button. Turns
   * Btn3D into a pressable CARD — same press physics, arbitrary content.
   */
  block?: boolean;
  /** Element rendered before the label — an icon, emoji <Text>, or image. */
  icon?: React.ReactNode;
  /** Element rendered after the label. */
  trailing?: React.ReactNode;
  /** Coloured outer glow — use for "ready to claim" moments only. */
  glow?: string | boolean;
  /**
   * Set when `children` contains its OWN real Btn3D/IconBtn3D with a distinct
   * onPress (e.g. a "Buy" button inside a card that also opens details on
   * tap). `accessibilityRole="button"` makes this render as a real `<button>`
   * DOM element on web; nesting another one inside it is invalid HTML and
   * throws a hydration error. Drops the role so this wrapper becomes a plain
   * (still fully pressable, still keyboard-focusable) `<div>` instead.
   * Leave unset for ordinary buttons and for cards whose only affordance is
   * the card itself — that case wants the real button semantics.
   */
  nestsInteractive?: boolean;
  /** Haptic on press. Defaults to a light tap. */
  haptic?: 'tap' | 'success' | 'error' | 'heavy' | 'none';
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  children?: React.ReactNode;
  testID?: string;
}

const SIZE_SPEC: Record<Btn3DSize, {
  height: number; depth: number; stroke: number; radius: number;
  padH: number; gap: number; variant: 'button' | 'buttonSm'; subSize: number;
}> = {
  xs: { height: CH.xs, depth: DEPTH.xs, stroke: SW.xs, radius: R.btnSm, padH: 10, gap: 5, variant: 'buttonSm', subSize: 9 },
  sm: { height: CH.sm, depth: DEPTH.sm, stroke: SW.sm, radius: R.btnSm, padH: 14, gap: 6, variant: 'buttonSm', subSize: 10 },
  md: { height: CH.md, depth: DEPTH.md, stroke: SW.md, radius: R.btn, padH: 18, gap: 8, variant: 'button', subSize: 11 },
  lg: { height: CH.lg, depth: DEPTH.lg, stroke: SW.lg, radius: R.btn, padH: 22, gap: 9, variant: 'button', subSize: 12 },
  xl: { height: CH.xl, depth: DEPTH.xl, stroke: SW.xl, radius: R.panel, padH: 26, gap: 10, variant: 'button', subSize: 13 },
};

function Btn3DBase({
  label,
  sublabel,
  onPress,
  onLongPress,
  material = 'blue',
  size = 'md',
  disabled = false,
  muted = false,
  fullWidth = false,
  block = false,
  icon,
  trailing,
  glow,
  haptic = 'tap',
  style,
  contentStyle,
  labelStyle,
  children,
  testID,
  accessibilityLabel,
  nestsInteractive = false,
}: Btn3DProps) {
  useLanguage();
  const spec = SIZE_SPEC[size];
  const inactive = disabled || muted;
  const theme = useSkinTheme();
  const m = resolveMaterial(inactive ? (theme.name === 'light' ? materials.dimLight : materials.dim) : material);
  const reduced = useReducedMotion();
  const { focusVisible, focusProps } = useButtonFocus();
  const [hovered,setHovered]=useState(false);

  const y = useSharedValue(0);
  useEffect(() => () => cancelAnimation(y), [y]);
  const faceStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  const onPressIn = useCallback(() => {
    if (disabled) return;
    if (haptic !== 'none') haptics[haptic]?.();
    y.value = reduced ? spec.depth : withSpring(spec.depth, PRESS.down);
  }, [disabled, haptic, reduced, spec.depth, y]);

  const onPressOut = useCallback(() => {
    y.value = reduced ? 0 : withSpring(0, PRESS.up);
  }, [reduced, y]);

  const glowColor = inactive ? null : glow === true ? m.face[0] : typeof glow === 'string' ? glow : null;

  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      onLongPress={disabled ? undefined : onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      {...focusProps}
      onHoverIn={()=>setHovered(true)} onHoverOut={()=>setHovered(false)}
      // Defer the depress so dragging over a card in a list never triggers it.
      unstable_pressDelay={PRESS_DELAY_MS}
      android_ripple={
        disabled
          ? undefined
          : {
              color: m.tone === 'light' ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.16)',
              borderless: false,
              foreground: true,
            }
      }
      disabled={disabled}
      accessibilityRole={nestsInteractive ? undefined : 'button'}
      accessibilityState={{ disabled }}
      accessibilityLabel={(accessibilityLabel ?? label) ? translateLabel((accessibilityLabel ?? label)!) : undefined}
      hitSlop={block?0:{top:Math.max(0,(44-spec.height)/2),bottom:Math.max(0,(44-spec.height)/2),left:0,right:0}}
      style={[
        fullWidth ? s.stretch : s.shrink,
        { borderRadius: spec.radius },
        style,
        Platform.OS==='web'&&focusVisible&&!disabled&&{outlineStyle:'solid',outlineWidth:2,outlineColor:'#C39843',outlineOffset:3}as any,
      ]}
    >
      <Surface3D
        material={m}
        radius={spec.radius}
        depth={spec.depth}
        stroke={spec.stroke}
        faceStyle={faceStyle}
        gloss={m.tone==='dark'?Math.min(.12,m.gloss+((hovered&&!inactive)? .04:0)):undefined}
        grow={false}
        style={[cast.sm, glowColor ? glowOf(glowColor, 0.6) : null]}
        contentStyle={[
          s.content,
          block
            ? { minHeight: spec.height, paddingHorizontal: spec.padH, paddingVertical: spec.gap + 4, gap: spec.gap }
            : { minHeight: spec.height, paddingHorizontal: spec.padH,paddingVertical:sublabel?6:8,gap: spec.gap },
          contentStyle,
        ]}
      >
        {!!icon&&<View style={s.adornment} pointerEvents="none">{icon}</View>}
        {children ??
          (label !== undefined && (
            // Colours come from the surface Surface3D publishes — no hex here.
            <View style={s.labels}>
              <T3D localize variant={spec.variant} stroke={inactive ? 0 : undefined} shadow={inactive ? false : undefined} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85} containerStyle={s.labelLine} style={[s.labelText, labelStyle]}>
                {label}
              </T3D>
              {!!sublabel && (
                <T3D localize variant="caption" size={spec.subSize} stroke={0} shadow={false} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85} containerStyle={s.labelLine} style={[s.labelText, s.sublabel]}>
                  {sublabel}
                </T3D>
              )}
            </View>
          ))}
        {!!trailing&&<View style={s.adornment} pointerEvents="box-none">{trailing}</View>}
      </Surface3D>
    </Pressable>
  );
}

const s = StyleSheet.create({
  stretch: {
    alignSelf: 'stretch',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : {}),
  },
  shrink: {
    alignSelf: 'flex-start',
    minWidth:0,maxWidth:'100%',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : {}),
  },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  adornment:{flexShrink:0,alignItems:'center',justifyContent:'center'},
  labels: { alignItems: 'center', justifyContent: 'center', flexShrink: 1, minWidth: 0, maxWidth: '100%' },
  labelLine: { alignSelf: 'stretch', minWidth: 0, maxWidth: '100%' },
  labelText: { textAlign: 'center' },
  sublabel: { opacity: 0.92 },
});

export const Btn3D = React.memo(Btn3DBase);
export default Btn3D;
