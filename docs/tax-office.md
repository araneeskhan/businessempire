# Tax Office

These are game economy rules, not real-world tax rules.

## How deductions work

1. Credited operating earnings accrue a filing liability. A forecast of an entire hour is no longer a bill. The live income stream covers property, sub-business, and transport earnings after their existing income modifiers; it is not a full accounting calculation of every separate expense.
2. Front allowances are proportional to credited time. Offshore routing shelters a share of actual earnings. Government reputation, active legislation, and haven discounts reduce the tax rate. Improvements affect new earnings, not already assessed income.
3. Hourly filings close on a fixed deadline. Automatic filing is enabled by default and pays the accrued balance from cash. Advance and partial payments do not restart the deadline or immediately award trust.
4. Unpaid tax incurs a one-time 20% late fee. In automatic mode only the uncovered shortfall is penalized. In manual mode the unpaid balance is collected with the late fee at the deadline. Remaining amounts become arrears; fees do not compound on existing arrears.
5. Arrears withhold up to 30% of actual credited operating income, capped at the debt. Wallet/vault credit, debt reduction, and total tax paid commit together. Elapsed time alone never forgives debt.

Example: $1,000 of unsheltered operating earnings at a 20% rate accrues $200 tax. With $150 cash at automatic filing, $150 is paid and only $50 is overdue. The $10 fee makes the new debt $60. A subsequent $100 income credit withholds $30 toward that debt and credits $70 to cash.

The regular income tick, reduced offline earnings, front-business income, and Legal Vault interest use the same credit engine. Front/vault income is booked when credited and does not claim a second time-based front allowance. Existing reward grants, crime payouts, capital transfers, stock trading/dividend rules, industry sale/export payouts, and foreign offshore vault yields are not newly taxed by this pass.

## Engagement and safeguards

- A positive-tax compliant filing advances the streak and earns trust once. Empty periods do not create bills, penalties, receipts, or streak rewards.
- Records reconciliation takes 45 seconds, requires at least $1,000 of accrued tax, and uses the same counsel as case evidence/compliance work. One review per filing grants up to 8% of the starting unpaid balance, capped at the remaining liability. Its fee is 25% of that quoted credit, with a $20 minimum. It never grants cash.
- The Legal screen shows actual booked earnings, sheltered earnings, assessment, credits, payments, deadline, and recent receipts using the existing light/dark UI3D components.
- Filing receipts are capped at 24. Dashboard alerts and ledger liabilities distinguish scheduled automatic payment from a manual or underfunded filing.
- Reviews and filings are idempotent across ticks and save/load. A tax-extension ad cannot reopen an already closed filing. An active audit is not restarted by every legal tick; tax/debt payments remain available during it.
- Vault balance changes settle interest on the previous principal. Frozen audit time cannot earn catch-up interest, including after an early audit settlement.
- Offline earnings split at tax deadlines, legislation expiry, treaty transitions, and the existing actual property-work income boundaries. Unproductive offline hours do not invent assessments.
- Accrued tax and arrears survive prestige. The confirmation modal states the remaining liability.

## Save Compatibility

Save version 37 stores the open filing, automatic-payment preference, records review, and receipts through the shared local/cloud save schema. A legacy outstanding assessment is carried once and visibly labelled; existing arrears are preserved. Missing tax fields in another account's partial save cannot inherit the current local empire's ledger. No Supabase table or SQL migration is required.

## Code

- `src/data/taxFiling.ts`: monetary rounding, filing records, actual withholding, review quotes, validation.
- `src/store/taxOffice.ts`: shared tax policy, boundary allocation, and atomic filing/credit patches.
- `src/store/slices/legalTaxSlice.ts`: payment actions, shared counsel, vault settlement, and legal consequences.
- `src/components/TaxOffice.tsx`: the Legal screen filing and recovery interface.
- `src/store/taxOffice.test.ts`: regression cases for collection, deadlines, reviews, offline allocation, audits, vault changes, prestige, and persistence.

This remains a client-side simulation system. It is not server-verified anti-cheat accounting for ranked multiplayer.
