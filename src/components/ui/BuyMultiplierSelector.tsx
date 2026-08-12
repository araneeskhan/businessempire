/**
 * BuyMultiplierSelector — the ×1 / ×5 / ×10 / ×25 / ⭐NEXT pill group.
 * Single shared component; replaces the per-screen re-implementations.
 *
 * Usage:
 *   const BUY_OPTS = ['×1','×5','×10','×25','⭐NEXT'] as const;
 *   <BuyMultiplierSelector options={BUY_OPTS} value={selected} onChange={setSelected} />
 *
 *   Pass accentColor to tint the active pill to the section accent.
 *   ⭐-prefixed options automatically get a gold active state.
 */
import React from 'react';
import {
  View, Text, Pressable, ScrollView, StyleSheet, ViewStyle,
} from 'react-native';
import {
  bg, border, text, typography, radius, space, gold,
  accent as accentTokens,
} from '../../theme/tokens';
import { haptics } from '../../theme/haptics';

interface BuyMultiplierSelectorProps {
  options: readonly string[];
  value: string;
  onChange: (v: string) => void;
  accentColor?: string;
  scrollable?: boolean;
  style?: ViewStyle;
}

export function BuyMultiplierSelector({
  options, value, onChange,
  accentColor, scrollable = false, style,
}: BuyMultiplierSelectorProps) {
  function handlePress(opt: string) {
    haptics.tap();
    onChange(opt);
  }

  const activePrimary = accentColor ?? accentTokens.home.main;

  const pills = options.map(opt => {
    const isActive   = opt === value;
    const isMilestone = opt.startsWith('⭐');
    const activeColor = isMilestone ? gold.base : activePrimary;
    const activeSoft  = isMilestone ? gold.soft : activePrimary + '20';

    return (
      <Pressable
        key={opt}
        onPress={() => handlePress(opt)}
        style={[
          s.pill,
          isActive && {
            backgroundColor: activeSoft,
            borderColor: activeColor + '70',
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Buy ${opt}`}
        accessibilityState={{ selected: isActive }}
      >
        <Text style={[
          s.label,
          isActive && { color: activeColor, fontWeight: '700' as const },
        ]}>
          {opt}
        </Text>
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[s.row, style]}
      >
        {pills}
      </ScrollView>
    );
  }

  return (
    <View style={[s.row, style]}>
      {pills}
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    backgroundColor: bg.chip,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: border.subtle,
    padding: 3,
    gap: 2,
  },
  pill: {
    flex: 1,
    paddingVertical: space.xs + 2,
    paddingHorizontal: space.sm,
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0)',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 34,
  },
  label: {
    ...typography.caption,
    fontWeight: '600' as const,
    color: text.muted,
    letterSpacing: 0.3,
  },
});
