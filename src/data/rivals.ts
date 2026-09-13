/**
 * The glyphs this catalogue is allowed to name — a local literal union rather
 * than importing `GlyphName`, so the data layer never points at a component.
 */
export type RivalGlyph =
  | 'trending' | 'store' | 'gem' | 'terminal' | 'bolt' | 'money' | 'factory';

/**
 * ⚠️ `glyph`, not `emoji` — see the note on `GoalDef` for the
 * `createImageGameIcon` defect that removed the old field.
 *
 * The mark is the rival's INDUSTRY, which is what `title` already names ("Mall
 * King", "Energy Baron") — seven named people read down one ranked column, so no
 * two may share a glyph. Cloud leaderboard rows are real players with no
 * industry, and get a plain `user` mark instead.
 */
export type RivalPersonality = 'aggressive' | 'cautious' | 'opportunist' | 'balanced';

export interface RivalDef {
  id: string;
  name: string;
  glyph: RivalGlyph;
  title: string;
  startNW: number;
  growthPerHour: number;  // linear NW added per real-time hour
  color: string;
  backstory: string;
  personality: RivalPersonality;
}

export const RIVAL_CATALOG: RivalDef[] = [
  {
    id: 'penny',  name: 'Penny Walsh',    glyph: 'trending', title: 'Day Trader',
    startNW: 500,          growthPerHour: 300,
    color: '#00D4AA',
    backstory: 'Started with nothing but a laptop and lucky penny stocks.',
    personality: 'opportunist',
  },
  {
    id: 'victor', name: 'Victor Mallory', glyph: 'store', title: 'Mall King',
    startNW: 2_000,        growthPerHour: 2_000,
    color: '#6C63FF',
    backstory: 'Built a retail empire from a single kiosk in Eastwood Mall.',
    personality: 'balanced',
  },
  {
    id: 'diana',  name: 'Diana Crown',    glyph: 'gem', title: 'Luxury Mogul',
    startNW: 10_000,       growthPerHour: 15_000,
    color: '#FF4DB8',
    backstory: 'Inherited a jewelry store. Turned it into a global luxury empire.',
    personality: 'cautious',
  },
  {
    id: 'kai',    name: 'Kai Digital',    glyph: 'terminal', title: 'Tech Unicorn',
    startNW: 1_000,        growthPerHour: 80_000,
    color: '#38BDF8',
    backstory: 'College dropout who built a platform with 200M users.',
    personality: 'opportunist',
  },
  {
    id: 'omar',   name: 'Omar Al-Rashid', glyph: 'bolt', title: 'Energy Baron',
    startNW: 50_000,       growthPerHour: 400_000,
    color: '#FBBF24',
    backstory: 'Controls oil fields across three continents and a fleet of tankers.',
    personality: 'aggressive',
  },
  {
    id: 'sofia',  name: 'Sofia Krebs',    glyph: 'money', title: 'Banking Queen',
    startNW: 500_000,      growthPerHour: 4_000_000,
    color: '#34D399',
    backstory: 'Built the largest private bank from a currency exchange booth.',
    personality: 'cautious',
  },
  {
    id: 'rex',    name: 'Rex Ironwood',   glyph: 'factory', title: 'Industrial Giant',
    startNW: 5_000_000,    growthPerHour: 50_000_000,
    color: '#FF6B35',
    backstory: 'Manufacturing empire spanning 40 countries. Ruthless and efficient.',
    personality: 'aggressive',
  },
];

/**
 * Rivals grow independently on their own real-time clock (startNW +
 * growthPerHour × hours-since-anchor) — a genuine race the player can close
 * or lose, using each rival's own tier-appropriate pace.
 *
 * This used to instead peg every rival to a fixed multiplier of the player's
 * OWN total earned. That's structurally unbeatable for any rival with a
 * multiplier > 1 (they're always exactly that much ahead of you, by
 * definition, forever) and trivial for any rival < 1 (permanently overtaken
 * within minutes) — the UI's "Overtake Rex in 4.2h" countdown was counting
 * down to something mathematically impossible.
 *
 * `anchorTime` should be the player's `lastPrestigeAt` (falling back to
 * `gameStartTime` before their first prestige) so the race resets fairly
 * each run instead of stacking the rival's entire account-lifetime growth
 * against a player who just wiped their properties.
 */
export function getRivalNW(rival: RivalDef, anchorTime: number, _playerTotalEarned?: number): number {
  const hoursSinceAnchor = Math.max(0, (Date.now() - anchorTime) / 3_600_000);
  return rival.startNW + rival.growthPerHour * hoursSinceAnchor;
}
