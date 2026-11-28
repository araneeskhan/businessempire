export type ChallengeType =
  | 'earn_cash'        // earn X cash this session (delta from accept)
  | 'buy_properties'   // buy X properties today (delta)
  | 'reach_ips'        // have X income/sec at any point
  | 'complete_contract'// complete N contracts
  | 'buy_stocks'       // buy X shares of any stock
  | 'upgrade_property' // upgrade properties X times
  | 'collect_daily'    // claim the daily bonus
  | 'reach_networth';  // reach X net worth

/**
 * ⚠️ No `emoji` — see the note on `GoalDef` for the `createImageGameIcon` defect
 * that removed it (a bitmap fitted at 2.4× the requested size inside an unclipped
 * box, ignoring `color`).
 *
 * A challenge wears its `type` (`CHALLENGE_GLYPH` in PortfolioScreen, exhaustive
 * over `ChallengeType`), for the same reason goals wear their `targetType`.
 */
export interface ChallengeDef {
  id: string;
  title: string;
  description: string;
  type: ChallengeType;
  target: number;
  rewardCash: number;
  rewardXP: number;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface ChallengeSnapshot {
  totalEarned: number; totalProps: number; totalUpg: number; contractsDone: number;
  totalShares: number; ips: number; nw: number; dailyClaimed: boolean;
}

export function getChallengeProgress(def: { type: string }, active: { startValue: number } | undefined, state: ChallengeSnapshot): number {
  if (!active) return 0;
  switch (def.type) {
    case 'earn_cash': return state.totalEarned - active.startValue;
    case 'buy_properties': return state.totalProps - active.startValue;
    case 'upgrade_property': return state.totalUpg - active.startValue;
    case 'complete_contract': return state.contractsDone - active.startValue;
    case 'buy_stocks': return state.totalShares - active.startValue;
    case 'reach_ips': return state.ips;
    case 'reach_networth': return state.nw;
    case 'collect_daily': return Number(state.dailyClaimed);
    default: return 0;
  }
}

export interface ActiveChallenge {
  defId: string;
  startValue: number; // snapshot at generation time for delta types
  claimed: boolean;
}

/** Restored saves can contain challenge records in a different order. */
export function activeChallengeFor<T extends {defId:string}>(id:string, rows:readonly T[]):T | undefined {
  return rows.find(row=>row.defId===id);
}

// Pool of possible challenges — daily generator picks 3 from this list
export const CHALLENGE_POOL: ChallengeDef[] = [
  // ── Easy ────────────────────────────────────────────────────────────────────
  { id: 'ch_earn_1k',     title: 'Pocket Change',    description: 'Earn $1K today',              type: 'earn_cash',         target: 1_000,        rewardCash: 600,          rewardXP: 50,  difficulty: 'easy'   },
  { id: 'ch_earn_10k',    title: 'Keep Hustling',    description: 'Earn $10K today',             type: 'earn_cash',         target: 10_000,       rewardCash: 4_000,        rewardXP: 75,  difficulty: 'easy'   },
  { id: 'ch_buy_3',       title: 'Investor',         description: 'Buy 3 properties today',      type: 'buy_properties',    target: 3,            rewardCash: 1_500,        rewardXP: 60,  difficulty: 'easy'   },
  { id: 'ch_upgrade_2',   title: 'Upgrader',         description: 'Upgrade 2 properties today',  type: 'upgrade_property',  target: 2,            rewardCash: 900,          rewardXP: 50,  difficulty: 'easy'   },
  { id: 'ch_daily',       title: 'Loyal Player',     description: 'Claim your daily bonus',      type: 'collect_daily',     target: 1,            rewardCash: 300,          rewardXP: 30,  difficulty: 'easy'   },

  // ── Medium ───────────────────────────────────────────────────────────────────
  { id: 'ch_earn_100k',   title: 'Money Maker',      description: 'Earn $100K today',            type: 'earn_cash',         target: 100_000,      rewardCash: 25_000,       rewardXP: 150, difficulty: 'medium' },
  { id: 'ch_earn_1m',     title: 'Millionaire Run',  description: 'Earn $1M today',              type: 'earn_cash',         target: 1_000_000,    rewardCash: 150_000,      rewardXP: 250, difficulty: 'medium' },
  { id: 'ch_buy_10',      title: 'Empire Builder',   description: 'Buy 10 properties today',     type: 'buy_properties',    target: 10,           rewardCash: 15_000,       rewardXP: 180, difficulty: 'medium' },
  { id: 'ch_ips_1k',      title: 'Cash Machine',     description: 'Reach $1K/sec income',        type: 'reach_ips',         target: 1_000,        rewardCash: 30_000,       rewardXP: 200, difficulty: 'medium' },
  { id: 'ch_contract_1',  title: 'Deal Closer',      description: 'Complete 1 contract',         type: 'complete_contract', target: 1,            rewardCash: 10_000,       rewardXP: 120, difficulty: 'medium' },
  { id: 'ch_stocks_10',   title: 'Stock Buyer',      description: 'Buy 10 shares of stock',      type: 'buy_stocks',        target: 10,           rewardCash: 8_000,        rewardXP: 100, difficulty: 'medium' },
  { id: 'ch_upgrade_5',   title: 'Power Upgrade',    description: 'Upgrade properties 5 times',  type: 'upgrade_property',  target: 5,            rewardCash: 12_000,       rewardXP: 140, difficulty: 'medium' },

  // ── Hard ─────────────────────────────────────────────────────────────────────
  // Reward rates brought down to ~4% of target, matching ALL_GOALS' one-time
  // epic-tier rate — these are repeatable every single day, so paying out a
  // much HIGHER percentage than a one-time milestone (the old 12-15%) meant a
  // player farming them daily would out-earn the game's rarest goals within
  // weeks, making the whole economy pointless.
  { id: 'ch_earn_10m',    title: 'Tycoon Grind',     description: 'Earn $10M today',             type: 'earn_cash',         target: 10_000_000,   rewardCash: 400_000,      rewardXP: 400, difficulty: 'hard'   },
  { id: 'ch_earn_100m',   title: 'Billionaire Push', description: 'Earn $100M today',            type: 'earn_cash',         target: 100_000_000,  rewardCash: 4_000_000,    rewardXP: 700, difficulty: 'hard'   },
  { id: 'ch_buy_25',      title: 'Mass Developer',   description: 'Buy 25 properties today',     type: 'buy_properties',    target: 25,           rewardCash: 150_000,      rewardXP: 350, difficulty: 'hard'   },
  { id: 'ch_ips_100k',    title: 'Money River',      description: 'Reach $100K/sec income',      type: 'reach_ips',         target: 100_000,      rewardCash: 3_000_000,    rewardXP: 500, difficulty: 'hard'   },
  { id: 'ch_contract_3',  title: 'Contract King',    description: 'Complete 3 contracts today',  type: 'complete_contract', target: 3,            rewardCash: 600_000,      rewardXP: 450, difficulty: 'hard'   },
  { id: 'ch_nw_10m',      title: 'Wealth Builder',   description: 'Reach $10M net worth',        type: 'reach_networth',    target: 10_000_000,   rewardCash: 400_000,      rewardXP: 400, difficulty: 'hard'   },
  { id: 'ch_nw_1b',       title: 'Billion Club',     description: 'Reach $1B net worth',         type: 'reach_networth',    target: 1_000_000_000,rewardCash: 40_000_000,   rewardXP: 800, difficulty: 'hard'   },
];

// Seeded pseudo-random using date string — same 3 challenges all day
function seededRand(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

export function getTodaySeed(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/**
 * `reach_ips`/`reach_networth` are absolute milestones ("have X at any
 * point"), not same-day deltas — correct for a player who hasn't hit them
 * yet, but for anyone who's already past the target it's a free challenge
 * requiring zero action that day. Filtering those out once already-exceeded
 * keeps the "absolute milestone" design intent while closing that loophole.
 */
function isEligible(c: ChallengeDef, current?: { ips: number; netWorth: number }): boolean {
  if (!current) return true;
  if (c.type === 'reach_ips')       return current.ips < c.target;
  if (c.type === 'reach_networth')  return current.netWorth < c.target;
  return true;
}

export function generateDailyChallenges(current?: { ips: number; netWorth: number }): ChallengeDef[] {
  const rand = seededRand(getTodaySeed());
  const byDifficulty = (d: ChallengeDef['difficulty']) => {
    const eligible = CHALLENGE_POOL.filter(c => c.difficulty === d && isEligible(c, current));
    // Fall back to the full bracket if every entry happens to be ineligible
    // (e.g. a player who's cleared every absolute milestone in this bracket).
    return eligible.length > 0 ? eligible : CHALLENGE_POOL.filter(c => c.difficulty === d);
  };
  const easy   = byDifficulty('easy');
  const medium = byDifficulty('medium');
  const hard   = byDifficulty('hard');
  const pick = <T>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  return [pick(easy), pick(medium), pick(hard)];
}

export function getDayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
