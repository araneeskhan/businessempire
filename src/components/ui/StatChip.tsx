import React from 'react';
import type { ViewStyle } from 'react-native';
import { Chip3D } from '../ui3d';
import { Icons, type IconName } from '../../theme/icons';
import { materialForColor } from '../../theme/skin';

interface StatChipProps {
  icon?: IconName;
  value: string;
  label: string;
  color?: string;
  style?: ViewStyle;
}

/** StatChip — compatibility shim over <Chip3D>. */
export function StatChip({ icon, value, label, color, style }: StatChipProps) {
  const Ic = icon ? Icons[icon] : null;
  return (
    <Chip3D
      icon={Ic ? <Ic size={13} color="#FFFFFF" /> : undefined}
      iconTone={materialForColor(color, 'blue')}
      value={value}
      suffix={label ? ` ${label}` : undefined}
      height={28}
      style={style}
    />
  );
}
