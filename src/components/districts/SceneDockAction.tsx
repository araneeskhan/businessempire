import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Caption, IconBtn3D } from '../ui3d';

export function SceneDockAction({ label, caption = label, icon, onPress }: {
  label: string;
  caption?: string;
  icon: ReactNode;
  onPress: () => void;
}) {
  return <View pointerEvents="box-none" style={s.action}>
    <IconBtn3D size={40} material="steel" accessibilityLabel={label} icon={icon} onPress={onPress} />
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Caption localize size={10} align="center" color="#EBEBD8" numberOfLines={2}>{caption}</Caption>
    </View>
  </View>;
}

const s = StyleSheet.create({
  action: { flex: 1, minWidth: 40, gap: 3, alignItems: 'center' },
});

