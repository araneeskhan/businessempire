import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon3D, Slot3D, T3D, Surface3D, materials, resolveMaterial, type GlyphName, type MaterialName } from '../ui3d';
import { SurfaceProvider } from '../ui3d/SurfaceContext';
import { useSkinTheme } from '../../theme/skinTheme';
import { haptics } from '../../theme/haptics';
import { translateLabel, useLanguage } from '../../i18n';

export type DashboardSection = 'today' | 'empire' | 'markets';
const SECTIONS: { key: DashboardSection; label: string; glyph: GlyphName; material: MaterialName }[] = [
  { key: 'today', label: 'Today', glyph: 'bolt', material: 'blue' },
  { key: 'empire', label: 'Empire', glyph: 'property', material: 'gold' },
  { key: 'markets', label: 'Markets', glyph: 'trending', material: 'teal' },
];

export const DashboardSections = memo(function DashboardSections({ active, onChange }: {
  active: DashboardSection; onChange: (section: DashboardSection) => void;
}) {
  useLanguage();
  const theme = useSkinTheme();
  const panel = resolveMaterial(theme.panel);
  return <View accessibilityRole="tablist" accessibilityLabel="Dashboard sections"
    style={[s.background, { backgroundColor: theme.canvas.gradient[1] }]}>
    <View style={[s.track, { borderBottomColor: resolveMaterial(theme.well).stroke }]}>
      {SECTIONS.map(section => {
        const selected = active === section.key;
        const accent = materials[section.material];
        const content = <View style={s.content}>
          <View style={s.icon}>
            {selected ? <Slot3D size={26} material={section.material}
              icon={<Icon3D name={section.glyph} size={15} material="paper" flat />} />
              : <Icon3D name={section.glyph} size={21} material={section.material} flat />}
          </View>
          <T3D localize variant="buttonSm" size={13} ink="primary"
            stroke={0} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            {section.label}
          </T3D>
        </View>;
        return <Pressable key={section.key} accessibilityRole="tab" accessibilityLabel={translateLabel(section.label)}
          accessibilityState={{ selected }} style={s.tab}
          onPress={() => { if (!selected) { haptics.tap(); onChange(section.key); } }}>
          {({ pressed }) => <View style={[s.face, pressed && !selected && s.pressed]}>
            {selected ? <Surface3D material={{ ...panel, stroke: accent.face[0] }} radius={6} depth={2} stroke={1} grow={false}
              contentStyle={s.selected}>{content}</Surface3D>
              : <SurfaceProvider material={theme.panel}>{content}</SurfaceProvider>}
            <View pointerEvents="none" style={[s.rail, { backgroundColor: accent.face[0], opacity: selected ? 1 : 0.25 }]} />
          </View>}
        </Pressable>;
      })}
    </View>
  </View>;
});

const s = StyleSheet.create({
  background: { paddingTop: 4, paddingBottom: 4 },
  track: { width: '100%', maxWidth: 520, alignSelf: 'center', flexDirection: 'row', gap: 6, borderBottomWidth: 1, paddingBottom: 3 },
  tab: { flex: 1, minWidth: 0, height: 48, justifyContent: 'center' },
  face: { width: '100%', height: 48, justifyContent: 'flex-start' },
  content: { height: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 3 },
  icon: { width: 26, height: 28, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  selected: { alignItems: 'center', justifyContent: 'center' },
  rail: { position: 'absolute', bottom: 0, left: 12, right: 12, height: 3, borderRadius: 2 },
  pressed: { opacity: 0.75, transform: [{ translateY: 2 }] },
});
