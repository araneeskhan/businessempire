import React from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import { Panel, Btn3D } from '../ui3d';
import { materialForColor } from '../../theme/skin';

interface CardProps {
  children: React.ReactNode;
  accent?: string;
  elevated?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
  variant?: 'cream' | 'white';
}

/**
 * Card — compatibility shim over <Panel>.
 *
 * Renders a LIGHT `paper` panel, deliberately. Screens that still use <Card>
 * put their own dark-navy <Text> inside it (they were written for the old cream
 * card); a dark steel panel would make every one of those unreadable. Light
 * cards on the dark canvas is also a legitimate look — it's the treatment the
 * reference art uses for content panels.
 *
 * As each screen migrates to ui3d it drops <Card> for <Panel tone="steel"> with
 * semantic <T3D ink="…">, and gets the dark treatment with correct contrast.
 */
export function Card({ children, accent, elevated = false, onPress, style }: CardProps) {
  if (onPress) {
    return (
      <Btn3D
        material="paper"
        size="md"
        block
        fullWidth
        onPress={onPress}
        style={style}
        contentStyle={s.pressableBody}
      >
        {children}
      </Btn3D>
    );
  }

  return (
    <Panel
      tone="paper"
      padding={14}
      elevation={elevated ? 'lg' : 'md'}
      headerTone={accent ? materialForColor(accent) : undefined}
      style={style}
    >
      {children}
    </Panel>
  );
}

const s = StyleSheet.create({
  pressableBody: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
});
