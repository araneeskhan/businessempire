# Empire Events and Profile

The Events drawer entry reuses the existing CEO event engine. Six categories
cover business, districts, logistics, legal, underworld and military decisions.
New briefings include supplier negotiation, tenant assemblies, neighborhood
festivals, priority deliveries, compliance workshops, informants and joint
field exercises. Some offer a third negotiated alternative.

The introductory briefing is scripted and has no cash reward. Subsequent
offers retain the existing eight-minute minimum cooldown and randomized draw.
The recent-event exclusion window remains bounded. A briefing lasts ten
minutes and may be closed without choosing. An expired or irrelevant offer is
recorded as passed without automatically applying penalties.

Cash consequences use a fixed income quote captured when the offer appears.
Choices check current cash, fuel and supplies before committing, and reject
duplicate or stale replies. District effects apply only to owned districts.
Surges use the existing capped stacking system. Cash decisions enter the
transaction ledger; resolved choices enter the Chronicle and decision history.

Schema 31 persists active offers, deadlines, quotes, the latest 24 reports,
and lifetime decision counters. Local and cloud saves use the same
normalization, restoring catalog effects rather than accepting saved effect
definitions. Prestige retains career/history but clears its current offer.
Full progress resets clear both. No new SQL schema is needed for these JSON
save fields; player IDs still use the existing social-hub RPC migration.

Profile now separates Overview, Record and Account. Financial values subscribe
in small child components. Empire Age is wall-clock age, not active play time.
Property condition is weighted by owned units; active synergies use actual
expiry timestamps. Decision specialties are earned after five resolved events
in each category. Guests have no public player ID and cannot lose their local
empire through a misleading sign-in button.

Regression cases are in `src/store/empireEvents.test.ts`. Tests, bundling and
visual checks were not run during this pass, per the user's earlier request.
