# Industrial Works Yard

The Industry entry in Empire now opens a full-screen interactive Three.js yard.
It uses the existing production store; the presentation does not award goods or
change the economy. The existing management view remains available through List.

## Scene

- Nine distinct factory models, a central warehouse, and the mega-project office.
- Stable, scattered locations with varied building angles rather than district
  pagination or a street grid. Curved desert-style dirt service tracks connect
  loading aprons and the two gates, with compacted centers, rough shoulders and
  twin wheel ruts. Incoming tracks continue beyond the yard rather than stopping
  abruptly inside it.
- Gravel, concrete hardstands and seams, drains, worn loading markings, material
  stockpiles, cranes, forklifts, scaffold frames, low perimeter fencing, open
  loading gates, and small triangular warning signs. No asphalt roads or lake.
- Unowned sites are muted planning previews, not operating factories. Production
  smoke and moving conveyor cargo only appear for running lines. Warehouse
  stacks reflect occupancy buckets; the project office shows a construction
  frame when an actual mega-project is under construction.
- Pan, pinch/wheel zoom, zoom controls and reset share the Properties renderer.
  Short names and status pins avoid covering buildings with panels. Selecting
  one site shows its recipe and opens its existing controls on request.

## Production Truth

`industryFactoryLot` delegates to `facilityStatus`, including input shortages,
paused lines, output storage limits, and unlock requirements. All sites, producing,
paused and blocked filters use these same states.

Batch timers read `progressMs` and `lastIndustryTick`. Visual interpolation is
capped at two seconds and stops for paused/blocked lines. The global game loop
still owns production, automatic exports, offline catch-up and all purchases.
Factory purchase/upgrade remains instantaneous; the scene adds no fake build timer.
Warehouse, freight, mega-projects and ad acceleration keep their existing flows.

## Rendering And Safety

Geometry and materials are instanced within sites. Stable appearance keys exclude
per-second progress so clock updates do not rebuild the yard. Smoke and cargo
render at roughly 15 fps, stop when the scene is hidden, and respect reduced
motion. Static property and fleet models remain on-demand. Shared geometry,
materials, gravel texture and animation frames are disposed on teardown.

Graphics failure exposes Retry and the factory management fallback. Warning signs
are scenery, not new hazards or gameplay effects. All new UI labels and factory
names have complete ten-language catalog rows (existing common labels reused).

## Verification

- TypeScript and full Jest suite, including production states, batch clocks,
  selection, filters, warehouse recovery and fullscreen navigation.
- `node scripts/test-industry-scene.cjs`: light/dark geometry, four camera sizes,
  distinct silhouettes, animation lifecycle, resource disposal and model budget.
- Properties and Transportation scene checks cover shared-renderer regression.
- Isolated Playwright guest saves: responsive full-screen canvas, nonblank pixels,
  live animation, pause, upgrade, warehouse/freight/projects navigation and graphics
  recovery. The user's active browser and saved game are not modified.

Android/iOS graphics performance still needs testing on physical devices.
