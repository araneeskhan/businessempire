import { formatMoney } from '../utils/formatMoney';

// ─────────────────────────────────────────────────────────────────────────────
// CONTRACTS — a rotating board of client jobs scaled to the player.
//
// This module is PURE and store-free (no zustand, no Date.now(), RNG injected),
// for the same reason `combat.ts` is: the interesting logic here is arithmetic
// that tsc cannot check, so it has to be unit-testable in isolation.
//
// ── Why this replaces the old fixed catalogue ────────────────────────────────
// The previous design was a hand-authored list of 25 one-shot contracts with
// FIXED requirements ("own 25 fleet units", "reach $100M net worth"), measured
// against your ABSOLUTE current stats. Three things fell out of that, all bad:
//
//   1. A contract you already satisfied completed on the very next tick. Most
//      of the board was free money for pressing Accept — no commitment, no
//      risk, no gameplay. The countdown timer was decoration.
//   2. Requirements did not scale, so every contract was either impossible or
//      already-done depending on when you looked. There was no middle.
//   3. The catalogue drained. 25 one-shot entries, and the tab went permanently
//      empty for the rest of the run.
//
// The fix is structural, not a rebalance:
//
//   · EVERY requirement is a DELTA measured from the moment you accept. A
//     contract is a commitment to DO something during its term, never a check
//     that you already did it.
//   · Targets are generated from YOUR OWN current rate, so a contract is always
//     demanding-but-possible whether you make $10/s or $10B/s.
//   · Rewards are paid in MINUTES OF YOUR INCOME (the same idiom CEO events
//     use), so payout can never drift out of scale with the economy.
//   · The board REFRESHES on a timer instead of draining, so contracts are a
//     permanent loop rather than a finite checklist.
// ─────────────────────────────────────────────────────────────────────────────

export type ContractTier = 'bronze' | 'silver' | 'gold' | 'platinum';

/**
 * What a contract asks you to produce during its term.
 *
 * Every one of these is CUMULATIVE and monotonic-ish, so "progress" is simply
 * `read(now) - read(at acceptance)`. Nothing here is a snapshot test.
 */
export type ContractMetric =
  | 'earn'          // clean money earned
  | 'transportEarn' // revenue booked by the fleet
  | 'incomeGrowth'  // $/s ADDED to your income rate
  | 'buyProperties' // property units purchased
  | 'buyFleet'      // fleet units purchased
  | 'openRoutes'    // transport routes brought online
  | 'stockProfit';  // realised trading profit

/**
 * Everything the generator and the progress check need to know about a player.
 *
 * Deliberately a flat bag of numbers rather than `GameState` — that is what
 * keeps this module store-free and testable with a literal.
 */
export interface ContractMetrics {
  totalEarned: number;
  transportEarned: number;
  incomePerSec: number;
  transportIncomePerSec: number;
  propertyUnits: number;
  fleetUnits: number;
  routeCount: number;
  stockProfit: number;
  stockValue: number;
}

export const EMPTY_METRICS: ContractMetrics = {
  totalEarned: 0, transportEarned: 0, incomePerSec: 0, transportIncomePerSec: 0,
  propertyUnits: 0, fleetUnits: 0, routeCount: 0, stockProfit: 0, stockValue: 0,
};

// ─── Tiers ───────────────────────────────────────────────────────────────────

export interface ContractTierDef {
  id: ContractTier;
  label: string;
  durationMs: number;
  /**
   * Target as a fraction of what you'd produce over the term at your CURRENT
   * rate. Below 1.0 an idle player finishes comfortably; above 1.0 they have to
   * actually grow during the term. That crossover between silver and gold is
   * the whole difficulty curve.
   */
  demand: number;
  /** Reward, expressed in minutes of your current income. */
  payMinutes: number;
  /** Floor on the reward, so contracts still mean something at $0/s. */
  minPay: number;
  xp: number;
  /** Multiplier on ALL income while the contract is running. */
  incomeBoost: number;
  /** Fraction of your holdings a "buy N things" contract asks for. */
  growthPct: number;
  /** Absolute floor for count-based targets. */
  countFloor: number;
}

export const CONTRACT_TIERS: Record<ContractTier, ContractTierDef> = {
  bronze: {
    id: 'bronze', label: 'Bronze',
    durationMs: 10 * 60_000, demand: 0.60,
    payMinutes: 5, minPay: 250, xp: 60,
    incomeBoost: 1.05, growthPct: 0.03, countFloor: 1,
  },
  silver: {
    id: 'silver', label: 'Silver',
    durationMs: 30 * 60_000, demand: 0.85,
    payMinutes: 20, minPay: 2_500, xp: 250,
    incomeBoost: 1.10, growthPct: 0.06, countFloor: 2,
  },
  gold: {
    id: 'gold', label: 'Gold',
    durationMs: 60 * 60_000, demand: 1.05,
    payMinutes: 50, minPay: 25_000, xp: 800,
    incomeBoost: 1.16, growthPct: 0.10, countFloor: 4,
  },
  platinum: {
    id: 'platinum', label: 'Platinum',
    durationMs: 120 * 60_000, demand: 1.30,
    payMinutes: 140, minPay: 250_000, xp: 2_400,
    incomeBoost: 1.25, growthPct: 0.16, countFloor: 8,
  },
};

export const TIER_ORDER: ContractTier[] = ['bronze', 'silver', 'gold', 'platinum'];

// ─── Metric presentation ─────────────────────────────────────────────────────

/**
 * `unit` is load-bearing, not cosmetic: the old UI ran every progress value
 * through the money formatter, so "activate 6 routes" rendered as "$3 / $6".
 */
export const METRIC_INFO: Record<ContractMetric, {
  unit: 'money' | 'count' | 'rate';
  /** Short noun for the requirement line, e.g. "3 routes". */
  noun: string;
  /** Singular form. Spelled out rather than derived — "properties" does not
   *  de-pluralise to "property" by stripping a trailing 's'. */
  nounOne: string;
  /** Imperative used in the requirement line. */
  verb: string;
  /** Icon key the screen maps to `theme/icons`. */
  icon: string;
}> = {
  earn:          { unit: 'money', noun: 'earned',     nounOne: 'earned',   verb: 'Earn',       icon: 'money'    },
  transportEarn: { unit: 'money', noun: 'hauled',     nounOne: 'hauled',   verb: 'Haul',       icon: 'truck'    },
  incomeGrowth:  { unit: 'rate',  noun: 'added',      nounOne: 'added',    verb: 'Add',        icon: 'income'   },
  buyProperties: { unit: 'count', noun: 'properties', nounOne: 'property', verb: 'Acquire',    icon: 'property' },
  buyFleet:      { unit: 'count', noun: 'units',      nounOne: 'unit',     verb: 'Commission', icon: 'truck'    },
  openRoutes:    { unit: 'count', noun: 'routes',     nounOne: 'route',    verb: 'Open',       icon: 'map'      },
  stockProfit:   { unit: 'money', noun: 'profit',     nounOne: 'profit',   verb: 'Realise',    icon: 'chart'    },
};

/** Formats a contract amount in ITS OWN unit — never blindly as money. */
export function formatContractAmount(metric: ContractMetric, value: number): string {
  const { unit } = METRIC_INFO[metric];
  if (unit === 'count') return String(Math.max(0, Math.round(value)));
  if (unit === 'rate')  return `${formatMoney(value)}/s`;
  return formatMoney(value);
}

/** The one-line requirement, e.g. "Earn $1.20M" / "Open 3 routes" / "Open 1 route". */
export function requirementLabel(offer: Pick<ContractOffer, 'metric' | 'target'>): string {
  const info = METRIC_INFO[offer.metric];
  const amount = formatContractAmount(offer.metric, offer.target);
  if (info.unit !== 'count') return `${info.verb} ${amount}`;
  // Count targets bottom out at 1 for a new player, so the noun has to
  // de-pluralise or every early board reads "Commission 1 units".
  const noun = Math.round(offer.target) === 1 ? info.nounOne : info.noun;
  return `${info.verb} ${amount} ${noun}`;
}

/** Reads the cumulative value a contract's progress is measured against. */
export function readMetric(metric: ContractMetric, m: ContractMetrics): number {
  switch (metric) {
    case 'earn':          return m.totalEarned;
    case 'transportEarn': return m.transportEarned;
    case 'incomeGrowth':  return m.incomePerSec;
    case 'buyProperties': return m.propertyUnits;
    case 'buyFleet':      return m.fleetUnits;
    case 'openRoutes':    return m.routeCount;
    case 'stockProfit':   return m.stockProfit;
  }
}

/**
 * Progress made since acceptance. Always a delta — that is the central rule of
 * this system, and the reason every requirement is achievable exactly once
 * through play rather than satisfied retroactively by your existing stats.
 */
export function contractProgress(c: ActiveContract, m: ContractMetrics): number {
  return readMetric(c.metric, m) - c.startValue;
}

// ─── Offers ──────────────────────────────────────────────────────────────────

export interface ContractOffer {
  id: string;
  templateId: string;
  tier: ContractTier;
  clientName: string;
  clientEmoji: string;
  title: string;
  brief: string;
  metric: ContractMetric;
  /** The delta to produce. Resolved at generation and then FROZEN. */
  target: number;
  durationMs: number;
  rewardCash: number;
  rewardXP: number;
  /** Multiplier on all income while this contract runs. 1 = none. */
  incomeBoost: number;
  /** Advance payment required to sign. 0 = none. */
  upfrontCost: number;
}

/**
 * An accepted offer. The whole offer is stored INLINE rather than referenced by
 * catalogue id, because terms are generated from your income at signing time
 * and must not drift afterwards — if your income triples mid-contract, the deal
 * you signed is still the deal you signed.
 */
export interface ActiveContract extends ContractOffer {
  acceptedAt: number;
  startValue: number;
}

export interface ContractResult {
  id: string;
  title: string;
  clientName: string;
  clientEmoji: string;
  tier: ContractTier;
  outcome: 'completed' | 'failed' | 'abandoned';
  /** Cash actually paid out, streak bonus included. 0 for a failure. */
  payout: number;
  at: number;
}

// ─── Templates ───────────────────────────────────────────────────────────────

export interface ContractTemplate {
  id: string;
  clientName: string;
  clientEmoji: string;
  title: string;
  brief: string;
  metric: ContractMetric;
  /** Which tiers this client is willing to deal at. */
  tiers: ContractTier[];
  /** Advance payment, in minutes of income. Adds real risk to a contract. */
  upfrontMinutes?: number;
  /** Gate — a haulage contract makes no sense with no fleet. */
  requires?: (m: ContractMetrics) => boolean;
}

const HAS_FLEET  = (m: ContractMetrics) => m.fleetUnits > 0;
const HAS_ROUTES = (m: ContractMetrics) => m.fleetUnits >= 2;
const HAS_STOCKS = (m: ContractMetrics) => m.stockValue > 0;
const ALL_TIERS  = TIER_ORDER;

export const CONTRACT_TEMPLATES: ContractTemplate[] = [
  // ── Revenue ────────────────────────────────────────────────────────────────
  {
    id: 'revenue_audit',
    clientName: 'Halcyon Audit Group', clientEmoji: '📋',
    title: 'Revenue Verification',
    brief: 'Our underwriters need to watch real money move through your books before they will sign off on your credit rating.',
    metric: 'earn', tiers: ALL_TIERS,
  },
  {
    id: 'growth_proof',
    clientName: 'Meridian Ventures', clientEmoji: '💼',
    title: 'Growth Covenant',
    brief: 'Hit the revenue covenant inside the window and the fund releases its tranche. Miss it and the term sheet dies.',
    metric: 'earn', tiers: ['silver', 'gold', 'platinum'], upfrontMinutes: 4,
  },
  {
    id: 'sovereign_tranche',
    clientName: 'Elysium Sovereign Fund', clientEmoji: '👑',
    title: 'Sovereign Tranche',
    brief: 'A sovereign allocator does not do small. Post the numbers and the mandate is yours.',
    metric: 'earn', tiers: ['gold', 'platinum'], upfrontMinutes: 12,
  },

  // ── Income rate ────────────────────────────────────────────────────────────
  {
    id: 'yield_mandate',
    clientName: 'Northwind Capital', clientEmoji: '📈',
    title: 'Yield Mandate',
    brief: 'We are not paying for what you already make. Grow the run-rate while the clock is on.',
    metric: 'incomeGrowth', tiers: ALL_TIERS,
  },
  {
    id: 'scale_up',
    clientName: 'Apex Partners', clientEmoji: '🚀',
    title: 'Scale-Up Agreement',
    brief: 'Apex backs operators who compound. Show us a step change in your income rate, not a plateau.',
    metric: 'incomeGrowth', tiers: ['gold', 'platinum'], upfrontMinutes: 8,
  },

  // ── Property ───────────────────────────────────────────────────────────────
  {
    id: 'development_grant',
    clientName: 'Civic Development Board', clientEmoji: '🏛️',
    title: 'Development Grant',
    brief: 'The board releases grant money against new door count. Buy real estate, not promises.',
    metric: 'buyProperties', tiers: ALL_TIERS,
  },
  {
    id: 'district_buyout',
    clientName: 'Kestrel Realty Trust', clientEmoji: '🏢',
    title: 'District Buyout',
    brief: 'Kestrel wants a block, not a building. Acquire aggressively and we cover the spread.',
    metric: 'buyProperties', tiers: ['silver', 'gold', 'platinum'], upfrontMinutes: 5,
  },

  // ── Fleet ──────────────────────────────────────────────────────────────────
  {
    id: 'capacity_pledge',
    clientName: 'CityShop Retail', clientEmoji: '🏪',
    title: 'Capacity Pledge',
    brief: 'Our peak season is coming and your current fleet will not cover it. Commission more capacity.',
    metric: 'buyFleet', tiers: ['bronze', 'silver', 'gold'],
  },
  {
    id: 'tier_one_carrier',
    clientName: 'Intl. Freight Consortium', clientEmoji: '🏭',
    title: 'Tier-1 Carrier Certification',
    brief: 'Certification is a hardware question. Put the units on the road and the badge follows.',
    metric: 'buyFleet', tiers: ['gold', 'platinum'], upfrontMinutes: 6,
  },
  {
    id: 'haulage_volume',
    clientName: 'National Express', clientEmoji: '🚛',
    title: 'Haulage Volume Deal',
    brief: 'Move our freight. We pay on tonnage delivered, and we are watching the meter.',
    metric: 'transportEarn', tiers: ALL_TIERS, requires: HAS_FLEET,
  },
  {
    id: 'port_throughput',
    clientName: 'Pacific Trade Alliance', clientEmoji: '⚓',
    title: 'Port Throughput Quota',
    brief: 'PTA allocates berths by throughput. Book the revenue and we allocate you the deep-water slots.',
    metric: 'transportEarn', tiers: ['silver', 'gold', 'platinum'], requires: HAS_FLEET, upfrontMinutes: 5,
  },
  {
    id: 'network_expansion',
    clientName: 'Metro Transit Co.', clientEmoji: '🚌',
    title: 'Network Expansion',
    brief: 'Coverage is the product. Bring new lanes online and the city extends your operating licence.',
    metric: 'openRoutes', tiers: ['bronze', 'silver', 'gold'], requires: HAS_ROUTES,
  },
  {
    id: 'relief_corridor',
    clientName: 'Dept. of Commerce', clientEmoji: '📜',
    title: 'Relief Corridor Mandate',
    brief: 'Federal disaster planning needs redundant lanes standing by. Open them, and the contract is public record.',
    metric: 'openRoutes', tiers: ['gold', 'platinum'], requires: HAS_ROUTES, upfrontMinutes: 10,
  },

  // ── Markets ────────────────────────────────────────────────────────────────
  {
    id: 'trading_desk',
    clientName: 'BancFirst Commercial', clientEmoji: '🏦',
    title: 'Trading Desk Review',
    brief: 'Anyone can hold a position. Close them at a profit and we will extend you a prop desk.',
    metric: 'stockProfit', tiers: ['bronze', 'silver', 'gold'], requires: HAS_STOCKS,
  },
  {
    id: 'alpha_proof',
    clientName: 'Blackline Asset Mgmt', clientEmoji: '💎',
    title: 'Alpha Proof',
    brief: 'Blackline seeds managers who print realised gains, not paper marks. Take profit and show us the ticket.',
    metric: 'stockProfit', tiers: ['gold', 'platinum'], requires: HAS_STOCKS, upfrontMinutes: 7,
  },
];

// ─── Target and reward maths ─────────────────────────────────────────────────

/**
 * Resolves a target from the player's OWN rate, so a contract is always
 * demanding relative to where they actually are.
 */
export function computeTarget(metric: ContractMetric, tier: ContractTierDef, m: ContractMetrics): number {
  const termSec = tier.durationMs / 1000;

  switch (metric) {
    case 'earn':
      return Math.max(tier.minPay, m.incomePerSec * termSec * tier.demand);

    case 'transportEarn':
      return Math.max(tier.minPay, m.transportIncomePerSec * termSec * tier.demand);

    // Trading is bursty and player-driven rather than a passive rate, so it is
    // priced off a fraction of passive income instead of off past P&L, which
    // for a losing trader would be negative and produce a free target.
    case 'stockProfit':
      return Math.max(tier.minPay, m.incomePerSec * termSec * tier.demand * 0.4);

    // Floor is expressed as "the rate that would produce minPay over the term",
    // NOT as a flat share of minPay. The latter reads as a rate but is sized
    // like a lump sum, and at platinum it demanded +$4.2K/s from a player
    // making $4.4K/s — a floor is meant to catch the zero-income case, not to
    // outrank the percentage for everyone else.
    case 'incomeGrowth':
      return Math.max(tier.minPay / termSec, m.incomePerSec * tier.growthPct);

    case 'buyProperties':
      return Math.max(tier.countFloor, Math.ceil(m.propertyUnits * tier.growthPct));

    case 'buyFleet':
      return Math.max(tier.countFloor, Math.ceil(m.fleetUnits * tier.growthPct));

    // Routes are a scarce, hand-authored resource — scaling this off holdings
    // would quickly ask for more lanes than exist in the catalogue.
    case 'openRoutes':
      return Math.min(4, Math.max(1, Math.round(tier.countFloor / 2)));
  }
}

/** Reward in cash: minutes of the player's income, with a per-tier floor. */
export function computeReward(tier: ContractTierDef, m: ContractMetrics): number {
  return Math.round(Math.max(tier.minPay, m.incomePerSec * 60 * tier.payMinutes));
}

// ─── Client standing (the completion streak) ─────────────────────────────────

/** Consecutive completions needed for the maximum payout bonus. */
export const STREAK_MAX = 10;
/** Payout bonus per consecutive completion. */
export const STREAK_STEP = 0.05;

/** Payout multiplier earned by an unbroken run of completions. Caps at +50%. */
export function streakMultiplier(streak: number): number {
  return 1 + Math.min(Math.max(0, streak), STREAK_MAX) * STREAK_STEP;
}

/** Final cash paid for a contract, standing bonus included. */
export function contractPayout(rewardCash: number, streak: number): number {
  return Math.round(rewardCash * streakMultiplier(streak));
}

// ─── Board generation ────────────────────────────────────────────────────────

export const CONTRACT_SLOTS = 3;
export const BOARD_SIZE = 6;
export const BOARD_REFRESH_MS = 20 * 60_000;
export const BOARD_REROLL_COOLDOWN_MS = 5 * 60_000;
export const RESULT_LOG_CAP = 20;

/**
 * Fixed tier shape of the board. Generating tiers randomly produced boards that
 * were sometimes all-platinum (nothing a new player could take) or all-bronze
 * (nothing worth a slot); pinning the spread means every refresh offers a real
 * choice between "safe and quick" and "hard and lucrative".
 */
const BOARD_TIER_LAYOUT: ContractTier[] = ['bronze', 'bronze', 'silver', 'silver', 'gold', 'platinum'];

/** Deterministic PRNG so a board cannot be re-rolled by reloading the app. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildOffer(
  template: ContractTemplate, tier: ContractTier, m: ContractMetrics, uid: string,
): ContractOffer {
  const tdef = CONTRACT_TIERS[tier];
  return {
    id: uid,
    templateId: template.id,
    tier,
    clientName: template.clientName,
    clientEmoji: template.clientEmoji,
    title: template.title,
    brief: template.brief,
    metric: template.metric,
    target: computeTarget(template.metric, tdef, m),
    durationMs: tdef.durationMs,
    rewardCash: computeReward(tdef, m),
    rewardXP: tdef.xp,
    incomeBoost: tdef.incomeBoost,
    upfrontCost: template.upfrontMinutes
      ? Math.round(Math.max(tdef.minPay * 0.2, m.incomePerSec * 60 * template.upfrontMinutes))
      : 0,
  };
}

/**
 * Builds a fresh board of offers.
 *
 * `seed` makes generation reproducible, which is what stops a player from
 * re-rolling the board by force-quitting, and is what lets the tests assert on
 * exact output.
 */
export function generateContractBoard(
  m: ContractMetrics, seed: number, size: number = BOARD_SIZE,
): ContractOffer[] {
  const rng = mulberry32(seed);
  const eligible = CONTRACT_TEMPLATES.filter(t => !t.requires || t.requires(m));
  const offers: ContractOffer[] = [];
  const used = new Set<string>();

  for (let slot = 0; slot < size; slot++) {
    const tier = BOARD_TIER_LAYOUT[slot % BOARD_TIER_LAYOUT.length];

    // Prefer an unused template that deals at this tier; fall back by relaxing
    // uniqueness, then the tier itself, so a thin early-game pool still fills
    // the board rather than returning short.
    let pool = eligible.filter(t => t.tiers.includes(tier) && !used.has(t.id));
    if (pool.length === 0) pool = eligible.filter(t => t.tiers.includes(tier));
    if (pool.length === 0) pool = eligible.filter(t => !used.has(t.id));
    if (pool.length === 0) pool = eligible;
    if (pool.length === 0) break;

    const template = pool[Math.floor(rng() * pool.length) % pool.length];
    used.add(template.id);
    offers.push(buildOffer(template, tier, m, `${template.id}-${seed}-${slot}`));
  }

  return offers;
}
