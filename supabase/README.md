# Applying Database Updates

## Is my Supabase up to date? (Dec 2026)

Paste `check_install.sql` into the Supabase SQL editor and run it. It is
read-only and lists 30 steps with `installed` true/false. For every `false`,
apply that file from this folder, then every later file in the list, in order.
The World map, the online army, alliances and World/Alliance chat all need
steps 5–30. `scripts/test-world-sql.sh` installs the same chain on a throwaway
local Postgres and checks it (this list was verified to read all-true there).


## Troops-only attacks (Dec 2026)

Apply `world_troops_only.sql` after `world_campaign_logistics.sql` and the alliance
updates. Reinforcing an alliance objective then costs troops only (raids, duels and
expeditions were already free) and the operations snapshot advertises
`free_objectives:true`, so the client stops quoting a supply cost. Re-runnable.

## Player funnel counts (Phase 0, Nov 2026)

Re-apply `gameplay_analytics.sql` (it is re-runnable). It adds five events to the
allow-list — `tutorial_step`, `tutorial_skipped`, `hq_level_up`, `boss_order_go`,
`hq_locked_view` — and their buckets (`step_0`…`step_11`, `hq_2`…`hq_12`, tab and
feature names). Until it is applied the server silently drops these events; the
rest of telemetry is unchanged. Only signed-in players with analytics on send
counts; nothing is per-player.

Read the funnel in the Supabase SQL editor (service role):

```sql
select event, bucket, sum(count) as events
from telemetry_private.daily_counts
where event in ('tutorial_step','tutorial_skipped','hq_level_up','boss_order_go','hq_locked_view')
  and day >= current_date - 7
group by event, bucket
order by event, bucket;
```

Read it as drop-off: `tutorial_step step_N` falling sharply between two steps, a
large `tutorial_skipped` at one step, or `hq_level_up` thinning out at one level
marks where players stop knowing what to do. `hq_locked_view` counts views, not
players (one player can open a locked screen many times).

## Business funding for the World army (Phase 3, Nov 2026)

Apply `world_business_funding.sql` after `world_field_resupply.sql` /
`world_field_loot.sql`. It adds `public.world_business_funding(payload, request_id)`
and advertises `business_funding:true` in the campaign snapshot, which makes the
Treasury's "Fund from your businesses" panel appear. Per command: up to 5,000
credits and 200 supplies; per day: 10,000 credits and 400 supplies; the 20,000
treasury and 500 supply ceilings still apply. Retries with the same request id
return the first result.

## Home troops join the World army (Phase C step 1, Nov 2026)

Apply `world_home_transfer.sql` after `world_business_funding.sql`. It adds
`public.world_home_transfer(payload, request_id)`, a private `home_transfers`
ledger, and advertises `home_transfer:true`, which makes World › Recruit show
"Send troops from home". Payload `{ requested_at, troops: { <unit>: n } }`. Per
command: up to 200 troops; per day: 600; each unit needs its World Barracks
level and the World roster ceiling still applies. Retries with the same request
id return the first result. Nothing leaves the World army.

## World chat (Phase D step 1, Nov 2026)

Apply `world_chat.sql` after `world_operations.sql` and `comms.sql`. It adds
`public.world_chat_read(after_id)`, `public.world_chat_send(message_body,
request_id)` and `public.world_chat_report(message_id, report_reason)`: one room
per World, 1–200 characters, one message per 8 s and 20 per 10 minutes, no
repeat of the same text within a minute, the last 500 messages kept. Blocks in
`social_blocks` hide messages both ways; three different reporters hide a
message for everyone. Clients never read the tables directly.

Apply `world_alliance_help.sql` after `world_chat.sql`. It adds
`public.alliance_help_ask(job_id)`, `public.alliance_help_give(job_id)` and
`public.alliance_help_list()`: a member asks their alliance for help on one of
their own running World training, healing or construction jobs; each other
current member may help once, and each help takes the larger of 30 s or 2% of the
job's length off it (never past now), up to 10 helps per request. Helpers earn
nothing, and a player who leaves the alliance takes their requests with them.

Apply `world_chat_live.sql` after `world_alliance_help.sql`. It needs Supabase
Realtime (every hosted project has it) and refuses to install without it. A new
World or Alliance chat message sends a private Realtime broadcast to
`world_chat:<world id>` or `alliance_chat:<alliance id>` carrying only the new
message id; clients then read it through the normal functions, so blocks and
hidden messages still apply. An RLS policy on `realtime.messages` lets a player
join only their own World's and alliance's topics (`public.my_chat_topics()`).
A Realtime failure never blocks a message, and the apps keep polling as a
fallback.

**Tested:** `scripts/test-world-sql.sh` installs every migration in this folder,
in dependency order, on a throwaway local PostgreSQL 16 and runs
`supabase/tests/*.test.sql`. It never touches hosted Supabase. Apply to a staging
project before production.


Apply `world_march_recall_map.sql` after the world military updates to display
the turning point of newly recalled marches. The migration is repeatable and
does not change march times, balances, or existing jobs.

## Allied transport

Apply `world_supply_convoys.sql` after the current World Operations,
Army foundation and march recall updates. It preserves existing jobs and
continues using the existing scheduler. The updated app uses the
`world_command_snapshot` capability when available. The updated app
rechecks unavailable endpoints after a minute.
Find allies on the World Map to transport 10–100 supplies with a timed
escort. Barracks trains Logistics Crews and Armored Carriers for a dedicated
100-unit support roster. They use the existing training lanes, cancellation
and speed-ups. Undelivered cargo returns with its escort and waits for space
if the sender's supplies are full. Older app builds can still send their
legacy supply packages, with the same sender cooldown as convoys.
Allied estates can also accept one 30-minute defensive assignment from
Home Defense. The supporting formation adds up to 25% to an existing
garrison’s defense in newly launched raids. Allied troops staff the outer
defense posts and return safely. Revoking consent or leaving the alliance
ends the station. The owner can recall their convoy or reinforcement
from Army Command. Reports appear under Army Activity.

## Campaign logistics and combat

On a staging copy, apply `world_campaign_logistics.sql` after
`world_supply_convoys.sql` and the earlier Army migrations. The new
`world_campaign_snapshot` RPC advertises the campaign capability. Reapply
the campaign script after reinstalling an earlier military definition.
Verify with `node scripts/test-supply-convoys.mjs --campaign`.

- Treasury shows 120 base supplies per hour, up to 60 per hour from the
  verified business ledger, and upkeep of 0.12 per living combat unit per
  hour. Balance settles through queued events in order. Supplies stay
  between zero and 500. Shortages block new orders that require supplies.
- Business production counts approved property holdings and unassigned
  fleet units in enabled catalog entries. The optional business schema,
  reviewed adoption and approved catalog configuration are separate.
  Installing this migration does not switch cash, purchases or saves
  to a new economy. Ownership changes begin producing supplies when the
  military server next observes the verified holdings.
- Raiders unlock at Barracks 2 and Wardens at Barracks 3. Newly sent
  PvP marches use separate attack, defense, health and speed. The original
  battle rules still apply to already-dispatched jobs. Normal healing and
  reserve orders handle the new units.
- Choose an available general in each march planner. The same general
  cannot lead two concurrent formations. A mission keeps the rank and
  bonuses captured when it left. Automatic assignment uses the home general
  if available.
- Expedition formations can take up to 25 cargo specialists. Base silver
  capacity is 3,000 plus 40 per combat troop. Each Logistics Crew adds
  2,500 and each Armored Carrier adds 6,000. The slowest unit sets the
  march speed. Cargo specialists return with the formation after a successful
  or failed encounter.

Apply `world_campaign_activity.sql` after the campaign logistics migration.
It hides active encounter outcomes from legacy and campaign snapshots,
separates Battle Reports and Army Activity, and lists completed expeditions
in Army Activity.

An outbound expedition can turn back before reaching its site. Recall
frees the site immediately. The combat troops and cargo units remain
deployed until the return timer completes. A recalled expedition yields
no silver, items or general XP. Verify recall, site reuse, and the archives
with `node scripts/test-supply-convoys.mjs --campaign`.

## Field resupply

Apply `world_field_resupply.sql` after your campaign migrations. It exposes a
Treasury and mission planner option when the stockpile is below 50 supplies
and upkeep consumes all production. It exchanges 1,000 war credits for 50
supplies and records the exchange in the military journal. Requests are
safe to retry with the same request ID. The app reads support from the
campaign snapshot.

`node scripts/test-supply-convoys.mjs --campaign` verifies the migration
and exchange using an isolated database.

## Open campaign dispatch

Apply `world_campaign_dispatch.sql` after the campaign logistics and activity
updates. It adds 64 resource sites per world and advertises the updated rules
from the campaign snapshot. Raids, challenges and level-one expeditions use
zero supplies. Raid mobilization still spends military credits. Scouting,
convoys and high-level expeditions keep their supply costs.

`node scripts/test-supply-convoys.mjs --campaign` exercises the old and new
rules and verifies migration reapplication.

## Field loot

Apply the complete `world_field_loot.sql` after `world_campaign_dispatch.sql`.
The migration is transactional and repeatable. It preserves existing inventory,
balances and queued expedition rewards. The campaign snapshot supplies the
same drop table the server uses, so older deployments retain the existing loot
flow and the app shows exact percentages once the new migration is installed.

Raid and expedition launches spend zero war credits and zero supplies. Scouting,
alliance convoys, training and combat losses keep their existing rules.

New successful expeditions can deliver silver crates from mines, speed-ups
and assault orders from raider camps, general and protection items from ruins,
and crates and training orders from convoys. Camps, ruins and convoys guarantee
a signature drop on victory, subject to stack space. Defeats and recalls
grant no items. Winning player raids have a separate drop table for surviving
attackers on return, with one roll per opponent per 24 hours. Raid drops do not
come from the defender's inventory or vault.

`node scripts/test-supply-convoys.mjs --campaign` runs the migration and reward
settlement against a disposable PostgreSQL database.

## Army hospital safety

`world_triage_safety.sql` is an additive, repeatable update for an existing
military deployment. It treats missing casualty types as zero during hospital
admission. The same fix is included in `world_army_foundation_update.sql` for
installations applying that consolidated update. Test against a staging copy
first; changing these files does not update the hosted database. Do not rerun
the older `world.sql` over a newer installation, as it replaces later functions.

## Player Identity Update

Apply the complete `supabase/player_identity.sql` after the base and Community
schemas. It fixes duplicate-name signup handling, repairs missing profile/ID
rows, and provides an authenticated own-profile RPC. Existing names, public IDs,
progress, and military balances are preserved. Reapplying the base setup later
replaces the signup trigger; reapply the identity update after it.

The app falls back to the existing own-profile and social-ID endpoints until
this migration is applied. See `docs/google-play-review-access.md` for review
account provisioning. Never insert passwords directly into `auth.users` or ship
a service-role key in the app.

App code changes do not automatically update a hosted Supabase database.
Open the SQL Editor for the same project configured in the app and run the
complete scripts in this order:

The alliance discovery update is in `supabase/alliance_discovery.sql`. Apply it
after the existing `world.sql` and `world_operations.sql`; it adds applications
and authenticated directory RPCs without replacing existing alliances or
invitations. The updated app falls back to the existing invite flow if the RPC
is unavailable. Test the complete migration on a staging copy before applying
it to production. Do not reapply older versions of these scripts over newer
military migrations without checking their documented order.

1. `supabase_setup.sql` at the repository root (base tables and updated columns).
2. `supabase/comms.sql` (player handles, conversations, messages and moderation).
3. `supabase/social_hub.sql` (directory, friendship requests and friends-only messages).
4. `supabase/world.sql` (shared estates and server-owned military economy).
5. Enable Supabase Cron, then run `supabase/world_scheduler.sql` (offline job settlement).

For a project already running the current Community schema, only steps 4 and 5
are new for Shared World. Run the scripts as the project administrator, not from the app.
For an existing Shared World v1 deployment, reapply the complete updated
`supabase/world.sql` to install Military v2. Existing accounts, balances and
rosters are preserved. An existing World Cron job continues using the updated
resolver and does not need to be rescheduled. Refresh World after applying it;
the new app keeps military commands disabled until the server reports v2.
The social-hub update is transactional and supports reapplication. Existing
friendships and messages are not intentionally cleared by these scripts.

Legal casework, compliance reviews and planned crime operations use the existing
JSON game save. Save schema 32 is migrated by the app on local and cloud loads;
these gameplay systems do not need additional database tables or a SQL script.

No remote SQL has been executed by this coding session. Friends and chats will
not work until the Community scripts are applied. This does not convert the
client-authoritative main economy or local ghost battles into server-verified ranked gameplay.
Shared World has a separate verified military roster and resource balance.
See `docs/shared-world.md` for deployment, gameplay rules and release boundaries.

## Missing Community Tables

An error such as `relation "public.social_handles" does not exist` means the
required Community tables are absent in the selected project. `comms.sql`
creates player handles and blocks; `social_hub.sql` creates friendships. Run
both complete scripts, in that order, and rerun the complete `world.sql`.
Do not create an empty placeholder table or run only the failing World query;
the prerequisite scripts also install permissions and RPCs required by the app.

The World migration is wrapped in a transaction. A failed execution does not
commit its military changes; any earlier successful deployment remains intact.
If an SQL session explicitly reports an aborted transaction, run `ROLLBACK;`
before retrying. The dependent scripts now validate prerequisite tables before
making their own changes. These guards and recovery steps have not been
executed against a hosted database by this coding session.
## Connected Operations Update

For this update, apply the complete current files in this order:

1. `world.sql` (revision `military-v2-estates-20261003`)
2. `world_operations.sql`
3. `save_revisions.sql`
4. `gameplay_analytics.sql`

Base/Community prerequisites must already be installed. See
`docs/connected-operations.md` for first-install prerequisites and behavior.
Cloud save revision protection deliberately disables older clients' direct
upserts. Coordinate the database migration with the updated app deployment.
These new migrations have not been executed against hosted Supabase or tested
in this implementation pass.

## Player Estate Browser

Reapply the complete current `world.sql` for the player browser and public
estate economy fields. It adds `world_players` and bounded World activity
timestamps without resetting accounts or troops. The browser shows real,
enrolled players in the same World, nearest first, in pages of 24. Blocking
filters apply to region, search, and directory results.

Public net worth and lifetime earnings come from the existing cloud/leaderboard
record, not a verified business economy or a live military balance. No private
save blob, auth UUID, email, troop composition, or exact war chest is exposed.
Guests retain their local estate; multiplayer browsing requires sign-in and
World enrollment. No hosted SQL was run by this coding session.
