import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Building2, FlaskConical, Truck } from 'lucide-react-native';
import { Btn3D } from '../ui3d';
import type { DashboardDestination } from '../../store/dashboardSelector';

export const DashboardQuickActions = memo(function DashboardQuickActions({ onOpen }: {
  onOpen: (destination: DashboardDestination) => void;
}) {
  return <View style={s.row}>
    <Btn3D label="Properties" accessibilityLabel="Browse properties" size="sm" material="blue" style={s.action} contentStyle={s.content}
      icon={<Building2 size={16} color="#FFFFFF" />}
      onPress={() => onOpen({ kind: 'screen', tab: 'Empire', focus: 'properties' })} />
    <Btn3D label="Transport" accessibilityLabel="Manage transport" size="sm" material="teal" style={s.action} contentStyle={s.content}
      icon={<Truck size={16} color="#FFFFFF" />}
      onPress={() => onOpen({ kind: 'screen', tab: 'Empire', focus: 'transport' })} />
    <Btn3D label="Research" accessibilityLabel="Open research" size="sm" material="gold" style={s.action} contentStyle={s.content}
      icon={<FlaskConical size={16} color="#FFFFFF" />}
      onPress={() => onOpen({ kind: 'screen', tab: 'HQ', focus: 'research' })} />
  </View>;
});

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexGrow: 1, flexBasis: 104, minWidth: 104 },
  content: { paddingHorizontal: 8, gap: 5 },
});
