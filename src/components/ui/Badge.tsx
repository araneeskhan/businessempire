import React from 'react';
import type { ViewStyle } from 'react-native';
import { Badge3D } from '../ui3d';
import { materialForColor } from '../../theme/skin';

interface BadgeProps {
  count: number;
  color?: string;
  style?: ViewStyle;
  max?: number;
}

/** Badge — compatibility shim over <Badge3D>. */
export function Badge({ count, color, style, max = 99 }: BadgeProps) {
  return (
    <Badge3D
      value={count}
      max={max}
      material={materialForColor(color, 'red')}
      size={20}
      style={style}
    />
  );
}
