# Business Empire — Project Context

> Advertising update (October 11, 2026): historical AdMob and direct Unity bridge
> notes below are superseded. The game uses the official `unity-levelplay-mediation`
> SDK with ironSource Ads and the Unity Ads adapter. Do not reinstall AdMob or the
> local direct bridge. See `docs/levelplay-integration.md` for configuration and device testing.

## ⭐ READ FIRST — the core redesign (November 2026)

The game is being rebuilt around ONE loop and ONE progression spine. Follow
`docs/ROADMAP.md` phase by phase; do not add new standalone systems.

```
Build (businesses make Cash) → Protect (army, paid in Cash, guards income)
   → Expand (army takes districts → +income, new tiers) → Build …
Empire HQ level = the single spine; every level needs business AND army milestones.
```

**Empire HQ (`data/empireHQ.ts`, pure, tested)** — 12 levels, each with a flat
cash cost plus requirements from BOTH sides (from level 3 up; level 2 opens the
Army). It gates access to: Army / Crime / Legal tabs and Ventures / Black Market
(+ the Floor tick) / Auctions. XP level-ups no longer unlock anything
(`LEVEL_UNLOCKS` is empty on purpose). `store/hqSelector.ts` is the only file
that knows where the metrics live; `store/slices/empireHQSlice.ts` owns
`hqLevel`, `hqLegacyAccess`, `upgradeHQ()` (re-checks everything, never trusts
the caller), `hasFeature()`.

**Boss's Orders (`data/bossOrders.ts`)** — exactly ONE pinned order, derived from
the next HQ level: first unmet requirement → save cash → upgrade. Shown by
`components/EmpireHQCard.tsx` (Dashboard overview) and `BossOrderBanner`
(the default town view, via `TownHud`'s `pinned` slot).

**Nothing is ever taken from a player.** `SAVE_VERSION` is **53** (v53 adds `cityPlots` (seeded from what a played save already has) + `cityBuilds` = []; v52 adds `worldArmy` = empty cached World-army figures; v51 adds `wildTiles` = {}; v45 adds the
`graphicsQuality` device setting; v46 doubles the crime tank; v47 opens materials/fuel at 150; v48 adds `wallLevel` = 0; v49 adds `troopTiers` = {}; v50 adds `chatMutedCodes` = []); the v44 step
(`migrateToEmpireHQ`) opens a save at the HQ level it already earns and puts
every system it could already reach into `hqLegacyAccess`. Any NEW gate must
do the same.

**Protect & Expand links (Phase 2):** rival army raids roll for EVERY empire
once the Army is open (`hasArmy` now means "Army unlocked", not "has troops" —
the old rule made troops the thing that invited attacks). A garrison covers up
to `MAX_RAID_COVER` (75%) of each Vale raid, linear in power vs Vale's army
(`data/protection.ts`). An active control site multiplies its district's
property income by 1 + `CONTROL_INCOME_BONUS` (15%) inside `_computeIncomePerSecond`.
Offline earnings (`calcOfflineIncome`) do NOT include it yet.

**World army funded by the business (Phase 3):** the Treasury panel
(`components/world/BusinessFunding.tsx`) debits business cash at the HQ-level
price in `data/worldFunding.ts`, then calls `world_business_funding`
(`supabase/world_business_funding.sql`); a refused command refunds the cash
(`refundToBusiness`, never counted as income). `worldFunding.test.ts` asserts the
client caps equal the SQL constants. Server SQL is tested with
`scripts/test-world-sql.sh` (local Postgres 16, never hosted).

**Balance harness (Phase 4):** `data/balanceSim.ts` replays the real property
economy with a greedy buyer and reports when each HQ level becomes affordable
(conservative: no upgrades/managers). `balanceSim.test.ts` pins pacing bands and
proves no Vale chapter the HQ asks for needs a system opened only at or above
that level. Retune HQ costs/targets → run it; a stall or a trivial ladder fails.
Measured today: HQ3 ≈15 min, HQ6 ≈1.3 h, HQ10 ≈21 h, HQ12 ≈7 d active play.

**Crime on the HQ spine (Phase 5):** a crime job opens at its `minHQLevel`
(`data/crimes.ts`), planned operations at `RISK_DESK_HQ_LEVEL` (5). The old XP
gates (`minPlayerLevel`, XP 10) are a LEGACY path kept only so no save loses a
job — never add a new XP gate. Before this, Crime opened at HQ3 with every job
locked behind XP level 7, and buying businesses gives no XP.

**Funnel counts (Phase 0):** `data/telemetry.ts` is the ONLY client copy of the
telemetry allow-lists; `supabase/gameplay_analytics.sql` keeps the server copy and
`telemetry.test.ts` reads that SQL and asserts they match — add an event or bucket
in both or the test fails (the server would silently drop it). Funnel events fire
from `upgradeHQ`, `advanceTutorial`/`CoachmarkOverlay`, the Boss's-Order Go
buttons and every locked-feature surface. Counts only: never IDs, names or amounts.

**Screen pass 1 (Nov 2026, from the audit doc):**
- *Loans* (`data/loans.ts`): principal = hours of current INCOME (1/3/6 h), one
  loan per kind, due after 4 h and collected from cash; a shortfall gets one 20%
  late fee and 30% of income is withheld until paid. Net worth = assets − debt
  (`netWorthParts().assets/.debt`). Never lend against net worth again: borrowed
  cash raises net worth, which fed the next loan (a money printer).
- *3D scenes draw on demand* (`data/sceneMotion.ts`): ambient life only within
  the Graphics budget (Balanced = 12 s after a touch at ~15 fps). Never add a
  continuous render loop: expo-gl draws on the JS thread. Idle Dashboard went
  from 76 slow frames per 8 s to 0.
- *One next step*: headers show the HQ level, not XP; the town banner carries
  only urgent/in-progress items; at most one optional popup per launch.
- *Profile* (step 4): Overview = player card (HQ level first; XP is only a
  cosmetic rank), `HQProgressSummary` (checklist + upgrade when ready, never a
  second Boss's-Order Go), four headline numbers, a debt line. Record = per-system
  stats, each cell/section shown only once that system is used. Account = sign-in,
  cloud, settings, restart. The loan desk (`components/LoanDesk.tsx`) lives in
  Portfolio › Ledger. Both restart buttons go through `restartEmpire()`, which
  keeps `DEVICE_SETTING_KEYS` — add a new device setting there.
- *Dashboard* (step 5): the bell badge is `urgentCount` (critical rows only).
  Welcome Back carries a Daily-bonus row; when it shows, App.tsx drops the daily
  popup and counts it as the launch's one optional sheet.
- *Crime energy* (step 6): tank starts at `CRIME_BASE_ENERGY` (30) and refills
  in `CRIME_ENERGY_REFILL_MS` (2 h) at any size; upgrades +5 up to 90. v46
  doubles an old tank (`migrateCrimeEnergyCap`) so its hourly rate is unchanged.
- *Crime pay* (step 6): `crimeHQScale` multiplies a job's pay ×3 per HQ level
  above its `minHQLevel` (max 6 levels); arrest fine, escape cost and bail
  (`bailHQScale`, test-held equal) scale with it. Reads the HQ level, never income.
  The arrest fine is priced on the job (3× top pay × HQ scale), never on cash:
  5% of cash made every job negative for a rich empire. The screen opens on the
  job list; planned operations are its 'Operations' filter (`OperationBoard
  embedded`). Troop-resource drops wait for the army resource system (step 7).
- *Army resources* (step 7, Phase A): troops cost cash + **food** (the existing
  `supplies` stock, renamed on screen) + **materials** + **fuel**
  (`data/armyResources.ts`, owner-approved names). Materials/fuel come from owned
  property tiers and vehicles (flat per unit, never income), share the barracks
  stockpile cap and accrue on the supply tick (`armyResourceRatesAt`). Per-class
  costs live on `TroopClassDef` (`trainCostMaterials`/`trainCostFuel`); the
  starter class needs neither. Army production keys properties by the MAP KEY
  (an entry without an `id` field used to feed the army nothing). Guests: the
  World map stays locked until sign-in (owner decision).
- *Crime → army*: a successful job brings back materials and fuel, flat by tier
  (`CRIME_RESOURCE_DROP`), capped at the shared stockpile. Army screens say
  "food" wherever players read supplies (internal names unchanged).
- *One roster* (Phase A step 2, `data/rosterIdentity.ts`): every World unit maps
  to a home class — infantry→Enforcers, artillery→Sharpshooters, armor→
  Juggernauts, warden→Wardens, raider, spy; Drones are home-only for now. World
  names come from the home cast (test-held equal) and `WorldUnitPortrait` draws
  the home portrait. Server ids are unchanged; merging storage is Phase C.
  (`data/armyRoster.ts` is a different, older module: World troop state counts.)
- *Army screen split* (Phase B step 1): `screens/ArmyScreen.tsx` keeps only the
  hub (`LocalArmyScreen`); each section is its own file in `components/army/` —
  `BarracksSection`, `HospitalSection`, `WarSection`, `ResearchSection`,
  `HeroesSection`, plus `armyShared.tsx` (helpers, `SECTIONS`, cards, banners)
  and `armyStyles.ts` (the shared `s`). Code moved verbatim; imports form a DAG
  (Barracks/War take `HeroStatPip`, Research takes `starDisplay` from Heroes).
  New army UI goes in the section file, never back into the screen.
- *HQ storehouse* (Phase B): the shared food/materials/fuel stockpile is
  `stockpileCap(barracksCap, hqLevel, research)` (`data/armyResources.ts`):
  +`HQ_STORAGE_STEP` (25%) of the barracks figure per HQ level above 1. HQ 1 is
  exactly the old cap, so no save loses room. Both cap sites (the selector and
  the supply tick) go through it; the Barracks upgrade card quotes the same figure.
- *City wall* (Phase B, `data/cityWall.ts`, v48): `wallLevel` 0–10, bought with
  cash; level L opens at HQ L+2 and costs 40% of that HQ upgrade. Only when
  defending at home: +6% defense per level (in `ownSideMods(true)` and the rival
  raid's own mods) and a raid that still wins takes 5% less cash per level
  (`lootAfterWall`). Never on a march, never income. UI: Barracks › Upgrade
  (`CityWallCard`), glyph `wall`. A verdict field named `reason` is picked up
  by the i18n audit as copy — this one is `blocker`.
- *Troop tiers* (Phase B, `data/troopTiers.ts`, v49): a tier belongs to a CLASS,
  not to troops — one count per class stays everywhere. T2 opens at HQ 5, T3 at
  HQ 8; promotion costs half that HQ upgrade in cash plus materials/fuel. A tier
  multiplies attack/defense/health via `SideMods.classMult` (read in
  `buildStacks`) and training cost via `trainingCost(…, costMult)`. A queued
  batch stores the `costMult` it paid so a cancel after a promotion refunds what
  was paid. Spies have no tier. `compositionPower` stays raw (like research and
  heroes), so threat ratios understate a tiered army. UI: Barracks › Upgrade
  (`TroopTiersCard`); recruit cards show the tier chip and tiered stats.
- *One commander cast* (Phase B, `data/worldGenerals.ts`): each World general IS
  a home hero — `GENERAL_HERO` quartermaster→Ren Okafor, vanguard→Nico Ruiz,
  pathfinder→Iron Marta; name and portrait come from `HERO_BY_ID` (test-held).
  Before, the three wore other heroes' faces under three other names ("Lina
  Vale" shared the nemesis's surname). Server ids, World ranks/XP and hero
  levels are unchanged and still separate; merging the two progressions needs
  the server (Phase C). Owned hero cards say which World role they also hold.
- *Home troops → World* (Phase C step 1, owner-chosen): World › Recruit's
  `HomeTroopTransfer` sends home troops into the World army through
  `world_home_transfer` (`supabase/world_home_transfer.sql`, tested in
  `supabase/tests/`). Same trust model as the Treasury: the client removes the
  troops (`releaseTroopsForWorld`), the server bounds the grant (200 per
  command, 600 per day, unit's World Barracks level, roster ceiling), a refusal
  puts them back (`restoreTroopsFromWorld`). `data/worldTransfer.ts` mirrors the
  caps and gates; its test reads both SQL files. One way only; Drones stay home.
- *Home-army camps on the World map* (Phase C step 2, client-only): campaign
  chapters and street warlords get a fixed tile around the player's estate
  (`data/localCampaignSites.ts`): distance = the target's own `marchSec` at the
  map's 6 s/tile, bearing from a hash of the id, never on home, a World
  expedition site or another camp. Placed from home + expedition sites only,
  never from loaded estates (those change as the camera moves). `WorldMap`
  draws `LocalSiteMarker` only when `onLocalSiteSelect` is passed (signed in,
  home world); `LocalSiteDialog` opens Army › War Room on Campaign or the new
  `skirmishes` focus (Skirmishes tab) via `requestFocus`. Marches and combat
  are unchanged; a camp can sit under a real estate marker.
- *World chat* (Phase D step 1): `supabase/world_chat.sql` (tested) — one room
  per World, rate-limited, blocks both ways via `social_blocks`, three reports
  hide a message. Client: `data/worldChat.ts` (merge/mute helpers),
  `lib/worldChat.ts`, `components/world/WorldChatPanel.tsx` as the "World chat"
  tab of Joint operations (the old "Chat" tab is now "Alliance chat"). Reads
  only new ids every 4 s while on screen and the app is active. Mute is a soft
  hide stored in `chatMutedCodes` (v50, a `DEVICE_SETTING_KEYS` entry so a
  restart keeps it); Block is the server's two-way block.
- *Alliance help* (Phase D step 2): `supabase/world_alliance_help.sql` (tested) —
  a member asks the alliance for help on their own running World training,
  healing or construction job; each other current member may help once; a help
  takes the larger of 30 s or 2% of the job's length off it, never past now, up
  to 10 helps (so at most 20%, or 5 min on a short job). Helpers earn nothing.
  Leaving the alliance closes your requests. Client copy and test:
  `data/allianceHelp.ts`; UI: `components/world/AllianceHelpPanel.tsx`, the
  "Help" tab of Joint operations (WorldModal passes the World `jobs`). Home-army
  training is local and cannot be helped. `fmtDuration` now lives in
  `utils/formatDuration.ts` (armyShared re-exports it) so World panels do not
  pull the 3D town into their import graph.
- *Alliance tab* (Phase D step 3): the alliance is its own destination,
  `ArmyCommandTab` `'alliance'` (focus `world_alliance`), opened from an
  "Alliance" card in the World War Room and from the map's alliance button.
  `WorldOperations` takes `mode`: `'alliance'` shows Members · Help · Projects &
  rallies · Alliance chat under the alliance's name; `'operations'` (Joint
  operations) keeps Objectives · World chat. One snapshot and command path serve
  both; WorldModal keys the component on the tab so each opens on its first tab.
- *Live chat* (Phase D step 4): `supabase/world_chat_live.sql` (tested with a
  Realtime stub in `supabase/tests/supabase_stubs.sql`) — a new World/Alliance
  message sends a private broadcast to `world_chat:<world>` /
  `alliance_chat:<alliance>` carrying ONLY the id; RLS on `realtime.messages`
  (`public.my_chat_topics()`) lets a player join only their own topics, and a
  Realtime failure never blocks the insert. Client: `hooks/useChatNudge.ts`
  joins while the room is on screen and the app is not backgrounded, re-reads on
  a nudge (so blocks/hides still apply), and returns `live`; both rooms then
  poll at `chatPollMs(live)` (4 s without a channel, 30 s as a safety net with
  one). Topic strings live in `data/worldChat.ts` and are test-held to the SQL.

**UI redesign (Nov 30, 2026, owner-approved; plan in the project doc `claude/ui-redesign-plan.md`):**
- *Speed:* `DistrictScreen` headers draw `town/DistrictBackdrop.tsx` (static SVG skyline, deterministic) — never a live `TownScene`; that rebuilt a WebGL town on every page switch. `town/townModelPool.ts` builds the 3D town once and hands it to the next engine (a model has one holder at a time; renderer 'dispose' listeners are stripped on release so a dead GL context is never called). District shadow maps are 512² unless Graphics is High.
- *One bottom bar:* `navigation/MainTabBar.tsx` + `data/mainTabs.ts` — Home · Business · Army · Alliance · Underworld, on every screen including the town and district maps (the old `TownReturnDock` and the town's Inventory/World/Reports dock are gone; Inventory sits on the town's map controls, Places beside the task card). Routes keep their names; `ROUTE_TAB` says which tab a route belongs to (HQ and Portfolio → Home, Legal → Underworld). New `Alliance` route = `screens/AllianceScreen.tsx` (WorldCommand on `'alliance'`, guests get a sign-in card). Legal is reached through `districts/UnderworldSwitch.tsx` (Crime · Legal) in both district headers.

- *Home pass:* the town header has an Empire HQ button (`HQHeaderButton`, green with a dot when the next upgrade can be bought); the light/dark toggle is `__DEV__` only. The HQ district leads with `HQLevelStrip` (level, title, progress; tap = full `EmpireHQCard` in a sheet) via `FacilityDistrict`'s `banner` slot.
- *Nothing hidden:* `ProgressiveTabs` always shows every section on one scrollable bar (no "More sections" fold); the Business list shows every sector group (no "Explore more businesses" fold). Army landing = stats → banners → one `ActionCue` → the five section cards → World panel → forces/control notes (the guide, collapsed desk, quick-action row and second World card are gone).
- *Round 28:* `ArmySectionCard` is one compact row (medallion, title, one line of copy, up to three numbers inline) and also renders the Business list's sector cards. The Alliance tab badge is `hooks/useAllianceHelpBadge.ts` (teammates' jobs you can still help with; 60 s poll, signed in and foreground only, nothing on error). Goals tab order: Ready to claim (three, then Show more) → area filter (always visible) → goals → Goals in other areas · Long-term progress · Business combinations. District headers with a Back button no longer also show a house button.
- *Round 29:* `CrimeJobCard` is two metric lines plus one footer row (brief toggle left, Run job right). HQ Economy always shows Reputation on top. The Alliance guest card lists Help · Projects & rallies · Alliance chat. Metro on web misses some writes — restart `expo start --web --clear` before trusting a screenshot.
- *Round 30:* the Properties map has a bottom dock like the Capital map: one suggested property (`suggestPropertyLot` in `data/propertyDistrict.ts`: an affordable type you don't own → fastest payback → cheapest to save for; `dim` when saving) plus List, which was only reachable from the empty state before. The list view's back/title/3D-district button share one row. Business-map Real Estate income reads `ownedProperties` by MAP KEY (an entry without `id` showed $0.00/s). The suggestion field is `kind`, not `reason` — the i18n audit treats `reason:` values as copy.
- *Round 31:* Transportation and Heavy Industry maps carry one next-step button above their utility dock (`nextTransportStep` in `data/transportDistrict.ts`: empty fleet → cheapest open vehicle, else cheapest affordable new type, hidden while a fuel warning shows; `nextIndustryStep` in `data/industryDistrict.ts`: blocked → paused → next unbuilt factory). Transport picks affordability from the undiscounted `calcFleetCost` and prints no price, so it never quotes a number the buy screen contradicts.
- *Round 32:* Season trophies (`category: 'trophy'`, baseCost 0) are award-only — `isAwardOnly` in `data/collectibles.ts`. Brokerage, VIP auction start and VIP bids refuse them; `tickVipAuction` withdraws a trophy lot an older build opened. They were sold for $0 / auctioned from a $0 bid (free Clout). The card shows "Season reward · Earned on the weekly season ladder" instead of a price. Only `seasonSlice.claimSeasonTier` grants them.
- *Round 33:* `HubPlace.attentionText` (already translated) replaces the bare "Needs attention" on a district shortcut — Legal names the newest unread warning/danger alert, the active case or legal debt, the active audit; Crime says In Custody. Legal attention counts only `warning`/`danger` unread alerts; info/success ("Tax filing complete") stay a plain count and no longer turn the shortcut gold.
- *Round 34:* Mega-Projects uses the shared `DistrictStats` strip (four boxed tiles and a flavour caption removed). A locked bottom-bar tab keeps its own glyph (dimmed) and name, plus a small `HQ N` lock chip (`main-tab-lock-<id>`); it used to show a padlock labelled "HQ 2" in place of Army.
- *Round 35 (batch):* Business-map sectors you have never used say how to start (`Buy your first vehicle` / `factory` / `collectible` / `shares`, empty `val`) instead of `$0.00/s` or `$0.00 Vault`; `EmpireCapital` trims the label. Army hub stats are plain words (`Wins` · `Marches 0/3` · `Unread` · Lab `Idle`/`Busy`). The raid-shield banner is `Icon3D shield` + "Raid shield · N left" (the `Icons.locked` bitmap is gone). Stocks show one "No shares yet" row until the first trade/short/profit. Portfolio/HQ map shortcuts carry `attentionText` ("17 goals ready to claim", "Active audit"), and `FacilityDistrict` map labels print it instead of "N Needs attention". Status values are sentence case, not SHOUTING (`Running`/`Idle`/`Ready`/`Done`/`Locked`/`Free`…); eyebrow labels stay caps. Ledger/Economy/Upgrades shortcuts have their own descriptions; `Props` → `Properties`.
- *Round 36 (batch):* `components/ui/StatStrip.tsx` — one recessed `Well` with hairline dividers — replaces rows of separately boxed KPI cells on Finance (Black Market, Mergers, Contracts, Auctions, History…), Legal, Crime, Transportation, Portfolio and the Trophy Room (24 rows). Each screen's `Cell` is now plain content (`statCellStyle`); never put a `Well` back inside a strip cell. Black Market: Heat joins the strip and the bar shows only above 0%; the locked goods are one "Unlocks with Street Cred" panel with `cred / needed` per row (five cards repeated one sentence). Crime's stat tiles, energy box and perk cards are `Well`s (the `isDark` hex branches and `getStatTheme` colours are gone), and their glyphs use `glyphOn(material)` — they were drawn in their own slot's material. Transport's fleet breakdown labels are Road/Rail/Sea/Air.
- *Round 37:* Army Back fixed — from a section opened on the Army hub, Back did nothing (`onExit` ran `setDistrictOpen(false)`, already false, and left `active` set). `LocalArmyScreen` records where a section came from (`fromHub` ref): hub tap → Back returns to the hub; map facility or notification → `onExit`. `exitSection` now opens the district map like Crime/HQ/Legal/Portfolio (`setDistrictOpen(true)`). Army KPI rows (Barracks logistics, City wall, Research lab, War Room ×6) use `StatStrip`; armyShared `Cell` is plain content. War Room says Food, not Supplies. Barracks rates print "1.3K/min" (one decimal only under 10), not "1299.0/min".
- *Round 38 (UI brief, `docs/UI_BRIEF.md`):* everything floating over a 3D scene uses one glass material (`components/ui/glass.ts`: `GLASS` + `GLASS_INK`) — the town balances (cash is the 22px hero; income and net worth secondary), the Boss's-order banner and the town task card. Cream cards are for content screens only. Home paints its HUD and a painted `town/TownBackdrop.tsx` first; the WebGL town is armed after `afterPaint` + `InteractionManager`, and fades in when its first frame lands (`SceneReadyProvider` from `ScreenTransition`). Once armed it stays mounted while Home is blurred (`useTownLifecycle` already stops drawing) — verified the same canvas survives a tab round-trip. Army landing: `ArmyHero` is a dark command banner (power as the hero number; troops, food, net food and the raid shield as chips — the separate `ShieldBanner` is gone), and sections are a 2-column `ArmySectionTile` grid (the odd last one spans the row). `TownNavigation.test.ts`'s `layoutTown` waits 60 ms for the deferred arm.
- *Round 39 (troops-only attacks, alliance UI):* **marching costs troops only** (owner decision). `MARCH_SUPPLY_COST_PER_UNIT` is 0 and `launchAttack` no longer checks or deducts supplies; the planner quotes "Cost: Troops", and `suggestForce` is called with `compositionPower` and no budget. World raids, duels and expeditions were already free server-side; `supabase/world_troops_only.sql` removes the last charge (alliance objective reinforcements) and advertises `free_objectives:true`, which `WorldOperations` reads before quoting a supply cost. Alliance tab: a header panel with a members/role/open-seats strip, members as one flush panel of tap-to-expand rows (actions hidden until opened), invite and found-an-alliance panels, chat as bubbles with a composer row (report/block on tap), help and discovery as flush panels with right-aligned actions, project rallies/ledger as rows. Objectives show power/reward/time as a strip plus a progress bar. Barracks: the counter-ring panel (emoji) and two how-to captions are gone; recruit cost is a `StatStrip`. The planner's per-class pickers are rows in one flush panel and classes you own none of are skipped. Home header has a World map button (`town-world-map`, opens `WorldModal`).
- *Round 40:* the Alliance tab no longer stacks two titles and two refresh buttons — `WorldOperations` drops its own title row in `'alliance'` mode (WorldCommand's `Header3D` already says Alliance), and the credits/supplies/deployed strip is hidden on that tab. Barracks lists only recruitable classes; the rest are one `LockedTroopStrip` grid (silhouette, name, barracks level) instead of six identical locked cards.
- *Round 41 (Dragons of Atlantis pass, plan in project doc `claude/doa-plan.md`):* **Marches** — `data/marchList.ts` (pure, tested) turns local attacks + spy missions into rows with an outbound/return leg (a local attack reaches its target at the midpoint; it is resolved on return). `components/army/MarchesPanel.tsx` lists them (progress bar, time to the next event, slots `n of 3`) on the Army hub, in the War Room (replacing "Operations in the field") and in a sheet from Home's glass `MarchPill` (`town-march-pill`, shown only while marching). **Recall**: `recallMarch(targetId)` turns an outbound attack round (`recalled: true`, home after the time already spent); the tick returns every troop with no battle, report, loot or cooldown (`canRecallMarch`; tests in `armySlice.test.ts`). **Inbox** — `components/InboxModal.tsx` from a mail button in the Home header (`town-inbox`, badge = unread reports + Vale mail): Reports (local battle/spy/defense → War Room › Reports), Messages (DM threads via `listSocialThreads` → CommsModal; guests get Sign in), System (Vale; opening it marks it read). **Chat hub** — the Alliance tab's last section is Chat with Alliance · World · Friends (`world/FriendsPanel.tsx`: requests to accept, friends with Message → `onContact`, which WorldModal now passes to `WorldOperations`). Header action hit areas are 38px wide so the name still shows with five buttons. Wilderness tiles shipped in round 42.
- *Round 42 (Wilderness, owner-approved):* `data/wilderness.ts` (pure, tested) — 15 tiles (Farmland/Quarry/Oil field × levels 1–5) with public garrisons. Hold limit = `wildHoldLimit(hq)` (0 before HQ 2, then HQ−1, max 6); level L opens at `WILD_LEVEL_HQ` (2/4/6/8/10). Each held tile adds `level × 5%` to its resource's production (food in `_computeSuppliesPerSec`, materials/fuel in `armyResourceRatesAt`), capped at 50% per resource — never income. `launchAttack(id, 'wild', …)` is checked by `wildAttackBlocker` (held / locked / full, counting wild marches already out); a win stores `wildTiles[id] = { heldAt }`, a loss sets `WILD_COOLDOWN_SEC`; `abandonWildTile` frees a slot. Held tiles are never taken back. v51 seeds `wildTiles = {}` (SAVE_KEYS, OBJECT_FIELDS, `sanitizeWildTiles`). UI: War Room › Wilderness (`army/WildernessTab.tsx`, focus `wilds`), the planner says "If you win: you hold the tile" instead of a $0 haul, and the World map draws the tiles as green camps (`LOCAL_SITE_DEFS_WITH_WILDS`; held ones turn gold) whose dialog opens the tab. New glyphs `wheat` (food) and `barrel` (fuel).
- *Round 43 (wiring):* World marches join the Marches list — `worldMarchRows` (pure, tested) reads raid/duel/spy/mine/transport/objective jobs from the last World snapshot in `store/worldStore` (no polling of its own; server time via `serverOffset`), one bar per leg, teal, never recallable here; `useMarchCount` and the Home pill count them. Wilderness is connected: a `wild_slots` opportunity notification (`wildFreeSlots`, opens Army › Wilderness), a Command-board row (held/limit), the War Room hub tile shows Marches + Tiles, and two goals (`wildTiles` target: Frontier Claim 1, Landholder 4) in the Army system. World map search takes coordinates (`parseWorldCoords`: "80, 45" / "x12 y30") and offers "Go to X, Y".
- *Round 44 (alliance, chat, World army):* `world/ChatParts.tsx` — `ChatBubble` (avatar, sender/time, tap a bubble for its actions) and `ChatComposer` (recessed field + send button, counter only near the limit) serve World and Alliance chat alike; World chat lost its per-message "More" buttons. Alliance header strip = Members · Your role (`Leader`/`Officer`/`Member`, never the raw id) · Alliance power (`AllianceDiscovery onOwnPower`; without the prop it still draws its own strip). Projects tab lost its duplicate title/refresh row; Leave alliance is red. World Army Command: `Metrics` turns KPI tiles into `StatStrip`s (max three per row, four → 2+2), the roster is one panel of compact rows (portrait, counter line, non-zero states, ready count), Expeditions/Inventory/Generals share one row, and the "Battle reports" button is gone (the Battle Reports card opens the same screen). Quantity presets: reachable = blue, chosen = green, unreachable = dim — never slate (both World and the home `Stepper`, whose −/+ dim at the ends).
- *Round 45 — ONE online army + sign-in required (owner decision, plan in project doc `claude/one-army-plan.md`):* there is no guest mode: `App.tsx` routes to `AuthScreen` whenever there is no session (`isAuthed = !!session && !passwordResetMode`), onboarding no longer calls `setGuest`, and AuthScreen has no "Continue as Guest" (a device with an old guest save sees a line saying its empire is kept and saved on sign-in; `CloudSaveChoiceModal` still settles a conflict). The Army tab IS the World army: `ArmyScreen` renders only `WorldCommand`/`OnlineArmyDistrict`; `LocalArmyScreen`, the "Offline Campaign Command" archive button and the World map's client-only camp/wild markers are gone; `armyDestination` maps old home focuses (campaigns/skirmishes/wilds → map, heroes → generals, barracks/hospital/reports → World sections). `selectNotifications` drops the home-army rows (`HOME_ARMY_NOTIFS`); local warlord raids are off (`HOME_RAIDS_ENABLED = false`); Marches, the Home march pill and the Inbox's Reports read the World snapshot only. `worldArmy` (v52, `data/worldArmyStats.ts`, tested) caches the World army's living troops / wins / power from every snapshot (`hooks/useWorldArmySync.ts` in GameRoot, plus its own read every 2 min while foreground; wins never go down); the Empire HQ `troops`/`battlesWon` requirements and Vale (gate troops, raid cover, finale) add it to whatever is left at home. **Still on the home army, next:** the control network (districts: garrisons, convoys, rival battles — HQ 5/7/9 ask for districts), home troops/heroes/research conversion into the World army (server), goals and Command-board rows about home troops.
- *Round 46:* toasts are rationed by `lib/toastPolicy.ts` (tested): one on screen at a time (`MAX_STACK` 1), the same title never twice within 6 s, routine success/info at most one per 4 s (warnings, errors and payouts with an `amount` always show). The "Chronicle Updated" toast is gone — it fired once per mounted `ToastPortal`, so every open modal repeated it. `supabase/check_install.sql` is a read-only checklist of the 30 migrations (paste into the Supabase SQL editor); `scripts/test-world-sql.sh` now also installs `world_troops_only.sql` (run it as the `postgres` user — `initdb` refuses root).
- *Round 47 (one army, finishing pass):* **Districts are held by the online army** — `claimControlSite(id, emptyComposition())` makes a `worldBacked` site: it needs World battles won (`siteWorldWins`: 1–4 in site order; an old campaign win still qualifies via `siteQualified`) and `worldArmy.troops ≥ minTroops`, reserves no home troops and counts as active (`controlSiteActive`); `normalizeControlNetwork` keeps the flag. Rival scouting uses the World army when no home Operative is left. HQ 5/7/9 district requirements are reachable again. Goals count World troops/wins (`goalSelector`); the wilderness goals are gone and `battles_1` "First Blood" is the army system's first rung; the Command board's home-army rows are off (`armyUnlocked: false`). Army Command shows a "Troops waiting to join" panel while home troops remain (`HomeTroopsBanner` → Recruit's transfer). UI: Home header buttons use the illustrated emblem atlas (map · mail · gear, like the bell); the World map header uses the mail emblem and shows the `MarchPill`; the Inventory "Owned" tab is a bag of `Slot3D` tiles coloured by item kind with a short caption, tap one to open its card; the Inbox has a Chat tab (World chat + an Alliance chat button) and its tab bar scrolls. **Still client-side:** Vale's finale fights with the World army's ready troops but cannot write casualties to the server.
- *Round 48 (DoA screens, code only — not yet run):* **Chat** — `lib/chatFeeds.ts` is the one copy of the World + Alliance feeds (zustand; overlapping refreshes collapse; `useChatFeed(room, enabled, nudge)` polls only while mounted, and only the open chat window passes `nudge`). `components/chat/ChatWindow.tsx` = full-screen Global · Alliance · Private (threads + conversation); every line is shield · name · tag/role pill · time; tapping a shield/name opens `PlayerActionDialog` (Add friend · Message · Block with a second tap, plus Mute/Report/Find estate). The World map has `MapChatDock` at the bottom (March · Train · Research · Reports + a two-line chat strip that opens the window); `WorldMap` takes `bottomInset` so its bottom controls sit above it; the map header shows the home X/Y box (tap = coordinate search). **March sheet** — `world/TroopSlider.tsx` (`TroopSlider`, `TroopQuantityRow`: portrait · Owned · MAX · drag slider with −/+ and a number box); `WorldFormationEditor` uses it, and the planner footer is one stats row (time · troops/250 · power · at home). **Training** — Garrison troops list rows; `RecruitCard` = stats grid, slider + presets, a Type/Required/You-own requirements table with ticks, time + Train. **Mail** — `InboxModal` is a full-screen Messages · Reports · System mailbox with filters, envelope rows, Mark all read / Compose (its Chat tab is gone; `onOpenChat` opens the chat window). **Items** — inventory is a list (big slot + Owned: N, name, description, Use/Buy) with category chips, search and Show all / Only owned. **Home** — buttons split by function (`dashboard/TownRails.tsx`): header = profile · HQ · bell · menu; left rail = World · Chat; bar above the task card = Items · Quests · Alliance · Mail.
- *Round 49 — city builder (owner-approved, code only — not yet run):* Home opens on a plot city (`data/cityBuilder.ts`, `store/slices/citySlice.ts`, `components/city/CityBuilder.tsx` + `CityBuildingArt.tsx`): Empire HQ in the middle, six plots in a ring (two at HQ 1, one more per HQ level). Tap an empty plot → Build menu (Barracks · Market · Hospital · Research Lab · Fortress · City Wall, each once); tap a building → level, next level, Upgrade. Buildings are FRONTS: HQ = `hqLevel`, Wall = `wallLevel`, Barracks/Hospital/Lab/Fortress = the World army's server levels (upgraded with war credits via `commandWorld('upgrade')`, then `syncWorldNow()` from `useWorldArmySync`), Market opens Markets. **HQ and wall upgrades now take real time:** `upgradeHQ()`/`buildWall()` re-check and pay up front, push a job onto `cityBuilds`, and the level lands in `tickCityBuilds` (game loop, every second; toast on finish). One builder, two from HQ 6 (`builderCount`). HQ 2 = 45 s, ×1.7 per level (`hqBuildSeconds`); wall L1 = 60 s, ×1.55 (`wallBuildSeconds`). `upgradeHQ` returns `endsAt`; `EmpireHQCard` shows "Upgrading · Xm left" while a job runs and the header HQ button stops glowing. The 3D district town is one tap away (`TownHub mode`, left-rail Districts/City toggle; DashboardScreen `homeMode` defaults to 'city'). Tests that expect an instant HQ/wall level will need updating.
- *Round 50 — ONE city, simplified navigation (owner request, code only — not yet run):* there is no district/city split any more. **Home = the plot city** (`TownHub` is city-only: the 3D district town, its labels, camera tools, the Places index and the Districts/City toggle are gone). The city's corners carry four fixed **landmarks** (`LANDMARKS` in `CityBuilder.tsx`, art `LandmarkArt`): Business → Empire · Underworld → Crime (shows `HQ N` while locked) · Port → Transport · Factory → Industry. Home HUD: header (profile · HQ · bell · menu) + balances · left rail World · Chat · bottom bar Items · Rewards (daily spin) · Events · Mail · one task card. **Tab bar = City · Business · Army · Quests · Alliance** (`data/mainTabs.ts`; Quests = Portfolio, retitled; HQ/Crime/Legal belong to City). **No screen opens on a district map:** HQ/Portfolio/Crime/Legal start on content (`districtOpen` false), Army never shows `OnlineArmyDistrict`, Business is the plain sector list (Empire Capital map + Living City card removed), Properties defaults to the list (no "3D district" button), Transport/Industry open straight on their management tabs. `useDirectEntryBack()` always returns to the city. Crime and Legal headers carry `UnderworldSwitch` (theme-aware ink). The old Home dashboard of cards is the **Empire report** (`view: 'overview'`, from the menu or a Dashboard notification; home button returns to the city); the town square view is gone. Tests about the 3D town / district maps / tab labels will need updating.
- *Round 51 (overhaul pass, tested):* **City layout** is `components/city/cityPlan.ts` (pure, `cityPlan.test.ts`): a ring with a collision pass, then a grid fallback where the landmarks move to a right-hand column; name tags reserve 84px (64px fallback). Never place map items by hand in `CityBuilder`. Map colours come from `CITY_GROUND` in `theme/skin.ts` (light/dark); HUD chips are `GLASS`; new `hammer` glyph. **Builds:** `busyBuilds`/`builderIssue(builds, hq, now)` free a builder when its timer ends; `tickCityBuilds` refunds an HQ job that is not exactly +1 level and also runs on app resume; a wall that already has levels is placed for free (`ensureWallPlaced` on load). `selectHQUpgradeState(s, now)` (`store/hqSelector.ts`) is the one HQ-upgrade verdict for the card, the city sheet and the header button. Money/income/net worth are read with `toNumberSafe`, never `.toNumber()`. **Errors:** show caught errors through `lib/userMessage.ts` (network failures become one plain sentence). **Clock:** `useScreenNow(ms, enabled)`; Quests badges, goal/challenge refreshes and the bell badge no longer own intervals. Re-pressing the Business tab closes the open sector (`tabPress`). **Removed:** the never-opened district maps (`districtOpen`) in HQ/Quests/Crime/Legal/Army, the Property district view, Empire Capital, the 3D town engine, TabBar3D, `theme/index.ts` and ~40 other unreachable modules. `__SKIN_THEME__` is a dev-only theme handle for browser checks.
- *Density:* `DistrictStats` is one shared strip with hairline dividers (four numbers on one row; 2×2 only under 340dp or large text). `ActionCue` is one row with the button beside the copy.
**HQ gate choke point:** `components/HQGate.tsx` `withHQGate(feature, Screen)` wraps
the gated tab screens in `TabNavigator`; never gate a tab only at a call site.
New redesign copy goes in `i18n/redesignCatalog.ts` (10 columns, placeholders
identical) — it is listed in `scripts/localization-catalogs.cjs` too.

**This redesign never goes to the Play Store.** Don't suggest releases or rollouts.

**Budget phones:** HQ UI reads the snapshot imperatively on a 2s
`useScreenNow` tick, every selector returns a primitive, components are memo'd.

---

## What We're Building
A **Business Tycoon / Idle Simulation** mobile game built with React Native (Expo).
Think AdVenture Capitalist meets GTA's criminal empire — numbers, passive income, crime RPG, satisfying UI, no 3D.

### Core Game Loops
```
Loop 1 (Legit): Earn Money → Buy Property → Passive Income → Upgrade → Balance $/hr Maint → Repeat
Loop 2 (Crime): Train Stats → Commit Crimes → Earn Dirty Money → Launder Offshore → Clear Heat → Repeat
Loop 3 (Trade & Boardrooms): Trade/Short Stocks → Act on Whispers → 51% Takeover → Enact Dividend Mandates → Repeat
Loop 4 (Logistics & Industry): Buy Fleet → Transport Raw Materials → Refine Goods → Fulfill Routes → Repeat
Loop 5 (War): Train Troops → Raid Rivals → Loot Vaults → Treat Wounded → Combat Doctrines → Repeat
Loop 6 (Politics): Fund PACs → Lobby Officials → Pass Regulatory Waivers (SEC Shield, Tax Cuts) → Dodge Audits → Repeat
Loop 7 (Prestige & High Society): VIP Auctions → Luxury Collectibles → Empire Clout → Mega-Projects → Advance Chapters → Repeat
```

---

## Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Expo 54 (managed)** | Zero native config, fast iteration |
| Game State | **Zustand 5 + persist** | Single modular store, AsyncStorage persistence |
| Cloud/Backend | **Supabase** | PostgreSQL, built-in auth, leaderboards |
| Animations | **React Native Reanimated 4** | Smooth tab transitions, toast animations |
| Haptics | **expo-haptics** | Tactile feedback on purchases |
| Icons | **@expo/vector-icons + lucide-react-native** | Dual icon library |
| Navigation | **React Navigation 7 (Bottom Tabs)** | 5 main tabs: Home, Empire, Portfolio, HQ, Crime |
| Gradients | **expo-linear-gradient** | Game-feel dark UI backgrounds |

---

## Architecture

```
src/
├── screens/       → Dashboard, Empire (hub), Portfolio, HQ, Crime, Transport, Finance, Leaderboard, Auth, Onboarding, Collectibles, MegaProjects, Industry
├── components/
│   ├── ui3d/      → Tactical native 3D primitives (Panel, Well, Btn3D, Slot3D, Bar3D, Surface3D, Icon3D)
│   ├── ui/        → General UI (ScreenHeader, PressableScale, ConfirmDialog, InlineBanner, etc.)
│   └── (root)     → Modals (Achievement, DailyBonus, Offline, Prestige, PowerCard, Profile, PropertyDetail, BoardroomModal)
├── store/         → gameStore.ts (composes 32 modular slices), slices/, authStore.ts, types.ts
├── theme/         → tokens.ts (primary), skin.ts (materials), skinTheme.ts, haptics.ts, icons.ts, motion.ts
├── context/       → ClockContext (global monotonic timer), FloatingNumbersContext
├── data/          → 32 game data catalogs (properties, crimes, transport, stocks, boardrooms, politics, collectibles, etc.)
├── hooks/         → useGameLoop, useOfflineEarnings, useCloudSync, useTabBadges, useScreenNow
├── utils/         → formatMoney.ts
├── navigation/    → TabNavigator, TabBar3D
└── lib/           → supabase.ts
```

---

## Theme (src/theme/tokens.ts — primary)

```typescript
bg    = { base: '#07070E', card: '#14141F', raised: '#1C1C2E' }
brand = { 500: '#7C3AED', 300: '#A78BFA', tint: 'rgba(124,58,237,0.12)' }
gold  = { base: '#F59E0B', bright: '#FBBF24' }
semantic = { success: '#10B981', danger: '#EF4444', warning: '#F59E0B' }
text  = { primary: '#F1F5F9', secondary: '#94A3B8', muted: '#64748B' }
```

UI Style: **dark theme + neon accents + satisfying animations + premium glassmorphism**

---

## Key Design Patterns

1. **EmpireScreen hub:** Sector cards → drill-down into content components from other screens
2. **Global clock:** `ClockContext` provides `useScreenNow()` — one timer for all screens
3. **Stable refs in game loop:** `actionsRef.current` pattern prevents interval teardown
4. **AppState pausing:** Game loop stops on background, offline earnings handle the gap
5. **Dual theme system:** `theme/index.ts` (legacy) + `theme/tokens.ts` (new) — consolidation needed
6. **Income surge array:** Multiple surge sources stack via MAX, not overwrite
7. **Offline crew crimes:** Auto-processed during offline period with full success/payout simulation
8. **Unified $/hr Maintenance:** All property and fleet maintenance standardized to `$/hr`

---

## Game Systems

| System | Data File(s) | Store Lines | Screen |
|---|---|---|---|
| Properties | properties.ts | ~200 | PropertiesScreen → EmpireScreen |
| Sub-businesses | subBusinesses.ts | ~100 | PropertyDetailModal |
| Stock Market | stocks.ts | ~200 | FinanceScreen → EmpireScreen |
| **Boardrooms & Takeovers** | boardrooms.ts | ~150 | FinanceScreen → BoardroomModal (51% Control, Dividends) |
| Contracts (2.0) | contracts.ts | ~220 | FinanceScreen → ContractsTab (Clauses, Escrow) |
| Ventures | ventures.ts | ~100 | FinanceScreen → EmpireScreen |
| Loans | loans.ts | ~80 | PortfolioScreen |
| Advisors | advisors.ts | ~60 | PortfolioScreen |
| Research | research.ts | ~80 | HQScreen |
| Operations | operations.ts | ~60 | HQScreen |
| Regions | regions.ts | ~40 | HQScreen |
| Prestige | prestigeUpgrades.ts | ~100 | HQScreen + PrestigeModal |
| Black Market | blackMarket.ts, **blackMarketFloor.ts** | ~80 | FinanceScreen → EmpireScreen |
| Power Cards | powerCards.ts | ~80 | DashboardScreen + PowerCardModal |
| CEO Events | ceoEvents.ts | ~120 | DashboardScreen |
| Auctions | auctions.ts | ~80 | FinanceScreen → EmpireScreen |
| **Collectibles & Vaults** | collectibles.ts | ~150 | CollectiblesScreen (Trophy Room, VIP Auctions) |
| **Politics & PAC** | politics.ts | ~180 | HQScreen → PoliticsTab (Lobbying, Governors, SEC) |
| **Offshore Banking** | offshoreHavens.ts | ~120 | FinanceScreen → OffshoreTab (Tax Havens, Vaults) |
| **Mega-Projects** | megaProjects.ts | ~160 | MegaProjectsScreen (Orbital Tether, Fusion, Hyperloop) |
| **Industry & Manufacturing**| industry.ts | ~150 | IndustryScreen (Supply chains, Refineries) |
| Crime | crimes.ts, crimeItems.ts, crimeTraining.ts, crewMembers.ts, corruptOfficials.ts | ~800 | CrimeScreen |
| Transportation | transportation.ts | ~200 | TransportationScreen → EmpireScreen |
| Underground | contraband.ts, territories.ts | ~200 | FinanceScreen → EmpireScreen |
| Challenges | challenges.ts | ~100 | DashboardScreen |
| **Goals (2.0)** | goals.ts | ~180 | PortfolioScreen (Chapters I-IV, Category Filter) |
| Rivals | rivals.ts | ~40 | LeaderboardScreen |
| Synergies | synergies.ts | ~20 | (passive) |
| Market Events | (inline in store) | ~40 | DashboardScreen |
| **Army & Warfare** | troops.ts, combat.ts, facilities.ts, militaryResearch.ts, warlords.ts | ~750 | ArmyScreen (4-section hub) |

---

## Current Status
- All core systems and advanced late-game expansions fully implemented and functional
- 7-tab navigation: Dashboard, Empire, Portfolio, HQ, Crime, Army, Legal (+ a `__DEV__`-only UI Kit tab)
- **Luxury Collectibles Trophy Room** with VIP auctions, Empire Clout bonuses, and hourly upkeep
- **Political PAC & Lobbying System** with State Governors, Federal Senators, and SEC/Tax regulatory waivers
- **Offshore Banking Havens** (Zurich, Caymans, Monaco, Panama) with anti-seizure wealth vaults
- **Stock Market Boardrooms** with 51% hostile takeovers, Chairman perks, and hourly dividend policies
- **Contracts 2.0** with high-stakes Syndicate Directives (Speed Rush, Escrow Bonds, High Stakes, Shadow Clauses)
- **Strategic Goals 2.0** with Corporate Chapters I–IV, milestone perks, sector category filters, and batch claiming
- **Unified Per-Hour ($/hr) Maintenance System** across Properties, Transportation, and Ledgers
- **Mega-Projects & Industrial Manufacturing** chains
- **5-Phase Macroeconomic Business Cycles** with balanced non-inflationary season mutators
- Clean TypeScript compilation (`npx tsc --noEmit` code 0) and resolved BoardroomModal Rules of Hooks crash

---

## UI System — `skin v1` (3D game look)

The app is migrating from the flat v3 kit (`components/ui/`) to a chunky extruded
casual-game look (`components/ui3d/`), driven by `theme/skin.ts`.

**Core concept — MATERIALS.** Every raised surface is a 5-layer sandwich:
`stroke` outline → `face` gradient → `gloss` sweep → `rim` hairline → `edge`
(a HARD extrusion in a darker shade of the face's own hue). A `Material` names
all five. Never hand-roll colours in a screen — pick a material.

**Contrast is structural, not a review item.** Every primitive publishes its
material via `SurfaceContext`. `<T3D>` reads it and resolves colour from
`ink="primary|soft|muted|good|bad|warn|money"`. Dark-on-light and light-on-dark
are handled automatically, and text strokes auto-disable on light surfaces.
**Say what text MEANS (`ink="good"`), never what colour it is.**

| Primitive | Use |
|---|---|
| `Screen3D` | app canvas + vignette (TabNavigator provides one; don't nest) |
| `Panel` / `Well` | container w/ header band · recessed sub-area |
| `Btn3D` / `IconBtn3D` | extruded buttons — face translates by `depth`, never scales |
| `Bar3D` | progress bar w/ inset track + outlined centre label |
| `Slot3D` | item/reward slot w/ hex qty badge, rarity materials |
| `Chip3D` / `Badge3D` | resource pill · red count bubble |
| `Icon3D` | extruded VECTOR icon — glyph + material, no bitmap |
| `Modal3D` | centred dialog (scrim + paper Panel) |
| `Tabs3D` | inner tab bar — recessed track, active segment raised out of it |
| `Header3D` | screen title (`root` = eyebrow+title, `nested` = back+title) |
| `CanvasBackdrop` | the painted background (gradient + SVG radial key light + vignette) |
| `T3D` + presets | outlined text (`Title`/`Value`/`Body`/`Caption`/`Label`/`Money`) |

**`components/ui/` is now a shim layer.** Button, GameButton, Card, ProgressBar,
SegmentedTabs, StatTile, StatChip, ScreenHeader, InlineBanner, SectionHeader,
EmptyState, Badge and AmountText all re-render on ui3d with **identical prop
signatures**, so every unmigrated screen got the skin without being edited.
Screens passing raw hex (`accentColor`, `color`) are funnelled through
`materialForColor()`, which maps a hue to the nearest material.

⚠️ **`<Card>` renders a LIGHT `paper` panel on purpose.** Screens still using it
put their own dark-navy `<Text>` inside; a steel card would make all of it
unreadable. `<Well>` likewise inherits light when nested in a light panel. When
migrating a screen, drop `<Card>` for `<Panel tone="steel">` **and** convert its
`<Text>` to `<T3D ink="…">` in the same pass — never one without the other.

`components/ds/` (the May design kit) and the pre-ui3d `GameTabBar`/`IconBadge`/`ReportCard`/`Typography` were removed in Nov 2026 — `ui3d` is the only kit.

**Themes.** `theme/skinTheme.ts` holds `'dark' | 'light'` in a module-level
store read via `useSyncExternalStore` (no Provider needed, so modals and the tab
bar stay in sync). A theme maps structural roles to materials — `panel`, `well`,
`bar`, `canvas`. Only those change between themes; buttons, slots and accent
chips keep their own materials in both. Pass an explicit `tone`/`material` only
when a surface must ignore the theme. **A/B toggle:** ☀️/🌙 button in the
Dashboard header (`__DEV__` only) and DARK/LIGHT buttons in the UI Kit.

**Decision: LIGHT is the shipping theme (flipped from dark).** Dark stays
switchable via the same toggle. `theme/skinTheme.ts`'s module-level `current`
default is the single source of truth — flip it there, not per-screen. The
canvas is a wide light→dark falloff plus an SVG radial key light
(`CanvasBackdrop`) in both directions — that gradient depth is what makes
panels feel lit regardless of which end is "default".

**Migration status.**
✅ *Fully migrated* (steel panels + semantic ink):
· Screens — TabBar3D, Dashboard, Empire, Portfolio, HQ, Properties, Settings,
  Auth, Onboarding, Legal, Transportation, Finance, Crime
· Modals — Profile, OfflineEarnings, Prestige, DailyBonus, CrimeResult,
  PropertyDetail, PowerCard (+ PowerCardWidget)
· Settings primitives — SettingsRow, SettingsSection
· `components/ui/Toast.tsx` — restyled onto `Surface3D` (variant material +
  neutral steel icon medallion); position/duration/swipe behaviour unchanged

All screens are now migrated to ui3d — the shim-layer bucket above is empty.
Crime uses `purple` as its primary accent material (skin.ts labels it
"Crime / underground") with `red` reserved for heat/wanted/busted states and
`pink` for Infamy perks. Its former side-drawer (crime history) is now a
scrollable `Modal3D`, matching the Mergers-tab precedent set in Finance.

`LeaderboardScreen` is **dead code** — nothing imports it; Portfolio's Rivals tab
replaced it. Delete rather than migrate.

`TransportationScreen`'s default export (standalone, with its own Header3D) is
also unregistered dead code — only `TransportationContent` is used, embedded in
EmpireScreen's drill-down. Same story for `FinanceScreen`'s default export (a
drawer-nav shell) — only the seven named `*Content` exports
(Stocks/Contracts/Mergers/Ventures/BlackMarket/Auction/History) are consumed,
via EmpireScreen. Both dead shells were deleted rather than migrated.

`AvatarCircle` (exported from ProfileModal) is itself a `Surface3D` — render it
directly, never nested inside a `Slot3D`.

**Dev gallery:** `UIKitScreen` — shows every primitive in every state plus
recreations of the reference art. No longer wired into the tab bar (removed
from `TabNavigator.tsx`/`TabBar3D.tsx` to keep the bottom nav to real
destinations); the file is still there to check changes against — render it
manually or temporarily re-add the `Tab.Screen` when auditing the skin.

**Rules:** the extrusion is always the face's own hue, never neutral navy ·
`'rgba(0,0,0,0)'` not `'transparent'` in gradients · one canvas per screen —
screens inside TabNavigator must NOT add their own `GameBackground`.

**⚠️ Nav icons are VECTOR (`Icon3D`), not PNG.** `theme/icons.ts` still serves
the rest of the app, but anything where icons sit *in a row and get compared*
must use `Icon3D`. `createImageGameIcon` fits a bitmap with
`resizeMode: contain`, so the on-screen glyph size is a function of each PNG's
own aspect ratio and baked-in transparent margin — the eight tab assets ranged
from ratio 0.98 to 1.57, which is why that bar read as "some small, some big,
some weird". No per-icon `scaleMultiplier` tuning fixes it; the next asset
re-introduces it. `Icon3D` authors every glyph in one 32×32 viewBox and derives
its whole palette from a `Material`, so extrusion depth, outline weight and
light direction scale with the icon and match the buttons by construction.
Add glyphs to `GLYPHS` in `Icon3D.tsx`; keep mass inside x:[2,30] y:[3,27.5],
never hard-code a colour, and prefer primitives over hand-written path data.

**Tab-bar glyphs — SECTION bars only.** `Tabs3D` takes a `glyph?: GlyphName`
per tab, rendered at 15px. It goes on bars that are a row of *destinations*
(Portfolio · HQ · Crime · Legal · Transport · the Army War Room) and never on
*filter* bars (All/Wins/Losses, ×1/×5/×25, tier pickers): there the segments are
one set being narrowed, the labels are already a single word, and an icon per
segment buys an `<Svg>` each to repeat what the word said.

Active/inactive use the same two materials the outer tab bar does, for the same
reason — **colour is the selection**: `slate` for every idle segment, `paper`
for the active one, so the glyph reads against whatever accent that bar wears.
Both are theme-independent constants carrying a dark keyline, so neither
disappears in light mode. Adding an icon costs ~20px of segment width, so
`segContentIcon` buys it back out of the horizontal padding — without that, the
non-scrollable 3-tab War Room bar ellipsizes "Espionage" at 360dp.

Glyphs authored for this pass — `target` (goals / raid targets), `truck`
(fleet), `dumbbell` (crime training), `upgrade` (a double chevron, **not** a
wrench: a wrench needs a jaw, shaft and head to read, and all three are
sub-pixel at 15px), `pin` (routes — `globe` already means regions).

**Troop classes, crime stats and crew roles are glyphs too.** The five troop
PNGs are read side by side in the recruit list, in four 24px queue bays and in
every battle report — now `helmet` · `crosshair` · `dagger` · `shield` · `spy`.
Those five glyphs still serve every sub-24px site; at 34px and up the classes
now get **portraits** instead — see `ui3d/TroopPortrait.tsx` below.

The four crime stats reuse the vocabulary `theme/icons.ts` already taught
(`brain` for IQ, `bolt` for agility) rather than inventing a second symbol for
a stat the player already recognises. `fist` is the STAT, `dumbbell` is the
ACTIVITY — the training tab and its strength courses need separate marks.

**Crime glyphs carry the CATEGORY, never the item.** A crime shows its
`primaryStat`, which is what decides the success rate printed right under it;
gear shows the stat it raises; loot shows its rarity class; crew show their
ROLE, which is the only thing that matters when picking who to send. There are
far more catalogue rows than there are readable 20px silhouettes, and the name
is already next to the icon.

**⚠️ `Slot3D`'s locked badge was the literal 🔒 CHARACTER** — sized, weighted
and coloured by whatever emoji font the device shipped, which is the one thing
this kit exists to stop. It is `Icon3D name="locked"` now, app-wide.

Stocks use SECTOR glyphs (`SECTOR_GLYPH`) and contraband uses CATEGORY glyphs
(`CONTRABAND_GLYPH`) for the same reason: a new listing in an existing sector
inherits the right mark for free, and a new sector is a compile error rather
than a silent fallback.

**⚠️ The stock sparkline is an SVG path, not twenty `<View>`s.** The bar-chart
version normalised every stock to full height, so a 40% crash and a 1% drift
drew the identical shape — and cost 200 views that re-rendered on every price
tick. One `<Svg>` with a line, a gradient fill and a dot is 3 nodes.

**Avatars are glyphs, not portraits** (`data/avatars.ts`). Six identities sit in
a picker GRID and are chosen between — the same compare-them-in-a-row case the
tab bar documents. Each identity gets the one OBJECT that names it — `fedora` ·
`wolf` · `briefcase` · `mask` · `key` · `medal` — no two sharing a silhouette.
A face at 24px is three dark smudges; an object still reads.

`AvatarDef` carries a named `material`, not a hex `color` — `materialForColor()`
is the shim for unmigrated screens, and the disc, the picker slot, the ID chip
and the flavour row all derive from that one field. The old `bgColor`/
`borderColor` were never read by anything and are gone.

**`ui3d/AvatarEmblem.tsx`** draws the six as lit medallions — the same
frame/well/gloss sandwich `HeroPortrait` gives heroes — instead of a flat
`Icon3D` glyph on a plain `Surface3D` circle. The object stays the identity
(the reasoning above is unchanged: six read side by side, so a face still
loses to a silhouette); what changed is the frame it sits in and the tone
count on the object itself — `sil`/`det`/`hi` (`m.stroke`/`m.edge`/
`m.face[0]`) instead of the two-tone `c`/`d` an `Icon3D` glyph gets, so a
briefcase gets a lit lock, a key gets gear-notches round the bow, a medal gets
a five-point star. `AvatarEmblem` draws its own surface — like `HeroPortrait`
and `AvatarCircle`, never nest it inside a `Slot3D` or another `Surface3D`.
The picker's selection ring is now a plain absolute-positioned overlay circle
(`s.pickerRing`, coloured from `resolveMaterial(av.material).rim`) rather than
`Slot3D`'s built-in `selected` prop, for the same nesting reason.

**The Profile ID card is a PLAYER CARD.** It was a 72px disc beside two lines of
text — so picking one of six identities changed a thumbnail and nothing else.
The card now opens on a banner painted in **the avatar's own material** (`flush`
Panel, since the band must run edge-to-edge; `Panel`'s face already clips to the
radius, which is what lets the 84px portrait hang 30px over the seam). The band
carries the rank title, and **LEVEL rides on the portrait** as a gold badge —
it was a 9px label buried in the XP row, and it is the one number a player quotes
about themselves. `avMat.tone === 'light'` picks the band icon's material by
hand: `T3D` flips its ink off `SurfaceProvider` automatically, but `Icon3D` does
not, so a `paper` crown that reads on a purple band vanishes on the gold one.

**⚠️ The picker's unpicked slots must not be `dim`.** `skin.ts` defines `dim` as
"locked / unaffordable", so five of the six identities read as unearned when all
six are free — the action-button rule again, applied to a chooser. Unpicked is
`slate` (plainly pressable, plainly not current); selection is carried by
saturation plus the ring. `title` and `flavor` had been authored since the
catalogue was written and rendered nowhere; they are now one shared row under
the grid, which costs no cell width.

**Tab bar state:** colour IS the selection. Every idle tab shares one neutral
material (`slate`) so the resting bar is calm and the active tab is the only
saturated thing in it; active additionally lifts 9px and scales 1.16 on a
well-damped spring (`SETTLE`, damping 20 — *not* the kit's bouncy `press.up`,
which made the whole bar wobble on every navigation). Never put a `cast.*`
shadow on an icon container: RN casts shadows from the view's RECTANGLE, so on
a transparent icon wrapper it paints a square halo behind the glyph.

**⚠️ An action button's colour encodes AVAILABILITY, never category.**
A grey/`slate` button reads as "you cannot press this". So a perfectly usable
action must never be grey just because its category happens to map to a neutral
material. This bit CrimeScreen: the Execute button reused the crime's
`TIER_MATERIAL`, which is `slate` for petty crimes, so every low-tier crime
looked disabled while being fully playable.

```
can act        → its own accent (green = confirm/buy, blue = neutral, red = attack)
cannot act yet → 'dim' + a label that says WHY ("Need $60.0M", "All queues busy")
```

Category identity is already carried by the medallion, the chip and the header
band — it does not need to be repeated on the button. `ArmyScreen`'s
`actionMaterial(enabled, accent)` helper is the canonical expression of this.

---

## The City (`src/components/city/`)

An SVG diorama on the Dashboard that assembles itself from `ownedProperties`.
Buy a casino, a casino appears; upgrade it, it gets taller. It exists because
every other surface in this game renders the empire as numbers, and nothing
showed the player the thing they built.

**It is a pure VIEW.** It grants no money, consumes nothing, and is not an input
to any balance calculation. Tapping a building pops a label and fires a haptic —
deliberately *not* a cash faucet, so the city can never become a tap-to-earn
mechanic somebody has to balance. Keep it that way.

| File | Role |
|---|---|
| `cityLayout.ts` | **pure, store-free, React-free** — state in, placements out |
| `buildings.tsx` | one SVG silhouette per `PropertyTier` |
| `EmpireCity.tsx` | scene composition, sky, hit targets, coin pops |

**Two invariants, both covered by `cityLayout.test.ts` (22 cases):**

- **Deterministic.** Every position, size and lit window comes from a hash of a
  stable key (`${propId}#${i}`), never `Math.random()`. A random layout
  reshuffles the skyline on every income tick — the city visibly twitches once
  a second. The same save must always draw the same city.
- **Budgeted.** `MAX_LOTS = 24` is a hard ceiling; counts map to slots through
  **`sqrt`**, not linearly, so 10 000 apartments read as "a lot of apartments"
  instead of a wall hiding the one skyscraper you saved three sessions for.
  Slots are also clamped to the owned count — the city may show FEWER buildings
  than you own, **never more** (owning one apartment used to draw six).

**Zoning, not a skyline.** A megayacht is not a building on a street. `TIER_SPEC`
assigns each tier to `sky` / `back` / `mid` / `front` / `water`, which is what
makes it read as a place you own rather than clip art in a row.

**Perf.** `useScreenNow(60_000)` is called *inside* `EmpireCity`, never hoisted
into DashboardScreen — the scene is a function of the hour, so a per-second
clock would redraw ~30 SVG nodes for a colour change no eye can see.
`<CityScene>` is memoised on (plan, night bucket, heat bucket) so a tap mutates
only the pop list and does not rebuild the skyline. The scene is otherwise
static: all motion is a Reanimated **transform** on an overlay `<View>`, never
an animated SVG prop.

Hit targets are RN `<Pressable>`s overlaid on the SVG, not `<G onPress>` —
vector hit-testing on a thin silhouette is unreliable across platforms, and the
overlay hands the coin pop its pixel coordinates for free.

`jest.config.js` `testMatch` now includes `src/components/**/*.test.ts` for this
suite. Pure `.ts` only — nothing there mounts a component tree.

---

## The Nemesis — Cassian Vale (`src/data/nemesis.ts`)

One named antagonist who actually takes from you, across a 6-chapter arc.
`rivals.ts` is a RACE — seven leaderboard names growing on their own clock. A
rival has never once reached into the player's pocket. Vale does: he skims a
slice of income every second and raids on-hand cash on a timer. He is the
downside the economy never had.

| File | Role |
|---|---|
| `data/nemesis.ts` | **pure, store-free** — chapters, escalation, loot rules |
| `store/slices/nemesisSlice.ts` | state + the tick |
| `components/NemesisCard.tsx` | Dashboard card + message inbox |

**Two hard rules, both covered by `nemesis.test.ts` (38 cases):**

1. **The vault is never lootable.** `raidTake()` has no vault parameter, by
   design — it reads on-hand cash and dirty money only. Banking is the
   counterplay and the raid message says so out loud. Same rule army raids
   already follow.
2. **The skim is a CAPPED MULTIPLIER, never a subtraction.** `MAX_SKIM` is 18%.
   An uncapped or additive drain can take income to zero and soft-lock the run
   — at which point the only exit is an arc the player can no longer afford to
   progress. It must sting and never stall. Applied last in
   `_computeIncomePerSecond`, to the whole figure.

**⚠️ Vale's garrison is a FIXED number plus a shallow slope
(`VALE_PLAYER_SCALE = 0.15`), never a multiple of the player's army.** The first
version derived his force as `playerTroops × 1.85`, which makes him permanently
85% larger than whatever you bring — the finale was unwinnable at *any* army
size and the arc had no ending. This is the identical failure `rivals.ts`
documents for net worth ("unbeatable for any multiplier > 1"). A fixed wall plus
a shallow slope is what makes it a goal you build PAST.

**Every gate is a requirement against a system that already exists** —
properties → net worth → corrupt officials → fleet → troops → a battle. That is
the whole point: it turns flat level-gating into a reason.

**Grudge (0–100)** scales pressure *within* a chapter. It compounds while he is
ignored and only falls on forward progress against the current objective, so the
number on screen always has an action attached to it.

**⚠️ Every `useGameStore` selector in NemesisCard returns a PRIMITIVE.**
`nemesisGate()` builds a fresh object per call and zustand compares snapshots by
reference — selecting it directly gives "The result of getSnapshot should be
cached" and an infinite render loop that takes the whole Dashboard down.

`SAVE_VERSION` is **13**. `nemesisIntroduced` starts false even for a maxed save;
the arc opens itself once the player owns `NEMESIS_INTRO_PROPERTIES` (10).

---

## The Season Ladder (`src/data/season.ts`)

A weekly ranked ladder. `data/season.ts` is **pure and store-free**, tested by
`season.test.ts` (25 cases) — rollover is the part that is impossible to
exercise by hand, because you would have to wait a week to see it once.

| File | Role |
|---|---|
| `data/season.ts` | window maths, tiers, score, rollover |
| `store/slices/seasonSlice.ts` | adoption, claims, history |
| `lib/seasonLadder.ts` | Supabase submit / fetch / rank |
| `supabase/season_scores.sql` | **run this before shipping** |
| `components/SeasonCard.tsx` | Dashboard card |

**⚠️ REWARDS ARE COSMETIC ONLY.** Titles and frames — never income, never a
multiplier, never currency. `SeasonReward` has no field that could carry power
and must not gain one. A ladder that grants power compounds: miss one week and
you are permanently behind everyone who did not, with no way to catch up. That
turns an idle game into a job with a shift rota.

**The window is DERIVED, never stored.** A season is a fixed 7-day slice from a
Monday-00:00-UTC epoch, so every client computes the same id from the wall clock
and rollover needs no server tick and no cron. Storing `seasonEndsAt` would let
a drifting (or deliberately set) clock desync a player from everyone else's week.

**Score is the season DELTA, not lifetime total** — `totalEarned` minus an
anchor captured when the season opened. Ranking on lifetime would freeze the
board in install order, where a new player could never move.

**`seasonId: 0` means "never initialised".** The first `tickSeason()` adopts the
live season and anchors the score at the player's *current* `totalEarned` —
otherwise a veteran with $1e15 lifetime earnings is handed Diamond on their first
tick of a season they have not played. Verified: a $5e13 save adopts at score 0.

**Titles survive rollover; claims do not.** Each season is claimed on its own
merits, but cosmetics you earned stay yours.

Same primitive-selector rule as NemesisCard applies in `SeasonCard`.

**⚠️ The card never named the prize.** A season grants exactly one thing — a
TITLE — and the footnote said "Rewards are cosmetic titles only" without
printing a single one, so the only way to learn what Silver was worth was to
reach Silver. Identical defect to the Daily Bonus calendar's seven anonymous
squares. The tier you hold and the tier you are climbing to now both carry
their title, and the claim button's sublabel names what is waiting.

**Unreached tiers were `dim`** — a ladder you are actively climbing rendered as
a row of grey, the same misuse the action-button rule and the hero roster
document. Every pip carries its own tier material now; the STATE language is
the Daily Bonus grid's: claimed = neutral `slate` + a check (done, not
disabled) · claimable = its accent + the `!` hex badge + the ladder's only
white ring · ahead = its accent at full saturation. A `LadderRail` behind the
pips (groove colour derived from `useSurface()`, so it stays carved in both
themes) fills to `(rungsCleared + tierProgress) / 5` — without it five
medallions read as five unrelated icons rather than one climb.

**`TIER_GLYPH` replaced five single letters.** B·S·G·P·D in five 34px squares
is the compare-them-in-a-row case the tab bar documents, and the letter only
repeated the label directly beneath it: `medal` · `star` · `trophy` · `crown` ·
`gem`, no two sharing a silhouette, escalating in the ladder's own order. The
**header band wears the tier you hold**, so ranking up repaints the card instead
of changing a caption.

---

## The Market Event banner (`components/MarketEventBanner.tsx`)

The last Dashboard card still on the pre-skin kit: raw hex (`#FFF5E4`,
`#16A34A`, `#1E293B`), raw `<Text>` on hard-coded `Nunito_900Black`, a
hand-rolled progress bar and an `EmojiIcon` — a cream rectangle sitting among
lit panels, ignoring the theme entirely.

**⚠️ It owned a private `setInterval`**, which also kept ticking while the
Dashboard was off-screen. `EventTimer` is now the only part subscribed to
`useScreenNow(1000)`, so the per-second re-render is one label plus one
`Bar3D`, and it unsubscribes when the tab loses focus. The slide-in stays — it
is a `translateY` transform on the wrapper, never an animated layout property.

**The multiplier was prose.** It lived inside `description` ("Apartments earn
2x") in an 11px grey caption while the largest element on the card was a
decorative emoji — yet it is the only number that decides what you do (a boom
is a cue to spend down and collect; a recession is a cue to wait). It is the
hero figure now, printed as `×2.5` / `−70%`, with polarity carried by the
material so the verdict reads before any word does.

`TIER_GLYPH` and `TIER_LABEL` are exhaustive over `PropertyTier | 'all'`, so a
new event in an existing tier inherits the right mark for free and a new
property tier is a compile error rather than a silent fallback — the rule
`SECTOR_GLYPH` and `CONTRABAND_GLYPH` already follow. `TIER_LABEL` replaced
`def.description` as the subtitle: those strings ("All income −70%") restate
the multiplier that is already the hero figure, so the card printed one fact
twice and the SCOPE nowhere.

---

## The Ledger (`src/data/ledger.ts`)

Portfolio's **Ledger** tab — the empire-wide balance sheet. It exists because
the game applied downside it never showed you: maintenance was folded silently
into income, salaries ticked every 60s from nowhere visible, army upkeep lived
only in the Army tab, and Vale's skim was invisible outside his card. A player
could watch income fall with no way to find out why.

| File | Role |
|---|---|
| `data/ledger.ts` | **pure, store-free** — snapshot in, structured ledger out |
| `store/ledgerSelector.ts` | the only file that knows WHERE each number lives |
| `components/LedgerTab.tsx` | renders it |

Four sections: **what you own** (every asset class, valued at purchase cost to
match `netWorthParts`) · **what drains you** · **what you owe** · **what can
cost you**. Every row names the screen that acts on it.

**⚠️ THE DOUBLE-COUNTING RULE.** `incomePerSecond()` is ALREADY net of property
maintenance *and* Vale's skim. Both are reported as `alreadyDeducted` lines —
shown to the player, dimmed, labelled "already inside your income", and **never
subtracted again**. Only salaries and army upkeep are live drains. Get this
wrong and the net figure disagrees with the money actually landing in the
player's balance, which is worse than showing nothing. Covered by
`ledger.test.ts` (23 cases).

Dirty money is excluded from the asset total (matching `netWorth`: not
spendable until laundered) but surfaced as a *liability*, since it is raidable
at 20%.

Same primitive-selector rule as NemesisCard/SeasonCard, and it bites harder
here: `selectLedger()` builds a fresh object per call, so `useGameStore(selectLedger)`
is an infinite loop. `LedgerTab` reads `getState()` imperatively and refreshes
off `useScreenNow(1000)`, which also unsubscribes while the tab is unfocused.

---

## Cross-system surfaces (Portfolio · HQ · Goals)

Three surfaces exist because the game applied things it never showed you.

| Surface | File(s) | Answers |
|---|---|---|
| **Ledger** (Portfolio tab) | `data/ledger.ts` · `store/ledgerSelector.ts` · `components/LedgerTab.tsx` | what do I own · what drains me · what do I owe · what can cost me |
| **Command** (HQ tab) | `data/command.ts` · `store/commandSelector.ts` · `components/CommandTab.tsx` | what is RUNNING and what is sitting IDLE |
| **Every system** (Goals) | `data/goals.ts` (`GOAL_SYSTEMS`, `getSystemGoals`) | one live objective per system |

Both data files are **pure and store-free**, tested (`ledger.test.ts` 23,
`command.test.ts` 18). The `*Selector.ts` files are the only ones that know
WHERE each number lives.

**⚠️ THE DOUBLE-COUNTING RULE.** `incomePerSecond()` is ALREADY net of property
maintenance *and* Vale's skim. Both are reported as `alreadyDeducted` lines —
shown, dimmed, labelled "already inside your income", **never subtracted
again**. Only salaries and army upkeep are live drains.

**`idle` is not a synonym for `ok`.** An empty research lab is unspent
throughput, and catching it is the entire point of the Command board — so idle
rows are BLUE, never grey (grey reads as "disabled", the same trap the
action-button rule documents).

### ⚠️ THE GOALS BADGE AND THE GOALS LIST WERE TWO DIFFERENT SETS

Reported from a live save: *"there were 3 goals i claimed them but the top bar
still has 3"*. Three surfaces each ran their OWN loop counting finished,
unclaimed goals across all 56 — `usePortfolioBadges`, `computeBadges` in
`useTabBadges.ts`, and `notificationSelector`'s `claimableGoalCount` — while
`GoalsTab` drew only the three `getActiveGoals` features. And `pickRotating`
picks those by CATEGORY ROTATION **without ever consulting progress**. So the
goals the badge counted were, in general, not the goals on the screen it sent
you to: the player claimed three and the badge went on pointing at three others
they could not see.

`getClaimableGoals(claimedGoalIds, progress)` is now the single definition, and
**the badge is the length of the list the tab draws.** GoalsTab renders every
claimable goal in a "Ready to claim" section at the top and filters them out of
the rotation below, so badge N ⟺ N claim buttons. Sorted by reward, so the
biggest claim is the one at the top.

**⚠️ A COUNT IS NOT MONEY.** Both goal surfaces formatted every target as
currency — Portfolio through `fmt`, so *"Own 5 sub-businesses"* read
`$0.00 / $5`, and the Dashboard through `fmt(…, { noPrefix: true })`, which
drops the sign but still prints `5.00 / 100.00` properties. `formatGoalAmount`
is the one formatter, and `isMoneyGoal` is exhaustive over `targetType` so a new
metric has to declare which it is. (`ChallengesTab`'s `fmtProgress` had always
done this correctly — goals never did.)

**⚠️ Goals rank by PROGRESS FRACTION, never raw `targetValue`.** Targets within
a system use different units ("3 routes" vs "10 vehicles"), so ordering by the
raw number picks whichever metric happens to use small integers — it showed
"Run 3 routes" (0%) to a player with 12 vehicles and hid a *completed* "Field
100 troops" behind "Win 5 battles". `getActiveGoals` still features only 3
goals by difficulty; `getSystemGoals` is what makes every system visible.

`store/goalSelector.ts` is the **single** builder for goal progress — four call
sites used to hand-build it, which is why the catalogue never grew past Loop 1
(and why two of them had `upgradeCount: 0` hard-coded).

**Light mode:** passing an explicit `tone` to `<Panel>` means *ignore the
theme*. The migration used `tone="steel"` everywhere, which pinned the whole app
dark and made the ☀️/🌙 toggle a no-op. Screens now omit `tone`; only `Modal3D`
dialogs and the UI Kit gallery pin deliberately. `T3D ink=` flips contrast
automatically — verified light: panel luminance 192 / text 103, dark: 55 / 160.

---

## The Analyst (`data/analyst.ts`) — the game's ML

The one surface that PRICES a purchase against another purchase. The Ledger says
what you own, the Command board says what is idle, Goals say what the next
objective is and Notifications say what is urgent — none of them answer *"I have
$4.2M, what should I buy?"*, which is the question an idle game is made of. It
is a ranking engine over ~41 live candidates plus a bounded online bandit that
learns the player's revealed taste from their own accept/ignore behaviour.

| File | Role |
|---|---|
| `data/analyst.ts` | **pure, store-free** — scoring, the learned weights, wording |
| `store/analystSelector.ts` | the only file that knows WHERE each number lives |
| `components/AnalystCard.tsx` | the Dashboard card |

Tested by `analyst.test.ts` (32) and `analystSelector.test.ts` (17) — the split
matters: the pure tests assert the DESIGN claims, the selector tests catch wiring
faults that produce perfectly well-formed numbers that happen to be wrong.

**It is an ADVISOR, not a faucet.** Every button presses the same reducer at the
same price the real screen charges. It grants nothing, discounts nothing and is
not an input to any balance calculation — the same rule `EmpireCity` carries, and
for the same reason: a recommender that also pays out is a second economy nobody
budgeted.

### ⚠️ `gain` is MEASURED, never derived

```
gain = ips(state + purchase) − ips(state)
```

`_computeIncomePerSecond` folds in per-tier upgrade bases, milestone bonuses,
per-tier milestone CAPS, count-scaling maintenance, enterprise doubling, market
events, advisor/research multipliers, region bonuses, reputation, economic phase,
prestige, synergies, surges, heat, contract multipliers, Vale's skim and the tax
garnish. A hand-written formula would have to restate ~25 multiplicative terms,
two of which make the *same* purchase worth different amounts at different
counts. Cloning the state and re-running the real function means a future balance
change moves the advice with it, automatically and for free.

**⚠️ The clone must have `transportIncomePerSec` REBOUND.**
`_computeIncomePerSecond` calls it as a METHOD, and on a spread clone that method
is still closed over the live store's `get()` — so every fleet candidate measures
a gain of exactly zero and the entire transport half of the game silently
vanishes from the advice. `withState()` rebinds it; a dedicated test asserts a
fleet buy measures a real gain. `derived.ts` exports uncached
`incomePerSecondOf` / `transportIncomePerSecOf` for this: the normal getters
memoise on `(state identity, 200ms)`, which is exactly wrong for evaluating
dozens of hypothetical clones inside one tick.

**Every candidate is ONE purchase, never a bundle**, and every price is the
DISCOUNTED price the reducer actually charges (`propertyCostDiscount` /
`propertyUpgradeDiscount` were made `export` for this). An advisor is quoted
**net of `monthlySalary / 60`** — it is the only candidate that also costs money
forever, and ranking it on gross would top a payback board with a hire that loses
money.

### The objective is TIME TO VALUE

```
timeToValue = waitSec + paybackSec        // save for it, then earn it back
score       = timeToValue × weightFor(affinity, category)   // lower is better
```

Ranking on payback alone recommends things you cannot buy for two hours; ranking
on affordability alone recommends whatever is cheapest, forever. A move that can
never repay (`gain <= 0`) is dropped, as is anything under `MIN_LIFT` — a NOISE
floor, not a balance lever.

### ⚠️ The bounds are the whole safety argument

`weightFor` maps affinity into **[0.80, 1.25]** and nothing else touches the
ranking. Without that clamp the model starves: a category ranked to the bottom is
never shown, never gets taken, and so can never earn its way back — the classic
bandit failure. It is a **capped multiplier, never a subtraction**, the same
shape `MAX_SKIM` uses for Vale and `garnishMultiplier` for tax arrears. Asserted
by a 500-iteration starvation test: a maximally-ignored category still wins the
board with a genuinely better move.

**An ignore is weak evidence** — `IGNORE_RATE` is a third of `LEARN_RATE`,
because a player who bought nothing may simply have been broke. `applyOutcome` is
pure and only touches categories present in `taken`/`shown`, so the model updates
on evidence and never on ambient state. Pressing an *unaffordable* row still
records intent: they told you what they want, they just cannot have it yet.

**The model opens EMPTY and is never seeded.** `SAVE_VERSION` is **16**; the
migration writes `{}` and stops. Preloading a taste for property from a returning
player's 400 apartments would be inventing evidence — owning a lot of something
is not the same signal as CHOOSING it over an alternative offered alongside. Same
refusal as v14's on `taxArrears`.

### Perf

The expensive half (candidate generation, ~41 income evaluations — measured at
**1.8ms median / 2.5ms max** on a maxed 12-tier empire) is memoised on the
ownership maps, so it re-runs only on a purchase. The cheap half (ranking) runs
on a 5s `useScreenNow` tick that unsubscribes while the Dashboard is unfocused.
Same primitive-selector rule as LedgerTab/CommandTab — `selectAnalystBoard`
builds a fresh object per call, so it must never be passed to `useGameStore`.

Both upgrade categories would take the `upgrade` chevron, so fleet upgrades wear
`wheel` — the no-two-share-a-silhouette rule. The card hides until the first
property is owned: before that, income is zero, every unaffordable move has an
infinite wait and gets dropped, so the board would show only what cash can
already buy, which is the tutorial's job.

### The second board — trades (`data/analystPlays.ts`)

The Analyst's purchase board answers *"what should I buy"*. `analystPlays.ts` is
the other half: what to **trade** — stocks and contraband, where the move is a
price, not a permanent asset.

#### ⚠️ THE ANCHOR IS THE STATIONARY MEAN, NEVER `basePrice`

A discount has to be measured against the price a line actually reverts to, and
that is **not** its `basePrice`. Both generators are multiplicative — each tick
scales the price by `(1 + d)` with `d` roughly symmetric around a pull back
toward base — and for a multiplicative walk the drag is real:

```
E[d] = 0   but   E[ln(1+d)] ≈ −E[d²]/2 = −v²/6      (d uniform on [−v, v])

anchorPrice(base, v, r) = base × exp( −v² / (6r) )   // r = per-tick reversion
```

Volatile lines settle far below their nominal base — CryptoBit's stationary mean
is **53%** of `basePrice`. Ranking against base therefore called a line trading
at its own long-run average a *47% discount* and recommended buying it forever.

The formula is **derived, not fitted**, and it is checked against the game's own
`nextStockPrice` / `nextContrabandPrice` over every live catalogue volatility
(200 runs × 3,000 ticks, 1,000 burn-in, 8% tolerance). A volatility or reversion
retune fails that test rather than silently corrupting the advice — the same
discipline `warRoom.ts` uses when it imports `DEFENDER_HOME_DEFENSE` instead of
copying it. The test also asserts the negative: `basePrice` alone is *badly*
wrong, a line resting at its anchor is never offered as a buy, and the anchor
falls monotonically with volatility.

**⚠️ The verification RNG must be mulberry32.** The first pass used
`(s * 1103515245 + 12345) & 0x7fffffff`, which overflows 2^53 in a JS double and
biased the measured mean by up to **12%** — the same order as the effect being
measured, so the simulation agreed with whatever it was asked to confirm.
`Math.imul`-based mulberry32 brought the error to ≤5.1%. The test documents this,
because a cheap LCG is exactly what somebody reaches for next time.

Reason strings quote the anchor by name and say the line drifts back toward it
every 15s, so the claim on the card is the claim the maths makes.

---

## Gold coins and rewarded ads (`data/goldCoins.ts` · `lib/rewardedAds.ts`)

The premium currency, the ad adapter, and the wallet. It exists so the Analyst
has a price and the game has a way to earn revenue that does not sell power.

| File | Role |
|---|---|
| `data/goldCoins.ts` | **pure, store-free** — sinks, caps, local-day clocks (19 tests) |
| `lib/rewardedAds.ts` | provider-agnostic adapter; nothing else imports an ad SDK |
| `store/slices/goldSlice.ts` | balance, day counters, `unlockedSinks` |
| `components/GoldCoinsModal.tsx` | the wallet |
| `components/AnalystCard.tsx` | `AnalystLockedCard` — the pitch |

### ⚠️ COINS BUY ACCESS AND COSMETICS. NEVER INCOME.

The rule is a TYPE, not a review item:

```ts
export type CoinGrant = 'access' | 'cosmetic';
```

`CoinSink.grants` is that union, so a sink that pays cash, income, a multiplier
or any resource has nowhere to declare itself and cannot be added without
deleting the rule first. The wallet prints the promise out loud — *"nothing you
watch can be traded for an advantage over someone who doesn't"* — and that
sentence stays true exactly as long as the union has two members. A test asserts
every catalogue entry grants one of the two. If the copy ever has to be softened,
the feature is wrong, not the copy.

### ⚠️ ADS ACCELERATE, THEY NEVER GATE.

Every sink is reachable **without watching anything**. `DAILY_FREE_COINS` (2) is
claimed for nothing, `COINS_PER_AD` (5) is capped at `DAILY_AD_CAP` (10/day), and
the Analyst costs 50 — so it is 10 videos today, or 25 days of free claims, and
both numbers are quoted on the locked card side by side. `unlockProgress()`
returns `adsToGo` **and** `freeDaysToGo` together for exactly that reason: the
free path can never be quietly dropped from a surface by someone who only wired
up the one that earns money. Two tests hold the shape rather than the values —
no sink may cost more than 60 days of free claims, and a day of ads may not be
worth more than a fortnight of patience — so a retune passes and a redesign
fails.

The wallet draws the free button **first, above the ad button, at the same size,
in a full accent material.** That ordering is the difference between an offer and
an ad wall, and it costs revenue on purpose.

### ⚠️ THE REWARD IS GRANTED ON THE EARNED CALLBACK. NOTHING ELSE.

Not on `show()` resolving, not on the ad closing, not on a timer, not
optimistically with a rollback. `showRewardedAd()` tracks `earned` as its own
flag set by AdMob's `EARNED_REWARD`, and the `CLOSED` handler only ever REPORTS
it — because "the ad appeared" and "the player watched it" are different events
and granting on close is the standard way a rewarded integration becomes fraud
(open, background the app, come back to a coin). `AdResult` keeps `dismissed`
(they changed their mind), `unavailable` (no fill / no SDK) and `error` distinct
so the UI can say which. `grantAdReward()` re-checks the daily cap in the store
and never trusts the caller.

### ⚠️ THE SDK IS LOADED LAZILY, AND THE SIMULATION MUST SAY SO

`react-native-google-mobile-ads` is a native module: absent in Expo Go, on web,
and in this repo until somebody with an AdMob account installs it (the SETUP
block at the top of `rewardedAds.ts` has the five steps). The `require` is inside
a `try`, so a missing SDK degrades to `SimulatedProvider` — a real 3-second wait
routed through the identical earned/dismissed path — gated on `__DEV__`, because
a release build that silently mints coins is the money-printer this whole system
is designed around.

**`adsAreSimulated()` exists because the stub was reported as a bug.** A button
reading "Watch a video · +5" that paid out without ever playing a video is
indistinguishable from a broken reward, and that is the correct reaction to have
to it. Every surface offering an ad has to label the state: the button sublabel
reads *"Simulated · no real ad · N/10 left"* and the toast subtitle reads
*"Simulated ad — dev build only"* — the toast carries it too, because it is the
part that appears over other screens and so the part most likely to be seen out
of context.

### The rest of it

**The day is LOCAL, deliberately** — the opposite of `season.ts`'s Monday-UTC
epoch. A ladder must give everyone the same week; a daily allowance must reset at
*your* midnight, or a player in UTC+12 gets their free coins at lunchtime.

**`SAVE_VERSION` is 17.** The migration opens every save at **zero** coins,
including a maxed one — a premium currency granted free at migration is a
currency whose price list was written for a different amount of it, and the
balance is indistinguishable afterwards from one earned with ads. `unlockedSinks`
is ACCESS the player paid for: persisted like `seasonTitles`, and **not reset by
prestige** (`prestigeSlice` lists the fields it clears explicitly, so this is
already true — keep it that way).

**Coins are reachable from three places**: a `Chip3D` on the Dashboard's "Cash on
hand" label row (the second currency, beside the first, and the balance doubles
as the way in), a Settings section, and the locked Analyst card. The HUD header
was rejected — its action row is already three 38px buttons wide and its own
comment records that the last thing added there clipped the rank title at 360dp.

**`AnalystLockedCard` shows the SIZE of the answer, never the answer** — "RANKED
27 purchases · BEST PAYBACK 4m" — so the pitch is verifiable rather than a
promise, and no ranked row leaks. It does not subscribe to the clock: a teaser is
memoised on the ownership maps, so a locked card costs nothing per second.

**Not done here:** creating the AdMob account, its ad units, and the
`prebuild`/EAS build that makes any of the real path run. Those need an account
and payment details and are the owner's to do.

---

## Ad boosts (`data/adBoosts.ts` · `hooks/useAdBoost.ts` · `components/AdRescueButton.tsx`)

The second ad system, and the one that sells power. Nine boosts across six
surfaces, all driven from one pure catalogue and reached through one hook.

| File | Role |
|---|---|
| `data/adBoosts.ts` | **pure, store-free** — the catalogue, the caps, the clocks, the level ladder (42 tests) |
| `store/slices/adBoostSlice.ts` | the single writer: `grantBoost`, `checkLevelUp`, `claimLevelUp` |
| `hooks/useAdBoost.ts` | the ONLY place a rewarded video is shown for a boost |
| `components/AdRescueButton.tsx` | the one button shape, on all six surfaces |
| `components/TurboBoostCard.tsx` | the Dashboard's 2× card |
| `components/LevelUpModal.tsx` | the celebration |

### ⚠️ IT DOES NOT SHARE THE GOLD-COIN PROMISE, AND MUST NOT CLAIM TO

`goldCoins.ts` guarantees `CoinGrant = 'access' | 'cosmetic'` — a coin can never
buy an advantage. **A 2× turbo is exactly such an advantage.** These are two
systems with two different promises, and conflating them was the first thing that
went wrong: the wallet's footnote read *"nothing you watch can be traded for an
advantage over someone who doesn't"*, which this feature made false on the day it
shipped. The copy is now scoped to coins, and the boosts state their own weaker,
still-real guarantee:

```
capped every day  ·  always temporary  ·  never the only way through
```

Each clause is structural, not a review item. `dailyCap` is a **required** field
on `BoostBase`, so a boost with no cap does not typecheck. A `TimedBoost` must
declare both `grantMs` and `maxStackMs`, so a permanent grant has nowhere to
live. And every surface that mounts a rescue already has a non-ad path — jail
expires, heat decays, energy regenerates, research finishes, the bill can be paid
— so the button buys TIME the player would otherwise wait through. Two tests hold
the shape rather than the values (total caps ≤ 120/day; the hero draw is the
tightest cap), so a retune passes and a redesign fails.

### ⚠️ THE ORDERING IN `useAdBoost` IS THE WHOLE SAFETY ARGUMENT

```
1. cap check       ── before any video plays
2. ceiling check   ── same, for a timed boost already at max stack
3. availability    ── adsAvailable() before the button is even pressable
4. await the ad    ── the ONLY thing that can produce `earned`
5. grant           ── grantBoost(), which re-checks the cap itself
```

**A failed ad costs the player nothing** — not the allowance, not any state.
`dismissed` / `unavailable` / `error` are three distinct toasts because they need
three distinct reactions; a single "something went wrong" teaches players to stop
pressing the button, which is the one outcome this system cannot survive. The
allowance is spent on the GRANT, never on the attempt: charging for an attempt
means a player with bad ad fill loses the day to a network problem they cannot
see and did not cause.

### ⚠️ TURBO IS ITS OWN FIELD, NOT `addSurge`

`turboBoostUntil` is applied in `_computeIncomePerSecond` as
`turboMultiplier(...)`, **inside** the gross figure so Vale's skim and the tax
garnish still take their cut of the doubled number. It is deliberately not an
income surge: `addSurge` stacks by MAX, so a turbo and a CEO surge would swallow
each other and the player would pay attention for something they already had.

Stacking is clamped by `extendBoost` at `TURBO_MAX_MS` (30 min), and **the
ceiling is printed on the card the whole time it runs** — a bar filling toward
it, plus a `dim` button reading "Already at the cap · 30 minutes is the most that
can run at once". A player who watches a seventh video and finds it silently does
nothing has been charged attention for nothing. Same reasoning as the CEO-surge
budget: a surge that outlasts its own cooldown is a permanent multiplier spelled
as a temporary one.

`TurboTimer` owns the `useScreenNow(1000)` subscription and nudges its parent
exactly once, on expiry — the `MarketEventBanner`/`EventTimer` split, applied to
a card that sits directly under the Dashboard hero.

### ⚠️ THE LEVEL-UP REWARD IS GRANTED BEFORE THE AD

The one place in the app where that ordering is correct, and it is the exact
reverse of the rule `rewardedAds.ts` states in capitals for everything else.
`claimLevelUp()` pays and closes; `showInterstitial()` is then fire-and-forget
and **returns `void` specifically so nobody can reintroduce an `await`**.

The asymmetry is the point. Everywhere else the player pressed a button that
named a reward, so withholding it until `earned` is honest. Here the video was
never requested — it rides along on a celebration the player earned by playing —
so making the reward wait on it would be charging for something already bought.
No fill, no SDK, instant kill: they are already paid and already back in the game.

**⚠️ THE BONUS IS A FLAT TABLE AND MUST NOT TRACK INCOME.**
`levelUpCash(level) = $5,000 × (level − 1)` — $5K at level 2, $45K at level 10,
$375K at level 76. It takes **no `incomePerSec` argument**, and a test asserts
its arity so re-adding one fails the suite.

It shipped as `max(flat, 10 minutes of current income)`, on the reasoning that a
fixed $5K stops being a prize by level 40. That was wrong in the only way that
matters: a grant proportional to income scales with the whole ECONOMY, so the
prize grows exactly as fast as the thing it is a step toward. Player report from
a live save at level 76 — a single dismissable dialog paying **+$367.70M**, i.e.
the `ceoEvents.ts` defect ("anytime this sort of box appear then it gives alot of
income") on a bigger surface, making properties, fleet, crime and the Floor a
rounding error next to a button labelled Continue.

**⚠️ The size of that payout was only half the defect — it also REPEATED.** None
of the five ad-boost fields were listed in `gameStore`'s `partialize`, so
`lastSeenLevel` reset to 1 on every cold start and `checkLevelUp` fired the
celebration, and its grant, on every launch. See "Three persistence lists" below.

**Being small at high level is the point, not an oversight to tune back out.**
The celebration is the reward — the level, the rank title, the perks row; the
cash is a garnish. A level-up is the one payout the player cannot skip and cannot
lose, and anything paying well under those two conditions is the optimal strategy
by construction. Removing the parameter also dropped a per-second store
subscription from `LevelUpModal`, which was re-rendering an open modal on every
income tick to display a number that no longer moves.

**⚠️ `lastSeenLevel` advances to the CURRENT level, never `seen + 1`.** Three
levels from one action is one modal naming the level reached, not a queue of
three. And the v18 migration seeds it from the save's own XP, never from 1 — a
returning level-40 player would otherwise be owed 39 celebrations.

**⚠️ `LEVEL_UNLOCKS` lists only gates that really exist.** Crime (10) and Army
(15) were on it and are now gone: `TAB_UNLOCK_LEVEL` is `{}`, so promising a tab
the player has had open since level 1 would be the `warRoom.ts` "never invent a
number they will act on" rule broken on the FIRST level-up a new player ever
sees. A level with no real unlock shows no perks row and just pays the cash,
which is correct and honest. `FinanceScreen` imports `VENTURES_LEVEL` /
`BLACK_MARKET_LEVEL` / `AUCTION_LEVEL` from this table instead of repeating
20/35/50, so a retune moves the gate and the promise together.

### The nine, and what each one may touch

| Boost | Surface | Cap/day | Touches |
|---|---|---|---|
| `turbo` | Dashboard | 12 | `turboBoostUntil` |
| `levelUp` | LevelUpModal | 40 | nothing (the claim pays) |
| `bailout` | CrimeResultModal | 8 | `bustUntil` → 0 |
| `heatWipe` | Crime · Go Dark | 6 | `heat` → 0 |
| `energy` | Crime · Energy | 10 | `crimeEnergy` → max |
| `offlineDouble` | OfflineEarningsModal | 10 | one further copy of the pending figure |
| `researchRush` | HQ · R&D | 6 | `activeResearch.completesAt` −30 min |
| `heroShard` | Army · Heroes · Recruit | **1** | one `recruitDraw('standard', 1, free)` |
| `taxExtension` | Legal · Overview | 2 | `taxDueAt` +24 h |

Anything a boost may not reach — arrears, the vault, permanent multipliers — is
simply **absent from the switch**. Specifically:

- **`taxExtension` moves the DEADLINE and nothing else.** `taxArrears` is a real
  debt that survives prestige; an ad that erased one would make the whole legal
  system optional.
- **`bailout` buys back TIME, never the fine** — that was taken when the crime
  resolved and is not refunded.
- **`researchRush` never pulls `completesAt` into the past** (`max(now + 1000,
  …)`): a project that lands on the boundary must still be completed by the
  normal tick, not by a second completion path.
- **`heroShard` is one STANDARD pull a day**, on the same `free` path the
  cooldown recruit uses, so the odds, the shard maths and the result modal are
  the published ones. Premium is deliberately not offered — it is the priced
  pool, and a daily free premium draw would undo the re-anchor that made a chased
  legendary cost ~$10.7B.
- **`offlineDouble` grants the DIFFERENCE**, because `offlineEarnings` is a
  number that has already been credited; the modal reports it, it does not pay
  it. One double per welcome-back, guarded locally, or a second press would
  compound off the already-doubled figure.

### The rest of it

`AdRescueButton` **renders nothing when no provider exists** — `adsAvailable()`
is a build-level fact (is there an SDK or a stub at all), so a false there means
this button can never work in this build, and a permanently dead control on the
modal shown after every failed crime is worse than no control. Every other
refusal is transient and therefore VISIBLE: `dim` plus a label saying which
("Back tomorrow", "Tank is already full", "Deadline already passed").

`rewardedAds.ts` is format-aware now: `AdFormat = 'rewarded' |
'rewardedInterstitial'`, one memoised provider **per format**, and `adUnitId()`
resolves `android{Format}` out of `extra.adUnitIds` with the plain `android` key
as the fallback (there is no per-OS branch — see "Android only" below). The simulation label rides on the TOAST as well as the button, because
the toast is the part that appears over other screens and so the part most likely
to be read out of context.

`SAVE_VERSION` was **18** here: `turboBoostUntil: 0`, `boostUses: { used: {},
dayStamp: 0 }`, `boostsWatchedTotal: 0`, `pendingLevelUp: 0`, and `lastSeenLevel`
derived from the save's own XP.

**⚠️ THE ADS PACKAGE IS REACHED THROUGH `lib/adsSdk.ts`, WHICH HAS A `.web.ts`
TWIN — AND A RUNTIME GUARD CANNOT REPLACE IT.** The require lived in
`rewardedAds.ts` behind a `try`, a `Platform.OS === 'web'` check AND a
TurboModule probe. All three are correct at runtime and none of them help:
Metro resolves requires **statically**, so the specifier is followed at bundle
time regardless of what guards it. On web that graph reaches `ads/BannerAd.js`
→ `GoogleMobileAdsBannerViewNativeComponent` → `codegenNativeComponent`, and the
bundler stops with *Importing native-only module ... on web*. It is a BUILD-time
failure, so no amount of correct branching can reach it.

Metro's platform-extension resolution is the mechanism that does: on web it
picks `adsSdk.web.ts`, which names the package nowhere, so the dependency is
never walked. Measured — the web bundle went from **failing at 2,118 modules to
succeeding at 1,969**, and that ~149-module delta is the ads package leaving the
web graph. **Never add a second direct require of the ads package anywhere in
`src/`**, however well guarded; one is enough to re-break web on its own, and
the failure will look like a bundler problem rather than an import problem.

Separately, and still true: the probe has to come FIRST. The package calls
`TurboModuleRegistry.getEnforcing` at module scope in seven spec files, and
`getEnforcing` THROWS where `get` returns null. Installing the package is what
made that reachable — before it the require missed at RESOLUTION (silent and
catchable); afterwards it resolves and then detonates from inside the package,
which reads as the adapter breaking when nothing about the adapter changed.
The package **is** installed now (`react-native-google-mobile-ads` 16.5.0) and
the config-plugin entry is in `app.config.ts` with the real `androidAppId`.
**Still not done here:** `prebuild --clean` + an EAS build, and the Play Console
AD_ID disclosure. Expo Go cannot run any of the real path.

---

## Tax collection is automatic (`data/tax.ts`)

Pure, store-free, 32 tests. The hourly bill is taken **automatically** when the
deadline passes — the player is never required to press a button to avoid a
punishment.

**⚠️ The old failure was a CLIFF, not a fee.** Auto-collection already existed
at a 35% penalty, but its second branch — *can't afford the bill* — fired an
instant **8-hour audit**. That is the harshest punishment in the legal system,
triggered by the mildest possible mistake (being briefly short of cash), with
no partial payment and no way to work it off. A player who bought a property
one second before the deadline lost their evening.

```
overdue → settleOverdue(bill, cash)
            ├ cash covers bill + 20%  → taken, done
            └ short                   → what cash covers is taken,
                                        the REST becomes `taxArrears`
arrears  → income is garnished at GARNISH_RATE (30%) until the debt clears
```

**`OVERDUE_PENALTY` is 20% and does NOT compound.** Each missed cycle adds its
own bill plus 20% of *that* bill; a geometric penalty on a growing debt is the
same unwinnable-slope failure `rivals.ts` and Vale's garrison both document.
Asserted: two missed cycles equal exactly `2 × (bill + 20%)`.

**⚠️ The garnish is a CAPPED MULTIPLIER, never a subtraction** — the same rule
`MAX_SKIM` states for Vale, and for the same reason: a subtraction can take
income to zero and soft-lock the run, at which point the debt can never be
worked off. `garnishMultiplier()` is applied last in `_computeIncomePerSecond`,
so the debt always shrinks and the player always keeps 70%.

**The audit survives as a CEILING, not a trigger.** `arrearsTriggerAudit` fires
only once arrears reach `ARREARS_AUDIT_MULTIPLE` (6) times the hourly bill —
roughly six ignored cycles. Tested to take more than one cycle and fewer than
ten, and to scale with empire size rather than with a fixed dollar amount.

**⚠️ The garnishment obeys the DOUBLE-COUNTING RULE.** `incomePerSecond()` is
already net of it, so the ledger reports it as `alreadyDeducted` and
`processLegalTick`'s paydown walks down `taxArrears` **only** — it never
subtracts from `money` a second time. `garnishFromNet()` recovers the gross
amount taken via `net × f / (1 − f)`, the identical inversion `ledgerSelector`
already uses for the skim.

**`taxArrears` is NOT reset by prestige.** It is a real debt in the same
category as `loans`; wiping it would make prestige a way to default on the tax
office for free. `SAVE_VERSION` is **14** — the migration seeds `taxArrears: 0`
(seeding a debt from an old save would be inventing one) and stamps
`lastTaxGarnishAt` with `Date.now()` so the first tick does not bill the epoch.

The Legal screen states the consequence **before** it happens — an "If you don't
pay" well under the bill naming the exact late fee and whether cash will cover
it — and a red "Income Garnished" panel outranks the bill whenever a debt is
running, because a third of everything beats a bill that is not due yet. Before
that panel existed the only evidence was an income number that had quietly
dropped: the exact "downside the game applies but never shows" defect the
Ledger was built for.

---

## Markets: the two money-printer rules

Two systems were priced so that pressing a button was free money. Both are now
pure modules with the rule stated as a test.

**⚠️ Contraband must have a SPREAD** (`data/contrabandMarket.ts`, 15 tests).
Buy and sell both quoted the same mid price, and `sellBonus` from territories
reached **1.40** — so buying a stack and instantly selling it back returned a
guaranteed 12–40% with no time elapsed and no price movement. Adding a spread
alone does not fix it: a single-digit spread cannot cover a 40% bonus (the test
caught this). **Territories therefore NARROW the spread, never inflate the
sale** — `TERRITORY_SPREAD_REDUCTION` waives up to 85% of the fence's cut, so
the best possible outcome is trading *at* mid, never above. `isRoundTripProfitable`
is asserted false for every good × every price × every tier. Selling now also
costs heat (`SELL_HEAT_FRACTION`) — moving goods was the dangerous half and was
free. `totalContrabandProfit` records PROFIT, not gross revenue.

**⚠️ Merge cost scales with the line** (`data/mergers.ts`, 15 tests). It was
`def.cost * 5` — flat, forever — against a benefit that doubles a line whose
income scales with count, upgrades, manager and milestones. `MERGE_BASE_MULT`
went 5 → **20** because the measured payback was *5–12 seconds* against a
property band of 100–37,500s; the arithmetic is `propertyPayback × M/10`, so 20
makes consolidating cost about twice what expanding does. `MERGE_COUNT_EXPONENT`
is 0.75 — sub-linear on purpose, so merging early is cheaper in absolute terms
while merging late still buys more income. Identical failure to `fleetUpgradeCost`.

---

## The Floor and the Stash (`data/blackMarketFloor.ts`)

The Black Market used to be a price ticker with BUY and SELL buttons — the same
shape as the stock screen, with none of its drama. It is two rooms now, both
built on one pure, store-free module (`blackMarketFloor.test.ts`, 46 tests).

| File | Role |
|---|---|
| `data/blackMarketFloor.ts` | **pure, store-free** — lots, rivals, bids, offers |
| `store/slices/blackMarketFloorSlice.ts` | the tick, escrow, inventory hand-off |
| `components/blackmarket/FloorTab.tsx` | the auction |
| `components/blackmarket/StashTab.tsx` | the resale desk |
| `components/blackmarket/glyphs.ts` | `CONTRABAND_GLYPH`, shared by both |

**The Floor.** A 60-second lot walks in (2,000 crates of cigarettes, say),
opening at `START_FRACTION` (35%) of a hidden fair value. Seven named rivals
enter on their own clocks (`entersAtSec` = "enters once this many seconds
remain") and raise on their own cadence, each with a personality and a taunt.
Bidding inside `ANTISNIPE_WINDOW_MS` extends the clock, up to `MAX_EXTENSIONS`
— so the last-second snipe is answered rather than banned.

**The Stash.** Won goods land in inventory; you list them at your own ask and
buyers approach over time, usually wanting only part of the pile. Accept or
pass.

### ⚠️ There is no guaranteed resale margin, by design

The brief asked for "sell them for like 20% profit". A fixed markup on a
purchase you also control is a money printer — the exact defect
`contrabandMarket.ts` was written to kill. Instead:

```
every lot opens at ~35% of fair value
every rival ceiling tops out BELOW fair value  (MAX_RIVAL_CEILING = 0.85)
so: your profit is what you didn't have to pay
```

Bid past fair value and you lose money on the resale, and the screen says so in
red before you press anything. Asserted both ways: a lot won at the opening
price is resellable at a profit even to the *worst* buyer in the roster, and a
lot bid up to the top rival ceiling *can* lose money.

**⚠️ An offer is capped TWICE — at street, and at the ask.** The street cap
(`MAX_OFFER_FRACTION`, per-buyer via `maxOfStreet`) stops the ask box printing
money: without it, list at 10× street and a `desperate` buyer cheerfully pays a
fraction *of that*. The ask cap is the mirror case and is a credibility bug
rather than an economic one — `greer` shipped at `[1.00, 1.14]` of the ask, so
listing below street produced a card reading *YOUR ASK $167.00* directly above
*$169.00 each*. Nobody volunteers more than the posted price. Swept across the
whole roster and a wide range of asks in both directions.

**Greed is priced in TIME, not blocked.** `offerIntervalMs` is quadratic in
`ask / street`: at street price a buyer shows up in ~14s, at 2× in ~56s. That is
the seller's only real lever, and without it the ask box would be decorative
(you would always type the maximum). The four presets print their own wait as a
sublabel, so the trade-off is on the button rather than in a tooltip.

### ⚠️ Bids are ESCROWED, not settled at the hammer

`floorEscrow` is cash held out of `money` the moment a bid is placed, consumed
on a win, refunded whole on a loss. Settling at the hammer instead lets a player
bid their entire balance, spend it elsewhere during the minute, and win
something they cannot pay for — at which point the only options are inventing
money or confiscating a lot they legitimately won. Raising a bid takes only the
DELTA. The screen says the money is held and when it comes back.

### ⚠️ Won goods land in `contrabandInventory`, and listings are still raidable

One unit ledger, not two. That single decision is what keeps raids, `netWorth`,
`useCloudSync.ts` and every existing migration working untouched — the auction
changed how you ACQUIRE contraband, not what contraband is. And
`seizeFromListings` thins the sell desk at the same rate a raid thins the stash,
because otherwise listing everything at an absurd ask would be a raid-proof
vault and the correct play would be to never hold stock.

### ⚠️ `seededRng` avalanches its seed before use

A bare Lehmer stream's first output is `seed × 16807 / 2³¹`, so for the small
consecutive seeds a lot counter actually produces (1, 2, 3 …) **every first draw
lands within 0.003 of zero** — and every first decision made from it collapses
onto one branch. Measured: `generateOffer` picks its buyer with `rng()`, so
across 400 seeds the same buyer walked in 400 times and three of the six
personalities could never appear. Both the offer roster and the lot-size roll
are first draws, hence a murmur3 finaliser on the seed rather than a workaround
at each call site. *Caught by a test asserting a **design** claim ("six buyer
personalities"), which is the only reason a statistical bug was visible at all.*

**A settled lot has FOUR outcomes, not two.** `FloorResult.bid` records what the
player had standing, because `won`/`winner` alone cannot tell "you were outbid"
from "you watched" — the card shipped telling a player who never bid that their
bid had been released back to their balance. won · outbid (`bid > 0`) ·
lot closed (a rival took one you ignored) · no sale (`winner === 'Nobody'`).

`FLOOR_UNLOCK_LEVEL` is 35 and the tick returns immediately below it. Runs at
`INTERVALS.floor = 1` — a 60s auction with an 8–15s rival cadence visibly
stutters on a 10s poll — and `advanceLot` returns the *identical object* when
nothing was due, so a live lot costs one reference compare per tick.

---

## The War Room (`data/warRoom.ts`)

Pure, store-free, 18 tests. It exists because the Targets list could tell you
how RICH a warlord was and nothing about whether attacking would end your army
— even with full intel. `threatFromRatio` answers that in one word plus a
sentence, on the card, before you open anything.

**⚠️ `even` starts at ratio 1.15, not 1.0.** `combat.ts` gives the DEFENDER
`DEFENDER_HOME_DEFENSE` (1.20), so calling raw parity an even fight would send
players into a loss the screen had promised was a coin flip. Asserted against
the combat constant so retuning one moves the other.

**⚠️ `unknown` is a real verdict, never a guess.** An unscouted target gets
"Unscouted", not an extrapolation — a number the player will act on must not be
invented.

**`suggestForce` weights the MIX, it does not order it.** Filling the counter
class first and topping up with everything else produces an identical army
against every enemy whenever you have the troops, which is no advice at all.
Each class contributes a share of its pool proportional to its counter score
(floored at `SUGGEST_FLOOR`), and `GARRISON_RESERVE` always leaves a fifth at
home — an empty barracks is what turns a counter-raid into a catastrophe.

`haulShortfall` surfaces a rule the planner never mentioned: `carryCapacity` is
per-unit and the loot pool is fixed, so you can WIN and leave most of the money
on the floor. Measured in-app: a suggested force took 3% of a $57.7M pool.

**⚠️ The shared `Stepper` may not sit beside a medallion.** The Barracks
rebuild gave it a full-width preset row; reused in the attack planner's ~90px
third column, its labels clipped to bare slivers and the `+` was pushed off the
card. The planner now owns full-width controls on their own line.

**The planner names where its bonuses come from.** `ownSideMods()` folds
Military Research and equipped Heroes into numbers that silently decide every
battle, so both sections looked cosmetic. The briefing attributes them.

**Heroes: stars count from ONE on screen, from zero in the store.** A card
reading "Level 5 of 5 (Star 0 cap)" sat under four gold pips. `starDisplay()`
is the only thing user-facing. Level (money) and star (shards) are two separate
progressions and now get two separate rows.

**Research cards say what the stat DOES.** `RESEARCH_EFFECT_BLURB` is keyed on
`target`, so three attack nodes in three branches explain themselves
identically, and "+3% → +5%" finally has a subject.

### ⚠️ Espionage was the blind spot the Targets verdict created

`threatFromRatio` gave every target card an answer to "is this winnable" — but
that answer is gated on `intel.tier >= 2`, and the tab that BUYS intel was a
bare `Stepper` from 0 to N with an Infiltrate button under it. No odds, no
expected losses, and no hint that the tier you come back with is decided by the
**ratio against that target's counter-intelligence**, not by how many operatives
you own. Two rules were invisible, both expensive:

1. **Tier 1 does not unlock the verdict.** Send a thin team, get a report saying
   the run *succeeded*, and find the target card still reading "Unscouted" —
   with nothing anywhere explaining why. The worst failure state in the War
   Room, because the run reported success.
2. **Eight operatives is a deep sweep of one target and a blown run on
   another**, and every card showed the same stepper. Measured in-app: The Glass
   Veil (40 defenders) needs **67** operatives for tier 2 — the old presets
   offered 10 / 50 / 100.

`espionageForecast()` and `spiesForTier()` in `data/warRoom.ts` answer both.
Every input is public and every formula is pure, so all of it is quotable
*before* the player commits. **The presets are generated from `spiesForTier`,
never from a fraction of the barracks** — each button is a named OUTCOME
("Full sweep — unlocks estimate") priced at the exact team that reaches it
against THIS target. Rungs that collapse to the same number are filtered, so an
undefended target shows two buttons rather than three identical ones.

**⚠️ The forecast imports `resolveEspionage`'s own constants, never a copy.**
`INTEL_TIER_RATIO`, `SPY_SUCCESS_FLOOR/CEIL`, `SPY_DEF_SCORE_FLOOR` and the loss
rates were literals inside that function; they are exported from `combat.ts`
now, and `espionageSuccessChance` / `intelTierForRatio` are split out so the
advice and the roll cannot drift. Same discipline `even`-starts-at-1.15 uses
against `DEFENDER_HOME_DEFENSE`, and it is asserted: a test recomputes the quoted
chance from the combat helpers for a spread of team sizes.

Losses AVERAGE the two branches rather than reporting the worse one — quoting
only the blown-run figure would make every mission look ruinous. `variance` in
`resolveEspionage` is symmetric (0.8–1.2) so its mean is 1 and it drops out.

An unreachable rung is still SHOWN with the number it would take, because "you
need 67 operatives" is the actionable fact and hiding the button hides the goal.
It is `dim` only when genuinely unaffordable, which is what `dim` means.

**`Btn3D` needs `block` for a multi-line preset**, not `size="sm"` — a small
button keeps the kit's fixed control height, which clips a three-line stack. And
its content wrapper is a ROW, so `flexDirection: 'column'` is explicit: the same
trap the hero equip bays document.

The Espionage list is also **sectioned Warlords / Rival Empires** to match
Targets — one flat list of 8 warlords followed by up to 20 ghosts read as an
undifferentiated stack of 28 identical panels — and its two `Icons.eye` bitmaps
became `Icon3D name="spy"` (the `createImageGameIcon` 2.4×-unclipped defect, at
`size={20} color="#FFFFFF"` inside a 44px slot).

**Reports prints the win RATE.** Won and Lost were two raw counts, so the one
figure saying whether you pick good fights was left for the player to divide in
their head. Hidden until the first battle — `0%` on a fresh account reads as a
failure rather than an absence.

### ⚠️ The Targets card had a PARALLEL COLOUR SYSTEM, and printed one number 28 times

Every surface on a target card — the intel banner, the flavour tag, the three
stat pods, the recon callout — was a raw hex chosen by an `isDark` branch:
~30 literals plus a **six-branch verdict ternary written twice**, once per
theme, which between them covered only 5 of `THREAT_MATERIAL`'s 6 values (so
`slate`/unknown fell through to a neutral default). All of it comes from a
`Material` now via `Well`/`Surface3D`/`Chip`, and `TargetsTab` has no `isDark`.

**"YOUR POWER" was the third stat pod on every card.** A standing army does not
vary by target, so the same figure was reprinted 28 times while the ratio that
`threatFromRatio` actually branches on appeared nowhere. Your army moved to one
`Your standing army` panel at the top; the pod it vacated carries `VS YOU`
(`myPower / t.power`), so the verdict word is checkable against a number.

Two bitmap defects went with it — `Icons.money` at 11px in the loot pod, and
`Icons.money size={20}` inside a 44px `Slot3D` in `ReportModal` — plus a dead
colour prop: the swords' `hasIntel ? gold : grey`, the only mark distinguishing
a measured enemy force from a guess, never rendered because
`createImageGameIcon` discards `color`.

**⚠️ The counter callout may NOT be a saturated `Surface3D`.** The obvious
version — `material="green"` wrapping a default `Caption` — measures **1.51:1**:
green's face is a light one and the `soft` ink a `Caption` takes on a dark-tone
material lands mid-grey on top of it. It is a plain row inside the existing
`Well` with the class name inked `good` (4.56:1 light / 5.53:1 dark).

**Reports keeps a session-scoped NEW marker.** `markReportsRead()` fires on
mount, so the tab cleared its own unread flags before the player could see
which rows were new. A `useRef` snapshot taken on first render outlives the
effect.

`THREAT_RANK` is exported for sorting the target list and is still unused —
reordering 28 cards is a behaviour change, not UI polish, and most targets read
`unknown` until scouted anyway.

---

## Heroes (`ui3d/HeroPortrait.tsx` · `data/heroRoster.ts`)

Eight named, collectable characters were drawn with **borrowed generic glyphs** —
`wheel`, `truck`, `medal`, `spy`, `shield`, `key`, `fist`, `eye` — shared with
Transport and Crime. A roster is the one surface in this app where per-item
bespoke art is warranted: these are people you recruit by name, not catalogue
rows that inherit a category mark (the rule Stocks and Contraband follow).

`HeroPortrait` draws a **cameo**: a near-black bust on a lit disc, in a 64
viewBox (double `Icon3D`'s 32 — a face needs the room). Bitmaps were rejected for
exactly the reasons `Icon3D`'s header documents: per-asset aspect ratios, baked-in
transparent margins, and a palette that drifts from the skin.

**All three tones come from the card's rarity `Material`** — `m.stroke` (darkest)
· `m.edge` (mid) · `m.face[0]` (brightest). A `BustFn` receives `(sil, det, hi)`
and never names a colour, so a portrait is structurally incapable of clashing
with its panel and a rarity retune moves the art with it.

**⚠️ No two silhouettes may share an outline.** The eight are read side by side
in a scrolling list, which is the same compare-them-in-a-row case the tab bar
documents. Okafor's supply crate was first strapped with one horizontal and one
vertical band through its middle — a PLUS SIGN, on the same shoulder, in the same
slate material, as Volkov's medic cross two cards below. Rendered together the
Quartermaster read as a second medic. It is a lid band plus two slats now. *This
was caught by rasterising the SVG and looking at it, not by reading the code.*

**Unrecruited heroes get `silhouette`, never an opacity drop.** Flattening to one
tone reads "not met yet"; a faded card reads "disabled", which is the `dim`
mistake the action-button rule documents. The rarity flourish ladder behind the
bust is rare→none, epic→spokes, legendary→burst.

**`data/heroRoster.ts` is pure and store-free** (tested). `rosterContributions`
scales each hero's share by whatever the 75% cap applied, so the per-hero lines
add up to exactly the totals printed above them. `suggestSwap` only ever returns
a **strict** improvement. `poolOdds` derives from the same weights `rollHeroId()`
uses — asserted against 20k simulated rolls, so published odds can't drift from
the roll.

**Three drawn equip BAYS replaced a `"1/3"` chip.** A chip is the one shape in
this kit that never looks pressable, so a roster running at a third of its power
read as full. Empty bays are a recessed `bayHole` with a plus.

### ⚠️ Every readout on this screen was hand-painted TWICE

Four stat pips, three army-buff pods, three odds pods, the swap advisory, the
dual-track well and the empty bay hole each carried a pair of literal palettes
picked by `isDark` — `HeroStatPip` alone was an **eight-branch ternary** (four
stats × two themes) of Tailwind hexes, and it took `isDark` as a **prop**
threaded down from the roster. They are `Well`s now, so the theme is followed
by construction, `HeroRosterTab`/`HeroRecruitTab` have no `isDark`, and
`ArmyScreen` no longer imports `useSkinThemeName` at all. Same migration the
War Room's Targets card went through, and the same three parts: a `Material`
instead of a hex pair, `Well` instead of a hand-rolled bordered box, and the
identity carried by a glyph rather than by a tinted face.

**The stat glyphs are the ones `RESEARCH_GLYPH` already uses** — attack a
dagger, defense a shield, health a medal. Military Research sits two sections
up the same screen, so inventing a second mark for a stat the player has
already learned there is the collision the `no-two-share-a-silhouette` rule
guards from the other direction. The old row drew `Icons.swords`, one of the
BITMAP overrides: at `size={10}` it painted an unclipped 24px picture and
discarded `color`, so the ATK pip's tint never rendered in either theme.

**⚠️ An 8px eyebrow label takes `ink="primary"`, not `Label`'s default `soft`.**
Measured on a light well: `soft` is **3.08:1**, `primary` **5.86:1**. `soft` is
right for a caption under a paragraph and wrong for the NAME of a readout — the
whole pod is four characters and one number. Applied to `HeroStatPip`,
`HeroBuffPod`, the troop `StatPip` and the War Room's `StatPod`. The swap
advisory's title moved off `warn` for the same reason (amber at 9px on a light
well is 3.35:1); its gold is carried by the medallion, the PWR chip and the
button, all of which draw their own ground.

**⚠️ The empty bay's hole was branched on the THEME, and the theme is not what
it sits on.** An empty bay's button is always `material="slate"`, one of the two
theme-independent constants the kit keeps — so the light branch painted a pale
grey socket and a `#475569` plus onto a dark button. A hole is recessed against
its BUTTON, never against the page. Its `Icons.plus` is now `Icon3D name="plus"`,
a new glyph authored as `close` un-rotated so the two opposites share a bar
weight and cap radius.

The equipped card's green keyline comes off `resolveMaterial('green')`'s own
`rim`/`edge`; `green` is a theme-independent accent, so there was never a second
version of it to hand-pick. The odds pods wear the same rarity `Chip` the hero
cards do rather than a new glyph — the label is already one word, so a mark
beside it would buy an `<Svg>` to repeat it, while the chip's material is the
rarity colour those pods were missing entirely.

**⚠️ `Btn3D`'s content wrapper is a ROW.** A bay stacking a 40px portrait over a
label needs an explicit `flexDirection: 'column'` — without it the two sit side
by side and the label gets 43px of a 95px bay, ellipsising "TAP TO FILL" at
360dp. `alignSelf: 'stretch'` on both the content box and the label is what makes
the column take the button's full width instead of shrink-wrapping the disc.

The recruit haul **aggregates duplicate pulls by hero id**. Ten medallions where
six were duplicates read as "I got ten things"; the truth is "I got four, and one
of them is nearly recruited".

**⚠️ An unrecruited hero carries its RARITY material, never `dim`.** The roster
passed `dim` for every hero you can't yet afford, which broke the same two rules
the Daily Bonus calendar did: `skin.ts` defines `dim` as "locked / unaffordable"
(so a collection you are actively earning toward rendered as a wall of grey), and
a `dim` silhouette inside a `dim` well has almost no tonal separation — all eight
cards read as one identical dark blob on the screen's first open. *Verified by
rasterising the live roster, not by reading the code.* Rarity leaks nothing: the
chip beside the name already prints it and `poolOdds` publishes the odds. The
`silhouette` flag still carries "not met yet"; colour now carries rarity. The
empty-roster placeholder is `slate` for the same reason the avatar picker's
unpicked slots are — an absence is not a disabled control.

---

## ⚠️ Hero costs are priced against the PROPERTY LADDER (`data/heroes.ts`)

Heroes are the game's largest combat multiplier — up to **+75% attack AND
defense AND health**, army-wide, at home and marching (`HERO_BONUS_CAP`). They
shipped costing almost nothing:

```
maxing a legendary 1->20   was ~$726M     (a Casino MANAGER is $2B)
maxing an epic     1->20   was ~$169M     (an Airport is $250M)
maxing a rare      1->20   was  ~$39M
a specific legendary       was ~$160M of premium pulls
```

On a ladder that runs to a **$30T Tech Megacorp**, the whole system was three
tiers below the properties it was meant to sit beside — buying it out entirely
cost less than one mid-tier property manager. Player report: *"leveling up heros
level is cheap also recruiting the rare heroes is also cheap! it should be
expensive"*. Re-anchored:

| | was | now |
|---|---|---|
| level base (rare / epic / legendary) | 80K / 350K / 1.5M | **5M / 30M / 150M** |
| level growth | 1.30 | **1.40** |
| pull (standard / premium) | 1.5M / 6M | **50M / 400M** |
| max a legendary 1→20 | $726M | **~$224B** |
| chase a specific legendary | ~$160M | **~$10.7B** |

**⚠️ Growth moved as well as the base, deliberately.** Raising only the base
shifts the whole curve up and leaves the LAST levels — the ones that actually
reach the +75% cap — as cheap *relative to the first* as they were. The exponent
is what makes level 19 feel different from level 2. Asserted: last level costs
>100× the first.

**⚠️ Price the SHARD MATH, not the pull.** A pull is 3 shards of ONE rolled hero
and it takes 10 shards of a SPECIFIC hero to recruit them, so the sticker price
on the button is not the cost of anything a player actually wants. The test
computes expected cash-to-land-a-given-hero from `poolOdds` × `SHARDS_PER_PULL`
× `RECRUIT_SHARD_COST`, so a weights change moves the assertion with it.

**⚠️ Premium is NOT the cheap way to farm rares** — its 15% rare weight splits
across three rares (5% each) while its 30% legendary weight splits across two
(15% each), so a specific *rare* is genuinely rarer in premium than a specific
*legendary* is. That is the pool design working, not a misprice; `poolOdds`
publishes the weights so it is visible before paying.

The **free pull** is what stops this gating the system shut early — a new Army
player collects on a cooldown for nothing, and cash only ever ACCELERATES. No
`SAVE_VERSION` bump: no persisted field changed, and already-bought levels stay
bought.

## Troop portraits (`ui3d/TroopPortrait.tsx`)

The five troop classes wore `helmet` · `crosshair` · `dagger` · `shield` · `spy`,
and **three of those five were doing double duty on the same screen**: `dagger`
is the attack stat on every research card, `shield` is the defense stat *and* the
`favoured` threat verdict, `crosshair` is the range stat *and* the `even`
verdict. A battle report could print a row of Raiders under a stat header wearing
the identical blade. A troop class is not a stat and not a category — it is WHO
you are sending — so the classes get the same **cameo** treatment `HeroPortrait`
gives heroes: a near-black bust on a lit disc, three tones (`m.stroke` /
`m.edge` / `m.face[0]`), all derived from the class's own `TroopClassDef.material`.

**The five are separated by HEADGEAR**, the one region of a bust that survives
being shrunk: Enforcer = rounded riot dome + visor band · Sharpshooter = peaked
cap + a scoped barrel crossing the shoulder line · Raider = a spiked mohawk (the
only jagged crown in the set) · Warden = flat-topped great helm over a heater
shield · Operative = **no headgear at all**, bare crown + earpiece wire. That
last one is deliberate: four hat shapes plus one bare head separate faster at
28px than five variations on a hat would.

**⚠️ Keep the mass inside the r=25.2 well.** The Warden's first shield was a
full-height tower planted to y=64, but the frame crops at y≈57 — what survived
was a rounded rectangle with a dot in it, which at 74px read as a household
appliance. It's a heater shield that finishes *inside* the well now, so the taper
actually resolves into a point. **Its emblem is a heraldic CHEVRON, never a
cross** — a vertical bar crossed by a horizontal one is a medic mark, which is
exactly what Dana Volkov's hero portrait wears, and the hero strip sits on this
same screen. Same collision the Okafor-crate note documents.

Likewise the Operative's crown is a **hairline inside the head silhouette**, not
a full-width cap — the first build read as a fifth piece of headgear and threw
away the entire point of it being the bare-headed one.

**Portraits draw their own surface** — never nest one in a `Slot3D`, same rule
`HeroPortrait`, `AvatarCircle` and `AvatarEmblem` carry. In the unlock schedule a
class you can't recruit yet is `silhouette` + `slate` rather than a padlock: the
tier chip already says it's locked, and a flattened bust reads "not met yet"
where a lock reads "disabled".

**The recruit card LEADS with the character.** It used to open on a two-line
flavour caption with the only art an 18px glyph in the header band, so five cards
the player chooses between by feel opened identically as a wall of text. The
recruit list is a character select: the portrait is the thing being chosen, so it
runs at 74px with the pitch and the counter matchup reading beside it. Sub-24px
sites (queue bays, composition rows, counter hints) keep the flat glyphs — a bust
does not read at 13px.

---

## Notifications (`data/notifications.ts`)

The bell panel was ~330 lines of `if (…) notifItems.push({…})` inline in
DashboardScreen's render body. Three behavioural bugs, not clutter:

- **Nothing was ranked** — source-code order, so "Fleet Sitting Idle" could sit
  above "Tax Payment Overdue". `NotifSeverity` decides order now; `critical` is
  reserved for things actively costing money or a forced choice.
- **⚠️ Dismiss meant "never again".** A `Set<string>` in component state keyed on
  a stable id, so silencing an overdue tax bill lasted the whole session while
  the penalty accrued. **Dismiss is now SNOOZE** — every level expires
  (`SNOOZE_MS`: critical 15 min → info 24 h), and `pruneSnoozes` also drops
  entries whose condition stopped firing, so a *new* bill is never eaten by the
  old snooze. The button says LATER, not ✕.
- **It ran every second** on a panel that is almost always closed. The list now
  builds only while open; `useNotifBadge` polls the cheap path.

**⚠️ Every row's glyph was drawn in its SLOT'S OWN MATERIAL.** `Slot3D` paints
its face from that material, so `icon={<Icon3D material={mat} />}` traces the
container's own outline — a red alert rendered as a blank pink square, on every
row. `glyphOn(mat)` is the rule the kit publishes for `Icon3D`, which (unlike
`T3D`) does not flip itself. Same defect on the empty state's `slate`-on-`slate`
star.

**⚠️ The footer's two buttons wore each other's colours.** "Snooze all" WRITES to
every row in the list and had `slate`, which the action-button rule reserves for
"you cannot press this"; "Close" only dismisses the sheet and had `steel` — the
panel BODY material — which made the do-nothing button the most saturated thing
on screen.

The four groups were headed by a floating 11px small-caps label sitting directly
on the canvas, tinted `warn`/`bad` (small saturated text on the light backdrop is
the lowest-contrast pairing this kit can produce) above a **headerless**
`<Panel flush>`, so a section had no visible top at all. They are real header
bands now, `SEV_GLYPH` keyed exhaustively on `NotifSeverity`. Row dividers derive
from `useSurface()` rather than a `useSkinThemeName()` read at the top of the
screen — what matters is the tone of the SURFACE, the pattern `Panel.Row` already
follows. LATER is a raised `Surface3D` pill: as bare `ink="muted"` text on a row
whose whole surface is already tappable, nothing said it did something different.

`urgentCount` (the bell badge) counts only `critical` rows — a permanent badge from a surge and a
recession teaches the player to ignore the bell. New sources wired in: army
supply crisis (troops deserting — the most expensive thing that can silently
happen, previously only visible on the Barracks screen), wounded, unread battle
reports, Vale's inbox, claimable goals/challenges/season tiers.

Same primitive-selector rule as LedgerTab/CommandTab.

### Tapping a row goes to the PANEL, and the row leaves the list

A row said `Go to Legal` and dropped the player on the Legal hub to hunt for the
panel it meant. Every row now names an inner section (`NotifDef.focus`) and the
caption reads the verb first — *"Tap to open · Legal › Vault"*.

**⚠️ `FOCUS_LABEL` is exhaustive over `NotifFocus`,** so a focus with no printable
name is a compile error rather than `undefined` rendered at the player, and a
test asserts every row outside the Dashboard names one. The union is the
screens' own section ids copied as a LITERAL — the data layer may not import
from `screens/` — and a tab SCOPES its ids, so Legal's `overview` and Crime's
`overview` are different destinations that happen to share a spelling.

**⚠️ Four rows were pointing at the wrong screen entirely**, found only because
implementing "the specific area" forced each feature's real UI to be located:
`stock_crash`/`stock_surge` were on Portfolio (stocks live in Empire),
`ops_done` was on HQ (Operations are in TransportationScreen), `season_rewards`
was on Portfolio (SeasonCard is a Dashboard card). `loans` goes to the Ledger,
which names the screen that acts on each line — and since screen pass 1 the
loan desk itself sits there, under "What you owe".

**⚠️ ACTING ON A ROW SNOOZES IT — it does not delete it.** Tapping and coming
back to find the row still sitting there reads as the tap having done nothing,
so it has to leave the list; but it leaves through `snoozeUntil`, on the same
clock LATER uses. A permanent dismissal on tap would be exactly the defect this
module's header documents — a tax bill silenced forever by one curious tap while
the penalty accrues. `pruneSnoozes` drops the entry the moment the condition
stops firing, so the common case (tap, act, done) leaves nothing behind.

### `lib/navFocus.ts` — the deep-link mechanism

**⚠️ NOT a navigation param, and not a `key` remount.** Every hub in this app
owns its inner section as plain `useState` and no screen in `src/` reads route
params; routing through the navigator would mean lifting six hubs' state into
the URL, at which point Back walks inner tabs. It is a module-level external
store instead — the same shape `theme/skinTheme.ts` uses, and for the same
reason: the REQUESTER is a modal owned by DashboardScreen and the CONSUMER may
not be mounted yet.

`requestFocus()` is published BEFORE `navigation.navigate()`, so a tab already
alive hears the subscription and a tab mounting for the first time reads the
pending request on mount. A request is consumed EXACTLY ONCE — `pending` is
cleared before `apply` runs, so a `setState` that re-renders cannot re-enter it.

Each hub guards with its own `*_FOCUS` Set, because `NotifFocus` spans every tab
and the values that are not sections *here* belong to another screen: they must
be ignored, never cast.

**⚠️ The War Room is the one TWO-LEVEL destination**, and it takes
`{ tab, seq }` rather than a plain prop. A plain prop cannot fire twice for the
same value, and "3 unread battle reports" has to land on Reports every time it
is tapped — including when the player is already standing in the War Room on
Targets. The counter is what makes a repeat request distinguishable from no
request. A `key` remount would work too and is wrong: it re-runs the leaderboard
fetch that component exists to hoist.

---

## ⚠️ CEO events had no payout budget (`data/ceoEvents.ts`)

`cashMinutes` is not flavour — the reducer pays `ips × 60 × minutes`, i.e. N
minutes of the player's CURRENT income, instantly, at any empire size. Events
fire roughly every **12 minutes** (`CEO_EVENT_MIN_INTERVAL_SEC` 480s of cooldown
plus ~250s of expected wait at `CEO_EVENT_FIRE_CHANCE` 0.04, checked every 10s).

The catalogue shipped with grants of **18–45 minutes**. Against that cadence it
paid roughly **250% of baseline income as free cash**, which makes properties,
fleet, crime and the Floor a rounding error next to a dialog you dismiss. Player
report: *"anytime this sort of box appear then it gives alot of income"*.

```
flat grant   <= 6 min of income      (was up to 45)
surge        <= 1.10x for <= 8 min   (was 1.5x/20 min and 1.1x/60 min), so
             at most 0.8 min-equivalents ((mult-1) x minutes)
xp           <= 400                  (500 XP is ONE level; 3500 was seven —
                                      enough to clear the Crime (10) and Army
                                      (15) tab gates from a single dialog)
```

**⚠️ A surge must be shorter than the MINIMUM gap, not the mean.** `addSurge`
stacks by MAX, so a surge outlasting the cooldown gets re-upped before it lapses
— a permanent multiplier spelled as a temporary one. The 1.1x/60min entry was
exactly that. Bounded against `CEO_EVENT_MIN_INTERVAL_SEC` so retuning the
cadence moves the ceiling with it, the same discipline `even`-starts-at-1.15 uses
against `DEFENDER_HOME_DEFENSE`.

**Costs were scaled down LESS than rewards, on purpose.** Cutting both by the same
factor preserves the ratio and leaves every "pay Y to get X" branch the same easy
yes it already was; proportionally heavier costs are what keep a dilemma feeling
like one.

At a 1.1x ceiling a surge is worth at most 0.8 min of income, so a paid branch can
land net cash-NEGATIVE — Talent War is −1 min against +0.8 min. That is correct,
not a mistake to tune away: its alternative costs **−10 reputation**, so the choice
is "pay a fifth of a minute" versus "lose standing", which is the two-different-
currencies rule this catalogue is built on. A branch that wins on cash *and* on
standing is not a dilemma.

`ceoEvents.test.ts` asserts the CEILINGS, not the exact numbers, so the catalogue
stays tunable and the budget can only be raised deliberately. The last of the five
values the whole system at its best branch per event and asserts it stays under
half of baseline income.

## Password reset (`screens/AuthScreen.tsx` · `lib/authLink.ts`)

The link half of this flow was already hardened — `resetPasswordForEmail`'s
result is checked, reset mode is set BEFORE the session so `onAuthStateChange`
cannot race it away, the form has an escape hatch, and `handleAuthDeepLink`
reads both the implicit fragment and a PKCE `?code=`. What was still broken was
the two ends the player actually touches.

### ⚠️ `disabled={busy}` DOES NOT STOP A DOUBLE TAP

Neither does an `if (loading) return` at the top of the handler. Both read
STATE, and state is a snapshot: a second press landing in the same tick sees
`loading` still false in its own closure, and React has not re-rendered, so the
prop is still `disabled={false}`. **Measured — five taps on "Forgot password?"
fired five `/auth/v1/recover` requests through both supposed guards.**

That is not a cosmetic race. Supabase rate-limits recovery per address, so taps
2–5 return *"you can only request this after 60 seconds"* — and the last reply
wins the banner, so the screen reports a FAILURE for an email that was sent.
The player then waits on a link they were told never went out. The identical
shape to the defect this handler's own header comment already documents, one
level down.

A `useRef` is the only guard that closes a same-tick window, because it is
written synchronously. One `inFlight` ref is shared by every network handler on
the screen — they are mutually exclusive anyway, which is what `busy` already
says at render level; the ref says it in a place that is true immediately. It is
set **immediately before the single async call**, never at the top: the
validation early-returns above it would otherwise leave it stuck on. Re-measured
after the fix: five taps, **one** request.

### ⚠️ The success confirmation was UNREACHABLE

```
setInfo("Password updated!");   // set
setResetMode(false);            // …unmounts this screen (App.tsx routes on it)
switchMode("signin");           // …and switchMode clears `info` anyway
```

Three lines, and the middle one alone would have been fatal: a recovery link IS
a real session, so dropping the flag lands the player straight in the game. The
banner was cleared in the same render batch that set it — it could not have been
seen even in principle. The one fact they needed (*the new password took*) was
the one thing never shown.

`resetDone` holds reset mode until the player presses Continue, which makes the
confirmation a STATE rather than a message: nothing can race it away. Same
reasoning as `CheckEmailModal` — when the next step is outside the app, say so
on a surface that does not time out.

`resetSending` is tracked apart from `loading` because the forgot link and the
main CTA share it; one flag put "Sending…" on the forgot link while a plain
Sign In was running.

### The rest

`Icons.sparkles` on the info banner was a BITMAP override at `size={14}` — a
34px picture spilling out of the banner with `role="good"` discarded, the
`createImageGameIcon` defect again. Now `Icon3D name="sparkle"`.

**Still bitmaps on this screen, deliberately noted rather than swapped:**
`Icons.user` (the signup username field, 16 → 38px), `Icons.crown` (24 → 58px)
and `Icons.google` (a brand mark, which genuinely should stay a bitmap but still
needs a container that clips it). And the Apple button wears a **crown** —
Apple's brand rules want their own mark there, so that is a decision, not a swap.

`flowType` is unset, and `@supabase/auth-js` defaults to `'implicit'` — so
recovery really does come back as `#access_token=…&type=recovery` and the
fragment path is the live one. The `?code=` branch is insurance for the day
somebody sets `flowType: 'pkce'`, at which point `type` disappears from the
callback and `isRecovery` would go false; if that switch is ever made, the
recovery detection has to move with it.

**Not verifiable from here — three server-side settings decide whether any of
this runs at all:** the Supabase redirect allow-list must contain
`businessempire://auth/callback` (and the `exp://…/--/auth/callback` form for
Expo Go) or the link opens the Site URL in a browser instead of the app; the
recovery email template must keep `{{ .ConfirmationURL }}`; and the built-in
SMTP is rate-limited hard enough on a free project to look like a broken
feature. `autoVerify: true` on the Android intent filter is also inert — it
applies to http/https App Links, not a custom scheme.

## ⚠️ Toasts and the NATIVE-WINDOW rule (`components/ui/Toast.tsx`)

`ToastProvider` renders `ToastLayer` at the app root as an absolutely positioned
sibling of the navigator at `zIndex: 9999`. That floats a toast over any SCREEN
and **cannot** float one over a MODAL: RN's `<Modal>` is not a view in this tree,
it is a separate native window (`UIWindow` on iOS, `Dialog` on Android), and
`zIndex` does not order across windows. The root layer is unreachably BELOW every
open modal whatever number it carries.

Reported symptom: pressing **Save to Cloud** in the Profile sheet fired the toast
into the window underneath, so the only way to learn whether the save reached the
server was to close the sheet — by which time the 3s auto-dismiss had eaten it.
It read as *"toasts only work on the Dashboard"* because the Dashboard is the one
surface that is not a modal.

**⚠️ Being a "screen" is not the exemption it looks like.** `SettingsScreen` has
its own Save to Cloud button and is presented ONLY through the `<Modal>` at
DashboardScreen's `settingsOpen` branch — so it was trapped too, and
`LegalDocumentScreen` with it (an early-return swap inside Settings, sharing that
one window). The test is **"is there a `<Modal>` anywhere above me"**, never "am
I called a screen".

**The fix: `<ToastPortal />`.** `ToastRenderContext` publishes the same live toast
list plus a claim/release pair keyed on a mount sequence; `ToastPortal` claims it
and draws `ToastLayer` inside ITS window. Only the **most recently mounted**
portal renders — with nested modals every portal below the top is occluded
anyway, and drawing into all of them would run the entrance animation several
times for one toast. The root layer draws only while `top === null`, so exactly
one layer is ever live and toasts never double up.

Mount it as the last child of **every** raw `<Modal>`: `Modal3D` (which covers
every dialog built on the kit) · ProfileModal · GuestUpgradeModal · RewardsModal ·
AppBottomSheet · EventModal · ReportModal · DashboardScreen's Settings shell. It
is safe unconditionally — it renders nothing unless it is the top claimant AND
there is something to show.

**⚠️ Import `Surface3D`/`T3D` from their source FILES, not the `ui3d` barrel.**
`Modal3D` imports `ToastPortal` from this module, so going through the barrel
closes a require cycle (`ui3d/index → Modal3D → ui/Toast → ui3d/index`) and hands
Toast.tsx a half-initialised exports object.

**react-native-web cannot reproduce this bug.** RNW renders `<Modal>` as an
ordinary div in the same DOM tree, so web proves the *mechanism* (exactly one
layer draws, and it is the topmost window) but not the *native stacking*. Verified
in the browser: with a modal up, 0 toast nodes in the root tree and all of them
inside the dialog; with none open, all in the root tree. The stacking half is
Android-only and needs a device check.

## The Daily Bonus calendar (`components/DailyBonusModal.tsx`)

The seven-day streak was a strip of seven 38px `Slot3D`s. At that size there is
no room to print what a day is WORTH, so the whole week read as seven anonymous
squares and the only way to find out what Day 5 paid was to reach Day 5.

It is a **grid of priced cards** now — three across for days 1–6, with Day 7
spanning the full row as the cycle's grand prize. Each card is an accent band
naming the day over a light `paperRaised` face holding the reward art and its
cash value. Built from `Surface3D`, not `Panel`: `Panel`'s header band has a
46px minimum, over half the height of a card in a three-across grid.

**⚠️ Unclaimed days were all `dim`, which broke two rules at once.** `skin.ts`
defines `dim` as "locked / unaffordable", so a calendar of things you are
*working toward* rendered as a wall of grey — the same misuse the action-button
rule documents. And a `dim` glyph inside a `dim` container is nearly invisible:
its outline almost traces the container's own, which is exactly why days 2–4
shipped as blank slabs. `DAY_MATERIAL` now escalates
teal→green→green→blue→purple→orange→**gold**, indexed by cycle day exactly like
`DAY_GLYPH` so neither can drift from `getDailyReward`'s 7-entry table.

The three states are a visual language, not shades of one colour: **past** =
neutral `slate` band + a dark-green check (done, not disabled) · **next** = its
accent plus the grid's only white outline and a shallow bob · **future** = its
own accent, full saturation. The bob is 4px, not the old medallion's 8 — the
card face clips at a 10px radius, so 8 crops on the upstroke.

`flexBasis: '28%'` + `flexGrow` is what pins the grid to exactly three per row:
a fourth card at 28% cannot fit alongside three plus gaps, and grow shares the
remainder. Fixed pixel widths would not survive `maxWidth` being reached on a
narrow phone. Verified at 360dp: zero text overflow on any node, widest amount
(`$150.00K`) 46px inside a 77px card.

---

## The daily spin auto-opens

App.tsx owns a first-run popup QUEUE — offline earnings → daily bonus → **daily
spin** → cloud nudge — with each appearing on the render after the one above
closes. Putting the spin's own effect in DashboardScreen instead (the obvious
place) had it land on top of the Daily Bonus modal; two dialogs, verified.
`lastSpinPromptAt` is a second clock beside `lastDailySpinAt` because dismissing
is not spinning: without it a player who closes the wheel gets it thrown at them
on every return to the Dashboard.

---

## The launch: splash → loading → onboarding

The first sixty seconds of a downloaded app, and the part no dev-server session
ever exercises.

### ⚠️ Three of the four launch images were JPEGs named `.png`

`icon.png`, `adaptive-icon.png` and `splash-icon.png` all opened with
`ff d8 ff e0` (JFIF), not `89 50 4e 47`. `icon.png` was also byte-identical to
`adaptive-icon.png` — one 3.1 MB file wearing three names. Consequences, in
order of severity:

- **JPEG has no alpha**, and the Android adaptive foreground needs it. A
  full-bleed opaque square as the foreground means `adaptiveIcon.backgroundColor`
  is never visible and the launcher mask crops the artwork instead of the
  padding.
- **A renamed JPEG is a format lie**, and the tooling that reads these is not
  obliged to sniff magic bytes rather than trust the extension. Cheap to get
  right, expensive to debug when a build pipeline disagrees.
- `favicon.png` was the stock Expo placeholder — 48×48, 8-bit **grey**+alpha,
  1.4 KB, mtime 1985.

Regenerated with `jimp-compact` (already in `node_modules`; **sharp and Python
are not installed**). The untouched originals are the `.jpeg` twins beside them.

**⚠️ The adaptive foreground is inset to 66.7%, not full bleed.** An adaptive
icon is 108dp of which only the centre **72dp** survives every launcher mask.
This artwork puts the tycoon's head at 12% from the top and boats on both
edges — i.e. everything that identifies the game sits in the third that gets
cropped. It is now a 683px artwork square centred on transparency inside 1024px,
verified by compositing it over `#2D3A5C` and applying a circular mask.

### ⚠️ `app.json` and `app.config.ts` both existed, and disagreed

`app.config.ts` spreads `...config` — which IS `app.json` — then overrides. So
app.json's values silently survived wherever the TS file did not redefine a key.
`npx expo config --type public` resolved `splash.backgroundColor` to app.json's
`#0F1A2E` while `adaptiveIcon.backgroundColor` came from the TS file's
`#2D3A5C`, and the app NAME differed between the two files. app.json is deleted;
`app.config.ts` redefines every key it held. **Verify config changes by running
`npx expo config --type public`, never by reading one of the two files.**

### ⚠️ On Android 12+ a full-bleed splash image cannot be shown at all

The system splash is mandatory from API 31 and draws a **centred icon on a solid
colour**. The old config pointed the splash slot at a 1696×2528 painting, so 3 MB
of key art was never displayed at all. The splash is now
the `expo-splash-screen` plugin — `splash-logo.png` at `imageWidth: 200` on
`#2D3A5C` — and the painting has a real home as the background of
`LoadingScreen`, which runs on Android **and** web.

(As PNG that painting weighed **8 MB**; photographic content belongs in a JPEG.
`key-art.jpg` is 1600×2384 at q80 = 732 KB, sized to cover a 1290×2796 phone.)

### ⚠️ The native splash was never held

Nothing called `preventAutoHideAsync`, so the splash tore down the instant the
root view mounted — long before nine Google fonts, an AsyncStorage read and a
Supabase `getSession()` had resolved. The first thing a downloaded app showed
after its splash was a bare `<ActivityIndicator>` on a flat rectangle, for the
whole of that wait. It is held now, with a **6-second floor**: a held splash with
no timeout is a black screen with no exit if the font fetch or the session call
never resolves, so the wait is handed to `LoadingScreen` rather than to nothing.

`LoadingScreen` renders **before `useFonts` resolves**, so every string on it is
deliberately on the system font and no ui3d primitive appears — the whole kit is
typographic and would re-flow the moment Fredoka arrived.

### ⚠️ The key art was rendered BLIND, and could stay invisible forever

`key-art.jpg` is 1600×2384. In a release APK it is embedded and decodes in a
frame or two; in dev, in Expo Go and on web it is FETCHED FROM METRO over
whatever connection the device has — and an `<Image>` that has not decoded yet
draws nothing at all. Reported as *"usually a black screen on slow internet"*.

The navy ground and the wordmark now paint on frame one and never depend on the
bitmap; the art crossfades in behind them whenever it arrives, and `onError`
settles the same state as `onLoad` (a failed decode must not leave the screen
waiting on it — the launch navy is a complete design on its own).

**⚠️ `onLoad` DOES NOT FIRE FOR AN ALREADY-CACHED IMAGE — which is the warm
start, i.e. the exact case this change is about.** Measured in the browser on a
second launch: `img.complete === true`, `naturalWidth === 1600`, and the wrapper
still at `opacity: 0`, permanently. The bitmap was decoded and ready and the
screen was hiding it. `ART_REVEAL_MS` (900) is the backstop.

**⚠️ AND NOTHING HERE MAY BE VISIBLE ONLY IF AN ANIMATION RUNS.** "Reduce
motion" is an OS accessibility setting and RN's `Animated` honours it, so on a
phone with it on, an opacity that only ever reaches 1 by way of a `timing` sits
at 0 forever and the progress bar freezes at its initial 4% — the same outcome
as the cached-`onLoad` bug, reached from a completely different direction.
`animateOrSet` skips the tween and ASSIGNS the value under reduced motion, which
is what the setting asks for anyway: no motion, still the final state. (Caught
in a non-compositing browser pane where `requestAnimationFrame` ran once in
500ms — not a phone, but the same failure the setting produces on one.)

### The captions are REAL GATES, and there is a floor on how briefly they show

`LoadingScreen` takes `LaunchGates` — `fonts` · `session` · `save` — and names
the FIRST unfinished one ("Restoring your session…"), with a progress bar
measuring gates answered rather than time elapsed. A fake bar that reaches 90%
and stops is the "this app is broken" reading the screen exists to prevent, one
rung along from the bare spinner it replaced.

**⚠️ `MIN_LAUNCH_MS` (2400) is a FLOOR, never an added delay.** On a warm start
the three gates answer in a few hundred ms, so the launch was splash → a 200ms
flicker of key art → the Dashboard, and a frame that appears and vanishes inside
a blink reads as a GLITCH. Once the gates take longer than the floor it costs
nothing at all, because the timer elapsed while the real work ran.

**⚠️ The splash is dropped on the GATES, not on `appReady`.** Waiting for the
floor there would hold the native splash for the same two seconds and the
loading screen would never be seen — the defect the floor exists to fix, moved
one layer down. The separate 6s splash floor above is unchanged.

### ⚠️ `<StatusBar>` lived inside `GameRoot`, hard-coded to `style="light"`

Onboarding, the auth screen and the loading screen all render **outside**
`GameRoot`, so for the two surfaces a new install sees first there was no
StatusBar element at all. And `"light"` means light *content*: on the shipping
light skin, whose canvas tops out at `#C6DEF6`, that is white glyphs on pale
blue. It is hoisted to the app root and derived from `useSkinThemeName()`.

### ⚠️ Onboarding's four hero marks overflowed their own slots

`createImageGameIcon` renders a `size × size` box containing an `<Image>` at
**`size × 2.4`** with no `overflow: hidden`. `size={48}` therefore painted a
115px picture — measured in the browser at 115×115 — inside a `Slot3D size={104}`,
so the mark spilled past the frame it was supposed to sit in, on all four slides,
with `color="#FFFFFF"` ignored outright. Now `Icon3D` at 52px inside the 104px
slot, re-measured at 52×52 and fully contained. `arrowRight` was authored for the
Next button (solid head + separate shaft: at 18px a stroked arrow's join goes
sub-pixel and the head stops reading as a triangle).

### The last step asks TWO questions (`components/AvatarPicker.tsx`)

The final onboarding step chooses the character identity as well as the empire
name. Both commit together on Start, and `avatarId` was **already** in
`partialize` and in `SAVE_KEYS`, so no `SAVE_VERSION` bump was needed — the
"should be saved" half was covered by existing persistence.

**The picker is one component, used twice.** It was written inside
`ProfileModal` and is now `components/AvatarPicker.tsx`, which ProfileModal
imports; nothing else may re-implement it. A second copy is how the two drift —
the catalogue grows a seventh archetype, one grid gets it and the other does
not. The `IDENTITY_PERKS` strings moved with it, and they remain **flavour that
grants nothing**: an identity chosen once, for free, before the player has seen
a screen of the game is the worst place in the app to hang a mechanical bonus.

**⚠️ `useState(store.avatarId)` IS WRONG, AND SILENTLY SO.** zustand's persist
middleware rehydrates from AsyncStorage *asynchronously*, so the value present
at the screen's first render is `metaSlice`'s hard-coded default, not the save's.
Seeding component state from it freezes that default — and Start then writes the
frozen value back over whatever rehydration restored a moment later, i.e.
onboarding resets an identity nobody asked it to touch. *Observed live: the grid
showed The Fixer while the store held `phantom`.* The screen holds `null` for
"not chosen here yet" and falls through to the live store value, so before a tap
the grid tracks the store and after a tap the tap wins.

**⚠️ It scrolls, and the trims that make it scroll SHORT are the point.**
Measured at 360×640: the step ran **663px of content in a 447px frame**, so
216px sat below a fold with no cue — including three of the six identities,
under a chip reading "6 Archetypes". 86px of that was the wordmark, on the one
step that asks the player to do something, and 29px was a "you can set this
later" caption the primary button already says better ("Start Without a Name")
and always visibly. Both are gone; content is **519px**, so all six archetypes
fit and the 72px still hidden is the bottom of the dossier card — which is a
scroll AFFORDANCE rather than a loss, since a half-visible card is what tells
you there is more.

**No `autoFocus`.** It was correct while the step held one field; with a grid
below it, raising the keyboard on mount covers the half of the step the player
has not been told about, and the only cue it exists is a hidden scrollbar.

### ⚠️ `expo-audio` injects RECORD_AUDIO, and the allowlist does not stop it

`android.permissions` is additive — it does not remove what a library declares.
`npx expo config` resolved `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS` into the
manifest of an idle game that only ever plays music, which is a Play Data-safety
disclosure and an install-time deterrent. `android.blockedPermissions` is the key
that actually strips them.

---

## ⚠️ Android only (`app.config.ts`)

`platforms: ['android', 'web']`. There is no iOS target and no `ios` key: no
bundle identifier, no `supportsTablet`, no `deploymentTarget` in
`expo-build-properties`, and no `iosAppId` on the AdMob plugin. `web` stays
because the dev server and the bundle checks run on it (see `lib/adsSdk.web.ts`,
whose whole existence is a web-bundling fact).

Source follows the same rule — there are **zero** `Platform.OS === ios`
branches left in `src/`, in either quote style. Four were inert (an ad-unit key
lookup, a "native, not web" guard in `notify.ts`, and two `KeyboardAvoidingView`
/ padding ternaries whose iOS arm was unreachable). The fifth was not: an
**Apple sign-in button** on `AuthScreen`, which on the shipping target rendered
as nothing at all while still carrying an OAuth handler, a provider union and an
error string for a provider this app can never use. `legalDocs.ts` also stopped
naming the Apple App Store in its third-party list — a privacy policy that
names a distributor the game is not on is simply wrong.

**⚠️ Sweep with BOTH quote styles.** The first pass grepped
`Platform.OS === 'ios'` only; `AuthScreen.tsx` writes it with double quotes, so
that file — the one holding the only user-visible iOS surface in the app — came
back clean. Verified after the fact by rendering the screen: the social row is
Google + Guest, unchanged from what Android always showed.

**⚠️ `npx expo config` still prints *"No 'iosAppId' was provided. The native
Google Mobile Ads SDK will crash on iOS without it."* — and that is CORRECT
output to leave alone.** The plugin warns unconditionally on
`iosAppId === undefined`; it never consults `platforms`, so no config change
suppresses it. Verified by reading its own guard in
`plugin/build/withReactNativeGoogleMobileAds.js`, after first mistaking an empty
`--type public` stderr for a fix — that command does not run the plugin chain at
all, so it could not have proven anything. `--type prebuild` is the one that
resolves plugins, and the warning is still there.

**Do not silence it by inventing an id.** A placeholder in that slot is a real
startup crash lying in wait for whoever turns iOS back on, traded for one line of
build output on a target that is never built. (`--type prebuild` also synthesises
`ios.bundleIdentifier: 'com.placeholder.appid'` — that is the Expo CLI filling a
blank so its modifiers don't throw, not something this config contributes; it is
absent from `--type public`.)

---

## Shipping an APK (`eas.json` · `app.config.ts`)

Builds run in EAS's cloud, so **no local Android SDK is required to ship** — it
is only needed for an emulator or `expo run:android`.

```
npm run build:android:preview     → .apk, sideloadable (this is the one you want)
npm run build:android:production  → .aab app-bundle, Play Store submission only
```

**⚠️ `eas init` CANNOT write `projectId` into a dynamic config.** It only
patches a static `app.json`; against `app.config.ts` it prints the UUID, says
*"Cannot automatically write to dynamic config"* and **exits non-zero**. That
exit code is not a failure to re-run — the project is already linked
server-side at that point, and pasting the id into `extra.eas.projectId` is the
whole of the "setup process" it is asking for.
It asks for **two** fields, one at a time — `extra.eas.projectId`
(`e0fcb871-98e5-4dc6-839e-7c67e33e8f9b`) and then, on the next run, `owner`
(`aneesurrehman`). A dynamic config infers neither. With both present
`eas init` exits **0**, which is the only way to tell the command apart from a
real failure.

**⚠️ `appVersionSource` is `local`, and `autoIncrement` was REMOVED to match.**
EAS 22 requires the field. `remote` would put `versionCode` on EAS's servers —
but `app.config.ts` derives **both** `android.versionCode` *and*
`extra.buildNumber` from the same `BUILD_NUMBER` env var, and `extra` is read at
runtime. Under `remote` the APK would carry the server's number while the app
reported the env var's, i.e. a build whose self-reported version is a different
number from its real one, which is unfalsifiable from a crash report. One source
of truth: `BUILD_NUMBER`. `autoIncrement` alongside it is a second system
claiming to own the same integer, so it is gone from both profiles.

**⚠️ `requireCommit: true` — EAS archives from git, not from disk.**
Uncommitted work is simply absent from the build. A dirty tree is a hard stop,
by design: the alternative is shipping an APK that does not correspond to any
commit.

**⚠️ A live git WORKTREE was committed as a gitlink.**
`.claude/worktrees/agent-…` was tracked at mode `160000` — a submodule pointer
to a checkout that only exists on this machine. `.gitignore` cannot fix that:
ignore rules apply to *untracked* files only, so it stayed dirty forever and
would have gone into the build archive as a broken submodule reference. It is
`git rm --cached`'d (files left on disk) and the directory is now ignored.
`*.psd`/`*.ai`/`*.sketch` are ignored for a related reason — a 22MB Photoshop
source no bundler reads was 22MB added to every cloud upload.

**⚠️ NEVER HAND-PIN A NATIVE TOOLCHAIN VERSION EXPO ALREADY SHIPS.**
The first EAS build (`a1992f1d`) died in Gradle on **two** pins in
`expo-build-properties`, both written as confident documented decisions and both
wrong for SDK 54:

| pinned | Expo 54 / RN 0.81 actually ships | why the pin broke the build |
|---|---|---|
| `compileSdkVersion: 35` | **36** | `play-services-ads:25.4.0` (via `react-native-google-mobile-ads` 16.5.0) fails AAR metadata checking: *"requires … to compile against version 36 or later"* |
| `kotlinVersion: '1.9.24'` | `expo-modules-core` defaults **2.0.21**; RN's gradle plugin pins **2.1.20** | Kotlin 1.9 cannot read Kotlin 2.x binary metadata — *"compiled with an incompatible version of Kotlin"* |

The comment beside the SDK pin claimed *"Android 36 is a developer preview;
Expo 54 does not ship tested Gradle configuration for it"*. That was true of
Expo **53**. A pin is a claim about someone else's release that silently rots
the moment they cut a new one, and nothing in the type system or the test suite
can catch it — only a cloud build can, which is why it survived to the first
one. `targetSdkVersion` is now 36 as well (Play requires ≥35 for new apps).
Verify against `node_modules`, never against the comment:
`expo-modules-core/android/ExpoModulesCorePlugin.gradle` carries the Kotlin
default and its KSP map; `@react-native/gradle-plugin/gradle/libs.versions.toml`
carries RN's.

**⚠️ `^` ON A `0.x` EXPO PACKAGE PINS IT TO THE WRONG SDK, SILENTLY.**
The second failed build (`5aef202c`) was not the toolchain at all. Every Expo
dep in `package.json` used `~` except one:

```
"expo-notifications": "^0.29.14"     ← SDK 52's line
```

npm reads `^0.29.14` on a **0.x** version as `>=0.29.14 <0.30.0`, so it can
never reach SDK 54's `~0.32.17` no matter how often you reinstall. That stale
package dragged its own `expo-constants@17.0.8` in beside the project's
`18.0.13`, and an undeclared phantom `expo-asset@57.0.10` (SDK **57**) brought a
third at `57.0.10`. Expo's rule: *"Native builds may only contain one version of
any given native module."* Three `expo-constants` and two `expo-asset` is an
unbuildable native graph, and neither `tsc` nor jest can see it — both run on
the JS half.

**`npx expo-doctor` is the check that finds this**, and it is worth running
before every release build; `npx expo install --check` catches the version half
but not the duplication half. `--fix` resolved it to 17/17 passing. `expo-audio`
also needed `expo-asset` as a real direct dependency (a native peer cannot be
transitive). The `expo-asset` *config plugin* it prints afterwards is NOT
required — it exists for asset embedding, and doctor passes without it.

### ⚠️ `react-native-google-mobile-ads` IS PINNED EXACTLY TO 16.0.2

Not `~`, not `^`. The third failed build (`ee9ba508`) died here:

```
Execution failed for task ':react-native-google-mobile-ads:compileReleaseKotlin'
e: play-services-ads-25.4.0-api.jar!/META-INF/….kotlin_module
   Module was compiled with an incompatible version of Kotlin.
   The binary version of its metadata is 2.3.0, expected version is 2.1.0.
```

A Kotlin compiler can read metadata **at or below** its own version, never
above. RN 0.81's gradle plugin pins Kotlin **2.1.20**
(`@react-native/gradle-plugin/gradle/libs.versions.toml`), and the library
hardcodes its ads-SDK version in its **own** `package.json`
(`sdkVersions.android.googleMobileAds`) — there is no `rootProject.ext`
override for it, unlike `kotlinVersion`. So the only lever is the npm version.

Measured by downloading each AAR from Google's Maven and reading the
`.kotlin_module` headers, rather than inferred:

| `play-services-ads` | Kotlin metadata | shipped by |
|---|---|---|
| 24.0.0 · 24.6.0 | **2.1.0** ✅ | rn-gma ≤ **16.0.2** |
| 24.9.0 · 25.0.0 | 2.2.0 ❌ | rn-gma 16.0.3 – 16.3.4 |
| 25.4.0 | 2.3.0 ❌ | rn-gma 16.4.0 – 16.5.0 |

**16.0.2 is the newest version that still works**, which is why the pin is
exact: `~16.0.2` would admit 16.0.3 and break the build again, and `^16.0.2`
would go straight back to 16.5.0. Same semver trap as the
`expo-notifications: ^0.29.14` note above, one patch digit tighter.

**⚠️ Raising Kotlin instead is a dead end, and looks viable right up until it
isn't.** `expo-build-properties` exposes `kotlinVersion` but **not**
`kspVersion`, and `expo-modules-core`'s KSP map
(`ExpoModulesCorePlugin.gradle`) stops at `2.0.21` — an unrecognised Kotlin
version silently falls through to `2.0.21-1.0.28`, i.e. a KSP built for a
different compiler. Reaching metadata 2.3.0 would need Kotlin 2.3 against an
RN toolchain built on 2.1, so the toolchain is the wrong thing to move. Move
the dependency.

The wrapper's JS surface is unchanged between 16.0.2 and 16.5.0 for what this
app uses (`RewardedAd`, `RewardedInterstitialAd`, `TestIds`, the event enums),
and its config plugin still takes `androidAppId` identically.

### ⚠️ `.env` IS INVISIBLE TO A CLOUD BUILD, AND THE GATE THAT SAID SO WAS LYING

Two halves of one problem, pointing opposite ways, both about
`EXPO_PUBLIC_SENTRY_DSN`:

- **The cloud really did not have it.** `.env` is gitignored and EAS archives
  from **git**, so a value living only there ships in nothing. The build log
  said as much — *"No environment variables with visibility Plain text and
  Sensitive found for the preview environment"* — i.e. two builds went out with
  crash reporting silently off while the Privacy Policy claimed it was on. The
  fix is an EAS variable (`eas env:create`, now set for `production` **and**
  `preview`); a successful build now prints *"loaded from the … environment:
  EXPO_PUBLIC_SENTRY_DSN"*, which is the line to look for.
- **`scripts/preflight.mjs` was ALSO wrong, in the other direction.** It read
  `process.env` only. It is a plain node process — nothing in it loads `.env`,
  and node does not do so by itself — so it failed the build gate over a value
  that had been sitting in `.env` all along. **A build gate that cries wolf
  stops being read**, which costs more than the check was ever worth. It parses
  `.env` as a fallback now, but a `.env`-only DSN is a **warning**, never a
  pass: the two sources answer two different questions (does the local bundle
  have it · does the cloud have it) and must not collapse into one verdict.

`SENTRY_AUTH_TOKEN` is deliberately NOT set — it is a real secret, it only
enables sourcemap *upload*, and crash reporting works without it (stacks arrive
minified). Never put it in `.env`.

**⚠️ `GOVERNING_LAW` is `'France'`, and it is not a free choice.** It must match
the identity the Play Console account is verified under; a ToS naming a
jurisdiction the developer is not established in is worse than one naming none.
The knock-on is real rather than cosmetic: EU establishment makes **GDPR apply
to this app directly**, not merely to its EU players, and §13's
consumer-protection carve-out is load-bearing — French and EU consumer law lets
a consumer sue in their own local court whatever the contract says, so a clause
claiming otherwise is void, not merely ignored.

---

## The XP ladder (`data/properties.ts`)

`XP_LEVEL_BASE` and `XP_LEVEL_STEP` are **the one place the levelling rate
lives**, and both are **500**. Cost of the level from L to L+1 is
`BASE + STEP × (L − 1)`, which at equal constants collapses to a plain
**`500 × L`** — 500 for the first level, 1,000 for the second, 1,500 for the
third. Cumulative XP to reach level L is `250 × (L−1) × L`, a plain quadratic,
which is what gives `getPlayerLevel` an exact closed-form inverse instead of a
loop that slows down as a save ages.

| Level | Total XP | | Level | Total XP |
|---|---|---|---|---|
| 2 | 500 | | 35 | 297,500 |
| 3 | 1,500 | | 50 | 612,500 |
| 5 | 5,000 | | 76 | 1,425,000 |
| 10 | 22,500 | | 100 | 2,475,000 |

**⚠️ It was a flat `floor(xp / 500) + 1`** — every level cost the same, so level
76 was no harder to reach than level 3 and the number said nothing about how far
a player had come. A ladder with evenly spaced rungs is a counter, not a
progression.

**⚠️ LINEAR STEP, NEVER GEOMETRIC.** `BASE × growth^L` is the obvious reach and
is the trap `heroes.ts` and `rivals.ts` document from the other direction: an
exponential wall stops being a goal you build past. Every XP award in the game
(contracts, daily goals, challenges, the spin, CEO events, the Vale arc) is a
FLAT number that does not scale with the player, so the ladder they feed must
not either. Asserted: successive level costs differ by exactly `XP_LEVEL_STEP`,
and the RATIO between consecutive levels collapses toward 1 — which is precisely
what an exponential ladder never does.

**⚠️ BASE and STEP are two different dials, and they get confused.** `BASE` is
what the FIRST level costs — it is the tutorial, and raising it to fix the
endgame punishes a new player for a problem they will not meet for weeks. `STEP`
is the slope, and it is the only one that touches the endgame. The ladder has
been through both mistakes in order: the original flat 500 had no slope at all,
then BASE 1000 / STEP 250 doubled the first level while putting the 76th at
19,500, then STEP 50 flattened the endgame back out while leaving the expensive
start in place. Holding both at 500 is the deliberate answer — a cheaper start
than either intermediate version and a steeper climb than either.

**The slope is steep on purpose, and that is a load on the XP sources.** Level 76
costs 37,500, seventy-five times the first level, against awards that are flat.
A linear step can never run away the way a geometric one does, so this stays a
climb rather than a ceiling — but late levels are paced by how often those flat
sources fire. If high levels ever feel unreachable rather than merely slow, move
`XP_LEVEL_STEP`; **never** make an individual award scale with the player, which
is the money-printer shape `ceoEvents.ts` and `adBoosts.ts` both document.

**⚠️ `getPlayerLevel` is exact, and the corrective loops are not optional.** It
inverts the quadratic with `Math.sqrt`, which is not exact on a double, so at the
XP totals a long save reaches a boundary can land one rung either side — visible
as a level that flickers as XP ticks past it and an unlock gate that opens and
closes. Tested at every boundary on both sides for levels 1–300.

**⚠️ The rate used to be the literal `500` in TEN files** — `getPlayerLevel` plus
Dashboard, Profile, TabBar3D, Crime, Settings, Portfolio, the Finance gate card,
`commandSelector` and `adBoostSlice`, several of which also spelled out `xp % 500`
and `(level - 1) * 500` by hand. Changing one and not the rest desyncs the level
PRINTED on the Dashboard from the level the unlock GATES read, which the player
experiences as the game lying to them. Every caller goes through the helpers now:
`getPlayerLevel` · `xpForLevel` · `xpLevelSpan` · `xpIntoLevel` · `xpToNextLevel`
· `xpLevelPct`.

**⚠️ RETUNING EITHER CONSTANT REQUIRES A MIGRATION.** Level gates Ventures (20),
the Black Market and the Floor (35) and the Auction (50), so reading an existing
save under a new ladder silently moves players across those gates. `SAVE_VERSION`
is **21**, and v19 · v20 · v21 are three worked examples of the same step: read
the old level and old fraction **on the curve being migrated from**, then write
whatever XP the new curve needs to land on that exact spot.

They do not all move saves the same way, which is why converting through the
LEVEL rather than carrying the XP number across is the rule in both directions:
a steeper ladder (v19, v21) would DEMOTE and take back content already earned, a
shallower one (v20) would PROMOTE and hand out gates nobody reached. The same
level-76 save reads 37,500 → 768,750 → 213,750 → 1,425,000 XP across the three
hops and is level 76 at every one of them.

**Every constant in a step is a frozen literal, never an import**, and each step
inlines its own inverse rather than calling `getPlayerLevel` — that helper always
solves the CURRENT ladder, so a step using it would silently change meaning for
the same input save the next time the constants move. The corrective `while`
loops in those inlined inverses are not optional for the same reason they are not
optional in `getPlayerLevel`.

---

## ⚠️ Three persistence lists, and a field is in none of them by default

Adding a persisted field means **three** edits, not one:

| List | File | Loses what |
|---|---|---|
| `GameState` | `store/types.ts` | typechecking |
| `partialize` | `store/gameStore.ts` | **survives an app restart** |
| `SAVE_KEYS` | `hooks/useCloudSync.ts` | **survives a reinstall / second device** |

Being declared in `types.ts` and seeded by a migration is NOT persistence. Two
live bugs came from believing otherwise:

**The ad-boost fields were in neither runtime list.** `turboBoostUntil`,
`boostUses`, `boostsWatchedTotal` and `lastSeenLevel` were declared, migrated at
v18, and never persisted — so all four reset on every cold start:

- `lastSeenLevel` → 1, so `checkLevelUp` fired `pendingLevelUp = <current level>`
  and **paid the level-up bonus again on every single launch**. This is what
  produced the reported repeatable +$367.70M dialog at level 76; capping the
  grant fixed its size, persisting this is what stopped it repeating.
- `boostUses` → empty, so every daily cap in `AD_BOOSTS` was refillable by
  force-quitting. The caps are the whole "capped every day" half of the promise.
- `turboBoostUntil` → 0, so a 30-minute turbo worth up to six watched videos
  vanished if the OS killed the app.

**`pendingLevelUp` is deliberately excluded from both**, and that is not an
oversight: it is a "show this modal now" flag, not progress. `lastSeenLevel` is
the durable record of what has been celebrated and `checkLevelUp` re-derives the
flag. Persisting it would re-open the dialog on launch for a level already
claimed — the same bug from the other end.

**Gold coins and the Personal AI Agent were local-only.** `goldCoins`,
`goldCoinsEarnedTotal`, `unlockedSinks`, the three daily ad counters and
`analystAffinity` were in `partialize` but missing from `SAVE_KEYS` — and
`pullSave` calls `setState(..., true)` in REPLACE mode. A reinstall or a second
device therefore wiped the balance **and the Agent the player paid 50 coins for**
(ten watched videos, or twenty-five days of free claims). Of every field in the
save these two cost real attention to earn, so they are the two that must never
be device-local. The daily ad counters ride along for the same reason they are
persisted locally: without them, signing in on a second device refills
`DAILY_AD_CAP`.

`analystAffinity` is built from the player's own accept/ignore history and cannot
be reconstructed from any other field, so dropping it silently reset the
recommender to neutral with nothing on screen to say so.

An older cloud blob missing these keys is safe: `normalizeSaveFields` merges as
`{ ...current, ...persisted }`, so an absent key keeps the local value rather
than clearing it. **Verify the two lists agree** rather than eyeballing them —
they had drifted by twelve fields.

---

## Crash reporting (`lib/sentry.ts`)

Sentry was reporting, and reporting the wrong thing. Seven issues / **950
events in one week, all of them dev-origin** — a `TransformError ... Expected
corresponding JSX closing tag for <Well>` carrying this machine's own
`F:\Projects\…` paths (Metro compiling a half-saved file mid-edit), a
`money.lt is not a function` whose culprit was literally
`eval(&platform=web&dev=true)`, two Fast Refresh hook-count mismatches, and
`io.sentry.sample.MainActivity` (the onboarding sample). Every non-sample issue
had **0 affected users** and they all landed in one afternoon spike.

**⚠️ `initSentry()` had no `environment` and no `__DEV__` gate.** A dev server
therefore reported into the production project, indistinguishably from a
player's phone. That is not merely noise: it buries the real reports this
exists to catch, burns the 5k/month free quota, and makes the "Escalating" flag
meaningless. A dev build is now silent unless `EXPO_PUBLIC_SENTRY_DEV=1`, and
every event carries `environment: __DEV__ ? 'development' : 'production'` so
even the opt-in path stays filterable.

**⚠️ `ignoreErrors` CONTAINED `'Cannot read property'`.** Sentry substring-
matches that list, so every `Cannot read property 'x' of undefined` in the app
was discarded before it was recorded — in a JS app that is the single most
common way a real crash presents, and precisely the class this tool exists for.
`'Native module is null'` was in there too, which in a RELEASE build means a
module failed to link: a shipping blocker, silently dropped. Both are gone; only
`'Non-Error promise rejection'` remains, which genuinely carries no stack.
**Never put a type-error prefix in that list.**

`isCrashReportingActive()` is the new question to ask — `isCrashReportingConfigured()`
only says a DSN exists. `triggerTestError()` returns a boolean for the same
reason: a test button that silently no-ops reads as "Sentry is broken" when the
truth is "this build does not report, on purpose".

**None of the seven were user-facing bugs**, and a codebase-wide brace-depth
scan found **zero** hooks after a top-level early return and zero conditional
hook calls, which is what confirms the two hooks issues as Fast Refresh
artifacts rather than a real conditional hook.

### ⚠️ WITHOUT `SENTRY_AUTH_TOKEN`, A RELEASE BUILD FAILS OUTRIGHT — NOT DEGRADES

`@sentry/react-native/expo` wires `sentry.gradle` into every release/bundle
variant, and that script always runs a **sourcemap upload** task — there is no
"skip it, no token" default. An EAS preview build with no `SENTRY_AUTH_TOKEN`
died in Gradle: `error: Auth token is required for this request. Please run
'sentry-cli login' and try again!`, failing
`:app:createBundleReleaseJsAndAssets_SentryUpload_…` and the whole APK with it.

That contradicts what this file said one section up — "crash reporting works
without it, stacks arrive minified" is true for *runtime* reporting and false
for the *build step*, which hard-fails rather than degrading. `SENTRY_AUTH_TOKEN`
is still deliberately not set (real secret, upload-only, see above); the fix is
telling the gradle script to skip the task, not handing it a token.
`sentry.gradle` reads `SENTRY_DISABLE_AUTO_UPLOAD` straight from the env before
it ever reaches the auth-token line — set to `"true"` in `eas.json`'s `preview`
and `production` build profiles, since it is a build flag, not a secret, and
belongs in git rather than behind `eas env:create`.

---

## ⚠️ The release gate must PROVE, not ask (`scripts/preflight.mjs`)

`build:android:production` runs this with `--ci`, where **warnings are fatal**.
That makes any check ending in "go and confirm this yourself" an unclearable
gate — and a gate nobody can clear is one that gets bypassed, at which point it
is not a gate. Two checks were exactly that shape, in opposite directions:

- **The Sentry DSN check warned "confirm the value exists on EAS"**, which fires
  whenever the DSN is not in the local shell and proves nothing either way. The
  variable *was* correctly set on EAS for both environments and the build failed
  anyway. It queries `eas-cli env:list` directly now: present → silent · absent →
  hard fail naming the exact `env:create` command · query failed → warn, because
  **"I could not check" and "it is missing" are different facts and must not
  share a verdict**.
- **`SUPPORT_EMAIL` warned "verify it receives mail."** Nobody ever does, and the
  address had been `support@businessempire.game` — a domain that **was never
  registered**. No MX, no A record, so every message bounced: the Play reviewer's
  contact route, every support request, and §11's route for GDPR data-subject
  requests, which an EU-established developer must answer. A plausible-looking
  address on a domain nobody owns is worse than an obviously personal one,
  because nothing about it looks wrong.

`mailDomainStatus()` resolves the domain: **no MX *and* no A → hard fail with the
proof in the message**. The A-record fallback is not optional — RFC 5321 §5.1
says a host with an A record and no MX still accepts mail at itself, so checking
MX alone would condemn a working address. Only `ENOTFOUND`/`ENODATA`/`NXDOMAIN`
mean dead; `SERVFAIL`, a timeout or no network mean *unknown*.

**"Is a human reading it" is unanswerable from a build script**, so it sits in
the `MANUAL` list beside the other things this file surfaces rather than checks —
never as a `warn`, which under `--ci` would recreate the unpassable gate.

**⚠️ `execFileSync('npx.cmd', …)` THROWS `EINVAL` ON WINDOWS AND THE CATCH EATS
IT.** Node's fix for CVE-2024-27980 refuses to `execFile` a `.cmd`/`.bat`
without a shell, so the EAS query never reached npx at all while the report said
it had been attempted — a check that silently does nothing is worse than no
check. Use `execSync` (shell) for a command line of fixed literals.

**⚠️ `process.env` alone is a false negative for anything in `.env`.** This is a
plain node process; nothing in it loads `.env` and node does not do so itself.
The bundler does, so `.env` is a real source for the *local* bundle — but it is
gitignored and EAS archives from git, so it is never the *cloud's* source. Two
questions, two verdicts.

---

## ⚠️ `deserializeDecimal` tested class identity, and the fallback is $500

`normalizeSaveFields` ends with `deserializeDecimal(merged.money, 500)`, so
every branch that gives up there does not return "unknown" — it returns a
player's balance reset to the **starting $500**, silently, with nothing on
screen to say a save was just flattened.

It accepted only `instanceof Decimal | string | number`, and `instanceof`
compares **class identity, not shape**. Two copies of `break_infinity.js` in
one bundle — or a stale module closure under Fast Refresh, which
`gameStore.ts`'s own `resetGameToFresh` comment already documents as handing
back "a value that looks like a Decimal" — produce a fully valid, fully
populated Decimal that fails the check. `toNumberSafe`, three functions up in
the same file, already duck-typed `toNumber` for exactly this reason: the two
**disagreed**, so the same object read correctly in every derived stat and was
destroyed only on save load.

**⚠️ The rebuild goes through `toString`, never `toNumber`.** break_infinity
stores mantissa and exponent as two doubles, so `toNumber()` saturates to
`Infinity` above 1e308 — which fails a finite check and drops straight back
into the $500 wipe, for the **largest empires specifically**. It is also lossy
well below that (`new Decimal('123456789').toNumber()` is `123456788.99999999`,
which is why the regression test asserts on an exactly-representable 2.5e9
rather than on library precision). `toString` round-trips the scientific
notation losslessly at any magnitude.

The ordinary save path was never at risk — break_infinity's `toJSON` emits a
string and `deserializeDecimal` always handled strings. The exposure was
confined to Decimal-*like* values, which is why it never showed up as a lost
save and only ever surfaced as a torrent of `money.add is not a function` in
dev. Three cases in `saveMigration.test.ts` hold it: a foreign class identity
rebuilds, one past 1e308 rebuilds, and something genuinely not Decimal-like
still falls back to 500.

## Performance rules (learned the hard way)

**The clock.** `useNow()` is an external store, not a Context. Call it in the
SMALLEST component that shows the changing value — a countdown label — **never
at the top of a screen**, or you re-render the whole screen every second.
Inside a navigator use **`useScreenNow()`**, which unsubscribes while the screen
is unfocused so background tabs cost nothing. Both take a `resolutionMs`; pass a
bigger number for anything coarser than a second.

**Derived selectors are cached.** `incomePerSecond` / `netWorth` /
`stockPortfolioValue` / `transportIncomePerSec` walk every catalog, so they're
memoised on `(state identity, 200ms)` in gameStore. Any `set()` busts the cache.
Still don't call them repeatedly in a render body.

**Text nodes.** A stroked `<T3D>` mounts up to 9 `<Text>` nodes. Sizes ≥20px use
an 8-point ring, below that a 4-point ring. `valueSm`/`buttonSm`/`badge` have
stroke 0 — below ~16px the outline is sub-pixel mush and the drop shadow does
the work. **Never add a stroke to list-row text.**

**⚠️ THE DASHBOARD RE-RENDERS EVERY SECOND, FOR EVERY PLAYER.** `metaSlice.tick()`
runs on a 1s interval and writes `money: s.money.add(earned)` **unconditionally**
— and `.add()` allocates a NEW `Decimal` even when `earned` is 0 — while
`DashboardScreen` selects `s.money` at its top level. zustand compares by
reference, so the whole screen re-renders once a second from a brand-new account
with no income to a maxed empire. Two consequences:

- **Every zero-prop card on that screen is `memo`'d** — `AnalystCard`,
  `NemesisCard`, `SeasonCard`, `MarketEventBanner`, `TurboBoostCard`. They read
  everything from the store themselves, so `memo` can only ever skip a re-render
  caused by the PARENT; their own subscriptions and clock ticks are untouched,
  which is what makes it provably safe. Without it the careful inner-timer split
  in each file (the one label that subscribes to `useScreenNow`) is defeated
  from the outside — the parent re-rendered the entire card around it anyway.
  **A memo'd parent freezes a child that reads a bare `Date.now()` in render**:
  `NemesisCard`'s `Inbox` did, and now takes `useScreenNow(60_000)` — 60s is the
  coarsest tick minute-granular `relTime` can never render wrong.
- **Anything derived in the render body must be `useMemo`'d.** `topPerformers`
  is O(owned × catalog) — a `PROPERTY_CATALOG.find` per owned property, plus
  `Math.pow`, tier-set lookups and a sort — and `movers` walks `STOCK_CATALOG`.
  Neither depends on the clock or on cash. `goalProgressState`/`activeGoals` are
  deliberately NOT memoised: they read the whole store imperatively via
  `getState()`, so memoising on a guessed dep set would be a correctness bug
  (stale goal progress), not an optimisation.

Measured on a seeded mid-game save in web dev mode (unminified, so the absolute
numbers are inflated versus a release native build — the relative delta is the
meaningful part): main-thread lag **mean −39%, p95 −41%, max −45%** across 776
post-fix samples. Same number of commits, each doing ~40% less work.

**⚠️ AN UNUSED SELECTOR IS NOT DEAD CODE — IT IS A RE-RENDER TRIGGER FOR OUTPUT
THAT DOES NOT EXIST.** `DashboardScreen`'s selector block was labelled
`// ── selectors (unchanged) ──` while its cards were extracted into the memo'd
components above, and **24 of them stopped being read** while still subscribing:
`stockHoldings`, `activeRoutes`, `ownedFleets`, `hiredCrew`, `assignedCrew`,
`activeChallenges`, `activeBoosts`, `legalNotifications`, `blackMarketDeals`,
`activeVentures`, `activeSynergies`, `completedResearch`, `ownedSubBusinesses`,
`activeContracts`, `prestigeTokens`, `suspicionPoints`, the four tax/audit
fields, and more. Most are objects or arrays, so **any** slice reducer that
reassigned one re-rendered the entire 1,100-line screen to display nothing.

Verified by MutationObserver on the live app, 4s windows: ticks alone 116 DOM
mutations · ticks + 40 writes to a now-unselected field **86** (no additional
cost at all) · ticks + 40 writes to a field the screen genuinely reads **395**.
Before the cut, all 24 behaved like that last column. **This is a latency-under-
INTERACTION fix, not an idle-throughput one** — the idle lag numbers did not
move, because at idle those slices are not writing. It costs on exactly the
frames a tap should feel instant: a fleet purchase, a crew hire, a stock trade,
an army queue landing.

`useTabBadges` had the same shape from the other direction: `computeBadges` was
calling `incomePerSecond()`, `netWorth()` and `stockPortfolioValue()` and
**discarding all three**. Its comment claimed they were "memoised in the store,
so calling them here is cheap" — but that memo is on `(state identity, 200ms)`
and the poll runs every **2,000ms**, ten times the memo window, so every call
was a genuine cold walk of every catalog. The poll also **never paused on
background** while `useGameLoop` did, so a backgrounded game spent 30 catalog
walks a minute on a tab bar nobody could see; it now stops on `AppState` change
and refreshes *before* restarting the interval, since every time-based badge
(`completesAt <= now`) may have come due while away.

**Find these with `npx tsc --noEmit --noUnusedLocals`** — plain `tsc` does not,
because an unused local is legal TypeScript. The whole tree was swept this way
and is now at **zero** dead `useGameStore` subscriptions: `PortfolioScreen` had
ten more (three in `usePortfolioBadges`, seven left in `GoalsTab` when
`store/goalSelector.ts` became the single builder — including a
`useGameStore(st => st.stockPortfolioValue)()` that **called** the O(catalog)
walker on every render and discarded the result), and `ArmyScreen` one.

The flag is deliberately NOT on in `tsconfig.json` — it still reports ~109
unused imports and locals elsewhere, and turning it on would fail the build
until every one is triaged. Run it as an audit, and filter to lines containing
`useGameStore(`: those are the ones that cost renders rather than bytes.

**Animate transforms, never layout.** `Bar3D` uses `scaleX` + `transformOrigin`,
not `width` — width is a layout property and Reanimated can't keep it on the UI
thread.

---

## Important Notes for AI Assistants

1. **Read `IMPLEMENTATION.md` first** — it has the detailed ground truth
2. **gameStore.ts is 3442 lines** — the store is the heart of the game; be careful with edits
3. **Two theme systems exist** — newer screens use `tokens.ts`, older use `theme/index.ts`
4. **EmpireScreen imports content** from PropertiesScreen, TransportationScreen, FinanceScreen
5. **Never create new `setInterval`** for timers — use `useNow()` from `ClockContext`
6. **Income surges use `addSurge()`** — never write to `incomeSurgeMult` directly
7. **Offline earnings are 6% efficient** — this is intentional game balance
8. **`SAVE_VERSION` is 45** — bump it AND add a `case v < N` branch in `saveMigration.ts` whenever a persisted field is added, or returning players load a save missing it. A slice interface is **not** auto-merged into `GameState`: every new field and action must also be declared in `src/store/types.ts` — **and in `partialize` and `SAVE_KEYS`**, which are two further lists that nothing checks for you (see "Three persistence lists")
9. **Contracts are a generated board, not a catalogue** — every requirement is a
   DELTA from the moment you sign, and targets/rewards are derived from the
   player's own income rate. The previous fixed catalogue asked for absolute
   stats, so a contract you already satisfied paid out on the next tick. Don't
   reintroduce an absolute requirement; see the Contracts section in
   `IMPLEMENTATION.md`.

---

## Army & Warfare (Loop 5)

A conflict loop layered on the economy. Lives in its own tab (level-gated at XP
level 15, `TAB_UNLOCK_LEVEL` in `TabBar3D.tsx`) with five inner tabs: Barracks ·
War Room · Espionage · Hospital · Reports.

**`src/data/combat.ts` is pure and store-free** — no zustand, no `Date.now()`,
RNG injected. That's what makes it unit-testable (`combat.test.ts`, 39 cases) and
what will let Phase-2 server-authoritative PvP run the identical function inside
a Supabase edge function. Keep it that way.

**Four combat classes in a counter ring** (`COUNTER_MATRIX` in `troops.ts` — data,
not branching logic): Sharpshooters beat Enforcers and Wardens · Raiders beat
Sharpshooters · Wardens beat Enforcers and Raiders · Enforcers beat Raiders.
**Operatives (spies) are deliberately excluded** — they never appear in an
`ArmyComposition` and can only ever be killed by other spies.

Battles resolve in three phases so all five stats matter: a **volley** (range > 0
fires first, in descending range order), then up to 3 **melee** rounds (descending
speed, which also grants evasion), with damage mitigated by defense.

**The defender's edge is an explicit stat** (`DEFENDER_HOME_DEFENSE = 1.20`), not
an ordering artifact. Activation order alone gives none: within a speed tier the
defender acts first, but the stack that kills you is never the one you're racing
(raider→ranged→infantry→raider is a cycle, not a mirror pair). Measured over 200
seeded mirror matches, defender-first ordering produced an exact 50/50 split; the
1.20 bonus produces ~77% defender wins.

**Supplies 📦 come from properties + fleet** (`suppliesPerSec()` in `derived.ts`),
never from a standalone building — the army is fed by the empire, so Loops 1 and 4
gate it. Run out and troops desert at 2%/min.

**`legalVaultBalance` is never lootable.** On-hand cash (25%) and dirtyMoney (40%)
are; the vault is immune, full stop. That's the whole reason the vault has a second
purpose now — don't add a code path that touches it during a raid.

**Ghost PvP:** rivals off the leaderboard get an army derived *deterministically*
from their public row (`deriveGhostArmy`), so it can't be re-rolled by re-fetching.
**Their save is never read or written** — the War Room says so on screen, and it
must keep saying so. Real reciprocal PvP is a separate, unbuilt phase.

**Structure — a 4-section hub**, mirroring EmpireScreen (landing cards →
drill-down), not a flat tab row:

| Section | Contains |
|---|---|
| Barracks | Train Troops · Upgrade Barracks |
| Field Hospital | Treat Wounded · Upgrade Hospital |
| War Room | Targets · Espionage · Reports |
| Military Research | Combat / Logistics / Medical branches |

**Two kinds of progression, deliberately different:**

- **Facilities** (`facilities.ts`) — barracks and hospital levels. Money only,
  applied instantly. They set the HARD limits: troop capacity, concurrent training
  queues, base training/recovery speed, supply stockpile, and **which troop classes
  are recruitable at all** (`unlockLevelFor`). A level is a 1-based index into
  `BARRACKS_LEVELS` / `HOSPITAL_LEVELS`.
- **Military research** (`militaryResearch.ts`) — money **and real time**, one
  project at a time (`activeMilitaryResearch`), no level cap. Both cost and
  duration grow per level (duration capped at `MAX_RESEARCH_SEC`). These are soft
  multipliers stacked on top of the facility limits: the five combat stats plus
  training speed/capacity and revive speed/capacity. Survives prestige, like
  `completedResearch`.

### The Barracks training queue is ROWS, not bays

It was a horizontal strip of fixed-width `QueueSlot`s padded out with
`LockedBay` placeholders — so the section's height was a function of the
BARRACKS LEVEL rather than of what is actually training, and an empty barracks
drew a row of grey boxes announcing capacity nobody asked about. At 360dp each
occupied slot had roughly a third of the width it needed for a class name, a
count and a countdown, so all three ellipsised at once.

It is one `<Panel flush>` of `QueueRow`s now — a portrait, the class, the count,
the time left and a `QueueProgress` bar per row, at full width — with a single
`QueueCapacity` line underneath stating how many queues are in use out of how
many exist. Capacity is a FACT to state once, not a shape to draw N times.

Troop unlocks live on the BARRACKS, not in HQ's `RESEARCH_CATALOG` — it keeps the
whole gate inside the Army tab instead of splitting it across two screens.

`__GAME_STORE__` on `globalThis` is a `__DEV__`-only store handle for driving the
app from a debugger or a browser session. Stripped from release builds.

---

## Alternative Asset Vaults & Luxury Collectibles (Trophy Room)

Prestige status symbols that anchor late-game wealth into inflation-proof tangible assets. Lives in `CollectiblesScreen.tsx` with data in `src/data/collectibles.ts` and state in `src/store/slices/collectiblesSlice.ts`.

- **Trophy Assets:** 1962 Ferrari 250 GTO, Renaissance Masterpiece, Superyacht *Apex Leviathan*, Sovereign Pacific Atoll, and Mega-Mansions.
- **Hourly Upkeep Sinks:** Every collectible burns recurring maintenance formatted as `$/hr`, providing late-game cash sinks.
- **Empire Clout Points:** Trophy ownership confers Clout points. Reaching Clout tiers unlocks permanent empire-wide perks:
  - **PAC Donation Discount:** Up to **-25% discount** on political lobbying donations.
  - **Takeover Discount:** Requires up to **-10% fewer shares** to trigger a 51% controlling majority corporate takeover.
- **Private VIP Auctions:** Timed high-stakes auctions with escalating NPC bidding wars.

---

### Political PAC, Lobbying & Government Influence (Loop 6)

Lobbying and political influence system layered on the legal and corporate hierarchy. Lives in `PoliticsTab.tsx` (HQ Screen) with data in `src/data/politics.ts` and slice in `src/store/slices/politicsSlice.ts`.

- **Political Capital & Upkeep:** Capital generates slowly (base 150 per 30s) and acts as the fuel for regulatory waivers. If Capital zeroes out, active waivers suspend automatically.
- **Rival Blocs (Factions):** Governors and Senators split into **Reform** and **Establishment** blocs. Players must ally with one to access exclusive perks. Switching sides incurs a Capital penalty (-500) and suspends opposing waivers.
- **Exposure Meter:** Activating highly suspicious combinations (e.g., SEC Shield + Audit Exemption simultaneously) fills the Exposure meter over time. If Exposure hits 100, a Scandal exposé fires, suspending all waivers and spiking Heat.
- **Regulatory Waivers (Toggles):**
  - **SEC Shield (Establishment):** Protects from market manipulation audits (50 Capital/hr upkeep).
  - **Audit Exemption (Establishment):** Bypasses standard financial reviews (75 Capital/hr upkeep).
  - **Green Tech Subsidy (Reform):** Lowers energy maintenance costs (40 Capital/hr upkeep).
  - **Labor Regulation Waiver (Neutral):** Reduces wage overhead (20 Capital/hr upkeep).
- **Officials Hierarchy:**
  - **State Governors:** Commercial zoning, municipal government contracts, local tax cuts.
  - **Federal Senators:** National corporate tax brackets, interstate commerce, deregulation.
  - **Regulatory Agencies:** SEC, FTC, and IRS audit divisions.

---

## Offshore Banking & Sovereign Tax Havens

Asset protection and wealth sheltering system. Lives in `OffshoreTab.tsx` (Finance Screen) with data in `src/data/offshoreHavens.ts` and slice in `src/store/slices/offshoreSlice.ts`.

- **Jurisdictions:** Zurich (Switzerland), Cayman Islands, Monaco, Panama.
- **Anti-Seizure Vault Sheltering:** Money held in Offshore Havens is **100% immune** to domestic IRS debt garnishment, lawsuit liens, and Nemesis raids.
- **Transfer Limits & Wire Fees:** Tiered fees and cooldowns prevent instantaneous liquidity exploits.

---

## Corporate Boardrooms, Hostile Takeovers & Dividends (Loop 3)

Transforms stock trading into corporate warfare and board control. Lives in `BoardroomModal.tsx` with data in `src/data/boardrooms.ts` and slice in `src/store/slices/boardroomSlice.ts`.

- **Voting Equity Float:** Exact equity calculation: `(held / totalShares) * 100`.
- **51% Hostile Takeover:** Once a player holds 51% of voting shares (discounted by Clout Perks), they can execute a takeover to claim **Chairman of the Board**.
- **Chairman Corporate Perks:** Empire-wide industrial and financial bonuses (e.g., Tech R&D discounts, energy cost reductions).
- **Dividend Policy Mandates:**
  - **Aggressive Growth:** 0.50%/hr dividend; max stock capital appreciation.
  - **Balanced Income:** 1.20%/hr steady cash dividend yield.
  - **Cash Extraction Bleed:** 2.50%/hr maximum liquidation yield.
- **Hourly Dividend Collection:** Dividends accrue passively every hour and are claimable with one tap.

---

## Contracts 2.0: High-Stakes Syndicate Directives

Dynamic, risk-laden corporate and syndicate directives. Data in `src/data/contracts.ts` and slice in `src/store/slices/mergersContractsSlice.ts`.

- **Four Special Clauses:**
  - ⚡ **Speed Rush Clause:** Complete the contract in the first 50% of duration for **+50% Cash Express Bounty** and **+10 Faction Rep** (with live express countdown timer).
  - 🔒 **Collateral Bond Clause:** Upfront refundable escrow deposit with **+35% escrow yield** on fulfillment.
  - 💎 **High Stakes Clause:** Doubled targets with **2× Reputation Gains** and strict failure penalties.
  - 🕶️ **Syndicate Shadow Clause:** High cash bounties that apply **+10 Heat** immediately upon signing.
- **Contract Briefing Modal:** Interactive dossier showing lore, faction alignment, risk clause badges, and compensation breakdown.
- **Batch Claiming:** Single-tap **"Claim Completed Contracts (N)"** button.

---

## Strategic Goals 2.0 & Corporate Chapter Roadmap

Multi-sector roadmap progression. Data in `src/data/goals.ts`, slice in `src/store/slices/dailyGoalsSlice.ts`, rendered in `PortfolioScreen.tsx` (GoalsTab) and `CommandTab.tsx` (HQ Screen).

- **Corporate Chapters I–IV:**
  - **Chapter I: Bootstrap Syndicate** (6 Goals · Perk: -5% fleet maintenance).
  - **Chapter II: Sector Conglomerate** (14 Goals · Perk: +1 Active Contract Slot).
  - **Chapter III: Syndicate Titan** (22 Goals · Perk: -5% property maintenance).
  - **Chapter IV: Global Apex** (30 Goals · Perk: +15% contract payouts).
- **Sector Filtering:** Filter active goals across `All`, `Empire`, `Markets`, `Contracts`, `Transport`, `Army`, `Crime`, `Banking`, and `Legacy`.
- **Batch Claiming:** Single-tap **"Claim All Ready (N)"** via `claimAllGoals()` action.
- **HQ Operations Integration:** Tracks current chapter roadmap and active executive mandates on the Command Tab.

---

## Standardized Per-Hour ($/hr) Maintenance System

Standardized every operational expense across the game to **`$/hr`** (per hour):

- **Real Estate Maintenance:** Scaled by tier and upgrade count, displayed on cards, modals, and ledger as `-$X,XXX/hr`.
- **Fleet Maintenance:** Operating rates categorized by vehicle class (Road: 10%, Rail: 12%, Sea: 15%, Air: 18% base cost/hr).
- **Store Selector:** `totalHourlyMaintenance()` combines real estate (`perSec * 3600`) and fleet maintenance (`fleetHourlyMaintenance()`).

---

## Mega-Projects & Industrial Manufacturing

- **Mega-Projects (`megaProjects.ts`):** Capital construction feats (Orbital Space Tether, Commercial Fusion Complex, Trans-Continental Hyperloop, Deep Sea Abyssal Mining Rig).
- **Industrial Supply Chains (`industry.ts`):** Raw materials extraction (ore, petroleum) $\rightarrow$ Refineries $\rightarrow$ High-tech components, tied to fleet cargo capacity and export contracts.

---

## Macroeconomic 5-Stage Business Cycles

Dynamic economic climate (`src/data/research.ts`):
1. **Expansion (Growth)**: Strong property yields, steady stock appreciation.
2. **Peak**: Maximum stock valuations, elevated loan interest.
3. **Contraction (Slowdown)**: Compressing margins, short-selling opportunities.
4. **Trough (Recession)**: Asset foreclosures, distress debt acquisition.
5. **Recovery**: Rapid rebound in transportation and technology investments.

---

## React Rules of Hooks & Modal Guidelines

⚠️ **Never declare React hooks after conditional returns.**
In modal components (e.g. `BoardroomModal.tsx`), all `useGameStore`, `useToast`, and other hooks must be called **unconditionally at the top of the component**, before any `if (!id) return null;` statements. Conditionally executing hooks between renders causes React error `[Error: Rendered more hooks than during the previous render]`. Mount modals conditionally in the parent JSX (`{id && <Modal id={id} />}`) or ensure all internal hooks run unconditionally.

