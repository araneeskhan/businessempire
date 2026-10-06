import React, { memo } from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { purchaseStage, refurbishmentStage, propertyUpgradeStage, type PropertyPurchaseJob, type PropertyRefurbishmentJob, type PropertyUpgradeJob } from '../data/propertyWork';
import { fmt } from '../theme/tokens';
import { Well, Bar3D, Caption, Label, ValueSm, useInk } from './ui3d';

export const PropertyWorkProgress = memo(function PropertyWorkProgress({ propertyId }: { propertyId: string }) {
  const purchase = useGameStore(s => s.pendingPropertyPurchases[propertyId]);
  const repair = useGameStore(s => s.propertyRefurbishments[propertyId]);
  const upgrade = useGameStore(s => s.propertyUpgrades[propertyId]);
  const job = purchase ?? repair ?? upgrade;
  if (!job) return null;
  return <Well style={styles.well} contentStyle={styles.content}>
    <Progress job={job} purchase={!!purchase} upgrade={!!upgrade} />
  </Well>;
});

function Progress({ job, purchase, upgrade }: { job: PropertyPurchaseJob | PropertyRefurbishmentJob | PropertyUpgradeJob; purchase: boolean; upgrade: boolean }) {
  const now = useScreenNow();
  const ink = useInk();
  const seconds = Math.max(0, Math.min(Math.ceil((job.completesAt - job.startedAt) / 1000), Math.ceil((job.completesAt - now) / 1000)));
  const progress = Math.max(0, Math.min(1, (now - job.startedAt) / (job.completesAt - job.startedAt)));
  const order = purchase ? job as PropertyPurchaseJob : null;
  return <View accessibilityRole="progressbar"
    accessibilityLabel={`${purchase ? 'Property closing' : upgrade ? 'Property improvements' : 'Refurbishment'}: ${seconds} seconds remaining`}
    accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
    <View style={styles.row}>
      <ActivityIndicator size="small" color={ink.primary} />
      <View style={styles.stage}>
        <Label size={9}>{purchase ? 'PROPERTY CLOSING' : upgrade ? 'PROPERTY IMPROVEMENTS' : 'REFURBISHMENT'}</Label>
        <ValueSm size={12} numberOfLines={2}>
          {seconds === 0 ? 'Finalizing property work...' : purchase ? purchaseStage(progress) : upgrade ? propertyUpgradeStage(progress) : refurbishmentStage(progress)}
        </ValueSm>
      </View>
      <View style={styles.timer}>
        <ValueSm size={17} ink="money">{seconds}s</ValueSm>
        <Caption size={9}>remaining</Caption>
      </View>
    </View>
    <Bar3D value={progress} material={purchase ? 'blue' : upgrade ? 'gold' : 'teal'} height={10} style={styles.bar} animate={false} />
    <View style={styles.row}>
      <View style={styles.note}>
        <Caption size={10}>
          {order ? `${order.quantity} ${order.quantity === 1 ? 'unit' : 'units'} pending handover` : upgrade ? 'Upgrade applies after commissioning' : 'Condition restored after final inspection'}
        </Caption>
      </View>
      <Caption size={10}>{fmt(job.cost)} paid</Caption>
    </View>
    <Caption size={10} style={styles.hint}>
      {order ? order.firstOfType ? 'Income starts only after ownership is confirmed.' : 'Existing units keep earning. New units earn after closing.'
        : upgrade ? 'Existing income continues. Additional yield starts on completion.' : 'Current yield continues while repairs are underway.'}
    </Caption>
  </View>;
}

const styles = StyleSheet.create({
  well: { marginTop: 8, marginBottom: 8 },
  content: { padding: 10, minHeight: 112 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stage: { flex: 1, minWidth: 0, height: 48, justifyContent: 'center', gap: 3 },
  timer: { width: 58, alignItems: 'flex-end' },
  bar: { marginTop: 9, marginBottom: 8 },
  note: { flex: 1, minWidth: 0 },
  hint: { marginTop: 5 },
});
