/**
 * SegmentedCtrl — quantity / filter selector. Replaces 5 raw Pressable buttons.
 *
 * Usage:
 *   <SegmentedCtrl options={['×1','×10','×25','×100']} value="×1" onChange={setQ} />
 *   <SegmentedCtrl options={['All','Owned','Affordable']} value="All" onChange={setFilter} />
 */
import React from 'react';
import {
  View, Text, Pressable, StyleSheet, ViewStyle, ScrollView,
} from 'react-native';
import { surface, brand, text, type, radius, space, border } from '../../theme/tokens';

interface SegmentedCtrlProps {
  options: string[];
  value: string;
  onChange: (v: string) => void;
  style?: ViewStyle;
  scrollable?: boolean;
}

export function SegmentedCtrl({ options, value, onChange, style, scrollable }: SegmentedCtrlProps) {
  const content = options.map(opt => {
    const active = opt === value;
    return (
      <Pressable
        key={opt}
        onPress={() => onChange(opt)}
        style={[
          styles.option,
          active && styles.optionActive,
        ]}
      >
        <Text style={[styles.label, active && styles.labelActive]}>
          {opt}
        </Text>
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.track, style]}>
        {content}
      </ScrollView>
    );
  }

  return (
    <View style={[styles.track, style]}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: surface.bg3,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: border.subtle,
    padding: 3,
    gap: 2,
  },
  option: {
    flex: 1,
    paddingVertical: space[1] + 2,
    paddingHorizontal: space[2],
    borderRadius: radius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
  },
  optionActive: {
    backgroundColor: brand[500],
  },
  label: {
    fontSize: type.caption,
    fontWeight: type.w600,
    color: text.tertiary,
    letterSpacing: 0.3,
  },
  labelActive: {
    color: '#FFFFFF',
  },
});
