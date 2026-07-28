/**
 * HeroCard — the ONE gradient surface. One per screen maximum.
 * Used for: Net Worth on Dashboard, Cycle timer on HQ.
 * Never used for stock cards, property cards, or list items.
 *
 * Usage:
 *   <HeroCard label="NET WORTH" value={48630.20} sub="↑ $427.18 today" />
 *   <HeroCard label="CYCLE" accent="warning" children={...} />
 */
import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  gradients, glow, text, type, radius, space, border, brand, semantic,
} from '../../theme/tokens';
import { Money } from './Money';

type Accent = 'brand' | 'warning' | 'danger' | 'success';

interface HeroCardProps {
  label: string;
  value?: number;
  sub?: string;
  accent?: Accent;
  children?: React.ReactNode;
  style?: ViewStyle;
}

const ACCENT_GRADIENTS: Record<Accent, [string, string]> = {
  brand:   gradients.brand,
  warning: ['#B45309', '#78350F'],
  danger:  ['#DC2626', '#7F1D1D'],
  success: ['#059669', '#064E3B'],
};

const ACCENT_GLOW: Record<Accent, object> = {
  brand:   glow.brand,
  warning: glow.warning,
  danger:  glow.danger,
  success: glow.success,
};

export function HeroCard({ label, value, sub, accent = 'brand', children, style }: HeroCardProps) {
  const gradColors = ACCENT_GRADIENTS[accent];
  const glowStyle  = ACCENT_GLOW[accent];

  return (
    <View style={[styles.container, style]}>
      <View style={styles.grad}>
        <Text style={styles.label}>{label}</Text>
        {value !== undefined && (
          <Money value={value} size="display" weight="900" color="#1E293B" style={styles.value} />
        )}
        {sub && <Text style={styles.sub}>{sub}</Text>}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderBottomWidth: 4,
    borderBottomColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  grad: {
    padding: space[4],
    gap: space[1],
  },
  label: {
    fontSize: type.micro,
    fontFamily: 'Nunito_800ExtraBold',
    color: '#64748B',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  value: {
    marginVertical: 2,
  },
  sub: {
    fontSize: type.caption,
    fontFamily: 'Nunito_600SemiBold',
    color: '#64748B',
    fontVariant: ['tabular-nums'],
  },
});
