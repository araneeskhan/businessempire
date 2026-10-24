# Shared Player Atlas

## Implemented

- Original coordinate-stable illustrated terrain: winding roads, rivers/bridges, lakes, groves, mountains and walled business estates. Moving home or viewing another player's estate does not rearrange the geography. Terrain rendering is bounded to visible sectors.
- Every signed-in player gets one fictional, protected estate. A profile trigger covers new accounts; a bounded backfill covers existing profiles; app sign-in and map startup retry enrollment without requiring a manual Army visit. Enrollment is idempotent and never enables raids.
- The player directory uses global keyset pagination, 24 estates at a time. Search matches public names, empire names and player codes across worlds. Selecting a foreign estate switches the displayed world. The Home control returns to the player's own world.
- Each world has 96 x 96 coordinate slots and an admission limit of 4,000 estates. The allocator opens another world when needed. Region responses draw at most 120 estates; crowded areas show a zoom notice, and the directory still reaches every player.
- Public inspection shows names, fictional coordinates, reported public net worth/earnings, permitted property silhouettes and public military power. It does not return raw save JSON, vault balances, emails, auth user IDs, private troop composition or private command journals.
- Blocks apply in both directions across search, region browsing and the directory. Cross-world browsing does not allow cross-world military dispatch. Existing opt-in, shield and battle validation remain enforced by the military server.
- Estates persist when players log out. The activity timestamp is a conservative activity indicator, not proof of a currently connected session. No physical/GPS location is requested or displayed.

## Map Presentation

The atlas now uses shaded woodland clusters, faceted ridges, small decorative hamlets, planted fields, irregular ponds and paved venue approaches. Reusable SVG groups keep negative-coordinate artwork intact and avoid repeating full tree geometry. Deterministic feature hashes spread scenery throughout each sector; all views use the same coordinate-based terrain.

Roads share edge heights with neighboring sectors. River curves share position and tangent at every sector join, and bridges follow their intersections with roads. These are cosmetic paths, not changes to march distance or combat terrain. Decorative hamlets are not player estates and have no player interactions.

An occupancy index leaves room around actual estates and venues, including ones hidden by a layer filter. Selected estates render last. Names use the game's typography, venue names follow the selected language, and the minimap includes terrain and river geography. Zoom controls sit below the destination tools to avoid covering landmarks on narrow screens. No new database migration is required for this presentation update.

Player landmarks now retain a readable full-building silhouette at low zoom;
ambient houses and windmills use a much smaller scenery scale. A spatial layout
pass reduces adjacent-player overlap and prioritizes home/selected names without
moving real coordinates. The same bounds drive native and web hit targets.
Quiet empire-name labels replace repeated rectangular player cards; full public
details remain in a compact scrollable inspector with expandable property detail.

Shoreline docks, small boats and occasional ruins extend the existing rivers,
bridges, fields and groves. Decorations remain deterministic and noninteractive;
they never represent additional players. The native water-gradient midpoint uses
a numeric offset accepted by react-native-svg.

Drag velocity is sampled and smoothed, with stale samples discarded and pinch
transitions resetting momentum. Animation frames paint cached-layer transforms
directly instead of scheduling another paint frame. Pinch anchoring, cached-view
rebasing, background cancellation, drag-versus-tap suppression and reduced motion
are preserved. Reset restores the initial zoom as well as the map layers.

## Deployment Requirements

This work creates migration files but does not execute SQL against the live Supabase project.

After the existing base/social schemas, `supabase/world.sql` and `supabase/world_operations.sql`, apply **`supabase/world_public_map.sql`**. This map migration is independent of the unfinished business-economy cutover.

The migration backfills up to 500 existing profiles. For a larger player base, run the following as an administrator until `remaining` is zero:

```sql
select public.world_backfill_estates(500);
```

Player roles cannot invoke that administrator operation. New profile creation remains usable if enrollment temporarily fails: the trigger emits an operational warning, and the app retries on sign-in/foreground with bounded backoff.

Older servers remain usable through the existing local-world RPC fallback. Global directory/search/visits require this new map migration. Old app versions can read their original world as before; new profile triggers also make their estates discoverable.

## Verification

```powershell
node scripts/test-world-public-map.mjs
npx jest --runInBand --silent worldLandscape worldAtlas WorldAtlas WorldPlayers WorldMap worldSession useWorldRegistration
```

The disposable SQL test exercises profile backfill, protected/idempotent enrollment, cross-world visibility, owner privacy, blocking, a full 4,000-player world, all 4,003 other entries across cursor pages, and bounded dense-region responses. It does not connect to Supabase or prove production multi-connection load capacity. Android device/resume checks and staging concurrency tests remain release gates.
