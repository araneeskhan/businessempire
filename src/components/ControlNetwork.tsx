import React, { memo, useState } from 'react';
import { View, ScrollView, StyleSheet, TextInput, Pressable, Image, useWindowDimensions } from 'react-native';
import { GameModal as Modal } from "./GameModal";
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Flag, Truck, Shield, Eye, Handshake, Plus, Minus, RotateCcw } from 'lucide-react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { requestFocus } from '../lib/navFocus';
import type { NotifTab, NotifFocus } from '../data/notifications';
import { CONTROL_SITES, CONTROL_RIVALS, CONVOY_ROUTES, CONTROL_STOCK_CAP, controlSiteActive,
  siteStockAt, siteDrainPerMinute, siteQualified, siteWorldWins, convoyRisk, networkTroops, type ConvoyRoute } from '../data/controlNetwork';
import { LIVING_DISTRICTS, districtOwnedCount, type DistrictId } from '../data/livingDistricts';
import { emptyComposition, compositionTotal, type ArmyComposition } from '../data/combat';
import { COMBAT_CLASSES, TROOP_BY_ID } from '../data/troops';
import { FLEET_CATALOG, ROUTE_CATALOG } from '../data/transportation';
import type { ActionResult } from '../data/empireOperations';
import { districtProjectCost } from '../store/slices/livingDistrictsSlice';
import { Screen3D, Header3D, Panel, Tabs3D, ValueSm, Caption, Label, Btn3D, Bar3D, IconBtn3D, Divider3D, useInk, useTone } from './ui3d';
import { useToast } from './ui';
import { fmt } from '../theme/tokens';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { t, useLanguage } from '../i18n';
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



export type ControlSection = 'territory' | 'convoys' | 'rivals' | 'reports';
const minutes = (ms: number) => `${Math.max(0, Math.ceil(ms / 60_000))}m`;
const seconds = (ms: number) => `${Math.max(0, Math.ceil(ms / 1000))}s`;
const districtName = (id: DistrictId) => LIVING_DISTRICTS.find(d => d.id === id)!.name;
function useNotice() {
  const toast = useToast();
  return (result: ActionResult, title: string) => toast.show({ variant: result.ok ? 'success' : 'warning',
    title: result.ok ? title : 'Order unavailable', subtitle: result.ok ? undefined : result.reason });
}

const TacticalMap = memo(function TacticalMap({ selected, onSelect }: { selected: DistrictId; onSelect: (id: DistrictId) => void }) {
  const sites = useGameStore(s => s.controlSites), convoys = useGameStore(s => s.controlConvoys);
  const [zoom, setZoom] = useState(1), ink = useInk(), tone = useTone(), now = useScreenNow(5000), window = useWindowDimensions();
  const mapWidth = Math.max(320, Math.min(720, window.width - 40)) * zoom;
  return <View style={styles.section}>
    <View style={styles.row}><Label localize style={styles.flex}>REGIONAL NETWORK</Label>
      <IconBtn3D size={32} material="steel" accessibilityLabel="Zoom out map" icon={<Minus size={15} color="#FFFFFF" />} onPress={() => setZoom(z => Math.max(1, z - 0.25))} />
      <IconBtn3D size={32} material="steel" accessibilityLabel="Zoom in map" icon={<Plus size={15} color="#FFFFFF" />} onPress={() => setZoom(z => Math.min(2, z + 0.25))} />
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{ width: mapWidth, height: mapWidth * 272 / 360 }}>
        <Svg width="100%" height="100%" viewBox="0 0 360 272" accessibilityElementsHidden>
          {[30, 80, 130, 180, 230].map(y => <Line key={y} x1={12} y1={y} x2={348} y2={y} stroke={ink.soft} opacity={0.08} />)}
          {[40, 95, 150, 205, 260, 315].map(x => <Line key={x} x1={x} y1={12} x2={x} y2={260} stroke={ink.soft} opacity={0.08} />)}
          {CONTROL_SITES.map(rule => <Line key={rule.districtId} x1={180} y1={136} x2={rule.x} y2={rule.y}
            stroke={sites[rule.districtId] ? ink.good : ink.muted} strokeWidth={2} strokeDasharray={sites[rule.districtId] ? '0' : '5 5'} opacity={0.55} />)}
          {convoys.map(c => {
            const rule = CONTROL_SITES.find(r => r.districtId === c.districtId)!;
            const progress = Math.max(0, Math.min(1, (now - c.startedAt) / (c.arrivesAt - c.startedAt)));
            return <Circle key={c.id} cx={180 + (rule.x - 180) * progress} cy={136 + (rule.y - 136) * progress} r={4} fill={ink.warn} />;
          })}
          <Rect x={161} y={119} width={38} height={32} rx={4} fill={ink.soft} opacity={0.12} />
          <SvgText x={180} y={141} fill={ink.primary} fontSize={12} fontWeight="700" textAnchor="middle">HQ</SvgText>
        </Svg>
        {CONTROL_SITES.map(rule => {
          const site = sites[rule.districtId], active = controlSiteActive(site, now);
          return <Pressable key={rule.districtId} accessibilityRole="button" accessibilityLabel={`Select ${districtName(rule.districtId)}`}
            accessibilityState={{ selected: selected === rule.districtId }}
            onPress={() => onSelect(rule.districtId)} style={[styles.mapNode, { left: `${rule.x / 360 * 100}%`, top: `${rule.y / 272 * 100}%` }]}>
            <View style={[styles.mapFlag, { borderColor: selected === rule.districtId ? ink.warn : ink.muted, backgroundColor: active ? ink.good : ink.soft }]}>
              <Flag size={18} color={tone === 'dark' ? '#152B22' : '#FFFFFF'} />
            </View>
            <ValueSm size={11} align="center">{districtName(rule.districtId)}</ValueSm>
            <Caption localize size={9} align="center" ink={active ? 'good' : site ? 'warn' : 'muted'}>{active ? 'Operational' : site ? 'Benefits paused' : 'Unsecured'}</Caption>
          </Pressable>;
        })}
      </View>
    </ScrollView>
  </View>;
});

function ForcePicker({ value, onChange, min = 0 }: { value: ArmyComposition; onChange: (v: ArmyComposition) => void; min?: number }) {
  const troops = useGameStore(s => s.troops), ink = useInk();
  return <View style={styles.section}>
    <View style={styles.row}><Label localize style={styles.flex}>ASSIGNED FORCE</Label><Caption localize><GameLocalizedMessage2 message={"{{v1}} selected{{v2}}"} values={{v1: (compositionTotal(value)), v2: (min ? ` / ${min} minimum` : '')}} /></Caption></View>
    <View style={styles.row}>
      <Btn3D size="sm" material="steel" label="Clear" icon={<RotateCcw size={13} color="#FFFFFF" />} onPress={() => onChange(emptyComposition())} />
      <Btn3D size="sm" material="blue" label="Infantry detachment" onPress={() => onChange({ ...emptyComposition(), infantry: Math.min(troops.infantry, Math.max(20, min)) })} />
    </View>
    {COMBAT_CLASSES.filter(id => troops[id] || value[id]).map(id => <View style={styles.forceRow} key={id}>
      <View style={styles.flex}><ValueSm localize size={12}>{TROOP_BY_ID[id].name}</ValueSm><Caption localize size={10}><GameLocalizedMessage2 message={"{{v1}} at home"} values={{v1: (troops[id])}} /></Caption></View>
      <TextInput accessibilityLabel={`Assign ${TROOP_BY_ID[id].name}`} keyboardType="number-pad" selectTextOnFocus
        value={String(value[id])} maxLength={3} style={[styles.input, { color: ink.primary, borderColor: ink.muted }]}
        onChangeText={text => { if (/^\d{0,3}$/.test(text)) onChange({ ...value, [id]: Math.min(200, Number(text || 0)) }); }} />
    </View>)}
    {!COMBAT_CLASSES.some(id => troops[id]) && <Caption localize ink="warn">No combat troops available at home.</Caption>}
  </View>;
}

function TerritoryDesk({ selected, onSelect, onNavigate }: { selected: DistrictId; onSelect: (id: DistrictId) => void; onNavigate: (tab: NotifTab, focus: NotifFocus) => void }) {
  const sites = useGameStore(s => s.controlSites), wins = useGameStore(s => s.armyCampaignWins), owned = useGameStore(s => s.ownedProperties);
  const worldWins = useGameStore(s => s.worldArmy?.wins ?? 0), worldTroops = useGameStore(s => s.worldArmy?.troops ?? 0);
  const [, setForce] = useState(emptyComposition), [confirmRelease, setConfirmRelease] = useState(false);
  const notice = useNotice(), now = useScreenNow(5000), rule = CONTROL_SITES.find(s => s.districtId === selected)!;
  const site = sites[selected], ready = siteQualified(selected, wins ?? {}, worldWins), owns = districtOwnedCount(owned, selected) > 0;
  const cost = districtProjectCost({ ownedProperties: owned }, selected, 'local_partnership');
  return <View style={styles.section}>
    <TacticalMap selected={selected} onSelect={id => { setForce(emptyComposition()); setConfirmRelease(false); onSelect(id); }} />
    <Divider3D horizontal /><ValueSm localize size={18}>{rule.name}</ValueSm><Caption localize ink="good">{rule.benefit}</Caption>
    {site ? <>
      <View style={styles.metrics}><Metric label="Local stock" value={`${Math.floor(siteStockAt(site, now))}/${CONTROL_STOCK_CAP}`} />
        <Metric label="Support" value={`${Math.round(site.support)}%`} /><Metric label="Garrison" value={site.worldBacked ? t('Your army') : String(compositionTotal(site.garrison))} /></View>
      <Caption localize ink={controlSiteActive(site, now) ? 'good' : 'warn'}>{controlSiteActive(site, now) ? 'Site operational' : 'Benefits paused: maintain supplies and at least 45% support'}</Caption>
      <Caption localize><GameLocalizedMessage2 message={"{{v1}} supplies/min / {{v2}} stocked runway"} values={{v1: (siteDrainPerMinute(site).toFixed(1)), v2: (minutes(siteStockAt(site, now) / siteDrainPerMinute(site) * 60_000))}} /></Caption>
      <View style={styles.forceSummary}>{COMBAT_CLASSES.filter(id => site.garrison[id]).map(id => <Caption key={id}>{site.garrison[id]} {TROOP_BY_ID[id].name}</Caption>)}</View>
      <Btn3D label="Fund community agreement" sublabel={`${fmt(districtProjectCost({ ownedProperties: owned }, selected, 'workforce_program'))} / 5 influence / Support +10, morale & trust +5`}
        material="teal" fullWidth disabled={site.support >= 85} onPress={() => notice(useGameStore.getState().investControlSupport(selected), 'Community agreement funded')} />
      <Btn3D label={confirmRelease ? 'Confirm and relinquish site' : site.worldBacked ? 'Relinquish site' : 'Recall garrison'} icon={<RotateCcw size={16} color="#FFFFFF" />}
        sublabel={confirmRelease ? 'Site benefits end; charter costs are not refunded' : site.worldBacked ? 'Remaining stock returns home' : 'Troops and remaining stock return home'} material={confirmRelease ? 'red' : 'steel'} fullWidth
        onPress={() => { if (!confirmRelease) setConfirmRelease(true); else { notice(useGameStore.getState().releaseControlSite(selected), 'Garrison recalled'); setConfirmRelease(false); } }} />
      {confirmRelease && <Btn3D label="Keep site" material="blue" size="sm" onPress={() => setConfirmRelease(false)} />}
    </> : <>
      <Label localize>CONTROL REQUIREMENTS</Label>
      <Caption localize ink={owns ? 'good' : 'warn'}>{owns ? 'Property foothold established' : <GameLocalizedMessage message={"Acquire a property in {{v1}}"} values={{v1: (districtName(selected))}} />}</Caption>
      <Caption localize ink={ready ? 'good' : 'warn'}>{ready ? t('World battles won: {{v1}}', { v1: worldWins }) : t('Win {{v1}} World battles ({{v2}} so far)', { v1: siteWorldWins(selected), v2: worldWins })}</Caption>
      <Caption localize ink={worldTroops >= rule.minTroops ? 'good' : 'warn'}>{t('Army size {{v1}} / {{v2}} troops', { v1: worldTroops, v2: rule.minTroops })}</Caption>
      {!owns && <Btn3D label="Property portfolio" material="teal" size="sm" onPress={() => onNavigate('Empire', 'properties')} />}
      {(!ready || worldTroops < rule.minTroops) && <Btn3D label="Open the World map" icon={<Shield size={14} color="#FFFFFF" />} material="red" size="sm" onPress={() => onNavigate('Army', 'world_map')} />}
      <Caption localize><GameLocalizedMessage2 message={"{{v1}} charter / 10 influence / 30 supplies"} values={{v1: (fmt(cost))}} /></Caption>
      <Caption localize>Your army holds the site; no troops leave it. Local supplies keep it running.</Caption>
      <Btn3D label="Secure command site" material={ready && owns && worldTroops >= rule.minTroops ? 'green' : 'dim'} fullWidth icon={<Flag size={16} color="#FFFFFF" />}
        disabled={!ready || !owns || worldTroops < rule.minTroops}
        onPress={() => { const result = useGameStore.getState().claimControlSite(selected, emptyComposition()); notice(result, 'Command site secured'); if (result.ok) setForce(emptyComposition()); }} />
    </>}
  </View>;
}
function Metric({ label, value }: { label: string; value: string }) {
  return <View style={styles.metric}><Label localize size={9}>{label}</Label><ValueSm size={17}>{value}</ValueSm></View>;
}

function ConvoyDesk({ selected, onSelect, onNavigate }: { selected: DistrictId; onSelect: (id: DistrictId) => void; onNavigate: (tab: NotifTab, focus: NotifFocus) => void }) {
  const sites = useGameStore(s => s.controlSites), rivals = useGameStore(s => s.controlRivals), jobs = useGameStore(s => s.controlConvoys);
  const fleets = useGameStore(s => s.ownedFleets), seized = useGameStore(s => s.seizedFleets), deliveries = useGameStore(s => s.deliveryJobs);
  const supplies = useGameStore(s => s.supplies), fuel = useGameStore(s => s.fuelReserve), routes = useGameStore(s => s.activeRoutes);
  const [route, setRoute] = useState<ConvoyRoute>('protected'), [cargo, setCargo] = useState('25'), [fleetId, setFleetId] = useState('');
  const [escort, setEscort] = useState(emptyComposition), now = useScreenNow(5000), notice = useNotice();
  const destinations = CONTROL_SITES.filter(rule => sites[rule.districtId]), target = destinations.find(d => d.districtId === selected) ?? destinations[0];
  const options = FLEET_CATALOG.filter(f => fleets[f.id]?.count > jobs.filter(c => c.fleetId === f.id).length
    && !seized.includes(f.id) && !deliveries.some(d => d.fleet === f.id)
    && routes.some(id => { const r = ROUTE_CATALOG.find(r => r.id === id); return r && (r.fleetCategory === 'all' || r.fleetCategory === f.category); }));
  const fleet = options.find(f => f.id === fleetId) ?? options[0], path = CONVOY_ROUTES[route];
  const kit = Math.ceil(COMBAT_CLASSES.reduce((n, id) => n + escort[id] * TROOP_BY_ID[id].upkeepSuppliesPerSec * path.seconds, 0));
  const neededFuel = path.fuel + Math.ceil(Number(cargo) * 0.2);
  const risk = target && fleet ? convoyRisk(route, rivals[target.rivalId], now, fleets[fleet.id].level) : 0;
  return <View style={styles.section}>
    <View style={styles.metrics}><Metric label="Army supplies" value={Math.floor(supplies).toLocaleString()} /><Metric label="Fuel" value={Math.floor(fuel).toLocaleString()} /><Metric label="Convoys" value={`${jobs.length}/3`} /></View>
    {jobs.map(job => {
      const vehicle = FLEET_CATALOG.find(f => f.id === job.fleetId)!;
      return <Panel key={job.id} padding={12}>
        <View style={styles.row}>{vehicle.image && <Image source={vehicle.image} style={styles.fleetImage} resizeMode="contain" />}
          <View style={styles.flex}><ValueSm>{districtName(job.districtId)}</ValueSm><Caption localize><GameLocalizedMessage2 message={"{{v1}} / {{v2}} supplies / {{v3}} escorts"} values={{v1: (vehicle.name), v2: (job.cargo), v3: (compositionTotal(job.escort))}} translateValues={["v1"]} /></Caption></View></View>
        <Bar3D value={Math.max(0, Math.min(1, (now - job.startedAt) / (job.arrivesAt - job.startedAt)))} material="teal" height={12} />
        <Caption localize><GameLocalizedMessage2 message={"{{v1}} to arrival / {{v2}}% dispatch risk"} values={{v1: (seconds(job.arrivesAt - now)), v2: (Math.round(job.risk * 100))}} /></Caption>
      </Panel>;
    })}
    <Divider3D horizontal />
    {!target ? <><Caption localize>No command sites secured yet.</Caption><Btn3D label="Review Army campaign" material="red" onPress={() => onNavigate('Army', 'campaigns')} /></> : <>
      <ValueSm localize size={17}>Dispatch supplies</ValueSm>
      <Tabs3D scrollable active={target.districtId} tabs={destinations.map(d => ({ key: d.districtId, label: districtName(d.districtId).split(' ')[0] }))} onChange={k => onSelect(k as DistrictId)} />
      {fleet ? <>
        <Tabs3D scrollable active={fleet.id} tabs={options.map(f => ({ key: f.id, label: f.name }))} onChange={setFleetId} />
        <Tabs3D active={route} tabs={Object.entries(CONVOY_ROUTES).map(([key, value]) => ({ key, label: value.label }))} onChange={k => setRoute(k as ConvoyRoute)} />
        <Tabs3D active={cargo} tabs={['10', '25', '50', '100'].map(key => ({ key, label: `${key} kit` }))} onChange={setCargo} />
        <Caption localize><GameLocalizedMessage2 message={"{{v1}}s journey / {{v2}} fuel / {{v3}} supplies including escort rations"} values={{v1: (path.seconds), v2: (neededFuel), v3: (Number(cargo) + kit)}} /></Caption>
        <Caption localize ink={risk > 0.3 ? 'warn' : 'good'}><GameLocalizedMessage2 message={"{{v1}}% interception risk / Fresh intelligence and truces reduce risk"} values={{v1: (Math.round(risk * 100))}} /></Caption>
        <ForcePicker value={escort} onChange={setEscort} />
        <Caption localize ink="warn">Escorts can suffer casualties. Unescorted or defeated convoys lose up to 35% of cargo.</Caption>
        <Btn3D label="Dispatch convoy" material="teal" fullWidth icon={<Truck size={16} color="#FFFFFF" />}
          disabled={jobs.length >= 3 || supplies < Number(cargo) + kit || fuel < neededFuel}
          onPress={() => { const result = useGameStore.getState().dispatchControlConvoy(target.districtId, fleet.id, Number(cargo), route, escort); notice(result, 'Convoy dispatched'); if (result.ok) setEscort(emptyComposition()); }} />
        <Caption localize>One vehicle leaves commercial service during transit. Cargo and fuel are consumed at dispatch.</Caption>
      </> : <><Caption localize>No unassigned fleet with a matching active route.</Caption><Btn3D label="Open transportation" icon={<Truck size={15} color="#FFFFFF" />} material="blue" onPress={() => onNavigate('Empire', 'transport')} /></>}
    </>}
  </View>;
}

function RivalDesk({ onNavigate }: { onNavigate: (tab: NotifTab, focus: NotifFocus) => void }) {
  const rivals = useGameStore(s => s.controlRivals), intel = useGameStore(s => s.controlIntel), sites = useGameStore(s => s.controlSites);
  const supplies = useGameStore(s => s.supplies), influence = useGameStore(s => s.influence);
  const canScout = useGameStore(s => (s.troops.spy ?? 0) >= 1 || (s.worldArmy?.troops ?? 0) >= 1);
  const notice = useNotice(), now = useScreenNow(5000);
  return <View style={styles.section}>
    <View style={styles.metrics}><Metric label="Army" value={canScout ? t('Ready') : t('None')} /><Metric label="Army supplies" value={String(Math.floor(supplies))} /><Metric label="Influence" value={String(Math.floor(influence))} /></View>
    {intel && <Caption localize ink="warn"><GameLocalizedMessage2 message={"Operative returns in {{v1}}"} values={{v1: (seconds(intel.returnsAt - now))}} /></Caption>}
    {!canScout && !intel && <Btn3D label="Recruit troops" material="blue" size="sm" icon={<Eye size={15} color="#FFFFFF" />} onPress={() => onNavigate('Army', 'world_training')} />}
    {CONTROL_RIVALS.map(rule => {
      const rival = rivals[rule.id], p = rival.pressure;
      const fresh = rival.intelUntil > now;
      return <Panel key={rule.id} title={rule.name} headerTone={p ? 'red' : rival.truceUntil > now ? 'teal' : 'blue'} padding={14}>
        <View style={styles.section}>
          <Caption localize>{rule.specialty}</Caption><Caption localize>{rule.agenda}</Caption>
          <View style={styles.metrics}><Metric label="Hostility" value={`${Math.round(rival.grudge)}%`} /><Metric label="Respect" value={`${Math.round(rival.respect)}%`} /></View>
          <Caption localize ink={fresh ? 'good' : 'muted'}>{fresh ? <GameLocalizedMessage message={"Fresh dossier / {{v1}} left"} values={{v1: (minutes(rival.intelUntil - now))}} /> : 'Dossier unavailable'}</Caption>
          {rival.truceUntil > now && <Caption localize ink="good"><GameLocalizedMessage2 message={"Truce active / {{v1}} left"} values={{v1: (minutes(rival.truceUntil - now))}} /></Caption>}
          {p && sites[p.districtId] && <>
            <ValueSm localize ink="warn"><GameLocalizedMessage2 message={"Pressure at {{v1}}"} values={{v1: (districtName(p.districtId))}} /></ValueSm><Caption localize><GameLocalizedMessage2 message={"{{v1}} / {{v2}} to respond"} values={{v1: (rule.warning), v2: (seconds(p.deadlineAt - now))}} /></Caption>
            <Btn3D label="Deploy local patrol" icon={<Shield size={15} color="#FFFFFF" />} material="red" size="sm" fullWidth
              disabled={siteStockAt(sites[p.districtId]!, now) < 20 || influence < 5 || p.deadlineAt <= now}
              sublabel="20 local supplies + 5 influence / Support +4 / Hostility +8, respect +10"
              onPress={() => notice(useGameStore.getState().respondControlRival(rule.id, 'patrol'), 'Patrol deployed')} />
            <Btn3D label="Negotiate truce" icon={<Handshake size={15} color="#FFFFFF" />} material="teal" size="sm" fullWidth
              disabled={influence < 15 || p.deadlineAt <= now}
              sublabel="15 influence / 15 minutes / Hostility -10, respect +3"
              onPress={() => notice(useGameStore.getState().respondControlRival(rule.id, 'negotiate'), 'Truce agreed')} />
            <Btn3D label="Concede access" material="steel" size="sm" fullWidth disabled={p.deadlineAt <= now} sublabel="Up to 15 local supplies / Support -5 / Hostility -10, respect -5"
              onPress={() => notice(useGameStore.getState().respondControlRival(rule.id, 'concede'), 'Access conceded')} />
          </>}
          <Btn3D label={fresh ? 'Dossier current' : 'Scout organization'} icon={<Eye size={15} color="#FFFFFF" />} material="gold" size="sm" fullWidth
            sublabel="5 supplies / 60 seconds / 15-minute dossier" disabled={!!intel || fresh || !canScout || supplies < 5}
            onPress={() => notice(useGameStore.getState().scoutControlRival(rule.id), 'Operative assigned')} />
          <Label localize size={10}>ORGANIZATION MEMORY</Label>
          {rival.memory.length ? rival.memory.map((m, i) => <Caption localize key={`${m}-${i}`} size={11}>{m}</Caption>) : <Caption localize size={11}>No dealings recorded.</Caption>}
        </View>
      </Panel>;
    })}
  </View>;
}

export function ControlNetworkModal({ onClose, initialSection = 'territory' }: { onClose: () => void; initialSection?: ControlSection }) {
  const [section, setSection] = useState<ControlSection>(initialSection), [district, setDistrict] = useState<DistrictId>('civic_quarter');
  const navigation = useNavigation<NavigationProp<Record<NotifTab, undefined>>>();
  const reports = useGameStore(s => s.controlReports), rivals = useGameStore(s => s.controlRivals);
  const attention = Object.values(rivals).filter(r => r.pressure).length;
  const navigate = (tab: NotifTab, focus: NotifFocus) => { onClose(); requestFocus({ tab, focus }); navigation.navigate(tab); };
  return <Modal visible animationType="slide" onRequestClose={onClose}>
    <Screen3D edges={['top', 'bottom']} style={styles.root}>
      <View style={styles.container}>
        <Header3D title="Regional Command" eyebrow="LOCAL STRATEGY" onBack={onClose} />
        <View style={styles.tabBar}><Tabs3D scrollable active={section} onChange={k => setSection(k as ControlSection)} tabs={[
          { key: 'territory', label: 'Territory', glyph: 'globe' },
          { key: 'convoys', label: 'Supply lines', glyph: 'truck' },
          { key: 'rivals', label: 'Organizations', badge: attention, glyph: 'spy' },
          { key: 'reports', label: 'Reports' },
        ]} /></View>
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {section === 'territory' && <TerritoryDesk selected={district} onSelect={setDistrict} onNavigate={navigate} />}
          {section === 'convoys' && <ConvoyDesk selected={district} onSelect={setDistrict} onNavigate={navigate} />}
          {section === 'rivals' && <RivalDesk onNavigate={navigate} />}
          {section === 'reports' && <View style={styles.section}>
            {!reports.length && <Caption localize>No regional operations recorded yet.</Caption>}
            {reports.map(r => <Panel key={r.id} padding={14}><ValueSm localize ink={r.outcome === 'warning' ? 'warn' : r.outcome === 'success' ? 'good' : 'primary'}>{r.title}</ValueSm>
              <Caption size={11}>{new Date(r.at).toLocaleString()}</Caption><Caption localize>{r.detail}</Caption></Panel>)}
          </View>}
        </ScrollView>
      </View>
    </Screen3D>
  </Modal>;
}

export const ControlNetworkBrief = memo(function ControlNetworkBrief({ initialSection = 'territory', compact = false }: { initialSection?: ControlSection; compact?: boolean }) {
  useLanguage();
  const sites = useGameStore(s => s.controlSites), convoys = useGameStore(s => s.controlConvoys), rivals = useGameStore(s => s.controlRivals);
  const [open, setOpen] = useState<ControlSection | null>(null), now = useScreenNow(5000);
  const pressure = Object.values(rivals).filter(r => r.pressure).length;
  const held = Object.values(sites).filter(Boolean).length, active = Object.values(sites).filter(s => controlSiteActive(s, now)).length;
  const reserved = compositionTotal(networkTroops(sites, convoys));
  return <>
    <View style={styles.section}>
      {!compact && <View style={styles.row}><ValueSm localize size={15} style={styles.flex}>Regional Command</ValueSm><Caption ink={pressure ? 'warn' : 'good'}><GameLocalizedMessage message="{{active}}/{{held}} operational" values={{ active, held }} /></Caption></View>}
      <Btn3D label={compact ? 'Regional Command' : pressure ? `${pressure} organization response${pressure > 1 ? 's' : ''} pending` : 'Open Regional Command'}
        icon={<Flag size={16} color="#FFFFFF" />} material={pressure ? 'red' : 'teal'} fullWidth size="sm"
        sublabel={t('{{sites}}/4 sites / {{convoys}} convoys / {{troops}} troops assigned', { sites: held, convoys: convoys.length, troops: reserved })}
        onPress={() => setOpen(pressure ? 'rivals' : initialSection)} />
    </View>
    {open && <ControlNetworkModal initialSection={open} onClose={() => setOpen(null)} />}
  </>;
});
const styles = StyleSheet.create({
  root: { flex: 1 }, container: { flex: 1, width: '100%', maxWidth: 1000, alignSelf: 'center' },
  tabBar: { paddingHorizontal: 14, paddingBottom: 8 }, body: { padding: 16, paddingBottom: 40 },
  section: { gap: 12, paddingVertical: 8 }, row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  flex: { flex: 1, minWidth: 0 }, metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, metric: { flex: 1, minWidth: 85, gap: 5 },
  forceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42 }, forceSummary: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  input: { width: 70, height: 38, borderWidth: 1, borderRadius: 4, textAlign: 'center', paddingHorizontal: 8, fontSize: 15 },
  fleetImage: { width: 64, height: 42 },
  mapNode: { position: 'absolute', width: 120, minHeight: 66, transform: [{ translateX: -60 }, { translateY: -28 }], alignItems: 'center', gap: 3 },
  mapFlag: { width: 34, height: 34, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
