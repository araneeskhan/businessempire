/**
 * Money — animated tabular-nums currency display.
 *
 * Usage:
 *   <Money value={48630.20} size="display" />
 *   <Money value={3.51} size="body" ips />
 *   <Money value={427.18} size="caption" delta />
 */
import React, { useEffect, useRef } from 'react';
import { Text, TextStyle, Animated } from 'react-native';
import { fmt, fmtDelta, fmtIPS, type, text as textColors, semantic } from '../../theme/tokens';

type Size = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'caption' | 'micro';
type Weight = '400' | '500' | '600' | '700' | '900';

interface MoneyProps {
  value: number;
  /** Show +$x/s format */
  ips?: boolean;
  /** Show +/− prefix and color by sign */
  delta?: boolean;
  size?: Size;
  weight?: Weight;
  color?: string;
  style?: TextStyle;
  animate?: boolean;
}

const SIZE_MAP: Record<Size, number> = {
  display: type.display,
  h1:      type.h1,
  h2:      type.h2,
  h3:      type.h3,
  body:    type.body,
  caption: type.caption,
  micro:   type.micro,
};

export function Money({ value, ips, delta, size = 'body', weight = '700', color, style, animate = true }: MoneyProps) {
  const prevRef  = useRef(value);
  const flashAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!animate || prevRef.current === value) return;
    prevRef.current = value;
    Animated.sequence([
      Animated.timing(flashAnim, { toValue: 1.04, duration: 80,  useNativeDriver: true }),
      Animated.timing(flashAnim, { toValue: 1,    duration: 120, useNativeDriver: true }),
    ]).start();
    return () => flashAnim.stopAnimation();
  }, [value, animate, flashAnim]);

  const label = ips ? fmtIPS(value) : delta ? fmtDelta(value) : fmt(value);

  const derivedColor = color ?? (
    delta
      ? (value >= 0 ? semantic.success : semantic.danger)
      : textColors.primary
  );

  const baseStyle: TextStyle = {
    fontSize: SIZE_MAP[size],
    fontWeight: weight,
    color: derivedColor,
    fontVariant: ['tabular-nums'],
  };

  return (
    <Animated.Text style={[baseStyle, style, { transform: [{ scale: flashAnim }] }]}>
      {label}
    </Animated.Text>
  );
}
