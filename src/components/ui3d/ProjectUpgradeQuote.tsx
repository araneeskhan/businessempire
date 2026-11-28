import { StyleSheet, View } from 'react-native';
import { Caption, Label, ValueSm, Well } from '.';
import { fmtTime } from '../../theme/tokens';
import { formatMoney } from '../../utils/formatMoney';

export function ProjectUpgradeQuote({ title, cost, duration, gain, shortage = 0 }: {
  title: string; cost: number; duration: number; gain: number; shortage?: number;
}) {
  const payback = gain > 0 ? cost / gain * 1000 : 0;
  return <Well contentStyle={styles.content}>
    <ValueSm localize size={14}>{title}</ValueSm>
    <View style={styles.row}>
      <View style={styles.metric}><Label localize size={9}>Cost</Label><ValueSm size={13}>{formatMoney(cost)}</ValueSm></View>
      <View style={styles.metric}><Label localize size={9}>Finish in</Label><ValueSm size={13}>{fmtTime(duration)}</ValueSm></View>
      <View style={styles.metric}><Label localize size={9}>Base income / sec</Label><ValueSm ink={gain > 0 ? 'good' : 'muted'} size={13}>
        {gain > 0 ? '+' : ''}{formatMoney(gain)}</ValueSm></View>
    </View>
    <View style={styles.row}>
      {payback > 0 && Number.isFinite(payback) && <View style={styles.metric}><Label localize size={9}>Base payback</Label><Caption size={12}>{fmtTime(payback)}</Caption></View>}
      {shortage > 0 && <View style={styles.metric}><Label localize size={9} ink="warn">Cash shortfall</Label><Caption size={12} ink="warn">{formatMoney(shortage)}</Caption></View>}
    </View>
  </Well>;
}
const styles = StyleSheet.create({
  content: { gap: 7, padding: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { minWidth: 68, flexGrow: 1, gap: 3 },
});
