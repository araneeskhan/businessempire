# Empire Capital

Empire now opens a full-screen 3D district gateway. This replaces only its landing
presentation, not the underlying economy or destination screens. The former
guided/full list is still accessible from List, including graphics fallback.

## Destinations

All thirteen existing section identifiers remain unchanged: Living City, Real
Estate, Transportation, Heavy Industry, Mega-Projects, Trophy Room, Stock Market,
Contracts, Ventures, Mergers, Black Market, Auction House and History. Selection
shows real statistics; Enter district invokes the existing section navigation.
Selection and camera gestures never purchase anything.

The same stable arrangement appears on every viewport. Distinct landmarks include
a stepped skyline, civic clock tower and fountain, logistics station/control
tower/dock, sawtooth factory roofs, framed construction site and crane, waterfront
villa and yacht, columned exchange/library, glazed venture campus, twin merger
towers with skybridge, domed auction hall and a covered underground market.
Beveled masonry, pitched roofs, archways, steps, columns, glazing and local
equipment add detail without using external licensed models.

## Gateway UI

The header prioritizes district count, owned properties and active projects.
Cash and income remain secondary. Active projects counts existing construction,
contracts and ventures. The selected landmark shows its quarter, description,
up to two live statistics and its entry action.

Quarter and localized-name search filters retain all buildings in context and
soften unrelated landmarks. Hidden labels are removed, not the district scenery.
Tapping an unrelated model clears the filter and selects that destination.
All new text has complete ten-language translations; geographic coordinates stay
LTR while the surrounding UI follows the selected language.

## Navigation And Rendering

The hub has its own Return to town control and suppresses the outer navigation
dock through `immersiveCapital`. Child 3D districts retain their own navigation;
ordinary management pages keep their existing Back header. Tutorial routing and
notification deep links remain unchanged. List mode is a session-only choice.

The shared Three.js district renderer supplies pan, zoom, picking, reset, focus
and app-visibility handling, reduced motion and resource cleanup. Static landmark
parts are merged by a small shared stone palette; scenery uses instancing.
Ambient water animation has no effect on game state. Train/crane/factory activity
is enabled only by the corresponding real state. Appearance keys exclude money
and statistics so ordinary economy ticks do not rebuild geometry.

Only the 3D Home dashboard and Empire Capital use the first-frame loading shell.
The reveal respects reduced motion and imposes no minimum loading duration.
A four-second watchdog prevents a missing graphics callback from trapping
navigation. Other screens, child districts, list views and modal bodies mount
directly without a transition loader. Real network request indicators remain.

## Validation

- `node scripts/test-capital-scene.cjs`: all thirteen models, distinct silhouettes,
  finite geometry, light/dark disposal, animation, four camera sizes, picking,
  pan, zoom and reset.
- `EmpireCapital.test.ts`: all destinations, quarter filtering, translated search,
  explicit entry, list/town controls, graphics retry and reduced motion.
- `TownNavigation.test.ts`: fullscreen dock ownership; localization catalog tests.
- `ScreenTransition.test.ts` and `afterPaint.test.ts`: first-frame readiness,
  stale navigation callbacks, cancellation, fail-open behavior and reduced motion.
- Isolated Playwright sessions: phone/desktop layouts, canvas pixels and movement,
  destination round trips and search/filter/fallback. Localized browser checks
  still need a clean startup without a restored-save report blocking navigation.

No production data or user preview settings are changed by these checks. Physical
Android/iOS performance testing is still needed before release. The other main
hubs are unchanged; this is the first 3D gateway implementation.
