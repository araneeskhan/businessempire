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
}> = {
  // ⚠️ No `icon` field. It was a loose `string` looked up in `theme/icons` by the
  // screen, which meant (a) a typo fell through to a silent fallback and (b) two
  // of the seven resolved to BITMAPS while the rest were vectors — the row of
  // requirement lines rendered at two different sizes with two different palettes.
  // The mark now lives in FinanceScreen's `METRIC_GLYPH`, an exhaustive
  // `Record<ContractMetric, GlyphName>`, so a new metric is a compile error.
  // Same rule `SECTOR_GLYPH` and `CONTRABAND_GLYPH` already follow.
  earn:          { unit: 'money', noun: 'earned',     nounOne: 'earned',   verb: 'Earn'       },
  transportEarn: { unit: 'money', noun: 'hauled',     nounOne: 'hauled',   verb: 'Haul'       },
  incomeGrowth:  { unit: 'rate',  noun: 'added',      nounOne: 'added',    verb: 'Add'        },
  buyProperties: { unit: 'count', noun: 'properties', nounOne: 'property', verb: 'Acquire'    },
  buyFleet:      { unit: 'count', noun: 'units',      nounOne: 'unit',     verb: 'Commission' },
  openRoutes:    { unit: 'count', noun: 'routes',     nounOne: 'route',    verb: 'Open'       },
  stockProfit:   { unit: 'money', noun: 'profit',     nounOne: 'profit',   verb: 'Realise'    },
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

export type FactionId = 'cartel' | 'gov' | 'megatech' | 'glu';

export interface FactionDef {
  id: FactionId;
  name: string;
  glyph: string;
  color: string;
  description: string;
  perkDescription: string;
}

export const FACTION_CATALOG: Record<FactionId, FactionDef> = {
  cartel: { id: 'cartel', name: 'The Cartel', glyph: 'fedora', color: '#EF4444', description: 'Underground syndicate. High risk.', perkDescription: 'Faster heat decay per rep' },
  gov: { id: 'gov', name: 'City Mayor', glyph: 'legal', color: '#3B82F6', description: 'The local government.', perkDescription: 'Lower tax rate per rep' },
  megatech: { id: 'megatech', name: 'MegaTech', glyph: 'research', color: '#8B5CF6', description: 'Global tech conglomerate.', perkDescription: 'Faster research per rep' },
  glu: { id: 'glu', name: 'GLU Logistics', glyph: 'truck', color: '#F59E0B', description: 'Worldwide shipping union.', perkDescription: 'More transport revenue per rep' },
};

export const FACTION_RIVALS: Record<FactionId, FactionId> = {
  gov: 'cartel',
  cartel: 'gov',
  megatech: 'glu',
  glu: 'megatech',
};

export type SpecialClause = 'speed_rush' | 'collateral_bond' | 'high_stakes' | 'syndicate_shadow';

export interface ClauseDef {
  id: SpecialClause;
  label: string;
  badge: string;
  glyph: string;
  color: string;
  material: 'gold' | 'blue' | 'purple' | 'red';
  description: string;
}

export const CLAUSE_CATALOG: Record<SpecialClause, ClauseDef> = {
  speed_rush: {
    id: 'speed_rush',
    label: 'Speed Rush',
    badge: '⚡ Speed Rush',
    glyph: 'clock',
    color: '#F59E0B',
    material: 'gold',
    description: 'Deliver in the first 50% of the term to claim a +50% Cash Express Bonus and +10 extra Faction Rep.',
  },
  collateral_bond: {
    id: 'collateral_bond',
    label: 'Collateral Bond',
    badge: '🔒 Collateral Bond',
    glyph: 'legal',
    color: '#3B82F6',
    material: 'blue',
    description: 'Requires an escrow deposit. Returned with a +35% dividend upon delivery. Forfeited if failed or abandoned.',
  },
  high_stakes: {
    id: 'high_stakes',
    label: 'High Stakes',
    badge: '💎 High Stakes',
    glyph: 'trending',
    color: '#8B5CF6',
    material: 'purple',
    description: 'Strict quota (+25% harder target), but pays 2× Cash Payout and 2× Faction Reputation upon completion.',
  },
  syndicate_shadow: {
    id: 'syndicate_shadow',
    label: 'Shadow Directive',
    badge: '🕶️ Shadow Deal',
    glyph: 'spy',
    color: '#EF4444',
    material: 'red',
    description: 'Off-the-books syndicate operation. Zero advance payment, +25% cash bonus, but incurs +10 Heat upon signing.',
  },
};

export interface ContractOffer {
  id: string;
  templateId: string;
  factionId: FactionId;
  tier: ContractTier;
  clientName: string;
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
  /** Special clause providing unique mechanics. */
  specialClause?: SpecialClause;
  /** Express bonus cash for speed_rush clauses. */
  speedBonusCash?: number;
  /** Timestamp when a speed_rush contract gets poached and removed from the board if not accepted. */
  poachedAt?: number;
  /** Rival ID who is trying to poach it. */
  poachedByRivalId?: string;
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
  /** Timestamp before which the speed bonus is awarded. */
  speedBonusEligibleUntil?: number;
}

export interface ContractResult {
  id: string;
  title: string;
  clientName: string;
  factionId?: FactionId;
  tier: ContractTier;
  outcome: 'completed' | 'failed' | 'abandoned';
  /** Cash actually paid out, streak bonus included. 0 for a failure. */
  payout: number;
  at: number;
}

// ─── Templates ───────────────────────────────────────────────────────────────

export interface ContractTemplate {
  id: string;
  factionId: FactionId;
  clientName: string;
  title: string;
  brief: string;
  metric: ContractMetric;
  /** Which tiers this client is willing to deal at. */
  tiers: ContractTier[];
  /** Advance payment, in minutes of income. Adds real risk to a contract. */
  upfrontMinutes?: number;
  /** Special clause associated with this directive. */
  specialClause?: SpecialClause;
  /** Gate — a haulage contract makes no sense with no fleet. */
  requires?: (m: ContractMetrics) => boolean;
}

const HAS_FLEET  = (m: ContractMetrics) => m.fleetUnits > 0;
const HAS_ROUTES = (m: ContractMetrics) => m.fleetUnits >= 2;
const HAS_STOCKS = (m: ContractMetrics) => m.stockValue > 0;
const ALL_TIERS  = TIER_ORDER;

export const CONTRACT_TEMPLATES: ContractTemplate[] = [
  // ── Gov (City Mayor) ───────────────────────────────────────────────────────
  {
    id: 'gov_revenue', factionId: 'gov', clientName: 'City Mayor',
    title: 'City Expansion Fund', brief: 'The city needs successful businesses to drive the local economy. Hit the revenue target to secure your subsidy.',
    metric: 'earn', tiers: ALL_TIERS,
  },
  {
    id: 'gov_properties', factionId: 'gov', clientName: 'Urban Planning Dept',
    title: 'Urban Renewal', brief: 'We are revitalizing the downtown district. Buy up commercial properties and we will grant you a tax credit.',
    metric: 'buyProperties', tiers: ['bronze', 'silver'],
  },
  {
    id: 'gov_infrastructure', factionId: 'gov', clientName: 'Metropolitan Public Works',
    title: 'Metropolitan Infrastructure Bond', brief: 'The municipal council issues high-yield bonds for commercial consortiums. Deposit collateral escrow to back civic works.',
    metric: 'earn', tiers: ['silver', 'gold', 'platinum'], specialClause: 'collateral_bond', upfrontMinutes: 15,
  },

  // ── MegaTech Conglomerate ──────────────────────────────────────────────────
  {
    id: 'tech_growth', factionId: 'megatech', clientName: 'MegaTech Conglomerate',
    title: 'Market Dominance', brief: 'Show us you can scale rapidly. Boost your passive income run-rate and we will reward you with our R&D funds.',
    metric: 'incomeGrowth', tiers: ALL_TIERS,
  },
  {
    id: 'tech_stocks', factionId: 'megatech', clientName: 'MegaTech Ventures',
    title: 'Algorithmic Trading', brief: 'We need liquidity in the market to test our new trading algorithms. Realise trading profit to earn your cut.',
    metric: 'stockProfit', tiers: ['silver', 'gold', 'platinum'], requires: HAS_STOCKS, upfrontMinutes: 5,
  },
  {
    id: 'tech_quantum', factionId: 'megatech', clientName: 'MegaTech Quantum Labs',
    title: 'Quantum Neural Calibration', brief: 'Push your enterprise revenue run-rate to unprecedented peaks at breakneck speed to benchmark next-gen computational chips.',
    metric: 'incomeGrowth', tiers: ['silver', 'gold', 'platinum'], specialClause: 'speed_rush',
  },

  // ── Global Logistics Union (GLU) ───────────────────────────────────────────
  {
    id: 'glu_haul', factionId: 'glu', clientName: 'GLU Logistics',
    title: 'Supply Chain Crisis', brief: 'Global supply chains are backed up. Haul cargo through your fleet to relieve the pressure.',
    metric: 'transportEarn', tiers: ALL_TIERS, requires: HAS_FLEET,
  },
  {
    id: 'glu_fleet', factionId: 'glu', clientName: 'GLU Shipyards',
    title: 'Fleet Expansion', brief: 'We need more capacity on the roads. Commission new transport units for the union.',
    metric: 'buyFleet', tiers: ['bronze', 'silver', 'gold'], requires: HAS_FLEET,
  },
  {
    id: 'glu_routes', factionId: 'glu', clientName: 'GLU Network',
    title: 'Route Development', brief: 'Expand your logistics network by opening new commercial routes.',
    metric: 'openRoutes', tiers: ['silver', 'gold', 'platinum'], requires: HAS_ROUTES, upfrontMinutes: 10,
  },
  {
    id: 'syndicate_corridor', factionId: 'glu', clientName: 'Interstate Freight Syndicate',
    title: 'Autonomous Transit Corridor', brief: 'Rapidly deploy haulage capacity through your fleet. Complete in record time to secure the exclusive express bonus.',
    metric: 'transportEarn', tiers: ['bronze', 'silver', 'gold', 'platinum'], requires: HAS_FLEET, specialClause: 'speed_rush',
  },

  // ── The Cartel ─────────────────────────────────────────────────────────────
  {
    id: 'cartel_laundering', factionId: 'cartel', clientName: 'The Cartel',
    title: 'Money Laundering', brief: 'We have a lot of cash that needs to look clean. Push it through your legitimate businesses.',
    metric: 'earn', tiers: ['silver', 'gold', 'platinum'], upfrontMinutes: 20,
  },
  {
    id: 'cartel_growth', factionId: 'cartel', clientName: 'The Cartel',
    title: 'Syndicate Expansion', brief: 'The family is expanding. Grow your empire\'s income quickly to prove you can handle our investments.',
    metric: 'incomeGrowth', tiers: ['gold', 'platinum'], upfrontMinutes: 30,
  },
  {
    id: 'syndicate_squeeze', factionId: 'cartel', clientName: 'Syndicate Trading Desk',
    title: 'Wall Street Short Squeeze', brief: 'A predatory fund has overleveraged short positions. Squeeze them out in the open market to secure syndicate profits.',
    metric: 'stockProfit', tiers: ['silver', 'gold', 'platinum'], requires: HAS_STOCKS, specialClause: 'high_stakes',
  },
  {
    id: 'cartel_shadow', factionId: 'cartel', clientName: 'The Shadow Syndicate',
    title: 'Black Budget Operation', brief: 'An off-the-books illicit operation. No formal advance payment and massive cash rewards, but police heat will spike upon signing.',
    metric: 'earn', tiers: ['gold', 'platinum'], specialClause: 'syndicate_shadow',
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

export function generateContractBoard(
  m: ContractMetrics, seed: number, now: number, size: number = BOARD_SIZE,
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
    offers.push(buildOffer(template, tier, m, `${template.id}-${seed}-${slot}`, now));
  }

  return offers;
}

export function buildOffer(
  template: ContractTemplate, tier: ContractTier, m: ContractMetrics, uid: string, now: number,
): ContractOffer {
  const tdef = CONTRACT_TIERS[tier];
  let target = computeTarget(template.metric, tdef, m);
  let rewardCash = computeReward(tdef, m);
  let upfrontCost = template.upfrontMinutes
    ? Math.min(
        Math.floor(rewardCash * 0.8),
        Math.round(Math.max(tdef.minPay * 0.2, m.incomePerSec * 60 * template.upfrontMinutes))
      )
    : 0;

  const specialClause = template.specialClause;
  if (specialClause === 'high_stakes') {
    target = Math.round(target * 1.25);
    rewardCash = Math.round(rewardCash * 2.0);
  } else if (specialClause === 'collateral_bond') {
    if (upfrontCost === 0) {
      upfrontCost = Math.round(Math.max(tdef.minPay * 0.3, m.incomePerSec * 60 * 10));
    }
  } else if (specialClause === 'syndicate_shadow') {
    rewardCash = Math.round(rewardCash * 1.25);
    upfrontCost = 0;
  }

  const speedBonusCash = specialClause === 'speed_rush' ? Math.round(rewardCash * 0.5) : undefined;
  let poachedAt: number | undefined;
  let poachedByRivalId: string | undefined;

  if (specialClause === 'speed_rush') {
    poachedAt = now + Math.floor(tdef.durationMs * 0.5);
    const { RIVAL_CATALOG } = require('./rivals');
    const aggressives = RIVAL_CATALOG.filter((r: any) => r.personality === 'aggressive');
    poachedByRivalId = aggressives[Math.floor(Math.random() * aggressives.length)]?.id;
  }

  return {
    id: uid,
    templateId: template.id,
    factionId: template.factionId,
    tier,
    clientName: template.clientName,
    title: template.title,
    brief: template.brief,
    metric: template.metric,
    target,
    durationMs: tdef.durationMs,
    rewardCash,
    rewardXP: tdef.xp,
    incomeBoost: tdef.incomeBoost,
    upfrontCost,
    specialClause,
    speedBonusCash,
    poachedAt,
  };
}
