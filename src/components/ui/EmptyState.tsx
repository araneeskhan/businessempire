import React from 'react';
import { View, ActivityIndicator, StyleSheet, type ViewStyle } from 'react-native';
import { Slot3D, Btn3D, Title, Caption,useInk } from '../ui3d';
import { Icons, type IconName } from '../../theme/icons';
import { materialForColor } from '../../theme/skin';

type EmptyVariant = 'empty' | 'loading' | 'error';

interface EmptyStateProps {
  variant?: EmptyVariant;
  icon?: IconName;
  title: string;
  caption?: string;
  action?: { label: string; onPress: () => void };
  iconColor?: string;
  style?: ViewStyle;
}

/** Empty states sit on the district canvas instead of adding an empty panel. */
export function EmptyState({
  variant = 'empty', icon, title, caption, action, iconColor, style,
}: EmptyStateProps) {
  const Ic = Icons[icon ?? (variant === 'error' ? 'warning' : 'box')];
  const ink=useInk();
  const material = variant === 'error' ? 'red' : materialForColor(iconColor, 'blue');

  return (
      <View style={[s.box,style]} accessibilityLiveRegion={variant==='error'?'polite':undefined}>
        {variant === 'loading'
          ? <ActivityIndicator size="large" color={ink.soft} />
          : <Slot3D size={52} material={material} icon={<Ic size={24} color="#FFFFFF" />} />}

        <Title localize align="center" size={18}>{title}</Title>
        {!!caption && <Caption localize align="center">{caption}</Caption>}

        {action && (
          <Btn3D label={action.label} material="blue" size="md" onPress={action.onPress} style={s.cta} />
        )}
      </View>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 10, paddingVertical: 28,paddingHorizontal:20 },
  cta: { marginTop: 6 },
});
