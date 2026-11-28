# Business Empire — core redesign roadmap

Full plan with diagrams: the "Business Empire — Core Game Redesign Plan" doc in
the BusinessEmpire-Game project on claude.ai.

**Problem:** ~25 systems that don't feed each other; two separate armies; ~18
currencies; guidance stops after the first purchases. Players don't know what to do.

**Decisions taken (Nov 2026, owner approved "go"):**
- Keep features; gate them behind the HQ spine instead of deleting.
- The server-side World army becomes the one army (Phase 3).
- PvE districts first; real-player raids stay opt-in.
- Raids only ever take *uncollected* income, capped per hit — never the bank/vault.

## Phases

| Phase | Scope | Status |
|---|---|---|
| 0 | Decide + measure (funnel analytics: tutorial step, HQ level, tab) | Decisions done; analytics TODO |
| 1 | **Empire HQ spine + Boss's Orders + HQ gating** | **Done** (v44, tests in `empireHQ.test.ts`, `bossOrders.test.ts`, `store/empireHQ.test.ts`) |
| 1b | Gate the remaining entry points (Town buildings, notifications deep links, Empire sectors) through `hasFeature`; translate new strings | TODO |
| 2 | Economy ↔ army link: uncollected income per business (raidable, capped), troops paid in Cash/hr, control sites give +income % to their district and open property tiers | TODO |
| 3 | One army: World army only; local troops converted by power; war credits retired → Cash; SQL on staging Supabase first | TODO |
| 4 | Vale's 6 chapters gate HQ levels (already partly: HQ 6/8/10/11/12 need Vale chapters); balance pass HQ 1–10; staged Play rollout | TODO |

## Rules for every phase
- Pure `data/*.ts` module + tests first; one `*Selector.ts` knows where numbers live.
- New persisted field → `SAVE_KEYS`, `ARRAY_FIELDS`/`OBJECT_FIELDS` if a collection,
  `ensureStateShape` normalisation, `SAVE_VERSION` bump + migration that never takes anything away.
- No grant may scale with income (money-printer rule).
- Selectors return primitives; heavy reads go through `getState()` on a `useScreenNow` tick.
- `npx tsc --noEmit`, `npx jest`, `npx eslint <changed files>` must pass before committing.
