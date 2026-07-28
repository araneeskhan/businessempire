/**
 * Card — base surface container.
 *
 * variant: 'default' | 'elevated' | 'inset'
 * accent: left-border colored stripe for STATE only:
 *   'owned'   → brand purple
 *   'active'  → success green
 *   'warning' → warning amber
 *   'danger'  → danger red
 *   'locked'  → dim / disabled
 *
 * Usage:
 *   <Card>...</Card>
 *   <Card accent="owned">...</Card>
 *   <Card accent="warning" variant="elevated">...</Card>
 */
import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import {
  surface, border, brand, semantic, radius, elevation,
} from '../../theme/tokens';

type Variant = 'default' | 'elevated' | 'inset';
type Accent  = 'owned' | 'active' | 'warning' | 'danger' | 'locked' | null;

interface CardProps {
  variant?: Variant;
  accent?: Accent;
  style?: ViewStyle;
  children?: React.ReactNode;
  noPad?: boolean;
}

const ACCENT_COLORS: Record<NonNullable<Accent>, string> = {
  owned:   brand[500],
  active:  semantic.success,
  warning: semantic.warning,
  danger:  semantic.danger,
  locked:  '#CBD5E1',
};

export function Card({ variant = 'default', accent = null, style, children, noPad }: CardProps) {
  return (
    <View style={[
      styles.base,
      { backgroundColor: '#FFFFFF' },
      noPad && { padding: 0 },
      style,
    ]}>
      {accent && (
        <View style={[styles.accentBar, { backgroundColor: ACCENT_COLORS[accent] }]} />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderBottomWidth: 4,
    borderBottomColor: '#CBD5E1',
    padding: 16,
    overflow: 'hidden',
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    borderTopLeftRadius: radius.md,
    borderBottomLeftRadius: radius.md,
  },
});
