import React, { memo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { FLEET_CATALOG } from '../data/transportation';
import { fleetUpgradeLabel, fleetUpgradeStage, type FleetUpgradeJob } from '../data/fleetWork';
import { fmt, fmtTime } from '../theme/tokens';
import { Bar3D, Caption, Label, ValueSm, Well, useInk } from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { AdRescueButton } from './AdRescueButton';


export const FleetWorkProgress = memo(function FleetWorkProgress({ fleetId }: { fleetId: string }) {
  const job = useGameStore(s => s.fleetUpgradeJobs[fleetId]);
  if (!job) return null;
  return <Well style={styles.well} contentStyle={styles.content}><Progress job={job} /></Well>;
});

function Progress({ job }: { job: FleetUpgradeJob }) {
  const now = useScreenNow();
  const ink = useInk();
  const credit = useGameStore(s => s.workshopRushCreditMs);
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
        <Label localize size={10}>FLEET WORKSHOP</Label>
        <ValueSm localize size={12} numberOfLines={2}>{remaining > 0 ? fleetUpgradeStage(fleet.category, progress) : 'Finalising refit...'}</ValueSm>
      </View>
      <View style={styles.timer}>
        <ValueSm size={15} ink="money" numberOfLines={1} adjustsFontSizeToFit>{fmtTime(remaining)}</ValueSm>
      </View>
    </View>
    <Bar3D value={progress} material="gold" height={10} animate={false} style={styles.bar} />
    <View style={styles.footer}>
      <Caption localize size={10} style={styles.details}>{fleetUpgradeLabel(job)}</Caption>
      <Caption localize size={10}><GameLocalizedMessage message={"{{v1}} paid"} values={{v1: (fmt(job.cost))}} /></Caption>
    </View>
    <Caption localize size={10} style={styles.note}>Current income continues. Extra yield pending sign-off.</Caption>
    {remaining > 60_000 && !job.adRushed && credit === 0 && <AdRescueButton boost="workshopRush"
      context={{ fleetId: job.fleetId, jobId: job.id }} label="Express refit" size="sm" material="teal"
      sublabel="Save 30 seconds. Unused time carries to your next refit." />}
    {job.adRushed && <Caption localize size={10}>Express refit applied</Caption>}
    {credit > 0 && <Caption localize size={10}>Workshop credit saved for your next refit</Caption>}
  </View>;
}

export const FleetWorkshopResult = memo(function FleetWorkshopResult() {
  const report = useGameStore(s => s.fleetUpgradeReports[0]);
  const credit = useGameStore(s => s.workshopRushCreditMs);
  if (!report) return credit > 0 ? <Well contentStyle={styles.result}><Caption localize>Workshop credit saved for your next refit</Caption></Well> : null;
  const fleet = FLEET_CATALOG.find(entry => entry.id === report.fleetId);
  return <Well contentStyle={styles.result}>
    <View style={styles.details}>
      <Label localize size={10}>LATEST WORKSHOP HANDOVER</Label>
      <ValueSm size={13} ink="good">{fleet?.name ?? 'Fleet'}: {fleetUpgradeLabel(report)}</ValueSm>
      <Caption localize size={11}>Upgrade active</Caption>
      {credit > 0 && <Caption localize size={10}>Workshop credit saved for your next refit</Caption>}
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
