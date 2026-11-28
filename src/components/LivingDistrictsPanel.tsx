import React, { memo, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { districtIncidentCost, districtProjectCost } from '../store/slices/livingDistrictsSlice';
import {
  LIVING_DISTRICTS, DISTRICT_PROJECTS, DISTRICT_METRICS, DISTRICT_INCIDENTS,
  districtIncomeMultiplier, districtOwnedCount, newDistrictState,
  type DistrictId, type DistrictMetric,
} from '../data/livingDistricts';
import { useScreenNow } from '../context/ClockContext';
import { fmt } from '../theme/tokens';
import { useToast } from './ui';
import { ControlNetworkBrief } from './ControlNetwork';
import { Panel, Btn3D, Tabs3D, Bar3D, T3D, ValueSm, Caption, Label, Divider3D } from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


const METRIC_LABEL: Record<DistrictMetric, string> = {
  demand: 'Demand', occupancy: 'Occupancy', morale: 'Workforce morale', reputation: 'Local reputation',
};

export const LivingDistrictsPanel = memo(function LivingDistrictsPanel({ district, initiallyExpanded = false }: { district?: DistrictId; initiallyExpanded?: boolean } = {}) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [selected, setSelected] = useState<DistrictId>(district ?? 'civic_quarter');
  const [showAllProjects, setShowAllProjects] = useState(false);
  const owned = useGameStore(s => s.ownedProperties);
  const districts = useGameStore(s => s.livingDistricts);
  const reports = useGameStore(s => s.districtReports);
  const money = useGameStore(s => s.money);
  const startProject = useGameStore(s => s.startDistrictProject);
  const resolveIncident = useGameStore(s => s.resolveDistrictIncident);
  const now = useScreenNow(5_000);
  const toast = useToast();
  const available = useMemo(
    () => LIVING_DISTRICTS.filter(d => districtOwnedCount(owned, d.id) > 0),
    [owned],
  );
  if (!available.length) return null;
  const pendingRequests = available.filter(d => (districts[d.id]?.incident?.expiresAt ?? 0) > now).length;
  const active = available.find(d => d.id === selected) ?? available[0];
  const state = districts[active.id] ?? newDistrictState();
  const weakest = DISTRICT_METRICS.reduce((lowest, metric) => state[metric] < state[lowest] ? metric : lowest, DISTRICT_METRICS[0]);
  const mult = districtIncomeMultiplier(state);
  const project = state.activeProject && DISTRICT_PROJECTS.find(p => p.id === state.activeProject?.id);
  const remaining = state.activeProject ? Math.max(0, Math.ceil((state.activeProject.completesAt - now) / 1000)) : 0;
  const cooldown = Math.max(0, Math.ceil((state.nextProjectAt - now) / 1000));
  const incident = state.incident && state.incident.expiresAt > now ? state.incident : null;
  const responseCost = districtIncidentCost({ ownedProperties: owned }, active.id);

  return (
    <View style={styles.root}>
      {expanded && !district && <ControlNetworkBrief compact />}
      <Btn3D
        label={district ? active.name : `Districts · ${available.length} active`}
        sublabel={pendingRequests
          ? `${pendingRequests} local request${pendingRequests === 1 ? '' : 's'} awaiting response`
          : `${active.name}: ${METRIC_LABEL[weakest]} ${Math.round(state[weakest])}% · Yield ${Math.round(mult * 100)}%`}
        material={pendingRequests || state[weakest] < 45 ? 'red' : 'teal'}
        size="md"
        fullWidth
        onPress={() => setExpanded(value => !value)}
        accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} district operations`}
      />
      {expanded && (
        <Panel title="District operations" headerTone="teal" padding={12} style={styles.panel}>
          {!district && <Tabs3D
            tabs={available.map(d => ({ key: d.id, label: d.name.replace(' Quarter', '').replace(' Hub', '').replace(' Coast', '').replace(' Belt', '') }))}
            active={active.id}
            onChange={key => setSelected(key as DistrictId)}
            scrollable
            material="teal"
          />}
          <View style={styles.titleRow}>
            <View style={styles.flex}>
              <T3D variant="heading" size={16}>{active.name}</T3D>
              <Caption localize size={11}><GameLocalizedMessage message={"{{v1}} · {{v2}} assets"} values={{v1: (active.subtitle), v2: (districtOwnedCount(owned, active.id))}} /></Caption>
            </View>
            <View style={styles.yield}>
              <ValueSm size={15} ink={mult >= 1 ? 'good' : 'bad'}>{Math.round(mult * 100)}%</ValueSm>
              <Label localize size={9}>YIELD</Label>
            </View>
          </View>

          {DISTRICT_METRICS.map(metric => {
            const value = state[metric];
            return (
              <View key={metric} style={styles.metric}>
                <View style={styles.metricHead}>
                  <Label localize size={10}>{METRIC_LABEL[metric]}</Label>
                  <ValueSm size={12} ink={value < 45 ? 'bad' : value >= 75 ? 'good' : 'primary'}>{Math.round(value)}%</ValueSm>
                </View>
                <Bar3D value={value / 100} material={value < 45 ? 'red' : value >= 75 ? 'green' : 'blue'} height={10} animate={false} />
              </View>
            );
          })}

          <Caption localize size={11} style={styles.note}>
            Condition and care shape morale and trust. Ads lift demand; refurbishment recovers occupancy. Local conditions change with the market.
          </Caption>
          {incident && (
            <View style={styles.incident}>
              <T3D localize variant="heading" size={14}>{DISTRICT_INCIDENTS[incident.metric].title}</T3D>
              <Caption localize size={11} style={styles.note}><GameLocalizedMessage translateValues={["v1"]} message={"{{v1}} · {{v2}}m left"} values={{v1: (DISTRICT_INCIDENTS[incident.metric].detail), v2: (Math.ceil((incident.expiresAt - now) / 60_000))}} /></Caption>
              <View style={styles.incidentActions}>
                <Btn3D
                  label="Fund response"
                  sublabel={`${fmt(responseCost)} · ${METRIC_LABEL[incident.metric]} +12`}
                  material="green"
                  size="sm"
                  muted={money.lt(responseCost)}
                  fullWidth
                  onPress={() => {
                    const ok = resolveIncident(active.id, 'fund');
                    toast.show(ok ? { variant: 'success', title: 'Response funded', subtitle: `${METRIC_LABEL[incident.metric]} recovered` } : { variant: 'error', title: 'Unable to fund response' });
                  }}
                />
                <Btn3D
                  label="Triage"
                  sublabel="Free · Smaller gain, local trade-off"
                  material="blue"
                  size="sm"
                  fullWidth
                  onPress={() => {
                    const ok = resolveIncident(active.id, 'triage');
                    toast.show(ok ? { variant: 'success', title: 'District response sent' } : { variant: 'error', title: 'Request expired' });
                  }}
                />
              </View>
            </View>
          )}
          <Divider3D height={16} />
          <T3D localize variant="heading" size={14}>Interventions</T3D>
          {project && (
            <Caption localize size={11} ink="good" style={styles.note}><GameLocalizedMessage message={"{{v1}} underway · {{v2}}m remaining"} values={{v1: (project.name), v2: (Math.ceil(remaining / 60))}} /></Caption>
          )}
          {!project && cooldown > 0 && (
            <Caption localize size={11} style={styles.note}><GameLocalizedMessage message={"Operations reset in {{v1}}m"} values={{v1: (Math.ceil(cooldown / 60))}} /></Caption>
          )}
          {district && !showAllProjects && !project && <Caption localize size={11}>Recommended for your weakest local condition.</Caption>}
          {DISTRICT_PROJECTS.filter(option => !district || showAllProjects || option.metric === weakest).map(option => {
            const cost = districtProjectCost({ ownedProperties: owned }, active.id, option.id);
            const locked = !!project || cooldown > 0;
            const short = money.lt(cost);
            const projected = districtIncomeMultiplier({ ...state, [option.metric]: Math.min(100, state[option.metric] + option.boost) });
            const change = Math.max(0, (projected - mult) * 100);
            return (
              <View key={option.id} style={styles.action}>
              <Btn3D
                label={option.name}
                sublabel={`${METRIC_LABEL[option.metric]} +${option.boost} · ${fmt(cost)} · ${Math.round(option.durationMs / 60_000)}m`}
                material={option.metric === weakest ? 'green' : 'blue'}
                size="sm"
                fullWidth
                muted={locked || short}
                onPress={() => {
                  if (locked || short) {
                    toast.show({ variant: 'warning', title: locked ? 'District team occupied' : 'Insufficient cash' });
                    return;
                  }
                  const ok = startProject(active.id, option.id);
                  toast.show(ok
                    ? { variant: 'success', title: `${option.name} started`, subtitle: `${active.name} · ${Math.round(option.durationMs / 60_000)}m` }
                    : { variant: 'error', title: 'Project could not start' });
                }}
              />
              <Caption localize size={10} style={styles.actionDetail}>{option.detail}</Caption>
              <Caption localize size={10} style={styles.actionDetail}><GameLocalizedMessage message={"Estimated property income change: +{{v1}} points when complete. Conditions may change."} values={{v1: change.toFixed(1)}} /></Caption>
              </View>
            );
          })}
          {district && <Btn3D label={showAllProjects ? 'Show less' : 'More options'} material="steel" size="sm" onPress={() => setShowAllProjects(value => !value)} />}
          {reports.some(r => r.districtId === active.id) && (
            <View style={styles.reports}>
              <Divider3D height={14} />
              <T3D localize variant="heading" size={14}>Recent reports</T3D>
              {reports.filter(r => r.districtId === active.id).slice(0, 3).map(report => (
                <View key={report.id} style={styles.report}>
                  <ValueSm localize size={11}>{report.title}</ValueSm>
                  <Caption localize size={10}>{report.detail}</Caption>
                </View>
              ))}
            </View>
          )}
        </Panel>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { marginBottom: 12 },
  panel: { marginTop: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, marginBottom: 8 },
  flex: { flex: 1, minWidth: 0 },
  yield: { alignItems: 'flex-end', minWidth: 52 },
  metric: { marginTop: 9 },
  metricHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  note: { marginTop: 10 },
  action: { marginTop: 8 },
  actionDetail: { marginTop: 2 },
  reports: { marginTop: 3 },
  report: { marginTop: 8, gap: 2 },
  incident: { marginTop: 14, gap: 4 },
  incidentActions: { gap: 8, marginTop: 6 },
});
