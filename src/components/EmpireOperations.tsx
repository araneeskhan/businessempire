import React, { memo, useState } from 'react';
import { View, StyleSheet, Switch, Image } from 'react-native';
import { Truck, UsersRound, BookOpen, ArrowRight } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { PROPERTY_CATALOG } from '../data/properties';
import { TENANT_SEGMENTS, STORY_CATALOG, leaseOccupancy, leaseIncomeMultiplier, operationsFee, freightTransitMs, type TenantSegment, type ActionResult } from '../data/empireOperations';
import { FINISHED_GOODS, type FinishedGoodId } from '../data/industry';
import { FLEET_CATALOG, ROUTE_CATALOG } from '../data/transportation';
import { Modal3D, Tabs3D, Panel, Value, ValueSm, Caption, Label, Btn3D, Bar3D, useInk } from './ui3d';
import { useToast } from './ui';
import { useScreenNow } from '../context/ClockContext';
import { fmt } from '../theme/tokens';

export type OperationsSection = 'leases' | 'deliveries' | 'stories' | 'record';
const remaining = (due: number, now: number) => `${Math.max(0, Math.ceil((due - now) / 1000))}s`;
function useResult() {
  const toast = useToast();
  return (result: ActionResult, title: string) => toast.show({ variant: result.ok ? 'success' : 'warning', title: result.ok ? title : 'Action unavailable', subtitle: result.ok ? undefined : result.reason });
}
export const TenantPanel = memo(function TenantPanel({ propertyId }: { propertyId: string }) {
  const owned = useGameStore(s => s.ownedProperties[propertyId]);
  const lease = useGameStore(s => s.tenantLeases[propertyId]);
  const campaign = useGameStore(s => s.leaseCampaigns[propertyId]);
  const [segment, setSegment] = useState<TenantSegment>('families');
  const [rent, setRent] = useState('1'); const [term, setTerm] = useState('60');
  const now = useScreenNow(5000); const notify = useResult();
  if (!owned?.count) return null;
  const active = lease && lease.expiresAt > now;
  const rule = TENANT_SEGMENTS.find(r => r.id === segment)!;
  const reach = campaign?.segment === segment && campaign.expiresAt > now ? campaign.reach : 0;
  const occupancy = leaseOccupancy(owned, segment, Number(rent), reach);
  const income = useGameStore.getState().incomePerSecond().toNumber();
  return <View style={styles.section}>
    <View style={styles.heading}><UsersRound size={17} color="#2EAC85" /><ValueSm size={14}>Tenant desk</ValueSm></View>
    {active ? <>
      <ValueSm>{TENANT_SEGMENTS.find(s => s.id === lease.segment)?.name} / {lease.units} units</ValueSm>
      <Caption>{Math.round(lease.occupancy * 100)}% leased occupancy / Rent x{lease.rent.toFixed(2)}</Caption>
      <Caption ink={leaseIncomeMultiplier(lease, owned, now) >= 1 ? 'good' : 'warn'}>Net lease factor x{leaseIncomeMultiplier(lease, owned, now).toFixed(2)} / {remaining(lease.expiresAt, now)} remaining</Caption>
      <Caption>Service commitment: {lease.service.replace('_', ' ')} / Condition {(owned.condition ?? 100).toFixed(0)}%</Caption>
    </> : <>
      <Tabs3D scrollable tabs={TENANT_SEGMENTS.map(s => ({ key: s.id, label: s.name }))} active={segment} onChange={k => setSegment(k as TenantSegment)} />
      <Label>Rent</Label><Tabs3D tabs={[['0.85', 'Value'], ['1', 'Market'], ['1.15', 'Premium'], ['1.3', 'Luxury']].map(([key, label]) => ({ key, label }))} active={rent} onChange={setRent} />
      <Label>Lease term</Label><Tabs3D tabs={['30', '60', '120'].map(key => ({ key, label: `${key}m` }))} active={term} onChange={setTerm} />
      <Caption>Forecast: {Math.round(occupancy * 100)}% occupancy / Rent x{rent} / Minimum condition {rule.quality}%</Caption>
      <Caption>Required care: {rule.service.replace('_', ' ')} / Administration {fmt(operationsFee(income, 15))}</Caption>
      <Btn3D label="Sign lease" size="sm" material="teal" disabled={(owned.condition ?? 100) < rule.quality} onPress={() => notify(useGameStore.getState().signTenantLease(propertyId, segment, Number(rent), Number(term)), 'Lease signed')} />
      <Btn3D label="Launch audience campaign" sublabel={`${fmt(operationsFee(income, 20))} / 10 minutes`} size="sm" material="blue" disabled={(campaign?.expiresAt ?? 0) > now} onPress={() => notify(useGameStore.getState().advertiseTenants(propertyId, segment), 'Audience campaign started')} />
    </>}
    {campaign && campaign.expiresAt > now && <Caption ink="good">{TENANT_SEGMENTS.find(s => s.id === campaign.segment)?.name} campaign / Reach {Math.round(campaign.reach * 100)}% / {remaining(campaign.expiresAt, now)}</Caption>}
  </View>;
});

export function DeliveryDesk() {
  const jobs = useGameStore(s => s.deliveryJobs), stock = useGameStore(s => s.warehouseStock);
  const fleets = useGameStore(s => s.ownedFleets), reputation = useGameStore(s => s.deliveryReputation);
  const fuel = useGameStore(s => s.fuelReserve), money = useGameStore(s => s.money);
  const routes = useGameStore(s => s.activeRoutes), seized = useGameStore(s => s.seizedFleets);
  const transitDiscount = useGameStore(s => s.getMegaProjectBuffs().fleetTransitDiscountPct ?? 0);
  const [good, setGood] = useState<FinishedGoodId>('steel'), [fleet, setFleet] = useState('');
  const [quantity, setQuantity] = useState('5'), [insured, setInsured] = useState(true);
  const now = useScreenNow(5000), notify = useResult(), ink = useInk();
  const options = FLEET_CATALOG.filter(f => fleets[f.id]?.count && !seized.includes(f.id));
  const selected = options.some(f => f.id === fleet) ? fleet : options[0]?.id ?? '';
  const goods = Object.values(FINISHED_GOODS).filter(g => (stock[g.id] ?? 0) > 0);
  const selectedGood = goods.some(g => g.id === good) ? good : goods[0]?.id ?? good;
  const qty = Number(quantity), value = FINISHED_GOODS[selectedGood].baseExportValue * qty;
  const vehicle = options.find(f => f.id === selected), fee = Math.ceil(value * (insured ? 0.12 : 0.03)), fuelNeeded = 50 + qty * 2;
  const connected = routes.some(id => { const route = ROUTE_CATALOG.find(r => r.id === id); return route && (route.fleetCategory === vehicle?.category || route.fleetCategory === 'all'); });
  const available = jobs.length < 3 && !jobs.some(job => job.fleet === selected);
  return <View style={styles.section}>
    <View style={styles.heading}><Truck size={18} color="#2EAC85" /><ValueSm>Dispatch desk</ValueSm></View>
    <Caption>{jobs.length}/3 dispatch slots / Reliability {reputation.toFixed(0)}%</Caption>
    {jobs.map(job => <Panel key={job.id} padding={12}>
      <ValueSm>{FINISHED_GOODS[job.good as FinishedGoodId]?.name ?? job.good} / {job.qty} units</ValueSm>
      <Caption>{FLEET_CATALOG.find(f => f.id === job.fleet)?.name} / {remaining(job.dueAt, now)}</Caption>
      <Bar3D value={Math.min(1, Math.max(0, (now - job.startedAt) / (job.dueAt - job.startedAt)))} height={5} material="teal" />
      <Caption>{fmt(job.payout)} on delivery / {job.insured ? 'Insured' : 'Uninsured'}</Caption>
      {job.phase === 'disrupted' && <>
        <Caption ink="warn">Route disruption / Decision closes in {remaining(job.decisionEndsAt, now)}</Caption>
        <Btn3D label={`Reroute / ${fmt(Math.ceil(job.payout * 0.08))}`} size="sm" material="gold" onPress={() => notify(useGameStore.getState().resolveDelivery(job.id, 'reroute'), 'Route secured')} />
        <Btn3D label="Wait / +45s" size="sm" material="steel" onPress={() => notify(useGameStore.getState().resolveDelivery(job.id, 'wait'), 'Delivery rescheduled')} />
      </>}
    </Panel>)}
    {!goods.length || !options.length ? <Caption>Stock finished goods and acquire a fleet to open freight contracts.</Caption> : <>
      <Label>Cargo</Label><Tabs3D scrollable tabs={goods.map(g => ({ key: g.id, label: `${g.name} (${stock[g.id]})` }))} active={selectedGood} onChange={k => setGood(k as FinishedGoodId)} />
      <Label>Assigned fleet</Label><Tabs3D scrollable tabs={options.map(f => ({ key: f.id, label: f.name }))} active={selected} onChange={setFleet} />
      <Label>Quantity</Label><Tabs3D tabs={['1', '5', '20', '50', '100'].map(key => ({ key, label: key }))} active={quantity} onChange={setQuantity} />
      <View style={styles.heading}><Caption style={styles.flex}>Cargo insurance</Caption><Switch value={insured} onValueChange={setInsured} accessibilityLabel="Insure shipment" trackColor={{ false: ink.muted, true: '#2EAC85' }} /></View>
      <Caption>Freight fees {fmt(fee)} / Fuel {fuelNeeded} of {Math.floor(fuel)} / Delivery {fmt(Math.floor(value * 1.35))}</Caption>
      <Caption>Transit {freightTransitMs(vehicle?.category, transitDiscount) / 1000}s / Disruption risk {Math.round(35 - reputation * 0.2)}%</Caption>
      {(!connected || !available) && <Caption ink="warn">{!connected ? 'Activate a matching fleet route before dispatch.' : 'The fleet or dispatch desk is already committed.'}</Caption>}
      <Btn3D label="Dispatch shipment" icon={<Truck size={15} color="#FFFFFF" />} material="teal" size="sm" disabled={!selected || !connected || !available || fuel < fuelNeeded || money.lt(fee) || (stock[selectedGood] ?? 0) < qty} onPress={() => notify(useGameStore.getState().dispatchDelivery(selectedGood, qty, selected, insured), 'Shipment dispatched')} />
    </>}
  </View>;
}
export function StoryDesk() {
  const arc = useGameStore(s => s.storyArc), now = useScreenNow(5000), notify = useResult();
  if (!arc) return <View style={styles.section}><BookOpen size={22} color="#2EAC85" /><ValueSm>No open negotiations</ValueSm><Caption>Current deliveries, leases and legal exposure determine the next chapter.</Caption></View>;
  const story = STORY_CATALOG[arc.kind];
  const scene = PROPERTY_CATALOG.find(p => p.id === (arc.kind === 'tenant' ? 'apartment' : arc.kind === 'supplier' || arc.kind === 'smuggling' ? 'airport' : 'office'));
  return <View style={styles.section}><Label>Chapter {arc.stage + 1} / 2</Label><Value size={18}>{story.name}</Value>
    {scene?.image && <Image source={scene.image} resizeMode="contain" style={{ width: '100%', height: 110 }} />}
    <Caption>{story.chapters[arc.stage]}</Caption><Caption ink="warn">{remaining(arc.dueAt, now)} remaining</Caption>
    {arc.choice && <Caption>Previous stance: {arc.choice === 'transparent' ? 'Transparent' : 'Hard-line'}</Caption>}
    {(['transparent', 'pressure'] as const).map((choice, i) => <Btn3D key={choice} label={arc.stage === 0 ? story.options[i] : i === 0 ? 'Sign the cooperative agreement' : 'Maintain the hard-line response'}
      sublabel={`${fmt(Math.ceil(arc.quote * (i === 0 ? 1 : 0.4)))} / ${i === 0 ? 'Build trust' : 'Lower cost, higher tension'}`} material={i === 0 ? 'teal' : 'gold'} fullWidth
      onPress={() => notify(useGameStore.getState().chooseStory(arc.id, choice), arc.stage === 0 ? 'Response filed' : 'Negotiation concluded')} />)}
  </View>;
}
export function OperationsRecord() {
  const career = useGameStore(s => s.operationsCareer), deliveries = useGameStore(s => s.deliveryResults), stories = useGameStore(s => s.storyHistory);
  return <View style={styles.section}><ValueSm>{career.leases} leases / {career.deliveries} deliveries / {career.stories} agreements</ValueSm>
    <Caption>{career.failedDeliveries} deliveries with uninsured cargo losses</Caption>
    {[...deliveries, ...stories].sort((a, b) => b.at - a.at).slice(0, 30).map(r => <Panel key={r.id} padding={12}><ValueSm ink={r.success ? 'good' : 'warn'}>{r.title}</ValueSm><Caption>{r.detail}</Caption><Caption>{new Date(r.at).toLocaleString()} / {fmt(r.amount)}</Caption></Panel>)}
  </View>;
}
export function OperationsModal({ onClose, initialSection = 'leases' }: { onClose: () => void; initialSection?: OperationsSection }) {
  const [tab, setTab] = useState<OperationsSection>(initialSection), owned = useGameStore(s => s.ownedProperties);
  const [propertyId, setPropertyId] = useState('');
  const properties = PROPERTY_CATALOG.filter(p => owned[p.id]?.count);
  const selectedProperty = properties.find(p => p.id === propertyId) ?? properties[0];
  return <Modal3D visible title="Empire Operations" onClose={onClose} scrollable maxWidth={560}>
    <Tabs3D tabs={[{ key: 'leases', label: 'Tenants' }, { key: 'deliveries', label: 'Freight' }, { key: 'stories', label: 'Stories' }, { key: 'record', label: 'Record' }]} active={tab} onChange={k => setTab(k as OperationsSection)} />
    {tab === 'leases' ? selectedProperty ? <>
      <Tabs3D scrollable tabs={properties.map(p => ({ key: p.id, label: p.name }))} active={selectedProperty.id} onChange={setPropertyId} />
      <View style={styles.heading}>{selectedProperty.image && <Image source={selectedProperty.image} resizeMode="contain" style={{ width: 76, height: 76 }} />}
        <View style={styles.flex}><Value size={16}>{selectedProperty.name}</Value><Caption>{owned[selectedProperty.id].count} acquired units / {Math.round(owned[selectedProperty.id].condition ?? 100)}% condition</Caption></View></View>
      <TenantPanel key={selectedProperty.id} propertyId={selectedProperty.id} />
    </> : null : tab === 'deliveries' ? <DeliveryDesk /> : tab === 'stories' ? <StoryDesk /> : <OperationsRecord />}
    {tab === 'leases' && !Object.values(owned).some(p => p.count) && <Caption>No acquired properties yet.</Caption>}
  </Modal3D>;
}
export function OperationsBrief({ section = 'stories' }: { section?: OperationsSection }) {
  const [open, setOpen] = useState<OperationsSection | null>(null), jobs = useGameStore(s => s.deliveryJobs), arc = useGameStore(s => s.storyArc);
  const disrupted = jobs.filter(job => job.phase === 'disrupted');
  return <><View style={styles.section}><View style={styles.heading}><ValueSm style={styles.flex}>Empire operations</ValueSm><Caption ink={disrupted.length ? 'bad' : arc ? 'warn' : 'good'}>{jobs.length} shipments{arc ? ' / Decision pending' : ''}</Caption></View>
    {disrupted.length > 0 && <Btn3D label={`Resolve ${disrupted.length} freight disruption${disrupted.length > 1 ? 's' : ''}`} material="red" size="sm" onPress={() => setOpen('deliveries')} />}
    {arc && <Btn3D label={STORY_CATALOG[arc.kind].name} sublabel={`Chapter ${arc.stage + 1} awaiting your response`} material="gold" size="sm" onPress={() => setOpen('stories')} />}
    <Btn3D label="Open operations" icon={<ArrowRight size={15} color="#FFFFFF" />} material="teal" size="sm" onPress={() => setOpen(section)} /></View>
    {open && <OperationsModal onClose={() => setOpen(null)} initialSection={open} />}</>;
}
const styles = StyleSheet.create({ section: { gap: 10, paddingVertical: 12 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, flex: { flex: 1 } });
