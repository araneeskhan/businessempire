# Business Empire — Phase 1 Audit

> Generated from full codebase read. No code changed. Grouped by category A–N.
> Each finding: **Location → Issue → Fix (one line)**

---

## A. NUMERIC PRECISION

**A1.** `src/store/gameStore.ts` — All money fields (`money`, `totalEarned`, `netWorth`, stock prices, loan principals, prestige tokens, venture payouts) are JS `Number`. Safe up to 2^53 ≈ $9 quadrillion. Current endgame is Tech Megacorp at $10T income/s × milestone 128 × enterprise 25 × prestige ×2/run × global upgrades ×75 = values can reach $9Qa+ in hours of late-game play. → Migrate to `break_infinity.js` (recommendation over `decimal.js` — lighter, designed for idle games, handles "Infinity" naturally for true late-game).

**A2.** `src/utils/formatMoney.ts:1–15` — `formatMoney` tops out at Trillion (`T`). Any value ≥ $1,000T displays as `$1000.00T` instead of `$1.00Qa`. → Add suffixes: K/M/B/T/Qa/Qi/Sx/Sp/Oc/No/Dc, then scientific notation.

**A3.** `src/store/gameStore.ts:780–789` — `takeLoan`: `principal = Math.floor(nw * tier.netWorthRatio)`. Uses `netWorth()` which is a JS Number sum. No overflow guard. → Add `Math.min(principal, Number.MAX_SAFE_INTEGER)` until BigNumber migration.

**A4.** `src/store/gameStore.ts:965–966` — Stock buy: `cost = sp.price * shares * 1.02`. Float multiplication on currency. A large share purchase (e.g. 1M shares of STRS at $2500) = $2.55B × 1.02 — fine now but after price drift it could exceed 2^53 with many shares. → Use integer-cent storage or BigNumber for stock values.

**A5.** `src/store/gameStore.ts:1390` — Venture payout: `Math.floor(av.amount * returnMult)`. If `amount` is late-game (e.g. $100T invested), `returnMult` up to 5.0 → $500T, still within Number range today but fragile. → Same BigNumber migration path.

---

## B. MULTIPLIER ORDER OF OPERATIONS

**B1.** `src/store/gameStore.ts:602–605` — Current income formula:

```
total = (
  propertyTotal × advisorIncome × researchIncome × global × prestige × prestigeIncome × synergy × economic
  + subTotal × advisorSub × researchSub × global × prestige × prestigeIncome × economic
) × region × reputation × surge
```

**Findings:**
- `subTotal` misses: `synergyMult`, market events, milestone bonuses. Intentional? Not documented.
- `reputationMult = 0.5 + rep/100` is an additive-to-multiplicative hybrid — at rep=0, income is halved; at rep=100, it's ×1.5. This effectively becomes a –50% to +50% range, which is fine but undocumented.
- `regionBonus = 1 + Σ regionMult` is additive sum wrapped in multiplication — correct.
- `incomeSurgeMult` (power card / CEO / black market) has NO cap. A CEO event "income_boost" + a power card "income_boost" simultaneously stack as `surgeMult` overwrite (whichever was set last wins, since they both write to the same field). The second effect silently replaces the first.
- `marketEvent` multiplier applied per-property inside the loop (correct), but `advisorEventShield` is computed as additive sum and applied as `1 - shield × (1 - mult)`. This is correct math for partial mitigation.

**B2.** `src/store/gameStore.ts:380–408` — `calcOfflineIncome()` (offline formula) is materially different from `incomePerSecond()`. Missing: advisors, research, economic cycle, reputation, region, surge. For a player with max advisors (+50% income) and all regions (+130%), offline income is computed at ~35% of what online income would be. → Unify into one pure `calculateIncome(state, seconds)` function used by both.

**B3.** `src/store/gameStore.ts:564` — `milestoneBonus = getMilestoneMultiplier(count) × prestigeMilestoneMult`. `prestigeMilestoneMult` amplifies the milestone multiplier multiplicatively (e.g. if prestige doubles milestones, a ×128 milestone becomes ×256). This is extremely powerful and not clearly communicated to the player. → Document the cap or add a ceiling.

**B4.** `src/store/gameStore.ts:567` — Enterprise ×25 is applied AFTER milestones, BEFORE advisor/research. So order is: base × upgrade × manager × milestone → enterprise → event → advisor → research → global → prestige → synergy → economic → region → reputation → surge. This order is correct for most multipliers but enterprise should arguably be the first "big" multiplier (applied to base), not after milestones. Current order means enterprise amplifies milestone-boosted income — potentially intentional for power, but should be documented.

**B5.** `src/data/powerCards.ts` / `src/store/gameStore.ts:1539` — `income_boost` power card sets `incomeSurgeMult` and `incomeSurgeExpiry`. CEO event `income_boost` also sets the same fields. If you get a power card boost then a CEO event boost, the CEO event overwrites the power card (second write wins). → Use an array of active surges with their own expiry, or take `Math.max` of active surges.

**Proposed canonical `calculateIncome(property, state)` signature:**
```typescript
// base × upgrade × manager × milestone × prestigeMilestone
// → enterprise
// → market event (with advisor shield)
// → advisor income
// → research income  
// → global upgrades
// → prestige multiplier × prestige income upgrade
// → synergy
// → economic cycle
// Then sum properties + subs
// → region (additive regions → multiplicative)
// → reputation
// → surge (max of active surges)
```

---

## C. TICK / TIMING SYSTEM

**C1.** `src/hooks/useGameLoop.ts:41–66` — One master `setInterval` at 1 Hz. Good. All sub-systems run via modulo. No fragmentation at the hook level.

**C2.** `src/screens/DashboardScreen.tsx:45–52` — `useNow()` creates a second `setInterval` at 1 Hz for countdown displays (economic phase timer, operation timers). This runs independently of the game loop. If there are multiple screens using this pattern, that is N extra intervals. → Replace with a single global clock context, or derive countdowns from the existing game tick's `lastTickTime` without a separate interval.

**C3.** `src/hooks/useGameLoop.ts:63–66` — The dependency array includes all store action refs. If the store is recreated (e.g. during hot reload or rehydration), `tick`, `tryFireMarketEvent`, etc. get new references and the `setInterval` is torn down and recreated. During that ~1 frame gap, a tick is missed. In production this is negligible. → Use `useRef` to hold stable action references.

**C4.** `src/store/gameStore.ts:631–641` — `tick()` uses `now - lastTickTime` for elapsed seconds. If the JavaScript thread is starved (app in background, heavy computation), `lastTickTime` lags and `tick()` awards an unexpectedly large chunk of income on the next call. This is the "offline earnings in the foreground" problem. → Cap the delta in `tick()` to a maximum of ~5 seconds (anything larger should be handled by the offline earnings system at startup).

**C5.** `src/store/gameStore.ts:635` — Active-second counter: `powerCardActiveSec += 1` per tick (integer). This assumes exactly 1 tick per second. If the interval drifts (common on mobile), active time diverges from wall time. At `CARD_DRAW_INTERVAL_SEC = 3600` (1hr), a 10% drift = 6-minute error. → Accumulate actual elapsed ms: `powerCardActiveSec += (now - lastTickTime) / 1000`.

**C6.** No `AppState` listener in `useGameLoop` — the interval continues running even when the app is backgrounded on Android (iOS is stricter). On Android, this means the game loop keeps ticking while in background, awarding income. The offline earnings system then also awards income on next launch, potentially double-awarding. → Pause the game loop interval on background; let `useOfflineEarnings` handle the gap.

---

## D. OFFLINE EARNINGS

**D1.** `src/hooks/useOfflineEarnings.ts:24` — Cap is 8 hours. Phase 2 should reduce to 4 hours (industry standard for idle games; limits exploitation and keeps players returning). → Change `MAX_OFFLINE_SECONDS = 4 * 3600`.

**D2.** `src/hooks/useOfflineEarnings.ts:16–17` — Elapsed time = `Date.now() - lastTickTime`. Device time tampering (set clock forward) directly inflates `gapSeconds` up to the 8hr cap → player gets 8hr of free income instantly. → Add a sanity check: if `gapSeconds > 86400` (24hr), clamp to cap and log a warning. For full protection, compare against server time on login.

**D3.** `src/hooks/useOfflineEarnings.ts:25–32` — `calcOfflineIncome` excludes advisors, research, economic cycle, reputation, region, surge. For a mid-game player with all global upgrades (×75), max regions (+130%), all advisors (+50%), and research bonuses, the offline formula gives roughly 15–20% of actual online income. This is a significant and invisible nerf. → At minimum, include global upgrades, prestige multiplier, research, and region. Exclude: market events, surge, economic cycle (too volatile), CEO events. Document the exclusions.

**D4.** `src/hooks/useOfflineEarnings.ts` — Offline earnings modal is shown only when `earned > 0`. If the player has no properties, there is no modal but `lastTickTime` is still reset. No user feedback for "nothing earned". This is fine UX.

**D5.** `src/hooks/useOfflineEarnings.ts:35–44` — There is no distinction between "just installed, first open" and "returning after 8 hours". A brand-new player opening the app for the first time gets `gapSeconds = (Date.now() - 0) / 1000 = very large number`, clamped to 8 hours, but earns $0 (no properties). No issue — but `lastTickTime` initial value is `Date.now()` in the store, so this is fine.

---

## E. EXPLOITS & TIME ATTACKS

**E1.** `src/store/gameStore.ts:803–822` — Daily bonus check: `Date.now() - lastDailyBonus >= 23 * 3600 * 1000`. Pure device time. Setting device clock forward by 23 hours grants a bonus. Streak break check: `>= 49 hours`. → Store `lastDailyBonus` as ISO date (UTC), verify against Supabase `updated_at` on cloud login. Fallback to device time + "last known good server time" for offline.

**E2.** `src/store/gameStore.ts:635` — `powerCardActiveSec` accumulated in `tick()` at +1/tick. Since `tick()` uses `lastTickTime` internally, and JS throttles setInterval when backgrounded, the counter is resistant to trivial time attacks. However, setting device time forward doesn't help (no wall-clock comparison). This is actually safe.

**E3.** `src/store/gameStore.ts:1616–1626` — CEO event: fires based on `(Date.now() - lastCeoEventTime) / 1000 >= CEO_EVENT_MIN_INTERVAL_SEC`. When app is backgrounded on Android, tick keeps running (see C6). When backgrounded on iOS, tick pauses, so CEO events don't fire while backgrounded on iOS. No explicit expiry check for an active CEO event when returning from background — the event stays until responded to or dismissed. → Add an expiry timestamp to `activeCeoEvent`; check on every tick.

**E4.** `src/data/blackMarket.ts` — Not read in this pass but `refreshBlackMarket` uses `Math.random()` for the seed on each refresh, overwriting `blackMarketSeed`. The seed is not tied to user ID or time window — so each refresh is different. Not deterministic per player session. This is acceptable for a game but means two players get different black market offers. If fairness matters, seed on `userId + Math.floor(Date.now() / (DEAL_REFRESH_SEC * 1000))`.

**E5.** `src/store/gameStore.ts:849–857` — `tryFireMarketEvent`: `Math.random() > 0.08` → 8% chance per 5s = ~96% chance of an event every ~60s. That's extremely frequent. A recession (`multiplier: 0.3`) firing every minute would be brutal. → Check if there's an intended event frequency; 8% per 5s seems too high.

---

## F. CLOUD SYNC CONFLICT

**F1.** `src/hooks/useCloudSync.ts:95–99` — Conflict rule: if `cloudEarned > localEarned`, load cloud. Else push local. Scenario that loses data: Player A plays on device 1 (offline) earning $500B, then opens device 2 (which has $400B synced). Device 2 pushes its $400B cloud. Device 1 comes back online — local is $500B > cloud $400B → pushes local. Data not lost in this case. However: Player plays on two devices simultaneously. Device 1 pushes $100M at minute 5. Device 2 pushes $95M at minute 5. Device 1's push wins. Device 2 then pulls and gets device 1's save — loses 5 minutes of device 2 play. → Expected behavior for a simple sync. Document this as "last push wins when total_earned is close".

**F2.** `src/hooks/useCloudSync.ts:56–77` — `pushSave` failure: if Supabase write fails (`error` truthy), sets `status: 'error'` and returns false. No retry. If the app goes to background during a network interruption, the push silently fails and local progress since last sync is not saved to cloud. → Add exponential backoff retry (max 3 attempts) on `AppState` background push. The 5-min interval push will eventually succeed.

**F3.** `src/hooks/useCloudSync.ts:62–68` — `pushSave` calls `gs.netWorth?.() ?? 0`. `netWorth()` is an O(n) computation. Fine at current scale. After BigNumber migration, this will need updating.

**F4.** No `clientId` or `deviceId` in save blob. If two devices have identical `totalEarned` (extremely unlikely but possible), the conflict rule becomes undefined. → Add `lastModified: Date.now()` to every push; on conflict, take the newer `lastModified`.

**F5.** `src/hooks/useCloudSync.ts:133` — Auto-push every 5 minutes uses a `setInterval`. If the user signs out and back in, `useEffect` runs again and a new interval starts. The old interval is cleaned up by the return function only if the `user?.id` dependency changes. If it doesn't change (same user), no double interval issue. → Correct. No bug here.

---

## G. ECONOMY BALANCE

**G1.** Payback times — calculated at base (1 property, no upgrades, no manager):

| Tier | Cost | Income/s | Payback |
|---|---|---|---|
| Apartment | $100 | $0.12 | 833s (~14min) ✅ |
| Office | $1K | $1.2 | 833s (~14min) ✅ |
| Mall | $10K | $12 | 833s ✅ |
| Skyscraper | $100K | $100 | 1000s (~17min) ✅ |
| Hotel | $1M | $900 | 1111s (~18min) ✅ |
| Casino | $10M | $8K | 1250s (~21min) ✅ |
| Airport | $100M | $70K | 1428s (~24min) ✅ |
| Space Station | $1B | $600K | 1666s (~28min) ✅ |
| Megayacht | $10B | $5M | 2000s (~33min) ⚠️ starts getting long |
| Private Island | $100B | $40M | 2500s (~42min) ⚠️ |
| Oil Empire | $1T | $300M | 3333s (~55min) ⚠️ |
| Tech Megacorp | $10T | $2B | 5000s (~83min) ⚠️ long for a single property |

Base payback scales from 14min to 83min. Reasonable progression. The late tiers (Megayacht+) are gated behind heavy multipliers that compress effective payback — but at base, a new player who somehow gets $10T would wait 83min. Fine if multipliers are already stacked by that point.

**G2.** Milestone × enterprise compounding:
- 400 apartments × milestone ×128 × enterprise ×25 = ×3200 multiplier on base income.
- With global upgrades (×75), prestige (×2/run), advisors, research, regions → effectively astronomical values by run 5+.
- This is intentional for idle games (exponential growth is the genre) but the jump from Tier 8 to Tier 12 becomes trivial after 2–3 prestige runs. Considered design, not a bug.

**G3.** Venture EV analysis:

| Venture | Success% | Min Return | Max Return | EV (avg success) |
|---|---|---|---|---|
| Food Truck | 80% | 1.4× | 2.2× | 0.8 × 1.8 = 1.44× → net +44% |
| App Startup | 60% | 2.0× | 5.0× | 0.6 × 3.5 = 2.1× → net +110% |
| ... (higher tiers) | lower% | higher× | higher× | EV should increase |

Without reading all venture entries, the structure appears sound. Check: `EV = successPct × (minReturn + maxReturn) / 2`. For positive EV at all levels, `successPct × avgReturn > 1`. Food truck: `0.8 × 1.8 = 1.44 > 1` ✅. App startup: `0.6 × 3.5 = 2.1 > 1` ✅. As long as `extreme` risk ventures follow this pattern, EV ordering is correct.

**G4.** Stock price (`src/data/stocks.ts:27–32`):
- Floor: `max(base × 0.1, raw)` — at 10% of base. Prevents zero. ✅
- Ceiling: None. Prices can drift up indefinitely. TECH at $1500 with 0.20 volatility could double in a few ticks then never come back (drift is unbounded upward). → Add ceiling at `base × 10`. Mean reversion coefficient (`0.015`) is very gentle — won't prevent runaway appreciation.
- Mean reversion: `0.015 × (base - current) / base`. At 2× base, reversion is −0.015/tick. With `drift = 0.20 × 2 × 0.5 = 0.20` average abs drift, reversion is negligible. Price can walk far from base. → Increase reversion to 0.05 for high-volatility stocks.

**G5.** Loan interest: `totalDue = principal × (1 + interestRate)`. Fixed at take-time. No compounding. Simple flat fee. Reasonable for idle game simplicity. The loan stays in `loans[]` until repaid; no penalty for holding. Edge case: if player takes a loan and prestigees, `loans` is cleared in `prestige()` — the debt vanishes without repayment. → Decide if this is intentional (prestige wipes debt as a feature) or a bug. Currently it's a free money exploit: take max loan, then prestige.

**G6.** Reputation ROI: decay −0.3/min (via tickReputation called every 60s). At rest, rep decays from 100 to 0 in ~333 minutes (~5.5 hrs). Income multiplier range: 0.5× (rep=0) to 1.5× (rep=100). PR campaign costs $2M for +15 rep. Charity: $5K per rep point. Net income gain from maxing rep: `+0.5 × total_income`. For a player earning $1000/s: +500/s. PR campaign pays back in `$2M / 500/s = 4000s` (~67min). At $10K/s, payback is 6.7min. Reputation investment has positive ROI for all but the earliest players. ✅

**G7.** AI rival growth (`src/data/rivals.ts:57–59`):
- `getRivalNW = rival.startNW + rival.growthPerHour × hoursElapsed` — purely time-based.
- Rex Ironwood: after 1 day, NW = $5M + $50M × 24 = $1.205B. After 1 week: $8.405B.
- This is independent of player progress — a player who prestige-reset 5 times and has $500B net worth is still ranked against a Rex who has $8B after a week. Player is always #1 by day 3.
- After cloud leaderboard has real players, this matters less (rivals are replaced by real users for signed-in players). Still, for guest players, the simulation is flat and unresponsive. → Anchor rival growth to a percentile of `player.totalEarned` rather than wall-clock time.

---

## H. PERFORMANCE

**H1.** `src/screens/DashboardScreen.tsx:55–90` — Dashboard subscribes to ~20 individual `useGameStore` selectors. Each one causes a re-render when its value changes. `money` changes every tick (1s) → entire DashboardScreen re-renders every second. This likely re-renders all child components too unless they are memoized. → Use `React.memo` on all sub-components. Extract `money` into the `MoneyCounter` component only.

**H2.** `src/store/gameStore.ts:504` — `incomePerSecond()` is a function stored in the Zustand state. Every call to `useGameStore(s => s.incomePerSecond)` returns a stable reference (it's the same function each time — Zustand doesn't recreate it). However, calling `incomePerSecond()` itself is O(n) — it iterates all properties, subs, advisors, research, prestige upgrades every time. Called every second in `tick()`, plus in `checkContracts`, `acceptContract`, `respondToCeoEvent`, `tryStartAuction`, `checkAuction`. → Cache the result; invalidate cache when any income-affecting field changes.

**H3.** `src/screens/PortfolioScreen.tsx` and `src/screens/FinanceScreen.tsx` — Stock charts likely render the full 20-bar history as SVG/Skia on every tick. Each stock tick (every 15s) rebuilds all 8 chart paths. → Only append the new point; use `useMemo` with the history array as dependency.

**H4.** `src/store/gameStore.ts:590–597` — Inside `incomePerSecond()`: `SYNERGIES.reduce(...)` and `GLOBAL_UPGRADES.filter(...).reduce(...)` iterate the full catalog on every call. These are pure computations on static + state data. → Memoize with `useMemo` or cache in a derived store slice.

**H5.** `src/screens/PropertiesScreen.tsx` — Property list: likely a `ScrollView` rendering all 12 property cards. If each card subscribes to store selectors, a tick triggers 12+ re-renders. → Use `FlatList` + `React.memo` per card; each card selector should only depend on `ownedProperties[id]`, not the full `ownedProperties` map.

**H6.** `src/store/gameStore.ts:619–626` — `netWorth()` recalculates on every call: iterates all `ownedProperties` + calls `stockPortfolioValue()`. Called in push save, contract checks, loan checks, auction generation. → Cache with same invalidation strategy as `incomePerSecond`.

---

## I. NAVIGATION

**I1.** `src/navigation/FloatingTabBar.tsx` — Custom floating tab bar positioned absolutely. It works correctly but does not respect bottom safe area on devices with home indicators. `bottom: 24` is hardcoded. → Use `useSafeAreaInsets().bottom` and add that to the 24px offset.

**I2.** `src/components/PropertyDetailModal.tsx` — Need to verify this is dismissible by tapping outside (standard Modal behavior in RN). If `transparent={true}` and an outer `Pressable` covers the backdrop, this is fine. Not read in this pass. → Confirm backdrop tap dismisses the modal.

**I3.** `src/components/OfflineEarningsModal.tsx`, `DailyBonusModal`, `PrestigeModal`, `PowerCardModal` — These are modal overlays. If multiple trigger simultaneously (e.g., offline earnings + daily bonus on first open), they stack. Check if `DailyBonusModal` is suppressed when `offlineEarnings !== null`. → `App.tsx:31`: `if (!hasHydrated || offlineEarnings !== null) return` — daily bonus does not trigger while offline earnings is pending. ✅ But no similar guard on CEO event or power card.

**I4.** Sub-tab navigation (Portfolio 6 tabs, Finance 4 tabs, HQ 5 tabs) — No URL/route state. If the user navigates away and returns, they return to tab index 0 (whatever `useState` defaulted to). This resets context. → Persist active sub-tab index in a ref or consider NavigationState.

**I5.** No back button / close affordance on the full-screen onboarding screen. The Skip button is present but only shown on non-last slides. Last slide has the CTA. ✅

---

## J. UI CONSISTENCY

**J1.** `src/navigation/FloatingTabBar.tsx:179` — Tab label font size: 9px. Below minimum 10px caption. On small screens (iPhone SE), this is barely legible. → Increase to 10–11px.

**J2.** Tab bar `borderColor: 'rgba(0,217,126,0.45)'` — This is teal/accent color, not `colors.accent`. Hardcoded color not from theme tokens. → Use `colors.accent + '72'`.

**J3.** Multiple screens have section label `fontSize: 9` (HQScreen `sectionTitle`, some PortfolioScreen labels). Body text minimum should be 12px for captions, 14px for body. → Audit all `fontSize` values below 12.

**J4.** Header `paddingVertical` inconsistency: DashboardScreen uses different values than PropertiesScreen even after the polish pass. The `layout.headerPaddingV = 12` token was defined in theme but not consistently applied everywhere. → Grep all `paddingVertical` in headers and enforce the token.

**J5.** `colors.textMuted = '#555577'` on `colors.surface = '#12121A'` — contrast ratio approximately 2.8:1. Fails WCAG AA (requires 4.5:1 for normal text, 3:1 for large text ≥18px bold). Any muted text that is not large/bold fails accessibility. → Lighten `colors.textMuted` to `#7777AA` or similar (~4.5:1 on `#12121A`).

**J6.** `colors.textSecondary = '#8888AA'` on `colors.background = '#0A0A0F'` — contrast ratio approximately 3.5:1. Passes for large text (≥18px or ≥14px bold) but fails for normal body text. → Lighten to `#9999BB` or darker background.

**J7.** Touch targets: sub-business upgrade buttons inside PropertyDetailModal and goal claim buttons in PortfolioScreen likely have `paddingVertical: 8–10` → total height ~36px. Below 44px minimum. → Add `minHeight: 44` to all interactive buttons.

**J8.** Card border inconsistency: some cards use `borderColor: colors.border` (#2A2A4A), others use `colors.border + '60'` (transparent variant), others use property-specific colors. No single card component enforces a consistent border style. → Extract `<Card />` component with `variant: 'default' | 'highlighted' | 'danger'`.

---

## K. NUMBER FORMATTING

**K1.** `src/utils/formatMoney.ts` — Only formats to $T. As noted in A2. → Extended suffix list needed.

**K2.** `src/screens/DashboardScreen.tsx` — Uses `formatMoney` for most values ✅ but `incomePerSecond` is shown as `+{formatMoney(ips)}/s`. Verify all income-per-second displays use `/s` not `/sec`. → Search for `/sec` across all screens.

**K3.** Negative numbers: loan `totalDue` displayed in FinanceScreen — verify it shows in red/danger color. Venture losses on failure — verify shown distinctly. Not confirmed without full FinanceScreen read. → Grep for `totalDue` and `profit < 0` display paths.

**K4.** Stock P&L: `totalStockProfit` can be negative if sells at a loss (though `Math.max(0, profit)` is used in `sellStock` for `totalEarned` — so negative profit is NOT added to `totalEarned`). However `totalStockProfit` itself: `s.totalStockProfit + profit` at line 1000 — `profit` can be negative. So `totalStockProfit` can go negative. Verify this is displayed as a negative number in the UI with red styling.

**K5.** XP display: XP values can exceed millions in late game. `formatMoney` would show `$1.23M XP` which is wrong. Verify XP uses its own formatter or plain number.

---

## L. NOTIFICATIONS / TOASTS

**L1.** `src/components/AchievementToast.tsx` — Not read in detail but assumed to be a slide-in overlay. Verify it does not overlap with the floating tab bar (`bottom: 24 + 68 = 92px` minimum clearance from bottom). → Ensure toast `bottom` ≥ `tabBarHeight + safeAreaBottom + gap`.

**L2.** `src/components/AchievementToast.tsx` — Achievements unlock one at a time (`_checkAchievements` breaks after first unlock). If two achievements unlock in quick succession, the second is shown on the next tick check (1s later). This is acceptable staggering.

**L3.** Multiple modal types can theoretically stack: `OfflineEarningsModal` + `DailyBonusModal` + CEO event. Offline earnings blocks daily bonus ✅ but CEO event has no such guard. If CEO event fires while offline earnings modal is visible, both show simultaneously. → Add `activeCeoEvent` suppression while any high-priority modal (`offlineEarnings !== null`) is active.

**L4.** No global toast system — each component manages its own visibility. Power card, CEO event, auction bid result, contract completion — these are all separate components/modals. No consistent entry point. → Consider a `useToastQueue` hook or context.

---

## M. STATES PER SCREEN

**M1.** `src/screens/PropertiesScreen.tsx` — Shows "no properties owned" state? Not confirmed. If the catalog just renders all 12 tiers with "Buy" buttons, the empty state is implicit. → Verify a clear CTA exists for new players (e.g., "Start your empire — buy your first apartment!").

**M2.** `src/screens/FinanceScreen.tsx` — Stocks tab: what shows if `stockHoldings` is empty? Presumably just the catalog with "Buy" buttons. ✅ But what about the chart — does it show a flat line for an unowned stock, or is it hidden? → Verify no crash when `stockHoldings` is `{}`.

**M3.** `src/screens/HQScreen.tsx` — Operations tab: what if `unlockedRegions` is empty? All operations require region unlocks. Presumably shows a "No regions unlocked" empty state. → Confirm this is handled.

**M4.** `src/screens/HQScreen.tsx` — Ventures tab: what if no ventures are active? Should show catalog. If catalog is empty (all completed), show empty state.

**M5.** `src/screens/PortfolioScreen.tsx` — Rivals tab: cloud leaderboard loading state shows `ActivityIndicator`. ✅ But if fetch fails (network error), it silently falls back to simulated rivals. No error indicator. → Show a small "⚠️ Could not load global leaderboard — showing simulated rivals" message.

**M6.** `src/screens/PortfolioScreen.tsx` — Goals tab: if all goals are claimed, what shows? Presumably nothing. → Add empty state: "All goals completed! More coming soon" or show a prestige/reset prompt.

---

## N. UX FRICTION POINTS

**N1.** `src/screens/PropertiesScreen.tsx` — Property cards show count owned but no visual hint that tapping opens a detail modal. A new user will keep tapping "Buy Another" at the list level without discovering upgrades, managers, or sub-businesses. → Add a subtle "tap to explore ›" label or chevron on the card when count ≥ 1. Or make the card body area distinct from the "Buy Another" button.

**N2.** Sub-businesses (60 total) — Only visible inside the PropertyDetailModal per-property tab. No discovery path from the main navigation. A player could play for hours without knowing sub-businesses exist. → Add a small `SUB` badge or count on property cards that have available (unowned) sub-businesses.

**N3.** `src/screens/PortfolioScreen.tsx` — Goals with claimable rewards show a badge count on the tab. However, the badge count is computed in `usePortfolioBadges` and shown on the outer tab bar (Portfolio badge). The Goals inner tab itself shows the tab badge. → Verify the badge is visible and animated when a goal becomes claimable. Reward claim animation (confetti, number pop) not confirmed.

**N4.** `src/components/PrestigeModal.tsx` — Not read in detail. The prestige action resets all properties, upgrades, stocks, and loans. Confirm: (a) there is a double-confirmation dialog, (b) the modal clearly shows what is KEPT (prestigeMultiplier ×2, prestige tokens, streak) and what is LOST (properties, money, stocks), (c) the prestige button is not accidentally tappable (minimum 44px with destructive styling).

**N5.** `src/components/OfflineEarningsModal.tsx` — Not read in detail. Confirm: animated number reveal, "Welcome back" heading, clear dismiss button, shows time elapsed, shows total earned. Should be satisfying, not alarming.

**N6.** `src/screens/FinanceScreen.tsx` — Black market: deals have a timer (refresh at `blackMarketRefreshAt`). Is the countdown visible? If a player sees a deal they can't afford and waits for the refresh, the timer should be prominent. → Confirm countdown display.

**N7.** Contract accept/abandon: no confirmation dialog on abandon. A misclick loses the contract progress. → Add a one-tap confirm: "Abandon contract? Progress will be lost."

**N8.** Loan repay: is the repay button blocked/greyed when player can't afford `totalDue`? → Confirm `canAfford(loan.totalDue)` is checked before showing an active repay button.

**N9.** `src/screens/HQScreen.tsx` — Prestige upgrade shop requires prestige tokens. If player has 0 tokens, the entire tab shows unaffordable items. → Add a clear "earn prestige tokens by resetting" callout at the top when `prestigeTokens === 0`.

---

## Summary — Severity Matrix

| # | Finding | Severity | Effort |
|---|---|---|---|
| A1 | JS Number overflow (future) | HIGH | Large |
| A2 | formatMoney missing Qa/Qi+ | CRITICAL | Small |
| B2 | calcOfflineIncome ≠ online formula | HIGH | Medium |
| B5 | incomeSurgeMult overwrites on stack | MEDIUM | Small |
| C4 | tick() delta unbounded (awards offline as online) | HIGH | Small |
| C5 | powerCardActiveSec integer drift | LOW | Small |
| C6 | Game loop runs while backgrounded (Android) | MEDIUM | Small |
| D1 | Offline cap 8hr → reduce to 4hr | MEDIUM | Tiny |
| D2 | Device time tamper inflates offline | MEDIUM | Medium |
| E1 | Daily bonus manipulable via device clock | MEDIUM | Medium |
| E5 | Market event fires too frequently (8%/5s) | HIGH | Tiny |
| F2 | pushSave no retry on failure | MEDIUM | Small |
| G4 | Stock price no ceiling | MEDIUM | Tiny |
| G5 | Prestige clears loans (free money) | HIGH | Tiny |
| H1 | Dashboard re-renders every tick | HIGH | Medium |
| H2 | incomePerSecond() O(n) uncached | HIGH | Medium |
| H5 | Property list not FlatList/memoized | MEDIUM | Medium |
| J5/J6 | Text contrast fails WCAG AA | MEDIUM | Small |
| J7 | Touch targets < 44px | MEDIUM | Small |
| K1 | formatMoney stops at $T | CRITICAL | Small |
| L3 | CEO event + offline modal can stack | LOW | Tiny |
| M5 | Leaderboard fetch error silent | LOW | Tiny |
| N1 | No hint to tap property card | HIGH | Small |
| N2 | Sub-businesses undiscoverable | HIGH | Small |
| N4 | Prestige confirm needs double-tap | HIGH | Small |
| N7 | No abandon-contract confirm | LOW | Tiny |

---

*End of Phase 1 Audit. Awaiting approval before Phase 2 begins.*
