export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  emoji: string;
  reward: number;
}

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  { id: 'first_purchase', name: 'First Steps',        description: 'Buy your first property',           emoji: '🏠', reward: 100 },
  { id: 'earn_1k',        name: 'Getting Started',    description: 'Earn $1K total',                    emoji: '💰', reward: 500 },
  { id: 'earn_100k',      name: 'Hustler',            description: 'Earn $100K total',                  emoji: '💵', reward: 5_000 },
  { id: 'earn_1m',        name: 'Millionaire',        description: 'Earn $1M total',                    emoji: '🤑', reward: 50_000 },
  { id: 'earn_1b',        name: 'Billionaire',        description: 'Earn $1B total',                    emoji: '💎', reward: 10_000_000 },
  { id: 'earn_1t',        name: 'Trillionaire',       description: 'Earn $1T total',                    emoji: '🌟', reward: 10_000_000_000 },
  { id: 'own_5',          name: 'Portfolio Builder',  description: 'Own 5 properties total',            emoji: '🏗️', reward: 1_000 },
  { id: 'own_25',         name: 'Property Mogul',     description: 'Own 25 properties total',           emoji: '🏘️', reward: 25_000 },
  { id: 'own_100',        name: 'Real Estate Empire', description: 'Own 100 properties total',          emoji: '🌆', reward: 500_000 },
  { id: 'hire_manager',   name: 'Delegator',          description: 'Hire your first manager',           emoji: '👔', reward: 2_000 },
  { id: 'upgrade_5',      name: 'Upgrade Addict',     description: 'Upgrade properties 5 times total',  emoji: '⬆️', reward: 5_000 },
  { id: 'buy_upgrade',    name: 'Investor',           description: 'Purchase a global upgrade',         emoji: '📊', reward: 10_000 },
  { id: 'prestige_1',     name: 'Fresh Start',        description: 'Prestige for the first time',       emoji: '⭐', reward: 0 },
  { id: 'space_station',  name: 'To The Stars',       description: 'Buy a Space Station',               emoji: '🛸', reward: 100_000_000 },
  { id: 'megayacht',      name: 'Nautical Tycoon',    description: 'Own a Megayacht Fleet',             emoji: '🛥️', reward: 5_000_000_000 },
  { id: 'private_island', name: 'Island Lord',        description: 'Own a Private Island',             emoji: '🏝️', reward: 50_000_000_000 },
  { id: 'oil_empire',     name: 'Black Gold Baron',   description: 'Own an Oil Empire',                emoji: '🛢️', reward: 500_000_000_000 },
  { id: 'tech_megacorp',  name: 'Singularity CEO',    description: 'Own a Tech Megacorp',              emoji: '💡', reward: 5_000_000_000_000 },
];
