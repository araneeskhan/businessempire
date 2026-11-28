# Army and World Atlas — product and technical design

**Status: proposal, not a claim of implemented or deployed features.** Designed for Business Empire's modern city setting and inspired by the strategic loops of Dragons of Atlantis, with original visual assets, names, values and rules. All numbers below are starting values for testing, not final balance.

## Product goal

Give players a clear loop: **build supply → train a varied force → scout → choose a target and formation → march → review the outcome → recover and improve**. The town remains the main hub. Army, Crime and Legal stay directly accessible on the dashboard. The world map, inventory and reports use compact fixed controls; combat buildings and map sites remain interactive landmarks.

Reference material: [troop roles and statistics](https://dragonsofatlantis.fandom.com/wiki/Category%3ATroops), [wildernesses](https://dragonsofatlantis.fandom.com/wiki/Wildernesses), [generals](https://dragons-of-atlantis-heirs-of-the-dragon.fandom.com/wiki/Category%3ATroop_Generals). These describe multiple game versions; adapt ideas, not assets or exact rules.

## Current game and boundaries

- The shared world currently has four server-owned types: infantry, armor, artillery and operatives. Existing server-side training, medical treatment, fortifications, scouting, opt-in PvP, generals, expeditions, inventory and reports must remain usable.
- The local offline campaign uses a separate army. Keep it explicitly offline; never silently convert its editable values into competitive online troops.
- The version 4–6 expedition changes are in local SQL files. Their presence does not establish that they are deployed. Check actual server capabilities before enabling their UI.
- Online supplies currently regenerate independently. Property and fleet ownership cannot securely generate multiplayer supplies until server-side ownership and spending are authoritative. Do not trust local counts or grant competitive production from an editable save.
- Business cash, properties and the vault remain outside raid loot. PvP uses explicitly enabled raids and protection; scouting, PvE and friendly exercises are distinct actions.

## Visual direction

An original, modern isometric strategy world: detailed city blocks, roads, hills, water, bridges and industrial sites. Buildings are readable landmarks, while information is held in compact overlays and bottom sheets. Use the existing game palette and dimensional buttons, with paper-and-metal map accents rather than copying another game's artwork. Army uses dark green/steel, logistics amber, recovery teal and hostile activity red. A color is never the only status indicator.

### Dashboard and Army command

The dashboard keeps its open town scene and existing direct landmarks. Army opens a command base showing barracks, hospital, fortifications and research as distinct tappable facilities. Fixed controls: Map, Reports and Inventory. A small top HUD shows war credits, supplies and army readiness. No permanent labels floating over every landmark; a selected building reveals its name and purpose without requiring an extra confirmation to enter.

The Army overview prioritizes one actionable message: incoming attack, wounded troops, finished training, then a suggested next step. Four compact totals show **Ready / Marching / Wounded / Training**. A deployment strip shows actual server-driven timers; tap a march to inspect or recall it. The totals explain that training is not yet part of the living army and wounded troops cannot defend.

### Barracks and troop detail

The barracks has a training queue at the top and a vertically scrollable, two-column roster (one column on narrow phones). Every troop card has original art, role, tier/unlock, ready count, and a clear selection state. A detail sheet shows the real server-defined **attack, defense, health, speed, carry and upkeep**, what each means, training requirements and current troop states. A card never presents planned or cosmetic stats as active mechanics.

Training sheet: quantity stepper and presets, cost, free roster capacity, queue availability, exact duration and resulting upkeep. If something blocks training, name the missing resource or facility and provide a direct route. The primary button starts a single confirmed order; show the queue and an optional speed-up after the server accepts it.

### World atlas

A full-screen, smooth pan-and-pinch map shows large player bases and visually smaller scenery. Distinguish your base, allies, raid-enabled players, NPC camps and resource sites with shape and icon as well as color. Use level badges on sites and a small status marker when occupied. Terrain blends into forests, highlands, desert and waterways; roads/bridges connect naturally. Do not draw a decorative item over a real site or absorb drag gestures.

Fixed HUD: coordinates and terrain; zoom, recenter and map filters; a compact minimap; and a shortcut to army/inventory. A small optional filter tray controls estates, allies, hostile sites, resource sites and active marches independently. Search finds players and coordinates. Viewport loading, clustering and server pagination handle population growth; never imply all players are loaded when only a region has been fetched.

Tap a site for a small bottom sheet with type, level, terrain, distance, status, likely rewards and the available actions. Tap an estate for public information, scouting, messaging or eligible raid actions. The sheet explains protection, opt-in and cooldowns, and does not expose private garrison or vault information.

### March planner

One screen for **Scout / Attack / Gather / Transport / Reinforce**, with unavailable actions disabled and explained. It shows ready units after home reserves, quantities, optional general, total load, departure costs, distance, travel duration and return time. The slowest selected unit controls the march. Presets are convenience, never authorization.

Scouting gives timestamped, approximate intelligence that becomes stale. For unknown defenses display “Unknown”; never invent a win chance. For NPC sites show a recommended range and let the player dispatch a weaker valid formation after a clear warning. Player attacks likewise permit a weaker attacker to choose the risk; enforce the other player's opt-in, active protection, alliance rules and protection of substantially weaker targets.

### Hospital, generals, inventory and reports

- **Hospital:** beds used/free, waiting and healing counts, recovery time/cost, plus per-type treatment cards. Separate wounded that can be treated from permanently lost troops. Display overflow consequences before combat where possible; do not promise a fixed outcome against unknown defenders.
- **Generals:** portrait, role and rank, current/next bonus, XP, requirements and explicit assignment. Each formation captures the general and rank at dispatch; no retroactive changes. V1 retains the existing three commanders, with later expansion to attack, defense, training and logistics specialists. Differentiate an unassigned general's potential effect from the active bonus.
- **Inventory:** accessible from the dashboard and Army. Display owned silver, speed-ups, treaties, crates and boosters, with use actions showing exactly which job/effect is affected. The existing 1m/5m/15m/60m items can apply to training, healing, development and, when the compatible server version is deployed, the current expedition phase. Clearly disclose any unused time. PvP march speed-ups require a separate fairness design and server support.
- **Reports:** tabs for Battles, Scouts, Expeditions and Training/Recovery. Battle details show target, time, attacker/defender values actually resolved by the server, composition, survivors, wounded, permanent losses, cargo and return status. Unread state is per account; no training events under “Battle reports”.

## Troop roster: proposal

Existing troops keep their IDs and owned counts. Add new IDs only with backwards-compatible server support; no unit should be offered for training until every deployment, battle, healing and report path handles it. Example identities:

| Type | Purpose | Attack | Defense | Health | Speed | Carry | Upkeep |
|---|---|---:|---:|---:|---:|---:|---:|
| Infantry | Affordable frontline | 10 | 10 | 30 | 100 | 8 | 1 |
| Armor | Durable anti-infantry | 25 | 24 | 75 | 80 | 12 | 4 |
| Artillery | Strong ranged support, vulnerable | 30 | 8 | 25 | 70 | 4 | 3 |
| Operatives | Scout and counterintelligence, no loot | 0 | 0 | 10 | 140 | 0 | 1 |
| Logistics crew | Lightweight cargo, weak fighter | 2 | 4 | 15 | 90 | 50 | 1 |
| Armored carrier | Large protected cargo, slow | 4 | 14 | 55 | 65 | 180 | 3 |
| Security specialist | Defensive anti-raid force | 8 | 20 | 40 | 95 | 5 | 2 |
| Rapid response | Fast strike and escort | 18 | 10 | 30 | 130 | 10 | 3 |

These numbers are **proposed**, not the existing game's stats. Define the units' counter relationships, costs, unlocks and tiers in a shared, versioned server catalog; mirror it for display. Attack and defense feed battle calculations, health affects casualties, speed affects march time, carry caps returned resources, and upkeep affects supply. Automated tests must prove each statistic changes the result. Only operatives scout; carriers transport and can accompany combat only when server rules explicitly permit it.

## Rules and examples

### Training and recovery

Training is a timestamped batch, debited and reserved at creation; multiple lanes depend on barracks level. When a batch completes, troops move from training to home exactly once. Capture training bonuses at creation. Cancellation releases capacity with a clearly disclosed partial refund; never both refund and graduate a batch. Healing reserves beds and a treatment lane until completion, and its timer is shortened by an eligible item only after the server consumes that item.

### Supplies and upkeep

Supplies represent the online military economy, not the business wallet. A proposed gentle upkeep model: each unit contributes its catalog upkeep rate per hour; the UI shows production, use and projected time to empty. Before server-authoritative properties/fleets are ready, use the existing verified supply regeneration and clearly identify it. Do not debit local property income as if verified.

When supplies reach zero, do **not** silently delete troops. Existing troops remain owned; new paid marches may require supplies and a disclosed, bounded combat-readiness penalty can apply after a grace period. Training and healing costs remain explicit. Settle at server timestamps whenever army composition, ownership or production changes; scheduler outages must replay chronological events rather than charge today's rate for yesterday's army. This is a proposed rule and requires balancing and migration testing.

### March and cargo

`travel = max(minimum, ceil(distance × base_time × terrain_factor × logistics_factor × general_factor × 100 / slowest_speed))`. Calculate and capture on the server; client quote uses the same versioned rule. Cargo cannot exceed surviving units' combined carry or the target's available, eligible resources. Loot is escrowed until return. PVP and NPC rules must identify which resources can be taken. The vault and business assets are never included.

### Combat and casualties

For a new versioned battle system, compute attack and defense per troop type using real attack/defense, health, counters, terrain, research, stance and captured general bonuses. Resolve on the server using a stored seed and rules version, against the defender's actual garrison at arrival. Persist inputs and result; never reroll on reconnect or retry. Deterministic examples and balance simulations must be approved before changing the existing four-unit combat values.

For clarity, an illustrative casualty example: 100 soldiers participate; 20 become casualties. With the example 70% triage policy and enough beds, 14 are wounded and 6 permanently lost; the other 80 return. If only 5 beds remain, 5 are wounded and 15 lost. The server applies its actual rounding and unit priority, and reports the exact totals. Wounded troops can be healed; dead troops cannot be revived unless a separately specified revival feature is added.

### Resource sites and map activities

Mines provide silver, camps provide military rewards, ruins provide commander materials, and convoys supply crates. Sites have levels, defenders or a visible risk tier, capacity, occupation/cooldowns and clear return rules. Scouting should be useful, but do not reveal enemy-only data without a real scout result. Add new site types only when they have unique rewards, rules, reports and meaningful inventory use—not decorative buttons with no effect.

### Social and protection

Friends and alliances are real authenticated accounts. A PvP target and attacker must meet server opt-in rules; shields and treaties have explicit expiry and cannot be bypassed by old clients. Alliance roles govern applications, chat and contributions. Reinforcements require a dedicated owned, stationed troop state; leaving an alliance sends them home and never changes ownership. Chat requires membership checks, rate limits, blocking, reporting and reconnect behavior. No fake online players.

## Authoritative model and migration

Server-owned: catalog/rules version; account, resources, troop stacks and reserves; facilities; training/healing/upgrade jobs; missions and captured modifiers; site occupancy; battle and delivery reports; inventory; generals; alliance membership and reinforcements. Client-owned: temporary formation drafts, camera, filters and other presentation state.

Each troop stack must reconcile: `living = home + marching + stationed + wounded_waiting + healing`; training is separate and dead is terminal. Add new troop keys with a server-side zero-default normalizer to **every** account, job, casualty, report, reserve, objective and command path. Old clients must not be able to erase new keys by sending a four-key object; parse missing new unit keys as zero for commands and preserve the server's stored state. Do not expose new units until training, combat, scouting, cargo, recovery, alliance objectives, account power, RPCs and all old-client paths are tested.

Use server timestamps, transactional resource debits, account/target locks in a consistent order, idempotency keys, chronological due-event processing and a server worker. Maintain old rules on existing jobs and preserve old saves. Migrations must be additive, transactional, rerunnable and staged; avoid brittle source-text rewriting for the final architecture. Provide a read-only compatibility check and a rollback/forward-repair plan. Never run `world.sql` over production without checking how it replaces functions installed by later migrations.

## Build order and release gates

1. **Foundation:** audit current production versions and scheduler, inventory all commands and data, add fixtures and troop-conservation tests. No economy changes.
2. **Versioned unit catalog and compatibility:** server and client catalog, zero-default old records, preserve unknown keys; release with only existing types enabled.
3. **Barracks and recovery:** responsive cards, queues, costs, unlocks and speed-up flows using actual catalog data; verify old saves.
4. **New troop types:** enable logistics and carrier units only after every military, alliance, report and old-client path is compatible. Test carry, unlocks, training, recovery and zero-loss conservation.
5. **Combat version:** server-authoritative attack/defense/health rules, stored seed/version, detailed reports and simulation-based balancing; preserve in-flight legacy battles.
6. **March and atlas:** real speed, transport, scouting, map filters and readable inspectors; benchmark gesture handling on low-end Android.
7. **Generals and inventory:** meaningful specialties, assignment, XP and eligible item actions; captured bonuses and duplicate-request tests.
8. **Upkeep and verified business bridge:** only after authoritative property/fleet economy is complete; add depletion/grace behavior and offline settlement tests.
9. **Alliances and reinforcements:** server-owned stationed troops, membership transitions and abuse controls; load-test chat and delivery.
10. **Release:** stage migrations against a production-shaped copy; test existing/new accounts, old/new clients, offline catch-up, concurrency, saves, accessibility, localization/RTL and Android devices. Roll out client/server in compatible order with metrics and a stop/repair plan.

## Acceptance checks

- A new player can find how to train, where supplies come from, how to scout and what can be lost without needing external instructions.
- Every visible stat affects the actual server result and every disabled control explains the next action.
- A player can attempt a risky valid attack; no one can bypass another player's protection or spend troops/resources they do not own.
- A completed or retried job cannot duplicate troops, items, cargo or currency; full hospitals and offline battles conserve troop counts.
- Existing players keep their army, old clients cannot discard new unit types, and in-flight jobs retain their original rules.
- The map remains draggable from empty ground and marker areas, performs on low-end Android, and accurately distinguishes loaded map results from the whole world.
- All screens work with small layouts, screen readers, reduced motion, dark/light themes and translated/RTL text.
