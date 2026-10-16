/**
 * Bar3D — the chunky progress bar.
 *
 * Recessed dark track + glossy rounded fill + an outlined label floating on
 * top. Fill animates on value change; set `animate={false}` inside long lists.
 */

import React, { useEffect } from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { T3D } from './T3D';
import { SurfaceProvider, useSurface } from './SurfaceContext';
import { resolveMaterial, type Material, type MaterialName } from '../../theme/skin';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useSkinTheme } from '../../theme/skinTheme';

export interface Bar3DProps {
  /** 0…1. Values outside the range are clamped. */
  value: number;
  /** Fill material. */
  material?: MaterialName | Material;
  /** Track material. */
  track?: MaterialName | Material;
  height?: number;
  /** Text rendered centred on the bar. */
  label?: string;
  /** Element pinned to the left inside the track — a level chip, an icon. */
  leading?: React.ReactNode;
  /** Element pinned to the right inside the track. */
  trailing?: React.ReactNode;
  animate?: boolean;
  /** Divider ticks at fixed fractions, e.g. [0.25, 0.5, 0.75]. */
  ticks?: number[];
  style?: StyleProp<ViewStyle>;
}

function Bar3DBase({
  value,
  material = 'green',
  track,
  height = 22,
  label,
  leading,
  trailing,
  animate = true,
  ticks,
  style,
}: Bar3DProps) {
  const fill = resolveMaterial(material);
  const theme = useSkinTheme();
  const ambient = useSurface();
  const bed = resolveMaterial(track ?? (ambient.tone === 'light' ? 'paperWell' : theme.well));
  const reduced = useReducedMotion();
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

  const w = useSharedValue(pct);
  useEffect(() => {
    w.value = animate && !reduced
      ? withTiming(pct, { duration: 420, easing: Easing.out(Easing.cubic) })
      : pct;
  }, [pct, animate, reduced, w]);

  // scaleX, NOT width. Width is a layout property — Reanimated cannot keep it
  // on the UI thread, so animating it triggers a full layout pass on every
  // frame. With several bars re-animating each tick that was layout thrash.
  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: w.value }] }));

  const radius = Math.min(height / 2, 6);

  return (
    <View
      style={[
        s.track,
        { height, borderRadius: radius, borderColor: bed.stroke, backgroundColor: bed.face[0] },
        style,
      ]}
    >
      {/* Track inner shadow */}
      <LinearGradient
        colors={[bed.tone === 'light' ? 'rgba(30,52,66,0.08)' : 'rgba(0,0,0,0.22)', 'rgba(0,0,0,0)']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      {/* Fill */}
      <Animated.View style={[s.fillWrap, fillStyle]}>
        <LinearGradient
          colors={fill.face}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[StyleSheet.absoluteFill, { bottom: '50%' }]}
          pointerEvents="none"
        />
      </Animated.View>

      {/* Ticks */}
      {ticks?.map(t => (
        <View key={t} style={[s.tick, { left: `${Math.max(0, Math.min(1, t)) * 100}%` }]} pointerEvents="none" />
      ))}

      {/* Overlay content. The label straddles both the fill and the empty
          track, so it takes the FILL material's ink — white with the fill's own
          dark outline reads on either side of the boundary. */}
      <View style={s.overlay} pointerEvents="none">
        <SurfaceProvider material={fill}>
          {leading}
          {!!label && (
            <T3D
              localize
              variant="valueSm"
              size={Math.max(10, height * 0.52)}
              stroke={1.25}
              numberOfLines={1}
              containerStyle={s.labelFlex}
              style={s.labelText}
            >
              {label}
            </T3D>
          )}
          {trailing}
        </SurfaceProvider>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  track: {
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  // Spans the full track and is squashed from the left by scaleX. The track's
  // own radius + overflow:hidden clips the caps, so the fill needs no radius.
  fillWrap: { ...StyleSheet.absoluteFillObject, transformOrigin: 'left center' },
  tick: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: 'rgba(0,0,0,0.30)' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    gap: 6,
  },
  labelFlex: { flexShrink: 1 },
  labelText: { textAlign: 'center' },
});


/** Memoised — pure given its props, and instantiated many times per screen. */
export const Bar3D = React.memo(Bar3DBase);
Bar3D.displayName = 'Bar3D';

export default Bar3D;
