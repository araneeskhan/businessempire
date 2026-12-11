import React, { memo, useState } from 'react';
import { View, StyleSheet, Switch, Image } from 'react-native';
import { Truck, UsersRound, BookOpen, ArrowRight } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { PROPERTY_CATALOG } from '../data/properties';
import { TENANT_SEGMENTS, STORY_CATALOG, storyChapter, leaseIncomeMultiplier, operationsFee, freightTransitMs, type TenantSegment, type ActionResult } from '../data/empireOperations';
import { engagementFleetBusy, newRelationship, STORY_CONTACTS } from '../data/empireEngagement';
import { quoteTenantLease } from '../data/tenantLeasing';
import { specializationsForTier, propertySpecialization, leaseOperatingCostRate, type PropertySpecializationId } from '../data/propertySpecializations';
import { districtForProperty } from '../data/livingDistricts';
import { PropertyDecisions, SupplyContractBoard, EngagementRecord } from './EngagementPanels';
import { IncomeDrivers } from './IncomeDrivers';
import { getPropertyBaseNetPerSecond } from '../data/properties';
import { FINISHED_GOODS, type FinishedGoodId } from '../data/industry';
import { FLEET_CATALOG, ROUTE_CATALOG } from '../data/transportation';
import { Modal3D, Tabs3D, Panel, Value, ValueSm, Caption, Label, Btn3D, Bar3D, useInk } from './ui3d';
import { useToast } from './ui';
import { useScreenNow } from '../context/ClockContext';
import { fmt } from '../theme/tokens';
import { t, useLanguage } from '../i18n';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";
import { toNumberSafe } from '../lib/num';



export type OperationsSection = 'leases' | 'deliveries' | 'stories' | 'record';
const remaining = (due: number, now: number) => `${Math.max(0, Math.ceil((due - now) / 1000))}s`;
function useResult() {
  const toast = useToast();
  return (result: ActionResult, title: string) => toast.show({ variant: result.ok ? 'success' : 'warning', title: result.ok ? title : 'Action unavailable', subtitle: result.ok ? undefined : result.reason, dismissAfter: 1500 });
}
export const TenantPanel = memo(function TenantPanel({ propertyId }: { propertyId: string }) {
  const owned = useGameStore(s => s.ownedProperties[propertyId]);
  const lease = useGameStore(s => s.tenantLeases[propertyId]);
  const campaign = useGameStore(s => s.leaseCampaigns[propertyId]);
  const fitout = useGameStore(s => s.propertyFitouts[propertyId]);
  const research = useGameStore(s => s.venueResearch.housing);
  const money = useGameStore(s => s.money);
  const districtId = districtForProperty(propertyId);
  const district = useGameStore(s => districtId ? s.livingDistricts[districtId] : undefined);
  const working = useGameStore(s => !!s.propertyRefurbishments[propertyId] || !!s.propertyUpgrades[propertyId]
    || !!s.pendingPropertyPurchases[propertyId] || s.fitoutJobs.some(j => j.propertyId === propertyId));
  const [specialization, setSpecialization] = useState<PropertySpecializationId>('standard');
  const [segment, setSegment] = useState<TenantSegment>('families');
  const [rent, setRent] = useState('1'); const [term, setTerm] = useState('60');
  const now = useScreenNow(5000); const notify = useResult();
  if (!owned?.count) return null;
  const active = lease && lease.expiresAt > now;
  const def = PROPERTY_CATALOG.find(p => p.id === propertyId);
  if (!def) return null;
  const models = specializationsForTier(def.tier);
  const model = models.find(m => m.id === specialization) ?? models[0];
  const selectedSegment = model.segments.includes(segment) ? segment : model.segments[0];
  const selectedRent = Math.max(model.rent[0], Math.min(model.rent[1], Number(rent)));
  const chooseModel = (id: string) => {
    const next = models.find(m => m.id === id);
    if (!next) return;
    setSpecialization(next.id);
    setSegment(next.segments.includes(segment) ? segment : next.segments[0]);
    setRent(String(Math.max(next.rent[0], Math.min(next.rent[1], Number(rent)))));
  };
  const reach = campaign?.segment === selectedSegment && campaign.expiresAt > now ? campaign.reach : 0;
  const state = useGameStore.getState(), previous = state.leaseCampaigns[propertyId];
  const nextReach = previous?.segment === selectedSegment && now - previous.startedAt < 30 * 60_000 ? Math.max(0.25, previous.reach * 0.6) : 1;
  const income = toNumberSafe(state.incomePerSecond());
  const terms = { propertyId, property: owned, segment: selectedSegment, specialization: model.id, rent: selectedRent,
    minutes: Number(term), reach, fitout, housingResearch: research, district, income, now };
  const quote = quoteTenantLease(terms), promotedQuote = quoteTenantLease({ ...terms, reach: nextReach });
  const occupancy = quote?.lease.occupancy ?? 0, promoted = promotedQuote?.lease.occupancy ?? 0;
  const base = getPropertyBaseNetPerSecond(def, owned, state.enterprises.includes(propertyId));
  const factor = leaseIncomeMultiplier(quote?.lease, owned, now);
  const incremental = Math.max(0, base * (leaseIncomeMultiplier(promotedQuote?.lease, owned, now) - factor) * Number(term) * 60);
  const blocked = working ? 'Finish property work before signing' : !quote ? 'Choose valid lease terms' : quote.reason
    ?? (money.lt(quote.fee) ? 'Not enough cash for lease administration' : null);
  return <View style={styles.section}>
    <View style={styles.heading}><UsersRound size={17} color="#2EAC85" /><ValueSm localize size={14}>Tenant desk</ValueSm></View>
    {active ? <>
      <Label>{propertySpecialization(lease.specialization)?.name ?? 'Flexible leasing'}</Label>
      <ValueSm localize><GameLocalizedMessage2 message={"{{v1}} / {{v2}} units"} values={{v1: (TENANT_SEGMENTS.find(s => s.id === lease.segment)?.name), v2: (lease.units)}} translateValues={["v1"]} /></ValueSm>
      <Caption localize><GameLocalizedMessage message={"{{v1}}% leased occupancy / Rent x{{v2}}"} values={{v1: (Math.round(lease.occupancy * 100)), v2: (lease.rent.toFixed(2))}} /></Caption>
      <Caption localize ink={leaseIncomeMultiplier(lease, owned, now) >= 1 ? 'good' : 'warn'}><GameLocalizedMessage message={"Net lease factor x{{v1}} / {{v2}} remaining"} values={{v1: (leaseIncomeMultiplier(lease, owned, now).toFixed(2)), v2: (remaining(lease.expiresAt, now))}} /></Caption>
      <Caption localize><GameLocalizedMessage message={"Service commitment: {{v1}} / Condition {{v2}}%"} values={{v1: (lease.service.replace('_', ' ')), v2: ((owned.condition ?? 100).toFixed(0))}} /></Caption>
      <Caption localize><GameLocalizedMessage message={"Operating service charge: {{v1}}% of leased income / Included in net factor"} values={{v1: (Math.round(leaseOperatingCostRate(lease) * 100))}} /></Caption>
    </> : <>
      <Label localize>Operating model</Label>
      <Tabs3D scrollable tabs={models.map(m => ({ key: m.id, label: m.name }))} active={model.id} onChange={chooseModel} />
      <Caption localize>{model.detail}</Caption>
      <Label localize>Tenants</Label>
      <Tabs3D scrollable tabs={TENANT_SEGMENTS.filter(s => model.segments.includes(s.id)).map(s => ({ key: s.id, label: s.name }))} active={selectedSegment} onChange={k => setSegment(k as TenantSegment)} />
      <Label localize>Rent</Label><Tabs3D tabs={[['0.85', 'Value'], ['1', 'Market'], ['1.15', 'Premium'], ['1.3', 'Luxury']]
        .filter(([key]) => Number(key) >= model.rent[0] && Number(key) <= model.rent[1]).map(([key, label]) => ({ key, label }))} active={String(selectedRent)} onChange={setRent} />
      <Label localize>Lease term</Label><Tabs3D tabs={['30', '60', '120'].map(key => ({ key, label: `${key}m` }))} active={term} onChange={setTerm} />
      <View style={styles.heading}><ValueSm localize ink="good"><GameLocalizedMessage message={"{{v1}}% occupied"} values={{v1: (Math.round(occupancy * 100))}} /></ValueSm><Caption localize><GameLocalizedMessage message={"Rent x{{v1}}"} values={{v1: (selectedRent.toFixed(2))}} /></Caption></View>
      <Caption localize ink={factor >= 1 ? 'good' : 'warn'}><GameLocalizedMessage message={"Net lease factor x{{v1}} / {{v2}}% operating service charge included"} values={{v1: (factor.toFixed(2)), v2: (Math.round(model.operatingCostRate * 100))}} /></Caption>
      <Caption localize><GameLocalizedMessage2 message={"Minimum condition {{v1}}% / Required care: {{v2}}"} values={{v1: (quote?.minimumCondition ?? model.condition), v2: (quote?.lease.service.replace('_', ' '))}} /></Caption>
      <Caption localize size={10}>Signed occupancy and service charges stay fixed. Condition and care still affect income; missing the care commitment reduces lease yield by 14%.</Caption>
      {blocked && <Caption localize ink="warn">{blocked}</Caption>}
      <Btn3D label="Sign lease" sublabel={`${fmt(quote?.fee ?? 0)} administration / ${owned.count} units`} size="sm" material="teal" disabled={!!blocked}
        onPress={() => notify(useGameStore.getState().signTenantLease(propertyId, selectedSegment, selectedRent, Number(term), model.id), 'Lease signed')} />
      <Caption localize><GameLocalizedMessage message={"Audience campaign: {{v1}}% to {{v2}}% forecast occupancy. Estimated additional base rent {{v3}} over {{v4}}m versus {{v5}} campaign cost."} values={{v1: (Math.round(occupancy * 100)), v2: (Math.round(promoted * 100)), v3: (fmt(incremental)), v4: (term), v5: (fmt(operationsFee(income, 20)))}} /></Caption>
      <Caption localize size={10}>Estimate assumes current condition and care. District changes, taxes and global bonuses are excluded.</Caption>
      <Btn3D label="Launch audience campaign" sublabel={`${fmt(operationsFee(income, 20))} / 10 minutes`} size="sm" material="blue" disabled={(campaign?.expiresAt ?? 0) > now || money.lt(operationsFee(income, 20))} onPress={() => notify(useGameStore.getState().advertiseTenants(propertyId, selectedSegment), 'Audience campaign started')} />
    </>}
    {campaign && campaign.expiresAt > now && <Caption localize ink="good"><GameLocalizedMessage2 message={"{{v1}} campaign / Reach {{v2}}% / {{v3}}"} values={{v1: (TENANT_SEGMENTS.find(s => s.id === campaign.segment)?.name), v2: (Math.round(campaign.reach * 100)), v3: (remaining(campaign.expiresAt, now))}} translateValues={["v1"]} /></Caption>}
    <PropertyDecisions propertyId={propertyId} segment={active ? lease.segment : selectedSegment} />
  </View>;
});

export function DeliveryDesk() {
  const jobs = useGameStore(s => s.deliveryJobs), stock = useGameStore(s => s.warehouseStock);
  const fleets = useGameStore(s => s.ownedFleets), reputation = useGameStore(s => s.deliveryReputation);
  const fuel = useGameStore(s => s.fuelReserve), money = useGameStore(s => s.money);
  const fuelResearch = useGameStore(s => s.venueResearch.efficiency);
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
  const vehicle = options.find(f => f.id === selected), fee = Math.ceil(value * (insured ? 0.12 : 0.03)), fuelNeeded = Math.ceil((50 + qty * 2) * (1 - fuelResearch * 0.05));
  const connected = routes.some(id => { const route = ROUTE_CATALOG.find(r => r.id === id); return route && (route.fleetCategory === vehicle?.category || route.fleetCategory === 'all'); });
  const available = jobs.length < 3 && !engagementFleetBusy(useGameStore.getState(), selected) && !useGameStore.getState().fleetUpgradeJobs[selected];
  return <View style={styles.section}>
    <View style={styles.heading}><Truck size={18} color="#2EAC85" /><ValueSm localize>Dispatch desk</ValueSm></View>
    <Caption localize><GameLocalizedMessage message={"{{v1}}/3 dispatch slots / Reliability {{v2}}%"} values={{v1: (jobs.length), v2: (reputation.toFixed(0))}} /></Caption>
    {jobs.map(job => <Panel key={job.id} padding={12}>
      <ValueSm localize><GameLocalizedMessage message={"{{v1}} / {{v2}} units"} values={{v1: (FINISHED_GOODS[job.good as FinishedGoodId]?.name ?? job.good), v2: (job.qty)}} /></ValueSm>
      <Caption>{FLEET_CATALOG.find(f => f.id === job.fleet)?.name} / {remaining(job.dueAt, now)}</Caption>
      <Bar3D value={Math.min(1, Math.max(0, (now - job.startedAt) / (job.dueAt - job.startedAt)))} height={5} material="teal" />
      <Caption localize><GameLocalizedMessage message={"{{v1}} on delivery / {{v2}}"} values={{v1: (fmt(job.payout)), v2: (job.insured ? 'Insured' : 'Uninsured')}} translateValues={["v2"]} /></Caption>
      {job.contract && <Caption localize><GameLocalizedMessage message={"{{v1}} / Deadline {{v2}}"} values={{v1: (job.contract.title), v2: (remaining(job.contract.deadline, now))}} /></Caption>}
      {job.contract && now < job.startedAt + 15_000 && <Btn3D label="Cancel dispatch" size="sm" material="steel" sublabel="Return goods / Fees and fuel remain spent"
        onPress={() => notify(useGameStore.getState().cancelSupplyDelivery(job.id), 'Order cancelled')} />}
      {job.phase === 'disrupted' && <>
        <Caption localize ink="warn"><GameLocalizedMessage message={"Route disruption / Decision closes in {{v1}}"} values={{v1: (remaining(job.decisionEndsAt, now))}} /></Caption>
        <Btn3D label={`Reroute / ${fmt(Math.ceil(job.payout * 0.08))}`} size="sm" material="gold" onPress={() => notify(useGameStore.getState().resolveDelivery(job.id, 'reroute'), 'Route secured')} />
        <Btn3D label="Wait / +45s" size="sm" material="steel" onPress={() => notify(useGameStore.getState().resolveDelivery(job.id, 'wait'), 'Delivery rescheduled')} />
      </>}
    </Panel>)}
    {!goods.length || !options.length ? <Caption localize>Stock finished goods and acquire a fleet to open freight contracts.</Caption> : <>
      <Label localize>Cargo</Label><Tabs3D scrollable tabs={goods.map(g => ({ key: g.id, label: `${g.name} (${stock[g.id]})` }))} active={selectedGood} onChange={k => setGood(k as FinishedGoodId)} />
      <Label localize>Assigned fleet</Label><Tabs3D scrollable tabs={options.map(f => ({ key: f.id, label: f.name }))} active={selected} onChange={setFleet} />
      <Label localize>Quantity</Label><Tabs3D tabs={['1', '5', '20', '50', '100'].map(key => ({ key, label: key }))} active={quantity} onChange={setQuantity} />
      <View style={styles.heading}><Caption localize style={styles.flex}>Cargo insurance</Caption><Switch value={insured} onValueChange={setInsured} accessibilityLabel="Insure shipment" trackColor={{ false: ink.muted, true: '#2EAC85' }} /></View>
      <Caption localize><GameLocalizedMessage message={"Freight fees {{v1}} / Fuel {{v2}} of {{v3}} / Delivery {{v4}}"} values={{v1: (fmt(fee)), v2: (fuelNeeded), v3: (Math.floor(fuel)), v4: (fmt(Math.floor(value * 1.35)))}} /></Caption>
      <Caption localize><GameLocalizedMessage message={"Transit {{v1}}s / Disruption risk {{v2}}%"} values={{v1: (freightTransitMs(vehicle?.category, transitDiscount) / 1000), v2: (Math.round(35 - reputation * 0.2))}} /></Caption>
      {(!connected || !available) && <Caption localize ink="warn">{!connected ? 'Activate a matching fleet route before dispatch.' : 'The fleet or dispatch desk is already committed.'}</Caption>}
      <Btn3D label="Dispatch shipment" icon={<Truck size={15} color="#FFFFFF" />} material="teal" size="sm" disabled={!selected || !connected || !available || fuel < fuelNeeded || money.lt(fee) || (stock[selectedGood] ?? 0) < qty} onPress={() => notify(useGameStore.getState().dispatchDelivery(selectedGood, qty, selected, insured), 'Shipment dispatched')} />
    </>}
    <SupplyContractBoard />
  </View>;
}
export function StoryDesk() {
  const arc = useGameStore(s => s.storyArc), now = useScreenNow(5000), notify = useResult();
  const relationships = useGameStore(s => s.storyRelationships), money = useGameStore(s => s.money);
  if (!arc) return <View style={styles.section}><BookOpen size={22} color="#2EAC85" /><ValueSm localize>No open negotiations</ValueSm><Caption localize>Current deliveries, leases and legal exposure determine the next chapter.</Caption></View>;
  const story = STORY_CATALOG[arc.kind];
  const chapter = storyChapter(arc), contact = relationships[arc.kind] ?? newRelationship();
  const scene = PROPERTY_CATALOG.find(p => p.id === (arc.kind === 'tenant' ? 'apartment' : arc.kind === 'supplier' || arc.kind === 'smuggling' ? 'airport' : 'office'));
  return <View style={styles.section}><Label localize><GameLocalizedMessage message={"Chapter {{v1}} / 4"} values={{v1: (arc.stage + 1)}} /></Label><Value localize size={18}>{story.name}</Value>
    <Bar3D value={arc.stage / 4} material="teal" height={7} />
    <Caption localize><GameLocalizedMessage message={"{{v1}} / Trust {{v2}}%"} values={{v1: (STORY_CONTACTS[arc.kind]), v2: (contact.trust)}} /></Caption>
    {!!contact.memory[0] && <Caption localize size={11}>{contact.memory[0]}</Caption>}
    {scene?.image && <Image source={scene.image} resizeMode="contain" style={{ width: '100%', height: 110 }} />}
    <Caption localize>{chapter.text}</Caption><Caption localize ink="warn"><GameLocalizedMessage message={"{{v1}} remaining"} values={{v1: (remaining(arc.dueAt, now))}} /></Caption>
    {arc.choice && <Caption localize><GameLocalizedMessage message={"Previous stance: {{v1}}"} values={{v1: (arc.choice === 'transparent' ? 'Transparent' : 'Hard-line')}} translateValues={["v1"]} /></Caption>}
    <Caption localize size={11}><GameLocalizedMessage message={"{{v1}} cooperative decisions / Total spent {{v2}}"} values={{v1: ((arc.choices ?? []).filter(c => c === 'transparent').length), v2: (fmt(arc.spent ?? 0))}} /></Caption>
    {(['transparent', 'pressure'] as const).map((choice, i) => <Btn3D key={choice} label={chapter.options[i]}
      sublabel={`${fmt(Math.ceil(arc.quote * (i === 0 ? 1 : 0.4)))} / ${i === 0 ? 'Build trust' : 'Lower cost, higher tension'}`} material={i === 0 ? 'teal' : 'gold'} fullWidth
      disabled={money.lt(Math.ceil(arc.quote * (i === 0 ? 1 : 0.4)))} onPress={() => notify(useGameStore.getState().chooseStory(arc.id, choice), arc.stage < 3 ? 'Response filed' : 'Negotiation concluded')} />)}
  </View>;
}
export function OperationsRecord() {
  const career = useGameStore(s => s.operationsCareer), deliveries = useGameStore(s => s.deliveryResults), stories = useGameStore(s => s.storyHistory);
  const engagement = useGameStore(s => s.engagementReports);
  return <View style={styles.section}><ValueSm localize><GameLocalizedMessage message={"{{v1}} leases / {{v2}} deliveries / {{v3}} agreements"} values={{v1: (career.leases), v2: (career.deliveries), v3: (career.stories)}} /></ValueSm>
    <Caption localize><GameLocalizedMessage message={"{{v1}} deliveries with uninsured cargo losses"} values={{v1: (career.failedDeliveries)}} /></Caption>
    <EngagementRecord />
    {[...deliveries, ...stories, ...engagement].sort((a, b) => b.at - a.at).slice(0, 30).map(r => <Panel key={r.id} padding={12}><ValueSm localize ink={r.success ? 'good' : 'warn'}>{r.title}</ValueSm><Caption localize>{r.detail}</Caption><Caption>{new Date(r.at).toLocaleString()} / {fmt(r.amount)}</Caption></Panel>)}
  </View>;
}
export function OperationsModal({ onClose, initialSection = 'leases', initialPropertyId = '' }: {
  onClose: () => void; initialSection?: OperationsSection; initialPropertyId?: string;
}) {
  const [tab, setTab] = useState<OperationsSection>(initialSection), owned = useGameStore(s => s.ownedProperties);
  const [propertyId, setPropertyId] = useState(initialPropertyId);
  const properties = PROPERTY_CATALOG.filter(p => owned[p.id]?.count);
  const selectedProperty = properties.find(p => p.id === propertyId) ?? properties[0];
  return <Modal3D visible title="Empire Operations" onClose={onClose} scrollable maxWidth={560}>
    <Tabs3D tabs={[{ key: 'leases', label: 'Tenants' }, { key: 'deliveries', label: 'Freight' }, { key: 'stories', label: 'Stories' }, { key: 'record', label: 'Record' }]} active={tab} onChange={k => setTab(k as OperationsSection)} />
    {tab === 'leases' ? selectedProperty ? <>
      <Tabs3D scrollable tabs={properties.map(p => ({ key: p.id, label: p.name }))} active={selectedProperty.id} onChange={setPropertyId} />
      <View style={styles.heading}>{selectedProperty.image && <Image source={selectedProperty.image} resizeMode="contain" style={{ width: 76, height: 76 }} />}
        <View style={styles.flex}><Value localize size={16}>{selectedProperty.name}</Value><Caption localize><GameLocalizedMessage message={"{{v1}} acquired units / {{v2}}% condition"} values={{v1: (owned[selectedProperty.id].count), v2: (Math.round(owned[selectedProperty.id].condition ?? 100))}} /></Caption></View></View>
      <TenantPanel key={selectedProperty.id} propertyId={selectedProperty.id} />
    </> : null : tab === 'deliveries' ? <DeliveryDesk /> : tab === 'stories' ? <StoryDesk /> : <OperationsRecord />}
    {tab === 'leases' && !Object.values(owned).some(p => p.count) && <Caption localize>No acquired properties yet.</Caption>}
  </Modal3D>;
}
export function OperationsBrief({ section = 'stories' }: { section?: OperationsSection }) {
  useLanguage();
  const [open, setOpen] = useState<OperationsSection | null>(null), jobs = useGameStore(s => s.deliveryJobs), arc = useGameStore(s => s.storyArc);
  const leases = useGameStore(s => s.tenantLeases), bookings = useGameStore(s => s.venueBookings), updates = useGameStore(s => s.engagementReports);
  const now = useScreenNow(5000);
  const tenantDecisions = Object.values(leases).filter(l => l.expiresAt > now && (!l.renewed && l.expiresAt - now <= 600_000 || !l.requestResolved && now >= l.signedAt + 300_000)).length;
  const disrupted = jobs.filter(job => job.phase === 'disrupted');
  return <><View style={styles.section}><View style={styles.heading}><ValueSm localize style={styles.flex}>Empire operations</ValueSm><Caption ink={disrupted.length ? 'bad' : arc ? 'warn' : 'good'}>{t('{{count}} shipments', { count: jobs.length })}{arc ? ' / ' + t('Decision pending') : ''}</Caption></View>
    {disrupted.length > 0 && <Btn3D label={`Resolve ${disrupted.length} freight disruption${disrupted.length > 1 ? 's' : ''}`} material="red" size="sm" onPress={() => setOpen('deliveries')} />}
    {arc && <Btn3D label={STORY_CATALOG[arc.kind].name} sublabel={`Chapter ${arc.stage + 1} awaiting your response`} material="gold" size="sm" onPress={() => setOpen('stories')} />}
    {tenantDecisions > 0 && <Btn3D label={`Tenant decisions / ${tenantDecisions}`} sublabel="Service requests and lease renewals" material="blue" size="sm" onPress={() => setOpen('leases')} />}
    {!!bookings.length && <Caption localize><GameLocalizedMessage message="Venue activities: {{count}} / Next completion: {{time}}" values={{count: bookings.length, time: remaining(Math.min(...bookings.map(b => b.dueAt)), now)}} /></Caption>}
    {!!updates[0] && now - updates[0].at < 900_000 && <Btn3D label="Activity results" sublabel={updates[0].title} material="steel" size="sm" onPress={() => setOpen('record')} />}
    <IncomeDrivers />
    <Btn3D label="Open operations" icon={<ArrowRight size={15} color="#FFFFFF" />} material="teal" size="sm" onPress={() => setOpen(section)} /></View>
    {open && <OperationsModal onClose={() => setOpen(null)} initialSection={open} />}</>;
}
const styles = StyleSheet.create({ section: { gap: 10, paddingVertical: 12 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, flex: { flex: 1 } });
