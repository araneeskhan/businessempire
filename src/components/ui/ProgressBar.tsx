import React from 'react';
import type { ViewStyle } from 'react-native';
import { Bar3D } from '../ui3d';
import { materialForColor } from '../../theme/skin';

interface ProgressBarProps {
  value: number;
  max: number;
  color?: string;
  height?: number;
  gradient?: [string, string];
  style?: ViewStyle;
  label?: string;
}

/**
 * ProgressBar — compatibility shim over <Bar3D>.
 *
 * Old callers pass 4–6px heights; those are too thin to carry the recessed
 * track and glossy fill, so the height is floored at 14. Prefer <Bar3D>.
 */
export function ProgressBar({ value, max, color, height = 12, gradient, style, label }: ProgressBarProps) {
  const pct = max > 0 ? value / max : 0;
  const tint = color ?? gradient?.[1];
  return (
    <Bar3D
      value={pct}
      material={materialForColor(tint, 'green')}
      height={Math.max(14, height)}
      label={label}
      style={style}
    />
  );
}
