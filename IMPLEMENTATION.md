# Business Empire — Implementation Reference

> **Purpose:** Ground truth for architecture, game design, UI patterns, data catalogs, interaction feedback, and known issues. Every new conversation should read this first.
>
> **Last updated:** 2026-06-19

---

## Table of Contents

1. [Tech Stack](#tech-stack)
2. [Project Structure](#project-structure)
3. [Entry Point &amp; Provider Stack](#entry-point--provider-stack)
4. [Navigation Architecture](#navigation-architecture)
5. [Level System](#level-system)
6. [Game Loop Architecture](#game-loop-architecture)
7. [Income Formula](#income-formula)
8. [All Multiplier Sources](#all-multiplier-sources)
9. [Property System](#property-system)
10. [Sub-Businesses](#sub-businesses)
11. [Crime System](#crime-system)
12. [Underground Economy](#underground-economy)
13. [Transportation System](#transportation-system)
14. [Stock Market](#stock-market)
15. [Contracts](#contracts)
16. [Ventures](#ventures)
17. [Loans](#loans)
18. [Advisors](#advisors)
19. [Research Tree](#research-tree)
20. [Operations](#operations)
21. [Regions](#regions)
22. [Prestige System](#prestige-system)
23. [Power Cards](#power-cards)
24. [CEO Events](#ceo-events)
25. [Black Market](#black-market)
26. [Auctions](#auctions)
27. [Daily Challenges](#daily-challenges)
28. [Goals](#goals)
29. [Synergies](#synergies)
30. [Rivals &amp; Leaderboard](#rivals--leaderboard)
31. [Cloud Save &amp; Auth](#cloud-save--auth)
32. [Design System](#design-system)
33. [UI Component Library](#ui-component-library)
34. [Feedback System — Toasts, Haptics, Modals, Banners](#feedback-system)
35. [Screen-by-Screen UI Details](#screen-by-screen-ui-details)
36. [Game State Shape](#game-state-shape)
37. [Tab Badge Logic](#tab-badge-logic)
38. [formatMoney Utility](#formatmoney-utility)
39. [Save Versioning &amp; Migration](#save-versioning--migration)
40. [Observability](#observability)
41. [Fixes Applied](#fixes-applied)
42. [Known Issues](#known-issues)
43. [Phase 2 Fix Plan](#phase-2-fix-plan)
44. [Open Decisions](#open-decisions)

---

## Tech Stack

| Layer             | Choice                                   | Notes                                                                                         |
| ----------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| Framework         | Expo 54 (managed)                        | React Native 0.81, TypeScript 5.9                                                             |
| State             | Zustand 5 + persist + AsyncStorage       | Single`gameStore.ts` (~3500 lines), `authStore.ts`                                        |
| Cloud             | Supabase (hosted)                        | Auth + JSONB save blob + leaderboard view                                                     |
| Navigation        | React Navigation 7 bottom tabs           | 5 tabs: Dashboard, Empire, Portfolio, HQ, Crime                                               |
| Animations        | react-native-reanimated 4                | Tab highlights, screen transitions, shared values                                             |
| Legacy animations | react-native Animated API                | Auth screen, some modal animations                                                            |
| Haptics           | expo-haptics                             | Wrapped in`theme/haptics.ts` — never import directly                                       |
| Gradients         | expo-linear-gradient                     | Cards, buttons, hero sections — never use`'transparent'`, always `'rgba(0,0,0,0)'`       |
| Icons             | lucide-react-native + @expo/vector-icons | Barrel export via`theme/icons.ts` — never import icons directly                            |
| Sync              | `useCloudSync.ts`                      | Pull on login, push every 5 min + on background                                               |
| Global clock      | `ClockContext.tsx`                     | Single 1s`setInterval`, shared via `useNow()` — **never create a new setInterval** |

---

## Project Structure

```
f:\Projects\BusinessEmpire\
├── App.tsx                    Entry point, provider stack, auth routing, deep link handler
├── CLAUDE.md                  AI assistant instructions (repo conventions)
├── IMPLEMENTATION.md          This file
├── supabase_setup.sql         DB schema + RLS policies
├── metro.config.js
├── src/
│   ├── screens/
│   │   ├── DashboardScreen.tsx     Home tab — income overview, events, power cards, challenges
│   │   ├── EmpireScreen.tsx        Empire tab hub — sector drill-down
│   │   ├── PortfolioScreen.tsx     Portfolio tab — stats, goals, advisors, loans
│   │   ├── HQScreen.tsx            HQ tab — research, operations, regions, prestige
│   │   ├── CrimeScreen.tsx         Crime tab (unlocks Lv 10) — crimes, training, crew, shop, loot
│   │   ├── FinanceScreen.tsx       Finance content (stocks, contracts, ventures, BM, auctions)
│   │   ├── PropertiesScreen.tsx    Properties content (drill-down from Empire)
│   │   ├── TransportationScreen.tsx Transport content (drill-down from Empire)
│   │   ├── LeaderboardScreen.tsx   Rivals list (standalone, linked from Portfolio)
│   │   ├── AuthScreen.tsx          Sign in / sign up / guest (premium redesign)
│   │   ├── OnboardingScreen.tsx    4-slide first-run flow
│   │   └── SettingsScreen.tsx      Full settings screen (5 sections)
│   ├── components/
│   │   ├── ds/                     Legacy design system primitives (Btn, Card, HeroCard,
│   │   │                           ListRow, Money, Pill, ProgressBar, SegmentedCtrl, Stat, Toast)
│   │   ├── ui/                     v3 design system (see UI Component Library section)
│   │   ├── AchievementToast.tsx
│   │   ├── DailyBonusModal.tsx
│   │   ├── MarketEventBanner.tsx
│   │   ├── MoneyCounter.tsx
│   │   ├── OfflineEarningsModal.tsx
│   │   ├── PowerCardModal.tsx
│   │   ├── PrestigeModal.tsx
│   │   ├── ProfileModal.tsx
│   │   └── PropertyDetailModal.tsx
│   ├── store/
│   │   ├── gameStore.ts            Main game state (~3500 lines)
│   │   └── authStore.ts            Supabase session + guest mode
│   ├── hooks/
│   │   ├── useGameLoop.ts          Master 1Hz tick, all sub-system scheduling
│   │   ├── useOfflineEarnings.ts   Gap calculation + modal trigger on hydration
│   │   ├── useCloudSync.ts         Supabase pull/push with conflict resolution
│   │   └── useTabBadges.ts         Badge counts for each tab icon
│   ├── context/
│   │   ├── ClockContext.tsx        Global 1s timer, provides useNow()
│   │   └── FloatingNumbersContext.tsx  +$X pop-up animations over the game screen
│   ├── data/                       26 game data catalog files (see each system section)
│   ├── navigation/
│   │   └── TabNavigator.tsx        Bottom tab bar, 5 tabs, Crime locked until Lv 10
│   ├── lib/
│   │   └── supabase.ts             Supabase client singleton (detectSessionInUrl: false)
│   ├── theme/
│   │   ├── tokens.ts               Primary design tokens (new system)
│   │   ├── index.ts                Legacy tokens (backward-compat aliases)
│   │   ├── haptics.ts              Haptic wrappers: tap(), success(), error(), heavy()
│   │   ├── icons.ts                Centralized icon barrel
│   │   └── motion.ts               Animation duration/spring/easing constants
│   └── utils/
│       └── formatMoney.ts          Money/IPS/delta formatting
```

---

## Entry Point & Provider Stack

**`App.tsx` routing logic:**

1. Read `AsyncStorage` for `onboarding_done` + Supabase session in parallel
2. `onboarding_done` not set → `OnboardingScreen` (4 slides) → set flag → continue
3. No session and not guest → `AuthScreen` (sign in / sign up / guest)
4. Session or guest → `GameRoot`

**Deep link handling in `App.tsx`:**

- `WebBrowser.maybeCompleteAuthSession()` called at module level (OAuth requirement)
- `handleAuthDeepLink(url)` parses `businessempire://auth/callback#access_token=...&refresh_token=...&type=...`
  - `type=recovery` → sets session + flips `passwordResetMode` → AuthScreen shows Reset Password form
  - All other types → `supabase.auth.setSession()` → `authStore.setSession()`
- `Linking.addEventListener('url', ...)` handles warm-start OAuth callbacks
- `Linking.getInitialURL()` handles cold-start callbacks
- `supabase.auth.onAuthStateChange` fires on token refresh, sign-out, OAuth resolution

**`GameRoot` provider order (inner → outer):**

```
SafeAreaProvider
  └── ClockProvider          (1s global timer)
        └── FloatingNumbersProvider
              └── ToastProvider
                    └── NavigationContainer
                          └── TabNavigator (5 tabs)
                                + AchievementToast (global overlay)
                                + OfflineEarningsModal (triggers once on hydration)
                                + DailyBonusModal
```

**Hooks mounted in GameRoot:**

- `useGameLoop()` — master tick
- `useOfflineEarnings()` — offline gap recovery
- `useCloudSync()` — Supabase background sync

---

## Navigation Architecture

### Bottom Tabs (5 tabs)

| Tab              | Screen          | Accent Color       | Key Content                                                                                          |
| ---------------- | --------------- | ------------------ | ---------------------------------------------------------------------------------------------------- |
| Home (Dashboard) | DashboardScreen | `#7C3AED` purple | Income/s, properties, daily bonus, power cards, CEO events, market events, surge banners, challenges |
| Empire           | EmpireScreen    | `#EC4899` pink   | Hub → drill-down to Properties, Transport, Finance sectors                                          |
| Portfolio        | PortfolioScreen | `#14B8A6` teal   | 6 inner tabs: Overview, Goals, Advisors, Loans, Leaderboard, Reputation                              |
| HQ               | HQScreen        | `#3B82F6` blue   | 5 inner tabs: Upgrades, Research, Operations, Regions, Prestige                                      |
| Crime            | CrimeScreen     | `#EF4444` red    | **Locked until Level 10.** 6 inner tabs: Overview, Crimes, Training, Shop, Crew, Loot          |

**Crime tab lock (TabNavigator.tsx):**

- `const crimeUnlocked = playerLevel >= 10`
- When locked: tab icon shows 🔒 lock icon, label shows `"Lv 10"` instead of `"Crime"`
- Tab is still rendered but CrimeScreen shows locked overlay if accessed somehow

### EmpireScreen drill-down pattern

EmpireScreen renders sector cards. Tapping a card switches to a drill-down view that renders content components exported from other screens. Sector list:

| Sector                 | Source component                 | Level Gate         |
| ---------------------- | -------------------------------- | ------------------ |
| Properties             | PropertiesScreen content         | None               |
| Transportation         | TransportationScreen content     | None               |
| Stock Market           | FinanceScreen.StocksContent      | None               |
| Contracts              | FinanceScreen.ContractsContent   | None               |
| Ventures               | FinanceScreen.VenturesContent    | **Level 20** |
| Mergers & Acquisitions | FinanceScreen.MergersContent     | None               |
| Black Market           | FinanceScreen.BlackMarketContent | **Level 35** |
| Auctions               | FinanceScreen.AuctionContent     | **Level 50** |

### LockedFeature screen (FinanceScreen.tsx)

When a feature isn't unlocked, `LockedFeature` component renders instead of the tab content:

- Dark gradient background, large feature emoji + 🔒 badge overlay on emoji
- Feature name, `"Unlocks at Level X"` in brand color
- Teaser description text
- XP progress bar showing current progress toward unlock level
- Shows `"X XP needed"` or `"Enough XP — level up!"` if ready

---

## Level System

**Formula:** `Math.floor(xp / 500) + 1`

**Exported helper (gameStore.ts):**

```typescript
export function getPlayerLevel(xp: number): number {
  return Math.floor(xp / 500) + 1;
}
```

**Also used inline in TabNavigator:** `const playerLevel = Math.floor(xp / 500) + 1`

**XP sources:** Crime attempts (10–2000 XP), power cards, goals, challenges, CEO events, daily bonus.

**Level gates:**

| Feature                             | Required Level | Where enforced                                                  |
| ----------------------------------- | -------------- | --------------------------------------------------------------- |
| Crime tab                           | 10             | TabNavigator — lock icon + "Lv 10" label                       |
| Per-crime unlock (see Crime System) | 10–70         | CrimeScreen — opacity 0.40, pointerEvents="none", lock overlay |
| Ventures                            | 20             | FinanceScreen.VenturesContent → LockedFeature                  |
| Black Market                        | 35             | FinanceScreen.BlackMarketContent → LockedFeature               |
| Auction House                       | 50             | FinanceScreen.AuctionContent → LockedFeature                   |

---

## Game Loop Architecture

### Master tick (`useGameLoop.ts`)

Single `setInterval` at **1 Hz (1000ms)**. All sub-systems run on `tickCount % N`. Uses `actionsRef.current` pattern to keep stable action references without interval teardown. Pauses via `AppState` listener when app goes to background.

| Sub-system                                         | Modulo (every N ticks)                  |
| -------------------------------------------------- | --------------------------------------- |
| `tick()` — income + active seconds accumulation | Every tick (1s)                         |
| `_checkAchievements`                             | Every 1s                                |
| `tryFireMarketEvent`                             | Every 5s                                |
| `checkResearchComplete`                          | Every 3s                                |
| `tickTransport`                                  | Every 5s                                |
| `checkContracts`                                 | Every 10s                               |
| `advanceEconomicPhase`                           | Every 10s                               |
| `checkOperations`                                | Every 10s                               |
| `checkVentures`                                  | Every 10s                               |
| `checkBlackMarketRefresh`                        | Every 30s (internal`refreshAt` guard) |
| `checkPowerCardReady`                            | Every 10s                               |
| `tryFireCeoEvent`                                | Every 10s                               |
| `checkAuction`                                   | Every 10s                               |
| `tickUnderground`                                | Every 10s                               |
| `tickCrime`                                      | Every 10s                               |
| `paySalaries`                                    | Every 60s                               |
| `tickReputation`                                 | Every 60s                               |
| `checkChallenges`                                | Every 60s                               |
| `tickAssignedCrew`                               | Every 30s                               |
| `claimDividends`                                 | Every 600s (10 min)                     |

### Income accumulation

`tick()` calls `incomePerSecond()` and multiplies by `(now - lastTickTime) / 1000`. Wall-clock elapsed time — variable when JS is throttled.

### Offline earnings (`useOfflineEarnings.ts`)

- Runs once on hydration
- Gap = `Date.now() - lastTickTime`
- Capped at **4 hours** (`MAX_OFFLINE_SECONDS = 14400`)
- Sanity bound: gaps > 30 days clamped (anti-tamper)
- Uses `calcOfflineIncome()` base × advisor × research × region × reputation multipliers
- **6% offline efficiency** rate applied (`OFFLINE_EFFICIENCY = 0.06`) — intentional balance decision
- Crew auto-crimes also processed offline with per-tier intervals, results shown in OfflineEarningsModal

---

## Income Formula

### `incomePerSecond()` — live calculation

```
propertyIncome(p) =
  def.baseIncome
  × count
  × 2^upgradeLevel
  × (hasManager ? 2 : 1)
  × milestoneMult(count)          // 10→2×, 25→4×, 50→8×, 100→16×, 200→32×, 300→64×, 400→128×
  × prestigeMilestoneMult
  × (isEnterprise ? 25 : 1)
  × (marketEvent matches tier ? eventMult, shielded by advisorEventShield : 1)

propertyTotal = Σ propertyIncome(p)
subTotal = Σ def.baseIncome × 2^(subLevel - 1)

incomePerSecond =
  (
    propertyTotal
    × advisorIncomeMult
    × researchIncomeMult
    × globalUpgradeMult
    × prestigeMultiplier
    × prestigeIncomeMult
    × synergyMult
    × economicPhaseMult           // 0.55× – 1.45× cycling
    +
    subTotal
    × advisorSubIncomeMult
    × researchSubIncomeMult
    × globalUpgradeMult
    × prestigeMultiplier
    × prestigeIncomeMult
    × economicPhaseMult
  )
  × regionBonus                   // 1 + Σ region.incomeBonus
  × reputationMult                // 0.5 + reputation / 100
  × surgeMult                     // MAX of active surges array
  + contractAllMult               // ×mult from active 'all'-category contracts
  + transportIPS                  // transportIncomePerSec() — separate calculation
```

**Note:** `subTotal` does NOT receive synergyMult, market event bonuses, or milestone multipliers.

### `transportIncomePerSec()` — separate transport formula

```
rawFleetIPS = Σ (def.baseIncome × count × upgradeMultiplier × fleetSubUpgradeMult)
routeBonus = 1 + (activeRoutes.length × 0.10)   // +10% per active route
total = rawFleetIPS × routeBonus × driverBonus × transportUpgradeMult

final = total
  × advisorFleetMult
  × researchFleetMult
  × synergyFleetMult
  × economicMult
  × reputationMult
  × regionBonus
  × prestigeMultiplier
  × prestigeIncomeMult
  × surgeMult
  × heatPenalty
  × contractFleetMult             // from active contracts with activeIncomeMult
  + flatTotal
```

**Proportional attribution:** Individual fleet card income is calculated by scaling each fleet's raw contribution proportionally to the total `transportIncomePerSec()`. This ensures cards show accurate numbers including all 10+ global multipliers.

### `calcOfflineIncome()` — offline formula

```
base = Σ (def.baseIncome × count × 2^upgradeLevel × managerBonus × (enterprise ? 25 : 1))
     + Σ sub.baseIncome × 2^(subLevel - 1)

result = base × globalUpgradeMult × prestigeMultiplier × synergyMult × elapsedSeconds

// Then in useOfflineEarnings:
result × advisorIncomeMult × researchIncomeMult × regionBonus × reputationMult × OFFLINE_EFFICIENCY
```

Intentionally excluded from offline: economic cycle, surges, market events (too volatile).

### Income Surge System

- **`activeSurges: { mult: number; expiresAt: number }[]`** — array, not single value
- `surgeMult = MAX(active surges that haven't expired)` — stacks by taking highest, not multiplying
- `addSurge(mult, durationMs)` is the only correct way to add a surge
- Legacy `incomeSurgeMult` / `incomeSurgeExpiry` fields kept in state for old save backward-compat only

---

## All Multiplier Sources

| Source                     | Formula                                                  | Applies To             | Notes                                                |
| -------------------------- | -------------------------------------------------------- | ---------------------- | ---------------------------------------------------- |
| Upgrade level              | `2^level` per property                                 | Per property           | Uncapped                                             |
| Manager                    | ×2                                                      | Per managed property   | One-time unlock per property                         |
| Milestone (7 tiers)        | ×2 to ×128                                             | Per property           | At 10/25/50/100/200/300/400 count                    |
| Enterprise                 | ×25                                                     | Per enterprise         | Requires count ≥ 10, merge cost = 5× base price    |
| Global upgrades (6 tiers)  | ×1.03 × 1.05 × 1.07 × 1.09 × 1.12 × 1.15 ≈ ×1.63 | All income             | Stackable chain                                      |
| Prestige multiplier        | ×2 per prestige run                                     | All income             | Compounds — 5 prestiges = ×32                      |
| Prestige income upgrade    | Multiplicative                                           | All income             | From prestige upgrade tree                           |
| Prestige milestone upgrade | On milestone calc                                        | Properties             | Multiplies the milestone multiplier                  |
| Advisor income mult        | Multiplicative                                           | Properties only        | From hired advisors                                  |
| Advisor sub-income mult    | Multiplicative                                           | Sub-businesses only    | Separate from main                                   |
| Advisor fleet mult         | Multiplicative                                           | Transport only         | CLO (+20%), VP Transport (+35%)                      |
| Research income mult       | Multiplicative                                           | Properties only        | From research tree                                   |
| Research sub-income mult   | Multiplicative                                           | Sub-businesses only    | Separate from main                                   |
| Research fleet mult        | Multiplicative                                           | Transport only         | fleet_telematics, route_optimization, etc.           |
| Synergy                    | Multiplicative                                           | All properties         | Per synergy group (1.10× – 3.0×)                  |
| Synergy fleet              | Multiplicative                                           | Transport only         | logistics_network, trade_empire, etc.                |
| Economic cycle             | Multiplicative                                           | All income             | 0.55× (trough) to 1.45× (peak)                     |
| Reputation                 | `0.5 + reputation / 100`                               | All income             | 0.5× at 0 rep, 1.5× at 100 rep                     |
| Region bonus               | `1 + Σ regionMult`                                    | All income             | ~2.35× with all 8 regions                           |
| Market event               | Per-property multiplier                                  | Matching tier only     | 0.2× to 3×; blocked by Sofia advisor               |
| Income surge               | `MAX(activeSurges[].mult)`                             | All income             | Power cards, CEO events, black market, auctions      |
| Contract fleet mult        | Multiplicative                                           | Transport only         | Active contracts with`activeIncomeMult`            |
| Contract all mult          | Multiplicative                                           | All income             | Active contracts with`activeIncomeCategory: 'all'` |
| Route bonus                | `1 + routes × 0.10`                                   | Transport only         | Each active route adds +10%                          |
| Black market discount      | Reduces buy cost                                         | Property purchase cost | Up to 80% combined                                   |
| Heat penalty               | < 1.0                                                    | Transport only         | High heat reduces transport income                   |

---

## Property System

### 12 Property Tiers

| Tier           | Base Cost               | Base Income/s | Manager Cost |
| -------------- | ----------------------- | ------------- | ------------ |
| Apartment      | $100 | $0.12/s          | $20K          |              |
| Office         | $1K | $1.2/s            | $200K         |              |
| Mall           | $10K | $12/s            | $2M           |              |
| Skyscraper     | $100K | $100/s          | $20M          |              |
| Hotel          | $1M | $900/s            | $200M         |              |
| Casino         | $10M | $8,000/s         | $2B           |              |
| Airport        | $100M | $70,000/s       | $20B          |              |
| Space Station  | $1B | $600,000/s        | $200B         |              |
| Megayacht      | $10B | $5,000,000/s     | $2T           |              |
| Private Island | $100B | $40,000,000/s   | $20T          |              |
| Oil Empire     | $1T | $300,000,000/s    | $200T         |              |
| Tech Megacorp  | $10T | $2,000,000,000/s | $2Qa          |              |

### Price escalation (`getPriceMult`)

| Tier range                         | Base multiplier | 10-20 owned surcharge | 20+ owned surcharge |
| ---------------------------------- | --------------- | --------------------- | ------------------- |
| 0–3 (Apartment → Skyscraper)     | ×1.45          | +×1.35               | +×1.80             |
| 4–7 (Hotel → Space Station)      | ×1.65          | +×1.35               | +×1.80             |
| 8–11 (Megayacht → Tech Megacorp) | ×1.80          | +×1.35               | +×1.80             |

### Enterprise merge

- Requires `count >= 10` for that property type
- Merge cost = 5× current base price
- Awards ×25 income multiplier (permanent for that slot)
- Shown as a MERGE button in PropertyDetailModal

### Milestone multipliers (per property type)

| Count threshold | Multiplier |
| --------------- | ---------- |
| 10              | ×2        |
| 25              | ×4        |
| 50              | ×8        |
| 100             | ×16       |
| 200             | ×32       |
| 300             | ×64       |
| 400             | ×128      |

---

## Sub-Businesses

60 total sub-businesses (5 per property tier × 12 tiers). Each capped at level 5.
Income formula: `def.baseIncome × 2^(level - 1)`. Upgrade cost doubles per level.

**Access:** Tap any owned property card → PropertyDetailModal → sub-businesses tab.

### Sub-business catalog (condensed)

| Property      | Sub-businesses                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------- |
| Apartment     | Laundry $500, Parking $800, Gym $1.2K, Store $1.5K, Garden $2K                                    |
| Office        | Coffee Shop $8K, IT Dept $12K, Conference $18K, Security $10K, Restaurant $25K                    |
| Mall          | Food Court $80K, Cinema $120K, Arcade $65K, Tech Store $160K, Fashion $95K                        |
| Skyscraper    | Penthouse $1.2M, Lounge $1.6M, Helipad $2M, Observatory $1.4M, Dining $2.4M                       |
| Hotel         | Spa $12M, Head Chef $16M, Rooftop Pool $14M, Executive Lounge $18M, Casino $22M                   |
| Casino        | Poker Room $160M, Slot Floor $120M, VIP Suite $240M, Sports Book $200M, Theater $180M             |
| Airport       | Duty-Free $1.6B, Executive Lounge $2.4B, Fuel Depot $2B, Air Cargo $3.2B, Transit Hotel $1.2B     |
| Space Station | Research Lab $24B, Space Tourism $32B, Asteroid Mining $40B, Solar Array $28B, Satellite Net $36B |

---

## Crime System

Full crime RPG simulation running on `CrimeScreen`. All data in `src/data/crimes.ts`, `crimeTraining.ts`, `crewMembers.ts`, `crimeItems.ts`, `corruptOfficials.ts`.

### Level Gating

**Tab unlock:** Crime tab unlocked at **Level 10**. Before that: tab icon = 🔒, label = "Lv 10".

**Per-crime level requirements** (`minPlayerLevel` in `crimes.ts`):

| Crime           | Tier      | Min Level |
| --------------- | --------- | --------- |
| Pickpocket      | Petty     | 10        |
| Shoplifting     | Petty     | 12        |
| Mugging         | Street    | 15        |
| Car Theft       | Street    | 20        |
| Burglary        | Street    | 25        |
| Insurance Fraud | Street    | 30        |
| Drug Run        | Organized | 40        |
| Armed Robbery   | Organized | 45        |
| Casino Heist    | Organized | 50        |
| Art Theft       | Organized | 55        |
| Bank Heist      | Elite     | 60        |
| Cyber Attack    | Elite     | 65        |
| Kidnap & Ransom | Elite     | 70        |

**Locked crime card UI (CrimeScreen.tsx):**

- Outer `<View style={{ opacity: 0.40 }} pointerEvents="none">` wraps the full card
- Absolute-positioned overlay inside the card: dark backdrop `rgba(7,7,14,0.72)` + `🔒` emoji + `"Unlocks at Level X"` text in `brand[300]` color
- Card is still visible/readable but visually dimmed and fully non-interactive

### Core Stats

Four stats (0–20+ with gear): **Strength**, **IQ**, **Agility**, **Charisma**.
Each stat above crime minimum adds **+1.5%** success chance.

### Energy System

- Base max: 10 energy (upgradeable to 40 via infamy perks)
- Regens 1 energy per hour (offline too)
- Cost: 1–5 per crime attempt

### Wanted Level & Heat

- **Wanted level:** 0–5 stars — each star reduces success by 5% (cap –25%)
- **Heat meter:** 0–100 — high heat triggers random raids (cash loss)
- **"Go Dark"** mechanic: pay to reduce heat by ~35 and wanted level by 1

### Crime Tiers

| Tier      | Interval | Crimes                                           |
| --------- | -------- | ------------------------------------------------ |
| Petty     | 5 min    | Pickpocket, Shoplifting                          |
| Street    | 12 min   | Mugging, Car Theft, Burglary, Insurance Fraud    |
| Organized | 25 min   | Drug Run, Armed Robbery, Casino Heist, Art Theft |
| Elite     | 60 min   | Bank Heist, Cyber Attack, Kidnap & Ransom        |

### Crime Catalog (13 crimes)

| Crime           | Tier      | Energy | Success % | Payout Range | XP    | Infamy |
| --------------- | --------- | ------ | --------- | ------------ | ----- | ------ |
| Pickpocket      | Petty     | 1      | 78%       | $50–$600    | 10    | 1      |
| Shoplifting     | Petty     | 1      | 82%       | $100–$1,500 | 15    | 2      |
| Mugging         | Street    | 2      | 68%       | $500–$5K    | 40    | 5      |
| Car Theft       | Street    | 2      | 62%       | $2K–$18K    | 80    | 10     |
| Burglary        | Street    | 2      | 58%       | $5K–$40K    | 120   | 15     |
| Insurance Fraud | Street    | 3      | 55%       | $80K–$2M    | 200   | 25     |
| Drug Run        | Organized | 3      | 52%       | $20K–$200K  | 300   | 40     |
| Armed Robbery   | Organized | 3      | 45%       | $50K–$600K  | 400   | 60     |
| Casino Heist    | Organized | 4      | 42%       | $100K–$1.5M | 600   | 80     |
| Art Theft       | Organized | 4      | 38%       | $200K–$3M   | 800   | 100    |
| Bank Heist      | Elite     | 5      | 32%       | $500K–$15M  | 1,200 | 200    |
| Cyber Attack    | Elite     | 4      | 35%       | $1M–$25M    | 1,500 | 250    |
| Kidnap & Ransom | Elite     | 5      | 22%       | $2M–$60M    | 2,000 | 500    |

### Success Rate Formula

```
base = crime.baseSuccessRate
+ (Σ statAboveMin × 1.5%)
+ (proficiency[crimeId] × 15%)
- (policeIntel[location] × 5%, cap –30%)
- (wantedLevel × 5%, cap –25%)
+ (assignedCrew.successBonus)
clamped to [2%, 96%]
```

### Bust System & Dynamic Bail/Lawyer Costs

**`lastBustedCrimeId`** (new state field): stores the crime ID that caused the current/last bust. Saved to cloud save.

**Cost formulas (exported from gameStore.ts):**

```typescript
const TIER_BAIL_RATE = { petty: 0.5, street: 2, organized: 8, elite: 25 }

calcBailCost(crimeId, wantedLevel, hasJudge):
  base = crime.cashMax × TIER_BAIL_RATE[tier]   // e.g. pickpocket bust = $300, bank heist bust = $375M
  wantedMult = 1 + wantedLevel × 0.4            // Lv 5 = 3×
  judgeMult = hasJudge ? 0.45 : 1               // Judge bribe = 55% off
  return max($500, base × wantedMult × judgeMult)

calcLawyerCost(crimeId, wantedLevel, hasJudge):
  base = crime.cashMax × TIER_BAIL_RATE[tier] × 2.5   // 2.5× bail cost
  judgeMult = hasJudge ? 0.30 : 1                      // Judge bribe = 70% off
  return max($1000, base × wantedMult × judgeMult)
```

**Example costs at Lv-0 wanted, no judge:**

- Pickpocket bust: bail ~$300, lawyer ~$750
- Shoplifting bust: bail ~$750, lawyer ~$1,875
- Drug Run bust: bail ~$1.6M, lawyer ~$4M
- Bank Heist bust: bail ~$375M, lawyer ~$937M
- Kidnap & Ransom bust: bail ~$1.5B, lawyer ~$3.75B

### BustCard UI Component (CrimeScreen.tsx)

Replaces old `InlineBanner`. Full premium card rendered at top of Overview tab when `bustUntil > now`:

- **Header row:** Tier-specific jail emoji (🚔/🚨/⛓️/🏛️) in glowing ring, severity label (`"IN CUSTODY"` in red), severity type (`"Minor Offence"` / `"Street Crime"` / `"Serious Crime"` / `"Federal Charges"`), crime name `"Arrested for: 🏦 Bank Heist"`, live countdown timer box
- **Cost factors row:** Crime tier chip + wanted level chip + `"JUDGE BRIBED"` chip (if applies) — shows all factors affecting cost
- **Options row:** Two cards side by side:
  - `⚖️ POST BAIL` — gold gradient tint when affordable, cost shown large, `"Cuts sentence in half"` caption
  - `👔 HIRE LAWYER` — brand purple gradient tint, `"Walk free instantly"` caption
  - Both: `"Need $X more"` badge when player can't afford
- **Footer:** `"Or wait it out — timer expires automatically"`
- Gradient background tinted by crime tier color

### Dirty Money & Laundering

- Crimes generate dirty money at `crime.dirtyMoneyRatio` rate
- **Laundering** converts dirty → clean at 80% efficiency (20% fee)
- Dirty money visible in crime overview KPI strip

### Crime Proficiency

Repeated crimes at same location build mastery: Novice → Skilled (5+) → Expert (20+) → Master (50+).
Master tier = +15% success rate bonus.

### Training System (16 courses across 4 tracks)

| Track    | Course                 | Cost  | Stat Gain | Duration  | Notes               |
| -------- | ---------------------- | ----- | --------- | --------- | ------------------- |
| Strength | Basic Gym              | $500  | +1 STR    | 30 min    |                     |
| Strength | Boxing Classes         | $3K   | +2 STR    | 120 min   |                     |
| Strength | Underground Fight Club | free  | +3 STR    | varies    | 15–35% injury risk |
| Strength | Military PT            | $15K  | +4 STR    | 480 min   | Req STR 6           |
| IQ       | Hacking Course         | $2K   | +1 IQ     | 120 min   |                     |
| IQ       | Dark Web Academy       | $20K  | +3 IQ     | 480 min   |                     |
| IQ       | Elite Program          | $120K | +5 IQ     | 1,440 min |                     |
| IQ       | Psychological Ops      | $500K | +7 IQ     | 2,880 min |                     |
| Agility  | Free Running           | $300  | +1 AGI    | 20 min    |                     |
| Agility  | Parkour Academy        | $5K   | +2 AGI    | 180 min   |                     |
| Agility  | Obstacle Course        | $25K  | +4 AGI    | 480 min   | 15–35% injury risk |
| Charisma | Speech Workshop        | $1K   | +1 CHA    | 60 min    |                     |
| Charisma | Method Acting          | $8K   | +2 CHA    | 240 min   |                     |
| Charisma | Dark Psychology        | $40K  | +4 CHA    | 720 min   |                     |
| Charisma | Con Artist Mentorship  | $200K | +6 CHA    | 1,440 min |                     |

Injury: 15–35% chance on risky courses; triggers 2-hour energy penalty.

### Street Gear (Shop tab)

12 one-time permanent stat boost items (3 tiers × 4 stats).

### Crew System (8 members)

| Name         | Role       | Hire Cost     | Weekly Salary | Success Bonus | Payout Mult |
| ------------ | ---------- | ------------- | ------------- | ------------- | ----------- |
| Danny Reyes  | Lookout    | $150K | $12K  | +5%           | 1.00×        |             |
| Big Mike     | Muscle     | $600K | $50K  | +10%          | 1.05×        |             |
| Marco Velez  | Wheelman   | $1.2M | $90K  | +8%           | 1.08×        |             |
| Grace Monroe | Fixer      | $1.8M | $140K | +10%          | 1.12×        |             |
| Vera Liu     | Hacker     | $2.5M | $200K | +12%          | 1.10×        |             |
| Jin Park     | Lookout    | $5M | $350K   | +14%          | 1.05×        |             |
| El Jefe      | Mastermind | $20M | $1.5M  | +18%          | 1.25×        |             |
| The Colonel  | Mastermind | $100M | $8M   | +25%          | 1.40×        |             |

**Crew automation:** Assign crew to crimes → auto-run at tier intervals.
**Offline crew:** Auto-crimes fully simulated during offline gap.

### Loot System

Crime attempts can drop loot items with 4 rarity tiers (Common / Rare / Legendary + Crafted).
**Crafting (7 recipes):** Combine looted items into more valuable sellable goods.
**Selling:** Haggle mechanic — accept or counter-offer.

### Infamy Perks (6 purchasable)

Purchased with infamy currency: higher payouts, heat reduction, crew bonuses, reduced bust time.

### Corrupt Officials (6)

| Name            | Role              | Bribe Cost | Min Infamy | Effect                                        |
| --------------- | ----------------- | ---------- | ---------- | --------------------------------------------- |
| Ray Briggs      | Beat Cop          | $10K       | 5          | Wanted decay 1.5×                            |
| Detective Morse | City Detective    | $75K       | 30         | Police intel resets daily                     |
| Judge Webb      | Circuit Judge     | $350K      | 80         | Bust cooldown 0.5×, bail –55%, lawyer –70% |
| Chief Santana   | Chief of Police   | $2M        | 200        | Wanted level cap reduced                      |
| DA Richardson   | District Attorney | $15M       | 350        | All pending charges dropped                   |
| The Fixer       | Unknown           | $100M      | 500        | Complete criminal immunity                    |

---

## Underground Economy

### Contraband Trading (7 items)

Price simulation with mean reversion. Buy low, sell high.

| Item        | Base Price | Risk      | Min Credibility |
| ----------- | ---------- | --------- | --------------- |
| Cigarettes  | $80        | Low       | 0               |
| Black Label | $250       | Low       | 5               |
| Stolen Fuel | $400       | Medium    | 15              |
| Counterfeit | $600       | Medium    | 25              |
| Black Meds  | $1,200     | High      | 40              |
| Weapons     | High       | Very High | 60              |
| Narcotics   | Very High  | Extreme   | 80              |

### Territories (6 tiers)

Purchasable territories provide passive influence income and heat decay bonuses.

| Territory         | Influence Cost | Min Credibility | Heat Decay Bonus | Passive Income |
| ----------------- | -------------- | --------------- | ---------------- | -------------- |
| Street Corner     | 10             | 0               | +0.5             | $0             |
| Back Alley        | 40             | 10              | +1.2             | $50            |
| Dockyard          | 120            | 25              | +2.5             | $500           |
| Warehouse         | 400            | 45              | +5.0             | $3K            |
| Financial Quarter | 1,500          | 65              | +10.0            | $15K           |
| Downtown District | 6,000          | 80              | +20.0            | $80K           |

---

## Transportation System

Full logistics simulation in `TransportationScreen` (drill-down via EmpireScreen). Data in `src/data/transportation.ts`.

### Fleet Categories & Vehicles (13 vehicles)

| Category | Vehicles                                         |
| -------- | ------------------------------------------------ |
| 🚗 Road  | Taxi, Rideshare, Delivery Van, Long-Haul Truck   |
| 🚆 Rail  | Commuter Train, Freight Train, High-Speed Rail   |
| ⛵ Sea   | Ferry, Cargo Ship, Supertanker                   |
| ✈️ Air | Charter Plane, Commercial Airline, Cargo Airline |

All vehicles have 4 upgrade tiers: Base / Standard / Premium / Elite.

### CategoryFilterBar UI (TransportationScreen.tsx)

Horizontal scrollable pill filter at top of Fleet tab:

- Pills for: `ALL` / `🚗 ROAD` / `🚆 RAIL` / `⛵ SEA` / `✈️ AIR`
- Each pill shows: emoji + category label + count badge (units owned in that category)
- Active pill: colored border + background tint matching category color
- Inactive pill: muted border, `surface.bg2` background
- Count badge: colored border matching category, dark background

### Fleet Card Income Display

Cards show **proportionally attributed real income**, not naive baseIncome × count:

- `ips = transportIncomePerSec()` called once
- Raw IPS computed per fleet, scaled by `ips / rawTotal` to preserve real income distribution
- Each card shows: per-unit income + total fleet income with all multipliers applied

### Routes (11 activatable)

Network effect: each active route adds +10% to all fleet income.
Smuggling routes generate dirty money + raise heat.

### Drivers (5 specialists)

Road (+25%), Rail (+30%), Sea (+30%), Air (+35%), Smuggling (+40%).

### Transport Upgrades (7 permanent)

GPS Optimization, Fuel Optimization, Route AI, Driver Academy, Encrypted Logistics, Quantum Routing, Dark Logistics.

### Research nodes for transport (src/data/research.ts)

4 transport-specific research nodes:

- **Fleet Telematics** (T1): +15% fleet income
- **Route Optimization** (T2): +25% fleet income
- **Autonomous Fleet** (T2): +20% fleet income, –10% fleet costs
- **Hyperlogistics** (T3): +50% fleet income

### Advisors for transport (src/data/advisors.ts)

- **Diego Reyes** (CLO): +20% fleet income, –10% fleet costs ($8M hire, $90K/min salary)
- **Mei Lin Zhou** (VP Transport): +35% fleet income, +5% all income ($40M hire, $350K/min salary)

### Synergies for transport (src/data/synergies.ts)

4 transport synergy groups:

- **Logistics Network**: owns Road + Rail fleet → +15% transport
- **Trade Empire**: owns Sea + Air fleet → +20% transport
- **Urban Mobility**: owns 3+ fleet categories → +25% transport
- **Mega Logistics**: owns all 4 fleet categories → +50% transport

### Demand Events (10 timed multiplier events)

City Marathon (×3.0 Road), Fuel Crisis (×1.8 Road), Transport Strike (×2.5 Rail), Supply Chain Crunch (×3.5 All), Tourism Boom (×2.8 Air), Port Closure (×2.0 Sea), Recession (×0.5 All), Mega Sporting Event (×2.0 Air+Road), Blizzard (×2.2 Rail), Oil Spill (×0.4 Sea).

---

## Army & Warfare System (Loop 5)

Unlocked at **XP level 15** (`TAB_UNLOCK_LEVEL` in `TabBar3D.tsx`). A 4-section hub
mirroring `EmpireScreen` — landing cards drill into full-screen content — rather than
a flat inner-tab row.

### Files

| Layer | File | Notes |
|---|---|---|
| Troop catalog + counter triangle | `src/data/troops.ts` | Pure, no store |
| Combat resolution + seeded RNG | `src/data/combat.ts` (+`combat.test.ts`) | Pure, store-free, RNG injected |
| Closed-form tick math | `src/data/armyTick.ts` (+`armyTick.test.ts`) | Pure — supplies, starvation, casualty admission |
| Facility tiers (Barracks/Hospital) | `src/data/facilities.ts` | Tiers are GENERATED from curves, not hand-authored |
| Infinite-level research | `src/data/militaryResearch.ts` | Money + supplies + real time, one project at a time |
| NPC warlords + ghost PvP | `src/data/warlords.ts` | Ghosts derived deterministically from leaderboard rows |
| Store slice | `src/store/slices/armySlice.ts` | Actions validate → call pure functions → `set()` |
| Screen | `src/screens/ArmyScreen.tsx` | Hub + 4 drill-down sections, ~2,300 lines |

### Troop classes and the counter triangle

Five classes: **Enforcer** (`infantry`), **Sharpshooter** (`ranged`), **Raider** (`raider`),
**Warden** (`guard`), **Operative** (`spy`, non-combat). `COMBAT_CLASSES` excludes spy.

```
Enforcer     beats Raider
Raider       beats Sharpshooter
Sharpshooter beats Enforcer
```

A clean 3-cycle — exactly one strength and one weakness each (`COUNTER_BONUS = 1.35`,
`COUNTER_PENALTY = 0.75`). **Wardens sit outside the triangle entirely** — `COUNTER_MATRIX.guard`
is neutral in every matchup, both ways. Their identity is paid out as `WARDEN_HOME_DEFENSE = 1.30`
(combat.ts), applied ONLY when defending your own empire — stacks multiplicatively with the
existing `DEFENDER_HOME_DEFENSE = 1.20`. Bringing Wardens on a raid is a stat play, never a
counter play. `counterHint(id)` derives the strong/weak lists from the matrix — never hand-typed,
so it cannot drift when the matrix is retuned. Only Sharpshooters (`range: 3`) clear
`VOLLEY_RANGE_MIN = 2` and fire in the pre-melee volley; every other class has `range: 1` (some
reach) but does not qualify.

### Facility tiers are generated, not authored

`facilities.ts` has 10 barracks tiers and 10 hospital tiers, each computed from a curve function
(`barracksBunks(L) = round5(22·L^1.35)`, `hospitalSurvivalPct(L) = min(0.65, 0.20+0.05L)`, etc.) —
only name/icon/blurb/unlocks are hand-authored per tier. This is deliberate: a hand-typed table
drifts the moment one row is retuned, and a barracks whose capacity drops at level 6 is the kind
of bug that survives review because the table still looks plausible.

Four independent gates block a training batch — bunks, cash, supplies, AND a free queue slot —
and `maxTrainable(classId, freeBunks, cash, supplies)` returns not just the max count but WHICH
gate produced it (`'bunks' | 'cash' | 'supplies'`), so the UI can always say why a button is
disabled instead of rendering a dead-end dim control. `maxTreatable` is the hospital's mirror.

Treating a wounded troop is always cheaper (35% cash, 20% kit) and faster (60% time) than
retraining the same class from scratch — enforced by test — or the hospital would be dead weight.

### Hospital admission — survive → bed → bleed out, in that order

`survivalChance(classId, hospitalLevel, triageBonus)` is three additive terms: the hospital
tier's base rate, a per-class offset centred on `SURVIVAL_PIVOT = 0.45` (Wardens survive best,
Raiders worst), and Triage Protocols research. A casualty that survives still needs a free bed —
`admitCasualties()` in `armyTick.ts` runs survive → find-a-bed → one Rapid Evac roll if the ward
is full, and reports three DISTINCT numbers: `wounded` (admitted), `dead` (didn't survive the hit),
`bledOut` (survived, no bed, lost the evac roll). Folding `bledOut` into `dead` would hide the one
number that tells a player "upgrade the hospital" — that's why it's a separate field on
`BattleReport` and surfaced explicitly in the report modal and the offline summary.

Treated troops with no free bunk to return to land in `readyToReturn` (a `Record<CombatClassId,
number>` on the slice) rather than being silently dropped — the tick drafts them back into
`troops` automatically as bunks free up, respecting capacity exactly (see the "never exceeds
capacity while drafting" test in `armySlice.test.ts`).

### Military research — infinite levels, two curve shapes

No level cap; cost/duration grow geometrically forever (`RESEARCH_COST_GROWTH = 1.32`,
`RESEARCH_TIME_GROWTH = 1.28`, duration capped at `MAX_RESEARCH_SEC`). One project at a time
(`activeMilitaryResearch`). Three branches gated behind barracks tiers (`BRANCH_GATE`: combat@1,
logistics@4, medical@6) — the buildings interlock rather than sitting as parallel systems.

Two effect curves, and the choice between them is load-bearing:

- **`'linear'`** — `effect = perLevel × level`. Correct for anything ADDITIVE (attack, health,
  bed capacity). Unbounded; the cost curve is what holds it back.
- **`'asymptotic'`** — `effect = cap × (1 − e^(−0.08·level))`. MANDATORY for anything that
  REDUCES a quantity (training time, upkeep, march time, treatment time). A linear reducer at
  e.g. −3%/level reaches **zero training time at level 34** — free instant armies. The
  exponential form cannot reach zero at any level a player can realistically hit.

  ⚠️ In exact arithmetic the asymptotic form never reaches its cap. In **float64 it does** —
  around level ~460, `1 − exp(−x)` rounds to exactly `1.0`. The property that actually protects
  the game is `REDUCER_CAP_MAX = 0.95`: every REDUCING node's cap is enforced (by test) to be
  `< 1`, so `1 − effect` stays strictly positive even once the curve saturates. Do not "simplify"
  an asymptotic reducer back to linear, and do not rely on the exponential alone — rely on the
  capped-below-1 property.

`REDUCING_TARGETS` (a `Set<ResearchTarget>`) names which targets are reductions, purely so the
UI can render them with a minus sign (`fmtEffect` in ArmyScreen.tsx) instead of a confusing "+12%
train time" that reads like training got slower.

### Combat resolution (`combat.ts`) — pure, seeded, three phases

`resolveBattle(attacker, attackerMods, defender, defenderMods, rng)` — zero store imports, zero
`Date.now()`, RNG injected (defaults to `Math.random` only for ad-hoc callers). Three phases:

1. **Volley** — stacks with `range >= VOLLEY_RANGE_MIN` fire first, descending range order.
2. **Melee** — up to `MAX_MELEE_ROUNDS` (3), descending `speed` order each round; speed also
   grants evasion (`min(0.30, speed/(speed+40))`).
3. **Resolution** — a stalemate after 3 rounds favours the DEFENDER (ties go to whoever carried
   less risk). `DEFENDER_HOME_DEFENSE = 1.20` is an explicit stat bonus, not an ordering artifact
   — activation order alone produced an exact 50/50 split over 200 seeded mirror matches.

Every real battle (a march landing, an incoming raid, a spy mission) is seeded via
`rngForBattle(id)` in the tick — `atk:{targetId}:{returnsAt}` for marches, `raid:{windowIndex}`
for incoming raids, `spy:{targetId}:{returnsAt}` for espionage. This makes every resolution
**replayable and immune to which tick happens to land it** — verified by store-level tests that
resolve the identical mission/march twice from identical starting state and assert identical
reports. `makeRng` is splitmix32 (not an LCG — an LCG's first output barely varies by seed,
which once made an entire seeded test suite pass while testing nothing).

The War Room's win% prediction (`AttackPlanner` in ArmyScreen.tsx) runs 200 Monte Carlo trials,
ALSO seeded off `predict:{targetId}:{forceComposition}` inside a `useMemo` — so nudging a
Stepper by one unit and back returns the exact same win%, rather than a fresh random sample
jittering a few points around the true probability. Prediction only renders with tier-2+ intel;
without it the planner shows "unknown — no intel" and hides the number, which is what gives
espionage a reason to exist.

### The tick — closed-form, not a per-second loop

`tickArmy()` in `armySlice.ts` runs supplies/training/healing/marches/raids in a fixed order,
documented in-file because it's load-bearing: **research resolves FIRST** (step 0), before
anything else reads a multiplier, so a project completing inside the same window as a training
batch can't retroactively speed up work that already happened.

Supply accrual and starvation (`resolveSupplyWindow` in `armyTick.ts`) are genuinely
**closed-form** — a 1-second tick and a 1-hour foreground catch-up call the exact same function,
no separate offline branch. Surplus/drain resolve in one step; only starvation iterates (it's
self-damping — desertion lowers upkeep, changing the rate of further desertion), bucketed at 60s
and widening past 1,440 buckets so an arbitrarily long gap costs bounded work. Verified against a
stepped one-minute-at-a-time simulation over 24h (±1 unit tolerance).

`ARMY_TICK_CAP_SEC = 3600` matches `MAX_OFFLINE_SECONDS` in `useOfflineEarnings.ts` — the army
must respect the same offline cap as everything else, or a week away pays out a week of supply
production against an hour of income. `processOfflineArmy(gapSeconds)` does NOT re-simulate the
gap manually; it calls `tickArmy()` once (which resolves the whole window in closed form) and
then rolls a bounded number of discrete raid checks (`OFFLINE_RAID_ROLLS = 7`) — raids are
events, not a rate, so they don't belong in the closed-form part.

Clock safety: `elapsedSeconds(lastTick, now, cap)` returns 0 (never negative, never a bonus) if
`now < lastTick` — a device clock rolled backwards awards nothing and the anchor is pulled back
to `now` regardless, so a clock that drifted into the future doesn't silently swallow real time
afterward.

### Loot and the vault

`money` (25%) and `dirtyMoney` (40%) are lootable, scaled by the winner's `marginOfVictory` and
hard-capped by `lootCapacity` (Σ surviving attacker carry capacity — so a Warden-heavy raid wins
but hauls almost nothing). **`legalVaultBalance` is never lootable, full stop** — asserted by a
1,000-iteration forced-loss test in `armySlice.test.ts`, not just documented in prose. Never add
a raid code path that touches it.

### Ghost PvP

Real leaderboard rows become deterministic "ghost" opponents (`deriveGhostArmy` in
`warlords.ts`) — same input always derives the same army/spies/loot, so a ghost can't be
re-rolled by re-fetching and needs no server round-trip to attack. **A ghost's actual save is
never read or written** — the War Room discloses this on screen, and any future change here must
keep saying so.

### Prestige policy

Troops, wounded, `readyToReturn`, queues, supplies, and all in-flight state reset. **Barracks
level, Hospital level, and `militaryResearchLevels` are deliberately NOT reset** — same treatment
as `completedResearch` elsewhere in the game. See `PRESTIGE_RESET`-equivalent block in
`prestigeSlice.ts`.

### New-player shield (72h, anchored on `gameStartTime`)

`src/data/shield.ts` — pure, tested. A fresh account is immune to incoming NPC/warlord raids for
72 hours, anchored on `gameStartTime` (account creation — the same field ProfileModal already
uses for "days played"), not on level or Army-tab unlock, so taking your time reaching level 15
doesn't shrink the window.

- **`isShielded(gameStartTime, broken, now)`** — the boolean the tick checks.
- **`shieldUntil(gameStartTime, broken)`** — the epoch-ms timestamp, or `null` once broken. This
  is the value pushed to Supabase (`army_shield_until` on `game_saves`, exposed on the
  `leaderboard` view) — OTHER players' clients read it back to exclude a shielded account from
  their own Rival Empires ghost-target list. It has to be a plain timestamp another client's
  clock can compare against, not a boolean only this client can interpret.
- **Breaks PERMANENTLY the moment the player launches their own attack** (`armyShieldBroken` set
  `true` in `launchAttack`'s success path) — immunity while raiding freely would turn the grace
  period into risk-free farming. Espionage does NOT break it (spying risks nothing and loots
  nothing — it's a different action by design, see the Espionage section above).
- The raid-check window in `tickArmy()` still ADVANCES while shielded (`lastArmyRaidCheck`
  updates either way) — only the roll itself is suppressed — so the shield lapsing doesn't cause
  a backlog of missed windows to all roll at once.
- **Not in the prestige reset list**, deliberately, same as `gameStartTime` itself — prestiging
  doesn't refund a broken shield or restart the clock. A full account reset (SettingsScreen /
  ProfileModal) DOES reset both `gameStartTime` and `armyShieldBroken`, because that flow is
  genuinely starting over.
- Migrating an old save defaults `armyShieldBroken` to `false`, which is safe for an EXISTING
  account too: its `gameStartTime` is already well past 72h, so `isShielded()` naturally
  evaluates false the moment the save loads — no veteran account gets a surprise immunity window.

### Save schema (now v4)

- **v1→v2** added the entire slice (troops, hospital, queues, facilities, research) — a save
  from before this system simply has "no army yet," which is the correct default.
- **v2→v3** (the counter-triangle/10-tier rebalance) added `readyToReturn`, and — the actual
  point of that migration step — **remapped seven renamed research node ids**
  (`offensive_drill→weapon_calibration`, `combat_conditioning→ballistic_vests`,
  `fortification→entrenchment`, `accelerated_training→drill_instructors`,
  `mass_conscription→expanded_bunks`, `logistics_corps→quartermaster`,
  `field_medicine→field_surgery`) so a level bought under the old id isn't silently unreachable
  money. An in-flight `activeMilitaryResearch` pointing at a renamed id is retargeted too, or the
  project could never complete (the tick looks the id up in `RESEARCH_BY_ID` and finds nothing).
- **v3→v4** added `armyShieldBroken` (default `false` — see above for why that's safe for
  existing saves too).

---

## Stock Market

10 stocks. Pricing algorithm: mean reversion (0.06 reversion strength). Price bounds: 10%–1000% of base.
Dividends claimed automatically every 600s. 20-point price history per stock for charts.

| Ticker | Name        | Base Price | Volatility | Dividend  |
| ------ | ----------- | ---------- | ---------- | --------- |
| BIZX   | BizCorp     | $50        | 0.07       | 0.05%/min |
| REAI   | RealCo      | $120       | 0.05       | 0.06%/min |
| FINX   | FinBank     | $200       | 0.06       | 0.07%/min |
| LUXE   | LuxuryGroup | $350       | 0.13       | 0.04%/min |
| MEGA   | MegaCorp    | $800       | 0.09       | 0.05%/min |
| TECH   | TechVenture | $1,500     | 0.20       | 0.03%/min |
| GOLD   | GoldMine Co | $450       | 0.14       | 0.06%/min |
| SKYH   | SkyHigh Air | $600       | 0.16       | 0.04%/min |
| STRS   | StarSpace   | $2,500     | 0.24       | 0.03%/min |
| XBIT   | CryptoBit   | $80        | 0.48       | 0.02%/min |

---

## Contracts

A **rotating board of client jobs**, scaled to the player. Pure logic in
`src/data/contracts.ts` (store-free, RNG injected, `contracts.test.ts` covers it);
state and resolution in `src/store/slices/mergersContractsSlice.ts`.

### The rule the whole system rests on

**Every requirement is a DELTA measured from the moment you sign.** A contract is
a commitment to *do* something during its term, never a check that you already
did it.

This replaced a fixed catalogue of 25 one-shot contracts with absolute
requirements ("own 25 fleet units", "reach $100M net worth"), which had three
compounding problems:

1. A contract you already satisfied completed on the very next tick — most of
   the board was free money for pressing Accept, and the countdown was decoration.
2. Requirements did not scale, so a contract was either impossible or
   already-done depending on when you looked. There was no middle.
3. The catalogue drained. 25 one-shot entries and the tab went empty for the
   rest of the run.

### Metrics

| Metric | Measures | Unit |
| --- | --- | --- |
| `earn` | clean money earned | money |
| `transportEarn` | revenue booked by the fleet | money |
| `incomeGrowth` | $/s **added** to the income rate | rate |
| `buyProperties` | property units purchased | count |
| `buyFleet` | fleet units purchased | count |
| `openRoutes` | routes brought online | count |
| `stockProfit` | realised trading profit | money |

`METRIC_INFO[metric].unit` drives formatting. This is load-bearing, not
cosmetic: the old screen ran every progress value through the money formatter,
so "activate 6 routes" rendered as **"$3 / $6"**.

### Tiers

Targets come from the player's own rate: `target = rate × termSeconds × demand`.
`demand` crossing 1.0 between silver and gold **is** the difficulty curve — below
it an idle player finishes comfortably, above it they have to actually grow.

| Tier | Term | Demand | Reward | Boost | Floor |
| --- | --- | --- | --- | --- | --- |
| Bronze | 10 min | 0.60 | 5 min of income | +5% | $250 |
| Silver | 30 min | 0.85 | 20 min | +10% | $2.5K |
| Gold | 60 min | 1.05 | 50 min | +16% | $25K |
| Platinum | 120 min | 1.30 | 140 min | +25% | $250K |

Rewards are paid in **minutes of your income** (the same idiom CEO events use),
so payout can never drift out of scale with the economy. The per-tier floor is
what keeps a contract meaningful at $0/s.

Count metrics scale off holdings instead (`growthPct`, floored at `countFloor`).
`openRoutes` is capped at 4 — routes are a scarce hand-authored resource and
scaling it off holdings would ask for more lanes than the catalogue has.

### Client standing (the streak)

`contractStreak` counts consecutive completions; payout is
`reward × (1 + min(streak, 10) × 0.05)`, capping at **+50%**. Any failure —
missed deadline **or** voluntary abandon — zeroes it. Abandoning is treated
identically to failing on purpose, otherwise it would be a free escape hatch
from every contract about to expire.

### Income boost

One shared helper, `contractIncomeMult(state)` in `derived.ts`, applied to both
property and transport income. Property and fleet income used to compute this
separately, and the fleet copy applied a boost to **every** category regardless
of which one it named — a card reading "+25% sea fleet income" quietly boosted
road, rail and air too. There is now one rule ("+X% on all income") stated in
one place, so the card and the maths cannot disagree.

The exact factoring matters beyond honesty: total IPS is
`(property + transport) × contractIncomeMult`, which is what lets
`contractMetrics()` divide the boost back out. Without that, an `incomeGrowth`
contract would count its own boost as progress toward its own target and
complete the instant it was signed.

### The board

| Constant | Value |
| --- | --- |
| `CONTRACT_SLOTS` | 3 |
| `BOARD_SIZE` | 6 |
| `BOARD_REFRESH_MS` | 20 min |
| `BOARD_REROLL_COOLDOWN_MS` | 5 min |
| `RESULT_LOG_CAP` | 20 |

Generation is **seeded** (`mulberry32`), so a board cannot be re-rolled by
force-quitting, and the manual re-roll is on a cooldown for the same reason.
Tier layout is pinned (`['bronze','bronze','silver','silver','gold','platinum']`)
rather than random — random tiers produced boards that were sometimes
all-platinum (nothing a new player could take) or all-bronze (nothing worth a
slot). Templates carry a `requires` gate so a haulage contract never appears
with no fleet, and generation relaxes uniqueness before ever returning a short
board.

An accepted offer is stored **inline** (`ActiveContract extends ContractOffer`),
not referenced by catalogue id: terms are generated from your income at signing
time and must not drift. If your income triples mid-contract, the deal you
signed is still the deal you signed.

### Resolution (`checkContracts`, on the contracts tick)

Completion is checked **before** expiry, deliberately. While the app is open the
tick fires often enough that this never masks a real miss; it only matters
across an offline gap, where progress genuinely accrued during the term and the
player simply was not there to watch the bar fill. The same tick rotates the
board when it is stale — no second interval.

### ContractsTab UI (FinanceScreen.tsx)

- **Client Standing** panel: streak bar to the next bonus step, Delivered /
  Missed / Best Run / Earned, and a Ledger button opening a `Modal3D` of the
  last 20 results.
- **Active contracts**: title-first (you pick a contract, not a client), metric
  icon + requirement, progress bar formatted in the metric's own unit, countdown
  + payout + boost chips, `Abandon` behind a `ConfirmDialog` that states the
  streak cost.
- **Contract board**: rotation countdown, re-roll button, one card per offer
  with brief, terms well, and a single full-width action button.
- Countdowns live in `Countdown` / `BoardTimer` **leaves** that own the
  `useScreenNow` subscription — a clock at the top of the tab would re-render
  every card and every progress bar once a second.
- The action button follows the availability rule: `green` when signable,
  `dim` + the reason ("All Slots Signed", "Need $1.0M") when not.

### Persistence

`activeContracts`, `contractBoard`, `contractBoardRefreshAt`, `contractRerollAt`,
`contractsCompleted`, `contractsFailed`, `contractStreak`, `contractBestStreak`,
`totalContractEarnings`, `contractResults` — in `partialize`, `SAVE_KEYS` and
both reset blocks. **`SAVE_VERSION` 7 → 8.**

The v7 → v8 case is the only migration in the ladder that discards live state,
and it has to: old `ActiveContract` was `{ contractId, acceptedAt, startValue }`
pointing into a catalogue that no longer exists, so a carried-over row would be
a contract with no title, target or deadline. Progress is preserved —
`completedContractIds.length` becomes `contractsCompleted`, which is what every
consumer (goals, daily challenges, the Empire card) actually read the array for.

Prestige resets the board, in-flight contracts and the streak (targets were
scaled to an income that no longer exists); the lifetime tallies survive, like
every other `totalEarned`-style counter.

---

## Ventures

10 risk/reward investments. **Unlocked at Level 20.** Data in `src/data/ventures.ts`.

| Name              | Invest Range | Duration | Success % | Return       | Risk    |
| ----------------- | ------------ | -------- | --------- | ------------ | ------- |
| Food Truck Fleet  | $10K–$100K  | 15 min   | 80%       | 1.4×–2.2× | Low     |
| App Startup       | $50K–$500K  | 30 min   | 60%       | 2×–5×     | Medium  |
| Solar Farm        | $500K–$5M   | 60 min   | 72%       | 1.8×–3.5× | Low     |
| Biotech Research  | $200K–$2M   | 60 min   | 45%       | 3×–9×     | High    |
| Crypto Hedge Fund | $1M–$10M    | 30 min   | 38%       | 2×–15×    | Extreme |
| EV Company        | $10M–$100M  | 120 min  | 52%       | 3×–10×    | High    |
| AI Platform       | $50M–$500M  | 180 min  | 55%       | 2.5×–8×   | High    |
| Asteroid Mining   | $100M–$1B   | 360 min  | 30%       | 5×–25×    | Extreme |
| Pharma Pipeline   | $500M–$5B   | 240 min  | 62%       | 2×–5×     | Medium  |
| Quantum Tech      | $1B–$20B    | 720 min  | 22%       | 10×–60×   | Extreme |

---

## Loans

3 loan tiers, amounts calculated as percentage of current net worth.

| Loan               | Amount           | Interest Rate |
| ------------------ | ---------------- | ------------- |
| Quick Cash         | 10% of net worth | 30%           |
| Business Loan      | 25% of net worth | 20%           |
| Investment Capital | 50% of net worth | 12%           |

---

## Advisors

10 hireable advisors with recurring salaries deducted every 60s. Data in `src/data/advisors.ts`.

| Name                   | Title                  | Hire Cost                        | Salary/Min                                     | Primary Bonus |
| ---------------------- | ---------------------- | -------------------------------- | ---------------------------------------------- | ------------- |
| Alexandra Chen         | CEO                    | $500K | $10K                     | +5% all income                                 |               |
| Marcus Webb            | CFO                    | $2M | $30K                       | –8% upgrade costs, –6% property costs        |               |
| Priya Sharma           | CMO                    | $1M | $20K                       | +12% sub-business income                       |               |
| Ivan Kozlov            | CTO                    | $5M | $60K                       | –15% research costs, +4% all income           |               |
| Sofia Mendes           | CRO                    | $3M | $40K                       | Negates 25% of negative market events          |               |
| James Hartley          | Head of Acquisitions   | $10M | $120K                     | –10% property costs, +6% all income           |               |
| Yuki Tanaka            | Economist              | $25M | $250K                     | +8% income, –12% recession severity           |               |
| Amara Osei             | CDO                    | $100M | $800K                    | +15% all income, +10% stock returns            |               |
| **Diego Reyes**  | **CLO**          | **$8M** | **$90K**   | **+20% fleet income, –10% fleet costs** |               |
| **Mei Lin Zhou** | **VP Transport** | **$40M** | **$350K** | **+35% fleet income, +5% all income**    |               |

---

## Research Tree

12 standard nodes + 4 transport nodes = 16 total nodes in 3 tiers. Data in `src/data/research.ts`.

### Tier 1 (4 standard + 1 transport)

| Node                       | Effect                      |
| -------------------------- | --------------------------- |
| Accounting Fundamentals    | +10% all income             |
| Market Research            | –15% property costs        |
| Staff Training             | +20% sub-business income    |
| Lean Operations            | –15% upgrade costs         |
| **Fleet Telematics** | **+15% fleet income** |

### Tier 2 (4 standard + 2 transport)

| Node                         | Effect                                         |
| ---------------------------- | ---------------------------------------------- |
| AI Analytics                 | +25% all income                                |
| Process Automation           | +15% income, –20% all costs                   |
| Algorithmic Trading          | +50% stock dividends & returns                 |
| Supply Chain Mastery         | +50% milestone multiplier bonus                |
| **Route Optimization** | **+25% fleet income**                    |
| **Autonomous Fleet**   | **+20% fleet income, –10% fleet costs** |

### Tier 3 (4 standard + 1 transport)

| Node                     | Effect                                    |
| ------------------------ | ----------------------------------------- |
| Quantum Computing        | +100% all income                          |
| Global Network           | +60% sub-business income, –30% all costs |
| Dark Pool Trading        | +200% stock dividends & returns           |
| Economic Singularity     | +150% all income, –50% all costs         |
| **Hyperlogistics** | **+50% fleet income**               |

### Economic Phase Cycle

| Phase       | Duration | Multiplier |
| ----------- | -------- | ---------- |
| Expansion   | 180s     | ×1.20     |
| Peak        | 60s      | ×1.45     |
| Contraction | 120s     | ×0.85     |
| Trough      | 120s     | ×0.55     |
| Recovery    | 150s     | ×1.05     |

---

## Operations

8 high-risk high-reward operations. Running applies a temporary income multiplier but risks reputation damage.

| Operation            | Cost  | Duration | Payout Mult | Failure Risk |
| -------------------- | ----- | -------- | ----------- | ------------ |
| Shadow Fund          | $1M   | 120s     | ×2.0       | 12%          |
| Market Intelligence  | $5M   | 180s     | ×2.5       | 18%          |
| Corporate Mole       | $20M  | 360s     | ×3.0       | 22%          |
| Shell Network        | $100M | 600s     | ×3.2       | 20%          |
| Hostile Acquisition  | $500M | 900s     | ×3.5       | 28%          |
| Regulatory Influence | $2B   | 1,200s   | ×4.0       | 32%          |
| Market Control       | $10B  | 1,800s   | ×5.0       | 38%          |
| Ghost Corporation    | $50B  | 3,600s   | ×6.0       | 45%          |

---

## Regions

8 global regions. All bonuses stack additively: `regionBonus = 1 + Σ unlockedRegion.incomeBonus`.

| Region         | Unlock Cost | Income Bonus |
| -------------- | ----------- | ------------ |
| North America  | $50M        | +15%         |
| European Union | $200M       | +20%         |
| East Asia      | $500M       | +25%         |
| Middle East    | $2B         | +22%         |
| Southeast Asia | $5B         | +22%         |
| South America  | $15B        | +20%         |
| Africa         | $50B        | +30%         |
| Polar Hub      | $200B       | +40%         |

All 8 regions: `regionBonus ≈ 2.94×`.

---

## Prestige System

Requires `totalEarned >= $1,000,000,000`. Awards tokens + permanent ×2 income multiplier (compounds).

### Prestige Upgrade Tree (10 upgrades)

| Upgrade            | Token Cost | Effect                                               |
| ------------------ | ---------- | ---------------------------------------------------- |
| Golden Touch       | 1          | +15% income                                          |
| Scientific Legacy  | 1          | –25% research duration                              |
| Bulk Buyer         | 2          | –15% property costs                                 |
| Dynasty Seed       | 2          | +$49,500 starting cash                               |
| Respected Name     | 2          | Minimum rep 40 after reset                           |
| Diplomatic Network | 3          | –30% region unlock costs                            |
| Milestone Mastery  | 4          | +50% milestone multipliers                           |
| Dynasty Legacy     | 5          | +30% income                                          |
| Quantum Mastery    | 8          | +50% income                                          |
| Empire Eternal     | 15         | ×2 income, –25% all costs, ×1.5 milestone bonuses |

---

## Power Cards

18 cards in 4 rarity tiers with weighted draw system. 1 card per hour of active play.

### Common (weight 50): Lucky Break, Team Morale, Coffee Rush (×1.5/3min), Learning Spree, Market Whisper

### Rare (weight 25): Cash Rain, Good Press, Power Hour (×2/5min), Bull Run, Research Grant, Business School

### Epic (weight 10): Money Storm, Celebrity Status, Turbo Mode (×3/10min), Market Pump, Debt Forgiveness, Venture Jackpot

### Legendary (weight 3): Golden Hour (×5/15min), Windfall, Prestige Crystal, Dividend Tsunami, GOD MODE (×10/5min)

---

## CEO Events

14 events fire randomly every ~8 minutes minimum (4% chance per 10s tick), shown as a
forced-choice `Modal3D` on the Dashboard (no ✕, no backdrop dismiss — declining now has
real costs, so a stray tap must not be able to spend them).

**An outcome is a LIST of atomic effects (`CeoEffect[]`), never a single effect.** The
original model allowed exactly one effect per outcome, so every "gain X, pay Y" tradeoff
was written into a summary STRING and then either hand-patched into the slice with
`ev.id === '…'` checks or never implemented at all — `charity_gala`'s and
`whistleblower`'s advertised costs sat in an unreachable branch and never ran once.

Two rules keep that from coming back:

1. **The player-facing text is derived, not authored.** `describeCeoEffect()` produces both
   the label and whether it reads as a gain or a cost; the modal renders that. There is no
   summary string to drift from behaviour.
2. **`applyCeoEffects()` is pure** (`ceoEventsSlice.ts`) — no `set`, no `Date.now()`, income
   passed in — so the whole outcome table is unit-tested without a store, like `combat.ts`.
   The slice contains zero per-event branching.

Effects span the economy (`cashMinutes`, `dirtyMinutes`, `incomeSurge`, `xp`,
`prestigeTokens`, `influence`) and the **consequence systems the game already simulates**:
`reputation`, `govTrust`, `suspicion`, `heat`, `wanted`. That's the design point — taking
the money now is felt later somewhere else (tax rate, audit risk, raids), rather than being
a free lump of cash. Standing stats accumulate across all of an outcome's effects and are
clamped **once** at the end against `CEO_EFFECT_BOUNDS`; clamping per-effect would let an
outcome that both raises and lowers a stat land where the arithmetic never said.

⚠️ `suspicion`/`heat`/`wanted` are **inverted** — gaining them is the punishment. That
polarity lives in one table (`HIGHER_IS_BETTER`), not in a formatter, so "+20 suspicion"
can never render green.

**The pool recycles.** `completedCeoEventIds` is a rolling window capped at
`CEO_EVENT_RECENT_MEMORY` (6), not a permanent completion log. It used to grow forever and
was cleared by nothing — not prestige, not a full progress reset — so once a player had seen
all 10 events `drawCeoEvent` returned `null` on every roll and the feature went silently
dead for good. `drawCeoEvent` also falls back to the full catalogue when everything is
excluded, which resurrects saves already carrying an exhausted list with no migration.

Four events (`cartel_offer`, `customs_officer`, `political_favor`, `insider_tip`)
deliberately bridge the legitimate empire and the criminal one — they're the main path that
puts clean-empire decisions onto the heat/wanted/dirty-money state, and `political_favor` is
a rare second faucet for `influence`.

---

## Black Market

**Unlocked at Level 35.** 6 deal types, 3 deals refreshed every 5 minutes.

| Deal Type         | Benefit                              |
| ----------------- | ------------------------------------ |
| Cash Drop         | 2–5 min income paid out immediately |
| Stock Dump        | 10–50 discounted shares             |
| Reputation Boost  | +10 to +25 rep                       |
| Research Skip     | Complete active research instantly   |
| Property Discount | 20–40% off next property            |
| Income Surge      | ×2–×4 income for 3–10 min        |

---

## Auctions

**Unlocked at Level 50.** 8 item types, 5-minute auction duration, 10-minute cooldown. Data in `src/data/auctions.ts`.

### Auction Item Types

| Type                   | Payload                      | Effect                                                        |
| ---------------------- | ---------------------------- | ------------------------------------------------------------- |
| cash_package           | 20–60 min income            | Instant cash                                                  |
| income_surge           | ×3–×5 for 1–2h           | `addSurge(mult, durationMs)`                                |
| stock_bundle           | 50–150 shares               | Top-performing stock shares                                   |
| prestige_tokens        | 2–3 tokens                  | `prestigeTokens += payload`                                 |
| rep_mega               | +25 to +45 rep               | Instant reputation                                            |
| research_data          | completes research           | Instant active research completion                            |
| global_rush            | ×1.5–×2.5 for 2h          | `addSurge(mult, 2h)`                                        |
| **income_asset** | **IPS boost × hours** | **Cash lump sum on win: `ipsBoost × 3600 × hours`** |

**`income_asset` encoding:** `payload = Math.round(ipsBoost × 100) × 1000 + hours`
Decode: `ipsBoost = Math.floor(payload / 1000) / 100`, `hours = payload % 1000` (12–72h range).

### NPC Bidders

15 named NPC bidders in `NPC_BIDDER_NAMES` (exported from `auctions.ts`):
Viktor M., Chen Corp., Rival Inc., Anonymous, The Cartel, DarkHorse LLC, Sovereign Fund, Ghost Bidder, Iron Capital, RedLine Co., OmniCorp, Nexus Capital, The Syndicate, BlackRock LLC, Phantom Bid.

Bidder names displayed in live feed and outbid banner.

### AuctionTab UI (FinanceScreen.tsx) — full redesign

- **Stats strip:** Won / Status (LIVE 🔴 or WAITING) / Next In — 3-cell row
- **No auction:** Gold gradient staging card, auction house emoji, countdown with progress bar, `"⚡ START AUCTION"` gold button when ready
- **Live auction:**
  - Status banner: green `"✓ YOU'RE WINNING — $X"` or red `"⚠ OUTBID — [NPC Name] at $X"`
  - Item card: emoji (60×60), name, type badge chip, `"EST. VALUE $X"` chip, full description
  - `income_asset` items show teal highlight box: `"⚡ +$X/s for Yh"` + `"TOTAL: $Z"`
  - Timer bar: remaining time with color transition (gold → yellow → red as urgent)
  - **Quick bid buttons:** `[+5%]  [+10%]  [+25%]  [+50%]` — each shows resulting amount below label, disabled + dimmed if player can't afford, `PressableScale` with brand gradient tint
  - Custom bid text input below quick buttons (separate from bid action)
  - Full-width gold gradient `BID` button (disabled when custom amount invalid)
  - **Live bid feed:** Last 5 bids, player bids in brand color, NPC bids in muted, 8px colored dot indicator

---

## Daily Challenges

21 definitions seeded by date; 3 drawn per day. Easy/Medium/Hard tiers. Rewards $300–$60M + XP.

---

## Goals

30 lifetime goals. Categories: Total Earned, Net Worth, Income Rate, Properties, Sub-Businesses, Upgrades, Stock Trading. Do not reset on prestige.

---

## Synergies

11 synergy groups. Data in `src/data/synergies.ts`. Active when all required property/fleet types owned simultaneously.

**Property synergies (7):**

- Urban Growth (Apartment + Office): ×1.10
- Commercial Hub (Mall + Skyscraper): ×1.20
- Resort Complex (Hotel + Casino): ×1.35
- Global Travel Hub (Hotel + Airport): ×1.30
- Mega City (4 types): ×1.50
- Intergalactic Empire (Airport + Space Station): ×1.60
- Total Domination (all 8 core types): ×3.00

**Transport synergies (4):**

- Logistics Network (Road + Rail fleet): +15% fleet income
- Trade Empire (Sea + Air fleet): +20% fleet income
- Urban Mobility (3+ fleet categories): +25% fleet income
- Mega Logistics (all 4 categories): +50% fleet income

---

## Rivals & Leaderboard

7 dynamic NPCs (rivals.ts): Penny Walsh, Victor Mallory, Diana Crown, Kai Digital, Omar Al-Rashid, Sofia Krebs, Rex Ironwood.

**Note:** LeaderboardScreen currently uses 20 static rival entries, not `getRivalNW()` from rivals.ts.

Tier system: Legend (1st) → Elite (2–3) → Diamond (4–5) → Platinum (6–10) → Gold (11–15) → Silver (16–18) → Bronze (19+).

---

## Cloud Save & Auth

### Supabase

- **Project URL:** `https://jdufheeprissdcobwuuo.supabase.co`
- **Tables:** `game_saves` (RLS — users read/write own row), `leaderboard` view (public read, top 100)
- **Conflict resolution:** Compare `total_earned`; higher wins
- **Auto-push:** Every 5 minutes + on AppState background/inactive
- **For OAuth:** Redirect URL `businessempire://auth/callback` must be whitelisted in Supabase dashboard

### Account Deletion (Play/App Store compliance)

**Why a backend is required:** The Supabase JS client cannot delete an `auth.users` row — that requires the service-role key which must never be in the client bundle. A Supabase Edge Function acts as the trusted intermediary.

**Edge Function:** `supabase/functions/delete-account/index.ts`

- `POST /functions/v1/delete-account` with `Authorization: Bearer <access_token>`
- Verifies JWT server-side via `anonClient.auth.getUser()` — rejects forged tokens
- Creates an admin client with `SUPABASE_SERVICE_ROLE_KEY` (env var, never client-visible)
- Deletes `game_saves` row, `profiles` row, then `auth.users` row (in that order)
- Idempotent: "User not found" on admin delete is treated as success
- CORS preflight handled; returns `{ success: true }` or `{ error: string }`

**Deploy command:**

```bash
supabase functions deploy delete-account --project-ref jdufheeprissdcobwuuo
# Set the secret in dashboard: Settings → Edge Functions → Secrets
# SUPABASE_SERVICE_ROLE_KEY=<your service role key>
```

**`authStore.deleteAccount()` (authenticated path):**

1. `supabase.auth.getSession()` → get `access_token`
2. `fetch(SUPABASE_URL/functions/v1/delete-account, { Authorization: Bearer ... })`
3. On success: `AsyncStorage.removeItem('business-empire-v2')` + `removeItem('onboarding_done')`
4. `useGameStore.persist.rehydrate()` — resets in-memory store to defaults from now-empty storage
5. `supabase.auth.signOut()` — clears Supabase tokens
6. `set({ session: null, user: null })` — App.tsx routes to AuthScreen
7. Throws on network/server error → SettingsScreen shows error toast

**`authStore.eraseLocalData()` (guest path):**

- Same steps 3–6, no server call.
- Shows in SettingsScreen as "Erase Local Progress" row (different label + single confirm dialog).

**SettingsScreen delete flow (authenticated):**

- Two-step confirmation to prevent accidental taps:
  1. `ConfirmDialog variant="warning"` — "Delete your account?" with Continue / Cancel
  2. `ConfirmDialog variant="danger"` — "Are you absolutely sure?" with "Delete Forever" / Go Back
- Loading overlay (`ActivityIndicator`) disables scrollview interaction during the async call
- Success: toast + App routes to AuthScreen; Failure: error toast, user stays in Settings
- Row is disabled while `deleting === true`

**SettingsScreen erase flow (guest):**

- Single `ConfirmDialog variant="danger"` — "Erase all progress?"
- Same loading overlay and toast feedback

**Data Safety form — public deletion page (template):**

> **How to delete your Business Empire account and data**
> You can delete your account and all associated data at any time from within the app: open the app → Settings → Account → Delete Account, then confirm twice. Deletion is immediate and permanent — your save data, profile, and sign-in credentials are removed from our servers within seconds and cannot be recovered. Alternatively, email us at [SUPPORT_EMAIL] with the subject "Delete my account" and include the email address you signed in with; we will complete the deletion within 30 days. Guest players (no account) can erase local device data via Settings → Account → Erase Local Progress.

### OAuth flow

1. `handleOAuth(provider)` → `supabase.auth.signInWithOAuth({ skipBrowserRedirect: true })`
2. `WebBrowser.openAuthSessionAsync(data.url, redirectUri)` opens browser
3. Google/Apple completes → redirects to `businessempire://auth/callback#access_token=...`
4. `Linking.addEventListener` in App.tsx fires → `handleAuthDeepLink` → `supabase.auth.setSession` → `authStore.setSession`
5. `onAuthStateChange` listener also fires as safety net

- `detectSessionInUrl: false` in supabase.ts (correct for React Native — manual deep link parsing instead)

---

## Design System

### Color tokens (`tokens.ts` — primary)

```typescript
// Surfaces
surface.bg0    = '#0A0B10'       // deepest background
surface.bg1    = '#13141F'       // card surface
surface.bg2    = '#1C1D2E'       // raised card
surface.bg3    = '#252639'       // chip / input background

// Legacy aliases (also valid)
bg.base = '#07070E', bg.card = '#14141F', bg.cardElevated = '#1C1C2E', bg.chip = '#252639'

// Brand (purple)
brand[300] = '#A78BFA', brand[500] = '#7C3AED', brand[700] = '#5B21B6'
brand.tint = 'rgba(124,58,237,0.12)', brand.glow = 'rgba(124,58,237,0.30)'

// Gold (currency / achievement only)
gold.base = '#F59E0B', gold.bright = '#FBBF24'
gold.soft = 'rgba(245,158,11,0.15)', gold.tint = 'rgba(245,158,11,0.08)'
gold.glow = 'rgba(245,158,11,0.30)'

// Semantic
semantic.positive / success = '#10B981'
semantic.negative / danger  = '#EF4444'
semantic.warning            = '#F59E0B'
semantic.info               = '#3B82F6'
semantic.dangerTint         = 'rgba(239,68,68,0.12)'
semantic.warningTint        = 'rgba(245,158,11,0.12)'

// Text
text.primary   = '#F1F5F9'   // all body/title text
text.secondary = '#94A3B8'   // secondary labels
text.muted     = '#64748B'   // hints, captions
text.disabled  = '#3A3F5C'   // disabled states
text.inverse   = '#0A0B10'   // on bright buttons

// Section accents
accent.home.main      = '#7C3AED'   // Dashboard — purple
accent.empire.main    = '#EC4899'   // Empire — pink
accent.portfolio.main = '#14B8A6'   // Portfolio — teal
accent.hq.main        = '#3B82F6'   // HQ — blue
accent.crime.main     = '#EF4444'   // Crime — red
```

### Spacing (4-pt scale)

```typescript
space.xs=4, space.sm=8, space.md=12, space.base=16, space.lg=20, space.xl=24, space.xxl=32
// Numeric: space[1]=4, [2]=8, [3]=12, [4]=16, [5]=20, [6]=24
```

### Typography

```typescript
TY.micro  → fontSize 10, label text
TY.caption → fontSize 12
TY.body    → fontSize 14
TY.h3      → fontSize 16, emphasized body
TY.h2      → fontSize 20
TY.h1      → fontSize 28
TY.w600 / w700 / w900  → fontWeight strings
```

**Rule:** All monetary + timer values use `fontVariant: ['tabular-nums']` — prevents layout jitter.

### Radius

```typescript
radius.sm=8, radius.md=12, radius.lg=16, radius.pill=radius.full=999
```

### Motion tokens (`motion.ts`)

```typescript
duration.fast=150, duration.input=200, duration.base=250, duration.slow=400, duration.idle=1800
spring.snappy = { damping:20, stiffness:400 }
spring.smooth = { damping:18, stiffness:220 }
spring.gentle = { damping:15, stiffness:140 }
shakeDurations = [55, 55, 45, 45, 35]   // error shake sequence
```

### Haptics (`haptics.ts`)

Never import `expo-haptics` directly:

```typescript
haptics.tap()       // ImpactFeedbackStyle.Light    — button presses
haptics.success()   // NotificationFeedbackType.Success — purchases, completions
haptics.error()     // NotificationFeedbackType.Error   — failures, errors
haptics.heavy()     // ImpactFeedbackStyle.Heavy    — major milestones
```

### Visual patterns

- **`PressableScale`** — wraps every tappable card/button, scales to 0.96 on press
- **`LinearGradient`** — hero sections, primary buttons (gold gradient), card accents. Never use `'transparent'` — always `'rgba(0,0,0,0)'`
- **Glassmorphism** — `GlassCard` component, card borders at `rgba(255,255,255,0.06)`
- **`GlowBlob`** — absolute-positioned colored circle behind card headers (crime screen)
- **One hero gradient per screen** — each tab has one `LinearGradient`-decorated hero element

---

## UI Component Library

All in `src/components/ui/`. Import from `'../components/ui'`.

### Core components

| Component                       | Purpose                                                     | Key props                                                                                                                                   |
| ------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `ScreenHeader`                | Tab screen header                                           | `variant: 'root'                                                                                                                            |
| `InlineBanner`                | Persistent state indicator                                  | `severity`, `icon`, `title`, `subtitle`, `countdownEndsAt`, `actions[]`                                                         |
| `EventModal`                  | Decision modal (CEO events, market events)                  | `visible`, `onClose`, `icon`, `title`, `description`, `accentColor`, `actions[]`                                              |
| `ConfirmDialog`               | Destructive confirmation                                    | `variant: 'danger'                                                                                                                          |
| `Button`                      | Standard button                                             | `label`, `variant: 'primary'                                                                                                              |
| `PressableScale`              | Scale-on-press wrapper                                      | `onPress`, `disabled`                                                                                                                   |
| `SegmentedTabs`               | Inner tab bars (underline style —**not pill style**) | `tabs[]`, `active`, `onChange`, `accentColor`, `scrollable`                                                                       |
| `BuyMultiplierSelector`       | ×1/×5/×10/MAX selector                                   | Always use this — never implement inline                                                                                                   |
| `AmountText`                  | Currency display                                            | `value`, `size`, `mode`, `showSign`                                                                                                 |
| `StatTile` / `StatChip`     | KPI metric displays                                         |                                                                                                                                             |
| `SectionHeader`               | Section divider with optional right action                  |                                                                                                                                             |
| `AppBottomSheet`              | Reanimated gesture-driven sheet                             |                                                                                                                                             |
| `ProgressBar`                 | Progress bar                                                | Note: incompatible with Reanimated shared values                                                                                            |
| `EmptyState`                  | Standardized empty state                                    | `icon`, `title`, `subtitle`, optional CTA                                                                                             |
| `Skeleton` / `SkeletonList` | Loading placeholders                                        |                                                                                                                                             |
| `GlassCard`                   | Glassmorphism card with blur                                |                                                                                                                                             |
| `ParticleBackground`          | Ambient particle animation                                  | Hero sections                                                                                                                               |
| `SettingsRow`                 | Single settings list row                                    | `label`, `subtitle`, `labelColor`, `rightSlot: { type: 'switch'\|'value'\|'chevron'\|'none' }`, `onPress`, `isFirst`, `disabled` |
| `SettingsSection`             | Titled card group wrapping rows                             | `title`, `children`                                                                                                                     |

---

## Feedback System

### Toasts (`useToast`)

```typescript
const toast = useToast();
toast.show({ variant: 'success' | 'error' | 'info' | 'warning', title, subtitle? });
```

**Never use `Alert.alert`** — always `useToast()` for notifications.

**Usage across screens:**

| Action                 | Variant | Title                | Subtitle                  |
| ---------------------- | ------- | -------------------- | ------------------------- |
| Property bought        | success | Property name        | Income change             |
| Not enough money       | error   | "Insufficient funds" | Amount needed             |
| Contract accepted      | success | "Contract Accepted"  | Contract name             |
| Contract completed     | success | "Contract Complete"  | Reward amount             |
| Contract abandoned     | warning | "Contract Abandoned" | —                        |
| Bail posted            | success | "Bail Posted"        | "Sentence cut in half"    |
| Charges dropped        | success | "Charges Dropped"    | "Your lawyer got you out" |
| Can't afford bail      | error   | "Insufficient Funds" | Amount needed             |
| Can't afford lawyer    | error   | "Insufficient Funds" | Amount needed             |
| Crime success          | success | Crime name           | Payout amount             |
| Crime failed (bust)    | error   | "Busted!"            | Tier + cooldown           |
| Crime failed (slipped) | warning | "Close Call"         | —                        |
| Training started       | info    | Course name          | Duration                  |
| Crew hired             | success | Crew name            | —                        |
| Research complete      | success | Node name            | Effect summary            |
| Prestige triggered     | success | "Empire Reborn"      | New multiplier            |
| Auction bid placed     | success | "Bid Placed"         | Current bid amount        |
| Auction won            | success | "Auction Won"        | Item name                 |
| Venture succeeded      | success | —                   | Return amount             |
| Venture failed         | error   | —                   | Loss amount               |

### Haptic triggers

| Action                              | Haptic                |
| ----------------------------------- | --------------------- |
| Buy property / fleet                | `haptics.tap()`     |
| Major purchase (enterprise, region) | `haptics.success()` |
| Power card activated                | `haptics.heavy()`   |
| Crime attempt                       | `haptics.tap()`     |
| Crime bust                          | `haptics.error()`   |
| Prestige                            | `haptics.heavy()`   |
| Goal completed                      | `haptics.success()` |
| Error/can't afford                  | `haptics.error()`   |
| Tab switch                          | `haptics.tap()`     |

### Modals

| Modal                      | Trigger                                       | Contents                                                      |
| -------------------------- | --------------------------------------------- | ------------------------------------------------------------- |
| `AchievementToast`       | Global overlay — fires on achievement unlock | Achievement name, emoji, description, dismisses automatically |
| `OfflineEarningsModal`   | Once on hydration if gap > threshold          | Offline duration, earnings amount, crew auto-crime results    |
| `DailyBonusModal`        | On login if bonus ready                       | Day streak, reward breakdown                                  |
| `PowerCardModal`         | Power card drawn                              | Card display, ACTIVATE button                                 |
| `PrestigeModal`          | Prestige button (HQ)                          | Confirmation, new multiplier preview, token reward            |
| `PropertyDetailModal`    | Tap property card                             | Sub-businesses, upgrade button, enterprise merge              |
| `ProfileModal`           | Avatar tap in screen header                   | Stats, sign out, account actions                              |
| CEO Event (`EventModal`) | `activeCeoEvent !== null` on Dashboard      | Event description, Accept / Decline with consequence preview  |
| `ConfirmDialog`          | Destructive actions                           | title, description, confirm/cancel — `variant: 'danger'      |

### InlineBanner

Persistent non-dismissible state indicators (not toasts). Used for:

- Crime tab: **Bust countdown** (timer shows with bail/lawyer actions) — **replaced by `BustCard` component**
- Crime tab: **Witness window** (countdown + pay/intimidate/ignore options)
- Finance: **Loan overdue** warning
- Dashboard: **Market event active** (positive or negative)
- Dashboard: **Income surge active** (timer + multiplier)

### FloatingNumbers

`FloatingNumbersContext` — `+$X` animated number pops up over the game screen on income events. Floats upward, fades out.

---

## Screen-by-Screen UI Details

### AuthScreen (`src/screens/AuthScreen.tsx`) — redesigned

**Hero section (top 46% of screen):**

- Deep dark gradient: `['#07070E', '#0E0820', '#1A0840', '#21054A']` + brand/gold glow overlay
- Central crown emblem (👑) in 90×90 rounded ring with `gold.base + '35'` border + gradient fill
- Ambient glow orb behind emblem (brand purple radial)
- 3 floating `StatOrb` components animating with staggered float loops (0/700/1400ms delays):
  - "Top Net Worth $98.6B" — gold color
  - "Empire Rank #1,247" — brand[300] color
  - "Tycoons Online 2.4M" — semantic.positive color
- `"BUSINESS EMPIRE"` eyebrow in gold, 11px, letterSpacing 3, uppercase
- Hero title: 38px bold (changes by mode: "Welcome Back, Tycoon" / "Build Your Empire" / "Reset Password")
- Hero subtitle: rgba white 50% opacity

**Form card (bottom ~54%, slides up over hero):**

- `surface.bg1` background, `borderTopLeftRadius/RightRadius: 28`, `borderTopColor: border.default`
- Drag notch indicator: 40×4px centered at top
- Mode switcher: `ModeTabs` — custom component, gold `LinearGradient` fill on active tab, black text on gold background, muted text on inactive
- **Field component** (`fi.*` styles):
  - Icon on left (17px), animated border color + background tint on focus
  - Container: 1.5px border, `radius.md`, `paddingHorizontal:14, paddingVertical:13`
  - Focused state: border → `gold.base`, background → `gold.base + '0E'` (subtle gold tint)
  - Field label above input: 11px, uppercase, letterSpacing 0.8 (e.g. "Email", "Password", "Empire Name")
  - Show/hide password toggle (eye/eyeOff icon) on right
- Error banner: `semantic.negative + '10'` background, `semantic.negative + '35'` border, ⚠️ emoji + text
- Info banner: `semantic.positive + '10'` background, ✅ emoji + text
- Primary CTA: gold gradient `LinearGradient` pill, black bold text with emoji prefix (→ Sign In / 🚀 Create Account / 🔑 Update Password)
- Social buttons: emoji + label, `borderWidth: 1.5`, `surface.bg2` background
- Guest button: brand-tinted `LinearGradient` background + purple border, emoji icon, `PressableScale`
- Error shake: `shakeAnim` `Animated.Value`, `shakeDurations = [55,55,45,45,35]` sequence

### CrimeScreen — BustCard

See [Bust System &amp; Dynamic Bail/Lawyer Costs](#bust-system--dynamic-baillawyercosts) above.

Key visual: gradient background tinted by crime tier color, two side-by-side option cards (Post Bail / Hire Lawyer) with gold/brand tints respectively, factors row showing crime tier + wanted level + judge status.

### FinanceScreen — AuctionTab

See [Auctions](#auctions) above for full UI detail.

### TransportationScreen — CategoryFilterBar

See [Fleet Categories &amp; CategoryFilterBar UI](#categoryfilterbar-ui) above.

### FinanceScreen — LockedFeature

See [Level System](#level-system) above.

### SettingsScreen (`src/screens/SettingsScreen.tsx`)

Accent: `accent.portfolio.main` (#14B8A6 teal). Accessible from Portfolio tab or any nested navigator via `onBack` prop.

**Header:** `ScreenHeader variant="nested"` when pushed with `onBack`, `variant="root"` when rendered as a tab.

**Five sections built with `SettingsSection` + `SettingsRow`:**

| Section            | Rows                                                                    | Right slot              |
| ------------------ | ----------------------------------------------------------------------- | ----------------------- |
| **Audio**    | Music, Sound Effects                                                    | `switch`              |
| **Gameplay** | Haptic Feedback, Reduced Motion, Analytics                              | `switch`              |
| **Account**  | Signed-in email / Guest label, Sign Out, Delete Account                 | `none` / `chevron`  |
| **Data**     | Offline Efficiency (1.25%), Restore from cloud, Upload now, Last synced | `value` / `chevron` |
| **About**    | App Version, Privacy Policy, Terms, Rate this game, Contact Support     | `value` / `chevron` |

**State wired:**

- `musicEnabled`, `sfxEnabled`, `hapticsEnabled`, `reducedMotion`, `analyticsConsent` — all in `gameStore`, persisted + synced.
- Haptics off = `haptics.ts` no-ops all calls immediately (no-op gate checks `hapticsEnabled` at call time via lazy `useGameStore.getState()`).

**Destructive actions:**

- Sign Out → `ConfirmDialog variant="warning"` → `authStore.signOut()`
- Delete Account (auth) → two-step: `ConfirmDialog warning` → `ConfirmDialog danger ("Delete Forever")` → `authStore.deleteAccount()` (calls Edge Function)
- Erase Local Progress (guest) → single `ConfirmDialog danger` → `authStore.eraseLocalData()`
- Loading overlay disables UI during async deletion; error toast on failure

**Cloud data rows:**

- "Restore from cloud" → calls `pullSave(userId)` → success/info/error toast
- "Upload save now" → calls `pushSave(userId)` → success/error toast
- Disabled while `syncStatus === 'saving'` or no logged-in user
- "Last synced" → formatted relative timestamp from `useSyncStore.lastSaved`

**App version:** Reads `'1.0.0'` static string; switch to `expo-constants` once installed (`npx expo install expo-constants`).

**Link rows** open via `Linking.openURL`; failures show error toast. Privacy/Terms/Support URLs are TODO placeholders.

---

## Game State Shape

Key new fields added to Zustand store:

```typescript
// Level gating
// (no new state — level computed from existing xp via getPlayerLevel())

// Crime bust tracking
lastBustedCrimeId: string   // crimeId that caused current/last bust — persisted to cloud

// Transport (existing, documented for clarity)
ownedFleets: Record<string, { count: number; upgradeLevel: number }>
activeRoutes: string[]
fleetSubUpgrades: Record<string, string[]>   // fleet id → array of sub-upgrade ids
```

Full state shape reference:

```typescript
// Core economy
money: number, totalEarned: number
netWorth(): number           // computed
incomePerSecond(): number    // computed, O(n) uncached

// Progression
xp: number
// level: computed via getPlayerLevel(xp) = Math.floor(xp/500)+1
reputation: number (0–100), prestigeTokens: number
prestigeMultiplier: number, prestigeCount: number

// Properties + sub-businesses
ownedProperties: Record<string, { count; upgradeLevel; hasManager; isEnterprise }>
ownedSubBusinesses: Record<string, { level }>
purchasedUpgrades: string[]

// Stocks
stockPrices: Record<string, { price; history: number[] }>   // 20-pt history
stockHoldings: Record<string, number>
stockAvgCost: Record<string, number>
totalStockProfit: number

// Finance
loans: ActiveLoan[], activeContracts: ActiveContract[], activeVentures: ActiveVenture[]
completedContractIds: string[], enterprises: string[]

// HQ
completedResearch: string[], activeResearch: { id; startTime } | null
hiredAdvisors: string[], unlockedRegions: string[]
activeOperations: ActiveOperation[]

// Crime
crimeStats: { strength; iq; agility; charisma }
crimeEnergy: number, crimeMaxEnergy: number
wantedLevel: number (0–5), heat: number (0–100)
dirtyMoney: number, infamy: number
bustUntil: number (ms timestamp), lastBustedCrimeId: string   // NEW
crimeProficiency: Record<string, number>
policeIntel: Record<string, number>
crimeInventory: LootItem[]
hiredCrew: string[], assignedCrewCrimes: Record<string, string>
activeTraining: { id; startTime } | null
bribedOfficials: string[]
witnessCount: number, witnessWindow: number

// Transportation
ownedFleets: Record<string, { count; upgradeLevel }>
activeRoutes: string[], hiredTransportDrivers: string[]
transportUpgrades: string[], activeSmugRoutes: string[]
fleetSubUpgrades: Record<string, string[]>

// Underground
territoryIds: string[], contrabandHoldings: Record<string, number>
contrabandPrices: Record<string, { price; history }>
influence: number

// Events + surges
activeCeoEvent: CeoEvent | null, lastCeoEventTime: number
activeSurges: { mult; expiresAt }[]
marketEvent: MarketEvent | null

// Power cards
lastPowerCardTime: number, powerCardActiveSec: number, drawnPowerCards: string[]

// Black market + auctions
blackMarketDeals: BlackMarketDeal[], blackMarketRefreshAt: number
activeAuction: Auction | null, auctionWonCount: number, lastAuctionEnd: number

// Challenges + goals
dailyChallenges: Challenge[], activeChallenges: ActiveChallenge[]
completedChallengeIds: string[], claimedGoalIds: string[]

// Meta
lastTickTime: number, gameStartTime: number
dailyStreak: number, lastDailyBonus: number
_hasHydrated: boolean
```

---

## Tab Badge Logic

Computed by `useTabBadges.ts`:

| Tab       | Badge Source          | Condition                                                |
| --------- | --------------------- | -------------------------------------------------------- |
| Home      | Daily bonus           | `isDailyBonusReady()`                                  |
| Home      | Power card            | `powerCardActiveSec` threshold                         |
| Home      | CEO event             | `activeCeoEvent !== null`                              |
| Empire    | Affordable properties | Any unowned property affordable                          |
| Empire    | Open contract slots   | `activeContracts.length < 3` + new contracts available |
| Portfolio | Unclaimed goals       | Any completed goal not in`claimedGoalIds`              |
| HQ        | Completed research    | `activeResearch` complete                              |
| HQ        | Completed operations  | Any`activeOperations` elapsed ≥ duration              |

---

## formatMoney Utility

`src/utils/formatMoney.ts`:

| Function            | Output                  | Use                       |
| ------------------- | ----------------------- | ------------------------- |
| `formatMoney(n)`  | `$1.23M`              | All money display         |
| `formatIPS(n)`    | `+$4.56K/s`           | Income per second         |
| `formatDelta(n)`  | `+$789` or `−$789` | P&L, change               |
| `formatNumber(n)` | `1.23M`               | Non-currency (XP, counts) |

**Suffixes:** K / M / B / T / Qa / Qi / Sx / Sp / Oc / No / Dc + scientific fallback.
**Token aliases:** `fmt = formatMoney`, `fmtIPS = formatIPS`, `fmtMult = (n) => \`${n}×\``— exported from`tokens.ts`.

---

## Save Versioning & Migration

### Files

- **`src/store/saveMigration.ts`** — single source of truth; pure function, no React deps
- **`src/store/gameStore.ts`** — imports `SAVE_VERSION`/`migrateSave`; wires `version`+`migrate` into persist config
- **`src/hooks/useCloudSync.ts`** — runs `migrateSave` on cloud blobs before `setState`
- **`src/components/ui/Toast.tsx`** — adds `showToastImperative` escape hatch for non-React callers

### Version constant

```typescript
// src/store/saveMigration.ts
export const SAVE_VERSION = 4;   // bump here when you add a new persisted field
```

`SAVE_VERSION` is the only place this number lives. Both the local persist middleware (`version: SAVE_VERSION`) and cloud pull (`raw.saveVersion`) read it from here.

### `migrateSave(persisted, fromVersion)` — pure function

```typescript
export function migrateSave(
  persisted: Record<string, unknown>,
  fromVersion: number,
): Record<string, unknown>
```

- Treats missing/NaN version as v0 (all pre-versioning saves).
- `switch (true)` with `case v < N` fallthrough — each case upgrades one version step.
- Never throws — always returns a valid object. Missing fields get safe defaults.
- Always stamps `s.saveVersion = SAVE_VERSION` on exit.

### How to add a new persisted field (checklist)

1. Add the field to `GameState` interface in `gameStore.ts`.
2. Add a default value in the initial state object.
3. Add the field to `partialize(state)` in the persist config.
4. Add the exact same key to `SAVE_KEYS` in `src/hooks/useCloudSync.ts` — `partialize` and
   `SAVE_KEYS` must be a field-for-field match. A field missing from `SAVE_KEYS` saves locally
   but never reaches the cloud, silently, with no error anywhere. (This happened for real: an
   entire audit found Crime, Transportation, Underground, Legal/Tax, and Challenges — plus
   settings/profile and history logs — saved locally but never synced. Fixed by making the two
   lists mirror each other field-for-field.)
5. Bump `SAVE_VERSION` by 1 in `saveMigration.ts`.
6. Add a `case v < N` block in `migrateSave` that sets the new field to its default if undefined.
7. (Cloud auto-handled) `pullSave` already runs `migrateSave` before `setState`.

### Local persist wiring (gameStore.ts persist config)

```typescript
{
  name: 'business-empire-v2',
  version: SAVE_VERSION,          // tells Zustand the current schema version
  migrate: (persistedState, fromVersion) => {
    try { return migrateSave(persistedState as Record<string, unknown>, fromVersion); }
    catch { return {}; }          // empty → merge() fills all defaults from current state
  },
  ...
}
```

Zustand's `persist` middleware calls `migrate` whenever the stored version < current. If `migrate` throws or returns `{}`, the existing `merge()` function in the config fills all array/object fields from current defaults — no crash.

### Cloud pull migration (useCloudSync.ts)

```typescript
const raw = data.save_data as Record<string, unknown>;
const fromVersion = typeof raw?.saveVersion === 'number' ? raw.saveVersion : 0;
const migrated = migrateSave(raw, fromVersion);
useGameStore.setState(migrated as object);
```

If `migrateSave` throws: local state is kept untouched, a non-blocking warning toast fires:
`"Save reset — could not load previous progress"`.

### `showToastImperative` (Toast.tsx)

Module-level escape hatch for showing toasts from async functions outside React:

```typescript
import { showToastImperative } from '../components/ui';
showToastImperative({ variant: 'warning', title: 'Save reset — could not load previous progress' });
```

`ToastProvider` registers a ref to its `show` callback on mount; `showToastImperative` calls it if set, silently no-ops if the provider isn't mounted yet.

### Acceptance test

Paste this into AsyncStorage before launch to simulate a v0 save missing `lastBustedCrimeId` and `activeSurges`:

```json
{
  "state": {
    "money": 99999,
    "totalEarned": 100000,
    "lastTickTime": 1700000000000
  },
  "version": 0
}
```

Key: `"business-empire-v2"` (Zustand's storage key from `name`).

Expected result on next boot:

- App launches without crash.
- `money` = 99999, `totalEarned` = 100000 (existing values preserved).
- `lastBustedCrimeId` = `''` (default filled by migration).
- `activeSurges` = `[]` (default filled by migration).
- `saveVersion` = 1 in store.
- No error modal — game plays normally.

---

## Observability

### Architecture

One thin wrapper per concern — screens/hooks never import Sentry or any analytics SDK directly.

| File                     | Purpose                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `src/lib/sentry.ts`    | Sentry wrapper:`initSentry`, `SentryWrap`, `captureException`, `addBreadcrumb`, `triggerTestError` |
| `src/lib/analytics.ts` | Analytics stub:`initAnalytics`, `trackAppOpen`, `track` — no SDK, logs in `__DEV__`                 |

Both wrappers read `useGameStore.getState().analyticsConsent` before every call. When `false`, calls are silently dropped. Default: `true`.

### Consent flag

```typescript
// gameStore.ts — GameState
analyticsConsent: boolean   // default true; persisted; toggled from Settings

// Usage
useGameStore.getState().setAnalyticsConsent(false);  // user opts out
```

Saved to AsyncStorage and cloud blob. Checked synchronously inside both wrappers before any network call.

### Crash reporting — Sentry

**Package:** `@sentry/react-native ^6.6.0`
**Expo plugin:** `"@sentry/react-native/expo"` in `app.json` plugins array (auto-instruments JS bundle source maps + native crash handler)

**Setup required:**

1. `npx expo install @sentry/react-native`
2. Replace `REPLACE_WITH_YOUR_DSN` in `src/lib/sentry.ts` with your Sentry project DSN (sentry.io → Project Settings → Client Keys)
3. Run `npx expo prebuild` (or EAS build) to apply the native plugin

**Initialisation (App.tsx):**

```typescript
initSentry();           // called at module level, before any React render
export default SentryWrap(App);  // wraps root component — catches unhandled React errors
```

**Per-tab breadcrumbs:**

```typescript
<NavigationContainer
  onStateChange={state => {
    const route = state?.routes[state.index];
    if (route) addBreadcrumb(`Tab: ${route.name}`);
  }}
>
```

Breadcrumbs appear in the Sentry issue timeline showing exactly which tab the user was on before a crash.

**Manual capture:**

```typescript
import { captureException } from '../lib/sentry';
captureException(err, { context: 'auction_bid' });
```

**Test verification:**

```typescript
import { triggerTestError } from '../lib/sentry';
triggerTestError();  // fires a real Sentry event with title "[BusinessEmpire] Sentry test error"
```

Call from the dev settings panel or a temporary button. Check sentry.io → Issues within ~30 seconds.

**Config:**

- `tracesSampleRate: 0.1` — 10% performance traces, 100% errors
- `sendDefaultPii: false` — no PII ever sent
- `beforeSend` gate — returns `null` (drops event) when consent is off

### Analytics — stub (no SDK)

`src/lib/analytics.ts` is intentionally a no-op. In `__DEV__` it logs to console. In production it does nothing. The stub exists so all call-sites are already wired — dropping in PostHog/Mixpanel/Amplitude later requires only editing this one file.

**To wire PostHog when ready:**

1. `npx expo install posthog-react-native`
2. In `initAnalytics()`: `PostHog.initAsync('YOUR_API_KEY', { host: 'https://eu.posthog.com' })`
3. In `track()`: `PostHog.capture(event, props)`

### Instrumented events

| Event                       | Fired in                                              | Props                            |
| --------------------------- | ----------------------------------------------------- | -------------------------------- |
| `app_open`                | `App.tsx` module level via `trackAppOpen()`       | —                               |
| `onboarding_complete`     | `App.tsx` `handleOnboardingDone`                  | —                               |
| `first_property_bought`   | `gameStore.ts` `buyProperty`                      | —                               |
| `purchase_attempt_failed` | `gameStore.ts` `buyProperty`                      | `{ item: propertyId }`         |
| `level_up`                | `gameStore.ts` `buyProperty` (XP delta check)     | `{ level: number }`            |
| `crime_tab_unlocked`      | `gameStore.ts` `buyProperty` (when level hits 10) | —                               |
| `first_prestige`          | `gameStore.ts` `prestige`                         | —                               |
| `session_end`             | `App.tsx` `GameRoot` AppState listener            | `{ session_length_s: number }` |

`app_open` is guarded by a module-level boolean (`_appOpenFired`) — fires exactly once per cold start regardless of re-renders.

`level_up` and `crime_tab_unlocked` are detected by comparing `getPlayerLevel(xp)` before and after the XP write in `buyProperty`. Other XP sources (crimes, goals, etc.) do not currently emit `level_up` — add the same before/after pattern to those setters if finer-grained level tracking is needed.

### Session length

`GameRoot` mounts a single `AppState` listener via `useRef(Date.now())`. When the app goes to background/inactive, `session_end` fires with elapsed seconds and the ref resets. This correctly handles multiple foreground–background cycles within one process lifetime.

---

## Build & Release Config

### Files

| File                    | Purpose                                                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `app.config.ts`       | Dynamic Expo config — replaces`app.json`. Drives `versionCode` from `BUILD_NUMBER` env var.                           |
| `eas.json`            | EAS Build profiles:`development` (APK, debug), `preview` (APK, internal), `production` (AAB, signed).                  |
| `LAUNCH_CHECKLIST.md` | Full Google Play submission checklist — permissions audit, Data Safety answers, asset sizes, build commands, testing steps. |

### Android SDK targets

| Setting               | Value        | Why                                                                                                                                                            |
| --------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compileSdkVersion` | **35** | Highest stable SDK Expo 54 + RN 0.81 officially supports. Android 36 was a developer preview at the time of Expo 54's release — upgrade when Expo 55 ships.   |
| `targetSdkVersion`  | **35** | Play Store requires ≥34 for new apps (2024 policy). Satisfies requirement; no Play warning.                                                                   |
| `minSdkVersion`     | **24** | Android 7.0 (2016). Covers ~98% of active devices. Below 24: no Java 8 default methods. Above 26 would exclude ~5% of the install base for no gameplay reason. |

### Permissions (final set)

Only two permissions granted — explicit `android.permissions` allowlist in `app.config.ts` blocks all unwanted auto-injection:

| Permission   | Source            | Why kept              |
| ------------ | ----------------- | --------------------- |
| `INTERNET` | React Native core | Supabase API + Sentry |
| `VIBRATE`  | `expo-haptics`  | Haptic feedback       |

**Suppressed:** `RECORD_AUDIO`, `READ_EXTERNAL_STORAGE` (both would be auto-injected by `expo-av`, which is installed for future music playback but does not need microphone or file access). `POST_NOTIFICATIONS`, `CAMERA`, location — none used.

### versionCode strategy

`BUILD_NUMBER` environment variable → `android.versionCode` in `app.config.ts`.

```bash
# Preview (internal sideload)
BUILD_NUMBER=5 eas build -p android --profile preview

# Production AAB
BUILD_NUMBER=6 eas build -p android --profile production
```

Never reuse a `versionCode`. Play rejects builds with a versionCode ≤ the last accepted build.
Recommended: use the CI run number as `BUILD_NUMBER` (GitHub Actions: `${{ github.run_number }}`).

### expo-constants version display

`SettingsScreen.tsx` reads version at runtime:

```typescript
const C = require('expo-constants').default;
const v = C?.expoConfig?.version ?? '1.0.0';
const b = C?.expoConfig?.extra?.buildNumber;
// shows "1.0.0" in dev, "1.0.0 (42)" in production builds
```

`extra.buildNumber` is set from `BUILD_NUMBER` in `app.config.ts` and flows through `Constants.expoConfig.extra.buildNumber`.

### One-time setup commands

```bash
# Install new packages
npx expo install expo-build-properties expo-constants

# Initialize EAS (populates extra.eas.projectId)
eas init

# Set EAS secrets (run once per environment)
eas secret:create --name SENTRY_DSN --value <dsn>
eas secret:create --name SENTRY_ORG --value <org>
eas secret:create --name SENTRY_PROJECT --value <project>
```

---

## FTUE / Coachmarks

Three-step spotlight tutorial that runs once after onboarding and teaches the core loop.

### State (`gameStore`)

| Field                 | Type       | Meaning                                                  |
| --------------------- | ---------- | -------------------------------------------------------- |
| `tutorialStep`      | `number` | 0 = not started, 1–3 = step active/done, ≥4 = complete |
| `advanceTutorial()` | action     | increments step                                          |
| `resetTutorial()`   | action     | resets to 0 (Settings "Replay tutorial")                 |

### Step catalogue

| Step | `tutorialStep` | CoachmarkKey           | Target                                               | Trigger                                                 |
| ---- | ---------------- | ---------------------- | ---------------------------------------------------- | ------------------------------------------------------- |
| 1    | 1                | `buy-first-property` | BUY button on first affordable PropertyCard          | `handleOnboardingDone()` sets step → 1               |
| 2    | 2                | `property-card`      | First owned PropertyCard outer view                  | Auto-advances from 1→2 when first purchase detected    |
| 3    | 3                | `sub-businesses`     | SUB-BUSINESSES section header in PropertyDetailModal | Step 2 "Next" dismissal; ref registers when modal opens |

### Files

- `src/context/CoachmarkContext.tsx` — ref-registration hub (`useRegisterCoachmark`, `setOnRegister` callback)
- `src/components/ui/CoachmarkOverlay.tsx` — full-screen dim + spotlight + tooltip; rendered once in `GameRoot`
- `src/screens/PropertiesScreen.tsx` — registers `buy-first-property` + `property-card` refs; auto-advance effect
- `src/components/PropertyDetailModal.tsx` — registers `sub-businesses` ref when step 3 is active

### Design notes

- Four-rectangle dim technique (no SVG/canvas): top/left/right/bottom Pressable views around the spotlight rect
- `measureInWindow()` is called on a 50–100 ms delay to let the layout settle (especially step 3 inside a freshly opened Modal)
- `setOnRegister` callback lets the overlay re-measure without waiting for `tutorialStep` to change (handles step 3 where the modal opens after the step is already active)
- Respects `reducedMotion` — instant fade when on

### Resolves known issues

- **N1** (property cards not obviously tappable) — step 2 explicitly spotlights the card and explains manage flow
- **N2** (sub-businesses invisible) — step 3 spotlights the SUB-BUSINESSES section header

---

## Local Notifications

Re-engagement notifications scheduled entirely client-side via `expo-notifications`. No remote push infrastructure required.

### State (`gameStore`)

| Field                          | Type        | Default                  |
| ------------------------------ | ----------- | ------------------------ |
| `notificationsEnabled`       | `boolean` | `false` — opt-in only |
| `setNotificationsEnabled(v)` | action      | stores flag; persisted   |

### Notification catalogue

| ID                | Title                            | Fires at                           | Gate                                |
| ----------------- | -------------------------------- | ---------------------------------- | ----------------------------------- |
| `offline-cap`   | 💰 Offline earnings capping soon | `lastTickTime + 1 hour`          | always (once enabled)               |
| `energy-full`   | ⚡ Crime energy fully restored   | `now + missing × 1.5 min/point` | player level ≥ 10 (crime unlocked) |
| `research-done` | 🔬 Research complete             | `activeResearch.completesAt`     | `activeResearch !== null`         |
| `daily-bonus`   | 🎁 Daily bonus ready             | next local midnight + 1 min        | always (once enabled)               |

### Flow

1. **Permission**: user enables toggle in Settings → `requestNotificationPermission()` → OS dialog → if denied, toggle stays off with error toast
2. **Schedule**: `AppState → background/inactive` → `scheduleAllNotifications()` reads current store state and schedules up to 4 notifications; any existing notification with the same ID is cancelled first (replace semantics)
3. **Cancel**: `AppState → active` → `cancelAllGameNotifications()` removes all four IDs so they never fire while the user is in-app
4. **Minimum lead time**: notifications firing < 60 s from now are silently skipped (avoid spurious alerts)

### Files

- `src/lib/notify.ts` — `scheduleAllNotifications()`, `cancelAllGameNotifications()`, `requestNotificationPermission()`, `ensureAndroidChannel()`
- `App.tsx` — `GameRoot` AppState listener wires schedule/cancel
- `src/screens/SettingsScreen.tsx` — Notifications toggle in Gameplay section; calls `requestNotificationPermission()` on enable

### Android channel

Channel ID `business-empire`, importance `DEFAULT`, purple light color `#7C3AED`. Configured via `expo-notifications` plugin in `app.config.ts`.

### One-time setup

```bash
npx expo install expo-notifications
```

Plugin is already added to `app.config.ts`. No additional native config needed for managed workflow.

### Acceptance check

1. Enable Notifications toggle in Settings
2. Start a research in HQ, background the app
3. `adb shell dumpsys notification` (or Expo device build) confirms a scheduled notification at `activeResearch.completesAt`
4. Re-open the app → notification is cancelled immediately

---

## Fixes Applied

| ID    | Finding                                                  | Fix                                                                                                                                                                      |
| ----- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A2/K1 | `formatMoney` missing Qa/Qi+ suffixes                  | Full suffix list + scientific notation fallback                                                                                                                          |
| B5    | `incomeSurgeMult` overwrites on surge stack            | `activeSurges[]` array with MAX semantics                                                                                                                              |
| C3    | `useGameLoop` actions recreated on hot reload          | `actionsRef.current` pattern                                                                                                                                           |
| C6    | Game loop continues while backgrounded                   | `AppState` listener pauses/resumes loop                                                                                                                                |
| D1    | Offline cap was 8 hours                                  | Reduced to 4 hours                                                                                                                                                       |
| D2    | Device time tampering inflates offline                   | Sanity clamp: gaps > 30 days capped                                                                                                                                      |
| D3    | `calcOfflineIncome` missing multipliers                | Advisor/research/region/rep + 6% efficiency                                                                                                                              |
| J5/J6 | Text colors failed WCAG AA                               | `text.muted` → `#64748B`, `text.secondary` → `#94A3B8`                                                                                                         |
| I4    | Multiple`setInterval` timers across screens            | Single`ClockContext` / `useNow()`                                                                                                                                    |
| —    | `Alert.alert` in ProfileModal                          | Replaced with`ConfirmDialog variant="danger"`                                                                                                                          |
| —    | Hardcoded`'#fff'`/`'#000'` in FinanceScreen          | Replaced with`text.primary` / `text.inverse`                                                                                                                         |
| —    | Animation durations hardcoded in AuthScreen              | `duration.*` + `shakeDurations` from `motion.ts`                                                                                                                   |
| —    | Timer`<Text>` missing `tabular-nums`                 | `fontVariant: ['tabular-nums']` on all countdowns                                                                                                                      |
| —    | Crime bust UI as raw`InlineBanner`                     | Replaced with full`BustCard` premium component                                                                                                                         |
| —    | Bail/lawyer costs were time-based flat rate              | Replaced with crime-tier × wanted-level dynamic formula                                                                                                                 |
| —    | `lastBustedCrimeId` missing from state                 | Added, persisted to cloud save                                                                                                                                           |
| —    | Fleet card income ignored global multipliers             | Proportional attribution from`transportIncomePerSec()`                                                                                                                 |
| —    | No transport-specific research/advisor/synergy           | 4 research nodes + 2 advisors + 4 synergies added                                                                                                                        |
| —    | Contracts system was milestone-only                      | Full redesign: 27 contracts, client identity, transport requirements, active income boosts                                                                               |
| —    | Auction bid UI was text-input only                       | Quick-bid buttons (+5/10/25/50%), NPC bidder names, income_asset type                                                                                                    |
| —    | No level gates on features                               | Crime tab Lv 10, Ventures Lv 20, Black Market Lv 35, Auction Lv 50                                                                                                       |
| —    | Per-crime no level graduation                            | 13 crimes gated Lv 10–70, locked cards at 40% opacity                                                                                                                   |
| —    | AuthScreen used bottom-border-only inputs                | Full glass input containers, animated focus ring, field labels                                                                                                           |
| —    | No save versioning — schema changes corrupted old saves | `saveMigration.ts`: `SAVE_VERSION=1`, `migrateSave()` pure fn used by local persist middleware + cloud pull; `showToastImperative` fallback on migration failure |
| —    | No crash visibility post-launch                          | `src/lib/sentry.ts` wrapper + `@sentry/react-native` plugin; `SentryWrap(App)` root; per-tab breadcrumbs via `NavigationContainer.onStateChange`                 |
| —    | No funnel analytics                                      | `src/lib/analytics.ts` no-SDK stub; 8 key events instrumented; `analyticsConsent` flag gates both Sentry + analytics                                                 |
| —    | AuthScreen SegmentedTabs generic                         | Custom`ModeTabs` with gold gradient active state                                                                                                                       |
| —    | Auth hero had plain landmark icon                        | Crown emblem + floating stat orbs with individual accent colors                                                                                                          |

---

## Known Issues

### Critical

- **A1:** JS `Number` precision breaks at ~$9Qa. Late-game compounds can approach this.

### High

- **H1/H2:** `incomePerSecond()` O(n) uncached — recalculated every tick + sub-computations.
- **H5:** Property list `ScrollView`, not `FlatList` + `React.memo`.
- **E5:** Market event ~60s average interval — recessions too frequent.
- **G5:** Prestige clears loans without repayment — free money exploit.
- ~~**N1/N2:** No visual hint to tap property cards; sub-businesses are undiscoverable.~~ ✅ Fixed via coachmark steps 2 & 3.
- **Store size:** `gameStore.ts` ~3500 lines — needs splitting into domain slices.
- **Leaderboard static:** 20 hardcoded rivals, not `getRivalNW()` from `rivals.ts`.

### Medium

- **C4:** `tick()` delta unbounded — can award large lump sums if JS starved.
- **C5:** `powerCardActiveSec` drifts — integer ticks, not elapsed ms.
- **E1:** Daily bonus based on device clock — manipulable.
- **F2:** `pushSave` no retry on network failure.
- **G4:** Stock prices no ceiling — can drift to infinity.
- **H3:** Stock charts rebuild all SVG paths on every 15s tick.
- **L3:** CEO event modal + offline earnings modal can stack on launch.
- **Theme dual system:** `theme/index.ts` + `theme/tokens.ts` coexist.

### Low

- **M5:** Leaderboard fetch error is silent.
- **N7:** No confirmation dialog when abandoning active contract.

---

## Phase 2 Fix Plan

1. `incomePerSecond` memoization — cache + invalidate on state changes
2. Stock price ceiling — cap at 10× base price
3. Market event frequency — reduce 8%/5s to 2%/5s
4. `tick()` delta cap — max 5s per tick
5. Prestige loan exploit — require repayment before prestige
6. Achievement chain fix — loop until no new unlocks per pass
7. `buyPropertyMultiple` batch — single `set()` call
8. React.memo on property cards + FlatList migration
9. Empty/loading/error states on all screens
10. Rival rubber-banding — anchor to player `totalEarned` percentile
11. gameStore splitting — extract crime, transport, underground into slices
12. Theme consolidation — migrate all to `tokens.ts`, delete `theme/index.ts`
13. ~~Settings screen~~ ✅ Done — all toggles wired, cloud sync rows, offline efficiency display
14. Leaderboard dynamic rivals — wire up `getRivalNW()`
15. BigNumber migration — defer until $9Qa+ becomes user-visible

---

## Open Decisions

- [ ] **BigNumber library:** `break_infinity.js` vs `decimal.js` — pick one before late-game.
- [ ] **Daily streak clock:** Accept device-time risk vs. Supabase Edge Function server-time check.
- [ ] **Offline efficiency:** 6% is aggressive — consider raising to 15–25%.
- [ ] **Enterprise threshold:** `count >= 10` — feels high for $10T+ tiers.
- [ ] **Crime energy regen:** 1/hour may be too slow — consider 1/30min or energy packs.
- [ ] **Bail "Serve Time" fallback:** Should player be able to wait out bust without paying, but crime tab locked during? (Timer already auto-expires, just no explicit "serve time" UI flow.)
- [ ] **Transport vs property income ratio:** 5–15% of property income as supplemental flavor, or more?
- [ ] **Contraband weapons/narcotics:** Two items have placeholder data — need final values.
- [ ] **Corrupt Official mechanical definitions:** DA Richardson "all charges dropped" + The Fixer "complete immunity" need concrete mechanics.
- [ ] **SettingsScreen:** ✅ Implemented. Remaining: `expo-constants` install for real version string; rate-flow (Prompt 1.5); delete account (Prompt 0.2); real Privacy/Terms URLs.
- [ ] **Level cap:** Is there a max level? What happens past Lv 70 (when all crimes unlocked)?
