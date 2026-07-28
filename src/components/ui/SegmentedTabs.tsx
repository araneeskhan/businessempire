import React from 'react';
import type { ViewStyle } from 'react-native';
import { Tabs3D } from '../ui3d';
import { Icons, type IconName } from '../../theme/icons';
import { materialForColor } from '../../theme/skin';

export interface TabItem {
  key: string;
  label: string;
  icon?: IconName;
  badge?: number;
}

interface SegmentedTabsProps {
  tabs: TabItem[];
  active: string;
  onChange: (key: string) => void;
  accentColor?: string;
  style?: ViewStyle;
  scrollable?: boolean;
}

/** SegmentedTabs — compatibility shim over <Tabs3D>. */
export function SegmentedTabs({
  tabs, active, onChange, accentColor, style, scrollable,
}: SegmentedTabsProps) {
  return (
    <Tabs3D
      tabs={tabs.map(t => {
        const Ic = t.icon ? Icons[t.icon] : null;
        return {
          key: t.key,
          label: t.label,
          badge: t.badge,
          icon: Ic ? <Ic size={14} color="#FFFFFF" /> : undefined,
        };
      })}
      active={active}
      onChange={onChange}
      material={materialForColor(accentColor, 'blue')}
      scrollable={scrollable}
      style={style}
    />
  );
}
