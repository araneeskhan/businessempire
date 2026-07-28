# Business Empire

**Business Empire** is a comprehensive Business Tycoon / Idle Simulation mobile game built with React Native (Expo). Imagine AdVenture Capitalist meets GTA's criminal empire — focusing on numbers, passive income, crime RPG elements, and satisfying UI (no 3D graphics).

## 🎮 Core Game Loops

1. **Legit Loop:** Earn Money → Buy Property → Passive Income → Upgrade → Buy Bigger → Repeat
2. **Crime Loop:** Train Stats → Commit Crimes → Earn Dirty Money → Launder → Repeat
3. **Trade Loop:** Buy Stocks/Contraband Low → Sell High → Reinvest → Repeat
4. **Logistics Loop:** Buy Fleet → Activate Routes → Transport Income → Upgrade → Repeat

---

## 🛠 Tech Stack

| Layer | Technology | Description |
|---|---|---|
| **Framework** | Expo 54 (managed) | React Native 0.81, TypeScript 5.9 for fast cross-platform iteration |
| **State Management**| Zustand 5 + persist | Single robust `gameStore.ts` store with AsyncStorage persistence |
| **Cloud/Backend** | Supabase | PostgreSQL, built-in auth, cloud saves, leaderboards |
| **Animations** | React Native Reanimated 4 | Smooth tab transitions, shared values, toast animations |
| **Haptics** | expo-haptics | Tactile feedback wrapped in custom `theme/haptics.ts` |
| **Icons** | lucide-react-native + @expo/vector-icons | Centralized dual icon library barrel |
| **Navigation** | React Navigation 7 | 5 bottom tabs: Dashboard, Empire, Portfolio, HQ, Crime |
| **Styling** | expo-linear-gradient & tokens | Game-feel dark UI backgrounds, neon accents, premium glassmorphism |

---

## 🏗 Architecture & Design Patterns

- **Global Clock:** `ClockContext` provides `useNow()` — a single 1Hz timer for all screens and game loops. **Never create a new setInterval.**
- **EmpireScreen Hub:** Sector cards that drill-down into content components from other screens (Properties, Transport, Finance).
- **Game State:** The game operates on a single massive Zustand store (`gameStore.ts` at ~3500 lines).
- **Offline Earnings:** Calculates offline progression with 6% efficiency for balance. Handles backgrounding via `AppState`. Auto-processes crew crimes during offline periods.
- **Income Surges:** Multiple surge sources stack via a MAX function (not multiplying each other) to prevent infinite scaling.

---

## 📊 Deep Game Systems

Business Empire features an extensive array of interconnected systems:

- **Properties (12 Tiers):** From $100 Apartments to $10T Tech Megacorps. Features upgrades, managers, milestone multipliers, and enterprise merges.
- **Sub-Businesses (60 total):** 5 specific sub-businesses per property tier, providing separate scaling income.
- **Crime System (Unlocks at Lv 10):** Full RPG simulation.
  - **Stats:** Strength, IQ, Agility, Charisma.
  - **Mechanics:** Energy system, Wanted Level, Heat meter, Bail/Lawyer costs for busts, Dirty money laundering.
  - **Progression:** 13 crimes across 4 tiers, 16 training courses, street gear, crew hiring and automation, loot, and corrupt officials.
- **Underground Economy (Unlocks at Lv 35):** Contraband trading (buy low, sell high) and 6 tiers of influence-generating territories.
- **Transportation Logistics:** 13 vehicles across 4 categories (Road, Rail, Sea, Air). Includes activatable routes, drivers, and dynamic demand events.
- **Stock Market:** 10 tradable stocks with a mean reversion pricing algorithm and dividend payouts.
- **Contracts & Ventures:** Client contracts with complex requirements. Ventures unlock at Level 20.
- **HQ & Upgrades:** Research tree (nodes for income, fleet, etc.), Operations, Regions, and a Prestige System.
- **Power Cards & CEO Events:** Temporary powerful boosts and interactive story events.
- **Auctions & Black Market:** High-stakes bidding (Level 50) and illicit upgrades (Level 35).

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18 or newer recommended)
- npm or yarn
- Expo CLI / Expo Go app on your physical device

### Installation
1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Expo development server:
   ```bash
   npm start
   ```
4. Press `a` to run on Android emulator, `i` for iOS simulator, or scan the QR code with Expo Go on your physical device.

---

## 📚 Documentation Reference

For developers and contributors, please refer to:
- `IMPLEMENTATION.md`: The complete ground-truth implementation reference, detailing the exact math formulas, screen-by-screen UI details, save migration, and known issues. **Read this file before making architectural changes.**
- `CLAUDE.md`: Quick AI assistant instructions and repo conventions.
- `AUDIT.md`: Historical audit logs and fixes applied to the game loop and state.
- `LAUNCH_CHECKLIST.md`: Pre-launch validation and checklist for release.

---

## 🎨 Theme & UI Style
- **Color Palette:** Deep dark backgrounds (`#07070E`), brand purple (`#7C3AED`), and gold (`#F59E0B`).
- **Aesthetic:** Dark theme, neon accents, premium glassmorphism, and satisfying interactive animations.
