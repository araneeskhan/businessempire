/**
 * Crime · Legal — the two halves of the Underworld tab (data/mainTabs.ts).
 * Shown in the header of both district maps so Legal, which no longer has a tab
 * of its own, is one tap from wherever the Underworld opens. Each half keeps its
 * own HQ gate; a locked half explains itself instead of doing nothing.
 */
import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { T3D } from '../ui3d';
import { useGameStore } from '../../store/gameStore';
import { featureUnlockLevel, isFeatureUnlocked, type HQFeature } from '../../data/empireHQ';
import { haptics } from '../../theme/haptics';
import { showToastImperative } from '../../lib/toastDispatch';
import { t } from '../../i18n';
import { useSkinThemeName } from '../../theme/skinTheme';

const HALVES: readonly { route: 'Crime' | 'Legal'; label: string; feature: HQFeature }[] = [
  { route: 'Crime', label: 'Crime', feature: 'crime' },
  { route: 'Legal', label: 'Legal', feature: 'legal' },
];

export const UnderworldSwitch = memo(function UnderworldSwitch({ current, ink, accent }: {
  current: 'Crime' | 'Legal'; ink?: string; accent: string;
}) {
  const navigation = useNavigation<any>();
  const themeName = useSkinThemeName();
  const inkColor = ink ?? (themeName === 'dark' ? '#F3EBD6' : '#24372E');
  const hqLevel = useGameStore(s => s.hqLevel);
  const legacy = useGameStore(s => s.hqLegacyAccess);
  return <View style={[s.track, { borderColor: `${accent}66` }]} accessibilityRole="tablist" testID="underworld-switch">
    {HALVES.map(half => {
      const selected = half.route === current;
      const locked = !isFeatureUnlocked(hqLevel, half.feature, legacy);
      return <Pressable key={half.route} accessibilityRole="tab" accessibilityState={{ selected, disabled: locked }}
        accessibilityLabel={locked ? `${t(half.label)}, ${t('Locked')}` : t(half.label)} testID={`underworld-${half.route}`}
        onPress={() => {
          if (selected) return;
          haptics.tap();
          if (locked) { showToastImperative({ variant: 'info', title: t(half.label), subtitle: t('Upgrade your HQ to level {{v1}} to open this', { v1: featureUnlockLevel(half.feature) }) }); return; }
          navigation.navigate(half.route);
        }}
        style={[s.segment, selected && { backgroundColor: accent }]}>
        <T3D localize variant="buttonSm" size={12} stroke={0} color={selected ? '#1F2A2C' : inkColor} numberOfLines={1}>
          {locked ? `${half.label} · HQ ${featureUnlockLevel(half.feature)}` : half.label}
        </T3D>
      </Pressable>;
    })}
  </View>;
});

const s = StyleSheet.create({
  track: { flexDirection: 'row', borderWidth: 1, borderRadius: 18, padding: 2, gap: 2, backgroundColor: 'rgba(0,0,0,0.18)' },
  segment: { minHeight: 32, paddingHorizontal: 12, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
