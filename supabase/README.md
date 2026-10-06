# Applying Database Updates

## Player Identity Update

Apply the complete `supabase/player_identity.sql` after the base and Community
schemas. It fixes duplicate-name signup handling, repairs missing profile/ID
rows, and provides an authenticated own-profile RPC. Existing names, public IDs,
progress, and military balances are preserved. Reapplying the base setup later
replaces the signup trigger; reapply the identity update after it.

The app falls back to the existing own-profile and social-ID endpoints until
this migration is applied. See `docs/google-play-review-access.md` for review
account provisioning. Never insert passwords directly into `auth.users` or ship
a service-role key in the app.

App code changes do not automatically update a hosted Supabase database.
Open the SQL Editor for the same project configured in the app and run the
complete scripts in this order:

1. `supabase_setup.sql` at the repository root (base tables and updated columns).
2. `supabase/comms.sql` (player handles, conversations, messages and moderation).
3. `supabase/social_hub.sql` (directory, friendship requests and friends-only messages).
4. `supabase/world.sql` (shared estates and server-owned military economy).
5. Enable Supabase Cron, then run `supabase/world_scheduler.sql` (offline job settlement).

For a project already running the current Community schema, only steps 4 and 5
are new for Shared World. Run the scripts as the project administrator, not from the app.
For an existing Shared World v1 deployment, reapply the complete updated
`supabase/world.sql` to install Military v2. Existing accounts, balances and
rosters are preserved. An existing World Cron job continues using the updated
resolver and does not need to be rescheduled. Refresh World after applying it;
the new app keeps military commands disabled until the server reports v2.
The social-hub update is transactional and supports reapplication. Existing
friendships and messages are not intentionally cleared by these scripts.

Legal casework, compliance reviews and planned crime operations use the existing
JSON game save. Save schema 32 is migrated by the app on local and cloud loads;
these gameplay systems do not need additional database tables or a SQL script.

No remote SQL has been executed by this coding session. Friends and chats will
not work until the Community scripts are applied. This does not convert the
client-authoritative main economy or local ghost battles into server-verified ranked gameplay.
Shared World has a separate verified military roster and resource balance.
See `docs/shared-world.md` for deployment, gameplay rules and release boundaries.

## Missing Community Tables

An error such as `relation "public.social_handles" does not exist` means the
required Community tables are absent in the selected project. `comms.sql`
creates player handles and blocks; `social_hub.sql` creates friendships. Run
both complete scripts, in that order, and rerun the complete `world.sql`.
Do not create an empty placeholder table or run only the failing World query;
the prerequisite scripts also install permissions and RPCs required by the app.

The World migration is wrapped in a transaction. A failed execution does not
commit its military changes; any earlier successful deployment remains intact.
If an SQL session explicitly reports an aborted transaction, run `ROLLBACK;`
before retrying. The dependent scripts now validate prerequisite tables before
making their own changes. These guards and recovery steps have not been
executed against a hosted database by this coding session.
## Connected Operations Update

For this update, apply the complete current files in this order:

1. `world.sql` (revision `military-v2-estates-20261003`)
2. `world_operations.sql`
3. `save_revisions.sql`
4. `gameplay_analytics.sql`

Base/Community prerequisites must already be installed. See
`docs/connected-operations.md` for first-install prerequisites and behavior.
Cloud save revision protection deliberately disables older clients' direct
upserts. Coordinate the database migration with the updated app deployment.
These new migrations have not been executed against hosted Supabase or tested
in this implementation pass.

## Player Estate Browser

Reapply the complete current `world.sql` for the player browser and public
estate economy fields. It adds `world_players` and bounded World activity
timestamps without resetting accounts or troops. The browser shows real,
enrolled players in the same World, nearest first, in pages of 24. Blocking
filters apply to region, search, and directory results.

Public net worth and lifetime earnings come from the existing cloud/leaderboard
record, not a verified business economy or a live military balance. No private
save blob, auth UUID, email, troop composition, or exact war chest is exposed.
Guests retain their local estate; multiplayer browsing requires sign-in and
World enrollment. No hosted SQL was run by this coding session.
