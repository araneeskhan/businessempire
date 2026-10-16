# Optional rewarded offers

These offers reuse the existing LevelPlay rewarded ad unit and its Unity Ads / ironSource mediation. No new SDK, ad unit, banner or automatic interstitial was added.

| Placement | Reward | Local daily cap | Pacing |
| --- | --- | --- | --- |
| Transport / Fuel | About two minutes of fleet consumption, minimum target 5,000 and hard cap 50,000 gallons, limited by free tank space; available at 20% reserves or less | 3 | 5-minute cooldown |
| Industry / Factories | One accelerated batch for the selected active factory | 3 across all factories | 5-minute cooldown; one queued batch per factory |
| Daily Spin | One saved extra spin, using the existing prize pool and odds | 1 | Use the free spin first; at most one saved ticket |
| Transport / Fleet workshop | 30 seconds of refit time | 2 | 5-minute cooldown; one ad acceleration per refit |

## Reward behavior

- Only the SDK's confirmed reward callback grants rewards. Closing, skipping, failed loading and no-fill do not spend allowances.
- Target identifiers are copied before the video starts. Late callbacks cannot reward a different account, a new game or a new prestige run.
- Factory rewards are queued, not free materials. Ordinary production consumes the inputs and respects warehouse capacity and the selected output route. A reward remains queued while supplies or storage are unavailable.
- Fuel offers display their quoted maximum before the ad starts. Buying more vehicles while a video is pending cannot increase that quote; the grant also rechecks free tank space and current operating fleet size.
- The extra spin never resets the 23-hour free-spin timer. A saved extra ticket persists across sessions; a newly available free spin takes priority over the ticket.
- Express refit is offered only while more than one minute remains. If the target completes during the video, all 30 seconds are banked for a future refit. If only part of the time can be applied, the remainder is saved. New refits retain their existing 15-second minimum duration. A different refit is never silently accelerated by a late callback.
- Counters, cooldowns, queued batches, tickets and workshop credits are included in the existing local/cloud save flow. Cooldowns carry across midnight; daily counters reset at local midnight.
- Normal fuel purchases, production, free spins and refits remain available without ads. No freight risks, combat outcomes, fines, debts or purchase costs are bypassed.

## Release verification

### Shared banner inventory

The existing 320 x 50 LevelPlay banner unit now also serves these 11 sections:

- Transport: overview and regions.
- Industry: warehouse.
- Portfolio: goals, statistics, ledger and achievements.
- HQ: economy, advisors, research and legacy.

There is one native banner host in the tab bar, not one ad component in every retained screen. Screens request a placement scoped to their navigation route. Requests from hidden tabs cannot display ads. Switching between eligible sections reuses the same banner rather than forcing another load. All sections use the existing banner ad unit and its configured refresh; no new dashboard placement names or SDKs are required. Reporting remains under that existing ad unit.

The host reserves 104 display-independent pixels for the label, 50-pixel banner and separation from the navigation rail. This is normal layout space, not an overlay on game content. Native banners require an Android SDK build, a configured unit, at least 344 pixels of width and 600 of height. Web, unsupported builds and smaller viewports reserve no ad space. Light and dark themes use their existing canvas colors.

Native dialogs suspend the shared banner globally. In-tree confirmations suspend it only on their own visible route, so a retained hidden confirmation cannot disable banners on unrelated tabs. Backgrounding, keyboard input, full-screen ad presentation and active tutorial steps also suppress banner inventory. Temporary suppression preserves layout height to avoid moving controls underneath a tap. The coin-shop modal retains its existing banner; the underlying shared banner is suspended while that dialog is open.

Crime, combat, map interaction, stock-trading desks, onboarding and sign-in receive no new banners. No banners appear between warehouse action buttons or on top of navigation. Loading and teardown errors are contained and never grant currency or interrupt gameplay.

### Device checklist

Automated store and callback tests cover caps, pacing, delayed/duplicate callbacks, target snapshots, account/reset changes, input/storage constraints and save normalization. Browser development builds simulate ads and do not prove native ad fill or monetization.

Before publishing, install a new Android test build and verify every placement using test ads: completion, close/skip, no-fill, app backgrounding, offline recovery and relaunch. Check that the production LevelPlay ad unit still contains Unity Ads bidding instances for the relevant platform. Do not use repeated live-ad views or clicks for testing. No dashboard credentials or test-mode settings were changed by this implementation.
