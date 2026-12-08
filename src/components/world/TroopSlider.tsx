/**
 * Quantity controls in the Dragons-of-Atlantis style: a drag slider with − / +
 * buttons and a number box, plus a MAX button on the unit row.
 *
 * The slider is a plain PanResponder over a measured track (no native slider
 * dependency). Values are whole numbers in [0, max]; dragging snaps to the
 * nearest unit, and the − / + buttons step by one. The number box accepts
 * typing and clamps to max.
 */
import React, { memo, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, TextInput, View, type GestureResponderEvent } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { Btn3D, Caption, ValueSm } from '../ui3d';
import { t } from '../../i18n';
import { WorldUnitPortrait } from './WorldUnitPortrait';
import type { WorldUnit } from '../../data/world';

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, Math.round(Number.isFinite(n) ? n : 0)));

export const TroopSlider = memo(function TroopSlider({ value, max, onChange, disabled, label }: {
  value: number; max: number; onChange: (n: number) => void; disabled?: boolean; label: string;
}) {
  const [width, setWidth] = useState(0);
  const latest = useRef({ max, width, onChange, disabled }); latest.current = { max, width, onChange, disabled };
  const pick = (e: GestureResponderEvent) => {
    const { max: m, width: w, onChange: change, disabled: off } = latest.current;
    if (off || w <= 0 || m <= 0) return;
    change(clamp((e.nativeEvent.locationX / w) * m, m));
  };
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !latest.current.disabled,
    onMoveShouldSetPanResponder: () => !latest.current.disabled,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: pick,
    onPanResponderMove: pick,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the latest props through the ref
  }), []);
  const fraction = max > 0 ? Math.min(1, value / max) : 0;
  const step = (d: number) => onChange(clamp(value + d, max));
  return <View style={st.sliderRow}>
    <Pressable style={st.step} disabled={disabled || value <= 0} onPress={() => step(-1)} hitSlop={6}
      accessibilityRole="button" accessibilityLabel={`${t('Decrease')} ${label}`}>
      <Minus size={14} color={disabled || value <= 0 ? '#6E7A80' : '#FFFFFF'} />
    </Pressable>
    <View style={st.trackHit} onLayout={e => setWidth(e.nativeEvent.layout.width)} {...responder.panHandlers}
      accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
      <View pointerEvents="none" style={st.track}>
        <View style={[st.fill, { width: `${fraction * 100}%` }]} />
      </View>
      <View pointerEvents="none" style={[st.thumb, { left: Math.max(0, fraction * width - 11) }]} />
    </View>
    <Pressable style={st.step} disabled={disabled || value >= max} onPress={() => step(1)} hitSlop={6}
      accessibilityRole="button" accessibilityLabel={`${t('Increase')} ${label}`}>
      <Plus size={14} color={disabled || value >= max ? '#6E7A80' : '#FFFFFF'} />
    </Pressable>
    <TextInput style={st.input} value={String(value)} keyboardType="number-pad" selectTextOnFocus editable={!disabled && max > 0}
      maxLength={Math.max(1, String(max).length)} accessibilityLabel={label}
      onChangeText={text => onChange(clamp(Number(text.replace(/[^0-9]/g, '')) || 0, max))} />
  </View>;
});

/** One unit row of a quantity sheet: portrait · name · owned · MAX, slider underneath. */
export const TroopQuantityRow = memo(function TroopQuantityRow({ unit, name, owned, value, max, onChange, disabled, detail, onInfo }: {
  unit: WorldUnit; name: string; owned: number; value: number; max: number; onChange: (n: number) => void;
  disabled?: boolean; detail?: string; onInfo?: () => void;
}) {
  return <View style={[st.row, value > 0 && st.rowActive]}>
    <View style={st.head}>
      <Pressable disabled={!onInfo} onPress={onInfo} accessibilityRole={onInfo ? 'button' : undefined} accessibilityLabel={onInfo ? t('Unit details') : undefined}>
        <WorldUnitPortrait unit={unit} size={44} />
      </Pressable>
      <View style={st.flex}>
        <ValueSm localize size={14} numberOfLines={1}>{name}</ValueSm>
        <Caption size={11}>{t('Owned: {{v1}}', { v1: owned.toLocaleString() })}</Caption>
        {!!detail && <Caption size={10} numberOfLines={1}>{detail}</Caption>}
      </View>
      <Btn3D label="MAX" size="xs" material={max > 0 && value < max ? 'blue' : 'dim'} disabled={disabled || max <= 0 || value >= max}
        onPress={() => onChange(max)} />
    </View>
    <TroopSlider value={value} max={max} onChange={onChange} disabled={disabled} label={`${t(name)} ${t('quantity')}`} />
  </View>;
});

const st = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { gap: 6, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.03)' },
  rowActive: { borderColor: 'rgba(96,165,250,0.55)', backgroundColor: 'rgba(59,130,246,0.08)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sliderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2C5E9E',
    borderWidth: 1, borderColor: '#7FB0EE' },
  trackHit: { flex: 1, height: 32, justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: '#4E9BF2' },
  thumb: { position: 'absolute', top: 5, width: 22, height: 22, borderRadius: 11, backgroundColor: '#F3E2B4', borderWidth: 2, borderColor: '#8C6A2C' },
  input: { width: 58, height: 32, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', backgroundColor: 'rgba(0,0,0,0.35)',
    color: '#FFFFFF', textAlign: 'center', fontFamily: 'Nunito_800ExtraBold', fontSize: 14, padding: 0 },
});
