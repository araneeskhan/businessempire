# Business Empire — core redesign roadmap

Full plan with diagrams: the "Business Empire — Core Game Redesign Plan" doc in
the BusinessEmpire-Game project on claude.ai.

**Problem:** ~25 systems that don't feed each other; two separate armies; ~18
currencies; guidance stops after the first purchases. Players don't know what to do.

**Decisions taken (Nov 2026, owner approved "go"):**
- ⚠️ This redesign is NOT going to the Play Store. Never plan releases, rollouts or store submissions for it.
- Keep features; gate them behind the HQ spine instead of deleting.
- Phase 3 revised (owner choice): keep both armies but FUND the World army from the business. Full merge stays a later option.
- PvE districts first; real-player raids stay opt-in.
- Raids only ever take *uncollected* income, capped per hit — never the bank/vault.

## Phases

| Phase | Scope | Status |
|---|---|---|
| 0 | Decide + measure — funnel counts: `tutorial_step` / `tutorial_skipped` (`step_N`), `hq_level_up` (`hq_N`), `boss_order_go` (destination tab), `hq_locked_view` (feature). One client allow-list (`data/telemetry.ts`) held equal to `supabase/gameplay_analytics.sql` by `telemetry.test.ts` | **Done in code; SQL tested locally** — re-apply `gameplay_analytics.sql` to hosted Supabase (staging first); read query in `supabase/README.md` |
| 1 | **Empire HQ spine + Boss's Orders + HQ gating** | **Done** (v44, tests in `empireHQ.test.ts`, `bossOrders.test.ts`, `store/empireHQ.test.ts`) |
| 1b | **Gate every entry point + translate** — `withHQGate` wraps the Army/Crime/Legal screens so ANY route (tab bar, town, notifications, orders) hits one choke point; all redesign copy translated into the 10 shipped languages (`i18n/redesignCatalog.ts`) | **Done** (`HQGate.test.tsx`, localization suites) |
| 2 | **Economy ↔ army link** — raids reach the undefended once the Army is open (empty garrison loses, loot capped, vault immune); garrison covers up to 75% of each Vale raid (`data/protection.ts`); an active control site gives +15% income to its district's properties (`controlIncomeMultiplier`); HQ card shows cash at risk + cover | **Done** (`protection.test.ts`, `store/economyArmyLink.test.ts`) |
| 2b | Offline earnings include the district bonus, segmented at each site's stock run-out | **Done** |
| 2c | Control sites open property tiers; home army upkeep in Cash/hr | Deferred — both are big rebalances; re-run `balanceSim` if attempted |
| 3 | **World army funded by the business** — Treasury sells war credits/supplies for business cash at an HQ-level price (`data/worldFunding.ts`); server command `supabase/world_business_funding.sql` (idempotent, rate-limited, per-command + daily caps); Army hub shows both forces (`ArmyForcesSummary`) | **Done in code; SQL tested on local Postgres** — must still be applied to hosted Supabase (staging first) |
| 3b | Full single army (World map uses home troops) — only if wanted later | Not planned |
| 4 | **Vale + balance** — Vale chapters gate HQ 6/8/10/11/12 with a no-deadlock test; Boss's Orders name Vale's CURRENT objective and where to do it; `data/balanceSim.ts` plays the real property economy and pins HQ pacing bands (HQ2 ≤5 min · HQ5 ≤3 h · HQ10 8 h–4 d · HQ12 3–30 d of active play) | **Done** (`balanceSim.test.ts`) |
| 5 | **Crime on the HQ spine** — crime jobs open by Empire HQ level (`minHQLevel`: petty HQ3 … elite HQ9–11), planned operations at HQ5 (`RISK_DESK_HQ_LEVEL`); the old XP gates still count so no save loses a job; a fresh player has a runnable job the moment Crime opens; Vale's officials objective is earnable with jobs open below the HQ level that needs it | **Done** (`crimeGating.test.ts`, `balanceSim.test.ts`) |
| S1 | **Screen pass 1** (audit doc steps 1–4) — loans priced on income, counted as debt, collected when due; 3D scenes draw on demand with a Graphics setting; HQ level in headers, one next step, one optional popup per launch; Profile rebuilt (player card, Record/Account tabs, loan desk in the Ledger) | **Done** (`loans.test.ts`, `loansEconomy.test.ts`, `sceneMotion.test.ts`) |

## Rules for every phase
- Pure `data/*.ts` module + tests first; one `*Selector.ts` knows where numbers live.
- New persisted field → `SAVE_KEYS`, `ARRAY_FIELDS`/`OBJECT_FIELDS` if a collection,
  `ensureStateShape` normalisation, `SAVE_VERSION` bump + migration that never takes anything away.
- No grant may scale with income (money-printer rule).
- Selectors return primitives; heavy reads go through `getState()` on a `useScreenNow` tick.
- `npx tsc --noEmit`, `npx jest`, `npx eslint <changed files>` must pass before committing.
