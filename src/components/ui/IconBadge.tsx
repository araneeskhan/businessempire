import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { fontFamily } from '../../theme/tokens';

export interface IconBadgeProps {
  count?: number;
  dotOnly?: boolean;
}

export function IconBadge({ count = 0, dotOnly = false }: IconBadgeProps) {
  if (count <= 0 && !dotOnly) return null;

  if (dotOnly) {
    return <View style={styles.dot} />;
  }

  return (
    <View style={styles.badge}>
      <Text style={styles.text}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: '#1E293B', // Dark navy border to separate it from the icon
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -8,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: '#1E293B',
  },
  text: {
    fontFamily: fontFamily.bold,
    fontSize: 10,
    color: '#FFFFFF',
    lineHeight: 12,
  },
});
