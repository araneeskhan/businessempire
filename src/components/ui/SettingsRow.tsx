/**
 * SettingsRow — single row in a settings list.
 *
 * Right slot accepts one of four shapes:
 *   switch   → <Switch /> (controlled, fires onToggle)
 *   value    → read-only text (version string, email, etc.)
 *   chevron  → ChevronRight icon (navigation rows)
 *   none     → no right slot (label-only info rows)
 *
 * Always use inside <SettingsSection> for consistent group styling.
 *
 * Usage:
 *   <SettingsRow
 *     label="Haptics"
 *     subtitle="Vibrate on button press"
 *     rightSlot={{ type: 'switch', value: hapticsOn, onToggle: setHapticsOn }}
 *   />
 */
import React from 'react';
import { translateLabel, useLanguage } from '../../i18n';
import { View, Switch, StyleSheet, Pressable, type ViewStyle } from 'react-native';
import { haptics } from '../../theme/haptics';
import { Icons, type IconName } from '../../theme/icons';
import { Slot3D, Body, Caption, ValueSm, materialForColor } from '../ui3d';
import { useInk, useSurface } from '../ui3d/SurfaceContext';

// ─── types ────────────────────────────────────────────────────────────────────

type RightSlotSwitch  = { type: 'switch';  value: boolean; onToggle: (v: boolean) => void };
type RightSlotValue   = { type: 'value';   text: string };
type RightSlotChevron = { type: 'chevron' };
type RightSlotNone    = { type: 'none' };
type RightSlot = RightSlotSwitch | RightSlotValue | RightSlotChevron | RightSlotNone;

export interface SettingsRowProps {
  label:       string;
  subtitle?:   string;
  labelColor?: string;
  /** Disabled rows are visually dimmed and non-interactive. */
  disabled?:   boolean;
  rightSlot?:  RightSlot;
  /** Only relevant when rightSlot is 'chevron' or 'none' — row becomes pressable. */
  onPress?:    () => void;
  style?:      ViewStyle;
  /** Set true on the first row of a section to suppress the top separator. */
  isFirst?:    boolean;
  /** Optional icon shown in a medallion on the left. */
  icon?:       IconName;
  /** Tint for the medallion — mapped to the nearest material. */
  iconColor?:  string;
}

const SWITCH_TRACK_TRUE  = '#347A61';
const SWITCH_TRACK_FALSE = 'rgba(0,0,0,0.35)';

export function SettingsRow({
  label, subtitle, labelColor, disabled,
  rightSlot, onPress, style, isFirst, icon, iconColor,
}: SettingsRowProps) {
  const language = useLanguage();
  const ink=useInk(),surface=useSurface();

  const isPressable = !!onPress;

  function handlePress() {
    if (disabled) return;
    haptics.tap();
    onPress?.();
  }

  function handleToggle(v: boolean) {
    if (disabled) return;
    if (rightSlot?.type === 'switch') {
      haptics.tap();
      rightSlot.onToggle(v);
    }
  }

  const Ic = icon ? Icons[icon] : null;

  const inner = (
    <View style={[s.row, !isFirst && [s.separator,{borderTopColor:surface.tone==='light'?'rgba(52,76,44,0.12)':'rgba(229,241,219,0.12)'}], disabled && s.dimmed, style]}>
      {Ic && (
        <Slot3D
          size={36}
          material={materialForColor(iconColor, 'blue')}
          icon={<Ic size={17} color="#FFFFFF" />}
        />
      )}

      <View style={s.labelCol}>
        <Body localize size={15} color={labelColor} numberOfLines={2}>{label}</Body>
        {!!subtitle && <Caption localize size={12}>{subtitle}</Caption>}
      </View>

      {rightSlot?.type === 'switch' && (
        <Switch
          accessibilityLabel={translateLabel(label)}
          value={rightSlot.value}
          onValueChange={handleToggle}
          disabled={disabled}
          trackColor={{ false: SWITCH_TRACK_FALSE, true: SWITCH_TRACK_TRUE }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={SWITCH_TRACK_FALSE}
        />
      )}
      {rightSlot?.type === 'value' && (
        <View style={s.valueColumn}><ValueSm size={13} ink="soft" align={language.rtl ? 'left' : 'right'} numberOfLines={2}>
          {rightSlot.text}
        </ValueSm></View>
      )}
      {rightSlot?.type === 'chevron' && (
        <View style={language.rtl ? { transform: [{ scaleX: -1 }] } : undefined}><Icons.chevronRight size={20} color={ink.muted} /></View>
      )}
    </View>
  );

  if (isPressable) {
    return (
      <Pressable
        onPress={handlePress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={translateLabel(label)}
        accessibilityHint={subtitle ? translateLabel(subtitle) : undefined}
        accessibilityState={{ disabled: !!disabled }}
        style={({ pressed }) => (pressed ? s.pressed : undefined)}
      >
        {inner}
      </Pressable>
    );
  }

  return inner;
}

// ─── styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 58,
    gap: 12,
  },
  separator: {
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  dimmed:  { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  valueColumn: { maxWidth: '42%', minWidth: 0, flexShrink: 1 },
  labelCol: { flex: 1, minWidth: 0, gap: 2 },
});
