import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Icons, IconName } from '../../theme/icons';
import { LocalizedText } from '../../i18n/LocalizedText';

export interface DashGridProps {
  items: {
    icon: IconName;
    color: string;
    value: string;
    label: string;
  }[];
  columns?: number;
}

export function DashGrid({ items, columns = 2 }: DashGridProps) {
  const w = `${100 / columns}%` as any;
  const rowCount = Math.ceil(items.length / columns);
  
  return (
    <View style={s.dashCard}>
      <View style={s.dashRow}>
        {items.map((it, i) => {
          const isRightEdge = (i + 1) % columns === 0;
          const rowIdx = Math.floor(i / columns);
          const isBottomEdge = rowIdx === rowCount - 1;
          const IconComp = Icons[it.icon];
          return (
            <View key={i} style={[
              s.dashItem,
              { width: w },
              !isRightEdge && s.dashItemRightBorder,
              !isBottomEdge && { borderBottomWidth: 1.5, borderBottomColor: '#E2E8F0' }
            ]}>
              <View style={[s.iconWrapSmall, { backgroundColor: it.color + '18' }]}>
                {IconComp && <IconComp size={16} color={it.color} />}
              </View>
              <Text style={s.dashValue} numberOfLines={1} adjustsFontSizeToFit>{it.value}</Text>
              <LocalizedText localize style={s.dashLabel} numberOfLines={2}>{it.label}</LocalizedText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  dashCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12, borderWidth: 1.5, borderColor: '#E2E8F0',
    borderBottomWidth: 4, borderBottomColor: '#CBD5E1',
    overflow: 'hidden',
  },
  dashRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dashItem: {
    padding: 10,
    alignItems: 'center',
    gap: 4,
  },
  dashItemRightBorder: {
    borderRightWidth: 1.5,
    borderRightColor: '#E2E8F0',
  },
  iconWrapSmall: {
    width: 28, height: 28, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center',
  },
  dashValue: {
    fontFamily: 'Nunito_800ExtraBold', fontSize: 15, color: '#1E293B', fontVariant: ['tabular-nums'], marginTop: 2,
  },
  dashLabel: {
    fontFamily: 'Nunito_800ExtraBold', fontSize: 9, letterSpacing: 0.8, color: '#64748B', textTransform: 'uppercase'
  },
});
