/**
 * ListRow — uniform row for multipliers, advisors, income sources, etc.
 *
 * Usage:
 *   <ListRow icon="📈" label="Economic Cycle" value="×1.45" state="active" />
 *   <ListRow icon="👔" label="Advisors"       value="×1.00" state="inactive" sub="0 hired — Hire one" />
 *   <ListRow icon="🔬" label="Research"       value="×1.00" state="locked"   sub="Complete 3 research" />
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet, ViewStyle } from 'react-native';
import {
  surface, border, brand, semantic, text, type, radius, space,
} from '../../theme/tokens';

type State = 'active' | 'inactive' | 'locked';

interface ListRowProps {
  icon?: string;
  label: string;
  value: string;
  sub?: string;
  state?: State;
  onPress?: () => void;
  style?: ViewStyle;
  valueColor?: string;
}

export function ListRow({ icon, label, value, sub, state = 'active', onPress, style, valueColor }: ListRowProps) {
  const isActive   = state === 'active';
  const isInactive = state === 'inactive';
  const isLocked   = state === 'locked';

  const labelColor = isLocked ? text.tertiary : isInactive ? text.secondary : text.primary;
  const valColor   = valueColor ?? (isActive ? brand[300] : text.tertiary);

  const content = (
    <View style={[styles.row, !isActive && styles.rowDim, style]}>
      {icon ? (
        <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
          <Text style={[styles.icon, !isActive && { opacity: 0.4 }]}>{icon}</Text>
        </View>
      ) : null}
      <View style={styles.info}>
        <Text style={[styles.label, { color: labelColor }]}>{label}</Text>
        {sub && (
          <Text style={[styles.sub, isInactive && { color: brand[300] }]}>
            {sub}
          </Text>
        )}
      </View>
      <Text style={[styles.value, { color: valColor }, { fontVariant: ['tabular-nums'] }]}>
        {value}
      </Text>
    </View>
  );

  if (onPress) {
    return <Pressable onPress={onPress}>{content}</Pressable>;
  }
  return content;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2] + 2,
    paddingHorizontal: space[4],
    borderBottomWidth: 1,
    borderBottomColor: border.subtle,
  },
  rowDim: {
    opacity: 0.6,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: surface.bg3,
    borderWidth: 1,
    borderColor: border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: brand.tint,
    borderColor: brand[500] + '40',
  },
  icon: { fontSize: 18 },
  info: { flex: 1, gap: 2 },
  label: { fontSize: type.body, fontWeight: type.w600 },
  sub: { fontSize: type.caption, fontWeight: type.w500, color: text.tertiary },
  value: { fontSize: type.body, fontWeight: type.w700 },
});
