import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useSkinTheme } from '../../theme/skinTheme';
import { resolveMaterial } from '../../theme/skin';
import { Badge3D, Btn3D, Caption, Divider3D, Icon3D, Label, Slot3D, Surface3D, T3D, Value, ValueSm, Well,
  glyphOn, type GlyphName, type InkRole, type MaterialName } from '../ui3d';

export interface ArmySectionStat { val: string; lbl: string; ink: InkRole; }
interface ArmySectionCardProps {
  title: string; tag: string; description: string; glyph: GlyphName; material: MaterialName;
  stats: ArmySectionStat[]; badge?: number; nextUp?: React.ReactNode; onPress: () => void;
}

/** The same section entry for the preserved campaign and verified world army. */
export const ArmySectionCard = memo(function ArmySectionCard({ title, tag, description, glyph, material, stats, badge, nextUp, onPress }: ArmySectionCardProps) {
  const cardMaterial = useSkinTheme().panel;
  return <Btn3D material={cardMaterial} size="md" block fullWidth onPress={onPress} contentStyle={s.content}
    accessibilityLabel={`${title}${badge ? `, ${badge} needs attention` : ''}`}>
    <View style={s.top}>
      <View><Slot3D size={50} material={material} icon={<Icon3D name={glyph} size={27} material={glyphOn(material)} />} />
        {!!badge && badge > 0 && <Badge3D value={badge} style={s.badge} />}</View>
      <View style={s.body}>
        <View style={s.titleRow}>
          <Value localize size={16} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85} containerStyle={s.flex}>{title}</Value>
          <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.tag}>
            <T3D localize variant="label" size={8} stroke={0} numberOfLines={1}>{tag}</T3D>
          </Surface3D>
        </View>
        {nextUp ?? <Caption localize size={12} ink="primary" numberOfLines={3}>{description}</Caption>}
      </View>
      <View style={s.chevron}><ChevronRight size={18} color={resolveMaterial(cardMaterial).ink} /></View>
    </View>
    {!!stats.length && <Well style={s.statsWell} contentStyle={s.statsRow}>
      {stats.map((stat, i) => <React.Fragment key={stat.lbl}>
        {i > 0 && <Divider3D height={22} />}
        <View style={s.stat}><ValueSm localize size={14} ink={stat.ink} numberOfLines={1} adjustsFontSizeToFit>{stat.val}</ValueSm>
          <Label localize size={9} align="center" numberOfLines={1}>{stat.lbl}</Label></View>
      </React.Fragment>)}
    </Well>}
  </Btn3D>;
});

const s = StyleSheet.create({
  content: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { flex: 1, minWidth: 0, gap: 3 }, flex: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tag: { paddingHorizontal: 4, paddingVertical: 2 }, badge: { position: 'absolute', top: -6, right: -6 },
  chevron: { alignItems: 'center', justifyContent: 'center', width: 24, height: 30 },
  statsWell: { alignSelf: 'stretch' },
  statsRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 6 },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
});
