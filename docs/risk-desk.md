# Risk Desk

## Gameplay

- Crime / Operations contains three skill-gated jobs. Players choose an approach
  and up to two available hired crew members. Crew specialties influence odds.
- A five-minute income budget is spent at entry, with a minimum of $500 and a
  maximum of $1 quadrillion. Money and energy are charged once, upfront.
- Reconnaissance takes 90 seconds (direct) or 180 seconds (patient). A 150-second
  decision window follows, then a committed 90-second extraction.
- Quiet extraction recovers 65% of the haul, halves exposure and heat, and adds
  six percentage points to success. Full extraction retains the full haul and
  risk. Withdrawal forfeits the operating budget and produces no haul.
- Successful jobs yield dirty funds, infamy and skill-scaled XP. Failures still
  produce exposure. Every completed or withdrawn operation has a 20-minute
  cooldown. Missed decisions automatically withdraw rather than mint rewards.
- Legacy crimes, passive crew jobs and inspector bribes also build exposure.
  At 60 exposure, one financial inquiry opens with a 24-minute filing deadline.
  Additional exposure remains queued, capped at 100; it can open another inquiry.
- Three distinct, paid 45-second evidence tasks improve a contested defense.
  Settlement costs 65% of base liability; cooperation costs 45% with a reputation
  tradeoff. Contesting can dismiss the case or charge 130%; default costs 135%.
- Judgments consume available cash; the remainder becomes legal debt. Debt blocks
  new planned operations and can be paid partially from available cash.
- A two-minute compliance review reduces queued exposure and suspicion and adds
  trust, followed by a 30-minute cooldown. It releases authority income holds,
  but cannot erase filed case evidence or tax audits.

## Integration

The same state drives Dashboard briefs, HQ command rows and badges, Portfolio
risk and liabilities, Profile lifetime records, and notification deep links.
Cases and legal debt survive prestige. In-flight operations are cleared with
the old empire; lifetime records survive. A full Profile reset uses the store's
canonical reset while preserving presentation preferences.

Local saves and cloud saves persist all Risk Desk fields under schema 29.
The shared game loop advances deadlines every five seconds and on foreground
resume; the hydration pass also catches up deadlines. Resolved jobs are removed
before reports are recorded, preventing subsequent ticks from paying again.
Rolls are committed when jobs or cases open. This prevents ordinary reload
rerolls but is not server-side anti-cheat: client state and device time remain
untrusted for competitive play.

## Economy Corrections

Front income now has its own accrual timestamp rather than reusing the trust
clock. Front purchases and upgrades settle the previous accrual before changing
the rate. Partial or non-finite tax payments cannot advance an entire tax period.
Legal lifestyle scrutiny distinguishes legitimate property wealth from dirty
funds or outstanding evidence. Passive crew ticks skip unchanged intervals and
produce a bounded, newest-first history.

Gameplay balance, Android layouts, light/dark visuals and hosted SQL execution
still need manual verification. Type checking does not establish those outcomes.
