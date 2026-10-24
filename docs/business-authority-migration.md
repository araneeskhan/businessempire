# Server-Owned Business Migration

## Decision And Current Scope

The user chose actual server-owned businesses and purchases on 2026-10-18. Separate military logistics contracts are not the chosen substitute.

The business SQL is **staging-only**, not a completed live economy migration. The foundation now has the complete 25-type catalog, server quotes/debits, timed purchase/upgrade jobs, baseline offline settlement and one-time grandfathering. It deliberately does not replace the current client business wallet or military supply regeneration. These migration files have not been deployed by this work.

`cutover_ready` is hard-coded false in the snapshot and migration result. The client parser also rejects true or unknown versions. Applying this file cannot silently change a player's current economy. This is intentional: switching ownership while leaving client-controlled income and spending active would create an editable source of money for supposedly verified purchases.

## Implemented Foundation

- `business_private.catalog` and versioned `asset_rules`: all 12 properties and 13 fleets, generated from the actual TypeScript catalogs. Disabled by default; no guessed supply rates are activated. Rewriting a published version fails instead of silently changing existing rules.
- `business_private.accounts`: reviewed regular business cash, source-save revision and ownership revision. No vault balances are imported.
- `business_private.holdings`: property/fleet quantities, levels, assignment count and revision, constrained by catalog identity.
- `business_private.migration_receipts`: original reviewed manifest, note, source revision and stable result. Replays cannot grant twice or change an earlier grant.
- `business_approve_migration`: executable only by the service role, never by player roles. It locks the source save, rejects stale reviews, validates catalog limits, rejects unknown fields and duplicate assets, and commits the baseline atomically.
- `business_authority_snapshot`: read-only, authenticated and bound to `auth.uid()`. It does not enroll players, upload local progress or publish anybody else's holdings.
- `readBusinessAuthority`: validates the staged contract and rejects a response if the authenticated owner changes before completion. It is not wired to replace the current game store.
- `business_quote` / `business_commit`: authenticated, owner-scoped and locked. Quotes expire after 60 seconds and commit once with a stable retry token. Changed balances, discounts, catalog versions and active work invalidate stale orders. The client cannot submit a price or elapsed time.
- `business_private.work`: timed property closings and property/fleet upgrades. Completed jobs settle once; new ownership and rates do not earn retroactively before completion. Purchases and upgrades on an assigned or busy asset are rejected.
- `business_private.wallet_journal`: paired debits and earned baseline credits with the resulting balance, job and request IDs. Decimal monetary values remain PostgreSQL numerics rather than JavaScript floating-point wallet deltas.
- `business_private.economy_context`: per-account staging enrollment, trusted discounts/region access, separate baseline-income opt-in and bounded server-time checkpoint. No player can enroll themselves. The baseline income implementation is not a substitute for remaining modifiers, taxes, upkeep and other income sources.
- `business_grandfather_cloud`: service-role-only adoption from the locked server cloud row, not an app-supplied manifest. It keeps the complete source JSON in a private immutable-by-API adoption record, grants business cash/holdings once, and preserves saved pricing/manager state. The original cloud row is unchanged.

Private tables use RLS with no direct player grants. Migration functions have a fixed empty search path and no dynamic SQL. The service-role credential must never appear in the app.

## Legacy Progress Is Not Proof

Existing cloud saves were client-authored. A cloud revision proves which snapshot was reviewed, not that its historical purchases or money were earned honestly.

**Approved policy:** grandfather the full cloud save as a one-time administrative grant. This deliberately accepts any previously edited history; it does not certify that the balances were earned. `business_grandfather_cloud` captures the entire original save, including vaults, inventory, routes, local armies and unrelated progression. Only the currently implemented business fields are projected into the staged ledger; other fields are preserved, not discarded or relabeled as verified multiplayer troops.

Do not expose the service-role operation through a player-facing function that blindly forwards JSON. Adoption selects the owner's current cloud row, locks and checks its revision, and uses a permanent owner-unique receipt. Later uploads and different receipt IDs cannot repeat or replace the grant. No economy enrollment happens during adoption.

Unknown assets, unsupported monetary ranges and paid in-flight business work produce `needs_attention` and retain the full frozen save. Nothing is silently clamped, omitted or partially granted. A later explicit converter must finish these frozen adoptions; simply uploading a new save does not rewrite their baseline. Local-only players must first deliberately save their progress to cloud through the existing conflict-choice flow. Do not automatically upload or adopt their local save.

The source save is retained unchanged. Reviewed ownership cannot be replaced by a second migration receipt, and the receipt is not expired like an ordinary short-lived command retry token.

## Remaining Cutover Gates

1. Complete final economic parity checks beyond the generated catalog: every existing bonus, maintenance/care policy, payroll, fuel, condition, route and timed effect must be ported. The exact-decimal server pricing implementation must be compared with legacy floating-point rounding at extreme quantities before cutover.
2. Finish grandfathering converters for all pending paid work and the preserved non-business progression fields. Provide a controlled finalize path for frozen `needs_attention` records. Freeze affected economic commands during the actual cutover and block conflicting old-client mutations. The one-time baseline policy is decided; conversion and operational rollout are not complete.
3. Implement the authoritative business wallet and all income and spending paths that can fund properties/fleets: purchases, upgrades, sales, repairs, fleet fuel/upkeep, rewards, taxes, loans, markets, transfers, prestige and shared economy effects. Client tick income must never be uploaded as a trusted delta.
4. Connect the implemented purchase/upgrade APIs to signed-in pending/error/retry UI only when the shared wallet is ready. Extend transactional APIs to sales, repairs, assignments and the rest of the economy. No optimistic local money award may become authoritative ownership.
5. Extend the implemented bounded offline scheduler to split at every remaining rate change: sales, repairs, fleet assignments, boosts, taxes and upkeep. Existing baseline settlement already splits closings/upgrades and uses a server clock read after acquiring locks.
6. Connect military supplies to verified productive properties and available fleet allocations. Define storage/rates in the server catalog and remove old regeneration only in the same coordinated release. Vehicles assigned to supplies cannot also claim the same capacity elsewhere.
7. Replace signed-in economic selectors/actions behind a new versioned capability. Old clients must be blocked from conflicting mutations, not allowed to keep a second spendable wallet.
8. Run staging multi-connection races, actual Android resume/network tests, migration rollback drills and balance comparisons. Only then publish a new capability/version that can enable cutover.

## Verification

Run from the repository root:

```powershell
node scripts/test-business-authority.mjs
node scripts/business-catalog.cjs
node scripts/test-business-economy.mjs
npx jest --runInBand --silent businessAuthority armyRoster WorldWarRoom
```

The SQL script uses the existing test-only PGlite runtime at `node_modules/.cache/sql-validation`. It creates a disposable database and never reads `.env`, credentials or a remote database. It checks migration reapplication, role permissions, stale revisions, manifest validation, receipt replay, owner privacy and preservation of legacy saves. This single-connection test does not prove production race safety or deploy anything.

Do not apply this foundation alone to production as an Army supply upgrade. Existing supplies and business gameplay are intentionally unchanged until the full cutover gates are met.

## Staging Apply Order

1. Existing profiles and revisioned cloud-save migrations.
2. `supabase/business_authority.sql`.
3. `supabase/business_economy.sql`.
4. `supabase/business_catalog.sql` (regenerate with `node scripts/business-catalog.cjs --write` after approved catalog edits).
5. `supabase/business_grandfathering.sql`.

Applying these files creates no staging enrollment. Keep `staging_enabled` and `base_income_enabled` false outside disposable tests until the preserved metadata and complete economy have been verified. Never enable baseline income for real players as though it included every existing bonus or expense.
