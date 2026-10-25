# Simpler 3D Navigation

This pass keeps the existing worlds and one-tap building entry. It changes presentation and navigation only, not progression, prices, rewards, timers, balances, or saved preferences.

- Town signs explain each destination with a short purpose, such as income and assets or taxes and protection.
- Town, Empire Capital, and all seven facility hubs share a compact direct-action dock and a searchable Places menu. A real attention flag takes priority; otherwise the dock uses a core destination. It never claims an investment is affordable or optimal.
- The optional menu explains each place and shows actual counters, attention, work state, and countdowns. Rows open their real destination without an intermediate preview. All systems remains available for the original overview.
- Capital categories are grouped together inside Places instead of occupying a permanent filter strip across the world. The map search cannot accidentally remove destinations from the menu.
- Facility labels use short actions, collision spacing, and edge clamping. Main totals remain in the existing readouts. Dock height is measured so labels and camera controls reserve its space.
- Zoom controls are collapsed by default, while reset and existing touch gestures remain available. This applies to Town, Capital, facility hubs, properties, transport, and industry.
- New copy covers all ten game languages. Right-to-left menus do not mirror the 3D geography. Only timed menu entries subscribe to the clock, and closed menus do not mount their countdowns.

No settings were changed and no purchases, upgrades, claims, or combat orders were issued during the navigation checks. The preview was inspected at desktop and phone widths; this does not replace native Android device testing.

## Map touch follow-up

Decorative readouts and empty control-frame space now let touches reach the map. The World Map captures movement before estate and venue buttons can retain the gesture. Real controls, search fields, inspectors, and scrolling menus remain interactive.

Town, Capital, and the facility/property/transport/industry maps share a label gesture layer. Swipes over labels use the existing scene camera; normal taps keep their original destinations. A shared tap guard prevents a drag release from also opening a building. The initial swipe distance is retained even though PanResponder resets its gesture deltas on grant. Pinching rebases when the finger count changes, avoiding centroid jumps. These handlers use refs and do not add an animation loop or change game data.

Browser checks verified panning from a venue label and the sector summary frame, then swiping a Capital label without navigating and tapping it to open Real Estate. Automated cases cover touch slop, quick swipes, drag-click suppression, cancellation, callback freshness, and two-finger transitions. Native Android finger gestures still need a physical-device check.

## Verification

Follow-up presentation work adds amber refurbishment markers to worn owned properties (hidden while refurbishment is underway) and empty-fuel markers plus a direct fuel-market action in Transport. New warning copy covers all ten languages. Utility destinations use fixed screen-side icon buttons, outside the scene and its gesture layer. They have no map anchors, pedestals, or approach paths. The toolbar has bounded independent scrolling on short screens. Portfolio keeps Goals, Daily, Strategy, Rivals, and Trophies as buildings; only Stats, Ledger, and Chronicle use its fixed toolbar. Other utility shortcuts include Empire History, HQ economy/prestige, Army map/reports, Legal alerts, and city/square journals and rewards. Physical facilities and their drag handling remain on the map.

Verified on October 25, 2026: the earlier warnings pass passed all 161 suites and 1,965 tests. The fixed-sidebar correction passed 48 focused tests across five suites, TypeScript, ESLint, and the Git whitespace check. Browser measurements confirmed that HQ's Economy shortcut stayed at x=8/y=203 while a pan moved the Command building by 70/-60 pixels. Regression checks keep the fixed shortcuts outside the scene, preserve access without projected markers, and specifically retain Portfolio's five gameplay buildings. Further preview navigation was left alone while the user tested. Property warnings and fuel-market behavior retain their earlier validation. Native Android rendering, performance, and finger gestures still require device verification.
