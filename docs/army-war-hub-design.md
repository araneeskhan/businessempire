# Army / War Hub Design

Status: design proposal, not a deployed migration. Reviewed against repository code on 2026-10-18.

2026-10-27 extension: larger online training cohorts, silver-mine expeditions, inventory, speed-ups and peace treaties are implemented in the additive `world_army_expansion.sql` migration and the client. Activation requires applying that migration. See `army-expansion.md` for current rules and deployment checks. The other proposed ownership and reinforcement work below retains its existing status.

Implementation update: the user approved moving actual business ownership and purchases server-side, rather than introducing separate logistics contracts. The first increment adds reconciled troop-state summaries, interactive online unit cards, facility comparisons and a staged ownership-migration foundation. Purchase/income cutover, supply production, inventory and reinforcement extensions are not activated. See `business-authority-migration.md` for the migration gate and remaining work.

Continuation: the complete property/fleet catalog, transactional staged purchases/upgrades and bounded baseline settlement now exist. The user chose full-cloud one-time grandfathering, implemented with private full-save preservation and no partial grants. The shared map now has coordinate-stable illustrated terrain, automatic protected estates and global cross-world discovery; see `shared-world-map.md`. These additions do not activate the unfinished business-economy cutover or expand cross-world combat.

## Scope And Decisions

Keep one server-authoritative online army, plus the explicitly labeled Offline Campaign Archive. The repository already separates these: online military version 3 has infantry, armor, artillery and spies; the local campaign has seven classes and richer individual combat stats. Do not import a local army into ranked play. **Why:** local saves and clocks are editable, while other players need trustworthy outcomes.

Recommend real-player attacks only with explicit opt-in, clearly labeled NPC campaigns for safe practice, and real authenticated accounts for friends, alliances and messaging. Guests can play locally but cannot impersonate online participants. **Why:** players should know whether a decision risks permanent losses or affects another person.

Keep the business wallet, properties and every vault balance outside raid loot. Only verified military credits can be looted. Supplies must ultimately come from properties and fleet operations, as requested. The economic verification bridge described below is a release dependency, not something the client may assert.

### Player Experience And Troop Cards

- Open Army on a compact command overview: Ready, Training, Deployed and Wounded, followed by one relevant action. Incoming attacks take priority. **Why:** players need their situation before a wall of controls.
- Show total living army and a type-by-state breakdown. Total living = home + deployed + stationed + wounded, including those healing. Training is prospective, not already living; dead is a separate lifetime statistic. **Why:** totals must reconcile without double-counting.
- Distinguish formation attack, home defense and roster base power. Public profile power is an index, not a promise of battle strength. **Why:** terrain, walls, research and available troops change the actual result.
- A troop detail view uses original character/unit art, role, unlock requirement, counts by state, real power, training cost, training duration and mission carry contribution. Selecting an upgrade shows current and quoted next values. **Why:** the reference images are useful for information hierarchy, not for copying art or inventing statistics.
- Online cards initially cover the four existing verified types. The offline seven-class catalog can display its existing attack, health, defense, speed and range. No fake critical chance, rarity or locked skill slots on a unit whose battle model does not use them. **Why:** every number should affect play.
- Use existing light/dark materials, localized labels, native script fonts, 44-pixel minimum controls, reduced-motion support and a scrolling detail body. Phone cards use two columns where labels fit and one column on narrow layouts; tablets can use three. RTL mirrors controls, not physical world coordinates. **Why:** the same system must remain understandable on small screens and in every supported language.

## 1. Data Model

All authoritative records live in Supabase. Zustand stores owner-scoped read models, countdown projections and temporary input. Existing names are retained where possible; proposed records are explicitly marked New. IDs are UUIDs unless stated otherwise; timestamps are UTC `timestamptz`.

### Military And Economy

| Entity | Fields / invariants | Storage / authority | Why |
|---|---|---|---|
| World, existing | id, size, created_at; unique occupied coordinates; existing 96 x 96 grid and admission limit | Supabase `world_private.worlds`; client caches active world | Partition populations without unlimited marker rendering |
| Military account, existing | user_id, world_id, player_code, x, y, credits, supplies, home troop counts, wounded counts, barracks/hospital/fort levels, weapons/armor/logistics levels, home reserves, raid opt-in, commitment/shield timestamps, duel preference, wins/losses, regeneration checkpoint | Supabase `world_private.accounts`; private snapshot in worldStore | One owner and balance source for every command |
| Unit catalog, versioned | unit_id, combat_version, name/art/localization keys, base power, training credits/supplies/time, carry contribution, unlock rules, cap | Server rules; client mirrors for display, never pricing authority | A patched client cannot create cheap or overpowered troops |
| Facility/research catalog, versioned | key, level, requirements, cost, duration, effect, rule_version | Server configuration; client read mirror | Upgrade descriptions and actual mechanics must agree |
| Job, existing extended | id, owner_id, kind, state, version, army counts, target_id/world/coordinates, started_at, finish_at, rule_version, committed modifiers, paid costs, loot escrow, result/report reference | Supabase `world_private.jobs`; existing `due_at` is exposed as `finish_at`, not a duplicate timer | Immutable commitments and version checks make retries safe |
| Troop inventory, existing | home[type], wounded[type]; counts nonnegative; queued/deployed derived from jobs; stationed derived from reinforcement records | Existing account JSON counts, not one row per soldier | Counted stacks are cheaper and easier to conserve |
| Hospital treatment | owner, job_id, patients[type], started_at, finish_at, paid costs | Existing heal jobs; patients remain in wounded occupancy until completion | Starting treatment must not free beds early |
| Reinforcement attachment, New | id, owner_id, host_id, alliance_id_at_dispatch, army, arrival_at, state, originating/return job IDs, version | Supabase private table; owner and host get authorized views | Troops remain the sender's property while stationed elsewhere |
| Verified supply source, New | id, owner, source_kind property/fleet, server-owned source_id, productive capacity, rate, source_version, effective_at, last_settled_at, active/reserved state | Supabase private ledger; local UI mirrors it | Property/fleet-derived supplies cannot trust edited local ownership |
| Resource journal, existing extended | id, owner, command/event ID, effective_at, resource, delta, balance_after, reason, related job/source | Supabase `world_private.journal` | Audits, recovery and conservation checks need a durable trail |
| Inventory item catalog, New | item_id, effect_kind, duration/value, compatible job kinds, stack/cap rules, rule_version | Server catalog with localized client descriptions | A speed-up cannot become an arbitrary timestamp edit |
| Inventory stack/grant, New | owner, item_id, quantity, grant_source, unique source_receipt, expires_at, version | Supabase private inventory and grant ledger | Duplicate ad, purchase or reward callbacks cannot mint items twice |
| Active effect, New | id, owner, effect_kind, magnitude, starts_at, expires_at, stacking_rule, originating_item/command | Supabase; client countdown | Shield/boost timing must survive app closure and clock changes |
| Battle report, existing extended | id, owner, battle_id, perspective, occurred_at, combat_version, participants, coordinates/terrain, committed armies, powers/modifiers, casualties by type, admitted wounded/dead, loot/escrow/return time, read_at | Supabase `world_private.reports`; private cached report list | Players need an explanation, not only a victory label |
| Command receipt, existing | request_id, owner, action, payload hash, created/expiry timestamps, stored result | Supabase `world_private.commands` | Repeated taps and network retries must produce one mutation |

### Social And Local Presentation

| Entity | Fields / invariants | Storage / authority | Why |
|---|---|---|---|
| Public player summary, existing | code, display/empire name, avatar, coordinates, verified military index, permitted cosmetic properties, last activity, public wealth tier | Supabase public RPC projection, not raw account rows | Do not disclose vault balances, private garrisons or exact offline presence |
| Friendship, existing | requester, recipient, requested/accepted status, created/responded_at; canonical pair unique | Existing social schema and request/respond/remove RPCs | Mutual acceptance prevents invented friendship privileges |
| Alliance, existing | id, world_id, name, created_at, optional settings | Existing operations schema | Keep established IDs and cooperative projects |
| Alliance membership, existing extended | user_id, alliance_id, leader/officer/member role, joined_at, pending_departure_at | Server; one membership per player | Explicit roles and departure state prevent friendly-fire exploits |
| Alliance invitation, existing | alliance, invited player, inviter, expiry, consumed status | Server | Invites must expire and cannot be replayed |
| Alliance message, existing | id, alliance_id, sender, body, sent_at, moderation/deletion marker | Existing alliance_messages; membership-checked queries | Alliance chat stays separate from the inbox |
| DM thread/message, existing | canonical participant pair, thread ID, sender, body, kind, sent_at, recipient read checkpoint | Existing social_threads/social_messages | Existing friend requirements, blocking and reporting remain enforced |
| Inbox notification, New | id, owner, kind system/DM-reference/invite/battle, related entity ID, created_at, read_at, expires_at, dedup_key | Supabase; owner-only read/update | One inbox can link to events without copying entire chat histories |
| Safety records, existing | blocker/blocked pair; report ID, reporter, target/message, category, timestamp | Existing social_blocks/social_reports | Social features need abuse controls from the start |
| Formation preset, existing client preference | owner code, name, unit ratios/counts, version | Device storage scoped by account; server validates loaded formation | Presets are convenience, never permission to deploy unavailable troops |
| UI state | selected unit, tab, quantity draft, camera, filters, read-model server offset, loading/error state | Local only, not game economy save | Interface actions should be immediate and harmless |
| Offline campaign archive | local seven-class army, heroes, research, supply balance, local reports/timestamps | Existing gameStore/cloud game save, explicitly unranked | Preserve previous progress without granting multiplayer assets |

**Economic bridge, decided:** move actual business ownership and purchases server-side; do not substitute logistics contracts. Currently properties/fleet are still client-managed, while online supplies regenerate in a separate verified economy. The staged private ownership schema does not activate the cutover. Before replacing regeneration with production, finish authoritative income, spending, acquisition and assignment actions. Settle production at source changes, mission departure/return and cap boundaries. Do not accept `propertyCount`, `fleetCount` or `elapsedSeconds` from a game-save upload as proof. **Why:** a secure military cannot be funded by editable JSON. Follow the gates in `business-authority-migration.md` before enabling this bridge.

## 2. Troop State Machine

Stacks move atomically under account locks. Invariant per type: recruited = living + permanently dead; living = home + marching + stationed + wounded. Training reservations are excluded until graduation. Healing is a substate of wounded, returning is a substate of marching, and stationed is a home-away-from-home substate presented under Deployed.

| Transition | Trigger and guard | Why |
|---|---|---|
| Unrecruited -> Training | Server validates unlock, cost, roster capacity and queue slot, then debits resources | Prevent free or over-cap recruitment |
| Training -> Home | Graduation effective timestamp reached; add the batch exactly once | Offline completion must not require an open app |
| Training -> Cancelled | Explicit cancellation policy; release reservation and issue permitted refund | No refund plus graduated troops |
| Home -> Marching outbound | Valid dispatch; deduct the exact formation from home and pay mobilization/rations | Deployed soldiers cannot also defend at home |
| Marching outbound -> Marching returning | Recall before arrival, invalid target, friendly challenge, or surviving battle | No instant return or duplicated deployments |
| Marching outbound -> Wounded / Dead | Casualties at battle; server triage determines allocation | Losses and hospital capacity share one transaction |
| Marching outbound -> Stationed | Allied reinforcement arrives and membership/host checks pass | Stationed ownership must remain with sender |
| Stationed -> Wounded / Dead | Participates in host defense; per-owner triage | Allies cannot donate ownership or use another owner's beds implicitly |
| Stationed -> Marching returning | Recall, allowed departure, host removal or invalid alliance | No stranded troops or immediate hostile conversion |
| Home -> Wounded / Dead | Home defense resolves | Offline defenders follow the same rules as online defenders |
| Wounded waiting -> Wounded healing | Treatment accepted; pay costs and reserve heal slot | Patients cannot fight while healing |
| Wounded healing -> Home | Treatment completes once | Recovery conserves units |
| Marching returning -> Home | Return timestamp reached; release formation and escrow once | Captured credits are not spendable before delivery |
| Dead -> none | Terminal; no revive action in this release | Permanent losses must mean what the UI says |

Wounded admissions initially use the existing instantaneous medical-evacuation abstraction at battle time. Show this honestly; a later medical-return mechanic requires an additional transport job, not a hidden delay.

## 3. Timers And Offline Progress

Use server `started_at` and `finish_at` for training, healing, upgrades and each march leg. The existing SQL field is `due_at`; normalize it at the API boundary. Capture duration and relevant modifiers when the job starts. **Why:** upgrading logistics tomorrow must not retroactively shorten yesterday's march.

Client countdown = max(0, finish_at - estimated_server_now). Estimate server time from responses plus monotonic elapsed time; the device clock is display-only. At zero show resolving until a server snapshot confirms the result. **Why:** a countdown is not authority to award soldiers.

Use the existing server worker/`world_tick`, including its bounded due processing, even when nobody opens the app. On reconnect, request a canonical snapshot after due processing. Process logical events chronologically; define ties by effective timestamp, event priority and ID, with facility completion before a battle at the same instant. Catch-up must not resolve an old attack against a later army. Stop accepting affected commands while a backlog prevents an accurate snapshot. **Why:** delayed workers cannot change history or create different outcomes based on who signs in first.

Training queues are FIFO per lane; a successor's logical start is the predecessor's finish. Heal jobs continue occupying beds. March arrival resolves one transaction, then creates a return phase with its own finish timestamp. Credits remain escrowed during return. Offline duration does not generate additional loot.

Existing travel uses coordinate distance, rounded to 6 seconds per tile, clamped to 30-900 seconds before logistics, then a 15-second minimum after its bonus. Preserve the existing quote function and server implementation together. **Why:** map estimates must match dispatch pricing and arrival.

Production catch-up integrates verified property/fleet source rates only over their active windows, capped by storage. A fleet reserved on a mission cannot simultaneously produce the same logistics allocation. **Why:** offline time must neither lose valid supply production nor multiply it.

Speed-up use locks the item and job, settles anything already due, checks job version, consumes one item and adjusts finish_at atomically. Seconds beyond zero are discarded, not refunded. Already-finished jobs consume nothing. **Why:** double taps and arrival races cannot duplicate troops or rewards.

## 4. Battle Formula, Loot And Reports

Retain the current versioned power-based online resolver initially. Do not pretend this is the offline HP-by-round model. Friendly challenges have no casualties or loot. Spies use reconnaissance rules and are excluded from frontline losses.

For each combat formation X against Y:

```
counter(X,Y) = min(X.infantry,Y.artillery)*1.2
             + min(X.armor,Y.infantry)*3
             + min(X.artillery,Y.armor)*3
A = (terrain_power(attacker) + counter(attacker,defender)) * committed_attack_multiplier
D = (terrain_power(defender) + counter(defender,attacker))
    * (1 + 0.08*fort_level) * (1 + 0.06*armor_research)
    * defense_posture * terrain_cover
Attacker wins only when A > D; ties favor the defender.
Winner loss fraction = 0.08 + 0.12*min(1, loser_power/max(1,winner_power))
Loser loss fraction = min(0.75, 0.30 + 0.25*min(2,winner_power/max(1,loser_power)))
```

Apply the existing stance casualty multiplier and defender pressure modifier, then `ceil(count * fraction)` per class, clamped to that class's count. An undefended target inflicts no attacker casualties. Walls multiply D only, never A. **Why:** deterministic, inspectable rules make formation choice meaningful and prevent rounding-dependent client outcomes.

For each side and class, potential wounded = floor(casualties * 0.7). Admit within free beds in the existing order armor, artillery, infantry; the rest are dead. Treatment patients still occupy beds. Reinforcement injuries use the owner's hospital. **Why:** admission priority is deterministic; allies cannot silently spend the host's medical capacity.

Loot from a successful raid is:

```
max(0, min(500, floor(defender_military_credits*0.08),
           floor(attacker_combat_survivors*8*stance_haul),
           20000-attacker_credits-existing_loot_escrow))
```

Debit the defender at battle; credit the attacker only after the return. No supplies, business cash, property, vault funds or premium currency are lootable. The existing failed-raid reparation is bounded by 250 credits, 4% of attacker credits and defender headroom; retain it unless explicitly rebalanced and versioned. **Why:** no theft from protected savings and no printing money through return retries.

### Worked Example

Plains, balanced stances, no research; defender fort level 2. Infantry base power 4, armor 11, artillery 8. Plains multiply armor contribution by 1.15 for both sides.

| Input / result | Attacker | Defender |
|---|---|---|
| Starting force | 80 infantry + 20 armor = 100 | 60 infantry + 10 armor + 10 artillery = 80 |
| Base power before terrain | 540 | 430 |
| Power after terrain | 573 | 446.5 |
| Counters | 72 | 60 |
| Effective power | 573 + 72 = 645 | (446.5 + 60) * 1.16 = 587.54 |
| Result | Wins | Defends unsuccessfully |
| Loss fraction | 0.18930977 | 0.57444940 |
| Casualties after per-type ceiling | 16 infantry + 4 armor = 20 | 35 infantry + 6 armor + 6 artillery = 47 |
| Survivors | 64 infantry + 16 armor = 80 returning | 25 infantry + 4 armor + 4 artillery = 33 home |
| Free beds | 8 | 20 |
| Wounded admitted | 2 armor + 6 infantry = 8 | 4 armor + 4 artillery + 12 infantry = 20 |
| Permanent deaths | 12 | 27 |

Conservation: attacker 100 = 80 + 8 + 12; defender 80 = 33 + 20 + 27. **Why show this:** casualties include wounds; players must not subtract wounds twice.

Coordinates (10,10) to (13,14) are five tiles apart. With no logistics bonus the outward and return legs are 30 seconds each. Departure 10:00:00, battle 10:00:30, return 10:01:00. Mobilization costs 295 military credits and 35 supplies under the neutral existing quote. Attacker credits after payment: 1,200; defender credits: 5,000. Loot = min(500,400,640,18800) = 400. Defender immediately has 4,600. Attacker retains 1,200 spendable plus 400 escrow, becoming 1,600 on return. A 20,000 vault balance stays exactly 20,000.

The report stores combat version, both perspectives, event times, coordinates, terrain, formations, base/counter/modifier breakdowns, survival, casualties, admitted wounds, overflow deaths, paid costs, loot and delivery state. Exact defender details are private to participants; scouting for outsiders remains bounded/aged intelligence. **Why:** reports explain outcomes without turning the public map into free intelligence.

## 5. Connections To Existing Systems

| Existing system | Integration | Why |
|---|---|---|
| Properties | Verified productive ownership feeds military supply-source rates; settle before ownership/upgrade changes | Preserve the requested economic connection without trusting local counts |
| Fleet | Verified freight assignments deliver supplies; committed vehicles/capacity cannot also earn the same route income | Logistics should involve an actual opportunity cost |
| Inventory | Server grants/consumes speed-ups, shields and boosters with receipts; server quotes show compatible jobs | Items must have understandable effects and secure consumption |
| XP/goals | Emit one completed-job/battle event; award verified military XP once; local business XP remains explicitly separate until authoritative bridge exists | Retries and offline catch-up must not farm rewards |
| Tick engine | Existing local tick drives offline campaign and UI refresh; server worker resolves shared-world events | Opening a screen cannot determine an offline battle's winner |
| Cloud saves | Save local campaign/presentation separately; online army is reloaded by account ID, not restored from uploaded game JSON | Loading an old cloud save must not roll back PvP casualties |
| Friends/alliance | Reuse existing social RPCs and membership; new reinforcements attach to existing alliance IDs | Avoid duplicate identities and conflicting friendship lists |
| Map | Existing coordinate camera, region paging and 120-marker budget; search and player browser locate offscreen estates | A world can contain thousands of players without rendering them all at once |
| Ads/purchases | Optional item grants only after verified, idempotent server receipt; no direct client `quantity += 1` in ranked inventory | A fabricated ad completion must not create PvP resources |

## 6. Server Versus Client

**Server validates:** authenticated identity, account/world membership, idempotency/payload hash, catalog version, integer quantities, unlocks, all costs/caps, queue slots, troop reserves, target existence, distance, shield/PvP commitment/brackets/cooldowns, alliance/friend rules, hospital occupancy, arrival-time target protection, casualties/loot, reinforcement ownership, inventory grants/consumption, social roles/rate limits and report visibility. Use private tables, narrowly scoped RPCs, explicit auth checks, fixed search paths and deterministic lock order. Never ship a service-role key. **Why:** every input affecting someone else's assets is adversarial.

**Client owns:** navigation, selection, formation drafts, cached snapshots scoped to user, map camera, localized names, count formatting and countdown estimates. It may forecast but must label estimates and refresh server quotes before commit. **Why:** these improve responsiveness without giving the device economic authority.

Commands carry request ID, expected entity/job version and catalog version, never trusted prices or combat multipliers. A retry returns the recorded result. Account locks are acquired in stable UUID order; workers and commands share locking. **Why:** a valid individual command can still cheat through concurrency unless the transaction is atomic.

## 7. Build Order

| Module | Depends on | Exposes next | Acceptance gate / why |
|---|---|---|---|
| 1. Canonical contracts and migration audit | Existing world/social schemas | Versioned DTOs, capability flags, troop conservation helpers | Preserve all old armies; staged migration reapplication and old-client rejection |
| 2. Verified supply bridge | 1 and approved business/fleet authority model | Source settlement, supply quote/debit/journal | Cannot ship property-derived ranked supplies until ownership is verifiable |
| 3. Barracks and treatment scheduler | 1-2 | Start/cancel/finish train/heal jobs, queue snapshots | Boundary-time, cap, retry and offline catch-up tests |
| 4. Army overview and troop detail cards | 1,3 | Shared counts, real stat cards, upgrade previews | Counts reconcile across screens and all languages; no fabricated bonuses |
| 5. Map and march lifecycle | 1-3 | Dispatch/recall/return, coordinate quotes | Long/short travel, target deletion, background arrival, no duplicated home troops |
| 6. Battle, triage, walls and reports | 3,5 | Versioned resolution, escrow, private reports | Golden numeric example plus troop/resource conservation and concurrent defense |
| 7. Social inbox and safety | 1, existing social RPCs | Friends/invites, inbox, DM references, block/report | Membership/recipient privacy, pagination and rate-limit tests |
| 8. Alliance reinforcement | 5-7, existing alliances | Station/recall, role actions, alliance chat separation | Leaving/kicking/host attacks preserve ownership and cannot enable friendly loot |
| 9. Consumable inventory | 2-6 | Item grants, speed-ups, shields, boosters | Verified receipts, expiry, double-spend and completion-race tests |
| 10. Release hardening and guidance | All | Observability, localized empty/error states, staged rollout | Real-device resumes, poor network, accessibility, RTL, worker backlog and load tests |

Build one module at a time. Each requires unit tests, SQL integration tests and staging multi-connection races where relevant. The existing single-connection SQL runtime is useful but is not evidence of production concurrency safety. **Why:** interfaces can pass isolated tests while failing under two simultaneous attacks.

## 8. Risks And Edge Cases

| Case | Defined behavior / rationale |
|---|---|
| Defender offline | Server resolves only opted-in PvP regardless of foreground state. Starter shields and explicit opt-in protect casual players; do not auto-enable raids after tutorial |
| Hospital full | Admit only free beds, overflow dies; preview capacity warning before attack. No post-result capacity purchase changes history |
| Mid-training cancellation | Proposed policy: waiting batches refund fully; active batches grant no troops and refund floor(paid_cost * remaining/original_duration * 0.8), separately per resource. Used speed-ups never refund. Confirm this rule before implementing |
| Leaving/kicked mid-march | Mark pending departure; stop new allied actions, recall attachments through real return jobs. Existing friendly formations cannot turn hostile while still stationed |
| Host alliance changes | Revalidate at arrival; invalid reinforcements return without ownership transfer. Existing departures lock out hostile actions until forces return |
| Clock tampering | Device time changes only estimates; server timestamps and verified production windows determine outcomes |
| Two attacks at once | Stable locks and chronological processing settle defenses, beds and credits once; later attack sees the earlier result |
| Shield during an inbound raid | Proposed: disallow activating a new shield while a hostile march is inbound; explain before consuming the item. Recheck protection at arrival for administrative/starter protection, returning blocked attacks without loot |
| App closes during a purchase/dispatch | Retry with same request ID and read receipt/snapshot; never dispatch a second force to resolve uncertainty |
| Supply shortage | Reserve/pay mission rations upfront; no silent online starvation/desertion while the app is closed in the initial release. This differs from local upkeep and must be labeled |
| Worker unavailable | Show overdue/resolving and read-only affected actions; alert operations. Never let client simulate a replacement result |
| Cloud save rollback | Cloud game saves cannot replace server army, inventory or command receipts |
| Account switch | Discard late requests and cached views from the previous owner; reopen pending choices only for current account |
| Reinforcement losses | Split losses per owner deterministically, rounding once in stable order; each owner's hospital and report reconcile their stack |
| Old combat versions | In-flight jobs keep committed rules; new catalog applies only to new commands |
| Friend blocks/member removal | Revoke chat access immediately; preserve historical participant reports; expired invitations cannot restore membership |
| Migration failure | Keep capability gate closed and old data intact; do not rebuild/reset existing army as a recovery shortcut |

## 9. Decisions Needed Before Building

1. Approve real-player PvP as opt-in, alongside clearly labeled NPC/offline campaigns? Recommended yes, because casual players should not involuntarily lose armies.
2. Keep the four existing verified online troop types initially, or migrate all seven local classes? Recommended four first; seven requires new authoritative balancing and migration.
3. Should cards remain stack-based with actual power stats, or introduce individual soldier/hero levels and HP-round combat? Recommended stack-based now; the latter is a different battle system, not a cosmetic upgrade.
4. Decided: move actual business/fleet ownership and purchases to the server, and adopt the full cloud save as a one-time grandfathered grant. This accepts historical saved balances by policy, not as proof of honest play. The source is frozen privately; repeated grants are rejected. Complete converters and authoritative income/spending are still required before cutover.
5. Approve the proposed active-training cancellation refund? If not, choose an explicit alternative before adding Cancel.
6. Keep permanent overflow deaths and the current 70% potential wound ratio? Recommended visible, capped-risk introduction; avoid advertising every casualty as revivable.
7. Should reinforcements defend automatically, and what station/owner limits apply? Recommended explicit host acceptance, per-owner attachment limit and owner-only recall.
8. Approve the inbound-raid shield restriction and existing 24-hour opt-in commitment? These materially affect fairness and must be explained before enabling PvP.
9. Which inventory items are earned, purchased or ad-rewarded, and which receipt-verification backend is available? Never promise verified paid/rewarded grants without that backend.
10. Retain failed-raid reparations, or remove them in a versioned rebalance? The existing rule is real; changing it needs an explicit decision.

### Repository References

Existing behavior was checked against `src/data/world.ts`, `worldMilitary.ts`, `worldTactics.ts`, `troops.ts`, `src/hooks/useWorldSession.ts`, `src/store/worldStore.ts`, `supabase/world.sql`, `world_operations.sql`, `social_hub.sql`, `comms.sql`, `alliance_projects.sql`, and the military docs. Older docs referring to military v2 do not override the v3 implementation. This design does not confirm what has been deployed to production and makes no database changes.
