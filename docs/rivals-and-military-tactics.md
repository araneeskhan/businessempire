# Rival strategies and military tactics

## Deployment

Apply these complete files in order to a staging Supabase project first:

1. `supabase/world.sql`
2. `supabase/world_operations.sql`

Both require the existing base profile, Community and friendship schema. No local
wallet or army is imported. The application expects military version 3 and keeps old
snapshots readable while blocking incompatible military commands. Coordinate the
server migration and app release: older app versions expecting military v2 will also
require an update. Existing deployed v2 formations retain their previous combat rules.
The migrations do not reset balances, troops, wounds, facilities or existing reports.
The optional alliance landmark extension is unchanged.

These files were tested locally, not applied to production.

## Army and map

- Both entry points use the existing shared World snapshot and command session.
- Public terrain is deterministic from 8-tile coordinate regions: plains, urban or
  highlands. It modifies each combat unit's base power, defender cover and supply cost.
  Terrain names and coefficients are visible in the estate/attack inspector.
- Home reserve orders are absolute minimum counts per unit, not a percentage that can
  be bypassed by repeated small deployments. Presets calculate counts from current
  ready troops. Orders apply to raids, exercises, scouting and joint objectives.
- Outbound raids, exercises and scouting can be recalled before arrival. The formation
  travels back for the elapsed outward travel time, minimum five seconds. Credits and
  supplies stay spent. There is no mid-battle retreat or instant teleport home.
- New scout reports return troop/credit bands, not an exact enemy roster. Observation
  age uses arrival time; the client widens the troop band with age and removes expired
  forecasts. Forecasts are explicitly estimates, never server combat outcomes.
- Reports record attacker/defender perspective, terrain, base power, counters,
  research/stance modifiers and defensive posture alongside casualties and recovery.
- Alliance members cannot raid or scout each other. Existing cooperative objectives
  pool genuinely committed formations. New supply transfers move 10-100 supplies,
  require recipient storage and impose a ten-minute sender cooldown. Both ledgers
  record the transfer. The UI provides a confirmed 25-supply transfer.

No new PvP reinforcement ownership system, instant combat simulation, fabricated troop
bonuses or client-authoritative outcomes were introduced.

## Rival strategy desk

Dashboard > Today contains Competitive intelligence. The existing named NPC companies
announce a tenant drive, supplier-standing bid or district expansion according to
their personality. These are local simulated competitors, not real player attacks.

An eight-minute response window follows an announcement. Service guarantees require
maintained properties and cost cash. Specialization requires an active specialized
lease. Price competition reduces actual active district lease rents. Supplier defense
requires a newly completed supply contract. Negotiation spends cash for shared access.
Responses never print money. District pressure and the affected occupancy, demand or
reputation metric are recorded, and ignored moves have bounded effects. Long unattended
windows do not accumulate penalties. Existing properties and signed leases are not seized.

State is saved under schema 41, validated on load and cleared on prestige. Scheduling
uses the existing five-second game loop with no separate timer; unchanged ticks do not
publish new state. Notifications point back to the dashboard. History is capped at 12.

## Verification and limits

TypeScript and focused client tests cover the shared Army/map session, version gating,
reserve/recall controls, light/dark component rendering, terrain forecasts, intelligence,
rival responses, persistence and existing property behavior.

`scripts/test-world-tactics.mjs` executes both full migrations, reapplication and command
regressions against disposable in-memory PostgreSQL via [PGlite](https://pglite.dev/docs/).
It never reads credentials or connects to Supabase. The runtime is installed in the
ignored `node_modules/.cache/sql-validation` directory, not application dependencies.

Run `node scripts/test-world-tactics.mjs` after the cache install documented in its header.
Coverage includes forged multipliers, ownership, idempotency, supply conservation,
storage limits, reserve enforcement, uncertain intel and private-table permissions.
The single-connection test runtime does not validate concurrent production transaction
interleavings. Staging concurrency checks, device visual QA and a release build remain
necessary before rollout.
