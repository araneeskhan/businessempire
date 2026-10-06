# Regional Command

Regional Command connects local Army campaigns, living districts, fleet capacity,
supplies, influence and rival relationships. It is available from the Dashboard
drawer, Army hub, HQ Command, Transport overview and expanded district panel.
Notifications open the relevant territory or organization tab.

## Territory Control

Each of four command sites requires a property foothold, a specific campaign clear,
a charter fee, 10 influence, 30 supplies and a minimum combat garrison.
The garrison leaves the home roster and cannot simultaneously defend, march or
escort. It remains part of total army power and consumes stock at its site.

Operational benefits require support of at least 45, remaining stock and the
minimum troop count. Civic improves supply production by 8%; Financial adds four
district demand points; Coastal and Industrial reduce new healing and training
durations by 8%. Existing queued orders retain their completion-time snapshots.
Benefits do not stack or mint cash directly.

Local support converges toward district morale and reputation. Funding community
support improves both the site and its real district. Empty depots suspend benefits
rather than destroying property or killing the garrison. Recall returns troops and
remaining stock up to the home supply cap, and clears demands on that territory.

## Supply Lines

Up to three convoys can be active. Each reserves one owned, unseized vehicle on a
matching active transport route. That vehicle is excluded from commercial income;
delivery contracts cannot reserve the same fleet while it has a supply convoy.
Cargo is 10-100 supplies, and each depot holds at most 200 including incoming cargo.

Direct, Express and Protected routes trade travel time, fuel and interception risk.
Fuel, cargo and escort rations are paid at dispatch. Escorts leave the home army;
combat modifiers and commanders are locked for the trip. Interception is seeded
and decided at dispatch, so reopening a save does not reroll it.

Escorted interceptions use the existing deterministic battle engine and hospital
admission rules. Survivors return home, wounded troops use available hospital beds,
and casualties, commander experience and Army reports use existing counters.
Unescorted or defeated convoys lose 35% of cargo, rounded against the player.
Cargo returns home if its destination was relinquished while in transit.

## Rival Organizations

Harbor Union, Glass Consortium and Iron Compact retain bounded memory, grudge and
respect. These affect convoy risk and the interval between demands. A real Operative
can gather a dossier in 60 seconds; intelligence reduces route risk for 15 minutes.
Its expiry is anchored to the mission's original return time, not the next login.

Demands have a five-minute response window: patrol spends local stock and influence,
negotiation spends influence for a 15-minute truce, and concession trades stock and
support for lower hostility. Ignoring a demand costs at most 20 local supplies and
five support points. No property or garrison is deleted. Offline catch-up resolves
existing deadlines, but new demands open on return rather than accumulating unseen.

## Persistence and Cost

Save schema 34 uses the same whitelist for local and cloud saves. Older saves start
with an empty network. Hydration validates known sites, forces, modifiers, job times,
numeric bounds and unique convoy IDs. Prestige clears deployed resources and active
missions while retaining organization relationships and operation history.

Network checks share the existing game loop, coalesce to 30 seconds unless an event
is due, and skip writes when idle. Catch-up sorts convoy arrivals and demand deadlines,
and the Army supply tick splits at depot exhaustion rather than extending its bonus.
Work is bounded to three active convoys, three organizations, 40 operation reports and 30
Army reports. The map is a lightweight four-site schematic with pan/zoom, not a
streaming multiplayer world. The modal is mounted only when opened.

## Scope and Verification

This is a local strategic system. It does not transfer local troops, assets or cash
into ranked Shared World battles, nor provide shared-player territory ownership.
It requires no SQL migration. Live Supabase deployment and Android device behavior
remain separate verification targets.

Regression tests live in `src/store/controlNetwork.test.ts`: prerequisites, real
resource reservations, locked escort power, once-only settlement, chronological
delivery/demand ordering, hospital admission, notifications, save migration, prestige
and bounded idle work.
