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
Loop 5 (War): Train Troops → Raid → Loot → Heal → Doctrine → Repeat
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
├── store/         → gameStore.ts (476 lines — composes 26 slices), slices/, authStore.ts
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
| Contracts | contracts.ts | ~200 | FinanceScreen → EmpireScreen |
| Ventures | ventures.ts | ~100 | FinanceScreen → EmpireScreen |
| Loans | loans.ts | ~80 | PortfolioScreen |
| Advisors | advisors.ts | ~60 | PortfolioScreen |
| Research | research.ts | ~80 | HQScreen |
| Operations | operations.ts | ~60 | HQScreen |
| Regions | regions.ts | ~40 | HQScreen |
| Prestige | prestigeUpgrades.ts | ~100 | HQScreen + PrestigeModal |
| Black Market | blackMarket.ts | ~80 | FinanceScreen → EmpireScreen |
| Power Cards | powerCards.ts | ~80 | DashboardScreen + PowerCardModal |
| CEO Events | ceoEvents.ts | ~120 | DashboardScreen |
| Auctions | auctions.ts | ~80 | FinanceScreen → EmpireScreen |
| Crime | crimes.ts, crimeItems.ts, crimeTraining.ts, crewMembers.ts, corruptOfficials.ts | ~800 | CrimeScreen |
| Transportation | transportation.ts | ~200 | TransportationScreen → EmpireScreen |
| Underground | contraband.ts, territories.ts | ~200 | FinanceScreen → EmpireScreen |
| Challenges | challenges.ts | ~100 | DashboardScreen |
| Goals | goals.ts | ~80 | PortfolioScreen |
| Rivals | rivals.ts | ~40 | LeaderboardScreen |
| Synergies | synergies.ts | ~20 | (passive) |
| Market Events | (inline in store) | ~40 | DashboardScreen |
| **Army & Warfare** | troops.ts, combat.ts, facilities.ts, militaryResearch.ts, warlords.ts | ~750 | ArmyScreen (4-section hub) |

---

## Current Status
- All core systems implemented and functional
- 7-tab navigation: Dashboard, Empire, Portfolio, HQ, Crime, Army, Legal
  (+ a `__DEV__`-only UI Kit tab). Crime unlocks at level 10, Army at level 15.
  ⚠️ 7 items is tight on a 360dp phone — labels start truncating. If it needs
  fixing, hide *locked* tabs from the bar rather than shrinking every item.
- Crime system fully built with stats, crew, loot, training, gear, infamy
- Transportation system with 4 fleet categories, routes, drivers, smuggling
- Underground economy with contraband trading, territories, heat/raids
- Daily challenges system
- Offline earnings with crew auto-crimes
- **The City** — SVG diorama on the Dashboard, built from `ownedProperties`
  (see "The City" below). The first surface that shows the empire as a place
  rather than a number.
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
tab bar documents, and the six PNGs they replaced ranged across aspect ratios
*and* silently dropped `color` (`createImageGameIcon` ignores it, so the
`#FFFFFF` the picker passed never applied). Each identity gets the one OBJECT
that names it — `fedora` · `wolf` · `briefcase` · `mask` · `key` · `medal` — no
two sharing a silhouette. A face at 24px is three dark smudges; an object still
reads. Verified: all six render at exactly 26×26 in the picker, 33×33 on the
72px ID-card disc, 24×24 on the 52px HUD disc.

`AvatarDef` carries a named `material`, not a hex `color` — `materialForColor()`
is the shim for unmigrated screens, and the disc, the picker slot, the ID chip
and the flavour row all derive from that one field. The old `bgColor`/
`borderColor` were never read by anything and are gone.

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

`actionableCount` excludes `info` — a permanent badge from a surge and a
recession teaches the player to ignore the bell. New sources wired in: army
supply crisis (troops deserting — the most expensive thing that can silently
happen, previously only visible on the Barracks screen), wounded, unread battle
reports, Vale's inbox, claimable goals/challenges/season tiers.

Same primitive-selector rule as LedgerTab/CommandTab.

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
8. **`SAVE_VERSION` is 13** — bump it AND add a `case v < N` branch in `saveMigration.ts` whenever a persisted field is added, or returning players load a save missing it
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

Troop unlocks live on the BARRACKS, not in HQ's `RESEARCH_CATALOG` — it keeps the
whole gate inside the Army tab instead of splitting it across two screens.

`__GAME_STORE__` on `globalThis` is a `__DEV__`-only store handle for driving the
app from a debugger or a browser session. Stripped from release builds.
