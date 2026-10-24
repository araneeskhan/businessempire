# Guided Player Experience

Guided is a presentation preference, not a difficulty mode. Purchase rules,
balances, rewards, timers, online commands, and cloud-save data are unchanged.

## Entry And Persistence

- New or early accounts default to Guided after both preference and game storage
  hydrate. Established players retain All systems by default.
- The initial choice is retained across progression. Players can switch from
  Home, Empire, or Settings at any time.
- Only the mode is persisted in `business-empire-guidance`, separately from the
  game save. Invalid or unavailable preference storage does not block play.
- Guided uses the first three tutorial steps. An older save on an advanced
  tutorial step does not dim Guided screens or force property details open.
  All systems retains the longer tour. Skip tutorial completes either tour.

## Information Hierarchy

- Home: one property next step, real cost and marginal base income, daily rewards,
  and milestones. Live event and operations decisions remain visible without the
  full daily-desk controls. Pending property work is shown as waiting.
- Empire: properties and history first; City and Contracts appear after ownership.
  Other sectors remain available through Explore more businesses.
- Properties: single purchases and a shorter catalog initially. Review dialogs
  explain cost, added base income and opening time before exposing optional
  managers, tenants, upkeep, campaigns, selling, and yield details.
- Living City: the next story decision precedes the district scene. Masterplans
  and reports are expandable; recovery and active rival pressure remain visible.
- Legal: tax balance, deadline, filing, payments and debt recovery stay prominent.
  Calculation, optional records work and donations are expandable. An active
  records review, audit or high suspicion keeps relevant details visible.
- HQ, Crime, Portfolio and Transport: fewer primary tabs, with secondary sections
  behind More sections. Tabs with alerts remain visible. Notification links to
  secondary sections reveal their destination automatically.
- Portfolio: all claimable goals remain visible; guided featured goals prioritize
  nearby core objectives across distinct metrics, rather than one distant target
  from each difficulty tier. Category filters and long-term goals remain available.
- Industry: an expandable quick-start explains the existing production loop.
- Local Army: train, scout, supply and recover first; command details and research
  are expandable. This pass does not redesign authenticated multiplayer command.

New guidance copy is included in all ten supported language columns. This does
not imply that unrelated pre-existing translation gaps have been completed.

## Verification

Focused tests cover quotes, waiting states, no-spend review, mode persistence,
delayed hydration, tutorial limits, expandable controls, notification destinations,
urgent tabs, tax/debt visibility, active reviews, nearby goals, and translations.
Living City and Industry tests retain their confirmation-before-spending checks.

Browser QA uses the existing save without purchases, reward claims or resets.
Native ad delivery and signed-in multiplayer still require device/backend QA.
