export interface RivalDef {
  id: string;
  name: string;
  emoji: string;
  title: string;
  startNW: number;
  growthPerHour: number;  // linear NW added per real-time hour
  color: string;
  backstory: string;
}

export const RIVAL_CATALOG: RivalDef[] = [
  {
    id: 'penny',  name: 'Penny Walsh',    emoji: '📊', title: 'Day Trader',
    startNW: 500,          growthPerHour: 300,
    color: '#00D4AA',
    backstory: 'Started with nothing but a laptop and lucky penny stocks.',
  },
  {
    id: 'victor', name: 'Victor Mallory', emoji: '🏬', title: 'Mall King',
    startNW: 2_000,        growthPerHour: 2_000,
    color: '#6C63FF',
    backstory: 'Built a retail empire from a single kiosk in Eastwood Mall.',
  },
  {
    id: 'diana',  name: 'Diana Crown',    emoji: '💎', title: 'Luxury Mogul',
    startNW: 10_000,       growthPerHour: 15_000,
    color: '#FF4DB8',
    backstory: 'Inherited a jewelry store. Turned it into a global luxury empire.',
  },
  {
    id: 'kai',    name: 'Kai Digital',    emoji: '💻', title: 'Tech Unicorn',
    startNW: 1_000,        growthPerHour: 80_000,
    color: '#38BDF8',
    backstory: 'College dropout who built a platform with 200M users.',
  },
  {
    id: 'omar',   name: 'Omar Al-Rashid', emoji: '🛢️', title: 'Energy Baron',
    startNW: 50_000,       growthPerHour: 400_000,
    color: '#FBBF24',
    backstory: 'Controls oil fields across three continents and a fleet of tankers.',
  },
  {
    id: 'sofia',  name: 'Sofia Krebs',    emoji: '🏦', title: 'Banking Queen',
    startNW: 500_000,      growthPerHour: 4_000_000,
    color: '#34D399',
    backstory: 'Built the largest private bank from a currency exchange booth.',
  },
  {
    id: 'rex',    name: 'Rex Ironwood',   emoji: '🏭', title: 'Industrial Giant',
    startNW: 5_000_000,    growthPerHour: 50_000_000,
    color: '#FF6B35',
    backstory: 'Manufacturing empire spanning 40 countries. Ruthless and efficient.',
  },
];

/**
 * Rival net worth anchored to the player's totalEarned rather than wall-clock time.
 * Each rival occupies a fixed percentile of the player's progress so they stay
 * competitive across prestige resets and varied play speeds.
 *
 * rivalIndex 0 = just behind player, last = well ahead.
 * The spread array represents the multiplier on player totalEarned for that rival.
 */
const RIVAL_SPREAD = [0.55, 0.75, 0.90, 1.10, 1.30, 1.60, 2.20];

export function getRivalNW(rival: RivalDef, _gameStartTime: number, playerTotalEarned?: number): number {
  // Fallback: if no player data yet (leaderboard context), use old time-based estimate
  if (playerTotalEarned === undefined || playerTotalEarned <= 0) {
    const rivalIndex = RIVAL_CATALOG.indexOf(rival);
    const spread = RIVAL_SPREAD[Math.min(rivalIndex, RIVAL_SPREAD.length - 1)];
    return rival.startNW * spread;
  }

  const rivalIndex = RIVAL_CATALOG.indexOf(rival);
  const spread     = RIVAL_SPREAD[Math.min(rivalIndex, RIVAL_SPREAD.length - 1)];

  // Base NW is a fraction of player's total earned, bounded by rival's startNW floor
  const nw = Math.max(rival.startNW, playerTotalEarned * spread);
  return nw;
}
