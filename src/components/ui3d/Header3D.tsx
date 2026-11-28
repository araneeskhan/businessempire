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
import { View, StyleSheet, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { IconBtn3D } from './IconBtn3D';
import { SurfaceProvider } from './SurfaceContext';
import { T3D } from './T3D';
import { Icons } from '../../theme/icons';
import { useSkinTheme } from '../../theme/skinTheme';
import { useLanguage } from '../../i18n';
import { screenEmblem } from '../../data/illustratedSkin';
import { IllustratedEmblem } from './IllustratedEmblem';

export interface Header3DProps {
  title: string;
  /** Small all-caps line above the title. Root variant only. */
  eyebrow?: string;
  /** Renders the back button. Presence of this prop selects the nested variant. */
  onBack?: () => void;
  /** Buttons pinned to the right. */
  actions?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  scenic?: boolean;
  accent?: string;
}

export function Header3D({ title, eyebrow, onBack, actions, style, scenic=false, accent }: Header3DProps) {
  const theme = useSkinTheme();
  const language = useLanguage();
  const emblem = screenEmblem(title);
  const window = useWindowDimensions();
  const narrow = window.width < 380 || window.fontScale > 1.2;
  const placeActionsBelow = !!actions && window.fontScale > 1.3;

  return (
    // The header floats on the canvas; `panel` is the nearest material whose
    // tone matches it, so semantic inks resolve correctly.
    <SurfaceProvider material={theme.panel}>
      <View testID="screen-header" style={[s.row, scenic && s.scenic, narrow && s.narrow, placeActionsBelow && s.wrap, style]}>
        {onBack && (
          <IconBtn3D
            icon={<View style={language.rtl ? { transform: [{ scaleX: -1 }] } : undefined}><Icons.chevronLeft size={20} color="#FFFFFF" /></View>}
            material="steel"
            shape="circle"
            size={42}
            accessibilityLabel="Back"
            onPress={onBack}
          />
        )}

        {emblem && !actions && !scenic && <View style={[s.emblem, onBack && { width: 32 }]}><IllustratedEmblem name={emblem} size={onBack ? 32 : 42} /></View>}

        <View style={[s.titles, accent && [s.accent, { borderStartColor: accent }]]}>
          {!!eyebrow && <T3D localize variant="caption" ink="soft" size={11} numberOfLines={narrow ? 2 : 1}>{eyebrow}</T3D>}
          <T3D localize accessibilityRole="header" variant="display" size={narrow ? 21 : scenic ? 26 : 24} stroke={0} style={s.titleText} numberOfLines={placeActionsBelow ? 3 : 2}>
            {title}
          </T3D>
        </View>

        {!!actions && <View style={[s.actions, placeActionsBelow && s.actionsBelow]}>{actions}</View>}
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
  titles: { flex: 1, minWidth: 0, gap: 3 },
  scenic: { minHeight: 86, paddingTop: 12, paddingBottom: 14 },
  narrow: { gap: 8, paddingHorizontal: 12 },
  wrap: { flexWrap: 'wrap' },
  accent: { paddingStart: 9, borderStartWidth: 2 },
  titleText: { fontFamily: 'Nunito_800ExtraBold' },
  actionsBelow: { width: '100%', maxWidth: '100%' },
  actions: { flexDirection: 'row', alignItems: 'center',justifyContent:'flex-end',flexWrap:'wrap',maxWidth:'44%', gap: 7 },
  emblem: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});

export default Header3D;
