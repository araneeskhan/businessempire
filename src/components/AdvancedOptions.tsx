import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Caption, T3D, useInk } from './ui3d';
import { t, useLanguage } from '../i18n';

export function AdvancedOptions({ children, title = 'More options', summary, initiallyOpen = false, forceOpen = false, revealKey, compact = false, icon }: {
  children: React.ReactNode; title?: string; summary?: string; initiallyOpen?: boolean; forceOpen?: boolean; revealKey?: string;
  compact?: boolean; icon?: React.ReactNode;
}) {
  useLanguage();
  const [open, setOpen] = useState(initiallyOpen);
  useEffect(() => { if (revealKey) setOpen(true); }, [revealKey]);
  const expanded = open || forceOpen;
  const ink = useInk();
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return <View style={s.root}>
    <View pointerEvents="none" style={[s.rule, { backgroundColor: ink.muted }]} />
    <Pressable accessibilityRole="button" accessibilityLabel={t(title)} accessibilityHint={summary ? t(summary) : undefined}
      accessibilityState={{ expanded, disabled: forceOpen }} disabled={forceOpen}
      onPress={() => setOpen(value => !value)} style={({ pressed }) => [s.trigger, compact && s.compact, pressed && s.pressed]}>
      {icon && <View style={s.icon} accessible={false}>{icon}</View>}
      <View style={s.copy}><T3D localize variant="heading" size={compact ? 12 : 13}>{title}</T3D>
        {!!summary && <Caption localize size={11} ink="soft">{summary}</Caption>}</View>
      {!forceOpen && <View style={s.chevron} accessible={false}><Chevron size={16} color={ink.soft} /></View>}
    </Pressable>
    {expanded && <View style={s.content}>{children}</View>}
  </View>;
}

const s = StyleSheet.create({ root: { minWidth: 0 }, rule: { height: StyleSheet.hairlineWidth, opacity: 0.2 },
  trigger: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  compact: { minHeight: 44, paddingVertical: 8 }, pressed: { opacity: 0.65 },
  icon: { width: 20, alignItems: 'center', flexShrink: 0 }, chevron: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  copy: { flex: 1, minWidth: 0, gap: 3 }, content: { gap: 12, paddingTop: 4, paddingBottom: 8 } });
