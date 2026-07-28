export type ItemRarity = 'common' | 'rare' | 'legendary';

export interface CrimeItem {
  id: string;
  name: string;
  emoji: string;
  rarity: ItemRarity;
  description: string;
  baseSellValue: number;
  // If set, this item can be combined with combinePair to produce combinedResult
  combinePair?: string;
  combinedResult?: string;
}

export interface CraftedItem {
  id: string;
  name: string;
  emoji: string;
  rarity: ItemRarity;
  description: string;
  baseSellValue: number;
}

export const RARITY_COLOR: Record<ItemRarity, string> = {
  common:    '#9CA3AF',
  rare:      '#60A5FA',
  legendary: '#F59E0B',
};

export const RARITY_GLOW: Record<ItemRarity, string> = {
  common:    '#9CA3AF30',
  rare:      '#60A5FA30',
  legendary: '#F59E0B30',
};

export const CRIME_ITEMS: CrimeItem[] = [
  // ── COMMON ──────────────────────────────────────────────────────────────────
  {
    id: 'wallet',
    name: 'Stolen Wallet',
    emoji: '👛',
    rarity: 'common',
    description: 'Cash, cards, IDs. Sell to a fence or drain the accounts yourself.',
    baseSellValue: 200,
  },
  {
    id: 'phone',
    name: 'Stolen Phone',
    emoji: '📱',
    rarity: 'common',
    description: 'Factory reset and sold in bulk. They all look the same anyway.',
    baseSellValue: 350,
    combinePair: 'encrypted_drive',
    combinedResult: 'blackmail_package',
  },
  {
    id: 'laptop',
    name: 'Stolen Laptop',
    emoji: '💻',
    rarity: 'common',
    description: 'Not wiped — might have something valuable on it.',
    baseSellValue: 800,
    combinePair: 'encrypted_drive',
    combinedResult: 'cyber_toolkit',
  },
  {
    id: 'car_keys',
    name: 'Car Keys',
    emoji: '🔑',
    rarity: 'common',
    description: 'Three key fobs. The chop shop pays by the model.',
    baseSellValue: 1_500,
    combinePair: 'car_keys',
    combinedResult: 'chop_shop_haul',
  },
  {
    id: 'jewelry_box',
    name: 'Jewelry Box',
    emoji: '📦',
    rarity: 'common',
    description: 'Assorted jewelry. Worth more intact than broken down.',
    baseSellValue: 2_500,
  },
  {
    id: 'wristwatch',
    name: 'Wristwatch',
    emoji: '⌚',
    rarity: 'common',
    description: 'Mid-range timepiece. A fence will take it, no questions asked.',
    baseSellValue: 1_200,
    combinePair: 'wristwatch',
    combinedResult: 'watch_collection',
  },

  // ── RARE ────────────────────────────────────────────────────────────────────
  {
    id: 'designer_watch',
    name: 'Designer Watch',
    emoji: '⌛',
    rarity: 'rare',
    description: 'A luxury timepiece worth more than some cars. Needs a specialist fence.',
    baseSellValue: 18_000,
  },
  {
    id: 'gold_chain',
    name: 'Gold Chain',
    emoji: '📿',
    rarity: 'rare',
    description: 'Solid gold. 24-karat. Heavy.',
    baseSellValue: 12_000,
    combinePair: 'gold_bars',
    combinedResult: 'gold_collection',
  },
  {
    id: 'briefcase',
    name: 'Mystery Briefcase',
    emoji: '💼',
    rarity: 'rare',
    description: 'Locked. Could be cash, could be documents, could be something you don\'t want to find.',
    baseSellValue: 35_000,
  },
  {
    id: 'safe_contents',
    name: 'Safe Contents',
    emoji: '🔓',
    rarity: 'rare',
    description: 'Bonds, cash, deeds, and a watch. A family\'s nest egg.',
    baseSellValue: 45_000,
  },
  {
    id: 'rare_painting',
    name: 'Rare Painting',
    emoji: '🖼️',
    rarity: 'rare',
    description: 'Not insured. The owner\'s dirty money is cleaner as art.',
    baseSellValue: 80_000,
    combinePair: 'masterpiece',
    combinedResult: 'private_collection',
  },
  {
    id: 'encrypted_drive',
    name: 'Encrypted Drive',
    emoji: '💾',
    rarity: 'rare',
    description: 'Someone paid to keep this secret. That someone will pay to get it back.',
    baseSellValue: 60_000,
  },
  {
    id: 'gold_bars',
    name: 'Gold Bars',
    emoji: '🥇',
    rarity: 'rare',
    description: 'Heavy, untraceable, universally accepted.',
    baseSellValue: 90_000,
  },

  // ── LEGENDARY ───────────────────────────────────────────────────────────────
  {
    id: 'diamond_ring',
    name: 'Diamond Ring',
    emoji: '💍',
    rarity: 'legendary',
    description: '7-carat flawless diamond. The kind of stone that ruins marriages and starts wars.',
    baseSellValue: 350_000,
    combinePair: 'diamond_ring',
    combinedResult: 'diamond_collection',
  },
  {
    id: 'masterpiece',
    name: 'Art Masterpiece',
    emoji: '🎨',
    rarity: 'legendary',
    description: 'Stolen from a private collection. The buyer already knows who they are.',
    baseSellValue: 1_500_000,
  },
  {
    id: 'offshore_account',
    name: 'Offshore Account Access',
    emoji: '🏝️',
    rarity: 'legendary',
    description: 'Routing numbers, passwords, and $12M in a Cayman Islands account. All yours.',
    baseSellValue: 2_500_000,
  },
  {
    id: 'black_book',
    name: 'The Black Book',
    emoji: '📓',
    rarity: 'legendary',
    description: 'Names, dates, amounts. Every politician, judge, and executive who\'s dirty. This is power.',
    baseSellValue: 5_000_000,
  },
];

// Crafted items (result of combining two items)
export const CRAFTED_ITEMS: CraftedItem[] = [
  {
    id: 'blackmail_package',
    name: 'Blackmail Package',
    emoji: '📂',
    rarity: 'rare',
    description: 'Phone data + encrypted drive = leverage over a high-profile target.',
    baseSellValue: 150_000,
  },
  {
    id: 'cyber_toolkit',
    name: 'Cyber Toolkit',
    emoji: '🛠️',
    rarity: 'rare',
    description: 'Laptop + encrypted drive = a hacking rig that improves IQ crime success by 10%.',
    baseSellValue: 120_000,
  },
  {
    id: 'chop_shop_haul',
    name: 'Chop Shop Haul',
    emoji: '🔧',
    rarity: 'rare',
    description: 'Two sets of car keys = a full vehicle delivery. The shop pays premium.',
    baseSellValue: 40_000,
  },
  {
    id: 'watch_collection',
    name: 'Watch Collection',
    emoji: '⌚',
    rarity: 'rare',
    description: 'Two wristwatches = a curated collection that fetches 3× single-watch price.',
    baseSellValue: 8_000,
  },
  {
    id: 'gold_collection',
    name: 'Gold Collection',
    emoji: '🏆',
    rarity: 'legendary',
    description: 'Gold chain + gold bars = a haul that a private buyer will pay top dollar for.',
    baseSellValue: 280_000,
  },
  {
    id: 'private_collection',
    name: 'Private Art Collection',
    emoji: '🖼️',
    rarity: 'legendary',
    description: 'Two masterworks = an instant private gallery. Offshore buyers only.',
    baseSellValue: 3_500_000,
  },
  {
    id: 'diamond_collection',
    name: 'Diamond Collection',
    emoji: '💎',
    rarity: 'legendary',
    description: 'Two diamond rings = a matched set. Worth 4× individual value to the right buyer.',
    baseSellValue: 1_800_000,
  },
];

// Consumables (buyable items for energy / stat boosts)
export interface ConsumableDef {
  id: string;
  name: string;
  emoji: string;
  description: string;
  cost: number;
  energyRestore: number;
  statBoost?: { stat: 'strength' | 'iq' | 'agility' | 'charisma'; amount: number; durationMin: number };
}

export const CONSUMABLES: ConsumableDef[] = [
  {
    id: 'coffee',
    name: 'Black Coffee',
    emoji: '☕',
    description: 'Keeps you sharp. No energy restore — patience is the only refill.',
    cost: 75_000,
    energyRestore: 0,
  },
  {
    id: 'energy_drink',
    name: 'Energy Drink',
    emoji: '🥤',
    description: 'Boosts focus. No energy restore.',
    cost: 250_000,
    energyRestore: 0,
  },
  {
    id: 'adrenaline_shot',
    name: 'Adrenaline Shot',
    emoji: '💉',
    description: '+3 to all stats for 30 min. Street price. No energy restore.',
    cost: 2_000_000,
    energyRestore: 0,
    statBoost: { stat: 'strength', amount: 3, durationMin: 30 },
  },
  {
    id: 'nootropics',
    name: 'Nootropics',
    emoji: '🧠',
    description: '+4 IQ for 1 hour. Lab-grade, black market. No energy restore.',
    cost: 1_000_000,
    energyRestore: 0,
    statBoost: { stat: 'iq', amount: 4, durationMin: 60 },
  },
  {
    id: 'pre_workout',
    name: 'Pre-Workout',
    emoji: '💪',
    description: '+4 Strength for 45 min. Military grade. No energy restore.',
    cost: 750_000,
    energyRestore: 0,
    statBoost: { stat: 'strength', amount: 4, durationMin: 45 },
  },
];

export function getAllItems(): (CrimeItem | CraftedItem)[] {
  return [...CRIME_ITEMS, ...CRAFTED_ITEMS];
}

export function getItemById(id: string): CrimeItem | CraftedItem | undefined {
  return getAllItems().find(i => i.id === id);
}
