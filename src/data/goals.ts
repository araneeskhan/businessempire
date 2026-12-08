/**
 * ⚠️ No `emoji`. It was drawn through `EmojiIcon`, which resolves an emoji to a
 * `theme/icons` key — mostly `createImageGameIcon` BITMAPS, which fit their source
 * at 2.4× the requested size inside an unclipped box and ignore the `color` prop,
 * so a 22px request painted a 53px picture out of a 44px `Slot3D` in the PNG's own
 * palette. Emoji with no mapping fell through to one generic fallback, so several
 * rows in the same list drew the identical mark anyway.
 *
 * A goal wears its `targetType` (`GOAL_GLYPH` in PortfolioScreen, exhaustive over
 * the union so a new metric is a compile error rather than a silent fallback). That
 * is the "carry the CATEGORY, never the item" rule: eight cash goals differ only in
 * the number printed beside them, so eight different money pictures said nothing the
 * target did not already say — while the metric is what tells you which screen to go
 * and play.
 */
import { formatMoney } from '../utils/formatMoney';

export interface GoalDef {
  id: string;
  title: string;
  description: string;
  rewardCash: number;
  rewardXP: number;
  /**
   * Every goal must be measurable against a system the player can actually
   * play. The original eight covered only Loop 1 and stocks, so Transport,
   * Army, Crime, Underground, Contracts, Legal and Prestige — most of the
   * game — had nothing to work toward here. Adding a system without adding
   * goals for it makes the Goals tab quietly lie about what the game is.
   */
  targetType:
    // Loop 1 — property empire
    | 'totalEarned' | 'ips' | 'propertyCount' | 'subCount' | 'upgradeCount' | 'netWorth'
    // Loop 3 — markets
    | 'stockProfit' | 'stockValue' | 'contractsCompleted'
    // Loop 4 — logistics
    | 'fleetCount' | 'routeCount'
    // Loop 5 — warfare
    | 'troopCount' | 'battlesWon' | 'wildTiles'
    // Crime & underground
    | 'crimeEarnings' | 'infamy' | 'territoryCount'
    // Meta — banking, research, prestige
    | 'vaultBalance' | 'researchCount' | 'prestigeCount';
  targetValue: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'epic';
}

// 30 goals sorted by difficulty / target value
export const ALL_GOALS: GoalDef[] = [
  // ── Total Earned ────────────────────────────────────────────────────────────
  { id: 'earn_5k',    title: 'Getting Started',   description: 'Earn $5K total',        rewardCash: 400,           rewardXP: 50,   targetType: 'totalEarned',    targetValue: 5_000,          difficulty: 'easy'   },
  { id: 'earn_50k',   title: 'Rising Hustler',    description: 'Earn $50K total',       rewardCash: 2_000,         rewardXP: 100,  targetType: 'totalEarned',    targetValue: 50_000,         difficulty: 'easy'   },
  { id: 'earn_500k',  title: 'Half Millionaire',  description: 'Earn $500K total',      rewardCash: 20_000,        rewardXP: 200,  targetType: 'totalEarned',    targetValue: 500_000,        difficulty: 'medium' },
  { id: 'earn_5m',    title: 'Multi-Millionaire', description: 'Earn $5M total',        rewardCash: 200_000,       rewardXP: 400,  targetType: 'totalEarned',    targetValue: 5_000_000,      difficulty: 'medium' },
  { id: 'earn_50m',   title: 'Big Shot',          description: 'Earn $50M total',       rewardCash: 2_000_000,     rewardXP: 700,  targetType: 'totalEarned',    targetValue: 50_000_000,     difficulty: 'hard'   },
  { id: 'earn_500m',  title: 'Tycoon',            description: 'Earn $500M total',      rewardCash: 20_000_000,    rewardXP: 1000, targetType: 'totalEarned',    targetValue: 500_000_000,    difficulty: 'hard'   },
  { id: 'earn_5b',    title: 'Billionaire',       description: 'Earn $5B total',        rewardCash: 200_000_000,   rewardXP: 2000, targetType: 'totalEarned',    targetValue: 5_000_000_000,  difficulty: 'epic'   },
  { id: 'earn_50b',   title: 'Ultra Rich',        description: 'Earn $50B total',       rewardCash: 2_000_000_000, rewardXP: 5000, targetType: 'totalEarned',    targetValue: 50_000_000_000, difficulty: 'epic'   },

  // ── Net Worth ───────────────────────────────────────────────────────────────
  { id: 'nw_10k',   title: 'First Fortune',   description: 'Reach $10K net worth',    rewardCash: 800,         rewardXP: 75,  targetType: 'netWorth', targetValue: 10_000,        difficulty: 'easy'   },
  { id: 'nw_100k',  title: 'Small Empire',    description: 'Reach $100K net worth',   rewardCash: 6_000,       rewardXP: 150, targetType: 'netWorth', targetValue: 100_000,       difficulty: 'easy'   },
  { id: 'nw_1m',    title: 'Seven Figures',   description: 'Reach $1M net worth',     rewardCash: 60_000,      rewardXP: 300, targetType: 'netWorth', targetValue: 1_000_000,     difficulty: 'medium' },
  { id: 'nw_100m',  title: 'Magnate',         description: 'Reach $100M net worth',   rewardCash: 4_000_000,   rewardXP: 600, targetType: 'netWorth', targetValue: 100_000_000,   difficulty: 'hard'   },
  { id: 'nw_10b',   title: 'Oligarch',        description: 'Reach $10B net worth',    rewardCash: 400_000_000, rewardXP: 2000,targetType: 'netWorth', targetValue: 10_000_000_000,difficulty: 'epic'   },

  // ── Income Rate ─────────────────────────────────────────────────────────────
  { id: 'ips_100',   title: 'Steady Income',     description: 'Reach $100/s income',   rewardCash: 4_000,       rewardXP: 100, targetType: 'ips', targetValue: 100,        difficulty: 'easy'   },
  { id: 'ips_1k',    title: 'Cash Machine',      description: 'Reach $1K/s income',    rewardCash: 20_000,      rewardXP: 200, targetType: 'ips', targetValue: 1_000,      difficulty: 'medium' },
  { id: 'ips_100k',  title: 'Money River',       description: 'Reach $100K/s income',  rewardCash: 2_000_000,   rewardXP: 500, targetType: 'ips', targetValue: 100_000,    difficulty: 'hard'   },
  { id: 'ips_10m',   title: 'Infinite Money',    description: 'Reach $10M/s income',   rewardCash: 200_000_000, rewardXP: 1500,targetType: 'ips', targetValue: 10_000_000, difficulty: 'epic'   },

  // ── Property Count ──────────────────────────────────────────────────────────
  { id: 'props_5',   title: 'Landlord',        description: 'Own 5 properties',     rewardCash: 400,      rewardXP: 50,  targetType: 'propertyCount', targetValue: 5,   difficulty: 'easy'   },
  { id: 'props_20',  title: 'Property Baron',  description: 'Own 20 properties',    rewardCash: 8_000,    rewardXP: 200, targetType: 'propertyCount', targetValue: 20,  difficulty: 'medium' },
  { id: 'props_50',  title: 'Real Estate King',description: 'Own 50 properties',    rewardCash: 80_000,   rewardXP: 500, targetType: 'propertyCount', targetValue: 50,  difficulty: 'hard'   },
  { id: 'props_100', title: 'City Developer',  description: 'Own 100 properties',   rewardCash: 800_000,  rewardXP: 1000,targetType: 'propertyCount', targetValue: 100, difficulty: 'epic'   },

  // ── Sub-businesses ──────────────────────────────────────────────────────────
  { id: 'subs_5',    title: 'Side Hustle',     description: 'Own 5 sub-businesses',   rewardCash: 800,      rewardXP: 75,  targetType: 'subCount', targetValue: 5,  difficulty: 'easy'   },
  { id: 'subs_15',   title: 'Entrepreneur',    description: 'Own 15 sub-businesses',  rewardCash: 12_000,   rewardXP: 300, targetType: 'subCount', targetValue: 15, difficulty: 'medium' },
  { id: 'subs_30',   title: 'Business Mogul',  description: 'Own 30 sub-businesses',  rewardCash: 120_000,  rewardXP: 700, targetType: 'subCount', targetValue: 30, difficulty: 'hard'   },
  { id: 'subs_40',   title: 'Conglomerate',    description: 'Own all 40 sub-businesses',rewardCash: 2_000_000,rewardXP: 2000,targetType: 'subCount', targetValue: 40, difficulty: 'epic'   },

  // ── Upgrades ────────────────────────────────────────────────────────────────
  { id: 'upg_5',   title: 'Upgrader',       description: 'Upgrade 5 times',    rewardCash: 2_000,    rewardXP: 100, targetType: 'upgradeCount', targetValue: 5,  difficulty: 'easy'   },
  { id: 'upg_25',  title: 'Enhancer',       description: 'Upgrade 25 times',   rewardCash: 20_000,   rewardXP: 400, targetType: 'upgradeCount', targetValue: 25, difficulty: 'medium' },
  { id: 'upg_100', title: 'Perfectionist',  description: 'Upgrade 100 times',  rewardCash: 800_000,  rewardXP: 1500,targetType: 'upgradeCount', targetValue: 100,difficulty: 'epic'   },

  // ── Stock Trading ────────────────────────────────────────────────────────────
  { id: 'stock_profit_10k', title: 'Smart Trader',     description: 'Make $10K profit from stocks', rewardCash: 6_000,      rewardXP: 150, targetType: 'stockProfit', targetValue: 10_000,      difficulty: 'easy'   },
  { id: 'stock_profit_1m',  title: 'Wall Street Wolf', description: 'Make $1M profit from stocks', rewardCash: 400_000,    rewardXP: 500, targetType: 'stockProfit', targetValue: 1_000_000,   difficulty: 'hard'   },
  { id: 'stock_port_100k',  title: 'Portfolio Pro',    description: 'Hold $100K in stocks',        rewardCash: 20_000,     rewardXP: 200, targetType: 'stockValue',  targetValue: 100_000,     difficulty: 'medium' },
  { id: 'stock_port_10m',   title: 'Market Titan',     description: 'Hold $10M in stocks',         rewardCash: 4_000_000,  rewardXP: 1000,targetType: 'stockValue',  targetValue: 10_000_000,  difficulty: 'epic'   },

  // ── Contracts (Loop 3) ──────────────────────────────────────────────────────
  { id: 'contracts_10',  title: 'Dealmaker',     description: 'Complete 10 contracts',  rewardCash: 40_000,      rewardXP: 250,  targetType: 'contractsCompleted', targetValue: 10,  difficulty: 'medium' },
  { id: 'contracts_50',  title: 'Fixer',         description: 'Complete 50 contracts',  rewardCash: 1_500_000,   rewardXP: 900,  targetType: 'contractsCompleted', targetValue: 50,  difficulty: 'hard'   },

  // ── Transportation (Loop 4) ─────────────────────────────────────────────────
  { id: 'fleet_10',   title: 'First Convoy',    description: 'Own 10 vehicles',        rewardCash: 15_000,      rewardXP: 150,  targetType: 'fleetCount', targetValue: 10,  difficulty: 'easy'   },
  { id: 'fleet_50',   title: 'Logistics Chief', description: 'Own 50 vehicles',        rewardCash: 300_000,     rewardXP: 450,  targetType: 'fleetCount', targetValue: 50,  difficulty: 'medium' },
  { id: 'fleet_150',  title: 'Freight Emperor', description: 'Own 150 vehicles',       rewardCash: 12_000_000,  rewardXP: 1200, targetType: 'fleetCount', targetValue: 150, difficulty: 'hard'   },
  { id: 'routes_3',   title: 'Route Planner',   description: 'Run 3 active routes',    rewardCash: 60_000,      rewardXP: 250,  targetType: 'routeCount', targetValue: 3,   difficulty: 'medium' },
  { id: 'routes_8',   title: 'Network Master',  description: 'Run 8 active routes',    rewardCash: 4_000_000,   rewardXP: 1000, targetType: 'routeCount', targetValue: 8,   difficulty: 'hard'   },

  // ── Army & warfare (Loop 5) ─────────────────────────────────────────────────
  { id: 'troops_100',  title: 'Standing Force',  description: 'Field 100 troops',      rewardCash: 100_000,     rewardXP: 300,  targetType: 'troopCount',  targetValue: 100,   difficulty: 'medium' },
  { id: 'troops_1k',   title: 'Private Army',    description: 'Field 1,000 troops',    rewardCash: 6_000_000,   rewardXP: 900,  targetType: 'troopCount',  targetValue: 1_000, difficulty: 'hard'   },
  { id: 'troops_5k',   title: 'Warlord',         description: 'Field 5,000 troops',    rewardCash: 300_000_000, rewardXP: 2500, targetType: 'troopCount',  targetValue: 5_000, difficulty: 'epic'   },
  { id: 'battles_5',   title: 'Blooded',         description: 'Win 5 battles',         rewardCash: 250_000,     rewardXP: 350,  targetType: 'battlesWon',  targetValue: 5,     difficulty: 'medium' },
  { id: 'wild_1',      title: 'Frontier Claim',  description: 'Hold a wilderness tile',  rewardCash: 150_000,     rewardXP: 300,  targetType: 'wildTiles',   targetValue: 1,     difficulty: 'medium' },
  { id: 'wild_4',      title: 'Landholder',      description: 'Hold 4 wilderness tiles', rewardCash: 25_000_000,  rewardXP: 1200, targetType: 'wildTiles',   targetValue: 4,     difficulty: 'hard'   },
  { id: 'battles_50',  title: 'Undefeated',      description: 'Win 50 battles',        rewardCash: 40_000_000,  rewardXP: 1800, targetType: 'battlesWon',  targetValue: 50,    difficulty: 'epic'   },

  // ── Crime & underground ─────────────────────────────────────────────────────
  { id: 'crime_100k',  title: 'Street Earner',   description: 'Earn $100K from crime', rewardCash: 30_000,      rewardXP: 200,  targetType: 'crimeEarnings',  targetValue: 100_000,   difficulty: 'easy'   },
  { id: 'crime_10m',   title: 'Kingpin',         description: 'Earn $10M from crime',  rewardCash: 2_500_000,   rewardXP: 800,  targetType: 'crimeEarnings',  targetValue: 10_000_000,difficulty: 'hard'   },
  { id: 'infamy_10',   title: 'Known Face',      description: 'Reach 10 infamy',       rewardCash: 80_000,      rewardXP: 250,  targetType: 'infamy',         targetValue: 10,        difficulty: 'medium' },
  { id: 'infamy_50',   title: 'Most Wanted',     description: 'Reach 50 infamy',       rewardCash: 15_000_000,  rewardXP: 1500, targetType: 'infamy',         targetValue: 50,        difficulty: 'epic'   },
  { id: 'turf_3',      title: 'Corner Office',   description: 'Control 3 territories', rewardCash: 200_000,     rewardXP: 300,  targetType: 'territoryCount', targetValue: 3,         difficulty: 'medium' },
  { id: 'turf_8',      title: 'The Syndicate',   description: 'Control 8 territories', rewardCash: 20_000_000,  rewardXP: 1400, targetType: 'territoryCount', targetValue: 8,         difficulty: 'hard'   },

  // ── Meta — banking, research, prestige ──────────────────────────────────────
  // Banking is the counterplay to every raid in the game, so it deserves a goal
  // that teaches it rather than leaving players to discover it after a loss.
  { id: 'vault_1m',    title: 'Safe Keeping',    description: 'Bank $1M in the vault',  rewardCash: 100_000,     rewardXP: 300,  targetType: 'vaultBalance',  targetValue: 1_000_000,   difficulty: 'medium' },
  { id: 'vault_100m',  title: 'Untouchable',     description: 'Bank $100M in the vault',rewardCash: 8_000_000,   rewardXP: 1200, targetType: 'vaultBalance',  targetValue: 100_000_000, difficulty: 'hard'   },
  { id: 'research_5',  title: 'R&D Division',    description: 'Complete 5 research',    rewardCash: 150_000,     rewardXP: 350,  targetType: 'researchCount', targetValue: 5,           difficulty: 'medium' },
  { id: 'research_15', title: 'Chief Scientist', description: 'Complete 15 research',   rewardCash: 6_000_000,   rewardXP: 1100, targetType: 'researchCount', targetValue: 15,          difficulty: 'hard'   },
  { id: 'prestige_1',  title: 'Fresh Start',     description: 'Prestige once',          rewardCash: 500_000,     rewardXP: 500,  targetType: 'prestigeCount', targetValue: 1,           difficulty: 'medium' },
  { id: 'prestige_5',  title: 'Reborn',          description: 'Prestige 5 times',       rewardCash: 60_000_000,  rewardXP: 2500, targetType: 'prestigeCount', targetValue: 5,           difficulty: 'epic'   },
];

/**
 * Every stat a goal can measure.
 *
 * All fields are optional and default to 0 so a caller that has not been
 * updated yet degrades to "no progress" rather than `undefined >= target`
 * (which is `false` but also silently breaks the progress bar). There are four
 * call sites; `goalProgressState()` in `store/goalSelector.ts` is the single
 * builder they all share, so this shape has one producer.
 */
export interface GoalProgressState {
  totalEarned?: number;
  incomePerSecond?: number;
  propertyCount?: number;
  subCount?: number;
  upgradeCount?: number;
  netWorth?: number;
  stockProfit?: number;
  stockValue?: number;
  contractsCompleted?: number;
  fleetCount?: number;
  routeCount?: number;
  troopCount?: number;
  battlesWon?: number;
  wildTiles?: number;
  crimeEarnings?: number;
  infamy?: number;
  territoryCount?: number;
  vaultBalance?: number;
  researchCount?: number;
  prestigeCount?: number;
}

export function getGoalProgress(goal: GoalDef, state: GoalProgressState): number {
  const n = (x: number | undefined) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  switch (goal.targetType) {
    case 'totalEarned':        return n(state.totalEarned);
    case 'ips':                return n(state.incomePerSecond);
    case 'propertyCount':      return n(state.propertyCount);
    case 'subCount':           return n(state.subCount);
    case 'upgradeCount':       return n(state.upgradeCount);
    case 'netWorth':           return n(state.netWorth);
    case 'stockProfit':        return n(state.stockProfit);
    case 'stockValue':         return n(state.stockValue);
    case 'contractsCompleted': return n(state.contractsCompleted);
    case 'fleetCount':         return n(state.fleetCount);
    case 'routeCount':         return n(state.routeCount);
    case 'troopCount':         return n(state.troopCount);
    case 'battlesWon':         return n(state.battlesWon);
    case 'wildTiles':          return n(state.wildTiles);
    case 'crimeEarnings':      return n(state.crimeEarnings);
    case 'infamy':             return n(state.infamy);
    case 'territoryCount':     return n(state.territoryCount);
    case 'vaultBalance':       return n(state.vaultBalance);
    case 'researchCount':      return n(state.researchCount);
    case 'prestigeCount':      return n(state.prestigeCount);
  }
}

/** Picks, among goals matching the given difficulties, the one whose category
 * (targetType) has had the FEWEST of its own goals claimed so far. This keeps
 * the pick rotating fairly across categories instead of always defaulting to
 * ALL_GOALS' declaration order — without this, a category with multiple
 * hard/epic entries (e.g. Total Earned) would monopolize that slot until
 * every one of its own goals was claimed before any other category got a turn. */
function pickRotating(candidates: GoalDef[], claimedGoalIds: string[]): GoalDef | undefined {
  if (candidates.length === 0) return undefined;
  const claimedCountFor = (targetType: GoalDef['targetType']) =>
    ALL_GOALS.filter(g => g.targetType === targetType && claimedGoalIds.includes(g.id)).length;
  return candidates.reduce((best, g) =>
    claimedCountFor(g.targetType) < claimedCountFor(best.targetType) ? g : best
  );
}

/**
 * Every goal that is finished and not yet collected — the SINGLE definition.
 *
 * ⚠️ THE BADGE AND THE LIST MUST COME FROM THIS ONE FUNCTION.
 *
 * They did not. The Portfolio badge and the bottom-tab badge each ran their own
 * loop over all 56 goals, while the tab itself rendered only the three that
 * `getActiveGoals` features — and `pickRotating` chooses those by CATEGORY
 * ROTATION without ever consulting progress. So a finished goal could be
 * counted by both badges and drawn by neither, which is what a player sees as
 * "I claimed 3 goals and the badge still says 3": the badge was never about the
 * goals on screen. Reported from a live save showing exactly that.
 *
 * Sorted by reward, so the biggest claim is the one at the top of the list.
 */
export function getClaimableGoals(
  claimedGoalIds: string[],
  progress: GoalProgressState,
): GoalDef[] {
  return ALL_GOALS
    .filter(g => !claimedGoalIds.includes(g.id) && getGoalProgress(g, progress) >= g.targetValue)
    .sort((a, b) => b.rewardCash - a.rewardCash);
}

/**
 * Is this metric MONEY?
 *
 * The progress bars formatted every target with the currency formatter, so
 * "Own 5 sub-businesses" read `$0.00 / $5` — a dollar sign on a count of shops.
 * Exhaustive over `targetType` so a new metric has to declare which it is.
 */
export function isMoneyGoal(t: GoalDef['targetType']): boolean {
  switch (t) {
    case 'totalEarned': case 'netWorth': case 'ips':
    case 'stockProfit': case 'stockValue':
    case 'crimeEarnings': case 'vaultBalance':
      return true;
    case 'propertyCount': case 'subCount': case 'upgradeCount':
    case 'contractsCompleted': case 'fleetCount': case 'routeCount':
    case 'troopCount': case 'battlesWon': case 'wildTiles': case 'infamy':
    case 'territoryCount': case 'researchCount': case 'prestigeCount':
      return false;
  }
}

/**
 * One side of a progress label: `$1.20M`, `+$450.00/s`, or a plain `12`.
 *
 * ⚠️ A COUNT IS NOT MONEY. Both surfaces that draw a goal bar formatted every
 * target as currency — Portfolio through `fmt`, so "Own 5 sub-businesses" read
 * `$0.00 / $5`, and the Dashboard through `fmt(…, { noPrefix: true })`, which
 * drops the dollar sign but still prints `5.00 / 100.00` properties. Counts are
 * small integers and should read as small integers.
 */
export function formatGoalAmount(goal: Pick<GoalDef, 'targetType'>, v: number): string {
  if (goal.targetType === 'ips') return `${formatMoney(v)}/s`;
  if (isMoneyGoal(goal.targetType)) return formatMoney(v);
  return Math.round(v).toLocaleString('en-US');
}

export function getActiveGoals(claimedGoalIds: string[]): GoalDef[] {
  const unclaimed = ALL_GOALS.filter(g => !claimedGoalIds.includes(g.id));
  const easy   = pickRotating(unclaimed.filter(g => g.difficulty === 'easy'), claimedGoalIds);
  const medium = pickRotating(unclaimed.filter(g => g.difficulty === 'medium'), claimedGoalIds);
  const hard   = pickRotating(unclaimed.filter(g => g.difficulty === 'hard' || g.difficulty === 'epic'), claimedGoalIds);
  return [easy, medium, hard].filter(Boolean) as GoalDef[];
}

/** Nearby objectives for the guided interface, without repeating a metric. */
export function getGuidedGoals(claimedGoalIds: string[], progress: GoalProgressState): GoalDef[] {
  const remaining = ALL_GOALS.filter(g => !claimedGoalIds.includes(g.id) && getGoalProgress(g, progress) < g.targetValue);
  const basic: GoalDef['targetType'][] = ['propertyCount', 'upgradeCount', 'ips', 'totalEarned', 'netWorth'];
  const core = remaining.filter(g => basic.includes(g.targetType));
  const candidates = core.length ? core : remaining;
  const nearest = new Map<GoalDef['targetType'], GoalDef>();
  for (const goal of candidates) {
    const previous = nearest.get(goal.targetType);
    if (!previous || goal.targetValue < previous.targetValue) nearest.set(goal.targetType, goal);
  }
  return [...nearest.values()].sort((a, b) => {
    const difference = getGoalProgress(b, progress) / b.targetValue - getGoalProgress(a, progress) / a.targetValue;
    return difference || basic.indexOf(a.targetType) - basic.indexOf(b.targetType);
  }).slice(0, 3);
}

// ─────────────────────────────────────────────────────────────────────────────
// Goals by system
//
// `getActiveGoals` deliberately features only THREE goals — one easy, one
// medium, one hard — which is right for a "what should I do next?" prompt but
// means 53 of the 56 goals are invisible at any moment. On a fresh save
// `pickRotating` also breaks ties by declaration order, so a newly added
// category would not surface until the older ones were claimed out.
//
// That is why the Goals tab looked like it only covered property and stocks
// even after the catalogue spanned every system. This gives each SYSTEM its
// own live objective, so a player can always see what Transport or the Army
// is asking of them.
// ─────────────────────────────────────────────────────────────────────────────

export interface GoalSystem {
  id: string;
  label: string;
  /** An Icon3D glyph name. */
  glyph: string;
  types: GoalDef['targetType'][];
}

export const GOAL_SYSTEMS: GoalSystem[] = [
  { id: 'empire',    label: 'Empire',      glyph: 'property', types: ['totalEarned', 'netWorth', 'ips', 'propertyCount', 'subCount', 'upgradeCount'] },
  { id: 'markets',   label: 'Markets',     glyph: 'trending', types: ['stockProfit', 'stockValue'] },
  { id: 'contracts', label: 'Contracts',   glyph: 'contract', types: ['contractsCompleted'] },
  { id: 'transport', label: 'Transport',   glyph: 'plane',    types: ['fleetCount', 'routeCount'] },
  { id: 'army',      label: 'Army',        glyph: 'army',     types: ['troopCount', 'battlesWon', 'wildTiles'] },
  { id: 'crime',     label: 'Crime',       glyph: 'crime',    types: ['crimeEarnings', 'infamy', 'territoryCount'] },
  { id: 'legal',     label: 'Banking',     glyph: 'legal',    types: ['vaultBalance'] },
  { id: 'meta',      label: 'Legacy',      glyph: 'research', types: ['researchCount', 'prestigeCount'] },
];

export interface SystemGoal {
  system: GoalSystem;
  goal: GoalDef;
}

/**
 * The nearest unclaimed goal for every system.
 *
 * ⚠️ "Nearest" is measured by PROGRESS FRACTION, never by raw `targetValue`.
 * Targets across a system are in different units — Transport has "3 routes"
 * and "10 vehicles"; Army has "5 battles" and "100 troops" — so ordering by
 * the raw number picks whichever metric happens to use small integers. That
 * put "Run 3 active routes" (0% done) ahead of "Own 10 vehicles" for a player
 * with 12 vehicles, and hid an already-completed "Field 100 troops" behind
 * "Win 5 battles" for a player with 690 troops.
 *
 * Ranking by completion instead surfaces claimable goals first and otherwise
 * the closest one, which is what makes this strip a to-do list rather than a
 * catalogue. `targetValue` is only the tie-breaker for goals with equal
 * progress (typically all-zero on a fresh save).
 *
 * Systems whose goals are all claimed are omitted rather than shown empty.
 */
export function getSystemGoals(
  claimedGoalIds: string[],
  progress?: GoalProgressState,
): SystemGoal[] {
  const out: SystemGoal[] = [];
  for (const system of GOAL_SYSTEMS) {
    const candidates = ALL_GOALS
      .filter(g => system.types.includes(g.targetType) && !claimedGoalIds.includes(g.id));
    if (candidates.length === 0) continue;

    const pct = (g: GoalDef) => (progress
      ? Math.min(1, getGoalProgress(g, progress) / Math.max(1, g.targetValue))
      : 0);

    const next = candidates.reduce((best, g) => {
      const d = pct(g) - pct(best);
      if (d > 0) return g;
      if (d < 0) return best;
      return g.targetValue < best.targetValue ? g : best;
    });
    out.push({ system, goal: next });
  }
  return out;
}

// Daily reward by streak day (day 1-7, then cycles).
// Growth per cycle is linear and capped at 5x, not exponential — an
// uncapped `5^cycle` (the old formula) turns a single Day-7 login into
// multi-trillion-dollar payouts within a couple months of streak, dwarfing
// every other reward in the game. Same lesson as the prestige multiplier fix.
// The reward carries no `emoji`: the calendar draws `DAY_GLYPH` (indexed by the
// same cycle day as this table, so neither can drift), and nothing read it.
export function getDailyReward(streak: number): { cash: number; label: string } {
  const base = [
    { cash: 300,         label: 'Day 1' },
    { cash: 1_500,       label: 'Day 2' },
    { cash: 5_000,       label: 'Day 3' },
    { cash: 15_000,      label: 'Day 4' },
    { cash: 50_000,      label: 'Day 5' },
    { cash: 150_000,     label: 'Day 6' },
    { cash: 500_000,     label: 'Day 7' },
  ];
  const cycle = Math.floor((streak - 1) / 7);
  const day   = (streak - 1) % 7;
  const multiplier = Math.min(5, 1 + cycle * 0.5);
  const item = base[day];
  return { ...item, cash: Math.floor(item.cash * multiplier), label: `Day ${streak}` };
}

// ─── Corporate Chapters Roadmap ─────────────────────────────────────────────

export interface GoalChapter {
  chapter: number;
  title: string;
  codename: string;
  requiredClaims: number;
  perkDescription: string;
  glyph: string;
  material: 'teal' | 'blue' | 'purple' | 'gold';
}

export const GOAL_CHAPTERS: GoalChapter[] = [
  {
    chapter: 1,
    title: 'Chapter I: Bootstrap Syndicate',
    codename: 'Ground Floor Tycoon',
    requiredClaims: 6,
    perkDescription: 'Ground Floor Charter · -5% fleet maintenance',
    glyph: 'trending',
    material: 'teal',
  },
  {
    chapter: 2,
    title: 'Chapter II: Sector Conglomerate',
    codename: 'Cross-Market Expansion',
    requiredClaims: 14,
    perkDescription: 'Corporate Accreditation · +1 Active Contract Slot',
    glyph: 'contract',
    material: 'blue',
  },
  {
    chapter: 3,
    title: 'Chapter III: Syndicate Titan',
    codename: 'Metropolitan Sovereign',
    requiredClaims: 22,
    perkDescription: 'Metropolitan Monopoly · -5% property maintenance',
    glyph: 'property',
    material: 'purple',
  },
  {
    chapter: 4,
    title: 'Chapter IV: Global Apex',
    codename: 'World Hegemon',
    requiredClaims: 30,
    perkDescription: 'Global Hegemony · +15% contract payouts',
    glyph: 'crown',
    material: 'gold',
  },
];

export function getCurrentChapter(claimedCount: number): {
  current: GoalChapter;
  next: GoalChapter | null;
  progress: number;
  unlockedChapters: GoalChapter[];
} {
  const unlocked = GOAL_CHAPTERS.filter(c => claimedCount >= c.requiredClaims);
  const next = GOAL_CHAPTERS.find(c => claimedCount < c.requiredClaims) ?? null;
  const current = unlocked.length > 0 ? unlocked[unlocked.length - 1] : GOAL_CHAPTERS[0];

  const prevThreshold = current.chapter > 1 ? GOAL_CHAPTERS[current.chapter - 2].requiredClaims : 0;
  const targetThreshold = next ? next.requiredClaims : GOAL_CHAPTERS[GOAL_CHAPTERS.length - 1].requiredClaims;
  const progress = next
    ? Math.min(1, Math.max(0, (claimedCount - prevThreshold) / Math.max(1, targetThreshold - prevThreshold)))
    : 1;

  return {
    current,
    next,
    progress,
    unlockedChapters: unlocked,
  };
}
