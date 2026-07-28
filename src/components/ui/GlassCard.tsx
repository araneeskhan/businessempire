import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';

interface Props {
  children: React.ReactNode;
  style?: ViewStyle;
  intensity?: number;
  glowColor?: string;
  glowStrength?: number;
  gradient?: [string, string] | 'none';
  borderColor?: string;
  radius?: number;
  padding?: number;
}

export function GlassCard({
  children,
  style,
  borderColor = '#E2E8F0',
  radius = 12,
  padding = 0,
}: Props) {
  return (
    <View
      style={[
        styles.container,
        { borderRadius: radius, borderColor, padding },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderBottomWidth: 4,
    borderBottomColor: '#CBD5E1',
    overflow: 'hidden',
  },
});
