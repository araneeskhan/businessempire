# Property operating models

## Player flow

Open Empire Operations, select Tenants and an acquired property. The operating model
selector offers compatible choices: flexible leasing, community housing, student
housing, premium residences or business suites. Physical fit-outs remain separate.
The existing 3D controls and theme surfaces are reused for both themes.

Each model defines tenant audiences, rent limits, minimum condition, required care,
administration cost and a disclosed operating service charge. Reputation or demand
in the property's district affects the occupancy offered at signing. Fit-outs,
housing research and audience campaigns feed the same occupancy quote.

The preview and store transaction both call `quoteTenantLease`. Signed occupancy and
operating charges are saved in the lease, not recalculated from later district changes.
Tenant service visits and negotiated concessions can still amend the signed occupancy.
Condition and care affect ongoing yield. The operating charge is deducted in
`leaseIncomeMultiplier`, shared by live and offline income, and only covers signed units.
Later purchases are not silently enrolled. The multiplier ends at lease expiry.

Renewal preserves the agreed model and charge, requires its condition standard (at
least 60%) and its care commitment, and remains limited to one extension per lease.
The UI displays affordability and eligibility reasons. Signing waits for acquisitions,
refurbishment, upgrades and fit-outs. Purchases and fit-outs cannot overlap each other.

## Persistence and scope

Local save schema 40 normalizes the optional lease metadata. Legacy leases keep their
original terms and receive no additional operating charge. Known models retain valid
snapshotted charges; malformed charges fall back to catalog rates. Unknown models and
incompatible property/tenant combinations are rejected during hydration.

No Supabase migration or new polling loop is required. This is the existing local
property economy, not a server-authoritative ranked economy or anti-cheat boundary.
There is no permanent conversion timer or extra passive bonus state.

## Verification

Focused coverage includes quote compatibility, quality requirements, service charges,
signed-unit accounting, expiry, hydration, old-save migration, insufficient funds,
income settlement, repeated signing, renewal and mutually exclusive property work.
TypeScript and the focused regression suite are run for this pass. No device visual
inspection or production build is included; both themes still need manual visual QA.
