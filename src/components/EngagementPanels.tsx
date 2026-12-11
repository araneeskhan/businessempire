import React, { memo, useState } from 'react';
import { View, StyleSheet, Switch } from 'react-native';
import { CalendarDays, Hammer, Trophy, Truck, UsersRound, FlaskConical, ClipboardList } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { Btn3D, Bar3D, Caption, Label, Panel, Tabs3D, ValueSm, useInk } from './ui3d';
import { useToast } from './ui';
import { fmt } from '../theme/tokens';
import { WORLD_VENUES, type VenueId } from '../data/worldVenues';
import { VENUE_PLANS, PROPERTY_FITOUTS, STORY_CONTACTS, venueBookingQuote, fitoutQuote, fitoutOccupancy,
  supplyOffers, productionCost, engagementFleetBusy, type VenuePricing, type VenueSupport, type PropertyFitout } from '../data/empireEngagement';
import { type ActionResult, type TenantSegment, leaseOccupancy, operationsFee, freightTransitMs, leaseRenewalCondition } from '../data/empireOperations';
import { FLEET_CATALOG, ROUTE_CATALOG } from '../data/transportation';
import { FINISHED_GOODS } from '../data/industry';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { AdvancedOptions } from './AdvancedOptions';
import { toNumberSafe } from '../lib/num';


const timeLeft = (at: number, now: number) => {
  const seconds = Math.max(0, Math.ceil((at - now) / 1000));
  return seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`;
};
function useFeedback() {
  const toast = useToast();
  return (result: ActionResult, title: string) => toast.show({ variant: result.ok ? 'success' : 'warning',
    title: result.ok ? title : 'Action unavailable', subtitle: result.ok ? undefined : result.reason, dismissAfter: 1500 });
}

export const VenueManagement = memo(function VenueManagement({ venue }: { venue: VenueId }) {
  const bookings = useGameStore(s => s.venueBookings), uses = useGameStore(s => s.venueDayUses[venue]);
  const development = useGameStore(s => s.worldVenues[venue]), districts = useGameStore(s => s.livingDistricts);
  const money = useGameStore(s => s.money), fuel = useGameStore(s => s.fuelReserve), research = useGameStore(s => s.venueResearch);
  const fleets = useGameStore(s => s.ownedFleets), routes = useGameStore(s => s.activeRoutes);
  const [plan, setPlan] = useState<string>(VENUE_PLANS[venue][0].id), [pricing, setPricing] = useState<VenuePricing>('market');
  const [support, setSupport] = useState<VenueSupport>('standard'), [sponsor, setSponsor] = useState(false), [fleet, setFleet] = useState('');
  const now = useScreenNow(1000), notify = useFeedback(), ink = useInk(), state = useGameStore.getState();
  const rule = WORLD_VENUES.find(v => v.id === venue)!, active = bookings.find(b => b.venue === venue);
  const commercial = venue === 'stadium' || venue === 'harbor';
  const availableFleets = FLEET_CATALOG.filter(f => fleets[f.id]?.count && !state.seizedFleets.includes(f.id) && !state.fleetUpgradeJobs[f.id]
    && !engagementFleetBusy(state, f.id) && routes.some(id => { const r = ROUTE_CATALOG.find(r => r.id === id); return r && (r.fleetCategory === f.category || r.fleetCategory === 'all'); }));
  const chosenFleet = commercial && availableFleets.some(f => f.id === fleet) ? fleet : '';
  const quote = venueBookingQuote(venue, plan, development?.level ?? 0, districts[rule.district], toNumberSafe(state.incomePerSecond()),
    commercial ? pricing : 'market', support, commercial && sponsor, !!chosenFleet)!;
  const today = uses && uses.day >= Math.floor(now / 86_400_000) ? uses.count : 0;
  const reason = today >= 2 ? 'Two activities hosted today' : bookings.length >= 2 ? 'Both event teams are assigned'
    : venue === 'laboratory' && research[plan as keyof typeof research] >= 3 ? 'Research program complete'
    : money.lt(quote.cost) ? 'Not enough business cash' : chosenFleet && fuel < 40 ? 'Transport needs 40 fuel' : null;
  return <View style={s.section}>
    <View style={s.row}><CalendarDays size={19} color={ink.good} /><ValueSm localize style={s.flex}>Venue management</ValueSm><Caption localize><GameLocalizedMessage message={"{{v1}}/2 today"} values={{v1: (today)}} /></Caption></View>
    {active ? <>
      <ValueSm localize>{VENUE_PLANS[venue].find(p => p.id === active.plan)?.name}</ValueSm>
      <Bar3D material="teal" height={8} value={Math.max(0, Math.min(1, (now - active.startedAt) / (active.dueAt - active.startedAt)))} />
      <Caption localize><GameLocalizedMessage message={"{{v1}} remaining / {{v2}} committed"} values={{v1: (timeLeft(active.dueAt, now)), v2: (fmt(active.cost))}} /></Caption>
      <Caption>{active.support === 'enhanced' ? 'Enhanced team' : 'Standard team'}{active.sponsor ? ' / Sponsor booked' : ''}{active.fleet ? ' / Transport reserved' : ''}</Caption>
    </> : <>
      <Tabs3D tabs={VENUE_PLANS[venue].map(p => ({ key: p.id, label: p.name }))} active={plan} onChange={setPlan} />
      <Caption localize>{VENUE_PLANS[venue].find(p => p.id === plan)?.detail}</Caption>
      <AdvancedOptions title="Adjust terms" summary="Optional pricing, team and transport settings" compact>
      {commercial && <><Label localize>Ticket and stall pricing</Label><Tabs3D active={pricing} onChange={v => setPricing(v as VenuePricing)} tabs={[
        { key: 'accessible', label: 'Accessible' }, { key: 'market', label: 'Market' }, { key: 'premium', label: 'Premium' }]} /></>}
      <Label localize>{venue === 'laboratory' ? 'Research team' : venue === 'exchange' ? 'Due diligence' : 'Staffing and security'}</Label>
      <Tabs3D active={support} onChange={v => setSupport(v as VenueSupport)} tabs={[{ key: 'standard', label: 'Standard' }, { key: 'enhanced', label: 'Enhanced +20% cost' }]} />
      {commercial && <>
        <View style={s.row}><Caption localize style={s.flex}>Sponsor / +15% budget funding, -6 satisfaction</Caption><Switch value={sponsor} onValueChange={setSponsor} accessibilityLabel="Book event sponsor" trackColor={{ false: ink.muted, true: ink.good }} /></View>
        <Label localize>Event transport / 40 fuel</Label><Tabs3D scrollable active={chosenFleet} onChange={setFleet}
          tabs={[{ key: '', label: 'No transport' }, ...availableFleets.map(f => ({ key: f.id, label: f.name }))]} />
      </>}
      </AdvancedOptions>
      <Panel padding={12}><View style={s.section}>
        <View style={s.row}><Metric label="COMMITMENT" value={fmt(quote.cost)} /><Metric label="DURATION" value={`${quote.duration / 60}m`} /></View>
        {commercial && <View style={s.row}><Metric label="ATTENDANCE" value={`${quote.attendance}%`} /><Metric label="SATISFACTION" value={`${quote.satisfaction}%`} /></View>}
        <Caption localize ink="warn"><GameLocalizedMessage message={"Setback risk {{v1}}%{{v2}}"} values={{v1: (Math.round(quote.risk * 100)), v2: (venue === 'laboratory' ? ' / Grant is spent in either outcome' : ` / Setback receipts ${fmt(quote.downside)}`)}} /></Caption>
        {venue !== 'laboratory' && <><Caption localize><GameLocalizedMessage message={"Projected receipts {{v1}} / Net {{v2}}"} values={{v1: (fmt(quote.revenue)), v2: (fmt(quote.revenue - quote.cost))}} /></Caption>
          <Caption localize ink="warn"><GameLocalizedMessage message={"If a setback occurs, net {{v1}}"} values={{v1: (fmt(quote.downside - quote.cost))}} /></Caption>
          <Caption localize size={10}><GameLocalizedMessage message={"Forecast uses current demand and venue level. {{v1}}"} values={{v1: (chosenFleet ? `Transport fuel adds ${fmt(40 * state.currentFuelPrice)} at the current price.` : 'Actual outcome may include a setback.')}} /></Caption></>}
        {venue === 'laboratory' && <Caption localize><GameLocalizedMessage message={"Logistics {{v1}}/3 / Healthy buildings {{v2}}/3"} values={{v1: (research.efficiency), v2: (research.housing)}} /></Caption>}
      </View></Panel>
      <Btn3D label={venue === 'laboratory' ? 'Fund research trial' : venue === 'exchange' ? 'Sign investment terms' : 'Schedule activity'}
        icon={venue === 'laboratory' ? <FlaskConical size={16} color="#FFFFFF" /> : <CalendarDays size={16} color="#FFFFFF" />}
        material={venue === 'exchange' ? 'gold' : 'teal'} fullWidth disabled={!!reason}
        onPress={() => notify(state.bookVenue(venue, plan, commercial ? pricing : 'market', support, commercial && sponsor, chosenFleet || null), 'Commitment confirmed')} />
      {!!reason && <Caption localize ink="warn">{reason}</Caption>}
    </>}
  </View>;
});

export const PropertyDecisions = memo(function PropertyDecisions({ propertyId, segment }: { propertyId: string; segment: TenantSegment }) {
  const property = useGameStore(s => s.ownedProperties[propertyId]), installed = useGameStore(s => s.propertyFitouts[propertyId]);
  const jobs = useGameStore(s => s.fitoutJobs), lease = useGameStore(s => s.tenantLeases[propertyId]), research = useGameStore(s => s.venueResearch.housing);
  const propertyWork = useGameStore(s => !!s.propertyRefurbishments[propertyId] || !!s.propertyUpgrades[propertyId] || !!s.pendingPropertyPurchases[propertyId]);
  const money = useGameStore(s => s.money), now = useScreenNow(5000), notify = useFeedback(), ink = useInk();
  const [fitout, setFitout] = useState<PropertyFitout>('accessibility');
  if (!property?.count) return null;
  const state = useGameStore.getState(), job = jobs.find(j => j.propertyId === propertyId), quote = fitoutQuote(propertyId, fitout, property);
  const active = !!lease && lease.expiresAt > now;
  const request = active && !lease.requestResolved && now >= lease.signedAt + 5 * 60_000;
  const renewal = active && !lease.renewed && lease.expiresAt - now <= 10 * 60_000;
  const cost = operationsFee(toNumberSafe(state.incomePerSecond()), 12);
  const renewalCost = operationsFee(toNumberSafe(state.incomePerSecond()), 8);
  const renewalCondition = lease ? leaseRenewalCondition(lease) : 60;
  const renewalReason = (property.condition ?? 100) < renewalCondition ? `Restore condition to ${renewalCondition}%`
    : lease && property.carePolicy !== lease.service && property.carePolicy !== 'full_service' ? 'Meet the signed service commitment'
    : money.lt(renewalCost) ? 'Not enough cash for renewal administration' : null;
  const fitoutReason = installed === fitout ? 'This fit-out is already installed' : propertyWork ? 'Finish the current property work first'
    : jobs.length >= 2 ? 'Both fit-out teams are assigned' : money.lt(quote.cost) ? 'Not enough cash for this fit-out' : null;
  return <View style={s.section}>
    {(request || renewal) && <View style={s.section}>
      <View style={s.row}><UsersRound size={18} color={ink.warn} /><ValueSm localize>Tenant decisions</ValueSm></View>
      {request && <><Caption localize><GameLocalizedMessage message={"Tenants request a service visit or a rent concession. Current occupancy {{v1}}%."} values={{v1: (Math.round(lease.occupancy * 100))}} /></Caption>
        <Btn3D label="Arrange service visit" sublabel={`${fmt(cost)} / Occupancy +4 points, capped at 98%`} material="teal" disabled={money.lt(cost)}
          onPress={() => notify(state.respondTenantRequest(propertyId, 'service'), 'Service visit agreed')} />
        <Btn3D label="Offer rent concession" sublabel={`Rent x${lease.rent.toFixed(2)} to x${Math.max(0.8, lease.rent - 0.05).toFixed(2)} / Occupancy +7 points`} material="steel"
          onPress={() => notify(state.respondTenantRequest(propertyId, 'concession'), 'Lease terms updated')} />
        <Caption localize size={10}>Leaving this request open adds no separate penalty.</Caption></>}
      {renewal && <><Btn3D label="Renew existing terms / +60m" sublabel={`${fmt(renewalCost)} / Required service and ${renewalCondition}% condition`}
        material="blue" disabled={!!renewalReason} onPress={() => notify(state.renewTenantLease(propertyId), 'Lease renewed')} />
        {renewalReason && <Caption localize ink="warn">{renewalReason}</Caption>}</>}
    </View>}
    <View style={s.row}><Hammer size={17} color={ink.good} /><ValueSm localize>Tenant fit-out</ValueSm></View>
    <Caption localize><GameLocalizedMessage translateValues={["v1"]} message={"Installed: {{v1}} / One fit-out per property type"} values={{v1: (installed ? PROPERTY_FITOUTS[installed].name : 'Standard interior')}} /></Caption>
    {job ? <><Bar3D value={Math.max(0, Math.min(1, (now - job.startedAt) / (job.dueAt - job.startedAt)))} material="gold" height={7} />
      <Caption>{PROPERTY_FITOUTS[job.type].name} / {timeLeft(job.dueAt, now)}</Caption></> : <>
      <Tabs3D scrollable active={fitout} onChange={v => setFitout(v as PropertyFitout)} tabs={Object.entries(PROPERTY_FITOUTS).map(([key, v]) => ({ key, label: v.name }))} />
      <Caption localize>{PROPERTY_FITOUTS[fitout].detail}</Caption>
      <Caption localize><GameLocalizedMessage message={"Baseline market-rent occupancy: {{v1}}% to {{v2}}%. Operating model and campaign effects excluded; existing leases unchanged."} values={{v1: (Math.round(leaseOccupancy(property, segment, 1, 0, fitoutOccupancy(installed, segment, research)) * 100)), v2: (Math.round(leaseOccupancy(property, segment, 1, 0, fitoutOccupancy(fitout, segment, research)) * 100))}} /></Caption>
      <Caption localize size={10}>Applies when the next lease is signed. Existing leases keep their agreed terms.</Caption>
      <Btn3D label={installed === fitout ? 'Already installed' : 'Commission fit-out'} sublabel={`${fmt(quote.cost)} / ${quote.seconds}s`} material="gold" size="sm"
        disabled={!!fitoutReason}
        onPress={() => notify(state.installPropertyFitout(propertyId, fitout), 'Fit-out commissioned')} />
      {fitoutReason && <Caption localize ink="warn">{fitoutReason}</Caption>}
    </>}
  </View>;
});

export function SupplyContractBoard() {
  const stock = useGameStore(s => s.warehouseStock), accepted = useGameStore(s => s.acceptedSupplyOffers), jobs = useGameStore(s => s.deliveryJobs);
  const fleets = useGameStore(s => s.ownedFleets), money = useGameStore(s => s.money), fuel = useGameStore(s => s.fuelReserve);
  const reputation = useGameStore(s => s.deliveryReputation), research = useGameStore(s => s.venueResearch.efficiency);
  const [fleet, setFleet] = useState(''), [insured, setInsured] = useState(true), [expanded, setExpanded] = useState('');
  const now = useScreenNow(5000), state = useGameStore.getState(), ink = useInk(), notify = useFeedback();
  const vehicles = FLEET_CATALOG.filter(f => fleets[f.id]?.count && !state.seizedFleets.includes(f.id));
  const vehicle = vehicles.find(f => f.id === fleet) ?? vehicles[0];
  return <View style={s.section}>
    <View style={s.row}><ClipboardList size={19} color={ink.good} /><ValueSm localize>District supply orders</ValueSm></View>
    <Caption localize><GameLocalizedMessage message={"Fixed offers / Refresh {{v1}} / {{v2}}/3 dispatches"} values={{v1: (timeLeft((Math.floor(now / 1_800_000) + 1) * 1_800_000, now)), v2: (jobs.length)}} /></Caption>
    {!!vehicles.length && <Tabs3D scrollable active={vehicle?.id ?? ''} onChange={setFleet} tabs={vehicles.map(f => ({ key: f.id, label: f.name }))} />}
    {!vehicles.length && <Caption localize ink="warn">Acquire a fleet and activate its route before accepting orders.</Caption>}
    <View style={s.row}><Caption localize style={s.flex}>Cargo insurance / 12% fee instead of 3%</Caption><Switch value={insured} onValueChange={setInsured} accessibilityLabel="Insure supply order" trackColor={{ false: ink.muted, true: ink.good }} /></View>
    {supplyOffers(now).map(offer => {
      const value = FINISHED_GOODS[offer.good].baseExportValue * offer.qty, fee = Math.ceil(value * (insured ? 0.12 : 0.03));
      const fuelNeeded = Math.ceil((50 + offer.qty * 2) * (1 - research * 0.05)), inputCost = productionCost(offer.good, offer.qty);
      const transit = freightTransitMs(vehicle?.category, state.getMegaProjectBuffs().fleetTransitDiscountPct);
      const route = state.activeRoutes.some(id => { const r = ROUTE_CATALOG.find(r => r.id === id); return r && (r.fleetCategory === vehicle?.category || r.fleetCategory === 'all'); });
      const reason = accepted.includes(offer.id) ? 'Offer already committed' : !vehicle ? 'No fleet available' : !route ? 'Matching route required'
        : jobs.length >= 3 || engagementFleetBusy(state, vehicle.id) || state.fleetUpgradeJobs[vehicle.id] ? 'Fleet or dispatch slot reserved'
        : reputation < offer.minimumReliability ? `Requires ${offer.minimumReliability}% reliability` : (stock[offer.good] ?? 0) < offer.qty ? 'Insufficient finished goods'
        : fuel < fuelNeeded ? 'Refuel before dispatch' : money.lt(fee) ? 'Insufficient cash for fees' : now + transit + 45_000 >= offer.deadline ? 'Insufficient delivery time' : null;
      return <Panel key={offer.id} padding={12}>
        <ValueSm localize>{offer.title}</ValueSm><Caption localize><GameLocalizedMessage message={"{{v1}} {{v2}} / Warehouse {{v3}}"} values={{v1: (offer.qty), v2: (FINISHED_GOODS[offer.good].name), v3: (stock[offer.good] ?? 0)}} translateValues={["v2"]} /></Caption>
        <Caption localize ink="good"><GameLocalizedMessage message={"Fixed payout {{v1}} / District reputation +3 on successful delivery"} values={{v1: (fmt(offer.reward))}} /></Caption>
        <Btn3D label={expanded === offer.id ? 'Hide terms' : 'Review terms'} size="sm" material="steel" onPress={() => setExpanded(expanded === offer.id ? '' : offer.id)} />
        {expanded === offer.id && <View style={s.section}>
          <Caption localize><GameLocalizedMessage message={"Inputs at catalog cost {{v1}} / Fees {{v2}} / Fuel {{v3}} ({{v4}})"} values={{v1: (fmt(inputCost)), v2: (fmt(fee)), v3: (fuelNeeded), v4: (fmt(fuelNeeded * state.currentFuelPrice))}} /></Caption>
          <Caption localize><GameLocalizedMessage message={"Estimated margin {{v1}} / Transit {{v2}}s"} values={{v1: (fmt(offer.reward - inputCost - fee - fuelNeeded * state.currentFuelPrice)), v2: (Math.ceil(transit / 1000))}} /></Caption>
          <Caption localize size={10}><GameLocalizedMessage message={"Margin excludes facility capital costs. Disruption risk {{v1}}%; {{v2}}. Late delivery reduces payout by 30%."} values={{v1: (Math.round(35 - reputation * 0.2)), v2: (insured ? 'insurance covers cargo loss, not late delivery' : 'unhandled disruption reduces payout by 20%')}} translateValues={["v2"]} /></Caption>
          <Caption localize size={10}>Cancellation within 15s returns goods; fees and fuel remain spent.</Caption>
          <Btn3D label="Accept and dispatch" material="teal" icon={<Truck size={16} color="#FFFFFF" />} disabled={!!reason}
            onPress={() => vehicle && notify(state.acceptSupplyOffer(offer.id, vehicle.id, insured), 'Supply order dispatched')} />
        </View>}
        {!!reason && <Caption localize size={10} ink="warn">{reason}</Caption>}
      </Panel>;
    })}
  </View>;
}

export function EngagementRecord() {
  const career = useGameStore(s => s.engagementCareer), research = useGameStore(s => s.venueResearch), relationships = useGameStore(s => s.storyRelationships);
  const ink = useInk();
  return <View style={s.section}>
    <View style={s.row}><Trophy size={20} color={ink.warn} /><ValueSm localize>Empire distinctions</ValueSm></View>
    <View style={s.row}><Metric label="ACTIVITIES" value={String(career.events)} /><Metric label="SUPPLY ORDERS" value={String(career.contracts)} /><Metric label="TENANT CARE" value={String(career.requests)} /></View>
    <Caption localize ink={career.satisfiedEvents >= 5 ? 'good' : 'muted'}><GameLocalizedMessage message={"Community Host / {{v1}}/5 successful activities with 75%+ satisfaction"} values={{v1: (Math.min(5, career.satisfiedEvents))}} /></Caption>
    <Bar3D value={Math.min(1, career.satisfiedEvents / 5)} material="gold" height={6} />
    <Caption localize><GameLocalizedMessage message={"Logistics research: -{{v1}}% freight fuel / Healthy buildings: +{{v2}} new-lease occupancy points"} values={{v1: (research.efficiency * 5), v2: (research.housing * 2)}} /></Caption>
    {Object.entries(relationships).map(([kind, contact]) => contact && <View key={kind} style={s.section}>
      <ValueSm size={12}>{STORY_CONTACTS[kind as keyof typeof STORY_CONTACTS]}</ValueSm><Caption localize><GameLocalizedMessage message={"Trust {{v1}}% / {{v2}} agreements"} values={{v1: (contact.trust), v2: (contact.resolutions)}} /></Caption>
      {!!contact.memory[0] && <Caption localize size={11}>{contact.memory[0]}</Caption>}
    </View>)}
  </View>;
}
function Metric({ label, value }: { label: string; value: string }) {
  return <View style={s.metric}><Label localize size={8}>{label}</Label><ValueSm size={16}>{value}</ValueSm></View>;
}
const s = StyleSheet.create({ section: { gap: 10, paddingVertical: 10 }, row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  flex: { flex: 1, minWidth: 0 }, metric: { flex: 1, minWidth: 80, gap: 4 } });
