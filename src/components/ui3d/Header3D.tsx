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
}

export function Header3D({ title, eyebrow, onBack, actions, style, scenic=false }: Header3DProps) {
  const theme = useSkinTheme();
  const language = useLanguage();
  const emblem = screenEmblem(title);

  return (
    // The header floats on the canvas; `panel` is the nearest material whose
    // tone matches it, so semantic inks resolve correctly.
    <SurfaceProvider material={theme.panel}>
      <View style={[s.row, { borderBottomColor: theme.name === 'light' ? '#A8B89B' : '#456252' },scenic&&s.scenic, style]}>
        {onBack && (
          <IconBtn3D
            icon={<View style={language.rtl ? { transform: [{ scaleX: -1 }] } : undefined}><Icons.chevronLeft size={20} color="#FFFFFF" /></View>}
            material="steel"
            shape="circle"
            size={40}
            accessibilityLabel="Back"
            onPress={onBack}
          />
        )}

        {emblem && !actions && !scenic && <View style={[s.emblem, onBack && { width: 32 }]}><IllustratedEmblem name={emblem} size={onBack ? 32 : 42} /></View>}

        <View style={[s.titles,scenic&&s.scenicTitles,onBack&&s.drillTitles]}>
          {!!eyebrow && (!onBack||scenic) && <T3D localize variant="caption" ink="soft" size={10} numberOfLines={1}>{eyebrow}</T3D>}
          <T3D localize accessibilityRole="header" variant="display" size={onBack ? 21 : 25} stroke={scenic?0:undefined} style={scenic?s.scenicText:undefined} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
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
    borderBottomWidth: 0,
  },
  titles: { flex: 1, minWidth: 0, gap: 3 },
  scenic:{borderBottomWidth:0,minHeight:128,alignItems:'flex-start',paddingTop:22,paddingHorizontal:18},
  scenicTitles:{paddingTop:5},scenicText:{fontFamily:'Nunito_800ExtraBold',lineHeight:30},
  drillTitles:{maxWidth:'100%'},
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emblem: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});

export default Header3D;
