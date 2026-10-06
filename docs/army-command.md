# Army Command

## Canonical Army

Signed-in players enter the server-verified Army Command directly from the Army
tab. The Dashboard, World map toolbar, estate inspector, and World briefing use
the same navigation destinations for Command, Training, Development, Medical,
Treasury, Joint Operations, and Reports. The map mission composer reads this
same server roster; there is no separate map army or local-to-ranked transfer.

`useWorldSession` publishes normalized responses into the owner-scoped
`worldStore`. Same-owner screen mounts retain the latest snapshot; older server
responses and late responses from another account cannot overwrite it. Power,
troops, injuries, deployments and read markers therefore agree across surfaces.
Dashboard status and the Army badge use verified data for signed-in accounts.
Profile records show verified military metrics separately from offline history.

Guests keep the offline Army. Signed-in players can explicitly open the Offline
Campaign Archive to access their preserved troops, heroes and campaigns. Local
Army notifications are labeled Offline and deep-link into that archive rather
than incorrectly opening a verified hospital or report list. This UI/state
unification requires no additional SQL migration; existing Military v2 and Joint
Operations deployments remain required for multiplayer.

## Local campaign

Four repeatable chapters introduce mixed formations, including Juggernauts and
Drones. Each chapter requires its predecessor and a barracks tier. The last two
also require an unexpired intelligence dossier at dispatch. Campaign defenders
cannot randomly raid the player. First clears and repeat wins are saved in
`armyCampaignWins`; rewards still obey survivor margin and transport capacity.

Attack stances trade damage against defense; cautious travel takes 20% longer.
Home defense postures affect only the local garrison. Research, commanders and
domestic industry feed the same multipliers used by combat and the forecast.
Forecasts use 48 seeded trials, not a guaranteed outcome.

Troops, defender formation, combat modifiers, commanders and supply cost are
copied at dispatch. Later upgrades or commander swaps cannot change an outgoing
mission. Reports preserve the committed modifiers and round events. Casualties
include the wounded; permanent losses exclude admitted survivors.

## Logistics

Training and treatment record their start and completion times. Catch-up splits
supply windows at discrete completions: graduates begin upkeep after training;
research and facility improvements apply after completion, not retroactively.
The existing one-hour supply cap and bounded offline raid budget remain.

Patients undergoing treatment continue to occupy hospital beds. Treat All is a
single transaction: either every waiting patient is queued and paid for, or
nothing changes. Existing emergency evacuation research may admit overflow.
Hospital occupancy and commander opportunities link through notifications.

Hero veterancy improves each commander's contribution by 1% per 100 XP, capped
at 25%. The final roster bonus remains capped at 75% per stat. Concurrent wins
accumulate XP for the commanders who actually departed with each force.

## Persistence And Multiplayer

Save schema 34 persists chapter wins and defense posture in both local and cloud
saves. Earlier saves receive balanced defense and an empty chapter record.
Legacy missions without snapshots still use their existing fallback behavior.

Regional Command builds on these chapters with district garrisons, real-fleet supply
convoys and persistent organization relationships. See `regional-command.md` for
resource accounting, operating requirements and offline behavior.

Local chapters and rival simulations are separate from the server-authoritative
Shared World. No local troops, credits, heroes or research are transferred into
ranked battles. Existing online training, healing, fortifications, research,
stances, scouting and alliance objectives continue through the World RPCs.
This update does not require a new SQL migration or change deployed functions.

## Verification

Regression coverage lives in `src/store/armyCommand.test.ts` alongside the
existing army, combat, supply, roster and save migration suites. Live Supabase
missions require a configured test account and deployed World migrations; local
unit tests do not verify that remote deployment.

Canonical navigation and archive routing are covered by
`src/lib/armyNavigation.test.ts`; snapshot ownership, stale responses and report
markers by `src/store/worldStore.test.ts`; bounded map layers by
`src/data/worldMap.test.ts`.
`src/store/worldSession.test.ts` mounts two sessions to verify shared roster
updates, late reads, sign-out isolation and command retry idempotency with mocked
RPCs, not a live database.
