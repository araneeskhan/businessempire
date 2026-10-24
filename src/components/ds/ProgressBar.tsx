/**
 * ProgressBar — linear, with optional label/value alignment.
 *
 * Usage:
 *   <ProgressBar progress={0.998} color={semantic.success} />
 *   <ProgressBar progress={0.47} label="Next $100K" value="47%" />
 *   <ProgressBar progress={0.1}  color={semantic.warning} thin />
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, ViewStyle } from 'react-native';
import { brand, semantic, text, type, radius, surface, border } from '../../theme/tokens';

interface ProgressBarProps {
  progress: number;        // 0–1
  color?: string;
  label?: string;
  value?: string;
  thin?: boolean;
  style?: ViewStyle;
  animated?: boolean;
}

export function ProgressBar({ progress, color, label, value, thin, style, animated = true }: ProgressBarProps) {
  const widthAnim = useRef(new Animated.Value(0)).current;
  const clamp = Math.min(Math.max(progress, 0), 1);

  useEffect(() => {
    if (animated) {
      Animated.timing(widthAnim, {
        toValue: clamp,
        duration: 400,
        useNativeDriver: false,
      }).start();
    } else {
      widthAnim.setValue(clamp);
    }
    return () => widthAnim.stopAnimation();
  }, [clamp, animated, widthAnim]);

  const fillColor = color ?? (
    clamp >= 1 ? semantic.success :
    clamp >= 0.75 ? brand[500] :
    brand[500]
  );

  const height = thin ? 6 : 12;

  return (
    <View style={style}>
      {(label || value) && (
        <View style={styles.labelRow}>
          {label && <Text style={styles.label}>{label}</Text>}
          {value && <Text style={[styles.label, { color: '#64748B' }]}>{value}</Text>}
        </View>
      )}
      <View style={[styles.track, { height }]}>
        <Animated.View style={[
          styles.fill,
          { height, backgroundColor: fillColor },
          { width: widthAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) },
        ]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  label: {
    fontSize: type.caption,
    fontFamily: 'Nunito_500Medium',
    color: '#64748B',
    fontVariant: ['tabular-nums'],
  },
  track: {
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    borderRadius: 999,
  },
});
