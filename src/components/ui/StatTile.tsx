import React from 'react';
import { View, StyleSheet, type ViewStyle } from 'react-native';
import { Well, Bar3D, T3D, Value, Label, inkOnDark } from '../ui3d';
import { Icons, type IconName } from '../../theme/icons';
import { materialForColor } from '../../theme/skin';

interface StatTileProps {
  icon?: IconName;
  value: string;
  label: string;
  color?: string;
  progress?: { value: number; max: number };
  style?: ViewStyle;
}

/** StatTile — compatibility shim: a recessed KPI cell. */
export function StatTile({ icon, value, label, color, progress, style }: StatTileProps) {
  const Ic = icon ? Icons[icon] : null;
  return (
    <Well style={style} contentStyle={s.tile}>
      {Ic && <Ic size={20} color={color ?? inkOnDark.soft} />}
      <Value size={17} color={color} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label localize size={9} align="center" numberOfLines={2}>{label}</Label>
      {progress && progress.max > 0 && (
        <Bar3D
          value={progress.value / progress.max}
          material={materialForColor(color, 'green')}
          height={14}
          style={s.bar}
        />
      )}
    </Well>
  );
}

const s = StyleSheet.create({
  tile: { alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, gap: 4 },
  bar: { alignSelf: 'stretch', marginTop: 4 },
});
