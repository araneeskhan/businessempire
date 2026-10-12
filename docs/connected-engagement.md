# Connected Gameplay Expansion

## Deployment

The client changes use save schema 39. Local and cloud saves share the new fields and normalization. Existing property holdings, leases, local Army archives, World accounts, and balances are retained.

Apply these SQL files in order in the same Supabase project already running the game:

1. `supabase/world_operations.sql` (updated): adds escort and sabotage to the existing objective system without resetting accounts or jobs.
2. `supabase/alliance_projects.sql` (new): private project, contribution, rally and RSVP tables; authenticated snapshot and command RPCs.

The existing dependencies are still required: the current `world.sql`, social handles/friends/blocks, and profiles. These scripts are transactional and may be reapplied. Do not run an excerpt of a function body. No production migration was applied during this implementation.

Old servers continue returning their existing objectives. The Legacy panel reports an unavailable extension until the new RPCs are installed. Local features do not require either migration.

## Venues

- Stadium: community cups and championship nights; ticket pricing, staffing/security, sponsorship and transport influence the forecast.
- Harbor: waterfront markets and export fairs; successful activities improve local conditions and freight reliability.
- Campus: funded research trials; efficient logistics reduces freight fuel by up to 15%, healthy buildings adds up to six occupancy points to new leases.
- Exchange: municipal financing or venture pitches with disclosed setback probabilities and capital-loss outcomes.
- Two bookings per venue per UTC day; two concurrent event teams. Fees, terms and outcomes are snapshotted at commitment. Reopening does not reroll a booking.
- A transport assignment consumes 40 fuel and reserves the fleet against freight, convoy and refit actions. Completion releases it automatically.
- Completion records income, district changes, XP and career progress once. District pulses decay with the elapsed time after an offline completion. Research and completed receipts persist.
- The stadium precision activity remains available under Match Day. Five successful hosted activities with 75% satisfaction unlock the Community Host profile distinction.

## Properties

Tenant fit-outs are separate from structural property upgrades. One specialization is installed per property type: accessibility, efficient utilities or premium interiors. Different tenant segments benefit differently. Fit-outs take time and affect the next signed lease, never retrospectively change existing terms.

Tenants can request service after five minutes. A funded visit or rent concession improves leased occupancy with a 98% cap. Ignoring the optional request adds no extra penalty. One renewal per lease becomes available in its final ten minutes and requires the agreed care policy plus 60% condition. Renewal keeps existing terms for an additional hour.

Advertising previews compare the selected new lease's forecast occupancy and incremental base rent with the campaign fee. Taxes, global bonuses and future district changes are excluded from that estimate.

## Supply Contracts

Four district orders refresh every 30 minutes. Each has a fixed quantity, payout, deadline and reliability requirement. Acceptance immediately reserves actual warehouse goods, fuel and an available fleet. The existing freight disruption system handles transit.

The preview includes catalog production inputs, current-price fuel, dispatch/insurance fees and estimated margin. Facility capital costs are excluded. Successful contracts improve linked district reputation. Unhandled uninsured disruption reduces payout by 20%; delivery after the contractual deadline reduces it by another 30%.

Cancellation is available during the first 15 seconds, provided the warehouse has space for the goods. Cargo returns, but fees and fuel remain spent. A cancelled offer cannot be accepted again during that round.

## Stories

The supplier, tenant, customs and procurement arcs now contain four decisions. Earlier choices shape later dialogue. Outcomes affect persistent contact trust, future quoted negotiation costs, reputation, government trust, freight reliability, district morale or legal exposure according to the story kind. Contact memory is bounded to six entries.

Existing two-stage saves continue from their current stage, preserving the paid response. New stories snapshot their total paid cost; expiration never adds an automatic fee. Completed stories feed the existing Events, Legal, Crime, HQ, dashboard and profile entry points.

## Verified Army

- Escort: infantry is required; infantry, armor and artillery contribute 5/10/2 base support. Logistics adds 5% per level. Casualties are 2% on success or 10% on failure.
- Sabotage: infantry and operatives are both required; support is 2 per infantry and 8 per operative. Armor and artillery cannot deploy. Casualties are 6%/16%.
- Both use existing server-owned troops, supplies, deployment slots, objective pooling, recovery and returning-credit settlement. No local resources are imported.
- Reports add a manually stepped debrief using recorded formation, power, counter, casualty, recovery and return values. It is not a simulated round-by-round replay and never rerolls combat.
- Intelligence displays observation age, expiry and qualitative freshness rather than claiming a probability that the garrison is unchanged.
- Local CEO events which spend offline Army supplies are not offered to signed-in World commanders. Their military operations use the verified objective system instead.

## Alliance Legacy

Alliances fund a three-level cosmetic landmark with verified military credits and supplies. Each level costs 1,500 credits and 300 supplies multiplied by its level, then takes one hour to construct. It does not grant stacking combat power or cash. Members see the shared landmark near their leader's estate on the map and can open its project panel there.

Contributions require 24 hours of membership and 20 trained troops. Daily per-account caps are 250 credits and 50 supplies, shared across alliances. Contributions are permanent and never paid out to another user. Commands are owner-authenticated, rate-limited, transactional and retry-idempotent; private tables reject direct client access.

Officers can schedule up to three rallies, aligned to 15-minute objective rounds. RSVPs do not reserve troops or deploy automatically. Contribution history and attendance are visible to alliance members.

## Presentation and Runtime

The expansion uses the existing UI3D controls, theme ink, vector buildings and small toasts. Completion updates are grouped in Notifications and Operations Record. Dashboard/HQ briefs link to tenant decisions, freight disruptions, stories and activity records. Property income drivers expose the current condition, district and lease multipliers using the same domain helpers as income calculation.

Local settlement uses the existing five-second game loop and offline/resume hooks. Queues and histories are bounded. Alliance snapshots poll only while an enabled, focused surface is in the foreground; unavailable extensions stop automatic retries. Map landmarks have no continuously running animation or new texture assets.

Focused regression tests were added for booking settlement, save/load, resource reservation, contract cancellation, branching stories, objective composition and debrief calculations. They were not run. Type checking, Android bundling, SQL execution and visual/device checks were also not run, per the user's request. Deployment and runtime behavior still need verification before release.
