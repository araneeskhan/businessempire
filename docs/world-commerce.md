# World Commerce

Implemented in the Living City > Supply > Trade / Companies views. This is a
verified online economy, not a synchronization of the editable offline wallet.

## Deployment Status

The user reports applying `supabase/world_commerce.sql` to production. Live
verification on 2026-10-13 confirmed that authenticated commerce reads load the
four-good market, verified balances, storage limits and all six estate branches.
Anonymous requests to both new RPCs return HTTP 401 / PostgreSQL 42501
(permission denied). No purchases, trades, production jobs or manual balance
changes were submitted during verification. Reads perform normal server
regeneration and settlement.

The migration was also tested in disposable PGlite with the current world,
operations and alliance-project migrations. It can be reapplied without
resetting inventory, orders, jobs or companies, but was not rerun during live
verification. No app secrets or new environment variables are required; the
existing authenticated Supabase client uses the two new RPCs.

The 24-hour exchange-age gate is intentional and remains enforced on the live
account. Production is available before that gate; trading and acquisitions also
require 20 server-trained troops. Native transaction and separate-session staging
concurrency testing remain required before treating the feature as release-ready.

## Commerce Interface

Trade now separates Buy, Sell and Produce. Only the active workflow mounts its
forms. The four-good selector includes available stock; the storage line includes
reserved units and per-good capacity. World credits and supplies remain visibly
separate from the offline empire economy.

Sale previews show the full listing value, bounded quantity shortcuts and exact
price/stock validation. Open offers and withdrawals live under Sell; receipts are
collapsed until requested. Empty markets link to production without fake offers.
Expired offers cannot be bought from a stale screen. Unlock requirements show
membership time and server-trained troops independently, with a direct training
link. The server eligibility flag remains authoritative after countdowns finish.

Companies show owned branches first. Each available branch has its own expanded
review and acquisition approach, with total price, integration time and hourly
output shown together. Pending commands and read errors still disable spending;
no economy rules, save fields or SQL deployment changed in this UI revision.

## Economy Rules

- Four goods: Structural Steel, Synthetic Fuel, Microchips and Pharmaceuticals.
- Manufacturing consumes existing verified military credits. Batches of
  10 / 50 / 100 take 2 / 10 / 20 minutes. Only one batch runs per account.
- Inventory holds 2,000 units per good, INCLUDING escrow and pending output.
  Local industrial inventory and local money never enter this ledger.
- Quartermaster deliveries consume verified goods for verified military supplies.
  The existing 500-supply cap remains intact.
- Trades and acquisitions unlock after 24 hours from first exchange access and
  20 server-trained troops. Production and quartermaster deliveries are available
  earlier. Client level, local troops and asserted assets grant no eligibility.
- Fixed price bands, 10 open offers, 24-hour expiry and 200 daily traded units
  per account (buys plus sales, UTC day) limit abuse. They do not prove account
  uniqueness or eliminate coordinated alternate-account abuse.
- Buyers may purchase part or all of an offer. Credits and goods transfer in one
  transaction. Seller credit headroom includes pending military loot escrow;
  full storage rejects a trade without burning either resource.
- Cancelled and expired orders refund only remaining escrow, exactly once.
  Expiry settlement is lazy on seller access; expired orders cannot be bought.
- Offers are world-scoped and honor blocks in either direction. The book is
  price/time sorted with 30-offer pages. Receipts show the last 30 actor trades.

## Acquisitions

Each estate has six geographically labelled local branches. One shared set of
six companies would exclude almost every player in a populated world. Branch
ownership is server-held and isolated by estate, not faked in the local save.

An account can own two companies. Preserve retains existing hourly output;
modernize costs 900 additional credits, adds 30 minutes of integration and
increases output by two units per hour. Capital commits immediately, with no
resale or refund. Integration takes server time; collection begins after a full
production hour. At most 24 completed hours are banked, partial-hour progress
is retained, and failed storage checks do not consume output. These holdings
grant goods, not combat multipliers or offline-city income.

## Transaction Safety

Private tables have RLS, no direct client grants, and helpers are not callable by
authenticated or anonymous clients. Public RPCs are authenticated-only security
definers with fixed empty search paths. Commands bind the authenticated owner,
validate timestamps/quantities, use the existing world economy locks and command
limits, and store an actor-scoped UUID plus exact payload signature.

The client saves the request BEFORE transmission in owner-scoped AsyncStorage.
Timeouts, missing confirmations, owner changes and economy lock contention retain
that request. The player must confirm it before another operation. Successful
confirmation or a definitive server rejection clears it. Navigation and restart
reuse its exact token; never generate a replacement for an ambiguous result.
Shared clock subscriptions refresh focused views without adding game intervals.

The migration uses nonblocking world settlement/economy locks to avoid waiting
on the economy lock while military processing already holds account rows.
Lock contention returns a retryable message without changing balances.

## Verification

```powershell
npx tsc --noEmit
npx jest --runInBand
node scripts/test-world-commerce.mjs
```

The SQL script uses only disposable in-memory PostgreSQL, including current
world operations and alliance-project migrations. It never reads credentials or
connects to Supabase. PGlite's single connection checks competing stale requests,
not independent PostgreSQL sessions. Before production launch, test concurrent
fills/acquisitions and military settlement with separate staging sessions, then
test account switching, lost responses, app restarts and both native platforms.

Existing cloud saves need no schema/version change; no online balance is stored
in the local game save. Live read/access checks are complete; transaction load
testing, device QA and native release building remain separate verification steps.
