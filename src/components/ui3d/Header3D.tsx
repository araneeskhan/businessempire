/**
 * Header3D — the screen title block.
 *
 *   root    eyebrow + big title, optional right-hand actions
 *   nested  circular back button + title (drill-down views)
 *
 * Sits directly on the canvas rather than inside a Panel, so it inks against
 * `steel` — the canvas is dark and steel is the closest published surface.
 */

import React from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { IconBtn3D } from './IconBtn3D';
import { SurfaceProvider } from './SurfaceContext';
import { T3D } from './T3D';
import { Icons } from '../../theme/icons';
import { useSkinTheme } from '../../theme/skinTheme';
import { haptics } from '../../theme/haptics';

export interface Header3DProps {
  title: string;
  /** Small all-caps line above the title. Root variant only. */
  eyebrow?: string;
  /** Renders the back button. Presence of this prop selects the nested variant. */
  onBack?: () => void;
  /** Buttons pinned to the right. */
  actions?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Header3D({ title, eyebrow, onBack, actions, style }: Header3DProps) {
  const theme = useSkinTheme();

  return (
    // The header floats on the canvas; `panel` is the nearest material whose
    // tone matches it, so semantic inks resolve correctly.
    <SurfaceProvider material={theme.panel}>
      <View style={[s.row, style]}>
        {onBack && (
          <IconBtn3D
            icon={<Icons.chevronLeft size={20} color="#FFFFFF" />}
            material="steel"
            size={40}
            accessibilityLabel="Back"
            onPress={() => { haptics.tap(); onBack(); }}
          />
        )}

        <View style={s.titles}>
          {!!eyebrow && !onBack && <T3D variant="label" ink="muted">{eyebrow}</T3D>}
          <T3D variant="display" size={onBack ? 22 : 26} numberOfLines={1}>
            {title}
          </T3D>
        </View>

        {!!actions && <View style={s.actions}>{actions}</View>}
      </View>
    </SurfaceProvider>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
  },
  titles: { flex: 1, minWidth: 0, gap: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

export default Header3D;
