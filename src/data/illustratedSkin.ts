export const EMBLEM_IDS = ['bell', 'gear', 'scroll', 'map', 'mail', 'coins', 'key', 'shield', 'swords', 'ledger', 'chest', 'anvil', 'compass', 'star', 'trophy', 'globe'] as const;
export type EmblemName = typeof EMBLEM_IDS[number];

export function emblemCell(name: EmblemName) {
  const index = EMBLEM_IDS.indexOf(name);
  return { column: index % 4, row: Math.floor(index / 4) };
}

const SCREEN_EMBLEMS: Record<string, EmblemName> = {
  Empire: 'chest', Portfolio: 'ledger', HQ: 'globe', Crime: 'key', Army: 'shield', Legal: 'scroll',
  Properties: 'ledger', Transportation: 'compass', 'Heavy Industry': 'anvil', 'Living City': 'map',
  Finance: 'coins', 'Mega-projects': 'anvil', Collectibles: 'chest', Settings: 'gear', Language: 'globe',
  Languages: 'globe', Profile: 'shield', Notifications: 'bell', World: 'map', 'World map': 'map',
  'Business Empire': 'chest', 'Empire Operations': 'ledger', 'Regional Command': 'map',
  'Your Empire': 'chest', 'Empire HQ': 'globe', 'Army Command': 'shield', 'Legal Affairs': 'scroll',
  'Offline Campaign Command': 'compass', 'Choose language': 'globe', 'World Map': 'map', 'Battle Reports': 'scroll',
};

export function screenEmblem(title: string): EmblemName | undefined { return SCREEN_EMBLEMS[title]; }

export const GLYPH_EMBLEMS: Readonly<Partial<Record<string, EmblemName>>> = {
  bell: 'bell', gear: 'gear', mail: 'mail', coins: 'coins', money: 'coins', key: 'key', shield: 'shield',
  army: 'swords', legal: 'scroll', ledger: 'ledger', contract: 'scroll', gift: 'chest', factory: 'anvil',
  star: 'star', trophy: 'trophy', globe: 'globe', portfolio: 'ledger',
};
