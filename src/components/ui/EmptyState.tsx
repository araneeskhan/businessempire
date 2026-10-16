import React from 'react';
import { View, ActivityIndicator, StyleSheet, type ViewStyle } from 'react-native';
import { Panel, Slot3D, Btn3D, Title, Caption } from '../ui3d';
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

/** EmptyState — compatibility shim: a centred Panel with a big slot icon. */
export function EmptyState({
  variant = 'empty', icon, title, caption, action, iconColor, style,
}: EmptyStateProps) {
  const Ic = Icons[icon ?? (variant === 'error' ? 'warning' : 'box')];
  const material = variant === 'error' ? 'red' : materialForColor(iconColor, 'blue');

  return (
    <Panel padding={22} style={style}>
      <View style={s.box}>
        {variant === 'loading'
          ? <ActivityIndicator size="large" color="#FFFFFF" />
          : <Slot3D size={64} material={material} icon={<Ic size={30} color="#FFFFFF" />} />}

        <Title localize align="center">{title}</Title>
        {!!caption && <Caption localize align="center">{caption}</Caption>}

        {action && (
          <Btn3D label={action.label} material="blue" size="md" onPress={action.onPress} style={s.cta} />
        )}
      </View>
    </Panel>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  cta: { marginTop: 6 },
});
