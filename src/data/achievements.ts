/**
 * The glyphs this catalogue is allowed to name.
 *
 * A local literal union rather than importing `GlyphName` from
 * `components/ui3d`, so the data layer keeps pointing at the theme and never at
 * a component — same shape as `AvatarGlyph` and `SubBusinessGlyph`.
 */
export type AchievementGlyph =
  | 'property' | 'coins' | 'money' | 'briefcase' | 'crown' | 'star'
  | 'home' | 'store' | 'empire' | 'user' | 'upgrade' | 'trending'
  | 'sparkle' | 'rocket' | 'gem' | 'globe' | 'factory' | 'terminal';

/**
 * ⚠️ `glyph`, not `emoji` — see the note on `GoalDef` for the
 * `createImageGameIcon` defect that removed the old field.
 *
 * These are per-ITEM marks rather than per-category, the exception the hero
 * roster documents: the achievements tab is a GRID, so eighteen cells are read
 * side by side and a shared category mark would draw the same picture eighteen
 * times. **No two may share a glyph.** The four ultra-tier trophies deliberately
 * reuse `TIER_GLYPH`'s marks for the properties they are about, so the badge and
 * the thing it commemorates wear the same shape.
 */
export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  glyph: AchievementGlyph;
  reward: number;
}

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  { id: 'first_purchase', name: 'First Steps',        description: 'Buy your first property',           glyph: 'property', reward: 100 },
  { id: 'earn_1k',        name: 'Getting Started',    description: 'Earn $1K total',                    glyph: 'coins', reward: 500 },
  { id: 'earn_100k',      name: 'Hustler',            description: 'Earn $100K total',                  glyph: 'money', reward: 5_000 },
  { id: 'earn_1m',        name: 'Millionaire',        description: 'Earn $1M total',                    glyph: 'briefcase', reward: 50_000 },
  { id: 'earn_1b',        name: 'Billionaire',        description: 'Earn $1B total',                    glyph: 'crown', reward: 10_000_000 },
  { id: 'earn_1t',        name: 'Trillionaire',       description: 'Earn $1T total',                    glyph: 'star', reward: 10_000_000_000 },
  { id: 'own_5',          name: 'Portfolio Builder',  description: 'Own 5 properties total',            glyph: 'home', reward: 1_000 },
  { id: 'own_25',         name: 'Property Mogul',     description: 'Own 25 properties total',           glyph: 'store', reward: 25_000 },
  { id: 'own_100',        name: 'Real Estate Empire', description: 'Own 100 properties total',          glyph: 'empire', reward: 500_000 },
  { id: 'hire_manager',   name: 'Delegator',          description: 'Hire your first manager',           glyph: 'user', reward: 2_000 },
  { id: 'upgrade_5',      name: 'Upgrade Addict',     description: 'Upgrade properties 5 times total',  glyph: 'upgrade', reward: 5_000 },
  { id: 'buy_upgrade',    name: 'Investor',           description: 'Purchase a global upgrade',         glyph: 'trending', reward: 10_000 },
  { id: 'prestige_1',     name: 'Fresh Start',        description: 'Prestige for the first time',       glyph: 'sparkle', reward: 0 },
  { id: 'space_station',  name: 'To The Stars',       description: 'Buy a Space Station',               glyph: 'rocket', reward: 100_000_000 },
  { id: 'megayacht',      name: 'Nautical Tycoon',    description: 'Own a Megayacht Fleet',             glyph: 'gem', reward: 5_000_000_000 },
  { id: 'private_island', name: 'Island Lord',        description: 'Own a Private Island',             glyph: 'globe', reward: 50_000_000_000 },
  { id: 'oil_empire',     name: 'Black Gold Baron',   description: 'Own an Oil Empire',                glyph: 'factory', reward: 500_000_000_000 },
  { id: 'tech_megacorp',  name: 'Singularity CEO',    description: 'Own a Tech Megacorp',              glyph: 'terminal', reward: 5_000_000_000_000 },
];
