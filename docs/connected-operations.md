# Connected Empire Operations

## Deployment

Existing databases: apply the complete updated `supabase/world.sql`, then
`supabase/world_operations.sql`, `supabase/save_revisions.sql`, and
`supabase/gameplay_analytics.sql`. Base, Community and social-hub migrations
remain prerequisites. The existing World Cron worker settles objective jobs
through the shared due-time resolver; no second scheduler is required.

Do not reapply an older World migration after enabling operations. This client
requires the save-revision migration for cloud writes: it does not fall back to
unsafe blind upserts. Older clients lose direct INSERT/UPDATE permission on
game_saves when the migration is installed. Plan that deployment accordingly.
No hosted SQL, app tests, bundling or visual checks were executed for this pass.

## Local Gameplay

Drawer / Empire Operations contains Tenants, Freight, Stories and Record.
The same desks appear in property details, transport, industry, Events and HQ;
Profile records and Portfolio expose career and operating exposure. Dashboard
notifications open pending story or freight decisions directly.

Lease portfolios apply to units owned at signature. Later purchases do not
inherit a signed lease. Sales reduce the covered count naturally. Rent and
tenant quality determine occupied yield; care and condition can reduce it.
Administration charges once, renewals wait for expiry, and offline income
splits at lease expiration and property handover/repair boundaries. Targeted
campaigns aid matching prospects, cannot overlap, and repeated audience
campaigns within thirty minutes have diminishing reach. No deposit is minted.

Freight reserves actual finished goods and consumes fuel plus fees on dispatch.
Three concurrent jobs, one per fleet. Matching active routes are required.
Insurance costs more but protects unattended cargo losses. Disruption rolls
are saved at dispatch; rerouting charges a fee and waiting delays delivery.
An unanswered disruption reduces uninsured payout, not the business wallet.
Delivery settlement removes the job before any subsequent tick can pay again.

Stories select from tenants, deliveries, smuggling exposure or current legal
cases. Two consecutive choices have funded costs, trust and reputation
consequences. Hard-line criminal/legal outcomes add evidence exposure to the
existing Risk Desk. Ignored stories close without automatically charging cash.
Prestige clears leases and active negotiations; delivery cargo commitments and
career records survive. Full reset clears all local operation state.

## Verified World Operations

Three objectives rotate every fifteen minutes per World: depot, reconnaissance
and extraction. Enrollment closes sixty seconds before resolution. Formations
reserve existing server troops, share normal deployment/roster limits, spend
server supplies, and return thirty seconds after resolution. Recon uses only
operatives; combat objectives use only frontline troops. Alliance formations
pool captured contribution power; independent formations must meet the target
alone. Each alliance or independent formation has its own team reward pool;
it is not a single shared pool for the entire World. Proportional reward shares are bounded by that pool and treasury
headroom including escrow. Combat losses follow displayed objective rates and
the existing hospital triage; no enemy-player troops are claimed as killed.

Alliances cap at twelve members, with leader/officer/member roles. Invitations
require an accepted friendship in the same World and reject blocked members.
Active reinforcement commitments prevent joining, creating, leaving or removal. Leadership can
be transferred; account deletion promotes the earliest eligible survivor.
Member chat is bounded, membership protected and rate limited, with blocking
and abuse reports. Reports are private to the database operator, not readable
by players. There are no alliance monetary transfers or player market listings.
Formation presets are three device-local preferences per public player ID.

## Saves and Telemetry

Schema 32 uses a single field list for local/cloud serialization and includes
previously omitted fuel, hubs, seized fleets, transport state, tax arrears,
auction escrow/listings, nemesis progression and season records. The server
checks expected revisions atomically and keeps five prior cloud snapshots.
Conflict resolution backs up both copies locally before applying a choice;
Profile exposes cloud version recovery and takes an additional local backup.
Military and social server state are never rolled back with local game saves.
Hydration accepts only the shared gameplay field whitelist; saves cannot replace
store actions or runtime flags. Duplicate freight commitments are rejected.

Gameplay telemetry batches twenty events with consent checked before queuing
and sending. Guests do not send; the server stores daily aggregate event/category
counts, not chat, balances, names or player IDs in the event data. A separate
private account budget limits authenticated event submissions. Missing telemetry
SQL cannot block gameplay. Existing Sentry remains the crash-reporting channel.
