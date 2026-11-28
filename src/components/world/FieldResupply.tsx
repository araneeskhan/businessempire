import { StyleSheet, View } from 'react-native';
import { Package } from 'lucide-react-native';
import { Btn3D, Caption, ValueSm, Well } from '../ui3d';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { t } from '../../i18n';
import type { WorldSnapshot } from '../../data/world';
import { FIELD_RESUPPLY, needsFieldResupply } from '../../data/worldMilitary';
import type { MilitaryAction } from './WorldWarRoom';

export function FieldResupply({ snapshot, busy, onAction }: {
  snapshot?: WorldSnapshot; busy: boolean; onAction: MilitaryAction;
}) {
  const account = snapshot?.account;
  if (!snapshot?.field_resupply || !account || !needsFieldResupply(account)) return null;
  const cost = FIELD_RESUPPLY.credits.toLocaleString();
  return <Well contentStyle={styles.body}>
    <View style={styles.row}><Package color="#AF8A50" size={17} /><ValueSm localize size={14}>Field resupply</ValueSm></View>
    <Caption size={11}><LocalizedMessage message="Upkeep is stalling production. Add {{v1}} travel supplies for {{v2}} war credits."
      values={{ v1: FIELD_RESUPPLY.supplies, v2: cost }} /></Caption>
    {account.credits < FIELD_RESUPPLY.credits && <Caption localize size={11} ink="warn">Not enough military credits</Caption>}
    <Btn3D label={t('Pay {{v1}} war credits', { v1: cost })} disabled={busy || account.credits < FIELD_RESUPPLY.credits}
      size="sm" fullWidth material="gold" onPress={() => { void onAction('field_resupply', {}, 'Supplies delivered'); }} />
  </Well>;
}
const styles = StyleSheet.create({
  body: { gap: 7, padding: 9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
