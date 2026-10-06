# World Atlas And District Venues

The World map now uses original SVG island scenery rather than the street grid:
coastlines, elevation, forests, snow peaks, settlements and four venue landmarks.
The reference image informed the island/landmark direction, not copied geography
or artwork. Map movement and server estate coordinates are unchanged.

Venue positions are cosmetic local district destinations relative to your estate.
They do not represent globally owned multiplayer buildings. Position selection
avoids fetched player estates; dense regions omit a venue instead of overlapping
an estate. The Places control recenters on a venue. Estate targeting and Army
management still use the single verified Army introduced in this pass.

## Gameplay

- Victory Stadium offers a five-shot timing challenge. Tickets consume business
  cash. Precision awards 2-10 XP and 0-5 Leisure Coast morale, not cash. Three
  entries per UTC day, one active match, 60-second expiry and 250ms shot spacing.
  Refreshing preserves the paid match, its timer and scores. Abandonment consumes
  the ticket without awarding XP. A backward clock does not reset daily entries.
- Stadium, Exchange, Harbor and Campus have three timed development levels.
  Costs scale with current business income and level, then freeze at purchase.
  Two projects may run concurrently. Completing each grants 25 XP and adds +3
  per venue level to its district's associated performance target. There is no
  independent passive-money stream or redeemable equity asset.
- Existing district convergence and property income bounds remain in effect.
  District time settles under the previous levels before completion is applied.
  Completed projects are removed, making completion rewards idempotent.
- Business ledger records tickets and construction expenses. Portfolio Stats
  separates completed community capital from capital under construction; neither
  is added to liquid net worth. Venue records and the notification inbox expose
  results and development completions.

## Persistence And Performance

Save schema 35 adds the venue state, match, entry counters, best score, sequence
and up to 30 activity records to the shared local/cloud whitelist. Older saves
receive defaults without replacing troops or existing cash. Normalization checks
catalog references, levels, project durations, costs, match timing and scores.
These features are local empire gameplay, not verified competitive progress;
no new SQL migration or server grant is required.

The venue system adds no dependency or map network request. Scenery is viewport-culled,
estate markers remain capped at 120, region reads remain bounded/debounced, and
only an open stadium challenge animates. Its gauge pauses when the screen/app
is inactive and updates at about 30fps without persisting frame data. Venue
settlement shares the existing five-second game loop and foreground catch-up.

Regression tests: `src/store/worldVenues.test.ts`. Live multiplayer deployment
and native Android rendering still require their own device/account checks.

## Player Buildings

Estate markers now use original vector architecture: headquarters, glass towers,
resorts, industry, research campuses, harbor estates, or orbital hubs, selected
from the highest-value published property type. Zoomed-out players keep reduced
building art, rather than turning into anonymous dots. All estate art is code
native and needs no image fetch or bitmap decoding.

Tapping an estate opens identity, public cloud net worth/lifetime earnings,
verified Army power, protection and the existing friendship/messaging/mission
actions. Own estate details show local business cash separately. Public economy
records carry a sync timestamp; missing data is not presented as a zero balance.
Neither net worth nor appearance grants competitive resources or reveals the
private garrison/war chest needed for reconnaissance.

The Players control opens a 24-row paged directory of real enrolled players in
the same World and recenters on their actual coordinates. It polls only while
open and focused, at most every 30 seconds. Map regions remain limited to 120
markers. World activity timestamps are updated no more than once per minute
and labeled recently active, not authoritative global online presence.
This extension requires reapplying the complete current `supabase/world.sql`;
the local island/venue gameplay itself still needs no SQL. The hosted migration
has not been applied by this session.
