# 👑 Business Empire

**Business Empire** is a comprehensive Business Tycoon / Idle Simulation mobile game built with React Native (Expo). Imagine *AdVenture Capitalist* meets *GTA's criminal empire* meets *Succession* — focusing on numbers, passive income, political influence, corporate takeovers, high-stakes syndicate directives, crime RPG elements, and a tactile, custom **UI3D** design paradigm.

---

## 🎮 Core Game Loops

1. **Loop 1 — Property & Empire:** Buy Real Estate → Automate Managers → Sub-Businesses → Upgrade Tiers → Balance Hourly Maintenance (`$/hr`) → Mega Mergers → Repeat.
2. **Loop 2 — Crime & Underground:** Train Stats → Commit Heists → Earn Dirty Money → Launder Offshore → Bribe Officials to Clear Heat → Territory Control → Repeat.
3. **Loop 3 — Markets & Boardrooms:** Trade Stocks → Short on Margin → Act on Insider Whispers → Acquire 51% Voting Equity → Stage Hostile Takeovers → Enact Dividend Mandates → Harvest Hourly Dividends → Repeat.
4. **Loop 4 — Logistics & Manufacturing:** Purchase Fleets (Road, Rail, Sea, Air) → Move Industrial Raw Materials → Refine Goods → Fulfill Trade Routes → Export High-Value Cargo → Repeat.
5. **Loop 5 — Warfare & Military:** Construct Barracks → Train Troop Classes → Deploy Spy Dossiers → Raid Rival Warlords → Loot Vaults → Unlock Combat Doctrines → Repeat.
6. **Loop 6 — Politics & Influence:** Fund Political Action Committees (PACs) → Lobby State Governors & Federal Senators → Pass Regulatory Waivers (SEC Shield, Tax Cuts) → Dodge Audits → Repeat.
7. **Loop 7 — High Society & Prestige:** Enter Private VIP Auctions → Acquire Historic Luxury Collectibles → Accumulate Empire Clout → Construct Mega-Projects → Advance Corporate Chapters → Repeat.

---

## 🛠 Tech Stack & Architecture

| Layer | Technology | Description |
|---|---|---|
| **Framework** | Expo 54 (managed) | React Native 0.81, TypeScript 5.9 for high-performance cross-platform execution |
| **State Management**| Zustand 5 + persist | Modular slice-based store (`src/store/slices/*`) composed into typed `GameState` with AsyncStorage persistence |
| **UI Design System** | Native UI3D Paradigm | Custom tactile skeuomorphic 3D components (`Panel`, `Well`, `Btn3D`, `Slot3D`, `Bar3D`, `Surface3D`) |
| **Cloud/Backend** | Supabase | PostgreSQL, player authentication, cloud save synchronization, division leaderboards |
| **Animations & FX** | Reanimated 4 & Expo Haptics | Silky 60fps micro-animations, pulsing claim CTA cues, tactile vibration feedback |
| **Clock Engine** | `ClockContext` (`useScreenNow`) | Single centralized 1Hz monotonic timer for all screens and game loops — zero uncoordinated intervals |
| **Big Numbers** | Decimal Library | Custom high-precision math handling numbers from small dollars up to uncapped vigintillions |

---

## 📊 Deep Game Systems & Recent Expansions

### 1. 🏆 Alternative Asset Vaults & Luxury Collectibles (The Trophy Room)
* Late-game prestige status symbols that anchor capital into inflation-proof alternative assets.
* **Curated Rare Assets:** 1962 Ferrari 250 GTO, Renaissance Masterpieces, Superyacht *Apex Leviathan*, Sovereign Pacific Atolls, and Hypercar fleets.
* **Capital Sinks:** Requires recurring hourly private security and climate-controlled vault upkeep formatted as **`$/hr`**.
* **Empire Clout:** Grants permanent empire-wide perks: up to **-25% discount** on PAC lobbying and **-10% share requirement** on corporate takeovers.
* **Private VIP Auctions:** Timed high-stakes auctions with escalating NPC bidding wars.

### 2. 🏛️ Political PAC, Lobbying & Government Influence
* **Influence Hierarchy:** State Governors (local zoning and municipal tax cuts), Federal Senators (corporate tax brackets, interstate commerce), and Regulatory Agencies (SEC, FTC, IRS).
* **Strategic Regulatory Waivers:**
  * **SEC Shield:** Complete immunity from insider trading heat when trading on market whispers.
  * **Corporate Tax Rate Cuts:** Lowers annual audit tax burden by up to **-10%**.
  * **Audit Exemption:** Halts IRS investigations, audit timers, and freezing of corporate bank accounts.
  * **Heat Bleed Multiplier:** Accelerates law enforcement heat dissipation rate by **+100%**.

### 3. 🏖️ Offshore Banking & Sovereign Tax Havens
* Secret international accounts (Zurich, Cayman Islands, Monaco, Panama).
* **Anti-Seizure Vault Sheltering:** Capital deposited offshore is **100% immune** to domestic IRS debt garnishment, lawsuit freezes, and rival raids.
* Tiered wire transfer fees and cooldown timers ensure balanced capital flow.

### 4. 📈 Corporate Boardroom Takeovers & Dividend Mandates
* **Voting Equity Float:** Live tracking of player voting equity percentage across all listed corporate stocks.
* **51% Hostile Takeover:** Purchasing the controlling majority allows players to claim **Chairman of the Board**.
* **Chairman Corporate Perks:** Empire-wide industrial and financial buffs (tech R&D discounts, energy subsidies).
* **Dividend Mandates:** Chairman dictates corporate dividend policy:
  * *Aggressive Growth* (0.50%/hr dividend; max stock appreciation).
  * *Balanced Income* (1.20%/hr steady dividend yield).
  * *Cash Extraction Bleed* (2.50%/hr maximum liquidation yield).
* Hourly dividend collection, short selling with margin calls, and analyst play recommendations.

### 5. 📜 Contracts 2.0: High-Stakes Syndicate Directives
* Dynamic, risk-laden corporate and syndicate contracts with special clauses:
  * ⚡ **Speed Rush Clause:** +50% Cash Express Bounty & bonus reputation if finished within the first 50% of contract duration (with live express countdown timer).
  * 🔒 **Collateral Bond Clause:** Upfront refundable escrow deposit that returns with **+35% escrow yield** on fulfillment.
  * 💎 **High Stakes Clause:** Doubled targets with **2× Reputation Gains** and strict failure penalties.
  * 🕶️ **Syndicate Shadow Clause:** High payouts that apply **+10 Heat** immediately upon signing.
* Interactive **Contract Briefing Dossiers** and **"Claim Completed Contracts (N)"** batch actions.

### 6. 🎯 Strategic Goals 2.0 & Corporate Chapter Roadmap
* **Corporate Chapters I to IV:**
  * *Chapter I: Bootstrap Syndicate* (Perk: -5% fleet maintenance).
  * *Chapter II: Sector Conglomerate* (Perk: +1 Active Contract Slot).
  * *Chapter III: Syndicate Titan* (Perk: -5% property maintenance).
  * *Chapter IV: Global Apex* (Perk: +15% contract payouts).
* **Sector Filtering:** Filter active goals across `All`, `Empire`, `Markets`, `Contracts`, `Transport`, `Army`, `Crime`, `Banking`, and `Legacy`.
* **Batch Claiming:** Single-tap **"Claim All Ready (N)"** with consolidated bounty rewards.
* **HQ Operations Integration:** Current chapter roadmap and active executive mandates prominently tracked on the Command Tab.

### 7. 🛠️ Standardized Per-Hour ($/hr) Maintenance System
* Standardized all real estate and transportation operating expenses to **`$/hr`** (per hour).
* Transparent alignment across Property Cards, Fleet Cards, KPI Stat strips, and Financial Ledgers.
* Fleet maintenance rates categorized by vehicle class (Road: 10%, Rail: 12%, Sea: 15%, Air: 18%).

### 8. 🏗️ Mega-Projects & Industrial Manufacturing
* Multi-stage capital construction feats: Orbital Space Tether, Commercial Fusion Complex, Trans-Continental Hyperloop, and Deep Sea Abyssal Mining Rig.
* Supply chain manufacturing connecting raw resources (ore, petroleum) to refined components, logistics cargo fleets, and export contracts.

### 9. 🔄 Macroeconomic Business Cycles & Season Enhancements
* 5 macroeconomic stages (*Growth*, *Peak*, *Slowdown*, *Recession*, *Recovery*) that dynamically shift real estate yields, loan interest rates, and stock volatility.
* Balanced, non-hyperinflationary season mutators and division leaderboards.

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18 or newer recommended)
- npm or yarn
- Expo Go app on iOS/Android or native simulators

### Installation
```bash
# 1. Clone the repository
git clone https://github.com/your-org/business-empire.git

# 2. Install dependencies
npm install

# 3. Start Expo development server
npm start
```

Press `a` for Android emulator, `i` for iOS simulator, or scan the QR code with the Expo Go mobile app.

---

## 📚 Documentation Reference

* [**`EXPANSION_OVERVIEW_AND_CHANGELOG.md`**](./EXPANSION_OVERVIEW_AND_CHANGELOG.md): Complete technical changelog and design breakdown for all recent game systems and balancing updates.
* [**`IMPLEMENTATION.md`**](./IMPLEMENTATION.md): Deep architectural implementation reference, mathematical formulas, state machine flows, and save migration logic.
* [**`CLAUDE.md`**](./CLAUDE.md): Developer conventions, UI3D component rules, and architectural guidelines.
* [**`LAUNCH_CHECKLIST.md`**](./LAUNCH_CHECKLIST.md): Quality assurance and pre-release verification checklist.

