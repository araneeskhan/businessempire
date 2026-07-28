# Business Empire — Project Context

## What We're Building
A **Business Tycoon / Idle Simulation** mobile game built with React Native (Expo).
Think AdVenture Capitalist meets GTA's criminal empire — numbers, passive income, crime RPG, satisfying UI, no 3D.

### Core Game Loops
```
Loop 1 (Legit): Earn Money → Buy Property → Passive Income → Upgrade → Buy Bigger → Repeat
Loop 2 (Crime): Train Stats → Commit Crimes → Earn Dirty Money → Launder → Repeat
Loop 3 (Trade): Buy Stocks/Contraband Low → Sell High → Reinvest → Repeat
Loop 4 (Logistics): Buy Fleet → Activate Routes → Transport Income → Upgrade → Repeat
```

---

## Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Expo 54 (managed)** | Zero native config, fast iteration |
| Game State | **Zustand 5 + persist** | Single store, AsyncStorage persistence |
| Cloud/Backend | **Supabase** | PostgreSQL, built-in auth, leaderboards |
| Animations | **React Native Reanimated 4** | Smooth tab transitions, toast animations |
| Haptics | **expo-haptics** | Tactile feedback on purchases |
| Icons | **@expo/vector-icons + lucide-react-native** | Dual icon library |
| Navigation | **React Navigation 7 (Bottom Tabs)** | 5 tabs: Home, Empire, Portfolio, HQ, Crime |
| Gradients | **expo-linear-gradient** | Game-feel dark UI backgrounds |

---

## Architecture

```
src/
├── screens/       → Dashboard, Empire (hub), Portfolio, HQ, Crime, Transport, Finance, Leaderboard, Auth, Onboarding
├── components/
│   ├── ds/        → Design system primitives (Btn, Card, Pill, ProgressBar, etc.)
│   ├── ui/        → General UI (ScreenHeader, PressableScale, ConfirmDialog, InlineBanner, etc.)
│   └── (root)     → Modals (Achievement, DailyBonus, Offline, Prestige, PowerCard, Profile, PropertyDetail)
├── store/         → gameStore.ts (3442 lines), authStore.ts
├── theme/         → index.ts (legacy), tokens.ts (new), haptics.ts, icons.ts, motion.ts
├── context/       → ClockContext (global timer), FloatingNumbersContext
├── data/          → 26 game data catalogs (properties, crimes, transport, stocks, etc.)
├── hooks/         → useGameLoop, useOfflineEarnings, useCloudSync, useTabBadges
├── utils/         → formatMoney.ts
├── navigation/    → TabNavigator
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
2. **Global clock:** `ClockContext` provides `useNow()` — one timer for all screens
3. **Stable refs in game loop:** `actionsRef.current` pattern prevents interval teardown
4. **AppState pausing:** Game loop stops on background, offline earnings handle the gap
5. **Dual theme system:** `theme/index.ts` (legacy) + `theme/tokens.ts` (new) — consolidation needed
6. **Income surge array:** Multiple surge sources stack via MAX, not overwrite
7. **Offline crew crimes:** Auto-processed during offline period with full success/payout simulation

---

## Game Systems

| System | Data File(s) | Store Lines | Screen |
|---|---|---|---|
| Properties | (inline in store) | ~200 | PropertiesScreen → EmpireScreen |
| Sub-businesses | subBusinesses.ts | ~100 | PropertyDetailModal |
| Stock Market | stocks.ts | ~200 | FinanceScreen → EmpireScreen |
| Contracts | contracts.ts | ~100 | FinanceScreen → EmpireScreen |
| Ventures | ventures.ts | ~100 | FinanceScreen → EmpireScreen |
| Loans | loans.ts | ~80 | PortfolioScreen |
| Advisors | advisors.ts | ~60 | PortfolioScreen |
| Research | research.ts | ~80 | HQScreen |
| Operations | operations.ts | ~60 | HQScreen |
| Regions | regions.ts | ~40 | HQScreen |
| Prestige | prestigeUpgrades.ts | ~100 | HQScreen + PrestigeModal |
| Black Market | blackMarket.ts | ~80 | FinanceScreen → EmpireScreen |
| Power Cards | powerCards.ts | ~80 | DashboardScreen + PowerCardModal |
| CEO Events | ceoEvents.ts | ~60 | DashboardScreen |
| Auctions | auctions.ts | ~80 | FinanceScreen → EmpireScreen |
| Crime | crimes.ts, crimeItems.ts, crimeTraining.ts, crewMembers.ts, corruptOfficials.ts | ~800 | CrimeScreen |
| Transportation | transportation.ts | ~200 | TransportationScreen → EmpireScreen |
| Underground | contraband.ts, territories.ts | ~200 | FinanceScreen → EmpireScreen |
| Challenges | challenges.ts | ~100 | DashboardScreen |
| Goals | goals.ts | ~80 | PortfolioScreen |
| Rivals | rivals.ts | ~40 | LeaderboardScreen |
| Synergies | synergies.ts | ~20 | (passive) |
| Market Events | (inline in store) | ~40 | DashboardScreen |

---

## Current Status
- All core systems implemented and functional
- 5-tab navigation: Dashboard, Empire, Portfolio, HQ, Crime
- Crime system fully built with stats, crew, loot, training, gear, infamy
- Transportation system with 4 fleet categories, routes, drivers, smuggling
- Underground economy with contraband trading, territories, heat/raids
- Daily challenges system
- Offline earnings with crew auto-crimes
- Multiple audit fixes applied (formatMoney, surge stacking, clock consolidation, etc.)
- **Next:** Performance optimization, store splitting, theme consolidation

---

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

`components/ds/` is dead code (only its own index references it).

**Themes.** `theme/skinTheme.ts` holds `'dark' | 'light'` in a module-level
store read via `useSyncExternalStore` (no Provider needed, so modals and the tab
bar stay in sync). A theme maps structural roles to materials — `panel`, `well`,
`bar`, `canvas`. Only those change between themes; buttons, slots and accent
chips keep their own materials in both. Pass an explicit `tone`/`material` only
when a surface must ignore the theme. **A/B toggle:** ☀️/🌙 button in the
Dashboard header (`__DEV__` only) and DARK/LIGHT buttons in the UI Kit.

**Decision: DARK is the shipping theme.** Light stays switchable but is not the
default. The canvas is a wide light→dark falloff plus an SVG radial key light
(`CanvasBackdrop`) — that gradient depth is what makes panels feel lit.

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

**Dev gallery:** `UIKitScreen` — `__DEV__`-only tab. Shows every primitive in
every state plus recreations of the reference art. Check changes there first.

**Rules:** the extrusion is always the face's own hue, never neutral navy ·
`'rgba(0,0,0,0)'` not `'transparent'` in gradients · one canvas per screen —
screens inside TabNavigator must NOT add their own `GameBackground`.

---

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
