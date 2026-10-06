import React, { memo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { FLEET_CATALOG } from '../data/transportation';
import { fleetUpgradeLabel, fleetUpgradeStage, type FleetUpgradeJob } from '../data/fleetWork';
import { fmt, fmtTime } from '../theme/tokens';
import { Bar3D, Caption, Label, ValueSm, Well, useInk } from './ui3d';

export const FleetWorkProgress = memo(function FleetWorkProgress({ fleetId }: { fleetId: string }) {
  const job = useGameStore(s => s.fleetUpgradeJobs[fleetId]);
  if (!job) return null;
  return <Well style={styles.well} contentStyle={styles.content}><Progress job={job} /></Well>;
});

function Progress({ job }: { job: FleetUpgradeJob }) {
  const now = useScreenNow();
  const ink = useInk();
  const fleet = FLEET_CATALOG.find(entry => entry.id === job.fleetId);
  if (!fleet) return null;
  const duration = Math.max(1, job.completesAt - job.startedAt);
  const remaining = Math.max(0, Math.min(duration, job.completesAt - now));
  const progress = Math.max(0, Math.min(1, (now - job.startedAt) / duration));
  return <View accessibilityRole="progressbar" accessibilityLabel={`${fleet.name} upgrade: ${Math.ceil(remaining / 1000)} seconds remaining`}
    accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
    <View style={styles.row}>
      <ActivityIndicator size="small" color={ink.primary} />
      <View style={styles.details}>
        <Label size={10}>FLEET WORKSHOP</Label>
        <ValueSm size={12} numberOfLines={2}>{remaining > 0 ? fleetUpgradeStage(fleet.category, progress) : 'Finalising refit...'}</ValueSm>
      </View>
      <View style={styles.timer}>
        <ValueSm size={15} ink="money" numberOfLines={1} adjustsFontSizeToFit>{fmtTime(remaining)}</ValueSm>
      </View>
    </View>
    <Bar3D value={progress} material="gold" height={10} animate={false} style={styles.bar} />
    <View style={styles.footer}>
      <Caption size={10} style={styles.details}>{fleetUpgradeLabel(job)}</Caption>
      <Caption size={10}>{fmt(job.cost)} paid</Caption>
    </View>
    <Caption size={10} style={styles.note}>Current income continues. Extra yield pending sign-off.</Caption>
  </View>;
}

export const FleetWorkshopResult = memo(function FleetWorkshopResult() {
  const report = useGameStore(s => s.fleetUpgradeReports[0]);
  if (!report) return null;
  const fleet = FLEET_CATALOG.find(entry => entry.id === report.fleetId);
  return <Well contentStyle={styles.result}>
    <View style={styles.details}>
      <Label size={10}>LATEST WORKSHOP HANDOVER</Label>
      <ValueSm size={13} ink="good">{fleet?.name ?? 'Fleet'}: {fleetUpgradeLabel(report)}</ValueSm>
      <Caption size={11}>Upgrade active</Caption>
    </View>
  </Well>;
});

const styles = StyleSheet.create({
  well: { marginTop: 10 },
  content: { padding: 10, minHeight: 120 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  details: { flex: 1, minWidth: 0, gap: 3 },
  timer: { width: 64, alignItems: 'flex-end' },
  bar: { marginTop: 10, marginBottom: 8 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  note: { marginTop: 6 },
  result: { flexDirection: 'row', padding: 12 },
});
