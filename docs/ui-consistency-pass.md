# Town UI Consistency Pass

## Presentation Rules

- Home and Empire Capital are the only routes with a first-frame loading veil.
  Ordinary pages, facility hubs, list views and dialog bodies mount directly.
  Genuine authentication, network, ad and cloud-save progress indicators remain.
- Full-screen districts retain their scenery. Detailed management views use
  their district background with a quiet header rather than another full-screen
  illustration or a new decorative container.
- Back returns to the containing district. A teal house returns to town.
  Dialog close controls are round; destructive actions keep explicit labels.
- Long labels may wrap. Icon columns do not shrink into the text. Small controls
  retain expanded touch targets, and custom text sizes get matching line heights.
- Phone summaries with four metrics wrap into two columns instead of hiding
  important values behind ellipses. Trophy Room headings, badges and metrics wrap.
- Scrollable section tabs reveal the selected destination after building or
  notification navigation. Logical RTL ordering uses a stable physical scroll
  coordinate system.
- Empty states sit on the district canvas. Framed dialogs, actionable repeated
  items and real tools keep their material surfaces.

## Updated Surfaces

Profile uses Portfolio scenery, a compact identity on Record/Account, an expanded
identity on Overview, and immediate Settings access. Functional account controls
use consistently sized Lucide icons. Community uses the same district header.

Boardroom, generic event, report and reward dialogs now use Modal3D. Confirmation
dialogs scroll on short displays. Existing claim, cancel, close and purchase
callbacks remain explicit; opening a dialog does not select or claim anything.
The account-link form follows the selected light/dark materials, keeps email and
password inputs LTR, and retains the existing authentication flow guards.

Profile ranks, avatar labels, reward actions, age/streak counters and operating
summaries have complete common-catalog rows in all ten supported languages.
Script-compatible system fonts now retain the original display/control weight
instead of flattening Arabic, Urdu, Hindi and Chinese headings to regular text.
Player-authored names and bios remain literal.

Browser renderers release the WebGL context when a scene canvas unmounts. Three.js
resource disposal alone does not release the browser context slot. Same-canvas
resizes retain their context; a deferred ownership check permits effect replay
without discarding a replacement renderer's live context.

## Audit And Verification

`node scripts/audit-ui-surfaces.cjs` inventories screen/dialog entry-point files
and their shared frames. This inventory is source coverage, not a claim that
every conditional dialog state has been exercised.

Browser navigation checks cover Portfolio/HQ section tabs, all thirteen Empire
destinations, all twenty-one local Army/Crime/Legal facility detail destinations,
profile sections/editor, Settings, language rows, daily rewards, events,
operations, guest Community and the leaderboard. Phone and narrow-phone layouts
are included; Profile additionally covers landscape and desktop.

Focused regressions cover immediate dialog mounting, Home/Capital-only loading,
disabled/muted controls, font line heights, compact metric wrapping, non-spending
dialog opening, report values, required-event dismissal, and browser graphics
context release. Existing authentication/save tests remain relevant.

The latest full automated run passed 147 suites / 1,833 tests. Browser
theme checks include French dark mode and Arabic RTL, portrait and landscape
account forms, password visibility controls, and language rows. These checks
use isolated guest contexts, never the player's active browser save/settings.

## Detail And Executive Follow-Up

Portfolio and HQ now have full-screen interactive Three.js quarters. Their
fourteen buildings route to the original detailed views, with quick List access,
tutorial and notification routing retained. No new loading veil is introduced.
The facility geometry check covers all five operational/executive districts.

SearchField3D unifies scene, property, map-player, community and stock searches:
surface-aware contrast, 16px input, clear touch target, keyboard submit, disabled
autocorrection and optional progress feedback. Queries remain literal and existing
search timing, pagination and server guards remain unchanged.

Shared dialogs measure wrapped header height when allocating body space. Long
action groups can scroll independently on short displays; property actions sit
side by side in landscape. Required dialogs remain non-dismissible, and opening
any dialog still does not execute an economic or battle action. iOS receives a
keyboard-avoiding frame; native keyboard behavior remains a device check.

Property model previews have bounded portrait/landscape sizes and an explicit
fallback. Property tiers no longer expose raw internal identifiers. Army report
metadata wraps the full opponent name, while comparison headings avoid repeating
long names. The introductory text describes actual actions in plain language.

Browser checks use disposable, unsigned-in contexts. Executive navigation checks
cover fourteen details and both list fallbacks at 320/430/844/1440 widths, including
nonblank pixel sampling. Property and Army dialog checks include 320px portrait
and 844x390 landscape with seeded local fixtures. They do not use the player's
active browser save or issue real multiplayer commands.

The follow-up browser passes completed 38 executive navigation checks, 10
canvas/framing checks, property/Army dialog checks and map estate/venue inspector
checks. French dark-mode and Arabic light-mode checks cover both new hubs and
property dialogs in portrait and short landscape. Shared scene labels, Open,
property handover states and duration quotes have complete common translations.
The translation engine owns a copy of its resource tables, preventing lazy locale
loading from modifying the exported authored catalogs; a regression covers this.

## Remaining Device And Account Checks

Android GPU behavior, keyboard/gesture behavior, hardware Back, live ads, real
Google sign-in and signed-in multiplayer branches require device/account testing.
Late-game conditional battle, alliance, acquisition and cloud-conflict states are
not equivalent to the fresh-guest browser navigation sweep. No migration, cloud
save replacement, account submission, release build or deployment is part of
this presentation pass.
