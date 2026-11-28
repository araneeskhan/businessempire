import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Building2, Check, Shield, Square, Swords } from 'lucide-react-native';
import { Surface3D } from '../ui3d';
import { t, useLanguage } from '../../i18n';
import type { MaterialName } from '../../theme/skin';
import type { WorldMapLayer } from '../../data/worldMap';
import { LocalizedText as GameLocalizedText } from "../../i18n/LocalizedText";


const LAYERS = [
  { key: 'all', label: 'Estates', Icon: Building2, color: '#2EAC85', material: 'teal' },
  { key: 'allies', label: 'Allies', Icon: Shield, color: '#448FD0', material: 'blue' },
  { key: 'contested', label: 'Contested', Icon: Swords, color: '#D46666', material: 'red' },
] as const;

export const MapLayers = memo(function MapLayers({ active, counts, dark, onChange,compact=false }: {
  active: WorldMapLayer; counts: Record<WorldMapLayer, number>; dark: boolean; onChange: (layer: WorldMapLayer) => void;compact?:boolean;
}) {
  useLanguage();
  return <View pointerEvents="box-none" testID="map-layer-tabs" accessibilityRole="tablist" accessibilityLabel={t('World estate layers')} style={[styles.layers,{backgroundColor:dark?'#19372FEB':'#FBF3DFF5',borderColor:dark?'#84A28A':'#B6A883'}]}>
    {LAYERS.map(({ key, label, Icon, color, material }) => {
      const selected = active === key;
      const content = <>{!compact&&<Icon size={14} color={selected ? '#FFFFFF' : color} />}
        <GameLocalizedText localize numberOfLines={2} style={[styles.label, { color: selected ? '#FFFFFF' : dark ? '#D9E8DD' : '#3E5B4C' }]}>{label}</GameLocalizedText>
        <View style={[styles.countBadge,{backgroundColor:selected?'rgba(255,255,255,.17)':dark?'#34504B':'#E9DFC5'}]}>
          <GameLocalizedText style={[styles.count,{color:selected?'#FFFFFF':dark?'#D9E8DD':'#385A48'}]}>{compact&&counts[key]>99?'99+':counts[key]>999?'999+':String(counts[key])}</GameLocalizedText>
        </View></>;
      return <Pressable key={key} accessibilityRole="tab" accessibilityLabel={t('{{layer}}, {{count}} loaded', { layer: t(label), count: counts[key] })}
        accessibilityState={{ selected }} aria-selected={selected} onPress={() => onChange(key)} style={styles.tab}>
        {selected ? <Surface3D material={material} radius={9} depth={1} stroke={1} grow={false} contentStyle={[styles.tabContent,compact&&styles.compactTab]}>{content}</Surface3D>
          : <View style={[styles.tabContent,compact&&styles.compactTab]}>{content}</View>}
      </Pressable>;
    })}
  </View>;
});

export function MapTool({ label, icon, material, onPress, active, disabled = false,compact=false, caption }: {
  label: string; icon: React.ReactNode; material: MaterialName; onPress: () => void; active?: boolean; disabled?: boolean;compact?:boolean; caption?: string;
}) {
  useLanguage();
  const [hovered, setHovered] = useState(false);
  return <View pointerEvents="box-none">
    <Pressable accessibilityRole="button" accessibilityLabel={t(label)} accessibilityState={{ expanded: active, disabled }} aria-expanded={active} aria-disabled={disabled}
      disabled={disabled} onPress={onPress} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',flexShrink:0, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 })}>
      <Surface3D material={material} radius={caption?12:compact?19:14} depth={2} stroke={1} grow={false} contentStyle={[styles.toolFace,compact&&{width:38,height:38},caption&&styles.namedTool]}>
        {icon}{caption && <GameLocalizedText localize numberOfLines={2} style={styles.toolLabel}>{caption}</GameLocalizedText>}{active && <View style={styles.activeDot} />}
      </Surface3D>
    </Pressable>
    {hovered && !caption && !compact && <View testID="map-tool-tooltip" pointerEvents="none" style={styles.tooltip}><GameLocalizedText localize style={styles.tooltipText}>{label}</GameLocalizedText></View>}
  </View>;
}

export function MapToggle({ label, checked, onChange, ink }: { label: string; checked: boolean; onChange: () => void; ink: string }) {
  useLanguage();
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={t(label)} accessibilityState={{ checked }} aria-checked={checked} onPress={onChange} style={styles.toggle}>
    <View style={[styles.checkbox, { borderColor: checked ? '#2EAC85' : '#78929B', backgroundColor: checked ? '#2EAC85' : 'transparent' }]}>
      {checked ? <Check size={14} color="#FFFFFF" /> : <Square size={12} color="transparent" />}
    </View><GameLocalizedText localize style={[styles.toggleLabel, { color: ink }]}>{label}</GameLocalizedText>
  </Pressable>;
}

const styles = StyleSheet.create({
  layers: { flexDirection: 'row', gap: 3, padding: 3, borderWidth: 1, borderRadius: 12 },
  tab: { flex: 1, minWidth: 0 },
  tabContent: { minHeight: 40,flexDirection:'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 7, paddingVertical: 6 },
  compactTab:{paddingHorizontal:4,paddingVertical:4,gap:4},
  countBadge:{minWidth:18,minHeight:20,paddingHorizontal:4,borderRadius:10,alignItems:'center',justifyContent:'center',flexShrink:0},
  count: { fontSize: 10, fontFamily:'Nunito_800ExtraBold',fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: 0 },
  label: { fontSize: 11,fontFamily:'Nunito_800ExtraBold', fontWeight: '800', letterSpacing: 0,flexShrink:1,textAlign:'center',minWidth:0 },
  namedTool: { width: 'auto', maxWidth: 140, flexDirection: 'row', gap: 7, paddingHorizontal: 10 },
  toolLabel: { color: '#3C301C', fontSize: 11, fontFamily: 'Nunito_800ExtraBold', flexShrink: 1 },
  toolFace: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  activeDot: { position: 'absolute', top: 5, right: 5, width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFE17A' },
  tooltip: { position: 'absolute', right: 49, top: 5, width: 160, backgroundColor: '#203C43', borderRadius: 4, padding: 7, zIndex: 5 },
  tooltipText: { color: '#FFFFFF', fontSize: 11, letterSpacing: 0 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44 },
  checkbox: { width: 20, height: 20, borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  toggleLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0, flex: 1 },
});
