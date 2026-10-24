/**
 * Skeleton — shimmer loading placeholder for async content.
 *
 * Use for: leaderboard rows · cloud save state · stock price lists · any
 *          component that fetches data and has a known layout.
 *
 * Usage:
 *   <Skeleton width="100%" height={20} borderRadius={radius.sm} />
 *   <SkeletonList rows={5} />   // convenience wrapper for vertical lists
 */
import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, ViewStyle } from 'react-native';
import { radius as radiusTokens, space, border } from '../../theme/tokens';
import { useAnimationActivity } from '../../hooks/useAnimationActivity';
import { useReducedMotion } from '../../hooks/useReducedMotion';

interface SkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export function Skeleton({
  width = '100%',
  height = 16,
  borderRadius = radiusTokens.sm,
  style,
}: SkeletonProps) {
  const shimmer = useRef(new Animated.Value(0)).current;
  const active = useAnimationActivity(), reduced = useReducedMotion();

  useEffect(() => {
    if (!active || reduced) { shimmer.setValue(0); return; }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [active, reduced, shimmer]);

  const opacity = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.70],
  });

  return (
    <Animated.View
      style={[
        s.bone,
        { width: width as any, height, borderRadius, opacity },
        style,
      ]}
    />
  );
}

// ─── convenience: vertical list of skeleton rows ─────────────────────────────

interface SkeletonListProps {
  rows?: number;
  rowHeight?: number;
  gap?: number;
  style?: ViewStyle;
}

export function SkeletonList({
  rows = 4, rowHeight = 56, gap = space.sm, style,
}: SkeletonListProps) {
  return (
    <View style={[{ gap }, style]}>
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonRow key={i} height={rowHeight} opacity={1 - i * 0.12} />
      ))}
    </View>
  );
}

function SkeletonRow({ height, opacity }: { height: number; opacity: number }) {
  return (
    <View style={[s.listRow, { height, opacity }]}>
      {/* Avatar / icon placeholder */}
      <Skeleton width={40} height={40} borderRadius={radiusTokens.md} />
      {/* Text lines */}
      <View style={s.textLines}>
        <Skeleton width="60%" height={13} />
        <Skeleton width="40%" height={11} />
      </View>
      {/* Value placeholder */}
      <Skeleton width={56} height={16} />
    </View>
  );
}

const s = StyleSheet.create({
  bone: {
    backgroundColor: '#E2E8F0',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: '#F8FAFC',
    borderRadius: radiusTokens.md,
    paddingHorizontal: space.sm,
  },
  textLines: {
    flex: 1,
    gap: space.xs,
  },
});
