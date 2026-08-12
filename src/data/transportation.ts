export type FleetCategory = 'road' | 'rail' | 'sea' | 'air';

export interface FleetDef {
  id: string;
  name: string;
  emoji: string;
  description: string;
  category: FleetCategory;
  baseCost: number;
  costMult: number;          // each additional unit costs baseCost * costMult^(owned-1)
  baseIncome: number;        // income/sec per unit at level 0
  maxLevel: number;          // 0–3 upgrade levels
  upgradeCosts: number[];    // cost to go from level n to n+1
  upgradeMultipliers: number[]; // income mult at each level [1, 2, 4, 8]
  driverCost: number;        // weekly salary for assigned driver
  requiresRegions: number;   // min unlocked regions to unlock this fleet
  smug: boolean;             // can be used for smuggling routes
}

export interface RouteDef {
  id: string;
  name: string;
  emoji: string;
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
  emoji: string;
  role: string;
  description: string;
  specialty: FleetCategory;
  incomeMult: number;        // multiplier applied to specialty fleet income
  hiringCost: number;
  weeklySalary: number;
}

export interface TransportUpgradeDef {
  id: string;
  emoji: string;
  name: string;
  description: string;
  cost: number;
  effect: 'global_income' | 'route_bonus' | 'driver_bonus' | 'smug_mult' | 'energy_regen';
  value: number;             // multiplier or flat bonus depending on effect
}

export interface DemandEventDef {
  id: string;
  emoji: string;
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
 *   taxi              500         5         100s   (unchanged — opening feel)
 *   rideshare       5_000        35         143s
 *   delivery       25_000       135         185s
 *   longhaul      200_000       770         260s
 *   commuter_rail 500_000     1_600         313s
 *   ferry         800_000     2_350         340s
 *   freight_rail      3e6     7_000         429s
 *   charter           5e6    10_500         476s
 *   cargo_ship        8e6    15_500         516s
 *   highspeed        15e6    25_000         600s
 *   airline          25e6    38_000         658s
 *   supertanker      60e6    77_000         779s
 *   cargo_airline   100e6   115_000         870s
 *
 * Two invariants, both covered by `transportation.test.ts`:
 *   · payback never DECREASES as cost rises — an expensive fleet that repays
 *     faster than a cheap one makes the cheap one dead content;
 *   · no fleet repays faster than the cheapest one (100s), which is the floor
 *     the opening is tuned around.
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
    emoji: '🚕',
    description: 'City cab service. Steady low-volume street income.',
    category: 'road',
    baseCost: 500,
    costMult: 1.08,
    baseIncome: 5,
    maxLevel: 3,
    upgradeCosts: [2_000, 8_000, 30_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 500,
    requiresRegions: 0,
    smug: false,
  },
  {
    id: 'rideshare',
    name: 'Rideshare Fleet',
    emoji: '🚗',
    description: 'App-based rideshare. Higher volume than taxis.',
    category: 'road',
    baseCost: 5_000,
    costMult: 1.10,
    baseIncome: 35,
    maxLevel: 3,
    upgradeCosts: [20_000, 80_000, 300_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 2_000,
    requiresRegions: 1,
    smug: false,
  },
  {
    id: 'delivery',
    name: 'Delivery Trucks',
    emoji: '🚚',
    description: 'Last-mile logistics fleet. Consistent freight income.',
    category: 'road',
    baseCost: 25_000,
    costMult: 1.12,
    baseIncome: 135,
    maxLevel: 3,
    upgradeCosts: [100_000, 400_000, 1_500_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 8_000,
    requiresRegions: 2,
    smug: true,
  },
  {
    id: 'longhaultrucks',
    name: 'Long-Haul Fleet',
    emoji: '🛻',
    description: 'Cross-country freight. High volume, high reward.',
    category: 'road',
    baseCost: 200_000,
    costMult: 1.14,
    baseIncome: 770,
    maxLevel: 3,
    upgradeCosts: [800_000, 3_000_000, 12_000_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 25_000,
    requiresRegions: 3,
    smug: true,
  },
  // RAIL
  {
    id: 'commuter_rail',
    name: 'Commuter Rail',
    emoji: '🚆',
    description: 'Urban rail network. Massive capacity, predictable revenue.',
    category: 'rail',
    baseCost: 500_000,
    costMult: 1.15,
    baseIncome: 1_600,
    maxLevel: 3,
    upgradeCosts: [2_000_000, 8_000_000, 30_000_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 50_000,
    requiresRegions: 3,
    smug: false,
  },
  {
    id: 'freight_rail',
    name: 'Freight Railroad',
    emoji: '🚂',
    description: 'Industrial freight rail. Bulk goods at scale.',
    category: 'rail',
    baseCost: 3_000_000,
    costMult: 1.16,
    baseIncome: 7_000,
    maxLevel: 3,
    upgradeCosts: [12_000_000, 50_000_000, 200_000_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 150_000,
    requiresRegions: 4,
    smug: true,
  },
  {
    id: 'highspeed_rail',
    name: 'High-Speed Rail',
    emoji: '🚄',
    description: 'Premium intercity travel. The future of ground transport.',
    category: 'rail',
    baseCost: 15_000_000,
    costMult: 1.18,
    baseIncome: 25_000,
    maxLevel: 3,
    upgradeCosts: [60_000_000, 250_000_000, 1_000_000_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 500_000,
    requiresRegions: 5,
    smug: false,
  },
  // SEA
  {
    id: 'ferry',
    name: 'Ferry Service',
    emoji: '⛴️',
    description: 'Short-haul water routes. Tourist and commuter traffic.',
    category: 'sea',
    baseCost: 800_000,
    costMult: 1.12,
    baseIncome: 2_350,
    maxLevel: 3,
    upgradeCosts: [3_000_000, 12_000_000, 50_000_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 80_000,
    requiresRegions: 3,
    smug: false,
  },
  {
    id: 'cargo_ship',
    name: 'Cargo Ships',
    emoji: '🚢',
    description: 'Oceangoing freight. Global trade, global profits.',
    category: 'sea',
    baseCost: 8_000_000,
    costMult: 1.14,
    baseIncome: 15_500,
    maxLevel: 3,
    upgradeCosts: [30_000_000, 120_000_000, 500_000_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 300_000,
    requiresRegions: 4,
    smug: true,
  },
  {
    id: 'supertanker',
    name: 'Supertanker Fleet',
    emoji: '🛢️',
    description: 'VLCC oil tankers. You\'re not shipping goods — you\'re shipping economies.',
    category: 'sea',
    baseCost: 60_000_000,
    costMult: 1.16,
    baseIncome: 77_000,
    maxLevel: 3,
    upgradeCosts: [250_000_000, 1_000_000_000, 4_000_000_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 1_000_000,
    requiresRegions: 6,
    smug: false,
  },
  // AIR
  {
    id: 'charter',
    name: 'Charter Planes',
    emoji: '✈️',
    description: 'Private air charter. Executive clients paying premium fares.',
    category: 'air',
    baseCost: 5_000_000,
    costMult: 1.15,
    baseIncome: 10_500,
    maxLevel: 3,
    upgradeCosts: [20_000_000, 80_000_000, 300_000_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 500_000,
    requiresRegions: 4,
    smug: true,
  },
  {
    id: 'airline',
    name: 'Commercial Airline',
    emoji: '🛫',
    description: 'Commercial passenger airline. Mass transit at altitude.',
    category: 'air',
    baseCost: 25_000_000,
    costMult: 1.17,
    baseIncome: 38_000,
    maxLevel: 3,
    upgradeCosts: [100_000_000, 400_000_000, 1_600_000_000],
    upgradeMultipliers: [1, 2, 4, 8],
    driverCost: 2_000_000,
    requiresRegions: 5,
    smug: false,
  },
  {
    id: 'cargo_airline',
    name: 'Cargo Airline',
    emoji: '🛩️',
    description: 'Air freight giant. Time-sensitive cargo at scale.',
    category: 'air',
    baseCost: 100_000_000,
    costMult: 1.18,
    baseIncome: 115_000,
    maxLevel: 3,
    upgradeCosts: [400_000_000, 1_600_000_000, 6_500_000_000],
    upgradeMultipliers: [1, 2, 4, 8],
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
    emoji: '🏙️',
    description: 'Downtown circular route. Short hops, constant demand.',
    activationCost: 5_000,
    flatIncomeBonus: 5,
    fleetCategory: 'road',
    fleetMult: 1.2,
    requiresFleet: 'taxi',
    requiresRegions: 0,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'highway_network',
    name: 'Highway Network',
    emoji: '🛣️',
    description: 'Interstate logistics corridor. All road vehicles earn more.',
    activationCost: 50_000,
    flatIncomeBonus: 80,
    fleetCategory: 'road',
    fleetMult: 1.4,
    requiresFleet: 'delivery',
    requiresRegions: 2,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'underground_run',
    name: 'Underground Run',
    emoji: '🌑',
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
    emoji: '🗺️',
    description: 'Coast-to-coast railroad. Connects all regions, massive bonus.',
    activationCost: 5_000_000,
    flatIncomeBonus: 8_000,
    fleetCategory: 'rail',
    fleetMult: 1.6,
    requiresFleet: 'commuter_rail',
    requiresRegions: 4,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'dark_rail',
    name: 'Dark Rail Corridor',
    emoji: '🚇',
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
    emoji: '🌊',
    description: 'Domestic coastal freight. Safe, stable sea income.',
    activationCost: 3_000_000,
    flatIncomeBonus: 5_000,
    fleetCategory: 'sea',
    fleetMult: 1.3,
    requiresFleet: 'ferry',
    requiresRegions: 3,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'transatlantic',
    name: 'Transatlantic Route',
    emoji: '🌍',
    description: 'Cross-ocean freight. Global reach, global revenue.',
    activationCost: 30_000_000,
    flatIncomeBonus: 50_000,
    fleetCategory: 'sea',
    fleetMult: 1.5,
    requiresFleet: 'cargo_ship',
    requiresRegions: 5,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'ghost_shipping',
    name: 'Ghost Shipping Lane',
    emoji: '👻',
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
    emoji: '🗽',
    description: 'High-frequency domestic flights. Air travel for the masses.',
    activationCost: 50_000_000,
    flatIncomeBonus: 100_000,
    fleetCategory: 'air',
    fleetMult: 1.4,
    requiresFleet: 'charter',
    requiresRegions: 5,
    smuggling: false,
    smugDirtyPerSec: 0,
  },
  {
    id: 'phantom_air',
    name: 'Phantom Air Corridor',
    emoji: '🌫️',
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
    emoji: '🧭',
    description: 'Ancient trade reimagined. All transport earns +80% when fully connected.',
    activationCost: 500_000_000,
    flatIncomeBonus: 500_000,
    fleetCategory: 'all',
    fleetMult: 1.8,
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
    emoji: '🧔',
    role: 'Road Operations Chief',
    description: 'Former Formula 1 mechanic. Knows every road trick in the book.',
    specialty: 'road',
    incomeMult: 1.25,
    hiringCost: 50_000,
    weeklySalary: 8_000,
  },
  {
    id: 'hiro',
    name: 'Hiro Tanaka',
    emoji: '👨‍💼',
    role: 'Rail Systems Engineer',
    description: 'Built shinkansen networks. Your rail fleet runs like clockwork.',
    specialty: 'rail',
    incomeMult: 1.30,
    hiringCost: 500_000,
    weeklySalary: 60_000,
  },
  {
    id: 'capt_chen',
    name: 'Captain Chen',
    emoji: '⚓',
    role: 'Maritime Commander',
    description: 'Sailed every ocean. Sea routes are 30% more profitable under her watch.',
    specialty: 'sea',
    incomeMult: 1.30,
    hiringCost: 1_000_000,
    weeklySalary: 120_000,
  },
  {
    id: 'sky',
    name: 'Sky Rivera',
    emoji: '🧑‍✈️',
    role: 'Chief Aviation Officer',
    description: 'Ex-military pilot turned logistics genius. Air income up 35%.',
    specialty: 'air',
    incomeMult: 1.35,
    hiringCost: 5_000_000,
    weeklySalary: 500_000,
  },
  {
    id: 'ghost_sal',
    name: 'Ghost Sal',
    emoji: '🕶️',
    role: 'Smuggling Logistics',
    description: 'Never been caught. Specializes in sea routes but moves all contraband 40% faster.',
    specialty: 'sea',
    incomeMult: 1.15,
    hiringCost: 2_000_000,
    weeklySalary: 200_000,
  },
];

// ─── GLOBAL TRANSPORT UPGRADES ───────────────────────────────────────────────

export const TRANSPORT_UPGRADES: TransportUpgradeDef[] = [
  {
    id: 'gps_fleet',
    emoji: '📡',
    name: 'GPS Fleet Management',
    description: '+20% income across all road fleets',
    cost: 100_000,
    effect: 'global_income',
    value: 1.20,
  },
  {
    id: 'fuel_optimization',
    emoji: '⛽',
    name: 'Fuel Optimization AI',
    description: '+15% income on all fleets (reduced running costs)',
    cost: 500_000,
    effect: 'global_income',
    value: 1.15,
  },
  {
    id: 'route_ai',
    emoji: '🤖',
    name: 'Route Optimization AI',
    description: 'Active routes give +25% more fleet bonus',
    cost: 2_000_000,
    effect: 'route_bonus',
    value: 1.25,
  },
  {
    id: 'driver_academy',
    emoji: '🎓',
    name: 'Driver Academy',
    description: 'All hired drivers give +20% more bonus',
    cost: 8_000_000,
    effect: 'driver_bonus',
    value: 1.20,
  },
  {
    id: 'encrypted_logistics',
    emoji: '🔐',
    name: 'Encrypted Logistics',
    description: 'Smuggling routes generate +50% dirty money',
    cost: 25_000_000,
    effect: 'smug_mult',
    value: 1.50,
  },
  {
    id: 'quantum_routing',
    emoji: '⚛️',
    name: 'Quantum Routing',
    description: '+40% income across all fleets',
    cost: 100_000_000,
    effect: 'global_income',
    value: 1.40,
  },
  {
    id: 'dark_logistics',
    emoji: '🌑',
    name: 'Dark Logistics Network',
    description: 'Smuggling routes generate +100% dirty money',
    cost: 500_000_000,
    effect: 'smug_mult',
    value: 2.00,
  },
];

// ─── DEMAND EVENTS ───────────────────────────────────────────────────────────

export const DEMAND_EVENTS: DemandEventDef[] = [
  { id: 'city_marathon',   emoji: '🏃', name: 'City Marathon',        description: 'Road closures drive massive rideshare demand.',       category: 'road', mult: 3.0, durationMin: 60,  weight: 15 },
  { id: 'fuel_crisis',     emoji: '⛽', name: 'Fuel Crisis',          description: 'Fuel prices spike. Operating costs up, fares up.',    category: 'road', mult: 1.8, durationMin: 120, weight: 10 },
  { id: 'rail_strike',     emoji: '🛤️', name: 'Rail Workers Strike',  description: 'Competitors grounded. Your rail dominates.',          category: 'rail', mult: 2.5, durationMin: 90,  weight: 8  },
  { id: 'shipping_crunch', emoji: '📦', name: 'Global Supply Crunch', description: 'Cargo rates triple. Your ships print money.',         category: 'sea',  mult: 3.5, durationMin: 180, weight: 6  },
  { id: 'air_boom',        emoji: '✈️', name: 'Tourism Boom',         description: 'Peak travel season. All flights fully booked.',       category: 'air',  mult: 2.8, durationMin: 120, weight: 8  },
  { id: 'port_closure',    emoji: '⚓', name: 'Port Closure',         description: 'Rival ports closed. Extra volume to your ships.',     category: 'sea',  mult: 2.0, durationMin: 90,  weight: 10 },
  { id: 'recession',       emoji: '📉', name: 'Economic Recession',   description: 'Transport demand drops across all sectors.',          category: 'all',  mult: 0.5, durationMin: 180, weight: 5  },
  { id: 'mega_event',      emoji: '🎆', name: 'World Mega-Event',     description: 'Olympics/World Cup in your city. Everything surges.', category: 'all',  mult: 2.0, durationMin: 240, weight: 4  },
  { id: 'snowstorm',       emoji: '❄️', name: 'Blizzard Shutdown',    description: 'Road and air grounded. Rail thrives.',                category: 'rail', mult: 2.2, durationMin: 60,  weight: 12 },
  { id: 'oil_spill',       emoji: '🛢️', name: 'Oil Spill Panic',      description: 'Sea routes under scrutiny. Income drops temporarily.', category: 'sea', mult: 0.4, durationMin: 120, weight: 5  },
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

// ─── FLEET SUB-UPGRADES ───────────────────────────────────────────────────────

export interface FleetSubUpgradeDef {
  id: string;
  fleetId: string;
  name: string;
  emoji: string;
  description: string;
  cost: number;
  incomeMult: number;   // applied on top of everything else for this fleet
}

export const FLEET_SUB_UPGRADES: FleetSubUpgradeDef[] = [
  // ── TAXI ───────────────────────────────────────────────────────────────────
  { id: 'taxi_gps',     fleetId: 'taxi', name: 'GPS Dispatch',        emoji: '📡', description: 'Smarter routing cuts deadhead miles. More fares per hour.',        cost: 8_000,      incomeMult: 1.20 },
  { id: 'taxi_surge',   fleetId: 'taxi', name: 'Surge Pricing',       emoji: '📈', description: 'Dynamic fares during peak hours. Passengers grumble. You profit.', cost: 25_000,     incomeMult: 1.30 },
  { id: 'taxi_airport', fleetId: 'taxi', name: 'Airport License',     emoji: '✈️', description: 'Exclusive airport pickup rights. Premium flat fares guaranteed.',   cost: 80_000,     incomeMult: 1.25 },

  // ── RIDESHARE ──────────────────────────────────────────────────────────────
  { id: 'ride_algo',    fleetId: 'rideshare', name: 'Algorithm Boost',  emoji: '🤖', description: 'ML dispatch squeezes more rides per driver per hour.',           cost: 60_000,     incomeMult: 1.25 },
  { id: 'ride_premium', fleetId: 'rideshare', name: 'Premium Tier',     emoji: '🎩', description: 'Black-car service tier. 3× the fare, same road.',                cost: 200_000,    incomeMult: 1.35 },
  { id: 'ride_bonus',   fleetId: 'rideshare', name: 'Driver Bonus Pool', emoji: '💰', description: 'Incentive pay keeps retention high and ratings perfect.',        cost: 600_000,    incomeMult: 1.20 },

  // ── DELIVERY ───────────────────────────────────────────────────────────────
  { id: 'del_route',    fleetId: 'delivery', name: 'Route Optimizer',  emoji: '🗺️', description: 'Cut fuel and time with optimized multi-drop routing.',            cost: 200_000,    incomeMult: 1.20 },
  { id: 'del_cold',     fleetId: 'delivery', name: 'Cold Chain Cert',  emoji: '🧊', description: 'Refrigerated freight command higher rates. Premium contracts.',   cost: 700_000,    incomeMult: 1.28 },
  { id: 'del_night',    fleetId: 'delivery', name: 'Overnight Service', emoji: '🌙', description: 'Night delivery premium — clients pay double to beat the clock.', cost: 2_000_000,  incomeMult: 1.32 },

  // ── LONG-HAUL TRUCKS ───────────────────────────────────────────────────────
  { id: 'lh_loadboard', fleetId: 'longhaultrucks', name: 'Load Board Access',   emoji: '📋', description: 'Eliminate backhaul deadheads. Every mile earns.',          cost: 1_500_000,  incomeMult: 1.22 },
  { id: 'lh_flatbed',   fleetId: 'longhaultrucks', name: 'Flatbed Expansion',   emoji: '🏗️', description: 'Oversized load permits unlock the highest-paying freight.',  cost: 5_000_000,  incomeMult: 1.28 },
  { id: 'lh_hazmat',    fleetId: 'longhaultrucks', name: 'Hazmat Certification', emoji: '☢️', description: 'Dangerous goods command a 30% rate premium by law.',       cost: 14_000_000, incomeMult: 1.30 },

  // ── COMMUTER RAIL ──────────────────────────────────────────────────────────
  { id: 'cr_ticket',    fleetId: 'commuter_rail', name: 'Smart Ticketing',   emoji: '🎫', description: 'Dynamic seat pricing and contactless payment. Yield up.',    cost: 8_000_000,  incomeMult: 1.22 },
  { id: 'cr_express',   fleetId: 'commuter_rail', name: 'Express Service',   emoji: '⚡', description: 'Skip-stop express earns 30% more per seat than local.',      cost: 25_000_000, incomeMult: 1.30 },
  { id: 'cr_loyalty',   fleetId: 'commuter_rail', name: 'Loyalty Program',   emoji: '🥇', description: 'Season passes guarantee revenue regardless of ridership.',   cost: 70_000_000, incomeMult: 1.25 },

  // ── FREIGHT RAIL ───────────────────────────────────────────────────────────
  { id: 'fr_priority',  fleetId: 'freight_rail', name: 'Priority Scheduling', emoji: '🏎️', description: 'Jump the queue at interchange points. Faster cycle times.',  cost: 50_000_000,  incomeMult: 1.22 },
  { id: 'fr_contain',   fleetId: 'freight_rail', name: 'Containerization',    emoji: '📦', description: 'ISO container intermodal cuts handling cost and boosts loads.', cost: 160_000_000, incomeMult: 1.30 },
  { id: 'fr_hazmat',    fleetId: 'freight_rail', name: 'Hazardous Cargo Cert', emoji: '⚠️', description: 'Chemical and energy freight commands the highest tariffs.',  cost: 500_000_000, incomeMult: 1.35 },

  // ── HIGH-SPEED RAIL ────────────────────────────────────────────────────────
  { id: 'hs_vip',       fleetId: 'highspeed_rail', name: 'VIP Carriages',       emoji: '👑', description: 'Gold-class cabins at 5× base fare. Full every run.',         cost: 250_000_000, incomeMult: 1.28 },
  { id: 'hs_dynamic',   fleetId: 'highspeed_rail', name: 'Dynamic Pricing',     emoji: '📊', description: 'Revenue management AI maxes yield on every seat sold.',      cost: 700_000_000, incomeMult: 1.32 },
  { id: 'hs_intl',      fleetId: 'highspeed_rail', name: 'International Routes', emoji: '🌍', description: 'Cross-border corridors. Passport-holders pay a premium.',   cost: 2_000_000_000, incomeMult: 1.40 },

  // ── FERRY ──────────────────────────────────────────────────────────────────
  { id: 'fy_catering',  fleetId: 'ferry', name: 'Onboard Catering',   emoji: '🍔', description: 'Food and beverage concessions pad the margin on every crossing.',   cost: 10_000_000, incomeMult: 1.20 },
  { id: 'fy_tourist',   fleetId: 'ferry', name: 'Tourist Packages',   emoji: '🗺️', description: 'Sightseeing routes command tourist premiums over commuter fares.',  cost: 30_000_000, incomeMult: 1.25 },
  { id: 'fy_night',     fleetId: 'ferry', name: 'Night Crossings',    emoji: '🌙', description: 'Late-night routes serve a captive market with zero competition.',    cost: 80_000_000, incomeMult: 1.30 },

  // ── CARGO SHIPS ────────────────────────────────────────────────────────────
  { id: 'cs_port',      fleetId: 'cargo_ship', name: 'Port Priority Berth',  emoji: '⚓', description: 'Guaranteed berth slots eliminate costly idle days at anchor.',  cost: 120_000_000, incomeMult: 1.22 },
  { id: 'cs_reefer',    fleetId: 'cargo_ship', name: 'Reefer Containers',    emoji: '🥩', description: 'Refrigerated cargo — perishables pay top-tier freight rates.',   cost: 400_000_000, incomeMult: 1.28 },
  { id: 'cs_bulk',      fleetId: 'cargo_ship', name: 'Bulk Commodity Deal',  emoji: '🌾', description: 'Long-term grain/mineral contracts guarantee stable high rates.', cost: 1_200_000_000, incomeMult: 1.32 },

  // ── SUPERTANKER ────────────────────────────────────────────────────────────
  { id: 'st_spot',      fleetId: 'supertanker', name: 'Spot Market Access',   emoji: '📈', description: 'Trade VLCC slots on the spot market when rates spike.',        cost: 800_000_000,   incomeMult: 1.28 },
  { id: 'st_flag',      fleetId: 'supertanker', name: 'Dual-Flag Registry',   emoji: '🏴', description: 'Flag-of-convenience registry slashes operating costs 30%.',    cost: 2_500_000_000, incomeMult: 1.32 },
  { id: 'st_hedge',     fleetId: 'supertanker', name: 'Fuel Hedging',         emoji: '⛽', description: 'Lock in fuel prices forward. Immunity to oil price spikes.',    cost: 7_000_000_000, incomeMult: 1.35 },

  // ── CHARTER PLANES ─────────────────────────────────────────────────────────
  { id: 'ch_concierge', fleetId: 'charter', name: 'Concierge Service',       emoji: '🛎️', description: 'White-glove ground arrangements justify 25% fare premium.',     cost: 80_000_000,  incomeMult: 1.25 },
  { id: 'ch_longrange', fleetId: 'charter', name: 'Long-Range Certification', emoji: '🌐', description: 'Ultra-long-haul routes unlock the highest-paying clientele.',  cost: 250_000_000, incomeMult: 1.32 },
  { id: 'ch_fractional',fleetId: 'charter', name: 'Fractional Ownership',    emoji: '🤝', description: 'Sell fractional jet cards. Guaranteed revenue per quarter.',    cost: 700_000_000, incomeMult: 1.38 },

  // ── COMMERCIAL AIRLINE ─────────────────────────────────────────────────────
  { id: 'al_bizclass',  fleetId: 'airline', name: 'Business Class',    emoji: '💺', description: 'Lie-flat seats at 6× economy yields. Fills first every flight.',    cost: 500_000_000,   incomeMult: 1.28 },
  { id: 'al_loyalty',   fleetId: 'airline', name: 'Loyalty Miles',     emoji: '🏆', description: 'Frequent-flyer program drives repeat bookings and card fees.',       cost: 1_500_000_000, incomeMult: 1.32 },
  { id: 'al_cargo',     fleetId: 'airline', name: 'Cargo Hold Sales',  emoji: '📦', description: 'Sell belly cargo capacity. Pure margin on otherwise wasted space.', cost: 4_000_000_000, incomeMult: 1.36 },

  // ── CARGO AIRLINE ──────────────────────────────────────────────────────────
  { id: 'ca_sameday',   fleetId: 'cargo_airline', name: 'Same-Day Network',    emoji: '⚡', description: 'Next-flight-out premium. Time-critical shippers pay any price.', cost: 2_000_000_000,  incomeMult: 1.28 },
  { id: 'ca_customs',   fleetId: 'cargo_airline', name: 'Customs Fast-Track',  emoji: '🛃', description: 'Priority clearance eliminates costly ground delays.',           cost: 6_000_000_000,  incomeMult: 1.32 },
  { id: 'ca_drone',     fleetId: 'cargo_airline', name: 'Drone Last-Mile',     emoji: '🚁', description: 'Autonomous delivery drones eliminate ground handling entirely.', cost: 18_000_000_000, incomeMult: 1.40 },
];
