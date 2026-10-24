# Operational And Executive Districts

These full-screen Three.js gateways replace the initial card/list landing views.
Existing management screens remain available from each building and the List
control. No purchase, battle, reward, save, or server authority rules change.

## Environments

- Army: asymmetric fortified compound, gate approach, watchtowers, training
  yard, tents, medical wing, laboratory, officer lodge and supply loading yard.
- Crime: urban backstreets with warehouses, safehouse, gym, equipment workshop,
  fence, planning office, loading bays, parked vans, ladders and utility details.
- Legal: civic offices, courthouse, City Hall, offshore bank, front-business
  arcade, vault and records office around gardens and a waterfront promenade.
- Portfolio: a riverside records quarter with a milestone hall, daily market,
  statistics exchange, ledger archive, strategy observatory, rival offices,
  chronicle library and trophy pavilion. The river crossing continues beyond
  the neighborhood rather than ending at a decorative platform.
- HQ: a landscaped command campus, economy office, advisors' lodge, research
  lab, infrastructure workshop and domed legacy hall around a reflecting pool.

Connecting lanes follow each setting rather than repeating a square grid. Ground
uses a small deterministic procedural texture; models use shared geometry,
instanced surroundings and per-building merged materials. No external model or
image downloads are required. The shared district renderer handles pan, pinch,
wheel zoom, picking, reset, focus/background pausing and resource cleanup.

## Interaction

Quiet labels and contextual activity indicators leave the scene visible. Picking
a building highlights it and opens one beveled inspector with real state and a
named entry action. Selection alone never spends resources or issues commands.
Construction scaffolding follows actual facility upgrades. Training and recovery
countdowns use existing completion timestamps; online countdowns apply the
session's server offset. Countdown ticks do not rebuild scene geometry.

The district owns Return to town while open. Management Back returns to the
district; notification focus requests still open the relevant detailed screen.
Hardware Back closes selection first, then returns to town. Rendering failure
provides Retry and List. Reduced motion disables scene activity animation.
All new wording has ten-language catalog rows; map geography remains LTR.

Portfolio and HQ keep their established detailed tabs. Building selection opens
an inspector; Open enters the corresponding tab. List bypasses the scene. Back
returns to the district, while notification focus requests go directly to the
requested detail. Active tutorial steps retain the existing coachmarked tabs.
Banner placements are requested only in the detailed views, not on these hubs.
No extra loading overlay is added. HQ research uses the existing completion
timestamp and portfolio counters come from real achievements/goals/challenges.

Inspectors have bounded scrolling, with facility marker occlusion based on the
measured inspector height rather than assuming one fixed translated text size.

## Army Authority

Guests see only the local campaign's troops, supplies, patients and research.
Signed-in players see the verified world account and jobs, refreshed through
the existing world session. Missing online balances display an unavailable
value, not fabricated zeros. Healing jobs own their patients, so occupied beds
include both waiting wounded and patients already removed into healing jobs.
The local hero roster is not advertised as an online military feature. The
preserved offline campaign remains accessible through existing command controls.
This visual work does not deploy or extend multiplayer infrastructure.

## Checks

- `node scripts/test-facility-scenes.cjs`: finite geometry, model counts,
  disposal including textures, camera framing, picking, pan and reset at phone,
  desktop and landscape dimensions, in both lighting themes.
- `FacilityDistrict.test.ts`: all buildings, explicit entry, translated labels,
  camera controls, fallback, reduced motion and appearance keys.
- `DistrictBriefs.test.ts`: local/server separation, patient accounting,
  upgrade timestamps, crew inactivity, cases, audits and executive progress.
- Existing navigation, localization, command and shared-presentation tests.

Physical-device GPU performance and signed-in live-server smoke testing remain
release checks. Do not interpret browser validation as proof of native support
on every Android device.
