import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Coins, Crown, Hourglass, PackageOpen, ShieldCheck, Zap } from 'lucide-react-native';
import { ARMY_ITEMS, type ArmyItem } from '../../data/armyExpedition';
import { fieldLootDrops, type FieldLootRule } from '../../data/fieldLoot';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { Caption, T3D, ValueSm, Well } from '../ui3d';

const glyphs = {
  speed: { Icon: Hourglass, tint: '#E8D194', surface: '#514426' },
  peace: { Icon: ShieldCheck, tint: '#B3E5D0', surface: '#24564B' },
  crate: { Icon: PackageOpen, tint: '#C5E4F6', surface: '#284A61' },
  boost: { Icon: Zap, tint: '#E5D1F5', surface: '#4D3B64' },
  seal: { Icon: Crown, tint: '#F3D499', surface: '#61472B' },
};

export function FieldItemIcon({ item, size = 20 }: { item: ArmyItem; size?: number }) {
  const { Icon, tint, surface } = glyphs[ARMY_ITEMS[item].kind];
  return <View style={[styles.icon, { backgroundColor: surface, width: size + 12, height: size + 12 }]}>
    <Icon size={size} color={tint} strokeWidth={2} />
  </View>;
}

export function FieldLootPreview({ rules, source, level = 1 }: {
  rules: readonly FieldLootRule[] | undefined;
  source: FieldLootRule['source'];
  level?: number;
}) {
  const drops = fieldLootDrops(rules, source, level);
  if (!drops.length) return null;
  return <Well contentStyle={styles.loot}>
    <View style={styles.row}>
      <Coins size={17} color="#AB7935" />
      <T3D localize size={15} stroke={0}>Loot on victory</T3D>
    </View>
    {drops.map(({ id, quantity, chance }) => <View key={id} style={styles.row}>
      <FieldItemIcon item={id} size={13} />
      <Caption localize size={12} style={styles.name}>{ARMY_ITEMS[id].name}</Caption>
      <ValueSm size={12}>{quantity > 1 ? `×${quantity} · ${chance}%` : `${chance}%`}</ValueSm>
    </View>)}
    <Caption size={11}><LocalizedMessage message={source === 'raid'
      ? 'Each item rolls separately on return. One roll per rival every 24 hours.'
      : 'Each chance applies after a win. Items arrive when your troops return.'} /></Caption>
  </Well>;
}

const styles = StyleSheet.create({
  loot: { gap: 7, paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  name: { flex: 1, minWidth: 0 },
  icon: { borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});

