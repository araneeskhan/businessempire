import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { analystCandidates } from '../store/analystSelector';
import { ledgerSnapshot } from '../store/ledgerSelector';
import { useGameStore } from '../store/gameStore';
import { forecastPurchase } from '../data/strategy';
import type { Candidate } from '../data/analyst';
import { ADVISOR_CATALOG } from '../data/advisors';
import { requestFocus } from '../lib/navFocus';
import type { NotifFocus, NotifTab } from '../data/notifications';
import { useScreenNow } from '../context/ClockContext';
import { fmt } from '../theme/tokens';
import { Btn3D, Panel, Tabs3D, BodyBold, Caption, Label, Value, ValueSm } from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


const HORIZONS = [
  { key: 'short', label: '5 min', seconds: 300 },
  { key: 'medium', label: '30 min', seconds: 1800 },
  { key: 'long', label: '2 hours', seconds: 7200 },
] as const;
const CONDITIONS = [
  { key: 'downturn', label: 'Downturn', factor: 0.7 },
  { key: 'stable', label: 'Stable', factor: 1 },
  { key: 'growth', label: 'Growth', factor: 1.3 },
] as const;
const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'property', label: 'Property' },
  { key: 'transport', label: 'Transport' },
  { key: 'hq', label: 'HQ' },
];

function duration(seconds: number): string {
  if (!Number.isFinite(seconds)) return 'Unavailable';
  if (seconds < 60) return `${Math.ceil(seconds)} sec`;
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} hours`;
}

export function StrategyPlanner() {
  const navigation = useNavigation<any>();
  const sampleAt = useScreenNow(15_000);
  const [horizonKey, setHorizonKey] = useState<string>('medium');
  const [conditionKey, setConditionKey] = useState<string>('stable');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');

  const { candidates, ledger } = useMemo(() => {
    const state = useGameStore.getState();
    const snapshot = ledgerSnapshot(state);
    const available = analystCandidates(state)
      .filter(c => c.gain > 0 && Number.isFinite(c.cost) && c.cost > 0)
      .sort((a, b) => {
        const aWait = Math.max(0, a.cost - snapshot.cash) / Math.max(1, snapshot.operatingIncomePerSec);
        const bWait = Math.max(0, b.cost - snapshot.cash) / Math.max(1, snapshot.operatingIncomePerSec);
        return aWait + a.cost / a.gain + (a.activationDelaySec ?? 0)
          - (bWait + b.cost / b.gain + (b.activationDelaySec ?? 0));
      });
    return { candidates: available, ledger: snapshot };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- This sampling key refreshes a getState() snapshot without subscribing the whole screen to every tick.
  }, [sampleAt]);

  const visibleCandidates = candidates.filter(c => filter === 'all'
    || (filter === 'property' && ['property', 'upgrade', 'manager'].includes(c.category))
    || (filter === 'transport' && ['fleet', 'fleetUpgrade'].includes(c.category))
    || (filter === 'hq' && ['advisor', 'globalUpgrade'].includes(c.category))).slice(0, 12);
  const selected: Candidate | undefined = visibleCandidates.find(c => c.id === selectedId) ?? visibleCandidates[0];
  const advisorSalary = selected?.category === 'advisor'
    ? (ADVISOR_CATALOG.find(a => `advisor:${a.id}` === selected.id)?.monthlySalary ?? 0) / 60
    : 0;
  const horizon = HORIZONS.find(h => h.key === horizonKey) ?? HORIZONS[1];
  const condition = CONDITIONS.find(c => c.key === conditionKey) ?? CONDITIONS[1];
  const forecast = selected && forecastPurchase({
    cash: ledger.cash,
    operatingIncomePerSec: ledger.operatingIncomePerSec,
    recurringCostsPerSec: ledger.advisorSalaryPerSec + ledger.crewSalaryPerSec,
    purchaseCost: selected.cost,
    incomeGainPerSec: selected.gain,
    fixedIncomeDeltaPerSec: -advisorSalary,
    activationDelaySeconds: selected.activationDelaySec,
    horizonSeconds: horizon.seconds,
    demandFactor: condition.factor,
  });

  const openPurchase = () => {
    if (!selected) return;
    const isProperty = ['property', 'upgrade', 'manager'].includes(selected.category);
    const isTransport = ['fleet', 'fleetUpgrade'].includes(selected.category);
    const tab: NotifTab = isProperty || isTransport ? 'Empire' : 'HQ';
    const focus: NotifFocus = isProperty ? 'properties' : isTransport ? 'transport'
      : selected.category === 'advisor' ? 'advisors' : 'upgrades';
    requestFocus({ tab, focus });
    navigation.navigate(tab);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.section}>
        <Label localize>Market outlook</Label>
        <Tabs3D tabs={CONDITIONS.map(c => ({ key: c.key, label: c.label }))}
          active={conditionKey} onChange={setConditionKey} material="teal" />
      </View>
      <View style={styles.section}>
        <Label localize>Forecast period</Label>
        <Tabs3D tabs={HORIZONS.map(h => ({ key: h.key, label: h.label }))}
          active={horizonKey} onChange={setHorizonKey} material="teal" />
      </View>

      {selected && forecast && (
        <Panel padding={16} elevation="md">
          <Label localize>Selected decision</Label>
          <Value localize size={18} numberOfLines={2}>{selected.label}</Value>
          <Caption localize size={11}>{selected.where}</Caption>
          {(selected.activationDelaySec ?? 0) > 0 && <Caption localize size={11}><GameLocalizedMessage message={"Extra income starts after {{v1}} of property work."} values={{v1: (duration(selected.activationDelaySec!))}} /></Caption>}
          <View style={styles.metrics}>
            <View style={styles.metric}>
              <Label localize>Cash at end</Label>
              <ValueSm size={16} ink={forecast.projectedCash >= 0 ? 'good' : 'bad'}
                numberOfLines={1} adjustsFontSizeToFit>{fmt(forecast.projectedCash)}</ValueSm>
            </View>
            <View style={styles.metric}>
              <Label localize>Versus waiting</Label>
              <ValueSm size={16} ink={forecast.difference >= 0 ? 'good' : 'warn'}
                numberOfLines={1} adjustsFontSizeToFit>
                {forecast.difference >= 0 ? '+' : ''}{fmt(forecast.difference)}
              </ValueSm>
            </View>
          </View>
          <View style={styles.metrics}>
            <View style={styles.metric}>
              <Label localize>Time to afford</Label>
              <BodyBold localize size={13}>{duration(forecast.waitSeconds)}</BodyBold>
            </View>
            <View style={styles.metric}>
              <Label localize>Payback</Label>
              <BodyBold localize size={13}>{duration(forecast.paybackSeconds)}</BodyBold>
            </View>
          </View>
          {!forecast.purchaseWithinHorizon &&
            <Caption localize size={11}>This purchase falls beyond the selected period.</Caption>}
          {forecast.rateAfter < 0 &&
            <Caption localize size={11} ink="bad">Recurring costs exceed projected income.</Caption>}
          <Btn3D label={`Open ${selected.where}`} material="teal" size="sm" fullWidth
            style={styles.openButton} onPress={openPurchase} />
        </Panel>
      )}

      <View style={styles.section}>
        <Label localize>Next decisions</Label>
        <Tabs3D tabs={FILTERS} active={filter} onChange={setFilter}
          material="teal" scrollable />
        {visibleCandidates.map(candidate => (
          <Btn3D key={candidate.id} block size="sm" material={candidate.id === selected?.id ? 'teal' : 'slate'}
            onPress={() => setSelectedId(candidate.id)} style={styles.choice}
            accessibilityLabel={`Forecast ${candidate.label}`}>
            <View style={styles.choiceBody}>
              <View style={styles.choiceText}>
                <BodyBold localize size={13} numberOfLines={2}>{candidate.label}</BodyBold>
                <Caption localize size={10} numberOfLines={1}>{candidate.where}</Caption>
              </View>
              <View style={styles.choiceValues}>
                <ValueSm size={13} numberOfLines={1} adjustsFontSizeToFit>{fmt(candidate.cost)}</ValueSm>
                <Caption localize size={10}><GameLocalizedMessage message={"+{{v1}}/s"} values={{v1: (fmt(candidate.gain))}} /></Caption>
              </View>
            </View>
          </Btn3D>
        ))}
        {visibleCandidates.length === 0 && <Caption localize size={12}>No income investments available.</Caption>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, gap: 18 },
  section: { gap: 8 },
  metrics: { flexDirection: 'row', gap: 12, marginTop: 15 },
  metric: { flex: 1, minWidth: 0, gap: 4 },
  openButton: { marginTop: 14 },
  choice: { marginBottom: 7 },
  choiceBody: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  choiceText: { flex: 1, minWidth: 0, gap: 3 },
  choiceValues: { width: 110, alignItems: 'flex-end', gap: 3 },
});
