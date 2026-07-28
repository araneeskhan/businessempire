/**
 * Pill / Tag — semantic status labels.
 *
 * Usage:
 *   <Pill variant="success" label="EASY" />
 *   <Pill variant="warning" label="MEDIUM" />
 *   <Pill variant="danger"  label="HARD" />
 *   <Pill variant="info"    label="LOCKED" />
 *   <Pill variant="neutral" label="BRONZE" />
 *   <Pill variant="brand"   label="OWNED" />
 */
import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { semantic, brand, text, type, radius, space, border } from '../../theme/tokens';

type Variant = 'success' | 'danger' | 'warning' | 'info' | 'neutral' | 'brand';
type Size = 'sm' | 'md';

interface PillProps {
  variant: Variant;
  label: string;
  size?: Size;
  style?: ViewStyle;
}

const VARIANT_COLORS: Record<Variant, { bg: string; fg: string; bd: string }> = {
  success: { bg: semantic.successTint, fg: semantic.success, bd: semantic.success + '40' },
  danger:  { bg: semantic.dangerTint,  fg: semantic.danger,  bd: semantic.danger  + '40' },
  warning: { bg: semantic.warningTint, fg: semantic.warning, bd: semantic.warning + '40' },
  info:    { bg: semantic.infoTint,    fg: semantic.info,    bd: semantic.info    + '40' },
  neutral: { bg: '#F1F5F9', fg: '#1E293B', bd: '#E2E8F0' },
  brand:   { bg: brand.tint,           fg: brand[300],       bd: brand[500] + '40' },
};

export function Pill({ variant, label, size = 'md', style }: PillProps) {
  const { bg, fg, bd } = VARIANT_COLORS[variant];
  return (
    <View style={[styles.base, size === 'sm' && styles.sm, { backgroundColor: bg, borderColor: bd }, style]}>
      <Text style={[styles.label, { color: fg }, size === 'sm' && styles.labelSm]}>
        {label.toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.sm,
    borderWidth: 1.5,
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    alignSelf: 'flex-start',
  },
  sm: {
    paddingHorizontal: space[1] + 2,
    paddingVertical: 2,
  },
  label: {
    fontSize: type.micro,
    fontFamily: 'Nunito_700Bold',
    letterSpacing: 0.8,
  },
  labelSm: {
    fontSize: 10,
  },
});
