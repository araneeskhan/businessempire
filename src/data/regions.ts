export interface RegionDef {
  id: string;
  name: string;
  flag: string;
  description: string;
  unlockCost: number;
  incomeMult: number; // additive bonus, e.g. 0.20 = +20% to global income
  color: string;
  perks: string;
}

export const REGION_CATALOG: RegionDef[] = [
  {
    id: 'north_america',
    name: 'North America',
    flag: '🌎',
    description: "World's largest consumer market. Tech, finance, and real estate dominate.",
    unlockCost: 50_000_000,
    incomeMult: 0.15,
    color: '#3B82F6',
    perks: '+15% global income',
  },
  {
    id: 'europe',
    name: 'European Union',
    flag: '🇪🇺',
    description: 'Stable regulations and high purchasing power across 27 nations.',
    unlockCost: 200_000_000,
    incomeMult: 0.20,
    color: '#6366F1',
    perks: '+20% global income',
  },
  {
    id: 'east_asia',
    name: 'East Asia',
    flag: '🏯',
    description: 'Manufacturing powerhouse with the largest urban consumer base on Earth.',
    unlockCost: 500_000_000,
    incomeMult: 0.25,
    color: '#EF4444',
    perks: '+25% global income',
  },
  {
    id: 'middle_east',
    name: 'Middle East',
    flag: '🕌',
    description: 'Sovereign wealth funds and luxury demand fuelled by oil wealth.',
    unlockCost: 2_000_000_000,
    incomeMult: 0.32,
    color: '#F59E0B',
    perks: '+32% global income',
  },
  {
    id: 'southeast_asia',
    name: 'Southeast Asia',
    flag: '🌴',
    description: "Fastest-growing emerging economies. The world's next boom region.",
    unlockCost: 5_000_000_000,
    incomeMult: 0.40,
    color: '#10B981',
    perks: '+40% global income',
  },
  {
    id: 'south_america',
    name: 'South America',
    flag: '🌿',
    description: 'Rich natural resources and an expanding tech-savvy middle class.',
    unlockCost: 15_000_000_000,
    incomeMult: 0.50,
    color: '#84CC16',
    perks: '+50% global income',
  },
  {
    id: 'africa',
    name: 'Africa',
    flag: '🌍',
    description: "The final frontier. Youngest population, highest growth trajectory.",
    unlockCost: 50_000_000_000,
    incomeMult: 0.65,
    color: '#F97316',
    perks: '+65% global income',
  },
  {
    id: 'polar_hub',
    name: 'Polar Research Hub',
    flag: '🧊',
    description: 'Secret high-yield R&D facilities in international territory. Maximum output.',
    unlockCost: 200_000_000_000,
    incomeMult: 0.85,
    color: '#A5F3FC',
    perks: '+85% global income',
  },
];
