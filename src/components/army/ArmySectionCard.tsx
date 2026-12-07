import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useSkinTheme } from '../../theme/skinTheme';
import { resolveMaterial } from '../../theme/skin';
import { Badge3D, Btn3D, Caption, Icon3D, Label, Slot3D, Value, ValueSm,
  glyphOn, type GlyphName, type InkRole, type MaterialName } from '../ui3d';

export interface ArmySectionStat { val: string; lbl: string; ink: InkRole; }
interface ArmySectionCardProps {
  title: string; tag: string; description: string; glyph: GlyphName; material: MaterialName;
  stats: ArmySectionStat[]; badge?: number; nextUp?: React.ReactNode; onPress: () => void;
}

/**
 * The same section entry for the preserved campaign and verified world army.
 *
 * UI redesign: one compact row — medallion, title, one line of copy (or the
 * running timer), and up to three numbers inline. It was a 170px card with a
 * category chip that repeated the title and a recessed stats well, so five
 * sections took three screens. `tag` is kept in the props for callers.
 */
export const ArmySectionCard = memo(function ArmySectionCard({ title, description, glyph, material, stats, badge, nextUp, onPress }: ArmySectionCardProps) {
  const cardMaterial = useSkinTheme().panel;
  return <Btn3D material={cardMaterial} size="md" block fullWidth onPress={onPress} contentStyle={s.content}
    accessibilityLabel={`${title}${badge ? `, ${badge} needs attention` : ''}`}>
    <View><Slot3D size={42} material={material} icon={<Icon3D name={glyph} size={22} material={glyphOn(material)} />} />
      {!!badge && badge > 0 && <Badge3D value={badge} style={s.badge} />}</View>
    <View style={s.body}>
      <Value localize size={15} numberOfLines={1}>{title}</Value>
      {nextUp ?? <Caption localize size={11.5} ink="primary" numberOfLines={1}>{description}</Caption>}
      {!!stats.length && <View style={s.stats}>
        {stats.slice(0, 3).map(stat => <View key={stat.lbl} style={s.stat}>
          <ValueSm localize size={12.5} ink={stat.ink} numberOfLines={1}>{stat.val}</ValueSm>
          <Label localize size={9} numberOfLines={1} style={s.statLabel}>{stat.lbl}</Label>
        </View>)}
      </View>}
    </View>
    <ChevronRight size={18} color={resolveMaterial(cardMaterial).ink} />
  </Btn3D>;
});

const s = StyleSheet.create({
  content: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  badge: { position: 'absolute', top: -6, right: -6 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2, marginTop: 2 },
  stat: { flexDirection: 'row', alignItems: 'baseline', gap: 4, minWidth: 0 },
  statLabel: { flexShrink: 1 },
});

/**
 * The Army hub's tile (docs/UI_BRIEF.md rule 4): sections as a 2-column game
 * menu — a big medallion, the title, what kind of place it is, and up to two
 * live numbers (or the running timer). Five full-width rows with one truncated
 * sentence each read as a settings page; a grid is scanned, not read.
 */
export const ArmySectionTile = memo(function ArmySectionTile({ title, tag, glyph, material, stats, badge, nextUp, onPress, wide = false }:
  ArmySectionCardProps & { wide?: boolean }) {
  const cardMaterial = useSkinTheme().panel;
  return <Btn3D material={cardMaterial} size="md" block onPress={onPress} style={[t.tile, wide && t.wide]} contentStyle={[t.content, wide && t.contentWide]}
    accessibilityLabel={`${title}${badge ? `, ${badge} needs attention` : ''}`} testID="army-section-tile">
    <View><Slot3D size={wide ? 46 : 50} material={material} icon={<Icon3D name={glyph} size={wide ? 24 : 26} material={glyphOn(material)} />} />
      {!!badge && badge > 0 && <Badge3D value={badge} style={s.badge} />}</View>
    <View style={[t.body, wide && t.bodyWide]}>
      <Label localize size={9} numberOfLines={1}>{tag}</Label>
      <Value localize size={15} numberOfLines={1}>{title}</Value>
      {nextUp ?? null}
      {!nextUp && !!stats.length && <View style={t.stats}>
        {stats.slice(0, 2).map(stat => <View key={stat.lbl} style={t.stat}>
          <ValueSm localize size={12.5} ink={stat.ink} numberOfLines={1}>{stat.val}</ValueSm>
          <Caption localize size={10.5} numberOfLines={1} style={t.statLabel}>{stat.lbl}</Caption>
        </View>)}
      </View>}
    </View>
  </Btn3D>;
});

const t = StyleSheet.create({
  tile: { flexBasis: '46%', flexGrow: 1 },
  wide: { flexBasis: '100%' },
  content: { flexDirection: 'column', alignItems: 'flex-start', gap: 8, alignSelf: 'stretch' },
  contentWide: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { alignSelf: 'stretch', gap: 1, minWidth: 0 },
  bodyWide: { flex: 1 },
  stats: { gap: 1, marginTop: 3 },
  stat: { flexDirection: 'row', alignItems: 'baseline', gap: 4, minWidth: 0 },
  statLabel: { flexShrink: 1 },
});
