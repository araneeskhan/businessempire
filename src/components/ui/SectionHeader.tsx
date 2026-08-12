import React from 'react';
import { View, Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { T3D, SurfaceProvider } from '../ui3d';
import { haptics } from '../../theme/haptics';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  color?: string;
  style?: ViewStyle;
}

/**
 * SectionHeader — compatibility shim.
 *
 * The old version was a filled navy pill. In the skin, section headers sit
 * directly on the canvas as plain chunky text — the panels below them already
 * supply all the structure the eye needs.
 */
export function SectionHeader({ title, actionLabel, onAction, color, style }: SectionHeaderProps) {
  return (
    <SurfaceProvider material="steel">
      <View style={[s.row, style]}>
        <T3D variant="heading" size={15} color={color} numberOfLines={1} containerStyle={s.shrink}>
          {title}
        </T3D>
        {!!actionLabel && (
          <Pressable
            onPress={onAction ? () => { haptics.tap(); onAction(); } : undefined}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
          >
            <T3D variant="caption" ink="soft">{actionLabel}</T3D>
          </Pressable>
        )}
      </View>
    </SurfaceProvider>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  shrink: { flex: 1, minWidth: 0 },
});
