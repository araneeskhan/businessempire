import type { GameState } from './types';
import type { NotifFocus, NotifTab } from '../data/notifications';
import { PROPERTY_CATALOG } from '../data/properties';
import { FLEET_CATALOG } from '../data/transportation';
import { fleetUpgradeLabel } from '../data/fleetWork';
import { FINISHED_GOODS } from '../data/industry';
import { STORY_CATALOG } from '../data/empireOperations';
import { PROPERTY_FITOUTS, VENUE_PLANS } from '../data/empireEngagement';
import { WORLD_VENUES, type VenueId, type VenueSection } from '../data/worldVenues';

export type DashboardDestination =
  | { kind: 'operations'; section: 'leases' | 'deliveries' | 'stories' | 'record'; propertyId?: string }
  | { kind: 'venue'; id: VenueId; section?: VenueSection }
  | { kind: 'screen'; tab: NotifTab; focus: NotifFocus };

export interface DashboardEntry {
  id: string;
  title: string;
  detail: string;
  category: string;
  glyph: 'warning' | 'property' | 'contract' | 'research' | 'trophy' | 'trending' | 'globe';
  tone: 'red' | 'gold' | 'teal' | 'blue' | 'green';
  destination: DashboardDestination;
  dueAt?: number;
  startedAt?: number;
  at?: number;
  amount?: number;
  amountLabel?: string;
}

type DashboardSource = Pick<GameState, 'ownedProperties' | 'tenantLeases' | 'deliveryJobs' | 'storyArc'
  | 'venueBookings' | 'worldVenues' | 'fitoutJobs' | 'pendingPropertyPurchases' | 'propertyUpgrades'
  | 'propertyRefurbishments' | 'fleetUpgradeJobs' | 'engagementReports' | 'deliveryResults' | 'storyHistory'
  | 'venueReports' | 'fleetUpgradeReports' | 'stadiumMatch'>;

// Only subscribe to references which affect the desk, never the per-second cash balance.
export function dashboardSource(s: DashboardSource): DashboardSource {
  return {
    ownedProperties: s.ownedProperties, tenantLeases: s.tenantLeases, deliveryJobs: s.deliveryJobs, storyArc: s.storyArc,
    venueBookings: s.venueBookings, worldVenues: s.worldVenues, fitoutJobs: s.fitoutJobs,
    pendingPropertyPurchases: s.pendingPropertyPurchases, propertyUpgrades: s.propertyUpgrades,
    propertyRefurbishments: s.propertyRefurbishments, fleetUpgradeJobs: s.fleetUpgradeJobs,
    engagementReports: s.engagementReports, deliveryResults: s.deliveryResults, storyHistory: s.storyHistory,
    venueReports: s.venueReports, fleetUpgradeReports: s.fleetUpgradeReports, stadiumMatch: s.stadiumMatch,
  };
}

const properties = new Map<string, string>(PROPERTY_CATALOG.map(p => [p.id, p.name]));
const fleets = new Map<string, string>(FLEET_CATALOG.map(f => [f.id, f.name]));
const propertyName = (id: string) => properties.get(id) ?? 'Property';
const freight: DashboardDestination = { kind: 'operations', section: 'deliveries' };
const record: DashboardDestination = { kind: 'operations', section: 'record' };
const realEstate: DashboardDestination = { kind: 'screen', tab: 'Empire', focus: 'properties' };
const transport: DashboardDestination = { kind: 'screen', tab: 'Empire', focus: 'transport' };

export function selectDashboardActivity(s: DashboardSource, now: number) {
  const decisions: DashboardEntry[] = [];
  const underway: DashboardEntry[] = [];

  if (s.stadiumMatch && s.stadiumMatch.expiresAt > now) {
    decisions.push({ id: `match:${s.stadiumMatch.id}`, title: 'Your match is live',
      detail: `${s.stadiumMatch.scores.length}/5 shots taken / Finish your precision challenge`, category: 'Match day',
      glyph: 'trophy', tone: 'gold', dueAt: s.stadiumMatch.expiresAt, destination: { kind: 'venue', id: 'stadium', section: 'play' } });
  }

  for (const job of s.deliveryJobs) {
    const title = job.contract?.title ?? `${FINISHED_GOODS[job.good as keyof typeof FINISHED_GOODS]?.name ?? job.good} shipment`;
    const needsDecision = job.phase === 'disrupted' && !job.resolved && job.decisionEndsAt > now;
    if (needsDecision) decisions.push({ id: `disruption:${job.id}`, title, detail: 'Route blocked. Reroute or wait.',
      category: 'Freight decision', glyph: 'warning', tone: 'red', dueAt: job.decisionEndsAt, destination: freight });
    // The pre-rolled disrupted flag is not public until the simulation opens the decision.
    underway.push({ id: `freight:${job.id}`, title, detail: `${job.qty} units / ${job.insured ? 'Insured cargo' : 'Uninsured cargo'}`,
      category: needsDecision ? 'Route disrupted' : 'Freight', glyph: 'contract', tone: needsDecision ? 'red' : 'teal',
      startedAt: job.startedAt, dueAt: job.dueAt, destination: freight });
  }
  if (s.storyArc && s.storyArc.dueAt > now) {
    const arc = s.storyArc;
    decisions.push({ id: `story:${arc.id}`, title: STORY_CATALOG[arc.kind].name,
      detail: `Chapter ${arc.stage + 1} of 4 / Your response shapes the relationship`, category: 'Negotiation',
      glyph: 'contract', tone: 'gold', dueAt: arc.dueAt, destination: { kind: 'operations', section: 'stories' } });
  }
  let leasedUnits = 0, occupiedUnits = 0;
  for (const [id, lease] of Object.entries(s.tenantLeases)) {
    const owned = s.ownedProperties[id];
    if (!owned?.count || lease.expiresAt <= now) continue;
    const units = Math.min(lease.units, owned.count);
    leasedUnits += units; occupiedUnits += units * lease.occupancy;
    const renewal = !lease.renewed && lease.expiresAt - now <= 600_000;
    const request = !lease.requestResolved && now >= lease.signedAt + 300_000;
    if (renewal || request) decisions.push({ id: `tenant:${id}`, title: propertyName(id),
      detail: renewal && request ? 'Renewal window open / Service request pending'
        : renewal ? 'Keep existing terms with a lease renewal' : 'Service visit or rent concession requested',
      category: renewal ? 'Lease renewal' : 'Tenant request', glyph: 'property', tone: renewal ? 'gold' : 'blue',
      dueAt: renewal ? lease.expiresAt : undefined, destination: { kind: 'operations', section: 'leases', propertyId: id } });
  }
  for (const b of s.venueBookings) {
    const rule = WORLD_VENUES.find(v => v.id === b.venue)!;
    underway.push({ id: `venue:${b.id}`, title: VENUE_PLANS[b.venue].find(p => p.id === b.plan)?.name ?? rule.name,
      detail: `${rule.name} / ${b.support === 'enhanced' ? 'Enhanced team' : 'Standard team'}`, category: 'Venue activity',
      glyph: 'trophy', tone: 'teal', startedAt: b.startedAt, dueAt: b.dueAt, destination: { kind: 'venue', id: b.venue } });
  }
  for (const v of WORLD_VENUES) {
    const project = s.worldVenues[v.id]?.project;
    if (project) underway.push({ id: `development:${v.id}`, title: v.name, detail: `Developing level ${project.level}`,
      category: 'District venue', glyph: 'globe', tone: 'blue', startedAt: project.startedAt, dueAt: project.completesAt,
      destination: { kind: 'venue', id: v.id, section: 'develop' } });
  }
  for (const j of s.fitoutJobs) underway.push({ id: `fitout:${j.propertyId}`, title: propertyName(j.propertyId),
    detail: PROPERTY_FITOUTS[j.type].name, category: 'Tenant fit-out', glyph: 'property', tone: 'gold', startedAt: j.startedAt,
    dueAt: j.dueAt, destination: { kind: 'operations', section: 'leases', propertyId: j.propertyId } });
  for (const j of Object.values(s.pendingPropertyPurchases)) underway.push({ id: `purchase:${j.propertyId}`,
    title: propertyName(j.propertyId), detail: `${j.quantity} units / New units earn after closing`, category: 'Acquisition',
    glyph: 'property', tone: 'blue', startedAt: j.startedAt, dueAt: j.completesAt, destination: realEstate });
  for (const [kind, jobs] of [['Upgrade', s.propertyUpgrades], ['Refurbishment', s.propertyRefurbishments]] as const) {
    for (const j of Object.values(jobs)) underway.push({ id: `${kind}:${j.propertyId}`, title: propertyName(j.propertyId),
      detail: kind === 'Upgrade' ? 'Property improvements underway' : 'Restoring property condition', category: kind,
      glyph: 'property', tone: 'gold', startedAt: j.startedAt, dueAt: j.completesAt, destination: realEstate });
  }
  for (const j of Object.values(s.fleetUpgradeJobs)) underway.push({ id: `fleet:${j.id}`, title: fleets.get(j.fleetId) ?? 'Fleet',
    detail: fleetUpgradeLabel(j), category: 'Workshop', glyph: 'contract', tone: 'blue', startedAt: j.startedAt,
    dueAt: j.completesAt, destination: transport });

  const results: DashboardEntry[] = [];
  for (const [category, reports] of [['Activity', s.engagementReports], ['Freight', s.deliveryResults], ['Negotiation', s.storyHistory]] as const) {
    for (const r of reports) results.push({ id: `${category}:${r.id}`, title: r.title, detail: r.detail, at: r.at,
      category, glyph: r.success ? 'trophy' : 'warning', tone: r.success ? 'green' : 'gold', destination: record,
      amount: r.amount, amountLabel: category === 'Freight' ? 'Delivery receipts' : category === 'Negotiation' ? 'Negotiation spend' : 'Recorded result' });
  }
  for (const r of s.venueReports) results.push({ id: `venueReport:${r.id}`, title: r.title, detail: r.detail, at: r.at,
    category: 'Venue', glyph: 'globe', tone: 'blue', destination: { kind: 'venue', id: r.venue, section: 'record' } });
  for (const r of s.fleetUpgradeReports) results.push({ id: `fleetReport:${r.id}`, title: fleets.get(r.fleetId) ?? 'Fleet',
    detail: `${fleetUpgradeLabel(r)} installed`, at: r.at, category: 'Workshop', glyph: 'contract', tone: 'green', destination: transport });

  decisions.sort((a, b) => Number(b.tone === 'red') - Number(a.tone === 'red')
    || (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) || a.id.localeCompare(b.id));
  underway.sort((a, b) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) || a.id.localeCompare(b.id));
  results.sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || a.id.localeCompare(b.id));
  return { decisions, underway, results: results.slice(0, 12), leasedUnits,
    occupancy: leasedUnits ? Math.round(occupiedUnits / leasedUnits * 100) : null };
}
