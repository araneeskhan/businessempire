export interface OwnedSubBusiness {
  id: string;
  level: number;
  nextUpgradeCost: number;
}

/** The unmodified per-second yield shared by live and offline simulation. */
export function getSubBusinessBaseGrossPerSecond(
  def: SubBusinessDef,
  level: number,
  parentCount: number,
  parentTier?: PropertyTier,
): number {
  const milestoneCap = parentTier && PREMIUM_HIGH_TIERS.has(parentTier) ? 4 : Infinity;
  return def.baseIncome * Math.pow(1.04, Math.max(0, level - 1))
    * Math.max(1, parentCount)
    * Math.min(getMilestoneMultiplier(Math.max(1, parentCount)), milestoneCap);
}

/**
 * The glyphs this catalogue is allowed to name.
 *
 * A local literal union rather than importing `GlyphName` from
 * `components/ui3d`, so the data layer keeps pointing at the theme and never at
 * a component — same shape as `AvatarGlyph`, `CommandGlyph` and `LedgerGlyph`.
 */
export type SubBusinessGlyph =
  | 'gear' | 'wheel' | 'dumbbell' | 'store' | 'globe'
  | 'terminal' | 'speech' | 'shield' | 'star'
  | 'eye' | 'dice' | 'fedora' | 'home' | 'sparkle' | 'plane'
  | 'crown' | 'briefcase' | 'coins' | 'trophy'
  | 'bolt' | 'truck' | 'research' | 'rocket' | 'gem';

/**
 * ⚠️ `glyph`, not `emoji`. The old field was drawn through `EmojiIcon`, which
 * resolves an emoji to a `theme/icons` key — mostly `createImageGameIcon`
 * BITMAPS, which fit their source at 2.4× the requested size inside an unclipped
 * box and ignore the `color` prop. A 22px request painted a 53px picture out of a
 * 44px `Slot3D`, in the PNG's own palette, and half the emoji here
 * (♠️ 🥂 🛋️ ⛏️ 🌌) had no mapping at all so they fell through to a single generic
 * `store` fallback — five identical marks in one five-row column.
 *
 * These are per-ITEM marks rather than per-category, which is the exception the
 * hero roster documents: a property sheet shows exactly five of them stacked in
 * one column and the choice between them is the whole interaction, so a shared
 * category mark would make all five identical. **No two sub-businesses of the
 * same `propertyId` may share a glyph** — that is the only constraint, since two
 * different properties are never on screen together.
 */
export interface SubBusinessDef {
  id: string;
  propertyId: string;
  name: string;
  glyph: SubBusinessGlyph;
  description: string;
  cost: number;
  baseIncome: number;
  upgradeCost: number;
  color: string;
  maxLevel: number;
}

export const SUB_BUSINESS_CATALOG: SubBusinessDef[] = [
  // ── Apartment ──────────────────────────────────────────────────────────────
  { id: 'apt_laundry',  propertyId: 'apartment', name: 'Laundry Room',      glyph: 'gear', description: 'Coin-operated washers & dryers',      cost: 500,           baseIncome: 0.5,        upgradeCost: 7_500,           color: '#66BB6A', maxLevel: 5 },
  { id: 'apt_parking',  propertyId: 'apartment', name: 'Parking Lot',       glyph: 'wheel', description: 'Monthly parking subscriptions',        cost: 800,           baseIncome: 0.8,        upgradeCost: 12_000,          color: '#78909C', maxLevel: 5 },
  { id: 'apt_gym',      propertyId: 'apartment', name: 'Fitness Center',    glyph: 'dumbbell', description: 'Resident gym & wellness membership',   cost: 1_200,         baseIncome: 1.2,        upgradeCost: 18_000,          color: '#EF5350', maxLevel: 5 },
  { id: 'apt_store',    propertyId: 'apartment', name: 'Corner Store',      glyph: 'store', description: 'Essential goods for residents',        cost: 1_500,         baseIncome: 1.5,        upgradeCost: 22_500,          color: '#FFA726', maxLevel: 5 },
  { id: 'apt_garden',   propertyId: 'apartment', name: 'Rooftop Garden',    glyph: 'globe', description: 'Organic produce subscription box',     cost: 2_000,         baseIncome: 2.0,        upgradeCost: 30_000,          color: '#26A69A', maxLevel: 5 },

  // ── Office ─────────────────────────────────────────────────────────────────
  { id: 'off_coffee',   propertyId: 'office', name: 'Coffee Shop',       glyph: 'store', description: 'Daily caffeine for 500 office workers', cost: 8_000,         baseIncome: 8,          upgradeCost: 120_000,         color: '#8D6E63', maxLevel: 5 },
  { id: 'off_it',       propertyId: 'office', name: 'IT Services',       glyph: 'terminal', description: 'Managed IT support & cloud contracts',  cost: 12_000,        baseIncome: 14,         upgradeCost: 180_000,         color: '#42A5F5', maxLevel: 5 },
  { id: 'off_conf',     propertyId: 'office', name: 'Conference Center', glyph: 'speech', description: 'Premium meeting & event room rentals',  cost: 18_000,        baseIncome: 20,         upgradeCost: 270_000,         color: '#AB47BC', maxLevel: 5 },
  { id: 'off_security', propertyId: 'office', name: 'Security Firm',     glyph: 'shield', description: 'Corporate security & access control',   cost: 10_000,        baseIncome: 10,         upgradeCost: 150_000,         color: '#EF5350', maxLevel: 5 },
  { id: 'off_dining',   propertyId: 'office', name: 'Sky Restaurant',    glyph: 'star', description: 'Rooftop fine dining experience',        cost: 25_000,        baseIncome: 30,         upgradeCost: 375_000,         color: '#FF7043', maxLevel: 5 },

  // ── Mall ───────────────────────────────────────────────────────────────────
  { id: 'mall_food',    propertyId: 'mall', name: 'Food Court',        glyph: 'store', description: '20 restaurant chains under one roof',   cost: 80_000,        baseIncome: 100,        upgradeCost: 1_200_000,       color: '#FF8F00', maxLevel: 5 },
  { id: 'mall_cinema',  propertyId: 'mall', name: 'Multiplex Cinema',  glyph: 'eye', description: '12-screen IMAX movie theater complex',  cost: 120_000,       baseIncome: 150,        upgradeCost: 1_800_000,       color: '#E53935', maxLevel: 5 },
  { id: 'mall_arcade',  propertyId: 'mall', name: 'VR Arcade Zone',    glyph: 'dice', description: 'Latest VR & gaming experiences',        cost: 65_000,        baseIncome: 80,         upgradeCost: 975_000,         color: '#8E24AA', maxLevel: 5 },
  { id: 'mall_tech',    propertyId: 'mall', name: 'Tech Superstore',   glyph: 'terminal', description: 'Electronics & gadgets megastore',       cost: 160_000,       baseIncome: 200,        upgradeCost: 2_400_000,       color: '#1565C0', maxLevel: 5 },
  { id: 'mall_fashion', propertyId: 'mall', name: 'Fashion Avenue',    glyph: 'fedora', description: 'Luxury brand fashion outlet boulevard', cost: 95_000,        baseIncome: 120,        upgradeCost: 1_425_000,       color: '#AD1457', maxLevel: 5 },

  // ── Skyscraper ─────────────────────────────────────────────────────────────
  { id: 'sky_penthouse',propertyId: 'skyscraper', name: 'Penthouse Suites',  glyph: 'home', description: 'Ultra-luxury top-floor residences',    cost: 1_200_000,     baseIncome: 1_500,      upgradeCost: 18_000_000,      color: '#FFD700', maxLevel: 5 },
  { id: 'sky_bar',      propertyId: 'skyscraper', name: 'Cloud Lounge',      glyph: 'sparkle', description: 'Sky-high cocktail bar & nightclub',    cost: 1_600_000,     baseIncome: 2_000,      upgradeCost: 24_000_000,      color: '#7B1FA2', maxLevel: 5 },
  { id: 'sky_heli',     propertyId: 'skyscraper', name: 'Helipad VIP',       glyph: 'plane', description: 'VIP helicopter taxi & charter hub',    cost: 2_000_000,     baseIncome: 2_500,      upgradeCost: 30_000_000,      color: '#1976D2', maxLevel: 5 },
  { id: 'sky_obs',      propertyId: 'skyscraper', name: 'Observatory Deck',  glyph: 'eye', description: 'Premium 360° tourist attraction',      cost: 1_400_000,     baseIncome: 1_800,      upgradeCost: 21_000_000,      color: '#0097A7', maxLevel: 5 },
  { id: 'sky_exec',     propertyId: 'skyscraper', name: 'Executive Dining',  glyph: 'star', description: 'Michelin-star 3-floor restaurant',     cost: 2_400_000,     baseIncome: 3_000,      upgradeCost: 36_000_000,      color: '#E65100', maxLevel: 5 },

  // ── Luxury Hotel ───────────────────────────────────────────────────────────
  { id: 'hot_spa',      propertyId: 'hotel', name: 'World-Class Spa',   glyph: 'sparkle', description: 'Award-winning wellness & beauty retreat', cost: 12_000_000,    baseIncome: 15_000,     upgradeCost: 180_000_000,     color: '#00897B', maxLevel: 5 },
  { id: 'hot_chef',     propertyId: 'hotel', name: 'Celebrity Kitchen', glyph: 'star', description: 'Michelin 3-star dining experience',       cost: 16_000_000,    baseIncome: 20_000,     upgradeCost: 240_000_000,     color: '#F4511E', maxLevel: 5 },
  { id: 'hot_pool',     propertyId: 'hotel', name: 'Infinity Pool Club',glyph: 'crown', description: 'Rooftop pool, cabanas & beach club',      cost: 14_000_000,    baseIncome: 18_000,     upgradeCost: 210_000_000,     color: '#1E88E5', maxLevel: 5 },
  { id: 'hot_lounge',   propertyId: 'hotel', name: 'Business Lounge',   glyph: 'briefcase', description: 'Corporate event & boardroom complex',     cost: 18_000_000,    baseIncome: 22_000,     upgradeCost: 270_000_000,     color: '#5E35B1', maxLevel: 5 },
  { id: 'hot_casino',   propertyId: 'hotel', name: 'Casino Floor',      glyph: 'dice', description: 'In-hotel gaming & entertainment floor',  cost: 22_000_000,    baseIncome: 28_000,     upgradeCost: 330_000_000,     color: '#C62828', maxLevel: 5 },

  // ── Casino ─────────────────────────────────────────────────────────────────
  { id: 'cas_poker',    propertyId: 'casino', name: 'Poker Room',        glyph: 'dice', description: 'High-stakes Texas Hold\'em tournament tables', cost: 160_000_000,   baseIncome: 200_000,    upgradeCost: 2_400_000_000,   color: '#1B5E20', maxLevel: 5 },
  { id: 'cas_slots',    propertyId: 'casino', name: 'Slot Hall',         glyph: 'coins', description: '1000 jackpot-ready slot machines',         cost: 120_000_000,   baseIncome: 150_000,    upgradeCost: 1_800_000_000,   color: '#E65100', maxLevel: 5 },
  { id: 'cas_vip',      propertyId: 'casino', name: 'VIP High-Roller',   glyph: 'crown', description: 'Exclusive ultra-high-roller lounge',       cost: 240_000_000,   baseIncome: 300_000,    upgradeCost: 3_600_000_000,   color: '#880E4F', maxLevel: 5 },
  { id: 'cas_sports',   propertyId: 'casino', name: 'Sports Betting Hub',glyph: 'trophy', description: 'Live global sports wagering facility',      cost: 200_000_000,   baseIncome: 250_000,    upgradeCost: 3_000_000_000,   color: '#1A237E', maxLevel: 5 },
  { id: 'cas_theater',  propertyId: 'casino', name: 'Showroom Theater',  glyph: 'speech', description: 'World-famous entertainment venue',          cost: 180_000_000,   baseIncome: 220_000,    upgradeCost: 2_700_000_000,   color: '#4A148C', maxLevel: 5 },

  // ── Airport ────────────────────────────────────────────────────────────────
  { id: 'air_dutyfree', propertyId: 'airport', name: 'Duty-Free Mall',   glyph: 'store', description: 'Tax-free luxury shopping complex',          cost: 1_600_000_000, baseIncome: 2_000_000,  upgradeCost: 24_000_000_000,  color: '#FF6F00', maxLevel: 5 },
  { id: 'air_lounge',   propertyId: 'airport', name: 'Elite Lounge',     glyph: 'crown', description: 'Premium 5-star passenger lounge',           cost: 2_400_000_000, baseIncome: 3_000_000,  upgradeCost: 36_000_000_000,  color: '#6A1B9A', maxLevel: 5 },
  { id: 'air_fuel',     propertyId: 'airport', name: 'Fuel Operations',  glyph: 'bolt', description: 'Commercial jet aircraft refueling',         cost: 2_000_000_000, baseIncome: 2_500_000,  upgradeCost: 30_000_000_000,  color: '#0D47A1', maxLevel: 5 },
  { id: 'air_cargo',    propertyId: 'airport', name: 'Cargo Terminal',   glyph: 'truck', description: 'Global logistics & air freight hub',        cost: 3_200_000_000, baseIncome: 4_000_000,  upgradeCost: 48_000_000_000,  color: '#827717', maxLevel: 5 },
  { id: 'air_hotel',    propertyId: 'airport', name: 'Transit Hotel',    glyph: 'home', description: 'Premium overnight traveler stays',           cost: 1_200_000_000, baseIncome: 1_500_000,  upgradeCost: 18_000_000_000,  color: '#1B5E20', maxLevel: 5 },

  // ── Space Station ──────────────────────────────────────────────────────────
  { id: 'spc_lab',      propertyId: 'space_station', name: 'Zero-G Research Lab', glyph: 'research', description: 'Cutting-edge zero-gravity science',        cost: 24_000_000_000, baseIncome: 30_000_000, upgradeCost: 360_000_000_000, color: '#00BFA5', maxLevel: 5 },
  { id: 'spc_tourism',  propertyId: 'space_station', name: 'Space Tourism',       glyph: 'rocket', description: '$10M per tourist orbital experience',       cost: 32_000_000_000, baseIncome: 40_000_000, upgradeCost: 480_000_000_000, color: '#1A237E', maxLevel: 5 },
  { id: 'spc_mining',   propertyId: 'space_station', name: 'Asteroid Mining',     glyph: 'gem', description: 'Rare mineral extraction from asteroids',    cost: 40_000_000_000, baseIncome: 50_000_000, upgradeCost: 600_000_000_000, color: '#BF360C', maxLevel: 5 },
  { id: 'spc_solar',    propertyId: 'space_station', name: 'Orbital Solar Farm',  glyph: 'bolt', description: 'Space-based solar energy transmission',     cost: 28_000_000_000, baseIncome: 35_000_000, upgradeCost: 420_000_000_000, color: '#F9A825', maxLevel: 5 },
  { id: 'spc_comms',    propertyId: 'space_station', name: 'Satellite Network',   glyph: 'globe', description: 'Global communications monopoly',            cost: 36_000_000_000, baseIncome: 45_000_000, upgradeCost: 540_000_000_000, color: '#4527A0', maxLevel: 5 },
];

export function getSubsForProperty(propertyId: string): SubBusinessDef[] {
  return SUB_BUSINESS_CATALOG.filter(s => s.propertyId === propertyId);
}

// `getSubBusinessStars` lived here and returned a string of ⭐/☆ CHARACTERS —
// sized, weighted and coloured by whatever emoji font the device shipped, which
// is the one thing this kit exists to stop (same note `Slot3D`'s locked badge
// carries). Nothing imported it. Deleted rather than restyled: the detail sheet
// already prints "n / 5 owned" next to a `Bar3D`, which is the same fact in the
// kit's own vocabulary.
import { getMilestoneMultiplier, PREMIUM_HIGH_TIERS, type PropertyTier } from './properties';
