# Army cohorts, expeditions, inventory and generals

Implemented behind `army_expansion_version: 2` returned by the server. Apply the complete `supabase/world_army_expansion.sql` after `world.sql` to enable it. Reapply the full file if the first Army expansion was already installed. Existing armies, military jobs, credits and saves are preserved. If the RPC is absent, the client retains the older training rules and does not fabricate an inventory or rewards. This local implementation does not itself confirm live deployment.

## Player flow

1. Army → Barracks: choose a troop type, select 25 / 100 / 500 / Max, review the exact cost and time, then Train. Locked units show their Barracks requirement. Max accounts for credits, roster space and batch size.
2. Army → Expeditions, or the pickaxe on the World Map: choose mines, raider camps, ancient ruins or supply convoys. Each has its own art, rewards, power requirement, supply cost and round-trip time. Sites are sorted by distance and loaded 12 at a time in the browser; filters help find a particular reward.
3. A recommended frontline formation fills automatically while preserving home reserve orders. Adjust counts if desired, then Send troops. Another player cannot occupy the same mine simultaneously.
4. The formation marches, mines, and returns. Silver and rolled item drops arrive only on return, including after the app was closed. This PvE activity has no troop casualties; dispatched troops cannot defend at home.
5. Open Inventory from Army or the main drawer. Owned items appear first, with Speed-ups, Protection, Resources and Command categories. Spend silver in the exchange, open crates, use a peace treaty, or select an eligible job for a speed-up. Active training, treatment and upgrades also offer a speed-up directly beside the job. Completed deliveries appear in Expeditions with their site type, returning troops and awarded general XP.
6. Recover command seals from ruins to recruit and promote generals. Choose one active commander for a specific advantage. Their bonuses and rank are captured when a mission is dispatched; they cannot be swapped while formations are out.

## Training rules

The online expansion allows 500 troops per cohort, with 3 + floor(Barracks level / 2) simultaneous cohorts. Capacity is 3,000 + 500 × (Barracks level − 1). Costs are 75% of the previous per-unit military-credit price. A cohort trains ten soldiers concurrently; duration is ceil(unit seconds × ceil(count / 10) × Barracks modifier × logistics modifier × general/boost factors), minimum 3 seconds. For example, 500 Infantry at level 1 costs 7,500 credits and takes 190 seconds with the starter Quartermaster (200 seconds without that bonus). Healing, base combat unit stats, business balances and the separate offline campaign are unchanged.

## Mining rules

There are 36 fixed mines per world, placed on half-tile coordinates so they cannot use a player's estate coordinate. Levels range from 1–5. A level L mine needs 80 × L² base frontline power, consumes 5 + 5L supplies, and yields a server-rolled 4,000L–6,000L silver. Level 1 therefore yields 4,000–6,000 silver, averaging 5,000. Mining takes 60 + 30L seconds plus the existing logistics-adjusted travel time in each direction. Each formation holds 1–500 frontline troops, no operatives. Players have 2 + floor(logistics / 2) separate mining slots.

The mine stays occupied until the formation returns. Drops are independently rolled on dispatch: 30% for a five-minute speed-up, 5% × level for a silver crate, 2% × level for a one-hour speed-up, 5% × level for a fifteen-minute speed-up, and 0.5% × level for an eight-hour treaty. Retries cannot reroll a reward. Silver crates contain 1,000 silver.

## Other map sites

There are 72 stable shared sites per world: 36 mines and 12 of each additional kind. Occupancy is exclusive until return. All sites use the same separate expedition slots, 1–500 troop cap, defensive reserves, and safe PvE return rules. Silver is rolled on dispatch, then multiplied by the captured Pathfinder factor and rounded down. The site level L controls these base values:

| Site | Required power | Silver | Time at site | Additional guaranteed loot |
|---|---:|---:|---:|---|
| Raider camp | 120L² | 3,000L–5,000L | 45 + 20L seconds | 1 + L one-minute speed-ups |
| Ancient ruins | 100L² | 1,000L–3,000L | 90 + 25L seconds | 1 + floor(L / 3) command seals |
| Supply convoy | 110L² | 2,000L–4,000L | 60 + 15L seconds | One supply crate |

Camps also have a 25% command-seal drop chance. Convoys have min(100%, 25% × L) chance of one war-credit crate. All kinds retain the independent base drop rolls above. These are PvE expeditions with a power gate, not simulated player combat; the UI explicitly states that troops return safely. This gives predictable progression without misrepresenting risk.

## Inventory

| Item | Silver exchange price | Effect |
|---|---:|---|
| 1-minute speed-up | 120 | Reduce remaining training, healing or facility-upgrade time |
| 5-minute speed-up | 500 | Reduce remaining training, healing or facility-upgrade time |
| 15-minute speed-up | 1,350 | Same eligible job types |
| 1-hour speed-up | 5,000 | Same eligible job types |
| 8-hour peace treaty | 8,000 | Extend estate raid protection |
| 24-hour peace treaty | 20,000 | Extend estate raid protection |
| Silver crate | Found only | Open for 1,000 silver |
| War-credit crate | 3,000 | Open for 1,000 military credits, subject to treasury/escrow capacity |
| Supply crate | 1,000 | Open for 50 supplies, subject to storage capacity |
| Assault orders | 5,000 | +5% attack for new formations dispatched during the next 15 minutes |
| Training orders | 3,500 | New training duration reduced by 10% for the next 15 minutes |
| Command seal | Found only | Recruitment and promotion currency |

Resource crates fail without consuming an item if the entire contents would not fit. Boost duration extends up to two hours; strength never stacks. Boosts never rewrite previously created jobs. Resource crates are also recorded in the military ledger.

Every military account receives one starter pack: one 24-hour treaty, three five-minute speed-ups and one one-hour speed-up. It is inserted once and is not reissued on refresh or app restart. Treaties stack onto existing protection, up to seven days. They cannot be activated while the owner's raiding troops are deployed. They prevent hostile player raids, including incoming raids not yet resolved; friendly exercises retain their existing opt-in behavior. Legacy raid toggles cannot erase purchased treaty time. Speed-ups never accelerate combat or mining marches and do not consume an item if the chosen job is invalid or already complete. A partially useful speed-up consumes one item; the job finishes at the current server time.

Silver is separate from cash, military credits and the vault, and cannot be raided. Item stacks cap at 9,999 and silver at one trillion. Delivery receipts list actual admitted rewards at those caps. All purchases, dispatches, time changes and grants are validated in PostgreSQL under account locks. Idempotency receipts share the existing command ledger; timestamp expiry and command limits remain enforced. The existing scheduler's `world_tick` settles both queues. Refresh also catches up due mining returns if a scheduler run was missed.

The military resolver is retained behind a small queue wrapper. Mining returns and military events are processed by effective timestamp, with mining returns first on a tie, so offline battles use the correct home garrison. Reapplying the base migration and then this expansion refreshes that retained resolver rather than copying the wrapper recursively.

## Generals and player attacks

| General | Specialty per rank | Starter |
|---|---|---|
| Ada Voss, Quartermaster | 5% less time for new training cohorts | Recruited at rank 1 |
| Malik Stone, Vanguard | +4% attack for new combat/expedition formations | Recruit for 8,000 silver + 3 seals |
| Lina Vale, Pathfinder | 5% less march time; +5% expedition silver | Recruit for 8,000 silver + 3 seals |

Maximum rank is 3. Promoting from rank R costs 5,000R silver, 2R seals and 100R earned XP. The assigned general earns 60L XP when an expedition returns. A player raid grants 60 XP for victory or 20 for defeat when the formation returns; recalls, blocked raids, friendly exercises and scouting grant none. XP caps at one million per general. One commander is active, with a five-minute change cooldown and no changes while any formation is deployed. Training can finish under its captured bonus even after the commander changes.

The existing player-command implementation is retained privately and called first so consent, alliances, blocks, incoming/deployment limits, timestamps, funding, reserve orders, target cooldowns, shields and the power bracket still apply. A small wrapper captures commander/rank, attack factor and travel time for a new job. Supply cost stays distance-based, matching the pre-bonus travel cost, rather than making faster marches change the quoted supply charge. Existing marches are marked captured during migration and keep their original stats. Request replays cannot apply a bonus again. Battle reports show the attacking general and rank.

Attack preparation now suggests a balanced formation up to the existing 250-troop cap while honoring home reserves. Manual selection and saved formations remain available, and scouting still supplies the only private-garrison forecast. No win probability or hidden enemy troop counts are fabricated.

## Deployment and checks

Run the full migration once in Supabase's SQL editor. Reapply it after any future reapplication of the base `world.sql`, because that file defines the old `world_tick`. Existing authenticated clients can continue using their existing commands; the new client reads the added snapshot RPC with an older-server fallback. No service key is added to the app. Do not expose the private tables through a public client policy.

Local integration validation: `node scripts/test-army-expansion.mjs` uses disposable PGlite PostgreSQL, with no live credentials. Its 21 checks cover reapplication, matching cohort quotes, invalid inputs, retries, all speed-up durations, occupancy, offline delivery, duplicate settlement, pricing, treaty enforcement, resource caps, boosts, promotions, commander capture, raid XP and RPC/table permissions. React/domain tests cover reserve-aware formations, roster conservation, item confirmation, job eligibility, command costs, cooldown/deployment controls and map gestures. Testing does not replace checking the final Android build on a device.
