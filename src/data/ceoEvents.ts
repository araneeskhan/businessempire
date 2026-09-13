/**
 * CEO events — the game's one narrative-choice system.
 *
 * ─── Why this file looks the way it does ────────────────────────────────────
 *
 * The original model gave each outcome exactly ONE effect
 * (`cash_mult_ips | income_boost | rep | prestige_token | xp | nothing`).
 * Real dilemmas are "gain X, pay Y", which that shape cannot express, so every
 * tradeoff got written into the SUMMARY STRING and then either hand-patched
 * into the slice with `ev.id === '…'` special cases or simply never
 * implemented. The result was a set of dilemmas that were secretly pure
 * freebies, and summaries that lied:
 *
 *   · gov_contract   promised "-10 reputation"     — applied via an id check
 *   · charity_gala   promised "costs 10 min income" — DEAD CODE (its effect was
 *                    `rep`, so the cost living in the `cash_mult_ips` branch
 *                    could never run)
 *   · whistleblower  promised "15 min income cost"  — DEAD CODE (effect was
 *                    `nothing`, same unreachable branch)
 *
 * So an outcome is now a LIST of atomic effects, every effect is declared in
 * data, and the player-facing summary is DERIVED from that list by
 * `describeCeoEffect` rather than typed out beside it. Copy cannot drift from
 * behaviour again, because there is no copy to drift.
 *
 * ─── Design rule for the catalogue ──────────────────────────────────────────
 *
 * A choice is only interesting if the two sides trade DIFFERENT currencies.
 * "More cash vs. less cash" is not a decision. These events deliberately spend
 * the consequence systems the game already simulates — `govTrust` and
 * `suspicionPoints` (tax rate, audits, vault access), `heat` and `wantedLevel`
 * (raids, busts) — so that taking the money now is felt later, somewhere else.
 */

/**
 * ⚠️ THE PAYOUT BUDGET — why these numbers are small.
 *
 * `cashMinutes` is not flavour: the reducer pays `ips × 60 × minutes`, i.e. N
 * minutes of the player's CURRENT income, instantly, at any empire size. An
 * event fires roughly every 12 minutes (`CEO_EVENT_MIN_INTERVAL_SEC` 480s of
 * cooldown plus ~250s of expected wait at `CEO_EVENT_FIRE_CHANCE`).
 *
 * The catalogue shipped with grants of 18–45 minutes. Against a ~12 minute
 * cadence that is **~250% of baseline income arriving as free cash**, which
 * makes every other earner in the game — properties, fleet, crime, the floor —
 * a rounding error next to a dialog you dismiss.
 *
 * Grants are now sized so the whole system contributes on the order of **20% of
 * baseline income**, a welcome bonus rather than the main faucet:
 *
 *   flat grant      <= 6 min of income      (was up to 45)
 *   surge           <= 1.10x for <= 8 min   (was 1.5x for 20, 1.1x for 60), so
 *                   at most 0.8 min-equivalents of income ((mult-1) x minutes)
 *   xp              <= 400                  (500 XP is ONE level — 3500 was seven,
 *                                            enough to jump the Crime and Army
 *                                            tab gates from a single dialog)
 *
 * Costs were scaled down LESS than rewards on purpose. Cutting both by the same
 * factor preserves the ratio and so leaves every "pay Y to get X" branch the
 * same easy yes it already was; leaving costs proportionally heavier is what
 * keeps a dilemma feeling like one.
 *
 * ⚠️ Surge duration must stay well under the event cadence. A 60-minute surge on
 * a 12-minute cadence is not a surge, it is a permanent multiplier spelled as a
 * temporary one — and `addSurge` stacks by MAX, so the player would simply never
 * be un-surged. Asserted by `ceoEvents.test.ts`.
 */

/** One atomic, self-describing change. Outcomes are lists of these. */
export type CeoEffect =
  // ── Economy ───────────────────────────────────────────────────────────────
  /** ± N minutes of the player's CURRENT income, paid (or charged) instantly. */
  | { kind: 'cashMinutes';    minutes: number }
  /** Temporary income multiplier, routed through addSurge (never a raw write). */
  | { kind: 'incomeSurge';    mult: number; minutes: number }
  /** ± N minutes of income, but as unlaundered dirty money. */
  | { kind: 'dirtyMinutes';   minutes: number }
  | { kind: 'xp';             amount: number }
  | { kind: 'prestigeTokens'; count: number }
  | { kind: 'influence';      amount: number }
  | { kind: 'valeSkimReduction'; minutes: number }
  // ── Standing (all clamped by the reducer — see CEO_EFFECT_BOUNDS) ─────────
  | { kind: 'reputation';     amount: number }
  | { kind: 'govTrust';       amount: number }
  | { kind: 'suspicion';      amount: number }
  | { kind: 'heat';           amount: number }
  | { kind: 'wanted';         amount: number };

export type CeoEffectKind = CeoEffect['kind'];

/** One side of a dilemma. */
export interface CeoOutcome {
  /** Button text. */
  label: string;
  /** Everything this choice does. An empty list is a legitimate "nothing happens". */
  effects: CeoEffect[];
  /** Optional flavour shown under the derived effect list. Never states mechanics. */
  flavour?: string;
}

/**
 * ⚠️ No `emoji`. It was rendered through `EmojiIcon`, which resolves an emoji to
 * a `theme/icons` key — mostly `createImageGameIcon` BITMAPS drawn at 2.4× the
 * requested size in their own baked-in palettes, so the modal header band held a
 * picture spilling past its own box.
 *
 * The Dashboard draws one mark for every event (`speech`) rather than fourteen.
 * These are not a row being compared — exactly one is on screen at a time, in a
 * dialog whose TITLE names it — so per-event art buys nothing the title does not
 * already say, and "an offer is on your desk" is the thing the mark is for.
 */
export interface CeoEventDef {
  id: string;
  title: string;
  situation: string;
  accept: CeoOutcome;
  decline: CeoOutcome;
  weight: number;
}

// ─── Presentation ─────────────────────────────────────────────────────────────

/**
 * Whether a HIGHER value of a standing stat is good for the player.
 *
 * Suspicion, heat and wanted level are inverted — gaining them is the
 * punishment. Getting this backwards would paint "+20 suspicion" green, which
 * is exactly the kind of quiet lie this rewrite exists to make impossible, so
 * it is a table rather than a condition buried in a formatter.
 */
const HIGHER_IS_BETTER: Record<string, boolean> = {
  reputation: true,
  govTrust:   true,
  influence:  true,
  suspicion:  false,
  heat:       false,
  wanted:     false,
};

export type EffectTone = 'good' | 'bad';

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/**
 * Renders one effect for the player, and says whether it reads as a gain or a
 * cost. The modal colours from `tone`; nothing hand-writes an outcome string.
 */
export function describeCeoEffect(e: CeoEffect): { text: string; tone: EffectTone } {
  switch (e.kind) {
    case 'cashMinutes':
      return {
        text: `${signed(e.minutes)} min of income`,
        tone: e.minutes >= 0 ? 'good' : 'bad',
      };
    case 'dirtyMinutes':
      return {
        text: `${signed(e.minutes)} min of income as dirty money`,
        tone: e.minutes >= 0 ? 'good' : 'bad',
      };
    case 'incomeSurge': {
      const pct = Math.round((e.mult - 1) * 100);
      return { text: `+${pct}% income for ${e.minutes} min`, tone: 'good' };
    }
    case 'xp':
      return { text: `${signed(e.amount)} XP`, tone: e.amount >= 0 ? 'good' : 'bad' };
    case 'prestigeTokens':
      return {
        text: `${signed(e.count)} prestige token${Math.abs(e.count) === 1 ? '' : 's'}`,
        tone: e.count >= 0 ? 'good' : 'bad',
      };
    case 'influence':
      return { text: `${signed(e.amount)} influence`, tone: e.amount >= 0 ? 'good' : 'bad' };
    case 'valeSkimReduction':
      return { text: `Halves Vale's skim for ${e.minutes}m`, tone: 'good' };
    case 'reputation':
      return { text: `${signed(e.amount)} reputation`, tone: e.amount >= 0 ? 'good' : 'bad' };
    case 'govTrust':
      return { text: `${signed(e.amount)} government trust`, tone: e.amount >= 0 ? 'good' : 'bad' };
    case 'suspicion':
      return { text: `${signed(e.amount)} suspicion`, tone: e.amount >= 0 ? 'bad' : 'good' };
    case 'heat':
      return { text: `${signed(e.amount)} heat`, tone: e.amount >= 0 ? 'bad' : 'good' };
    case 'wanted':
      return {
        text: `${signed(e.amount)} wanted level`,
        tone: e.amount >= 0 ? 'bad' : 'good',
      };
  }
}

/** Flat one-line summary, for the notification row and any compact surface. */
export function summarizeCeoOutcome(o: CeoOutcome): string {
  if (o.effects.length === 0) return 'Nothing changes.';
  return o.effects.map(e => describeCeoEffect(e).text).join(' · ');
}

/** Exposed so the reducer and its tests clamp against the same numbers. */
export const CEO_EFFECT_BOUNDS = {
  reputation: { min: 0, max: 100 },
  govTrust:   { min: 0, max: 100 },
  suspicion:  { min: 0, max: 100 },
  heat:       { min: 0, max: 100 },
  wanted:     { min: 0, max: 5   },
} as const;

// ─── Catalogue ────────────────────────────────────────────────────────────────

export const CEO_EVENTS: CeoEventDef[] = [
  {
    id: 'rival_opportunist_pact',
    title: '{rivalName} Offers a Pact',
    situation: '{rivalName} (Opportunist) suggests coordinating supply routes to confuse Cassian Vale\'s enforcers, temporarily reducing his skim.',
    accept: { label: 'Coordinate', effects: [{ kind: 'valeSkimReduction', minutes: 60 }], flavour: 'Vale is thrown off the scent.' },
    decline: { label: 'Ignore', effects: [], flavour: 'You refuse to cooperate.' },
    weight: 4,
  },
  {
    id: 'gov_contract',
    title: 'Government Contract',
    situation:
      'A lucrative government contract is on the table. It pays extremely well, but the compliance paperwork would have to be… optimistic.',
    accept: {
      label: 'Sign it',
      effects: [
        { kind: 'cashMinutes', minutes: 4 },
        { kind: 'suspicion',   amount: 15 },
        { kind: 'reputation',  amount: -8 },
      ],
      flavour: 'The money clears before anyone reads the fine print.',
    },
    decline: {
      label: 'Stay clean',
      effects: [
        { kind: 'govTrust',   amount: 6 },
        { kind: 'reputation', amount: 5 },
      ],
      flavour: 'Regulators notice the ones who file honestly.',
    },
    weight: 20,
  },
  {
    id: 'media_deal',
    title: 'Media Partnership',
    situation:
      'A network wants to build a documentary around your empire. Enormous exposure — but they want the books open on camera.',
    accept: {
      label: 'Open the doors',
      effects: [
        { kind: 'reputation', amount: 20 },
        { kind: 'xp',         amount: 250 },
        { kind: 'suspicion',  amount: 12 },
      ],
      flavour: 'Fame cuts both ways: everyone is watching now, including them.',
    },
    decline: {
      label: 'Stay private',
      effects: [{ kind: 'suspicion', amount: -8 }],
      flavour: 'You stay a rumour. Rumours do not get audited.',
    },
    weight: 18,
  },
  {
    id: 'activist_investor',
    title: 'Activist Shareholder',
    situation:
      'An activist investor has built a position and is demanding you restructure for short-term returns.',
    accept: {
      label: 'Restructure',
      effects: [
        { kind: 'cashMinutes', minutes: 5 },
        { kind: 'reputation',  amount: -12 },
      ],
      flavour: 'The market loves it. Your people do not.',
    },
    decline: {
      label: 'Hold firm',
      effects: [
        { kind: 'incomeSurge', mult: 1.1, minutes: 8 },
        { kind: 'reputation',  amount: 4 },
      ],
      flavour: 'You win the proxy fight. Morale spikes.',
    },
    weight: 15,
  },
  {
    id: 'charity_gala',
    title: 'Charity Gala',
    situation:
      'The city\'s biggest charity gala wants you on the donor list — publicly, and generously.',
    accept: {
      label: 'Attend & donate',
      effects: [
        { kind: 'cashMinutes', minutes: -3 },
        { kind: 'reputation',  amount: 18 },
        { kind: 'govTrust',    amount: 5 },
      ],
      flavour: 'Photographed shaking the mayor\'s hand.',
    },
    decline: {
      label: 'Skip it',
      effects: [{ kind: 'reputation', amount: -6 }],
      flavour: 'Your empty seat is noted by everyone who mattered.',
    },
    weight: 20,
  },
  {
    id: 'whistleblower',
    title: 'Whistleblower Threat',
    situation:
      'An employee has documentation of some questionable practices, and a lawyer. Settle quietly, or dare them to publish?',
    accept: {
      label: 'Pay them off',
      effects: [
        { kind: 'cashMinutes', minutes: -4 },
        { kind: 'suspicion',   amount: 10 },
      ],
      flavour: 'Silence is purchasable. It is never cheap, and it leaves a paper trail.',
    },
    decline: {
      label: 'Call the bluff',
      effects: [
        { kind: 'reputation', amount: -20 },
        { kind: 'suspicion',  amount: 18 },
        { kind: 'heat',       amount: 8 },
      ],
      flavour: 'They were not bluffing.',
    },
    weight: 12,
  },
  {
    id: 'board_bonus',
    title: 'Board Approves Bonus',
    situation:
      'The board has voted you a special performance bonus. Take the payout, or plough it back into operations?',
    accept: {
      label: 'Take the bonus',
      effects: [{ kind: 'cashMinutes', minutes: 4 }],
      flavour: 'Earned, and banked.',
    },
    decline: {
      label: 'Reinvest it',
      effects: [
        { kind: 'incomeSurge', mult: 1.1, minutes: 8 },
        { kind: 'reputation',  amount: 5 },
      ],
      flavour: 'The floor hears you turned down your own bonus.',
    },
    weight: 20,
  },
  {
    id: 'overseas_deal',
    title: 'Offshore Opportunity',
    situation:
      'A foreign partner offers to route your earnings through an offshore structure. Entirely legal, they say, in the jurisdiction that matters.',
    accept: {
      label: 'Take the deal',
      effects: [
        { kind: 'cashMinutes', minutes: 6 },
        { kind: 'govTrust',    amount: -12 },
        { kind: 'suspicion',   amount: 20 },
      ],
      flavour: 'The tax office will have questions eventually. Eventually.',
    },
    decline: {
      label: 'Pay honestly',
      effects: [
        { kind: 'govTrust',   amount: 8 },
        { kind: 'reputation', amount: 10 },
      ],
      flavour: 'Boring. Bulletproof.',
    },
    weight: 14,
  },
  {
    id: 'talent_war',
    title: 'Talent War',
    situation:
      'A rival is poaching your best operators with absurd offers. Match them, or let them walk?',
    accept: {
      label: 'Match & raise',
      effects: [
        { kind: 'cashMinutes', minutes: -1 },
        { kind: 'incomeSurge', mult: 1.1, minutes: 8 },
      ],
      flavour: 'Expensive. Worth it.',
    },
    decline: {
      label: 'Let them go',
      effects: [{ kind: 'reputation', amount: -10 }],
      flavour: 'Word gets around about who does not fight for their people.',
    },
    weight: 16,
  },
  {
    id: 'ipo_rumor',
    title: 'IPO Rumour',
    situation:
      'Rumours of an IPO are moving your valuation. You could fuel the speculation with a well-placed comment — or kill it.',
    accept: {
      label: 'Fuel the rumour',
      effects: [
        { kind: 'cashMinutes', minutes: 3 },
        { kind: 'reputation',  amount: -10 },
        { kind: 'suspicion',   amount: 12 },
      ],
      flavour: 'There is a word for moving a price with a sentence.',
    },
    decline: {
      label: 'Deny everything',
      effects: [
        { kind: 'reputation', amount: 6 },
        { kind: 'govTrust',   amount: 3 },
      ],
      flavour: 'The valuation settles. So does the scrutiny.',
    },
    weight: 18,
  },
  {
    id: 'research_bid',
    title: 'Research Acquisition',
    situation:
      'A collapsing startup is quietly selling its research data before the liquidators arrive.',
    accept: {
      label: 'Buy the data',
      effects: [
        { kind: 'cashMinutes', minutes: -3 },
        { kind: 'xp',          amount: 400 },
      ],
      flavour: 'Years of somebody else\'s work, for the price of an afternoon.',
    },
    decline: {
      label: 'Build in-house',
      effects: [{ kind: 'incomeSurge', mult: 1.1, minutes: 8 }],
      flavour: 'Slower. Yours.',
    },
    weight: 15,
  },

  // ── Events that bridge the legitimate empire and the criminal one ─────────
  // The economy and the underworld barely spoke to each other outside the
  // Legal screen. These put the player's clean empire and their heat/wanted/
  // dirty-money state on the same decision.
  {
    id: 'cartel_offer',
    title: 'An Offer From The Cartel',
    situation:
      'A cartel accountant proposes running volume through your front businesses. You would take a cut, and a risk.',
    accept: {
      label: 'Take the cut',
      effects: [
        { kind: 'dirtyMinutes', minutes: 6 },
        { kind: 'heat',         amount: 15 },
        { kind: 'suspicion',    amount: 10 },
      ],
      flavour: 'It is a lot of money. It is not your money yet — it needs washing.',
    },
    decline: {
      label: 'Refuse politely',
      effects: [{ kind: 'govTrust', amount: 5 }],
      flavour: 'You are not the sort of business they can use. Good.',
    },
    weight: 12,
  },
  {
    id: 'customs_officer',
    title: 'A Friendly Customs Officer',
    situation:
      'A customs officer makes it quietly known that certain paperwork could go missing, for a consideration.',
    accept: {
      label: 'Pay the man',
      effects: [
        { kind: 'cashMinutes', minutes: -4 },
        { kind: 'heat',        amount: -20 },
        { kind: 'wanted',      amount: -1 },
      ],
      flavour: 'Files vanish. So does the trail leading to you.',
    },
    decline: {
      label: 'Not interested',
      effects: [{ kind: 'suspicion', amount: 6 }],
      flavour: 'He remembers being refused. He mentions it to someone.',
    },
    weight: 13,
  },
  {
    id: 'political_favor',
    title: 'Campaign Season',
    situation:
      'A councilman up for re-election would very much appreciate a donation. He is the sort who remembers.',
    accept: {
      label: 'Back his campaign',
      effects: [
        { kind: 'cashMinutes', minutes: -4 },
        { kind: 'influence',   amount: 5 },
        { kind: 'govTrust',    amount: 6 },
      ],
      flavour: 'You now have a councilman. They are useful things to have.',
    },
    decline: {
      label: 'Stay neutral',
      effects: [],
      flavour: 'He loses by four points and never thinks of you again.',
    },
    weight: 15,
  },
  {
    id: 'insider_tip',
    title: 'An Insider Tip',
    situation:
      'A board member from another company shares something over dinner that has not been announced yet.',
    accept: {
      label: 'Trade on it',
      effects: [
        { kind: 'cashMinutes', minutes: 4 },
        { kind: 'suspicion',   amount: 18 },
        { kind: 'govTrust',    amount: -10 },
      ],
      flavour: 'The trade clears in seconds. The investigation takes months.',
    },
    decline: {
      label: 'Forget you heard it',
      effects: [
        { kind: 'reputation', amount: 8 },
        { kind: 'govTrust',   amount: 4 },
      ],
      flavour: 'You order dessert and change the subject.',
    },
    weight: 14,
  },
];

export const CEO_EVENT_BY_ID: Record<string, CeoEventDef> =
  Object.fromEntries(CEO_EVENTS.map(e => [e.id, e]));

/**
 * How many recently-seen events to keep out of the draw.
 *
 * This used to be an ever-growing "completed" list with PERMANENT exclusion,
 * and nothing — not prestige, not a full progress reset — ever cleared it. So
 * once a player had seen all ten events, `drawCeoEvent` returned null on every
 * subsequent roll and the entire feature went silently dead, forever. It is a
 * short rolling window now: enough that events don't repeat back-to-back,
 * never enough to exhaust the pool.
 */
export const CEO_EVENT_RECENT_MEMORY = 6;

export function drawCeoEvent(recentIds: string[], rng: () => number = Math.random): CeoEventDef | null {
  if (CEO_EVENTS.length === 0) return null;
  // Falling back to the full catalogue also RESURRECTS saves that already
  // carry a fully-exhausted exclusion list from the old permanent-memory
  // behaviour, with no migration needed.
  let pool = CEO_EVENTS.filter(e => !recentIds.includes(e.id));
  if (pool.length === 0) pool = CEO_EVENTS;

  const poolWeight = pool.reduce((s, e) => s + e.weight, 0);
  let roll = rng() * poolWeight;
  for (const ev of pool) {
    roll -= ev.weight;
    if (roll <= 0) return ev;
  }
  return pool[pool.length - 1];
}

export const CEO_EVENT_MIN_INTERVAL_SEC = 480;  // at least 8 min between events
export const CEO_EVENT_FIRE_CHANCE      = 0.04; // 4% chance per check (every 10s)
