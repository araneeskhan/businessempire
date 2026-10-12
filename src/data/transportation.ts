export type FleetCategory = 'road' | 'rail' | 'sea' | 'air';

/**
 * ⚠️ The glyphs this catalogue is allowed to name — a closed literal union, and
 * a LOCAL one rather than an import of `GlyphName`, so the data layer keeps
 * pointing at the theme and never at a component. Same shape `avatars.ts` and
 * `notifications.ts` use.
 *
 * These replaced `emoji` for the reason `GoalDef` documents: an emoji was drawn
 * through `EmojiIcon`, which resolves it to a `theme/icons` key — mostly
 * `createImageGameIcon` BITMAPS, which fit their source at 2.4× the requested
 * size inside an unclipped box and ignore the `color` prop entirely. It matters
 * more here than anywhere else in the app: this file holds 85 marks, and 13
 * fleets, 11 routes and 5 drivers are each read as a ROW you choose between, so
 * a set drawn at inconsistent sizes in their own palettes is the exact
 * compare-them-side-by-side case the tab bar documents.
 *
 * ⚠️ It must NOT end in `| string`. An earlier pass wrote it that way, which
 * widens the whole union back to `string` and silently throws away the only
 * thing it buys — a typo becoming a compile error instead of a blank icon.
 */
export type TransportGlyph =
  | 'bell' | 'bolt' | 'brain' | 'car' | 'clock'
  | 'contract' | 'crime' | 'crown' | 'eye' | 'factory'
  | 'gem' | 'gift' | 'globe' | 'ledger' | 'legal'
  | 'locked' | 'mask' | 'medal' | 'money' | 'pin'
  | 'plane' | 'rocket' | 'shield' | 'ship' | 'spy'
  | 'store' | 'target' | 'terminal' | 'train' | 'trending'
  | 'trendingDown' | 'trophy' | 'truck' | 'user' | 'van'
  | 'warning' | 'wheel';

export interface FleetDef {
  id: string;
  name: string;
  glyph: TransportGlyph;
  image?: any;
  description: string;
  category: FleetCategory;
  baseCost: number;
  costMult: number;          // each additional unit costs baseCost * costMult^(owned-1)
  baseIncome: number;        // income/sec per unit at level 0
  maxLevel: number;          // 0–3 upgrade levels
  upgradeCosts: number[];    // cost to go from level n to n+1
  upgradeMultipliers: number[]; // income mult at each level [1, 1.5, 2.25, 3.5]
  driverCost: number;        // weekly salary for assigned driver
  requiresRegions: number;   // min unlocked regions to unlock this fleet
  smug: boolean;             // can be used for smuggling routes
}

export const FLEET_IMAGES: Record<string, any> = {
  taxi:           require('../../assets/images/fleets/fleet_taxi.jpg'),
  rideshare:      require('../../assets/images/fleets/fleet_rideshare.jpg'),
  delivery:       require('../../assets/images/fleets/fleet_delivery.jpg'),
  longhaultrucks: require('../../assets/images/fleets/fleet_longhaul.jpg'),
  commuter_rail:  require('../../assets/images/fleets/fleet_commuter.jpg'),
  freight_rail:   require('../../assets/images/fleets/fleet_freight_rail.jpg'),
  highspeed_rail: require('../../assets/images/fleets/fleet_highspeed.jpg'),
};

export interface RouteDef {
  id: string;
  name: string;
  glyph: TransportGlyph;
  description: string;
  activationCost: number;
  flatIncomeBonus: number;   // flat IPS bonus when active
  fleetCategory: FleetCategory | 'all';
  fleetMult: number;         // income multiplier for matching fleet
  requiresFleet: string;     // fleet id required to activate ('' = none)
  requiresRegions: number;   // min unlocked regions
  smuggling: boolean;        // generates dirty money when active
  smugDirtyPerSec: number;   // dirty money/sec from this route
}

export interface TransportDriverDef {
  id: string;
  name: string;
  glyph: TransportGlyph;
  role: string;
  description: string;
  specialty: FleetCategory;
  incomeMult: number;        // multiplier applied to specialty fleet income
  hiringCost: number;
  weeklySalary: number;
}

export interface TransportUpgradeDef {
  id: string;
  glyph: TransportGlyph;
  name: string;
  description: string;
  cost: number;
  effect: 'global_income' | 'route_bonus' | 'driver_bonus' | 'smug_mult' | 'energy_regen';
  value: number;             // multiplier or flat bonus depending on effect
}

export interface DemandEventDef {
  id: string;
  glyph: TransportGlyph;
  name: string;
  description: string;
  category: FleetCategory | 'all';
  mult: number;
  durationMin: number;
  weight: number;            // relative spawn weight (higher = more common)
}

// ─── FLEETS ──────────────────────────────────────────────────────────────────

/**
 * ── Fleet income curve ───────────────────────────────────────────────────────
 *
 * Same PAYBACK = baseCost / baseIncome discipline as PROPERTY_CATALOG (see the
 * note there). This table used to be INVERTED at the entry point: the Taxi —
 * the first fleet anyone buys — repaid in 625s while later fleets repaid in
 * ~300s, so the cheapest unlock was also the worst deal in the game.
 *
 * ── Payback must rise with COST, across the whole catalog ───────────────────
 *
 * The previous pass fixed the ordering inside each category but left payback
 * FLAT at 100–300s across a 200,000× cost span (500 → 100M). Properties run
 * 100s → 37,500s over a comparable span, so at the top end a fleet was ~100×
 * more capital-efficient than any property — Loop 4 strictly dominated Loop 1
 * and there was no reason to buy a skyscraper ever again.
 *
 * Payback now climbs with cost across the FULL catalog, not just within a
 * category. Transport keeps a deliberate edge over property at equal cost
 * (it costs regions, drivers and route activations to run), but it is an edge,
 * not a different game:
 *
 *   fleet            cost      income    payback
 *   taxi               500         2         250s   (⚠️ intentional floor alongside rideshare)
 *   rideshare       5_000        15         333s
 *   delivery       25_000        50         500s
 *   longhaul      200_000       250         800s
 *   commuter_rail 500_000       500        1000s
 *   ferry         800_000       700        1143s
 *   freight_rail      3e6     1_900        1579s
 *   charter           5e6     2_700        1852s
 *   cargo_ship        8e6     3_700        2162s
 *   highspeed        15e6     5_600        2679s
 *   airline          25e6     7_800        3205s
 *   supertanker      60e6    15_000        4000s
 *   cargo_airline   100e6    21_000        4762s
 *
 * Two invariants, both covered by `transportation.test.ts`, apply from
 * RIDESHARE up (i.e. across every fleet except the taxi):
 *   · payback never DECREASES as cost rises — an expensive fleet that repays
 *     faster than a cheap one makes the cheap one dead content;
 *   · no fleet repays faster than rideshare (333s), which is the floor the
 *     rest of the curve is tuned around.
 *
 * ⚠️ The taxi is a DELIBERATE exception to both, per explicit product
 * direction: its income was rebalanced to $1/s against its $500 cost, giving it a 500s payback.
 * It is the very first purchase in the game and is kept a soft,
 * low-stakes opener on purpose; it is not meant to be the best deal in the
 * catalog. Don't "fix" this by re-coupling its cost to its income — that was
 * tried and reverted (see git history) because the ask was specifically to
 * touch income only.
 *
 * ⚠️ Upgrade cost is NOT `upgradeCosts[level]` — see `fleetUpgradeCost()`. A
 * level multiplies income for every unit owned, so a flat cost made the
 * upgrade payback collapse to seconds on a large fleet.
 */
export const FLEET_CATALOG: FleetDef[] = [
  // ROAD
  {
    id: 'taxi',
    name: 'Taxi Cab',
    glyph: 'car',
    image: FLEET_IMAGES.taxi,
    description: 'City cab service. Steady low-volume street income.',
    category: 'road',
    baseCost: 500,
    costMult: 1.30,
    baseIncome: 2,
    maxLevel: 3,
    upgradeCosts: [2_000, 8_000, 30_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 500,
    requiresRegions: 0,
    smug: false,
  },
  {
    id: 'rideshare',
    name: 'Rideshare Fleet',
    glyph: 'wheel',
    image: FLEET_IMAGES.rideshare,
    description: 'App-based rideshare. Higher volume than taxis.',
    category: 'road',
    baseCost: 5_000,
    costMult: 1.25,
    baseIncome: 15,
    maxLevel: 3,
    upgradeCosts: [20_000, 80_000, 300_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 2_000,
    requiresRegions: 1,
    smug: false,
  },
  {
    id: 'delivery',
    name: 'Delivery Trucks',
    glyph: 'van',
    image: FLEET_IMAGES.delivery,
    description: 'Last-mile logistics fleet. Consistent freight income.',
    category: 'road',
    baseCost: 25_000,
    costMult: 1.25,
    baseIncome: 50,
    maxLevel: 3,
    upgradeCosts: [100_000, 400_000, 1_500_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 8_000,
    requiresRegions: 2,
    smug: true,
  },
  {
    id: 'longhaultrucks',
    name: 'Long-Haul Fleet',
    glyph: 'truck',
    image: FLEET_IMAGES.longhaultrucks,
    description: 'Cross-country freight. High volume, high reward.',
    category: 'road',
    baseCost: 200_000,
    costMult: 1.25,
    baseIncome: 250,
    maxLevel: 3,
    upgradeCosts: [800_000, 3_000_000, 12_000_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 25_000,
    requiresRegions: 3,
    smug: true,
  },
  // RAIL
  {
    id: 'commuter_rail',
    name: 'Commuter Rail',
    glyph: 'train',
    image: FLEET_IMAGES.commuter_rail,
    description: 'Urban rail network. Massive capacity, predictable revenue.',
    category: 'rail',
    baseCost: 500_000,
    costMult: 1.25,
    baseIncome: 500,
    maxLevel: 3,
    upgradeCosts: [2_000_000, 8_000_000, 30_000_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 50_000,
    requiresRegions: 3,
    smug: false,
  },
  {
    id: 'freight_rail',
    name: 'Freight Railroad',
    glyph: 'factory',
    image: FLEET_IMAGES.freight_rail,
    description: 'Industrial freight rail. Bulk goods at scale.',
    category: 'rail',
    baseCost: 3_000_000,
    costMult: 1.26,
    baseIncome: 1_900,
    maxLevel: 3,
    upgradeCosts: [12_000_000, 50_000_000, 200_000_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 150_000,
    requiresRegions: 4,
    smug: true,
  },
  {
    id: 'highspeed_rail',
    name: 'High-Speed Rail',
    glyph: 'bolt',
    image: FLEET_IMAGES.highspeed_rail,
    description: 'Premium intercity travel. The future of ground transport.',
    category: 'rail',
    baseCost: 15_000_000,
    costMult: 1.28,
    baseIncome: 5_600,
    maxLevel: 3,
    upgradeCosts: [60_000_000, 250_000_000, 1_000_000_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 500_000,
    requiresRegions: 5,
    smug: false,
  },
  // SEA
  {
    id: 'ferry',
    name: 'Ferry Service',
    glyph: 'ship',
    description: 'Short-haul water routes. Tourist and commuter traffic.',
    category: 'sea',
    baseCost: 800_000,
    costMult: 1.25,
    baseIncome: 700,
    maxLevel: 3,
    upgradeCosts: [3_000_000, 12_000_000, 50_000_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 80_000,
    requiresRegions: 3,
    smug: false,
  },
  {
    id: 'cargo_ship',
    name: 'Cargo Ships',
    glyph: 'store',
    description: 'Oceangoing freight. Global trade, global profits.',
    category: 'sea',
    baseCost: 8_000_000,
    costMult: 1.26,
    baseIncome: 3_700,
    maxLevel: 3,
    upgradeCosts: [30_000_000, 120_000_000, 500_000_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 300_000,
    requiresRegions: 4,
    smug: true,
  },
  {
    id: 'supertanker',
    name: 'Supertanker Fleet',
    glyph: 'globe',
    description: 'VLCC oil tankers. You\'re not shipping goods — you\'re shipping economies.',
    category: 'sea',
    baseCost: 60_000_000,
    costMult: 1.28,
    baseIncome: 15_000,
    maxLevel: 3,
    upgradeCosts: [250_000_000, 1_000_000_000, 4_000_000_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 1_000_000,
    requiresRegions: 6,
    smug: false,
  },
  // AIR
  {
    id: 'charter',
    name: 'Charter Planes',
    glyph: 'crown',
    description: 'Private air charter. Executive clients paying premium fares.',
    category: 'air',
    baseCost: 5_000_000,
    costMult: 1.26,
    baseIncome: 2_700,
    maxLevel: 3,
    upgradeCosts: [20_000_000, 80_000_000, 300_000_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 500_000,
    requiresRegions: 4,
    smug: true,
  },
  {
    id: 'airline',
    name: 'Commercial Airline',
    glyph: 'plane',
    description: 'Commercial passenger airline. Mass transit at altitude.',
    category: 'air',
    baseCost: 25_000_000,
    costMult: 1.28,
    baseIncome: 7_800,
    maxLevel: 3,
    upgradeCosts: [100_000_000, 400_000_000, 1_600_000_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 2_000_000,
    requiresRegions: 5,
    smug: false,
  },
  {
    id: 'cargo_airline',
    name: 'Cargo Airline',
    glyph: 'rocket',
    description: 'Air freight giant. Time-sensitive cargo at scale.',
    category: 'air',
    baseCost: 100_000_000,
    costMult: 1.30,
    baseIncome: 21_000,
    maxLevel: 3,
    upgradeCosts: [400_000_000, 1_600_000_000, 6_500_000_000],
    upgradeMultipliers: [1, 1.1, 1.2, 1.35],
    driverCost: 5_000_000,
    requiresRegions: 6,
    smug: true,
  },
];

// ─── ROUTES ──────────────────────────────────────────────────────────────────

export const ROUTE_CATALOG: RouteDef[] = [
  {
    id: 'city_loop',
    name: 'City Loop',
    glyph: 'pin',
    description: 'Downtown circular route. Short hops, constant demand.',
    activationCost: 5_000,
    flatIncomeBonus: 5,
    fleetCategory: 'road',
    fleetMult: 1.05,
    requiresFleet: 'taxi',
    requiresRegions: 0,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'highway_network',
    name: 'Highway Network',
    glyph: 'target',
    description: 'Interstate logistics corridor. All road vehicles earn more.',
    activationCost: 50_000,
    flatIncomeBonus: 25,
    fleetCategory: 'road',
    fleetMult: 1.05,
    requiresFleet: 'delivery',
    requiresRegions: 2,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'underground_run',
    name: 'Underground Run',
    glyph: 'mask',
    description: 'Off-books freight. High risk, high reward dirty money.',
    activationCost: 80_000,
    flatIncomeBonus: 0,
    fleetCategory: 'road',
    fleetMult: 1.0,
    requiresFleet: 'delivery',
    requiresRegions: 2,
    smuggling: true,
    smugDirtyPerSec: 12,
  },
  {
    id: 'cross_country_rail',
    name: 'Cross-Country Rail',
    glyph: 'train',
    description: 'Coast-to-coast railroad. Connects all regions, massive bonus.',
    activationCost: 5_000_000,
    flatIncomeBonus: 1_200,
    fleetCategory: 'rail',
    fleetMult: 1.10,
    requiresFleet: 'commuter_rail',
    requiresRegions: 4,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'dark_rail',
    name: 'Dark Rail Corridor',
    glyph: 'spy',
    description: 'Contraband by train. Untraceable at speed.',
    activationCost: 12_000_000,
    flatIncomeBonus: 0,
    fleetCategory: 'rail',
    fleetMult: 1.0,
    requiresFleet: 'freight_rail',
    requiresRegions: 4,
    smuggling: true,
    smugDirtyPerSec: 120,
  },
  {
    id: 'coastal_route',
    name: 'Coastal Shipping Lane',
    glyph: 'ship',
    description: 'Domestic coastal freight. Safe, stable sea income.',
    activationCost: 3_000_000,
    flatIncomeBonus: 800,
    fleetCategory: 'sea',
    fleetMult: 1.08,
    requiresFleet: 'ferry',
    requiresRegions: 3,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'transatlantic',
    name: 'Transatlantic Route',
    glyph: 'globe',
    description: 'Cross-ocean freight. Global reach, global revenue.',
    activationCost: 30_000_000,
    flatIncomeBonus: 5_000,
    fleetCategory: 'sea',
    fleetMult: 1.10,
    requiresFleet: 'cargo_ship',
    requiresRegions: 5,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'ghost_shipping',
    name: 'Ghost Shipping Lane',
    glyph: 'eye',
    description: 'Flagged vessels, phantom cargo. Massive dirty money stream.',
    activationCost: 80_000_000,
    flatIncomeBonus: 0,
    fleetCategory: 'sea',
    fleetMult: 1.0,
    requiresFleet: 'cargo_ship',
    requiresRegions: 5,
    smuggling: true,
    smugDirtyPerSec: 500,
  },
  {
    id: 'domestic_air',
    name: 'Domestic Air Network',
    glyph: 'plane',
    description: 'High-frequency domestic flights. Air travel for the masses.',
    activationCost: 50_000_000,
    flatIncomeBonus: 10_000,
    fleetCategory: 'air',
    fleetMult: 1.10,
    requiresFleet: 'charter',
    requiresRegions: 5,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'phantom_air',
    name: 'Phantom Air Corridor',
    glyph: 'crime',
    description: 'Ghost flights. Cargo goes up, dirty money comes down.',
    activationCost: 150_000_000,
    flatIncomeBonus: 0,
    fleetCategory: 'air',
    fleetMult: 1.0,
    requiresFleet: 'charter',
    requiresRegions: 5,
    smuggling: true,
    smugDirtyPerSec: 2_000,
  },
  {
    id: 'silk_road',
    name: 'Silk Road Network',
    glyph: 'gem',
    description: 'Ancient trade reimagined. All transport earns +15% when fully connected.',
    activationCost: 500_000_000,
    flatIncomeBonus: 40_000,
    fleetCategory: 'all',
    fleetMult: 1.15,
    requiresFleet: '',
    requiresRegions: 7,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
];

// ─── DRIVERS ─────────────────────────────────────────────────────────────────

export const TRANSPORT_DRIVERS: TransportDriverDef[] = [
  {
    id: 'marco',
    name: 'Marco Diaz',
    glyph: 'car',
    role: 'Road Operations Chief',
    description: 'Former Formula 1 mechanic. Knows every road trick in the book.',
    specialty: 'road',
    incomeMult: 1.10,
    hiringCost: 50_000,
    weeklySalary: 8_000,
  },
  {
    id: 'hiro',
    name: 'Hiro Tanaka',
    glyph: 'train',
    role: 'Rail Systems Engineer',
    description: 'Built shinkansen networks. Your rail fleet runs like clockwork.',
    specialty: 'rail',
    incomeMult: 1.15,
    hiringCost: 500_000,
    weeklySalary: 60_000,
  },
  {
    id: 'capt_chen',
    name: 'Captain Chen',
    glyph: 'ship',
    role: 'Maritime Commander',
    description: 'Sailed every ocean. Sea routes are 15% more profitable under her watch.',
    specialty: 'sea',
    incomeMult: 1.15,
    hiringCost: 1_000_000,
    weeklySalary: 120_000,
  },
  {
    id: 'sky',
    name: 'Sky Rivera',
    glyph: 'plane',
    role: 'Chief Aviation Officer',
    description: 'Ex-military pilot turned logistics genius. Air income up 20%.',
    specialty: 'air',
    incomeMult: 1.20,
    hiringCost: 5_000_000,
    weeklySalary: 500_000,
  },
  {
    id: 'ghost_sal',
    name: 'Ghost Sal',
    glyph: 'mask',
    role: 'Smuggling Logistics',
    description: 'Never been caught. Specializes in sea routes but moves all contraband 40% faster.',
    specialty: 'sea',
    incomeMult: 1.10,
    hiringCost: 2_000_000,
    weeklySalary: 200_000,
  },
];

export interface TransportHubDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  requiredFleets: string[]; // fleet IDs required
  globalIncomeMult: number;
}

export const TRANSPORT_HUBS: TransportHubDef[] = [
  { id: 'intermodal_port', name: 'Inter-Modal Cargo Port', description: 'Links Road, Rail, and Sea fleets for massive logistics efficiency.', cost: 1_000_000_000, requiredFleets: ['freight_rail', 'cargo_ship', 'longhaultrucks'], globalIncomeMult: 0.25 },
  { id: 'global_aerohub', name: 'Global AeroHub', description: 'Connects Air and Road networks for rapid delivery worldwide.', cost: 50_000_000_000, requiredFleets: ['cargo_airline', 'delivery'], globalIncomeMult: 0.35 },
];

// ─── GLOBAL TRANSPORT UPGRADES ───────────────────────────────────────────────

export const TRANSPORT_UPGRADES: TransportUpgradeDef[] = [
  {
    id: 'gps_fleet',
    glyph: 'pin',
    name: 'GPS Fleet Management',
    description: '+20% income across all road fleets',
    cost: 100_000,
    effect: 'global_income',
    value: 1.20,
  },
  {
    id: 'fuel_optimization',
    glyph: 'bolt',
    name: 'Fuel Optimization AI',
    description: '+15% income on all fleets (reduced running costs)',
    cost: 500_000,
    effect: 'global_income',
    value: 1.15,
  },
  {
    id: 'route_ai',
    glyph: 'brain',
    name: 'Route Optimization AI',
    description: 'Active routes give +25% more fleet bonus',
    cost: 2_000_000,
    effect: 'route_bonus',
    value: 1.25,
  },
  {
    id: 'driver_academy',
    glyph: 'user',
    name: 'Driver Academy',
    description: 'All hired drivers give +20% more bonus',
    cost: 8_000_000,
    effect: 'driver_bonus',
    value: 1.20,
  },
  {
    id: 'encrypted_logistics',
    glyph: 'locked',
    name: 'Encrypted Logistics',
    description: 'Smuggling routes generate +50% dirty money',
    cost: 25_000_000,
    effect: 'smug_mult',
    value: 1.50,
  },
  {
    id: 'quantum_routing',
    glyph: 'terminal',
    name: 'Quantum Routing',
    description: '+40% income across all fleets',
    cost: 100_000_000,
    effect: 'global_income',
    value: 1.40,
  },
  {
    id: 'dark_logistics',
    glyph: 'mask',
    name: 'Dark Logistics Network',
    description: 'Smuggling routes generate +100% dirty money',
    cost: 500_000_000,
    effect: 'smug_mult',
    value: 2.00,
  },
];

// ─── DEMAND EVENTS ───────────────────────────────────────────────────────────

export const DEMAND_EVENTS: DemandEventDef[] = [
  { id: 'city_marathon',   glyph: 'target', name: 'City Marathon',        description: 'Road closures drive massive rideshare demand.',       category: 'road', mult: 3.0, durationMin: 60,  weight: 15 },
  { id: 'fuel_crisis',     glyph: 'bolt', name: 'Fuel Crisis',          description: 'Fuel prices spike. Operating costs up, fares up.',    category: 'road', mult: 1.8, durationMin: 120, weight: 10 },
  { id: 'rail_strike',     glyph: 'train', name: 'Rail Workers Strike',  description: 'Competitors grounded. Your rail dominates.',          category: 'rail', mult: 2.5, durationMin: 90,  weight: 8  },
  { id: 'shipping_crunch', glyph: 'ship', name: 'Global Supply Crunch', description: 'Cargo rates triple. Your ships print money.',         category: 'sea',  mult: 3.5, durationMin: 180, weight: 6  },
  { id: 'air_boom',        glyph: 'plane', name: 'Tourism Boom',         description: 'Peak travel season. All flights fully booked.',       category: 'air',  mult: 2.8, durationMin: 120, weight: 8  },
  { id: 'port_closure',    glyph: 'locked', name: 'Port Closure',         description: 'Rival ports closed. Extra volume to your ships.',     category: 'sea',  mult: 2.0, durationMin: 90,  weight: 10 },
  { id: 'recession',       glyph: 'trendingDown', name: 'Economic Recession',   description: 'Transport demand drops across all sectors.',          category: 'all',  mult: 0.5, durationMin: 180, weight: 5  },
  { id: 'mega_event',      glyph: 'trophy', name: 'World Mega-Event',     description: 'Olympics/World Cup in your city. Everything surges.', category: 'all',  mult: 2.0, durationMin: 240, weight: 4  },
  { id: 'snowstorm',       glyph: 'warning', name: 'Blizzard Shutdown',    description: 'Road and air grounded. Rail thrives.',                category: 'rail', mult: 2.2, durationMin: 60,  weight: 12 },
  { id: 'oil_spill',       glyph: 'factory', name: 'Oil Spill Panic',      description: 'Sea routes under scrutiny. Income drops temporarily.', category: 'sea', mult: 0.4, durationMin: 120, weight: 5  },
];

// ─── HELPERS ─────────────────────────────────────────────────────────────────

export const CATEGORY_COLOR: Record<FleetCategory, string> = {
  road: '#F59E0B',
  rail: '#6C63FF',
  sea:  '#06B6D4',
  air:  '#10B981',
};

export const CATEGORY_EMOJI: Record<FleetCategory, string> = {
  road: '🛣️',
  rail: '🚆',
  sea:  '🌊',
  air:  '✈️',
};

export function calcFleetCost(fleet: FleetDef, owned: number): number {
  return Math.floor(fleet.baseCost * Math.pow(fleet.costMult, owned));
}

/**
 * What the NEXT level costs for a fleet you own `count` of.
 *
 * ── Why this is not just `upgradeCosts[level]` ─────────────────────────────
 * A level multiplies `baseIncome` for EVERY unit in the fleet
 * (`calcFleetIncome` = baseIncome × count × upgMult). So the benefit of an
 * upgrade scales linearly with `count`, while the catalog cost was flat. That
 * makes the upgrade payback collapse toward zero as a fleet grows:
 *
 *   cargo_airline, flat cost, 100 units owned
 *     full upgrade  $8.5B   →  +245M/s   →  payback 35 SECONDS
 *
 * At that point buying levels is strictly better than any other use of money
 * in the game, and the whole economy routes through one button.
 *
 * Scaling the cost with the fleet size restores a roughly constant payback,
 * which is what makes the decision "is this fleet worth deepening?" instead of
 * "obviously yes, always". The exponent is slightly SUBLINEAR (0.9) so a large
 * fleet still gets a modest economy of scale — enough to reward specialising
 * in one category without reopening the exploit.
 *
 * `upgradeCosts[level]` is therefore the price for a ONE-unit fleet, and the
 * catalog numbers stay directly readable.
 */
export const UPGRADE_COUNT_EXPONENT = 0.9;

export function fleetUpgradeCost(fleet: FleetDef, level: number, count: number): number {
  const base = fleet.upgradeCosts[level];
  if (base == null) return Infinity;
  return Math.ceil(base * Math.pow(Math.max(1, count), UPGRADE_COUNT_EXPONENT));
}

export function calcFleetIncome(
  fleet: FleetDef,
  count: number,
  level: number,
  hasDriver: boolean,
  driverMult: number,
  routeMult: number,
  globalMult: number,
  demandMult: number,
): number {
  if (count === 0) return 0;
  const upgMult = fleet.upgradeMultipliers[level] ?? 1;
  const drv     = hasDriver ? driverMult : 1;
  return fleet.baseIncome * count * upgMult * drv * routeMult * globalMult * demandMult;
}

export const FLEET_MAINTENANCE_RATES: Record<FleetCategory, number> = {
  road: 0.10,
  rail: 0.12,
  sea:  0.15,
  air:  0.18,
};

/** Returns the fleet line's operating and maintenance burn per hour ($/hr). */
export function fleetHourlyMaintenance(
  fleet: FleetDef,
  count: number,
  level: number = 0,
  discountPct: number = 0
): number {
  if (count <= 0) return 0;
  const upgMult = fleet.upgradeMultipliers[level] ?? 1;
  const grossHourly = fleet.baseIncome * count * upgMult * 3600;
  const baseRate = FLEET_MAINTENANCE_RATES[fleet.category] ?? 0.12;
  const effectiveRate = Math.max(0, baseRate * (1 - discountPct));
  return Math.round(grossHourly * effectiveRate);
}

// ─── FLEET SUB-UPGRADES ───────────────────────────────────────────────────────

export interface FleetSubUpgradeDef {
  id: string;
  fleetId: string;
  name: string;
  glyph: TransportGlyph;
  description: string;
  cost: number;
  incomeMult: number;   // applied on top of everything else for this fleet
}

export const FLEET_SUB_UPGRADES: FleetSubUpgradeDef[] = [
  // ── TAXI ───────────────────────────────────────────────────────────────────
  { id: 'taxi_gps',     fleetId: 'taxi', name: 'GPS Dispatch',        glyph: 'pin', description: 'Smarter routing cuts deadhead miles. More fares per hour.',        cost: 8_000,      incomeMult: 1.20 },
  { id: 'taxi_surge',   fleetId: 'taxi', name: 'Surge Pricing',       glyph: 'trending', description: 'Dynamic fares during peak hours. Passengers grumble. You profit.', cost: 25_000,     incomeMult: 1.30 },
  { id: 'taxi_airport', fleetId: 'taxi', name: 'Airport License',     glyph: 'plane', description: 'Exclusive airport pickup rights. Premium flat fares guaranteed.',   cost: 80_000,     incomeMult: 1.25 },

  // ── RIDESHARE ──────────────────────────────────────────────────────────────
  { id: 'ride_algo',    fleetId: 'rideshare', name: 'Algorithm Boost',  glyph: 'brain', description: 'ML dispatch squeezes more rides per driver per hour.',           cost: 60_000,     incomeMult: 1.25 },
  { id: 'ride_premium', fleetId: 'rideshare', name: 'Premium Tier',     glyph: 'crown', description: 'Black-car service tier. 3× the fare, same road.',                cost: 200_000,    incomeMult: 1.35 },
  { id: 'ride_bonus',   fleetId: 'rideshare', name: 'Driver Bonus Pool', glyph: 'money', description: 'Incentive pay keeps retention high and ratings perfect.',        cost: 600_000,    incomeMult: 1.20 },

  // ── DELIVERY ───────────────────────────────────────────────────────────────
  { id: 'del_route',    fleetId: 'delivery', name: 'Route Optimizer',  glyph: 'target', description: 'Cut fuel and time with optimized multi-drop routing.',            cost: 200_000,    incomeMult: 1.20 },
  { id: 'del_cold',     fleetId: 'delivery', name: 'Cold Chain Cert',  glyph: 'gem', description: 'Refrigerated freight command higher rates. Premium contracts.',   cost: 700_000,    incomeMult: 1.28 },
  { id: 'del_night',    fleetId: 'delivery', name: 'Overnight Service', glyph: 'eye', description: 'Night delivery premium — clients pay double to beat the clock.', cost: 2_000_000,  incomeMult: 1.32 },

  // ── LONG-HAUL TRUCKS ───────────────────────────────────────────────────────
  { id: 'lh_loadboard', fleetId: 'longhaultrucks', name: 'Load Board Access',   glyph: 'ledger', description: 'Eliminate backhaul deadheads. Every mile earns.',          cost: 1_500_000,  incomeMult: 1.22 },
  { id: 'lh_flatbed',   fleetId: 'longhaultrucks', name: 'Flatbed Expansion',   glyph: 'factory', description: 'Oversized load permits unlock the highest-paying freight.',  cost: 5_000_000,  incomeMult: 1.28 },
  { id: 'lh_hazmat',    fleetId: 'longhaultrucks', name: 'Hazmat Certification', glyph: 'warning', description: 'Dangerous goods command a 30% rate premium by law.',       cost: 14_000_000, incomeMult: 1.30 },

  // ── COMMUTER RAIL ──────────────────────────────────────────────────────────
  { id: 'cr_ticket',    fleetId: 'commuter_rail', name: 'Smart Ticketing',   glyph: 'contract', description: 'Dynamic seat pricing and contactless payment. Yield up.',    cost: 8_000_000,  incomeMult: 1.22 },
  { id: 'cr_express',   fleetId: 'commuter_rail', name: 'Express Service',   glyph: 'bolt', description: 'Skip-stop express earns 30% more per seat than local.',      cost: 25_000_000, incomeMult: 1.30 },
  { id: 'cr_loyalty',   fleetId: 'commuter_rail', name: 'Loyalty Program',   glyph: 'medal', description: 'Season passes guarantee revenue regardless of ridership.',   cost: 70_000_000, incomeMult: 1.25 },

  // ── FREIGHT RAIL ───────────────────────────────────────────────────────────
  { id: 'fr_priority',  fleetId: 'freight_rail', name: 'Priority Scheduling', glyph: 'target', description: 'Jump the queue at interchange points. Faster cycle times.',  cost: 50_000_000,  incomeMult: 1.22 },
  { id: 'fr_contain',   fleetId: 'freight_rail', name: 'Containerization',    glyph: 'store', description: 'ISO container intermodal cuts handling cost and boosts loads.', cost: 160_000_000, incomeMult: 1.30 },
  { id: 'fr_hazmat',    fleetId: 'freight_rail', name: 'Hazardous Cargo Cert', glyph: 'warning', description: 'Chemical and energy freight commands the highest tariffs.',  cost: 500_000_000, incomeMult: 1.35 },

  // ── HIGH-SPEED RAIL ────────────────────────────────────────────────────────
  { id: 'hs_vip',       fleetId: 'highspeed_rail', name: 'VIP Carriages',       glyph: 'crown', description: 'Gold-class cabins at 5× base fare. Full every run.',         cost: 250_000_000, incomeMult: 1.28 },
  { id: 'hs_dynamic',   fleetId: 'highspeed_rail', name: 'Dynamic Pricing',     glyph: 'trending', description: 'Revenue management AI maxes yield on every seat sold.',      cost: 700_000_000, incomeMult: 1.32 },
  { id: 'hs_intl',      fleetId: 'highspeed_rail', name: 'International Routes', glyph: 'globe', description: 'Cross-border corridors. Passport-holders pay a premium.',   cost: 2_000_000_000, incomeMult: 1.40 },

  // ── FERRY ──────────────────────────────────────────────────────────────────
  { id: 'fy_catering',  fleetId: 'ferry', name: 'Onboard Catering',   glyph: 'gift', description: 'Food and beverage concessions pad the margin on every crossing.',   cost: 10_000_000, incomeMult: 1.20 },
  { id: 'fy_tourist',   fleetId: 'ferry', name: 'Tourist Packages',   glyph: 'pin', description: 'Sightseeing routes command tourist premiums over commuter fares.',  cost: 30_000_000, incomeMult: 1.25 },
  { id: 'fy_night',     fleetId: 'ferry', name: 'Night Crossings',    glyph: 'eye', description: 'Late-night routes serve a captive market with zero competition.',    cost: 80_000_000, incomeMult: 1.30 },

  // ── CARGO SHIPS ────────────────────────────────────────────────────────────
  { id: 'cs_port',      fleetId: 'cargo_ship', name: 'Port Priority Berth',  glyph: 'locked', description: 'Guaranteed berth slots eliminate costly idle days at anchor.',  cost: 120_000_000, incomeMult: 1.22 },
  { id: 'cs_reefer',    fleetId: 'cargo_ship', name: 'Reefer Containers',    glyph: 'gem', description: 'Refrigerated cargo — perishables pay top-tier freight rates.',   cost: 400_000_000, incomeMult: 1.28 },
  { id: 'cs_bulk',      fleetId: 'cargo_ship', name: 'Bulk Commodity Deal',  glyph: 'factory', description: 'Long-term grain/mineral contracts guarantee stable high rates.', cost: 1_200_000_000, incomeMult: 1.32 },

  // ── SUPERTANKER ────────────────────────────────────────────────────────────
  { id: 'st_spot',      fleetId: 'supertanker', name: 'Spot Market Access',   glyph: 'trending', description: 'Trade VLCC slots on the spot market when rates spike.',        cost: 800_000_000,   incomeMult: 1.28 },
  { id: 'st_flag',      fleetId: 'supertanker', name: 'Dual-Flag Registry',   glyph: 'globe', description: 'Flag-of-convenience registry slashes operating costs 30%.',    cost: 2_500_000_000, incomeMult: 1.32 },
  { id: 'st_hedge',     fleetId: 'supertanker', name: 'Fuel Hedging',         glyph: 'shield', description: 'Lock in fuel prices forward. Immunity to oil price spikes.',    cost: 7_000_000_000, incomeMult: 1.35 },

  // ── CHARTER PLANES ─────────────────────────────────────────────────────────
  { id: 'ch_concierge', fleetId: 'charter', name: 'Concierge Service',       glyph: 'bell', description: 'White-glove ground arrangements justify 25% fare premium.',     cost: 80_000_000,  incomeMult: 1.25 },
  { id: 'ch_longrange', fleetId: 'charter', name: 'Long-Range Certification', glyph: 'globe', description: 'Ultra-long-haul routes unlock the highest-paying clientele.',  cost: 250_000_000, incomeMult: 1.32 },
  { id: 'ch_fractional',fleetId: 'charter', name: 'Fractional Ownership',    glyph: 'contract', description: 'Sell fractional jet cards. Guaranteed revenue per quarter.',    cost: 700_000_000, incomeMult: 1.38 },

  // ── COMMERCIAL AIRLINE ─────────────────────────────────────────────────────
  { id: 'al_bizclass',  fleetId: 'airline', name: 'Business Class',    glyph: 'crown', description: 'Lie-flat seats at 6× economy yields. Fills first every flight.',    cost: 500_000_000,   incomeMult: 1.28 },
  { id: 'al_loyalty',   fleetId: 'airline', name: 'Loyalty Miles',     glyph: 'medal', description: 'Frequent-flyer program drives repeat bookings and card fees.',       cost: 1_500_000_000, incomeMult: 1.32 },
  { id: 'al_cargo',     fleetId: 'airline', name: 'Cargo Hold Sales',  glyph: 'store', description: 'Sell belly cargo capacity. Pure margin on otherwise wasted space.', cost: 4_000_000_000, incomeMult: 1.36 },

  // ── CARGO AIRLINE ──────────────────────────────────────────────────────────
  { id: 'ca_sameday',   fleetId: 'cargo_airline', name: 'Same-Day Network',    glyph: 'clock', description: 'Next-flight-out premium. Time-critical shippers pay any price.', cost: 2_000_000_000,  incomeMult: 1.28 },
  { id: 'ca_customs',   fleetId: 'cargo_airline', name: 'Customs Fast-Track',  glyph: 'legal', description: 'Priority clearance eliminates costly ground delays.',           cost: 6_000_000_000,  incomeMult: 1.32 },
  { id: 'ca_drone',     fleetId: 'cargo_airline', name: 'Drone Last-Mile',     glyph: 'eye', description: 'Autonomous delivery drones eliminate ground handling entirely.', cost: 18_000_000_000, incomeMult: 1.40 },
];
