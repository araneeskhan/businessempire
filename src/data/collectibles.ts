import type { GlyphName, MaterialName } from '../components/ui3d';

export type CollectibleCategory = 'superyacht' | 'classic_car' | 'fine_art' | 'estate' | 'island' | 'trophy';

export interface CollectibleDef {
  id: string;
  name: string;
  category: CollectibleCategory;
  categoryLabel: string;
  desc: string;
  provenance: string;
  baseCost: number;             // Baseline acquisition cost
  hourlyUpkeep: number;         // Ongoing maintenance, security, and staff burn
  clout: number;                // Prestige Clout points granted
  glyph: GlyphName;
  material: MaterialName;
  flagOrYear: string;
  appreciationRatePerHour: number; // e.g. 0.0001 = ~0.24% per day appreciation trend
}

export interface CloutTierDef {
  minClout: number;
  label: string;
  pacDonationDiscountPct: number; // e.g. 0.15 = 15% discount on political donations
  takeoverDiscountPct: number;    // e.g. 0.10 = 10% lower required shares for takeover
  badgeMaterial: MaterialName;
}

export const CLOUT_TIERS: CloutTierDef[] = [
  { minClout: 1000, label: 'Global Hegemon', pacDonationDiscountPct: 0.25, takeoverDiscountPct: 0.15, badgeMaterial: 'purple' },
  { minClout: 500,  label: 'Titan of Industry', pacDonationDiscountPct: 0.18, takeoverDiscountPct: 0.11, badgeMaterial: 'gold' },
  { minClout: 250,  label: 'Sovereign Powerbroker', pacDonationDiscountPct: 0.12, takeoverDiscountPct: 0.07, badgeMaterial: 'blue' },
  { minClout: 100,  label: 'Elite Patron', pacDonationDiscountPct: 0.05, takeoverDiscountPct: 0.03, badgeMaterial: 'teal' },
  { minClout: 0,    label: 'High Net Worth', pacDonationDiscountPct: 0.00, takeoverDiscountPct: 0.00, badgeMaterial: 'slate' },
];

export function getCloutTier(totalClout: number): CloutTierDef {
  for (const tier of CLOUT_TIERS) {
    if (totalClout >= tier.minClout) return tier;
  }
  return CLOUT_TIERS[CLOUT_TIERS.length - 1];
}

export interface VipRivalBidder {
  name: string;
  title: string;
  country: string;
  flag: string;
  aggression: number; // 0.1 to 0.5 bidding aggression
}

export const VIP_RIVAL_BIDDERS: VipRivalBidder[] = [
  { name: 'Lord Archibald Sterling', title: 'Mayfair Family Office', country: 'United Kingdom', flag: '🇬🇧', aggression: 0.25 },
  { name: 'Sheikh Hamdan Al-Zayed', title: 'Gulf Sovereign Wealth', country: 'United Arab Emirates', flag: '🇦🇪', aggression: 0.40 },
  { name: 'Dmitri Volkov', title: 'Black Sea Maritime Tycoon', country: 'Cyprus', flag: '🇨🇾', aggression: 0.35 },
  { name: 'Elena Rostova', title: 'Geneva Private Fiduciary', country: 'Switzerland', flag: '🇨🇭', aggression: 0.20 },
  { name: 'Kenshin Takahashi', title: 'Ginza Tech Conglomerate', country: 'Japan', flag: '🇯🇵', aggression: 0.30 },
];

export interface VipAuctionLot {
  id: string;
  collectibleId: string;
  startBid: number;
  currentBid: number;
  playerBid: number;
  bidLeader: 'player' | 'npc';
  leadBidderName: string;
  npcMaxBid: number;
  endsAt: number;
  bidLog: { who: string; amount: number; time: number }[];
}

export const VIP_AUCTION_DURATION_MS = 3 * 60 * 1000;    // 3 minutes
export const VIP_AUCTION_COOLDOWN_MS = 20 * 60 * 1000;   // 20 minutes
export const BROKERAGE_BUY_PREMIUM = 1.15;               // 15% concierge markup for direct purchase
export const LIQUIDATION_DISCOUNT = 0.85;                // 85% of appraised value when liquidated

export const COLLECTIBLES_CATALOG: Record<string, CollectibleDef> = {
  // ── Superyachts ─────────────────────────────────────────────────────────────
  sunseeker_predator: {
    id: 'sunseeker_predator',
    name: '40m Sunseeker 131 Predator',
    category: 'superyacht',
    categoryLabel: 'Superyacht',
    desc: 'Tri-deck carbon composite hull with twin MTU 12V engines, hydraulic swim platform, and bespoke teak deck salon.',
    provenance: 'Delivered new from Poole shipyard, registered under Cayman Islands red ensign.',
    baseCost: 18_000_000,
    hourlyUpkeep: 12_000,
    clout: 25,
    glyph: 'ship',
    material: 'teal',
    flagOrYear: '40m',
    appreciationRatePerHour: 0.00008,
  },
  lurssen_aegis: {
    id: 'lurssen_aegis',
    name: '85m Lürssen "Aegis" Megayacht',
    category: 'superyacht',
    categoryLabel: 'Superyacht',
    desc: 'Armored custom displacement superyacht equipped with forward helipad, cinema, beach club, and private submarine bay.',
    provenance: 'Engineered in Bremen, Germany for an international sovereign principal.',
    baseCost: 95_000_000,
    hourlyUpkeep: 50_000,
    clout: 90,
    glyph: 'ship',
    material: 'blue',
    flagOrYear: '85m',
    appreciationRatePerHour: 0.00010,
  },
  leviathan_giga: {
    id: 'leviathan_giga',
    name: '145m Sovereign Gigayacht "Leviathan"',
    category: 'superyacht',
    categoryLabel: 'Superyacht',
    desc: 'One of the five largest privately commissioned gigayachts on Earth. Missile defense array, twin helipads, and hospital ward.',
    provenance: 'Commissioned under sovereign decree, completely autonomous deep-ocean endurance.',
    baseCost: 320_000_000,
    hourlyUpkeep: 140_000,
    clout: 240,
    glyph: 'ship',
    material: 'purple',
    flagOrYear: '145m',
    appreciationRatePerHour: 0.00012,
  },

  // ── Vintage Classic Cars ───────────────────────────────────────────────────
  mercedes_300slr: {
    id: 'mercedes_300slr',
    name: '1955 Mercedes-Benz 300 SLR Uhlenhaut',
    category: 'classic_car',
    categoryLabel: 'Classic Car',
    desc: 'One of only two prototypes ever produced. 3.0L desmodromic straight-eight engine capable of 180 mph in 1955.',
    provenance: 'Ex-factory development chassis preserved in Stuttgart climate-controlled vaults.',
    baseCost: 70_000_000,
    hourlyUpkeep: 20_000,
    clout: 70,
    glyph: 'car',
    material: 'steel',
    flagOrYear: '1955',
    appreciationRatePerHour: 0.00015,
  },
  ferrari_250gto: {
    id: 'ferrari_250gto',
    name: '1962 Ferrari 250 GTO Scaglietti',
    category: 'classic_car',
    categoryLabel: 'Classic Car',
    desc: 'Chassis #3851GT. Colombo Tipo 168/62 V12 engine. Multiple FIA GT World Championship titles and Concours d’Elegance winner.',
    provenance: 'Factory Classiche certified with uninterrupted private ownership lineage.',
    baseCost: 85_000_000,
    hourlyUpkeep: 28_000,
    clout: 85,
    glyph: 'car',
    material: 'red',
    flagOrYear: '1962',
    appreciationRatePerHour: 0.00016,
  },
  bugatti_atlantic: {
    id: 'bugatti_atlantic',
    name: '1936 Bugatti Type 57SC Atlantic',
    category: 'classic_car',
    categoryLabel: 'Classic Car',
    desc: 'Art Deco masterpiece sculpted from Elektron magnesium alloy with external riveted dorsal seams. Supercharged straight-8.',
    provenance: 'Rediscovered in an Alsatian chateau; authenticated by Bugatti Trust Molsheim.',
    baseCost: 130_000_000,
    hourlyUpkeep: 45_000,
    clout: 120,
    glyph: 'car',
    material: 'indigo',
    flagOrYear: '1936',
    appreciationRatePerHour: 0.00018,
  },

  // ── Fine Art & Antiquities ─────────────────────────────────────────────────
  faberge_winter_egg: {
    id: 'faberge_winter_egg',
    name: 'Imperial Fabergé Winter Egg (1913)',
    category: 'fine_art',
    categoryLabel: 'Fine Art',
    desc: 'Rock crystal egg carved to resemble melting ice, encrusted with 4,500 rose-cut diamonds containing an anemone flower surprise.',
    provenance: 'Originally commissioned by Tsar Nicholas II for Empress Maria Feodorovna.',
    baseCost: 40_000_000,
    hourlyUpkeep: 12_000,
    clout: 40,
    glyph: 'sparkle',
    material: 'gold',
    flagOrYear: '1913',
    appreciationRatePerHour: 0.00014,
  },
  roman_gold_wreath: {
    id: 'roman_gold_wreath',
    name: 'Caesarian Gold Myrtle Wreath (44 BC)',
    category: 'fine_art',
    categoryLabel: 'Antiquity',
    desc: 'Hand-beaten pure 24K Roman triumph laurel wreath preserved in pristine condition with thirty-two micro-embossed myrtle leaves.',
    provenance: 'Excavated from a patrician villa near Herculaneum; UNESCO clearance certificate.',
    baseCost: 55_000_000,
    hourlyUpkeep: 16_000,
    clout: 55,
    glyph: 'crown',
    material: 'gold',
    flagOrYear: '44 BC',
    appreciationRatePerHour: 0.00013,
  },
  salvator_mundi: {
    id: 'salvator_mundi',
    name: 'Renaissance Masterwork (c. 1500)',
    category: 'fine_art',
    categoryLabel: 'Fine Art',
    desc: 'Walnut oil panel depicting Christ holding a celestial crystal orb. Extraordinary sfumato drapery and anatomical precision.',
    provenance: 'Authenticated by the National Gallery; former royal collection of King Charles I.',
    baseCost: 180_000_000,
    hourlyUpkeep: 60_000,
    clout: 160,
    glyph: 'sparkle',
    material: 'paper',
    flagOrYear: 'c.1500',
    appreciationRatePerHour: 0.00017,
  },

  // ── Mega-Mansions & Historic Châteaux ─────────────────────────────────────
  chateau_riviera: {
    id: 'chateau_riviera',
    name: 'Cap d’Antibes Riviera Château',
    category: 'estate',
    categoryLabel: 'Palatial Estate',
    desc: 'Nineteenth-century Belle Époque cliffside palazzo featuring 24 guest suites, terraced olive groves, and a private Mediterranean cove.',
    provenance: 'Constructed by French nobility; previous private retreat of European royalty.',
    baseCost: 115_000_000,
    hourlyUpkeep: 38_000,
    clout: 110,
    glyph: 'property',
    material: 'teal',
    flagOrYear: '🇫🇷',
    appreciationRatePerHour: 0.00010,
  },
  bel_air_giga: {
    id: 'bel_air_giga',
    name: 'Bel-Air 45,000 sq ft Promontory',
    category: 'estate',
    categoryLabel: 'Mega-Mansion',
    desc: 'Architectural titanium and glass compound with 30-car subterranean gallery, bowling alley, infinity moat, and helipad.',
    provenance: 'Bespoke modern architectural commission overlooking the entire Los Angeles basin.',
    baseCost: 210_000_000,
    hourlyUpkeep: 75_000,
    clout: 180,
    glyph: 'property',
    material: 'orange',
    flagOrYear: '🇺🇸',
    appreciationRatePerHour: 0.00011,
  },
  bavarian_castle: {
    id: 'bavarian_castle',
    name: 'Bavarian Alpine Fortress & Estate',
    category: 'estate',
    categoryLabel: 'Historic Castle',
    desc: 'Fortified stone castle on an 8,000-acre private alpine game reserve with medieval banquet halls and armored nuclear bunker.',
    provenance: 'Built under Duke Wilhelm IV; granted sovereign extraterritorial status in 1848.',
    baseCost: 340_000_000,
    hourlyUpkeep: 110_000,
    clout: 260,
    glyph: 'property',
    material: 'blue',
    flagOrYear: '🇩🇪',
    appreciationRatePerHour: 0.00012,
  },

  // ── Private Islands & Sovereign Atolls ────────────────────────────────────
  coral_caye: {
    id: 'coral_caye',
    name: 'Exuma Coral Caye & Deepwater Mooring',
    category: 'island',
    categoryLabel: 'Private Island',
    desc: '120-acre Bahamian freehold island with twin powder-white sand beaches, solar-desalination microgrid, and mega-yacht berth.',
    provenance: 'Crown-granted freehold title with perpetual tax-neutral status.',
    baseCost: 125_000_000,
    hourlyUpkeep: 42_000,
    clout: 115,
    glyph: 'globe',
    material: 'teal',
    flagOrYear: '🇧🇸',
    appreciationRatePerHour: 0.00011,
  },
  aegean_atoll: {
    id: 'aegean_atoll',
    name: 'Cycladic Sovereign Archipelago',
    category: 'island',
    categoryLabel: 'Sovereign Atoll',
    desc: 'Cluster of three private Aegean islets with marble villas, ancient olive orchards, private chapel, and helicopter landing pads.',
    provenance: 'Acquired via Greek sovereign debt concession; diplomatic immunity perimeter.',
    baseCost: 380_000_000,
    hourlyUpkeep: 140_000,
    clout: 300,
    glyph: 'globe',
    material: 'blue',
    flagOrYear: '🇬🇷',
    appreciationRatePerHour: 0.00013,
  },
  pacific_haven: {
    id: 'pacific_haven',
    name: 'South Pacific Sovereign Sanctuary',
    category: 'island',
    categoryLabel: 'Sovereign Sanctuary',
    desc: 'Entire 1,500-acre volcanic atoll with a 4,000-foot private commercial jet runway, satellite uplink station, and submarine harbor.',
    provenance: 'Recognized as an autonomous micronational protectorate under sovereign treaty.',
    baseCost: 750_000_000,
    hourlyUpkeep: 260_000,
    clout: 550,
    glyph: 'globe',
    material: 'purple',
    flagOrYear: '🇵🇼',
    appreciationRatePerHour: 0.00015,
  },

  // ── Seasonal Syndicate Division Trophies ──────────────────────────────────
  trophy_syndicate_cup: {
    id: 'trophy_syndicate_cup',
    name: 'Syndicate Championship Cup',
    category: 'trophy',
    categoryLabel: 'Season Trophy',
    desc: 'The sterling silver championship chalice awarded to weekly syndicate division champions.',
    provenance: 'Awarded by the Global Executive Syndicate for #1 podium finish.',
    baseCost: 0,
    hourlyUpkeep: 500,
    clout: 75,
    glyph: 'trophy',
    material: 'gold',
    flagOrYear: 'Season',
    appreciationRatePerHour: 0.00020,
  },
  trophy_gilded_bull: {
    id: 'trophy_gilded_bull',
    name: 'Gilded Bull Statuette',
    category: 'trophy',
    categoryLabel: 'Season Trophy',
    desc: 'Heavy cast bronze bull plated in 24k gold, commemorating market leadership.',
    provenance: 'Awarded for reaching Diamond Tier in Weekly Syndicate Seasons.',
    baseCost: 0,
    hourlyUpkeep: 300,
    clout: 50,
    glyph: 'trending',
    material: 'gold',
    flagOrYear: 'Diamond',
    appreciationRatePerHour: 0.00015,
  },
  trophy_sovereign_seal: {
    id: 'trophy_sovereign_seal',
    name: 'Sovereign Platinum Seal',
    category: 'trophy',
    categoryLabel: 'Season Trophy',
    desc: 'An engraved platinum medallion signifying membership in the premier syndicate division.',
    provenance: 'Awarded for podium finish (#2-#3) in weekly syndicate divisions.',
    baseCost: 0,
    hourlyUpkeep: 200,
    clout: 35,
    glyph: 'medal',
    material: 'steel',
    flagOrYear: 'Podium',
    appreciationRatePerHour: 0.00010,
  },
};

export const COLLECTIBLES_LIST: CollectibleDef[] = Object.values(COLLECTIBLES_CATALOG);

/**
 * Season trophies are AWARDED by the weekly ladder (`TIER_TROPHIES` in
 * `season.ts`), never sold. They carry baseCost 0, so before this rule the
 * brokerage sold them for $0 and the VIP auction opened them at a $0 bid — a
 * free +35..75 Clout (PAC and takeover discounts) for anyone who tapped. Every
 * sale path checks this. Pure.
 */
export function isAwardOnly(def: Pick<CollectibleDef, 'category' | 'baseCost'>): boolean {
  return def.category === 'trophy' || !(def.baseCost > 0);
}
