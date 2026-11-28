import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Bell, BookOpen, CalendarCheck, ChartNoAxesCombined, Compass, Crown, FileText, Gift, History, Map, Target, Trophy, Users, PackageOpen, Pickaxe } from 'lucide-react-native';
import type { HubUtilityIcon } from '../../data/hubNavigation';

export const HUB_UTILITY_ICONS = {
  history: History, report: FileText, chart: ChartNoAxesCombined, ledger: BookOpen,
  target: Target, calendar: CalendarCheck, strategy: Compass, people: Users,
  trophy: Trophy, crown: Crown, bell: Bell, gift: Gift, map: Map,
  inventory: PackageOpen, mining: Pickaxe,general:Crown,
};

/** The parent toolbar button owns input; this medallion is decorative. */
export function SceneUtilityIcon({ icon, attention = 0, testID }: { icon: HubUtilityIcon; attention?: number; testID: string }) {
  const Icon = HUB_UTILITY_ICONS[icon];
  return <View pointerEvents="none" testID={testID} style={styles.face}>
    <View style={styles.rim} /><Icon size={23} color="#F8E4B4" strokeWidth={1.8} />
    {attention > 0 && <View style={styles.alert} />}
  </View>;
}
const styles = StyleSheet.create({
  face: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#265C50', borderWidth: 1.5, borderColor: '#A6CBB2', borderBottomWidth: 4,
    shadowColor: '#112C23', shadowOpacity: .3, shadowRadius: 3, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  rim: { ...StyleSheet.absoluteFillObject, margin: 3, borderRadius: 19, borderWidth: 1, borderColor: '#EBDEAA33' },
  alert: { position: 'absolute', top: -2, right: -2, width: 10, height: 10, borderRadius: 5, backgroundColor: '#DC6952', borderWidth: 1.5, borderColor: '#FFE7B1' },
});
