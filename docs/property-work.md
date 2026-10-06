# Property Work

Cash is reserved once when work begins. New units do not enter ownership,
income, XP or milestones until handover. Existing units keep earning.

| Property type | First closing | Repeat closing | Base improvements |
| --- | --- | --- | --- |
| Apartment | 75s | 40s | 25s |
| Office | 90s | 48s | 30s |
| Mall | 105s | 56s | 35s |
| Hotel / skyscraper | 120s | 64s | 40s |
| Casino / megayacht | 135s | 72s | 45s |
| Airport / private island | 150s | 80s | 50s |
| Oil empire | 165s | 88s | 55s |
| Tech megacorp / space station | 180s | 96s | 60s |

Improvements add five seconds per existing level, capped at five levels of extra
time. Their additional yield and upgrade XP start only after commissioning.
Refurbishment takes 8-37 seconds, based on damage and property complexity.
Condition is restored only on completion; wear pauses while refurbishment runs.

One job per property type may be active. Sales and competing work are blocked.
A batch has one closing deadline; only affordable units are reserved.
Foreclosures share this pipeline but keep their deal price.

Jobs persist in local and cloud saves (schema 36) with absolute deadlines.
Previously started closings and repairs keep their original deadlines.
The shared game loop settles jobs without per-property timers. Offline income
splits at handovers, repairs and improvement completions, preventing retroactive
extra yield. Prestige clears pending jobs.

Cards, detail sheets and HQ show staged progress using the shared focused clock.
Analyst rankings and strategy forecasts include the delay before extra yield.
The retired first-two-hours discount remains removed.

Regression cases are in `src/store/propertyWork.test.ts`. They were not run
during this pass, as requested.
