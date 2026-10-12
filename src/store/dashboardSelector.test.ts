import { dashboardSource, selectDashboardActivity } from './dashboardSelector';
import type { GameState } from './types';

const NOW = Date.UTC(2026, 9, 7, 12);
const source = () => ({ ownedProperties: {}, tenantLeases: {}, deliveryJobs: [], storyArc: null,
  venueBookings: [], worldVenues: {}, fitoutJobs: [], pendingPropertyPurchases: {}, propertyUpgrades: {},
  propertyRefurbishments: {}, fleetUpgradeJobs: {}, engagementReports: [], deliveryResults: [],
  storyHistory: [], venueReports: [], fleetUpgradeReports: [], stadiumMatch: null } satisfies ReturnType<typeof dashboardSource>);
const property = (id: string, count: number): GameState['ownedProperties'][string] => ({
  id, count, upgradeLevel: 0, hasManager: false, upgradeCost: 1000, nextCost: 1000, condition: 100,
});
const lease = (units: number, occupancy: number): GameState['tenantLeases'][string] => ({
  units, occupancy, rent: 1, segment: 'families', service: 'preventive', signedAt: NOW - 360_000,
  expiresAt: NOW + 500_000,
});

describe('dashboard activity projection', () => {
  it('keeps an empty empire genuinely empty', () => {
    expect(selectDashboardActivity(source(), NOW)).toEqual({ decisions: [], underway: [], results: [], leasedUnits: 0, occupancy: null });
  });
  it('caps leased units at ownership, weights occupancy and ignores sold or expired leases', () => {
    const s: ReturnType<typeof dashboardSource> = { ...source(),
      ownedProperties: { apartment: property('apartment', 2), office: property('office', 8), hotel: property('hotel', 1) },
      tenantLeases: { apartment: lease(5, 0.5), office: lease(8, 1), hotel: { ...lease(1, 0.1), expiresAt: NOW }, casino: lease(50, 0.1) },
    };
    const view = selectDashboardActivity(s, NOW);
    expect(view.leasedUnits).toBe(10); expect(view.occupancy).toBe(90);
    expect(view.decisions).toHaveLength(2);
    expect(view.decisions[0].destination).toEqual({ kind: 'operations', section: 'leases', propertyId: 'apartment' });
  });
  it('does not reveal pre-rolled venue or freight outcomes', () => {
    const delivery: GameState['deliveryJobs'][number] = { id: 'cargo', good: 'steel', qty: 5, fleet: 'taxi',
      startedAt: NOW, dueAt: NOW + 120_000, decisionAt: NOW + 60_000, decisionEndsAt: NOW + 90_000,
      phase: 'transit', insured: true, disrupted: false, resolved: false, payout: 2000, fuel: 60 };
    const booking: GameState['venueBookings'][number] = { id: 'event', venue: 'stadium', plan: 'community',
      startedAt: NOW, dueAt: NOW + 180_000, cost: 500, revenue: 800, attendance: 80, satisfaction: 90,
      success: true, pricing: 'market', support: 'enhanced', sponsor: false, fleet: null };
    const s = { ...source(), deliveryJobs: [delivery], venueBookings: [booking] };
    expect(selectDashboardActivity(s, NOW)).toEqual(selectDashboardActivity({ ...s,
      deliveryJobs: [{ ...delivery, disrupted: true }], venueBookings: [{ ...booking, success: false, revenue: 0 }] }, NOW));
  });
  it('prioritizes open disruptions and drops expired decisions', () => {
    const s: ReturnType<typeof dashboardSource> = { ...source(),
      storyArc: { id: 'story', kind: 'supplier', stage: 0, choice: null, openedAt: NOW - 10_000, dueAt: NOW + 5000, quote: 100 },
      deliveryJobs: [{ id: 'blocked', good: 'steel', qty: 5, fleet: 'taxi', startedAt: NOW - 60_000, dueAt: NOW + 60_000,
        decisionAt: NOW - 10_000, decisionEndsAt: NOW + 30_000, phase: 'disrupted', insured: true,
        disrupted: true, resolved: false, payout: 2000, fuel: 60 }],
    };
    expect(selectDashboardActivity(s, NOW).decisions.map(d => d.id)).toEqual(['disruption:blocked', 'story:story']);
    expect(selectDashboardActivity(s, NOW + 30_000).decisions).toHaveLength(0);
  });
  it('resumes a live match without offering a new paid entry', () => {
    const s = { ...source(), stadiumMatch: { id: 3, startedAt: NOW - 10_000, shotAt: NOW,
      expiresAt: NOW + 50_000, ticket: 150, scores: [80, 90] } };
    expect(selectDashboardActivity(s, NOW).decisions[0].destination).toEqual({ kind: 'venue', id: 'stadium', section: 'play' });
    expect(selectDashboardActivity(s, NOW + 50_000).decisions).toHaveLength(0);
  });
  it('orders mixed work by completion and deep-links venue construction', () => {
    const s: ReturnType<typeof dashboardSource> = { ...source(),
      worldVenues: { stadium: { level: 0, invested: 0, completedAt: 0,
        project: { level: 1, cost: 1000, startedAt: NOW - 30_000, completesAt: NOW + 30_000 } } },
      fitoutJobs: [{ propertyId: 'apartment', type: 'accessibility', startedAt: NOW, dueAt: NOW + 45_000, cost: 1000 }],
    };
    const view = selectDashboardActivity(s, NOW);
    expect(view.underway[0].destination).toEqual({ kind: 'venue', id: 'stadium', section: 'develop' });
    expect(view.underway[1].destination).toEqual({ kind: 'operations', section: 'leases', propertyId: 'apartment' });
  });
  it('sorts bounded history without mutating it or treating freight receipts as profit', () => {
    const reports = Array.from({ length: 20 }, (_, i) => ({ id: String(i), at: NOW - i * 1000,
      title: 'Shipment delivered', detail: 'Delivered', amount: 1000, success: true })).reverse();
    const before = reports.map(r => r.id);
    const view = selectDashboardActivity({ ...source(), deliveryResults: reports }, NOW);
    expect(view.results).toHaveLength(12); expect(view.results[0].id).toBe('Freight:0');
    expect(view.results[0].amountLabel).toBe('Delivery receipts'); expect(reports.map(r => r.id)).toEqual(before);
  });
});
