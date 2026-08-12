export interface OwnedSubBusiness {
  id: string;
  level: number;
  nextUpgradeCost: number;
}

export interface SubBusinessDef {
  id: string;
  propertyId: string;
  name: string;
  emoji: string;
  description: string;
  cost: number;
  baseIncome: number;
  upgradeCost: number;
  color: string;
  maxLevel: number;
}

export const SUB_BUSINESS_CATALOG: SubBusinessDef[] = [
  // ── Apartment ──────────────────────────────────────────────────────────────
  { id: 'apt_laundry',  propertyId: 'apartment', name: 'Laundry Room',      emoji: '🧺', description: 'Coin-operated washers & dryers',      cost: 500,           baseIncome: 0.5,        upgradeCost: 7_500,           color: '#66BB6A', maxLevel: 5 },
  { id: 'apt_parking',  propertyId: 'apartment', name: 'Parking Lot',       emoji: '🚗', description: 'Monthly parking subscriptions',        cost: 800,           baseIncome: 0.8,        upgradeCost: 12_000,          color: '#78909C', maxLevel: 5 },
  { id: 'apt_gym',      propertyId: 'apartment', name: 'Fitness Center',    emoji: '🏋️', description: 'Resident gym & wellness membership',   cost: 1_200,         baseIncome: 1.2,        upgradeCost: 18_000,          color: '#EF5350', maxLevel: 5 },
  { id: 'apt_store',    propertyId: 'apartment', name: 'Corner Store',      emoji: '🏪', description: 'Essential goods for residents',        cost: 1_500,         baseIncome: 1.5,        upgradeCost: 22_500,          color: '#FFA726', maxLevel: 5 },
  { id: 'apt_garden',   propertyId: 'apartment', name: 'Rooftop Garden',    emoji: '🌿', description: 'Organic produce subscription box',     cost: 2_000,         baseIncome: 2.0,        upgradeCost: 30_000,          color: '#26A69A', maxLevel: 5 },

  // ── Office ─────────────────────────────────────────────────────────────────
  { id: 'off_coffee',   propertyId: 'office', name: 'Coffee Shop',       emoji: '☕', description: 'Daily caffeine for 500 office workers', cost: 8_000,         baseIncome: 8,          upgradeCost: 120_000,         color: '#8D6E63', maxLevel: 5 },
  { id: 'off_it',       propertyId: 'office', name: 'IT Services',       emoji: '💻', description: 'Managed IT support & cloud contracts',  cost: 12_000,        baseIncome: 14,         upgradeCost: 180_000,         color: '#42A5F5', maxLevel: 5 },
  { id: 'off_conf',     propertyId: 'office', name: 'Conference Center', emoji: '🎤', description: 'Premium meeting & event room rentals',  cost: 18_000,        baseIncome: 20,         upgradeCost: 270_000,         color: '#AB47BC', maxLevel: 5 },
  { id: 'off_security', propertyId: 'office', name: 'Security Firm',     emoji: '🔒', description: 'Corporate security & access control',   cost: 10_000,        baseIncome: 10,         upgradeCost: 150_000,         color: '#EF5350', maxLevel: 5 },
  { id: 'off_dining',   propertyId: 'office', name: 'Sky Restaurant',    emoji: '🍽️', description: 'Rooftop fine dining experience',        cost: 25_000,        baseIncome: 30,         upgradeCost: 375_000,         color: '#FF7043', maxLevel: 5 },

  // ── Mall ───────────────────────────────────────────────────────────────────
  { id: 'mall_food',    propertyId: 'mall', name: 'Food Court',        emoji: '🍔', description: '20 restaurant chains under one roof',   cost: 80_000,        baseIncome: 100,        upgradeCost: 1_200_000,       color: '#FF8F00', maxLevel: 5 },
  { id: 'mall_cinema',  propertyId: 'mall', name: 'Multiplex Cinema',  emoji: '🎬', description: '12-screen IMAX movie theater complex',  cost: 120_000,       baseIncome: 150,        upgradeCost: 1_800_000,       color: '#E53935', maxLevel: 5 },
  { id: 'mall_arcade',  propertyId: 'mall', name: 'VR Arcade Zone',    emoji: '🎮', description: 'Latest VR & gaming experiences',        cost: 65_000,        baseIncome: 80,         upgradeCost: 975_000,         color: '#8E24AA', maxLevel: 5 },
  { id: 'mall_tech',    propertyId: 'mall', name: 'Tech Superstore',   emoji: '📱', description: 'Electronics & gadgets megastore',       cost: 160_000,       baseIncome: 200,        upgradeCost: 2_400_000,       color: '#1565C0', maxLevel: 5 },
  { id: 'mall_fashion', propertyId: 'mall', name: 'Fashion Avenue',    emoji: '👗', description: 'Luxury brand fashion outlet boulevard', cost: 95_000,        baseIncome: 120,        upgradeCost: 1_425_000,       color: '#AD1457', maxLevel: 5 },

  // ── Skyscraper ─────────────────────────────────────────────────────────────
  { id: 'sky_penthouse',propertyId: 'skyscraper', name: 'Penthouse Suites',  emoji: '🛋️', description: 'Ultra-luxury top-floor residences',    cost: 1_200_000,     baseIncome: 1_500,      upgradeCost: 18_000_000,      color: '#FFD700', maxLevel: 5 },
  { id: 'sky_bar',      propertyId: 'skyscraper', name: 'Cloud Lounge',      emoji: '🍹', description: 'Sky-high cocktail bar & nightclub',    cost: 1_600_000,     baseIncome: 2_000,      upgradeCost: 24_000_000,      color: '#7B1FA2', maxLevel: 5 },
  { id: 'sky_heli',     propertyId: 'skyscraper', name: 'Helipad VIP',       emoji: '🚁', description: 'VIP helicopter taxi & charter hub',    cost: 2_000_000,     baseIncome: 2_500,      upgradeCost: 30_000_000,      color: '#1976D2', maxLevel: 5 },
  { id: 'sky_obs',      propertyId: 'skyscraper', name: 'Observatory Deck',  emoji: '🔭', description: 'Premium 360° tourist attraction',      cost: 1_400_000,     baseIncome: 1_800,      upgradeCost: 21_000_000,      color: '#0097A7', maxLevel: 5 },
  { id: 'sky_exec',     propertyId: 'skyscraper', name: 'Executive Dining',  emoji: '🥂', description: 'Michelin-star 3-floor restaurant',     cost: 2_400_000,     baseIncome: 3_000,      upgradeCost: 36_000_000,      color: '#E65100', maxLevel: 5 },

  // ── Luxury Hotel ───────────────────────────────────────────────────────────
  { id: 'hot_spa',      propertyId: 'hotel', name: 'World-Class Spa',   emoji: '💆', description: 'Award-winning wellness & beauty retreat', cost: 12_000_000,    baseIncome: 15_000,     upgradeCost: 180_000_000,     color: '#00897B', maxLevel: 5 },
  { id: 'hot_chef',     propertyId: 'hotel', name: 'Celebrity Kitchen', emoji: '👨‍🍳', description: 'Michelin 3-star dining experience',       cost: 16_000_000,    baseIncome: 20_000,     upgradeCost: 240_000_000,     color: '#F4511E', maxLevel: 5 },
  { id: 'hot_pool',     propertyId: 'hotel', name: 'Infinity Pool Club',emoji: '🏊', description: 'Rooftop pool, cabanas & beach club',      cost: 14_000_000,    baseIncome: 18_000,     upgradeCost: 210_000_000,     color: '#1E88E5', maxLevel: 5 },
  { id: 'hot_lounge',   propertyId: 'hotel', name: 'Business Lounge',   emoji: '💼', description: 'Corporate event & boardroom complex',     cost: 18_000_000,    baseIncome: 22_000,     upgradeCost: 270_000_000,     color: '#5E35B1', maxLevel: 5 },
  { id: 'hot_casino',   propertyId: 'hotel', name: 'Casino Floor',      emoji: '🎲', description: 'In-hotel gaming & entertainment floor',  cost: 22_000_000,    baseIncome: 28_000,     upgradeCost: 330_000_000,     color: '#C62828', maxLevel: 5 },

  // ── Casino ─────────────────────────────────────────────────────────────────
  { id: 'cas_poker',    propertyId: 'casino', name: 'Poker Room',        emoji: '♠️', description: 'High-stakes Texas Hold\'em tournament tables', cost: 160_000_000,   baseIncome: 200_000,    upgradeCost: 2_400_000_000,   color: '#1B5E20', maxLevel: 5 },
  { id: 'cas_slots',    propertyId: 'casino', name: 'Slot Hall',         emoji: '🎰', description: '1000 jackpot-ready slot machines',         cost: 120_000_000,   baseIncome: 150_000,    upgradeCost: 1_800_000_000,   color: '#E65100', maxLevel: 5 },
  { id: 'cas_vip',      propertyId: 'casino', name: 'VIP High-Roller',   emoji: '🍾', description: 'Exclusive ultra-high-roller lounge',       cost: 240_000_000,   baseIncome: 300_000,    upgradeCost: 3_600_000_000,   color: '#880E4F', maxLevel: 5 },
  { id: 'cas_sports',   propertyId: 'casino', name: 'Sports Betting Hub',emoji: '🏆', description: 'Live global sports wagering facility',      cost: 200_000_000,   baseIncome: 250_000,    upgradeCost: 3_000_000_000,   color: '#1A237E', maxLevel: 5 },
  { id: 'cas_theater',  propertyId: 'casino', name: 'Showroom Theater',  emoji: '🎭', description: 'World-famous entertainment venue',          cost: 180_000_000,   baseIncome: 220_000,    upgradeCost: 2_700_000_000,   color: '#4A148C', maxLevel: 5 },

  // ── Airport ────────────────────────────────────────────────────────────────
  { id: 'air_dutyfree', propertyId: 'airport', name: 'Duty-Free Mall',   emoji: '🛍️', description: 'Tax-free luxury shopping complex',          cost: 1_600_000_000, baseIncome: 2_000_000,  upgradeCost: 24_000_000_000,  color: '#FF6F00', maxLevel: 5 },
  { id: 'air_lounge',   propertyId: 'airport', name: 'Elite Lounge',     emoji: '🛋️', description: 'Premium 5-star passenger lounge',           cost: 2_400_000_000, baseIncome: 3_000_000,  upgradeCost: 36_000_000_000,  color: '#6A1B9A', maxLevel: 5 },
  { id: 'air_fuel',     propertyId: 'airport', name: 'Fuel Operations',  emoji: '⛽', description: 'Commercial jet aircraft refueling',         cost: 2_000_000_000, baseIncome: 2_500_000,  upgradeCost: 30_000_000_000,  color: '#0D47A1', maxLevel: 5 },
  { id: 'air_cargo',    propertyId: 'airport', name: 'Cargo Terminal',   emoji: '📦', description: 'Global logistics & air freight hub',        cost: 3_200_000_000, baseIncome: 4_000_000,  upgradeCost: 48_000_000_000,  color: '#827717', maxLevel: 5 },
  { id: 'air_hotel',    propertyId: 'airport', name: 'Transit Hotel',    emoji: '🏨', description: 'Premium overnight traveler stays',           cost: 1_200_000_000, baseIncome: 1_500_000,  upgradeCost: 18_000_000_000,  color: '#1B5E20', maxLevel: 5 },

  // ── Space Station ──────────────────────────────────────────────────────────
  { id: 'spc_lab',      propertyId: 'space_station', name: 'Zero-G Research Lab', emoji: '🔬', description: 'Cutting-edge zero-gravity science',        cost: 24_000_000_000, baseIncome: 30_000_000, upgradeCost: 360_000_000_000, color: '#00BFA5', maxLevel: 5 },
  { id: 'spc_tourism',  propertyId: 'space_station', name: 'Space Tourism',       emoji: '🌌', description: '$10M per tourist orbital experience',       cost: 32_000_000_000, baseIncome: 40_000_000, upgradeCost: 480_000_000_000, color: '#1A237E', maxLevel: 5 },
  { id: 'spc_mining',   propertyId: 'space_station', name: 'Asteroid Mining',     emoji: '⛏️', description: 'Rare mineral extraction from asteroids',    cost: 40_000_000_000, baseIncome: 50_000_000, upgradeCost: 600_000_000_000, color: '#BF360C', maxLevel: 5 },
  { id: 'spc_solar',    propertyId: 'space_station', name: 'Orbital Solar Farm',  emoji: '☀️', description: 'Space-based solar energy transmission',     cost: 28_000_000_000, baseIncome: 35_000_000, upgradeCost: 420_000_000_000, color: '#F9A825', maxLevel: 5 },
  { id: 'spc_comms',    propertyId: 'space_station', name: 'Satellite Network',   emoji: '📡', description: 'Global communications monopoly',            cost: 36_000_000_000, baseIncome: 45_000_000, upgradeCost: 540_000_000_000, color: '#4527A0', maxLevel: 5 },
];

export function getSubsForProperty(propertyId: string): SubBusinessDef[] {
  return SUB_BUSINESS_CATALOG.filter(s => s.propertyId === propertyId);
}

export function getSubBusinessStars(ownedCount: number): string {
  if (ownedCount === 0) return '☆☆☆☆☆';
  if (ownedCount === 1) return '⭐☆☆☆☆';
  if (ownedCount === 2) return '⭐⭐☆☆☆';
  if (ownedCount === 3) return '⭐⭐⭐☆☆';
  if (ownedCount === 4) return '⭐⭐⭐⭐☆';
  return '⭐⭐⭐⭐⭐';
}
