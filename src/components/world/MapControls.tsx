import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Building2, Check, Shield, Square, Swords } from 'lucide-react-native';
import { IconBtn3D, Surface3D } from '../ui3d';
import type { MaterialName } from '../../theme/skin';
import type { WorldMapLayer } from '../../data/worldMap';
import { LocalizedText as GameLocalizedText } from "../../i18n/LocalizedText";


const LAYERS = [
  { key: 'all', label: 'Estates', Icon: Building2, color: '#2EAC85', material: 'teal' },
  { key: 'allies', label: 'Allies', Icon: Shield, color: '#448FD0', material: 'blue' },
  { key: 'contested', label: 'Contested', Icon: Swords, color: '#D46666', material: 'red' },
] as const;

export const MapLayers = memo(function MapLayers({ active, counts, dark, onChange }: {
  active: WorldMapLayer; counts: Record<WorldMapLayer, number>; dark: boolean; onChange: (layer: WorldMapLayer) => void;
}) {
  return <View accessibilityRole="tablist" accessibilityLabel="World estate layers" style={[styles.layers, { backgroundColor: dark ? '#203C43' : '#EFF6F7', borderColor: dark ? '#438A99' : '#A3C5CF' }]}>
    {LAYERS.map(({ key, label, Icon, color, material }) => {
      const selected = active === key;
      const content = <><View style={styles.countRow}><Icon size={13} color={selected ? '#FFFFFF' : color} />
        <Text style={[styles.count, { color: selected ? '#FFFFFF' : dark ? '#F1F5F7' : '#24333D' }]}>{counts[key]}</Text></View>
        <GameLocalizedText localize numberOfLines={1} style={[styles.label, { color: selected ? '#FFFFFF' : dark ? '#D5E7E9' : '#435B65' }]}>{label}</GameLocalizedText></>;
      return <Pressable key={key} accessibilityRole="tab" accessibilityLabel={`${label}, ${counts[key]} loaded`}
        accessibilityState={{ selected }} aria-selected={selected} onPress={() => onChange(key)} style={styles.tab}>
        {selected ? <Surface3D material={material} radius={5} depth={2} grow={false} contentStyle={styles.tabContent}>{content}</Surface3D>
          : <View style={styles.tabContent}>{content}</View>}
      </Pressable>;
    })}
  </View>;
});

export function MapTool({ label, icon, material, onPress, active, disabled = false }: {
  label: string; icon: React.ReactNode; material: MaterialName; onPress: () => void; active?: boolean; disabled?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: active, disabled }} aria-expanded={active} aria-disabled={disabled}
      disabled={disabled} onPress={onPress} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <IconBtn3D icon={icon} material={material} size={42} disabled={disabled} dot={active || undefined} />
    </Pressable>
    {hovered && <View testID="map-tool-tooltip" pointerEvents="none" style={styles.tooltip}><GameLocalizedText localize style={styles.tooltipText}>{label}</GameLocalizedText></View>}
  </View>;
}

export function MapToggle({ label, checked, onChange, ink }: { label: string; checked: boolean; onChange: () => void; ink: string }) {
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }} aria-checked={checked} onPress={onChange} style={styles.toggle}>
    <View style={[styles.checkbox, { borderColor: checked ? '#2EAC85' : '#78929B', backgroundColor: checked ? '#2EAC85' : 'transparent' }]}>
      {checked ? <Check size={14} color="#FFFFFF" /> : <Square size={12} color="transparent" />}
    </View><GameLocalizedText localize style={[styles.toggleLabel, { color: ink }]}>{label}</GameLocalizedText>
  </Pressable>;
}

const styles = StyleSheet.create({
  layers: { flexDirection: 'row', padding: 3, borderWidth: 1, borderRadius: 7, gap: 3 },
  tab: { flex: 1, minWidth: 0 },
  tabContent: { height: 36, alignItems: 'center', justifyContent: 'center', gap: 2 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  count: { fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: 0 },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 0 },
  tooltip: { position: 'absolute', right: 51, top: 5, width: 160, backgroundColor: '#203C43', borderRadius: 4, padding: 7, zIndex: 5 },
  tooltipText: { color: '#FFFFFF', fontSize: 11, letterSpacing: 0 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 36 },
  checkbox: { width: 20, height: 20, borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  toggleLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0, flex: 1 },
});
