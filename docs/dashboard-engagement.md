# Connected dashboard

## Layout

- Today: operations desk, daily rewards, illustrated venues, events, World/Army shortcuts, claimable milestones and turbo.
- Empire: skyline, control network, rivals, executive board, season, asset metrics, research, operations and property income drivers.
- Markets: market events, auctions, Analyst, recorded stock movers and base property earners.
- Cash, income, net worth, conflict notices, investigations and risk alerts stay outside the section switch.

## Existing gameplay, one state

The dashboard is a read model over the existing game store, not a second simulation.
`dashboardSelector.ts` ranks decisions, weights lease occupancy by acquired leased units,
orders work by completion time and merges recent reports. It excludes expired decisions,
sold properties and expired leases from the tenant desk. Pending acquisitions do not count as owned units.

Venue shortcuts reuse the map's `VenuePanel`; development and report entries select the
matching section. Tenant decisions open `OperationsModal` with the relevant property selected.
An unfinished stadium match gets a timed resume entry that opens Match Day without purchasing another ticket.
Freight and story actions use their existing desks and transaction guards. No spending happens
when a dashboard row is opened. Army routing remains unchanged and uses the verified roster
for signed-in players.

Active bookings never publish pre-rolled success or revenue. Freight disruption flags stay
hidden until the simulation opens the decision. Results are historical records, not additional
wallet credits. Freight receipt amounts are labeled as receipts rather than net profit.

Daily rewards use the shared 23-hour cooldown and streak rules. Claims run existing guarded
store actions and show short toasts. Completed milestones remain visible until claimed.

## Rendering

The activity desk shallow-subscribes only to its source references. It does not subscribe to
cash or run economic projections. Scheduling uses a focused five-second clock; visible
countdowns subscribe independently at one second. Expanded lists page six rows at a time.
History previews are bounded to twelve entries. Hidden dashboard sections unmount, including
stock subscriptions and venue artwork. No new timers, network polling or persistence fields
are introduced. Shared surfaces supply both light and dark treatments.

## Verification status

The resumed stability pass on 2026-10-08 passed TypeScript and the focused dashboard,
engagement, lease, property work and save migration regression suites. It fixed the
optional venue-use record narrowing and the engagement save/load test setup.
No build, browser/device inspection or production database work was performed.
The dashboard itself requires no SQL deployment or save migration. The connected lease
specializations use local save schema 40; see `property-specializations.md`.
