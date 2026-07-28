/**
 * Stat — label + value + optional delta chip.
 * Used in stat strips (Properties / Income / Sec row on Dashboard, multiplier list, etc.)
 *
 * Usage:
 *   <Stat label="INCOME / SEC" value="$3.51" delta="+$0.42" />
 *   <Stat label="REPUTATION"   value="65"    sub="+1.15 income" />
 *   <Stat label="CYCLE"        value="Peak"  sub="+45%" deltaPositive />
 */
import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { text, type, space, semantic } from '../../theme/tokens';

interface StatProps {
  label: string;
  value: string;
  sub?: string;
  delta?: string;
  deltaPositive?: boolean;
  valueColor?: string;
  align?: 'left' | 'center' | 'right';
  style?: ViewStyle;
}

export function Stat({ label, value, sub, delta, deltaPositive, valueColor, align = 'left', style }: StatProps) {
  const alignStyle = { alignItems: align === 'center' ? 'center' as const : align === 'right' ? 'flex-end' as const : 'flex-start' as const };

  return (
    <View style={[styles.container, alignStyle, style]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, valueColor ? { color: valueColor } : null, { textAlign: align }]} numberOfLines={1}>
        {value}
      </Text>
      {sub && <Text style={[styles.sub, { textAlign: align }]}>{sub}</Text>}
      {delta && (
        <Text style={[styles.delta, { color: deltaPositive ? semantic.success : semantic.danger }]}>
          {delta}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 2,
  },
  label: {
    fontSize: type.micro,
    fontWeight: type.w600,
    color: text.tertiary,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  value: {
    fontSize: type.body,
    fontWeight: type.w700,
    color: text.primary,
    fontVariant: ['tabular-nums'],
  },
  sub: {
    fontSize: type.caption,
    fontWeight: type.w500,
    color: text.secondary,
  },
  delta: {
    fontSize: type.caption,
    fontWeight: type.w600,
    fontVariant: ['tabular-nums'],
  },
});
