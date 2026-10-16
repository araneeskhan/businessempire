# Living City

The city layer connects existing properties, industry, logistics, research,
district simulation and rivalry. Open it from Home's city chronicle, Home's
Empire view, or Empire > Living City.

## Implemented

- Four interactive districts with a deterministic, 24-building render ceiling.
  Actual ownership and upgrade levels drive the scene. Operational fleets and
  fuel drive traffic visibility; reduced motion, focus and foreground state gate
  animation. Touch targets live outside the SVG so web does not turn SVG groups
  into invalid HTML buttons.
- District names and three architectural palettes. Five exclusive masterplans
  have three levels each. Cash and finished goods are committed immediately;
  construction takes 3-15 minutes. Level 2+ requires one completed research
  project. Changing plans replaces the previous plan rather than stacking it.
- Completed masterplans modify bounded district pressure targets, not global
  income multipliers. Existing district income remains capped at its original
  0.6-1.3 range. Plans influence rival targeting and can provide specialization
  defense, but never count as evidence of completed supply contracts.
- Three recurring contacts, nine authored campaign stages, persistent decisions
  and memories, and a final local landmark. Trust alters later capital terms:
  up to 15% discount for trusted contacts, 10% surcharge for low-trust contacts.
  Every stage offers a distinct tradeoff; most include a no-cash option.
  The campaign is anchored to the district chosen on its first commitment.
- A supply view of real facility inputs, storage, outputs, output routes,
  available fleets and fuel. Links open existing factories, transport and
  freight contract systems. Connections indicate availability, not fabricated
  server deliveries.
- Recovery work requires acquired property and an actual condition, metric or
  rivalry setback. It consumes cash and four steel, takes three minutes, repairs
  originally committed property types, improves local metrics, and reduces
  rival pressure. It has a 30-minute cooldown and never erases legal debt.
- A bounded city journal and local campaign landmark. Shared legacy reads the
  existing alliance-project RPC and opens existing server-authoritative joint
  operations. Unavailable or unjoined server states are shown honestly.

## City Interface

The city now surfaces the next chronicle contact and opens the current decision
directly. District plans use compact choices and a single expanded review rather
than five simultaneous purchase forms. Reviewing a plan spends nothing; the
existing viewport-level confirmation and store validation remain required.
Missing construction materials link to the existing industry screen. Selecting
another district resets the review to that district's current plan.

## Persistence And Safety

`cityLife` is persisted through the existing save contract and normalized on
both local and cloud load. Save version 43 adds defaults without resetting
money, ownership, stock, or previous progress. City identity and chronicle
survive prestige because prestige is a partial reset. Pending work grants no
completion benefit to sold districts. Job completion and story commits are
idempotent. No passive cash faucet is introduced.

All irreversible UI commitments use a confirmation mounted outside the scroll
area. Actions revalidate ownership, stage, cooldown, stock and cash at commit
time. Time-based jobs use the existing game loop and offline settlement, not
new timers.

## Multiplayer Boundary

This change does not deploy SQL or trust local money, inventory or city metrics
as online military resources. Existing alliance contributions, rallies,
landmarks and battles continue through server commands. Supply now includes
player goods trading and NPC branch acquisitions with a separate, tested server
contract in `supabase/world_commerce.sql`; see `docs/world-commerce.md` for the
deployment status and verified-economy rules. The user installed the migration,
and live authenticated reads and anonymous-access denial have been verified.
Public publication of district chronicle data remains
outside this change. Local city customization is not automatically exposed to
other players.

## Verification

Store regressions cover charging, shortages, research prerequisites, plan caps,
replacement, sold districts, story replay, trust terms, recovery snapshots,
cooldowns, rival specialization, malformed saves and bounded layouts. UI
regressions cover confirmations, cancellation, customization and navigation.
Visual QA covers district selection, all four views and responsive framing.
Native Android animation, keyboard and release behavior still require a device
test before publishing a new bundle.
