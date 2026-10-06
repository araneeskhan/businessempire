# Shared World: Military v2

## Deployment

This change adds application code and SQL migration files. It does not execute
SQL against your hosted database. Apply these scripts in the same Supabase
project configured in `src/lib/supabase.ts`:

1. Existing `supabase_setup.sql`, `supabase/comms.sql`, and `supabase/social_hub.sql`.
2. `supabase/world.sql` as the SQL Editor's administrator role.
3. Enable Supabase Cron / pg_cron, then apply `supabase/world_scheduler.sql`.

For an existing v1 world, reapply the complete updated `supabase/world.sql`.
It adds columns and a private transaction journal without resetting accounts,
rosters, jobs or balances. An already-installed scheduler does not need to be
recreated. The app requires `military_version: 2` before enabling commands, so
an older deployment remains readable without displaying new quotes against old
server rules. Update the application alongside the database migration.

The named Cron job runs `public.world_tick()` every 15 seconds. Do not grant
this function to anonymous or authenticated clients. Authenticated reads and
commands also settle a bounded batch of due work, but Cron is necessary for
continuous progress while everyone is offline. Monitor its execution history
and failures in the Cron dashboard. No service key belongs in the application.

Official references:
- [Database function permissions](https://supabase.com/docs/guides/database/functions)
- [Supabase Cron setup](https://supabase.com/docs/guides/cron/quickstart)
- [PostgreSQL locking](https://www.postgresql.org/docs/current/explicit-locking.html)

## Access and integration

- Dashboard drawer / World briefing, Army War Room, HQ Command, Profile Account,
  and the notification inbox link to the same world interface.
- Signed-in players use one Army Command from the Army tab and map/Dashboard
  links. Command, Training, Development, Medical, Treasury, Joint Operations and
  Reports share the verified snapshot and roster. The map remains available
  inside Army; modal map entry points route military management into the Army
  tab rather than rendering a second console. Offline campaign saves remain
  accessible through a clearly labeled archive and never fund ranked actions.
- Community profiles and conversations can visit an estate. World messages
  open the target conversation; the existing accepted-friend requirement stays.
- Guests see their local property estate only. No simulated person is presented
  as an online player, and guests cannot perform online military actions.
- Enrollment is explicit and idempotent. It grants one server-owned estate and
  a starter force, 3,000 military credits, and 300 supplies per account.
- Shared-world enrollment does not reset the local empire. Local prestige and
  local reset do not recreate the starter military grant.
- Owned property types automatically publish a cosmetic skyline of up to six
  types. This is client-asserted appearance, NOT verified economic ownership.
  The server never imports local cash, income, troop counts, or cloud JSON into
  competitive balances. Public funding tiers describe military credits, not net worth.

The map uses property artwork, sector and power labels, an overview minimap,
and Estates/Allies/Contested layers. Home and the selected estate remain visible
under filtering and the 120-marker render budget. Gesture updates use bounded
translation; region queries remain debounced and viewport-bounded. Web hit
targets are separate from SVG artwork so accessibility roles do not replace
SVG groups with invalid HTML buttons. Native SVG interaction is retained.

## Rules

| Rule | Value |
|---|---|
| World grid | 96 x 96, up to 4,000 enrolled accounts per world |
| Roster capacity | 1,000 + 250 per Barracks level above 1; includes queued, deployed, wounded and healing troops |
| Training slots | 2 + floor(Barracks level / 2) |
| Treatment slots | 1 + floor(Hospital level / 2), separate from recruitment |
| Hospital beds | 100 + 100 x Hospital level; wounded and treatment jobs occupy beds |
| Development slots | One timed facility or research project |
| Batch size | 1-100 |
| Deployment slots | 3 + floor(Logistics level / 2), including returning troops |
| March size | 1-250 |
| Incoming mission cap | 6 outbound missions per target |
| Travel | Base 6 seconds per tile, bounded to 30-900, then -4% per Logistics level, minimum 15s each way |
| Military credits | +10/minute, maximum 20,000 including reserved loot in transit |
| Supplies | +2/minute, maximum 500 |
| Starter shield | 24 hours |
| Raids | Off by default, both players must opt in |
| Raid commitment | At least 24 hours; dispatch extends both participants' commitment |
| Power bracket | Larger total military power <= max(100, 2 x smaller power) at dispatch |
| Repeat-target cooldown | 10 minutes per mission type |
| Raid loot | Min(500, 8% of target war chest, surviving carry capacity, recipient headroom) |
| Failed raid reparations | Min(250, 4% of attacker's available treasury, defender headroom), paid to defender |
| Post-raid shield | 10 minutes from arrival |
| Friendly challenges | Opt-in exercises, no casualties, loot or ranked wins |
| Spy reports | Recorded garrison, military credits, forts and defensive doctrine, valid for 10 minutes |
| Report retention | Completed jobs and their reports retained for 60 days; newest 30 fetched |
| Treasury journal | Costs and battle transfers; newest 30 fetched, 60-day retention |
| Command budget | 20/minute and 200/day per account |

Troops reserve immediately on dispatch and return only after the return leg.
Training and treatment add troops only on server completion. Operatives cannot
join combat formations. The at-home roster is the actual defending garrison;
deployed troops cannot also defend. Detected spy missions lose operatives and
notify the target; successful spies are private to the sender. Incoming spy
composition is never exposed through the public region API.

Combat v2 is a dedicated, deterministic military model, not the existing local
hero/research simulation. Infantry counters artillery, armor counters infantry,
and artillery counters armor. Fort levels add 8% defense each. Ties favor defense.
Counter bonuses are min(infantry, enemy artillery) x 1.2, min(armor, enemy infantry)
x 3, and min(artillery, enemy armor) x 3, applied before side multipliers.
The winner casualty fraction is 8% + 12% x min(1, loser power / winner power).
The loser fraction is min(75%, 30% + 25% x min(2, winner power / loser power)).
Stance and defensive pressure modify these fractions, bounded to 100%, rounded
up per participating class. Up to 70% of casualties, rounded down per class, enter
hospital beds, admitting armor, artillery, infantry, then spies. Overflow dies;
treatment does not free a bed until completion. An undefended target inflicts
no attacking casualties.
Defending operatives neither contribute front-line combat power nor suffer front-line casualties.
Reports include adjusted attack/defense power, multipliers, paid costs, permanent
deaths, wounded troops, enemy deaths, pending loot and combat version. Friendly
challenges reserve attacking troops and supplies, but do not modify either
side's troops at resolution. Higher-level local heroes/research do not silently
grant unverified multiplayer advantages.

### Training, research and doctrine

Barracks level 1 recruits infantry; level 2 unlocks armor and operatives; level 3
unlocks artillery. Starter/legacy units remain usable even below their recruitment
gate. Recruitment costs 20/65/50/40 credits per infantry/armor/artillery/operative,
with base training times of 4/9/7/8 seconds per unit. Each Barracks level above 1
reduces recruitment time by 10%; Logistics reduces it another 3% per level.
Treatment costs 40% of recruitment and takes half the base training time, reduced
by 8% per Hospital level above 1. Minimum training/treatment duration is 3 seconds.

Facilities start at level 1 and cap at 5. Barracks/Hospital/Fort upgrades cost
600/500/400 x current level squared and take 60/45/45 x current level seconds.
Weapons/Armor/Logistics research starts at level 0, caps at 5, and requires
Barracks level 2. Their upgrades cost 600/550/500 x next level squared and take
90/90/75 x next level seconds. All costs are debited atomically at queue entry;
completed levels, not pending projects, confer benefits.

Weapons grants +6% attack per level. Armor grants +6% home defense per level.
Attack multipliers are captured at dispatch; defensive facilities/research and
doctrine are evaluated at arrival. Public power is the ready plus deployed base
roster power x (1 + 4% Weapons level + 4% Armor level), rounded, plus 20 per Fort
level. Wounded, treatment and ungraduated recruits contribute no power. Ready
power omits deployed forces and the fixed fort score; combat power additionally
uses unit counters, the appropriate side's research and stance/doctrine.

| Attack stance | Attack | Own casualties | Carry | Supply cost |
|---|---|---|---|---|
| Balanced | x1 | x1 | x1 | x1 |
| Assault | x1.15 | x1.2 | x1.05 | x1.2 |
| Cautious | x0.92 | x0.8 | x0.8 | x0.9 |

Fortified defense adds 8% defense, reduces own casualties 15%, but reduces enemy
casualty pressure 15%. Counterattack sacrifices 4% defense and takes 10% more
own casualties while inflicting 20% more enemy casualty pressure. Balanced has
no additional doctrine adjustments. Unexpired spy reports enable a clearly
labeled estimate, not a guaranteed result or a live enemy roster feed.

### Military cash flow

Raid mobilization costs 15 + 2 x infantry + 6 x armor + 4 x artillery credits.
Reconnaissance costs 5 + 5 x operatives. Exercises have zero credit mobilization
cost, but all missions consume supplies. Base supplies are max(5,
ceil((ceil(troops / 3) + ceil(travel seconds / 30)) x Logistics factor x stance
factor)), where Logistics saves 5% per level and operatives ignore attack stance.
Paid costs are not refunded on recall.

Victory loot is removed from the defender at resolution and reserved in the
returning job. It is not spendable until return. Funding and subsequent loot
respect reserved headroom, so delivery cannot overflow the 20,000 credit cap.
Failed raid reparations are a real transfer to the defender, not just a report
label. Journal entries record recruitment, treatment, upgrades, dispatch and
battle transfers; passive minute-by-minute funding is intentionally not logged.
Career recruitment, casualty and cash totals start accumulating with v2;
historic v1 costs/casualties are not reconstructed. Existing win/loss counters
and troops are preserved. Legacy active missions retain their deadlines and
rosters, use their saved multiplier (v1 default x1), and settle under v2 rules.

At arrival, the server rechecks target availability, blocks, duel consent and
raid protection. An unavailable target recalls the mission without returning
spent supplies. Raids never destroy business properties or take the main wallet.
Income and military funding are deliberately separate until business actions
also become server-authoritative.

## Consistency and privacy

- All military tables are in `world_private`, with RLS enabled and direct client
  access revoked. Public RPCs explicitly check authenticated ownership.
- Commands lock account pairs in UUID order. A resolver advisory lock and due-time
  ordering serialize settlements, including offline catch-up and return legs.
- Each command has a retry receipt bound to its action and entire payload. Network
  retries reuse the same ID and server-adjusted request timestamp. New requests
  expire after 24 hours; receipts are retained seven days. An expired original
  request cannot replay after cleanup.
- Player codes, not auth UUIDs, are sent to the map. Region responses omit exact
  credits, garrison, wounded troops, auth identifiers and save payloads.
- Exact scouting information is private. Timestamped historic reports are not a
  live opponent-state feed; the UI hides expired intelligence details.
- Report-read cursors are local, keyed by authenticated account. No authoritative
  roster or funding is persisted in the editable game save.
- Current world search and combat are scoped to the player's world. There is no
  world migration, cross-world combat or cross-world map browsing in v2.

## Device and server budget

The map uses the installed SVG / Animated stack, not a new WebGL renderer or a
map SDK. Pan and pinch move an existing layer without rebuilding React on each
gesture event. The region settles after a gesture and is debounced before fetch.
Only a bounded nearby rectangle is requested, with at most 120 estate markers;
dense views simplify nonselected buildings, and terrain uses one reusable street
pattern plus at most 100 park tiles. The minimap represents the current region,
not a full-world population download. Route dots update every five seconds;
countdowns subscribe in small rows, not the map root. No permanent animation loop.

While World is open and its host screen is focused, snapshots refresh every 15
seconds. Region fetches only run on the Map tab in the foreground; search is
debounced and limited to 20 results. App backgrounding pauses polling. Closing
World unmounts the map and stops polling. Reports use a windowed FlatList.
Network calls time out after 12 seconds. Dashboard/HQ/Profile read an in-memory
last-synced summary, without adding background network polling or global game ticks.
They are not push notifications or guaranteed live incoming alerts while World is closed.
The live World session groups newly received completion/battle reports into
1.5-second toasts. Timers subscribe only in visible operation/intel/protection
rows, and the military briefing outside World adds no polling or countdown loop.

The worker settles at most 200 phases per invocation; backlog deliberately blocks
affected commands instead of letting them operate on incomplete troop state.
Queue, region, owner-history and retention queries have indexes. Monitor due-job
lag, Cron failures and database load before expanding population limits. This is
an initial single-database asynchronous world, not a claim of unlimited scalability.

## Release boundary

No tests, typecheck, Android bundling or visual/device checks were run for this
change, per the user's request. The SQL has not been applied remotely. Performance
budgets are implementation limits, not measured device benchmarks.

Before public competitive play, verify with two real accounts: enrollment retries,
training deadlines, double dispatch, concurrent raids, troop conservation,
signed-out access, intel isolation, blocks, raid toggles, lost-response retries,
offline completion and Cron backlog. Then verify light/dark modes, small phones,
pan/pinch, keyboard layout, screen-reader labels, backgrounding and reconnects.
Do this in a staging project before enabling public raids.

Not included in v2: alliances, reinforcements, territory occupation, trade convoys,
seasons, push delivery or server-verification of the main business economy.
Existing local leaderboards and ghost battles are not converted into verified rankings.
