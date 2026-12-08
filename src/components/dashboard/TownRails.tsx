/**
 * Home's buttons, split by what they do (Dragons-of-Atlantis layout) instead of
 * all sitting in the header row:
 *
 *   header      → who you are + system: profile · HQ · alerts · menu (TownHud)
 *   left rail   → go somewhere / talk: World map · Chat
 *   bottom bar  → your stuff: Items · Quests · Alliance · Mail
 *
 * Every button carries a short label, so nothing is an unlabelled icon.
 */
import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MessageSquareText } from 'lucide-react-native';
import { Badge3D, T3D } from '../ui3d';
import { IllustratedEmblem } from '../ui3d/IllustratedEmblem';
import type { EmblemName } from '../../data/illustratedSkin';
import { t } from '../../i18n';
import { haptics } from '../../theme/haptics';

export interface RailButton { key: string; label: string; emblem?: EmblemName; icon?: React.ReactNode; badge?: number; onPress: () => void; testID?: string }

const RailItem = memo(function RailItem({ item, size }: { item: RailButton; size: number }) {
  return <Pressable testID={item.testID ?? `town-rail-${item.key}`} accessibilityRole="button" accessibilityLabel={t(item.label)}
    onPress={() => { haptics.tap(); item.onPress(); }} style={({ pressed }) => [s.item, pressed && s.pressed]} hitSlop={4}>
    <View style={[s.disc, { width: size, height: size, borderRadius: size / 2 }]}>
      {item.emblem ? <IllustratedEmblem name={item.emblem} size={Math.round(size * 0.72)} /> : item.icon}
    </View>
    {!!item.badge && <Badge3D value={item.badge > 9 ? '9+' : item.badge} size={18} style={s.badge} />}
    <View style={s.label} pointerEvents="none">
      <T3D localize variant="caption" size={10} stroke={0} color="#FFF4DA" numberOfLines={1} style={s.labelText}>{item.label}</T3D>
    </View>
  </Pressable>;
});

/** Vertical rail on the left edge of the town: travel and talk. */
export const TownSideRail = memo(function TownSideRail({ items, top }: { items: RailButton[]; top: number }) {
  if (!items.length) return null;
  return <View pointerEvents="box-none" style={[s.side, { top }]} testID="town-side-rail">
    {items.map(item => <RailItem key={item.key} item={item} size={44} />)}
  </View>;
});

/** Labelled row above the task card: everything you own or collect. */
export const TownFunctionBar = memo(function TownFunctionBar({ items }: { items: RailButton[] }) {
  if (!items.length) return null;
  return <View style={s.bar} testID="town-function-bar">
    {items.map(item => <RailItem key={item.key} item={item} size={46} />)}
  </View>;
});

export const chatRailIcon = <MessageSquareText size={22} color="#F6D899" />;

const s = StyleSheet.create({
  side: { position: 'absolute', start: 10, gap: 10, alignItems: 'center' },
  bar: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end', paddingHorizontal: 2 },
  item: { alignItems: 'center', width: 66 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.96 }] },
  disc: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20,34,30,0.82)',
    borderWidth: 2, borderColor: '#C9A35C' },
  badge: { position: 'absolute', top: -3, right: 6 },
  label: { marginTop: -5, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 7, backgroundColor: 'rgba(16,26,22,0.9)',
    borderWidth: 1, borderColor: '#9C7E45', maxWidth: 72 },
  labelText: { fontFamily: 'Nunito_800ExtraBold' },
});
