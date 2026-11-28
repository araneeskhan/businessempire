import React, { memo } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Bar3D, Btn3D, IconBtn3D, Panel, T3D, Tabs3D, type MaterialName, type PanelProps, type T3DProps } from '../ui3d';
import { inkFor, resolveMaterial, themes } from '../../theme/skin';
import { useSkinThemeName } from '../../theme/skinTheme';

function paletteFor(name: 'light' | 'dark') {
  const theme = themes[name], panel = resolveMaterial(theme.panel), well = resolveMaterial(theme.well);
  return { ...inkFor(name), background: theme.canvas.gradient[1], panel: panel.face[0],
    inset: well.face[0], border: well.stroke, goodSoft: well.face[1],
    blue: name === 'light' ? '#206AA5' : '#82C8FF', track: well.face[0] };
}
const palettes = { light: paletteFor('light'), dark: paletteFor('dark') };
export function useDeskPalette() { return palettes[useSkinThemeName()]; }

type CopyProps = Omit<T3DProps, 'variant'>;
export const DeskTitle = memo((props: CopyProps) => <T3D variant="title" {...props} size={props.size ?? 19}
  style={[s.copy, props.style]} />);
export const DeskValue = memo((props: CopyProps) => <T3D variant="valueSm" {...props} size={props.size ?? 16}
  style={[s.numbers, props.style]} />);
export const DeskCaption = memo((props: CopyProps) => <T3D variant="caption" ink="soft" {...props} size={props.size ?? 12}
  style={[s.copy, props.style]} />);
export const DeskLabel = memo((props: CopyProps) => <T3D variant="label" ink="muted" {...props} size={props.size ?? 10}
  style={[s.copy, props.style]} />);

export function DeskButton({ label, accessibilityLabel, icon, onPress, disabled = false, loading = false, tone = 'primary', compact = false, style }: {
  label?: string; accessibilityLabel?: string; icon?: React.ReactNode; onPress: () => void; disabled?: boolean; loading?: boolean;
  tone?: 'primary' | 'secondary' | 'danger' | 'gold'; compact?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const theme = themes[useSkinThemeName()];
  const material = tone === 'secondary' ? theme.panel : tone === 'danger' ? 'red' : tone === 'gold' ? 'gold' : 'teal';
  const content = loading ? <ActivityIndicator size="small" color={resolveMaterial(material).ink} /> : icon;
  return <View accessibilityState={{ disabled: disabled || loading, busy: loading }} style={style}>
    {label ? <Btn3D label={label} accessibilityLabel={accessibilityLabel ?? label} icon={content}
      onPress={onPress} disabled={disabled || loading} material={material} size={compact ? 'sm' : 'md'} fullWidth
      labelStyle={s.buttonLabel} contentStyle={s.buttonContent} />
      : <IconBtn3D icon={content} accessibilityLabel={accessibilityLabel ?? 'Open'} onPress={onPress}
        disabled={disabled || loading} material={material} size={compact ? 34 : 38} shape="squircle" />}
  </View>;
}
export interface DeskTab { key: string; label: string; icon?: React.ReactNode; badge?: number; }
export function DeskTabs({ tabs, active, onChange, disabled = false, material = 'blue' }: {
  tabs: DeskTab[]; active: string; onChange: (key: string) => void; disabled?: boolean; material?: MaterialName;
}) {
  const palette = useDeskPalette();
  const items = tabs.map(tab => ({ ...tab, icon: React.isValidElement<{ color?: string }>(tab.icon)
    ? React.cloneElement(tab.icon, { color: tab.key === active ? resolveMaterial(material).ink : palette.soft }) : tab.icon }));
  return <View style={s.tabRail} pointerEvents={disabled ? 'none' : 'auto'} accessibilityState={{ disabled }}>
    <Tabs3D tabs={items} active={active} onChange={key => { if (!disabled) onChange(key); }} material={material}
      scrollable={tabs.length > 3 || tabs.some(tab => tab.label.length > 10)} height={42} />
  </View>;
}
export function DeskProgress({ value, tone = 'good', height = 10 }: { value: number; tone?: 'good' | 'blue' | 'warn' | 'bad'; height?: number }) {
  const progress = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
    <Bar3D value={progress} material={tone === 'good' ? 'green' : tone === 'warn' ? 'gold' : tone === 'bad' ? 'red' : 'blue'}
      height={Math.max(8, height)} animate={false} />
  </View>;
}
export const DeskPanel = memo(function DeskPanel({ style, bodyStyle, ...props }: PanelProps) {
  return <Panel {...props} style={style} bodyStyle={[s.panelBody, bodyStyle]} />;
});
const s = StyleSheet.create({ copy: { flexShrink: 1 }, numbers: { fontVariant: ['tabular-nums'], flexShrink: 1 },
  buttonLabel: { fontSize: 13 }, buttonContent: { paddingHorizontal: 12, gap: 6 },
  panelBody: { gap: 12 }, tabRail: { flexGrow: 0, flexShrink: 0, paddingHorizontal: 2, paddingBottom: 3 },
});
