# 👑 Business Empire — New Features & Systems Changelog

A comprehensive technical and game-design reference detailing all major expansions, newly introduced gameplay systems, balancing overhauls, and architectural upgrades recently implemented into **Business Empire**.

---

## 📑 Table of Contents
1. [🏆 Alternative Asset Vaults & Luxury Collectibles (Trophy Room)](#1--alternative-asset-vaults--luxury-collectibles-trophy-room)
2. [🏛️ Political PAC, Lobbying & Government Influence](#2-️-political-pac-lobbying--government-influence)
3. [🏖️ Offshore Banking & Sovereign Tax Havens](#3-️-offshore-banking--sovereign-tax-havens)
4. [📈 New Stock Market: Boardrooms, Hostile Takeovers & Dividends](#4--new-stock-market-boardrooms-hostile-takeovers--dividends)
5. [📜 Contracts 2.0: High-Stakes Syndicate Directives](#5--contracts-20-high-stakes-syndicate-directives)
6. [🎯 Strategic Goals 2.0 & Corporate Chapter Roadmap](#6--strategic-goals-20--corporate-chapter-roadmap)
7. [🛠️ Standardized Per-Hour ($/hr) Maintenance System](#7-️-standardized-per-hour-hr-maintenance-system)
8. [🏗️ Mega-Projects & Sovereign Infrastructure](#8-️-mega-projects--sovereign-infrastructure)
9. [🏭 Industrial Supply Chain & Manufacturing](#9--industrial-supply-chain--manufacturing)
10. [🔄 Macroeconomic Business Cycles & Season Enhancements](#10--macroeconomic-business-cycles--season-enhancements)
11. [🛡️ Architectural Stability & Bug Fixes](#11-️-architectural-stability--bug-fixes)

---

## 1. 🏆 Alternative Asset Vaults & Luxury Collectibles (Trophy Room)

### The Concept
Late-game billionaires do not hold hundreds of millions in liquid checking accounts. They anchor capital into rare, tangible, inflation-proof alternative trophy assets that demand upkeep while conferring massive clout, status, and empire-wide leverage.

### Key Mechanics
* **Curated Luxury Lots**:
  * **1962 Ferrari 250 GTO** (Vintage Automobile)
  * **Renaissance Masterpiece** (Fine Art)
  * **Superyacht 'Apex Leviathan'** (Maritime Luxury)
  * **Sovereign Pacific Atoll** (Private Sovereign Territory)
  * **Mega-Mansions, Hypercar Fleet & Private Jets**
* **Hourly Upkeep & Security Sinks**:
  * Collectibles require private security details, climate-controlled vault storage, and drydock marine servicing.
  * Every collectible incurs a realistic maintenance fee formatted and deducted as **`$/hr`**.
* **Empire Clout & Synergy Perks**:
  * Owning trophy assets grants **Empire Clout Points**.
  * Reaching Clout tiers unlocks permanent discounts across the game:
    * **PAC Donation Discount**: Up to **-25% discount** on political lobbying donations.
    * **Corporate Takeover Discount**: Requires up to **-10% fewer shares** to trigger a 51% controlling majority takeover.
* **Private VIP Auctions**:
  * Timed, high-stakes auction events with escalating NPC bids where players compete for one-of-a-kind trophy lots.

### Source Files
* Data: [collectibles.ts](file:///f:/Projects/BusinessEmpire/src/data/collectibles.ts)
* Store Slice: [collectiblesSlice.ts](file:///f:/Projects/BusinessEmpire/src/store/slices/collectiblesSlice.ts)
* Screen: [CollectiblesScreen.tsx](file:///f:/Projects/BusinessEmpire/src/screens/CollectiblesScreen.tsx)

---

## 2. 🏛️ Political PAC, Lobbying & Government Influence

### The Concept
True corporate titans don't just obey regulatory laws — they influence them. Players establish Political Action Committees (PACs), donate to politicians, lobby key regulatory agencies, and bend the law in favor of their conglomerate.

### Key Mechanics
* **Political Roster**:
  * **State Governors**: Local municipal contracts, commercial zoning permits, and local business tax relief.
  * **Federal Senators**: National corporate tax brackets, congressional trade agreements, interstate commerce deregulation.
  * **Regulatory Agencies**: SEC enforcement oversight, FTC antitrust scrutiny, and IRS audit divisions.
* **Strategic Lobbying Mandates & Regulatory Waivers**:
  * **SEC Shield**: Complete immunity from insider trading heat and investigations when acting on stock market whisper tips.
  * **Corporate Tax Reduction**: Lowers the base corporate tax rate bracket by up to **-10%**, saving millions during annual tax audits.
  * **Audit Exemption**: Halts IRS investigations, audit timers, and freezes on corporate bank accounts.
  * **Law Enforcement Heat Bleed**: Accelerated heat decay rate (`+100% heat dissipation/hr`), insulating underground and illicit operations from SWAT raids.
* **PAC Coffers & Clout Scaling**:
  * PAC capital is separate from ordinary checking accounts; clout earned from Collectibles grants cost discounts when influencing high-ranking officials.

### Source Files
* Data: [politics.ts](file:///f:/Projects/BusinessEmpire/src/data/politics.ts)
* Store Slice: [politicsSlice.ts](file:///f:/Projects/BusinessEmpire/src/store/slices/politicsSlice.ts)
* Component: [PoliticsTab.tsx](file:///f:/Projects/BusinessEmpire/src/components/PoliticsTab.tsx) (HQ Screen)

---

## 3. 🏖️ Offshore Banking & Sovereign Tax Havens

### The Concept
When domestic tax rates, government audits, and rival syndicates threaten net worth, players can launder, shelter, and deposit capital into secret offshore jurisdictions.

### Key Mechanics
* **Offshore Havens**:
  * **Zurich, Switzerland**: High-security vault, zero disclosure, modest fixed interest yield.
  * **Cayman Islands**: Asset-backed trust funds with complete corporate tax sheltering.
  * **Monaco**: High-roller private banking with luxury investment privileges.
  * **Panama**: Anonymous shell company routing with expedited wire transfers.
* **Anti-Seizure Vault Sheltering**:
  * Money held in Offshore Havens is **100% immune to domestic IRS debt garnishment, lawsuit asset freezes, and nemesis raids**.
* **Offshore Wires & Transfer Limits**:
  * Transferring money between domestic checking and offshore accounts involves tiered transfer fees and wire cooldowns to maintain balanced economic trade-offs.

### Source Files
* Data: [offshoreHavens.ts](file:///f:/Projects/BusinessEmpire/src/data/offshoreHavens.ts)
* Store Slice: [offshoreSlice.ts](file:///f:/Projects/BusinessEmpire/src/store/slices/offshoreSlice.ts)
* Component: [OffshoreTab.tsx](file:///f:/Projects/BusinessEmpire/src/components/OffshoreTab.tsx) (Finance Screen)

---

## 4. 📈 New Stock Market: Boardrooms, Hostile Takeovers & Dividends

### The Concept
Transforms the stock market from simple "buy low, sell high" speculation into deep corporate warfare, hostile takeovers, controlling majorities, and custom board of directors mandates.

### Key Mechanics
* **Voting Equity Float Tracking**:
  * Every listed stock tracks total outstanding shares and the player’s exact voting equity percentage:
    $$\text{Equity \%} = \min\left(100, \frac{\text{Held Shares}}{\text{Total Shares}} \times 100\right)$$
* **Hostile Takeover (51% Controlling Majority)**:
  * When a player acquires 51% of a corporation’s outstanding float (reduced by Clout Perks), they can trigger a **Hostile Takeover** to claim **Chairman of the Board**.
* **Chairman Corporate Perks**:
  * Controlling specific corporate boards unlocks empire-wide industrial and financial perks (e.g., Tech R&D discounts, energy cost reductions, subsidized shipping).
* **Dividend Policy Mandates**:
  * As Chairman, players dictate the corporate dividend payout mandate:
    1. **Aggressive Growth**: `0.50%/hr` dividend; higher stock market capital appreciation.
    2. **Balanced Income**: `1.20%/hr` steady cash dividend yield.
    3. **Cash Extraction Bleed**: `2.50%/hr` maximum liquid cash distribution.
* **Hourly Dividend Accrual & Claiming**:
  * Dividends accrue passively every hour based on total shares owned and active board policy, claimable directly from the Boardroom interface.
* **Analyst Signals, Whispers & Short Selling**:
  * Dynamic market whisper network, short-selling mechanics with margin calls, and analyst play recommendations.

### Source Files
* Data: [boardrooms.ts](file:///f:/Projects/BusinessEmpire/src/data/boardrooms.ts), [stocks.ts](file:///f:/Projects/BusinessEmpire/src/data/stocks.ts)
* Store Slices: [boardroomSlice.ts](file:///f:/Projects/BusinessEmpire/src/store/slices/boardroomSlice.ts), [stocksSlice.ts](file:///f:/Projects/BusinessEmpire/src/store/slices/stocksSlice.ts)
* Components: [BoardroomModal.tsx](file:///f:/Projects/BusinessEmpire/src/components/BoardroomModal.tsx), [FinanceScreen.tsx](file:///f:/Projects/BusinessEmpire/src/screens/FinanceScreen.tsx)

---

## 5. 📜 Contracts 2.0: High-Stakes Syndicate Directives

### The Concept
Replaces mundane, flat contracts with dynamic, risk-laden Syndicate Directives featuring special clauses, escrow bonds, express time bonuses, and faction politics.

### Key Mechanics
* **Special Clauses**:
  * ⚡ **Speed Rush Clause**: Complete the contract in the first 50% of the duration to earn a **+50% Cash Express Bounty** and **+10 Bonus Faction Rep**. Includes a live countdown timer.
  * 🔒 **Collateral Bond Clause**: Requires an upfront refundable escrow deposit ($100K–$500K). On successful fulfillment, the bond is refunded with an extra **+35% Escrow Yield**.
  * 💎 **High Stakes Clause**: Doubled target requirements with **2× Reputation Gains** and severe reputation penalties on failure.
  * 🕶️ **Syndicate Shadow Clause**: High-paying illicit contracts that immediately add **+10 Heat** to your empire upon signing.
* **Contract Briefing Modal**:
  * Comprehensive contract dossiers showing lore background, faction origin, risk clause badges, target progress, and detailed payout summaries.
* **Batch Claiming**:
  * A prominent **"Claim Completed Contracts (N)"** button allows claiming all completed contract bounties in a single tap.
* **Faction Reputation Perks**:
  * Faction standing now provides live active percentage perks (faster Heat decay, tax reductions, accelerated military R&D, boosted transit yields).

### Source Files
* Data: [contracts.ts](file:///f:/Projects/BusinessEmpire/src/data/contracts.ts)
* Store Slice: [mergersContractsSlice.ts](file:///f:/Projects/BusinessEmpire/src/store/slices/mergersContractsSlice.ts)
* Screen: [FinanceScreen.tsx](file:///f:/Projects/BusinessEmpire/src/screens/FinanceScreen.tsx) (ContractsTab)

---

## 6. 🎯 Strategic Goals 2.0 & Corporate Chapter Roadmap

### The Concept
Elevates the goals system into a structured, narrative corporate roadmap spanning early-game bootstrapping to global syndicate dominance, with multi-sector tracking and batch actions.

### Key Mechanics
* **Corporate Chapters I–IV**:
  * **Chapter I: Bootstrap Syndicate** (Ground Floor Tycoon · 6 Goals · Perk: -5% fleet maintenance).
  * **Chapter II: Sector Conglomerate** (Cross-Market Expansion · 14 Goals · Perk: +1 Active Contract Slot).
  * **Chapter III: Syndicate Titan** (Metropolitan Sovereign · 22 Goals · Perk: -5% property maintenance).
  * **Chapter IV: Global Apex** (World Hegemon · 30 Goals · Perk: +15% contract payouts).
* **Corporate Roadmap Banners**:
  * Rendered at the top of the Goals screen and integrated into HQ's **Command Tab (Operations Board)**, highlighting active executive perks and progress toward the next chapter threshold.
* **Sector Category Filtering**:
  * Filter pills for all game domains: `ALL`, `EMPIRE`, `MARKETS`, `CONTRACTS`, `TRANSPORT`, `ARMY`, `CRIME`, `BANKING`, `LEGACY`.
  * Allows players to inspect active goals for specific subsystems rather than just property and cash.
* **Batch Claim ("Claim All Ready (N)")**:
  * Instantly claims all fulfilled goals in a single transaction, showing a consolidated cash and XP toast notification.

### Source Files
* Data: [goals.ts](file:///f:/Projects/BusinessEmpire/src/data/goals.ts)
* Store Slice: [dailyGoalsSlice.ts](file:///f:/Projects/BusinessEmpire/src/store/slices/dailyGoalsSlice.ts)
* Screens & Components: [PortfolioScreen.tsx](file:///f:/Projects/BusinessEmpire/src/screens/PortfolioScreen.tsx), [CommandTab.tsx](file:///f:/Projects/BusinessEmpire/src/components/CommandTab.tsx)

---

## 7. 🛠️ Standardized Per-Hour ($/hr) Maintenance System

### The Concept
Eliminates confusion across real estate, transportation, and ledger systems by standardizing every operational and maintenance expense into a transparent **Per Hour (`$/hr`)** metric.

### Key Mechanics
* **Properties Maintenance**:
  * Scaled by property tier and upgrade level, explicitly formatted on cards, detail modals, and ledger as `-$X,XXX/hr`.
* **Fleet Maintenance**:
  * Operating rates categorized by vehicle type:
    * **Road Fleet**: 10% base cost/hr
    * **Rail Fleet**: 12% base cost/hr
    * **Sea Fleet**: 15% base cost/hr
    * **Air Fleet**: 18% base cost/hr
* **Unified Accounting**:
  * `totalHourlyMaintenance()` store selector combines property maintenance (`perSec * 3600`) with fleet maintenance (`fleetHourlyMaintenance()`).
  * Real-time `/hr` maintenance metric displayed in Dashboard KPI grid and Portfolio Financial Ledger.

### Source Files
* Data: [properties.ts](file:///f:/Projects/BusinessEmpire/src/data/properties.ts), [transportation.ts](file:///f:/Projects/BusinessEmpire/src/data/transportation.ts), [ledger.ts](file:///f:/Projects/BusinessEmpire/src/data/ledger.ts)
* Store Slice: [metaSlice.ts](file:///f:/Projects/BusinessEmpire/src/store/slices/metaSlice.ts)
* Screens: [DashboardScreen.tsx](file:///f:/Projects/BusinessEmpire/src/screens/DashboardScreen.tsx), [PropertiesScreen.tsx](file:///f:/Projects/BusinessEmpire/src/screens/PropertiesScreen.tsx), [TransportationScreen.tsx](file:///f:/Projects/BusinessEmpire/src/screens/TransportationScreen.tsx), [PropertyDetailModal.tsx](file:///f:/Projects/BusinessEmpire/src/components/PropertyDetailModal.tsx)

---

## 8. 🏗️ Mega-Projects & Sovereign Infrastructure

### The Concept
Enormous, multi-stage capital sinks that give multi-billionaires monumental engineering feats to construct over time.

### Key Mechanics
* **Projects**:
  * **Orbital Space Tether**: Global logistics speed, satellite communications, tech bonuses.
  * **Commercial Fusion Complex**: Empire-wide energy subsidization, industrial yield boosts.
  * **Trans-Continental Hyperloop**: Massive transit passenger and cargo revenue multipliers.
  * **Deep Sea Abyssal Mining Rig**: Rare mineral generation.
* **Multi-Stage Construction**:
  * Each mega-project requires progressive capital injections, raw industrial materials, and political clearance permits.

### Source Files
* Data: [megaProjects.ts](file:///f:/Projects/BusinessEmpire/src/data/megaProjects.ts)
* Store Slice: [megaProjectsSlice.ts](file:///f:/Projects/BusinessEmpire/src/store/slices/megaProjectsSlice.ts)
* Screen: [MegaProjectsScreen.tsx](file:///f:/Projects/BusinessEmpire/src/screens/MegaProjectsScreen.tsx)

---

## 9. 🏭 Industrial Supply Chain & Manufacturing

### The Concept
Connects raw resource extraction to manufacturing refineries and finished commercial goods, integrating with Logistics and Transportation fleets.

### Key Mechanics
* **Resource Chains**:
  * Raw Ore & Petroleum $\rightarrow$ Refined Alloys & Polymers $\rightarrow$ High-Tech Components.
* **Logistics Bottlenecks**:
  * Transportation fleets must have sufficient cargo capacity to move manufactured goods to market.
* **Industrial Multipliers**:
  * Supplies feed directly into Sub-Businesses, Mega-Projects, and high-value export contracts.

### Source Files
* Data: [industry.ts](file:///f:/Projects/BusinessEmpire/src/data/industry.ts)
* Store Slice: [industrySlice.ts](file:///f:/Projects/BusinessEmpire/src/store/slices/industrySlice.ts)
* Screen: [IndustryScreen.tsx](file:///f:/Projects/BusinessEmpire/src/screens/IndustryScreen.tsx)

---

## 10. 🔄 Macroeconomic Business Cycles & Season Enhancements

### The Concept
An evolving economic climate that fluctuates through 5 distinct macroeconomic phases, forcing players to adapt their investment strategies.

### Key Mechanics
* **5 Economic Phases**:
  1. **Expansion (Growth)**: High consumer spending, strong property yields, steady stock appreciation.
  2. **Peak**: Maximum stock valuations, increased merger activity, elevated loan rates.
  3. **Contraction (Slowdown)**: Margins compress, short-selling opportunities increase.
  4. **Trough (Recession)**: Asset foreclosures surge, cheap properties and distress debt available.
  5. **Recovery**: Rapid rebound in transportation routes and tech investments.
* **Economic Forecast & Directional Glyphs**:
  * Clear UI representation with directional vectors and short names (`Growth`, `Peak`, `Slowdown`, `Recession`, `Recovery`).
* **Non-Inflationary Season Mutators**:
  * Division leaderboards and season mutators designed around risk-reward operational trade-offs rather than infinite exponential money printing.

### Source Files
* Data: [research.ts](file:///f:/Projects/BusinessEmpire/src/data/research.ts), [season.ts](file:///f:/Projects/BusinessEmpire/src/data/season.ts)
* Components: [HQScreen.tsx](file:///f:/Projects/BusinessEmpire/src/screens/HQScreen.tsx), [SeasonCard.tsx](file:///f:/Projects/BusinessEmpire/src/components/SeasonCard.tsx)

---

## 11. 🛡️ Architectural Stability & Bug Fixes

### 1. BoardroomModal Rules of Hooks Resolution
* **Issue**: React crashed with `Error: Rendered more hooks than during the previous render` whenever opening the Corporate Boardroom modal from the Stock Market.
* **Root Cause**: `const getCloutPerks = useGameStore(s => s.getCloutPerks);` was called conditionally after early `if (!stockId) return null;` and `if (!def) return null;` statements, violating React's Rules of Hooks.
* **Fix**: Moved all store selectors to the unconditional top of `BoardroomModal.tsx` and guarded the modal mount in `FinanceScreen.tsx` (`{boardroomStockId && <BoardroomModal ... />}`).

### 2. TypeScript Compilation & Clean Typing
* Standardized maintenance rate parameters `getMaintenanceRate(tier, count)` across `PropertyDetailModal.tsx`.
* Corrected store selectors and state types in `metaSlice.ts`, `dailyGoalsSlice.ts`, and `types.ts`.
* Verified with clean `npx tsc --noEmit` exit code 0.

### 3. Anti-Inflation Economy Guardrails
* All rewards tuned to flat bounties, operating discounts (-5% maint), or capacity increases (+1 contract slot) rather than compounding passive multipliers, preserving long-term game balance.

---

## 12. Fun & Depth Pass (Proposed v2 Additions)

### The one rule this whole pass follows

Sections 1-11 already fought inflation hard - `MAX_SKIM`, the tax garnish, the
contraband spread, the merge-cost curve, the CEO-event ceilings, the coin
`access | cosmetic` type. All of that guards against numbers getting too
**big**. It doesn't touch the other half of "money printer": a system can be
perfectly balanced and still be boring if pressing it never asks the player to
choose anything. Buying an offshore vault, hitting 51% on a stock, or clicking
every PAC waiver the moment you can afford it are all *safe, correct, and
empty* - there's no version of the story where the player did it differently.

**The test for every entry below:** *could a player explain, a week later, one
specific decision they made here and what it cost them?* If every player ends
up in the same end-state regardless of what they pick, it doesn't ship.

**The house rule this pass inherits, not breaks:** any new downside is
**capped, recoverable, and shown before it happens** - same shape as
`MAX_SKIM`, `OVERDUE_PENALTY`, and the contraband spread. This pass adds
*tension*, never a run-ending punishment. A player should feel a decision
cost them something, never that the game ambushed them.

---

### 12.1 🏛️ Political Capital & Exposure (Politics rework)

#### The problem
Lobbying today is a vending machine: pay PAC cash once, receive a permanent
discount or immunity, and there's never a reason *not* to buy every waiver the
moment you can afford it. It's the least game-shaped system in the app -
pure checklist.

#### Key mechanics (proposed)
- New resource **Political Capital**, earned slowly from PAC donations same as
  now - but every *active* waiver now costs ongoing Capital **upkeep**, not
  just a one-time purchase. Running all four waivers at once stacks upkeep, so
  a player has to decide which two or three they actually want live rather
  than eventually owning the whole shelf.
- **Exposure meter (0-100).** Rises while SEC Shield and Audit Exemption - the
  two "hide from the law" waivers - are active at the same time; decays when
  either is off. At Exposure ≥ 80 a **Scandal Exposé** can fire: a rival PAC
  leaks the story, every active waiver is suspended for a fixed real-time
  cooldown (proposed: 2 hours), and Heat ticks up once. Fully telegraphed -
  the meter and an ETA to the danger zone sit on-screen the whole time, never
  a surprise.
- **Two rival blocs.** Governors and Senators split into a Reform bloc and an
  Establishment bloc. A player allies with one; the other bloc's perks are
  unreachable while allied, and switching sides costs a real cooldown plus a
  one-time Capital penalty. "Buy every discount eventually" becomes "which
  four perks do I actually want, and what does that make me."

#### Guardrail
Exposure's cost is a *suspension* - time-boxed and fully recoverable - never a
subtraction from `money` or `netWorth`. It can delay a plan. It can't end one.

#### UI
- Politics tab gets an Exposure bar (green → amber → red) above the waiver
  toggles, always visible, with a live countdown once a Scandal fires.
- Each waiver toggle prints its Capital/hr upkeep right beside the discount it
  grants - the trade-off lives on the button, not in a tooltip.

#### Suggested source files
`data/politics.ts` (`politicalCapital`, `PAC_FACTIONS`, `exposureDecay`),
`store/slices/politicsSlice.ts` (the Exposure tick), `components/PoliticsTab.tsx`

---

### 12.2 🏖️ Offshore Havens: Treaties & Diversification

#### The problem
Offshore money today is just *safer* money - 100% immune, no drawback beyond
a transfer fee. There's no reason to ever move it, split it across havens, or
think about it again once it's parked.

#### Key mechanics (proposed)
- Each haven now runs a **Transparency Treaty clock** - a long, haven-specific
  countdown (weeks of real time) after which that haven't immunity halves for
  a fixed window before resetting. Staggered per haven, so a diversified
  player never loses full protection at once and a single-haven player has an
  exposed stretch every cycle. Shown as a countdown on the haven card from the
  moment it's unlocked - no ambush.
- **Repatriation window**: occasionally (tied to the existing Economic Phase
  cycle - during *Recovery*) domestic tax rates dip and moving money home is
  briefly cheaper than usual. Rewards a player who's paying attention to the
  macro cycle instead of treating offshore as "set and forget."
- Diversifying across 2+ havens gets a small, capped **Discretion bonus**
  (proposed: -15% wire fee) - not a power bump, just removing friction from
  the behavior the treaty clock is trying to encourage.

#### Guardrail
A treaty lapse **halves** immunity for a bounded window; it never seizes
principal outright and never scales with empire size beyond that fixed
fraction - same shape as the garnish multiplier.

#### UI
- Each haven card gets a small ring-countdown for its treaty clock, visible at
  a glance without opening the tab.
- The Repatriation window gets the same banner treatment `MarketEventBanner`
  already uses, so it reads as a *moment* rather than a permanent status.

#### Suggested source files
`data/offshoreHavens.ts` (`treatyClock`, `REPATRIATION_PHASE_BONUS`),
`store/slices/offshoreSlice.ts`, `components/OffshoreTab.tsx`

---

### 12.3 📈 Boardroom Activism: Proxy Fights & Investor Patience

#### The problem
Once a player crosses 51%, Chairman is permanent and picking a dividend policy
is a one-time dropdown. `Cash Extraction Bleed` at 2.5%/hr has no reason not
to be the default choice forever - it's strictly the biggest number.

#### Key mechanics (proposed)
- New **Investor Patience** meter per boardroom you chair, drained by running
  `Cash Extraction Bleed` and refilled slowly by `Aggressive Growth` or
  `Balanced Income`. At zero Patience, an **Activist Investor** event can
  fire: a rival buyer makes a real bid for a slice of your float. Ignore it
  and your equity % erodes toward 51% over a fixed window (never below it
  outright); fight it off by buying back shares at market price, or negotiate
  by switching off Bleed for a cooldown.
- This makes `Cash Extraction Bleed` a genuine short-term-vs-long-term call -
  strip the company for fast cash and risk having to re-fight for control, or
  run it patiently and never have to.

#### Guardrail
An Activist event can push equity back toward - never below - the 51%
threshold, and only on a slow, visible timer. A player who's paying attention
can always out-buy it; it's a pressure gauge, not a coin flip that can take
the chair away in one tick.

#### UI
- The Boardroom modal gets a Patience bar next to the dividend selector, with
  the dividend policy's effect on it printed inline ("Bleed: -Patience/hr").
- An Activist bid renders as a real card with the bidder's name and ask, not a
  silent stat change - the same "name the source" treatment the Ledger already
  applies to drains.

#### Suggested source files
`data/boardrooms.ts` (`investorPatience`, `ActivistBid`),
`store/slices/boardroomSlice.ts`, `components/BoardroomModal.tsx`

---

### 12.4 📜 Contracts: Faction Rivalry & the Sabotage Window

#### The problem
Contracts 2.0 already has faction flavor and clause variety, but nothing stops
a player from taking every faction's work indiscriminately - there's flavor
text but no actual choice about *whose* syndicate you're building a name with.

#### Key mechanics (proposed)
- Factions come in **rival pairs** (already implied by the lore dossiers).
  Fulfilling one faction's contract now quietly lowers standing with its
  named rival - small, capped, and shown on the briefing modal before
  accepting, not after. Over time this nudges a player toward a lane rather
  than grabbing every bounty on the board.
- **Sabotage window**: a Speed Rush contract left sitting past its own
  50%-completion mark can be "poached" - a rival syndicate finishes it first
  and the board removes it, refreshing with a new offer. This is the fix for
  batch-claiming turning contracts into a queue you never actually think
  about: sitting on a juicy contract now has a cost.

#### Guardrail
Rep loss from the rival-faction penalty is capped per contract and only ever
touches the *rival's* track, never the one you're actively building - you can
freely ignore a faction forever without your chosen faction's rep decaying.

#### UI
- The contract briefing modal gets a one-line "this will cost you standing
  with [Rival Faction]" note under the payout summary.
- A Speed Rush contract past its own halfway point gets a visible "at risk of
  being poached" tag, not just a countdown.

#### Suggested source files
`data/contracts.ts` (`FACTION_RIVALS`, `poachedAt`),
`store/slices/mergersContractsSlice.ts`

---

### 12.5 🏗️ Mega-Projects: Public Approval

#### The problem
Mega-Projects are pure capital sinks with monotonic empire-wide buffs - an
island system that never talks to Politics, Crime, or the Ledger. Bigger
project, bigger number, no story.

#### Key mechanics (proposed)
- Each Mega-Project under construction accrues **local opposition**, scaled to
  its own size, that can trigger a one-time **Protest** event partway through
  a build stage. The player picks how to clear it:
  - spend cash on a PR campaign (ties into nothing else, cleanest option),
  - spend Political Capital via the PAC (ties Section 12.1 into Mega-Projects),
  - or "push through" for free at the cost of Heat (ties Crime into
    Mega-Projects).
- This is the connective tissue the game currently lacks between its legit,
  political, and criminal tracks - a single event with three systems offering
  three different answers to the same problem.

#### Guardrail
A Protest only ever delays construction by a fixed, visible amount if ignored
- it never destroys progress already made. Same shape as `haulShortfall` in
  the War Room: a rule the planner tells you about, not a trap it springs.

#### UI
- The construction progress bar gets a pause-and-flag state when a Protest
  fires, with the three resolution options laid out as equal-weight buttons -
  no single "obviously correct" answer, which is what makes it a decision.

#### Suggested source files
`data/megaProjects.ts` (`PROJECT_OPPOSITION`, `Protest`),
`store/slices/megaProjectsSlice.ts`, `screens/MegaProjectsScreen.tsx`

---

### 12.6 🧑💼 NEW: The C-Suite — Named Executives

#### The concept
`advisors.ts` already exists as a flat discount shop. Replace/extend it with a
small roster (4-6 slots) of **named executives**, each with a portrait in the
same cameo style `HeroPortrait` and `TroopPortrait` already establish, a
specialty (Finance, Legal, Operations, PR), and a personality that occasionally
disagrees with the player or with each other.

#### Key mechanics (proposed)
- Hiring an executive costs a real, escalating salary (as `advisors.ts`
  already models) - nothing new there. What's new: each executive has a
  **loyalty** stat that drifts based on whether their specialty's advice gets
  followed. A Finance exec whose recommendations get ignored repeatedly can
  quit (never fire the player, never sabotage - just leave, freeing the slot).
  A rival empire can occasionally try to poach a disloyal exec, surfaced as a
  Notification, not a silent loss.
- Two executives with clashing specialties occasionally generate a
  **boardroom disagreement** - a short two-option prompt (e.g. Legal says
  slow down on offshore transfers this week, Finance says push through) with
  a small, capped, temporary effect either way. This is flavor-forward
  content reused across systems already in the game (offshore, boardroom,
  legal) rather than a new grind loop.

#### Guardrail
No executive effect is a permanent stacking multiplier - loyalty swings a
small temporary modifier, capped the same way `weightFor` bounds the
Analyst's affinity score (12.1's `[0.80, 1.25]`-style clamp). Losing an
executive costs a re-hire, never progress.

#### UI
- A small roster grid on HQ, portraits in the Heroes/Troop cameo style, each
  with a loyalty ring instead of a health bar.
- Disagreement prompts render as a two-line dialog card, not a modal that
  blocks other actions.

#### Suggested source files
`data/executives.ts` (new - mirrors `heroRoster.ts`'s pure/store-free shape),
`store/slices/executiveSlice.ts`, `ui3d/ExecutivePortrait.tsx` (reuses the
`HeroPortrait` cameo pattern), `components/ExecutiveBoardCard.tsx`

---

### 12.7 🎭 NEW: Rival Empires Get Personalities

#### The concept
`rivals.ts` is currently a pure leaderboard race - seven names growing on
their own clock, with no interaction until Ghost PvP in the War Room. Give the
top rivals light, recurring personality without turning them into a second
Nemesis system (Vale already owns "an opponent who takes from you" - these
should stay social/competitive, not predatory).

#### Key mechanics (proposed)
- Each of the seven named rivals gets a fixed personality trait (Aggressive,
  Cautious, Opportunist, …) that colors how they show up elsewhere the game
  already has hooks for:
  - an Aggressive rival is more likely to be the one who poaches a sitting
    contract (12.4) or a disloyal executive (12.6);
  - an Opportunist rival occasionally proposes a **temporary non-aggression
    pact** against Vale - accept it and both of you get a small, capped
    reduction to Vale's skim for a fixed window; decline and nothing changes.
- This is deliberately cheap to build: no new numeric system, just routing
  existing events (poaching, executive loss, a Vale-adjacent buff) through a
  named face instead of an anonymous roll, so the leaderboard race stops
  reading as "seven numbers" and starts reading as "six people I know something
  about."

#### Guardrail
The non-aggression pact is a capped, temporary debuff-reduction, never a
buff to income - it touches the Nemesis skim ceiling the same way `MAX_SKIM`
already caps it, so it can't be chained into a new money-printer.

#### UI
- Rival cards on the Leaderboard/Portfolio Rivals tab get a one-line
  personality trait and, when relevant, the specific thing that rival most
  recently did (poached a contract, proposed a pact) - turning a static
  ranking into a small ambient story feed.

#### Suggested source files
`data/rivals.ts` (add `personality`, `RIVAL_TRAITS`), light hooks from
`mergersContractsSlice.ts` and `nemesisSlice.ts` - no new store slice needed.

---

### 12.8 🗞️ UI: "Today's Briefing" — one curated card instead of eleven systems

#### The problem
Between Notifications, Goals, the Analyst, Contracts, the Ledger, and the
Command board, a returning player has six different places telling them what
to do next, each built and reasoned about in isolation (the "Goals badge and
Goals list were two different sets" bug is exactly this class of problem, one
level up).

#### The proposal
A single Dashboard card - **Today's Briefing** - that pulls the single best
item from each existing ranking source (top Analyst pick, top claimable Goal,
the most time-sensitive Notification, an at-risk contract from 12.4) and shows
**three**, ranked, no more. Not a new system: a read-only aggregator over
selectors that already exist (`selectAnalystBoard`, `getClaimableGoals`,
notification severity), so it inherits their existing tests rather than
re-deriving anything.

#### Guardrail against becoming noise
Exactly three items, hard cap. If fewer than three sources have anything live,
show fewer - never pad with a low-value filler goal just to fill the slot.

#### UI
- Sits above the fold on Dashboard, one `Panel`, three `Well` rows, each row
  tapping through `navFocus` to the exact screen/section it's about - same
  deep-link mechanism Notifications already use.

#### Suggested source files
`store/briefingSelector.ts` (new, pure - reads the existing selectors, writes
nothing), `components/TodaysBriefingCard.tsx`

---

### 12.9 📖 UI: The Empire Chronicle — a narrative log, not a stat sheet

#### The problem
Every major moment in this game - first Mega-Project completed, first hostile
takeover, a Chapter cleared, a hero recruited, Vale's chapter advanced - fires,
grants a reward, and is gone. There's no place a player can look back and see
the shape of *their* run.

#### The proposal
A lightweight, append-only timeline (`components/ChronicleTab.tsx`, likely a
new tab under Profile or Portfolio) that logs a one-line entry for major,
non-routine events only - explicitly **not** every income tick or every goal
claim. Entries read like headlines: *"Seized control of Apex Logistics"*,
*"Weathered Vale's Chapter III raid"*, *"The Fixer joined the roster."*
Nothing here grants anything - it's the Ledger's opposite number: instead of
"what drains me," it's "what happened to me."

#### Guardrail
Zero mechanical effect, by design - same discipline the Season Ladder's
`SeasonReward` type already enforces for titles. A Chronicle that also paid
out would just be a seventh currency faucet with extra steps.

#### UI
- A vertical timeline, most recent first, each entry tappable to jump to the
  relevant screen via `navFocus`. Milestone entries (Chapter completions, a
  Chairman seat won) get a small icon from the relevant system's own glyph set
  - no new iconography needed.

#### Suggested source files
`data/chronicle.ts` (pure event catalogue + trigger conditions),
`store/slices/chronicleSlice.ts` (append-only log, capped length with oldest
entries pruned), `components/ChronicleTab.tsx`

---

### 12.10 🔊 UI: Ambient numbers vs. moment numbers

#### The problem
Every number on every screen currently gets the same visual weight - a $4/hr
maintenance tick and a $2.4B takeover are printed in the same font family at
the same emphasis, just different sizes. When everything is emphasized,
nothing is memorable.

#### The proposal
A two-tier visual/audio language, formalized once in `theme/skin.ts` rather
than decided per-screen:
- **Ambient** (property income ticks, maintenance, routine dividend accrual):
  small, muted `ink="muted"`, no haptic, no sound - designed to fade into
  peripheral vision, the way it already should but currently competes for
  attention with everything else.
- **Moment** (a takeover completes, a Chapter clears, an Activist bid is beaten
  off, a Chronicle entry fires): the existing `Btn3D`/`Bar3D` accent treatment
  plus a haptic plus a brief toast - reserved *only* for things the Chronicle
  would also log, so the two systems reinforce the same short list of what
  actually matters.

#### Guardrail
This is a pure presentation change - no new mechanic, no new persisted field,
nothing to migrate. Lowest-risk item in this whole pass and worth doing first.

#### Suggested source files
`theme/skin.ts` (`ink="ambient"` variant), a shared `fireMoment()` helper
called from the same places that would write to `chronicleSlice.ts` in 12.9.

---

### Appendix A: The Money-Printer Checklist

A permanent addition to Section 11's "Anti-Inflation Economy Guardrails,"
meant to be run against every future feature - new or from this list - before
it ships:

1. **Does it add a decision, not just a number?** If two different players who
   both engage with it end up in the identical end-state, it's a faucet, not a
   feature.
2. **Is every downside capped, recoverable, and shown before it happens?** No
   new mechanic may take a run to zero or below a hard floor (see `MAX_SKIM`,
   `OVERDUE_PENALTY`, the contraband spread).
3. **Does a new passive multiplier get measured against the existing income
   curve, not just "does it feel big enough"?** Reuse the Analyst's own
   `gain = ips(state + purchase) - ips(state)` pattern before hand-tuning a
   number.
4. **Could this reward have been cosmetic instead?** If the honest answer is
   "yes, and cosmetic would still feel good," ship the cosmetic version - see
   `SeasonReward`, and now the Chronicle (12.9).
5. **Does it reuse an existing system instead of adding a new currency, tab, or
   grind loop?** Every new item in this pass deliberately routes through
   systems the game already has (Politics, the Ledger, Notifications, Heroes'
   portrait pattern, `navFocus`) rather than inventing new plumbing.

