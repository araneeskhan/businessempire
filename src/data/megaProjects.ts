import type { GlyphName, MaterialName } from '../components/ui3d';
import type { FinishedGoodId } from './industry';

export interface MegaProjectState {
  id: string;
  status: 'unstarted' | 'constructing' | 'completed';
  currentStage: number;
  stageStartedAt?: number;
  stageDurationMs?: number;
  protestTriggeredAtPct?: number;
  protestStatus?: 'none' | 'active' | 'cleared';
  protestStartedAt?: number;
}

export interface ProjectGoodsCost {
  goodId: FinishedGoodId;
  qty: number;
}

export interface ProjectStageDef {
  stageNumber: number;
  name: string;
  desc: string;
  cashCost: number;
  durationMs: number;
  goods: ProjectGoodsCost[];
}

export interface MegaProjectBuffsDef {
  fleetTransitDiscountPct?: number;       // e.g. 0.25 = 25% faster transit
  exportPriceBonusPct?: number;           // e.g. 0.15 = 15% higher export selling price
  airFleetIncomeBonusPct?: number;        // e.g. 0.20 = 20% higher air fleet income
  commercialIncomeBonusPct?: number;      // e.g. 0.10 = 10% higher commercial property income
  groundTransportDiscountPct?: number;    // e.g. 0.30 = 30% lower ground fleet maintenance
  residentialIncomeBonusPct?: number;     // e.g. 0.12 = 12% higher residential property income
  propertyMaintenanceDiscountPct?: number;// e.g. 0.20 = 20% lower property maintenance
  factoryDoubleProcChance?: number;       // e.g. 0.15 = 15% chance to double output without consuming extra raw goods
  takeoverReqDiscountPct?: number;        // e.g. 0.15 = 15% lower takeover shares requirement
  defensePayoutMultiplier?: number;       // e.g. 1.30 = 30% higher defense procurement payout
}

export interface MegaProjectDef {
  id: string;
  name: string;
  authority: string;
  desc: string;
  glyph: GlyphName;
  material: MaterialName;
  perkSummary: string;
  stages: ProjectStageDef[];
  buffs: MegaProjectBuffsDef;
}

export interface ProtestDef {
  /** The percentage of completion at which this protest triggers (0.1 to 0.9) */
  triggerPct: number;
  /** Fixed delay imposed if the protest is ignored (in milliseconds). The protest expires after this. */
  delayMs: number;
  /** PR Campaign cost (clean cash) to resolve instantly */
  prCost: number;
  /** PAC Capital cost to resolve instantly */
  pacCost: number;
  /** Heat gained by pushing through forcefully */
  heatCost: number;
  title: string;
  desc: string;
}

export const PROJECT_OPPOSITION: Record<string, Record<number, ProtestDef>> = {
  'deepwater_cargo_port': {
    1: { triggerPct: 0.3, delayMs: 15 * 60_000, prCost: 500_000, pacCost: 15, heatCost: 20, title: 'Coastal Preservation Protest', desc: 'Activists are blocking dredging equipment over habitat concerns.' },
    2: { triggerPct: 0.5, delayMs: 45 * 60_000, prCost: 1_500_000, pacCost: 25, heatCost: 35, title: 'Union Strike', desc: 'Crane operators are refusing to automate without severe severance guarantees.' },
  },
  'metro_airport_terminal': {
    2: { triggerPct: 0.4, delayMs: 60 * 60_000, prCost: 2_000_000, pacCost: 20, heatCost: 25, title: 'Noise Ordinance Dispute', desc: 'Suburban coalitions have won an injunction stopping overnight concrete pours.' },
  },
  'highspeed_maglev_rail': {
    1: { triggerPct: 0.25, delayMs: 30 * 60_000, prCost: 1_200_000, pacCost: 20, heatCost: 30, title: 'Eminent Domain Lawsuit', desc: 'Local residents are chaining themselves to excavators.' },
    3: { triggerPct: 0.7, delayMs: 90 * 60_000, prCost: 4_000_000, pacCost: 40, heatCost: 45, title: 'Electromagnetic Field Panic', desc: 'A viral conspiracy theory about the maglev tracks has mobilized a blockade.' },
  },
  'clean_energy_supergrid': {
    2: { triggerPct: 0.6, delayMs: 45 * 60_000, prCost: 2_500_000, pacCost: 30, heatCost: 20, title: 'Grid Expropriation Unrest', desc: 'Independent power operators are rallying to halt your monopoly expansion.' },
  },
  'orbital_launch_complex': {
    3: { triggerPct: 0.4, delayMs: 120 * 60_000, prCost: 10_000_000, pacCost: 50, heatCost: 50, title: 'National Security Injunction', desc: 'Federal watchdogs are trying to freeze launch telemetry testing.' },
  }
};

export const MEGA_PROJECTS_CATALOG: Record<string, MegaProjectDef> = {
  deepwater_cargo_port: {
    id: 'deepwater_cargo_port',
    name: 'Apex Deepwater Cargo Port',
    authority: 'Maritime Freight & Terminal Concession',
    desc: 'Deepen maritime channels and construct gantry crane docks to monopolize ocean trade.',
    glyph: 'globe',
    material: 'teal',
    perkSummary: '-25% freight transit duration & +15% factory export prices.',
    buffs: {
      fleetTransitDiscountPct: 0.25,
      exportPriceBonusPct: 0.15,
    },
    stages: [
      {
        stageNumber: 1,
        name: 'Channel Dredging & Seawall',
        desc: 'Excavate the harbor basin and reinforce breakwater barriers with heavy steel reinforcement.',
        cashCost: 4_000_000,
        durationMs: 45 * 60 * 1000, // 45 minutes
        goods: [
          { goodId: 'steel', qty: 250 },
          { goodId: 'refined_fuel', qty: 120 },
        ],
      },
      {
        stageNumber: 2,
        name: 'Automated Container Gantries',
        desc: 'Install microprocessor-guided electric crane terminals and multi-track freight rail junctions.',
        cashCost: 10_000_000,
        durationMs: 2 * 60 * 60 * 1000, // 2 hours
        goods: [
          { goodId: 'steel', qty: 400 },
          { goodId: 'microchips', qty: 180 },
        ],
      },
      {
        stageNumber: 3,
        name: 'Deepwater Berths & Bunkering',
        desc: 'Commission dedicated supertanker berths, synthetic fuel pipelines, and customs depots.',
        cashCost: 20_000_000,
        durationMs: 3.5 * 60 * 60 * 1000, // 3.5 hours
        goods: [
          { goodId: 'steel', qty: 500 },
          { goodId: 'refined_fuel', qty: 300 },
          { goodId: 'microchips', qty: 200 },
        ],
      },
    ],
  },

  metro_airport_terminal: {
    id: 'metro_airport_terminal',
    name: 'Metropolitan International Hub',
    authority: 'Regional SkyHarbor Concession',
    desc: 'Build a next-generation international air terminal with automated freight logistics.',
    glyph: 'plane',
    material: 'blue',
    perkSummary: '+20% air fleet earnings & +10% commercial property income.',
    buffs: {
      airFleetIncomeBonusPct: 0.20,
      commercialIncomeBonusPct: 0.10,
    },
    stages: [
      {
        stageNumber: 1,
        name: 'Runway Expansion & Hydrants',
        desc: 'Extend runway asphalt for wide-body cargo jets and lay synthetic fuel pipelines.',
        cashCost: 6_000_000,
        durationMs: 60 * 60 * 1000, // 1 hour
        goods: [
          { goodId: 'steel', qty: 300 },
          { goodId: 'refined_fuel', qty: 250 },
        ],
      },
      {
        stageNumber: 2,
        name: 'Hyper-Terminal Concourse',
        desc: 'Erect architecturally renowned steel arches and passenger boarding hubs.',
        cashCost: 15_000_000,
        durationMs: 2.5 * 60 * 60 * 1000, // 2.5 hours
        goods: [
          { goodId: 'steel', qty: 450 },
          { goodId: 'microchips', qty: 220 },
        ],
      },
      {
        stageNumber: 3,
        name: 'International Cargo Free-Zone',
        desc: 'Automate air freight handling and cold-chain pharmaceutical cargo storage.',
        cashCost: 28_000_000,
        durationMs: 4 * 60 * 60 * 1000, // 4 hours
        goods: [
          { goodId: 'microchips', qty: 350 },
          { goodId: 'pharmaceuticals', qty: 150 },
          { goodId: 'steel', qty: 350 },
        ],
      },
    ],
  },

  highspeed_maglev_rail: {
    id: 'highspeed_maglev_rail',
    name: 'High-Speed Maglev Transit Link',
    authority: 'Intercity Transit Concession',
    desc: 'Bore subterranean tunnels and construct frictionless magnetic levitation tracks.',
    glyph: 'rocket',
    material: 'gold',
    perkSummary: '-30% ground fleet maintenance & +12% residential property income.',
    buffs: {
      groundTransportDiscountPct: 0.30,
      residentialIncomeBonusPct: 0.12,
    },
    stages: [
      {
        stageNumber: 1,
        name: 'Underground Boring & Pylons',
        desc: 'Bore transit tunnels beneath the metropolis and erect high-tolerance guideway pylons.',
        cashCost: 8_000_000,
        durationMs: 1.5 * 60 * 60 * 1000, // 1.5 hours
        goods: [
          { goodId: 'steel', qty: 450 },
          { goodId: 'refined_fuel', qty: 150 },
        ],
      },
      {
        stageNumber: 2,
        name: 'Superconducting Stators & Grid',
        desc: 'Mount electromagnet stator packs and high-power microchip switching substations.',
        cashCost: 18_000_000,
        durationMs: 3 * 60 * 60 * 1000, // 3 hours
        goods: [
          { goodId: 'microchips', qty: 350 },
          { goodId: 'steel', qty: 300 },
        ],
      },
      {
        stageNumber: 3,
        name: 'Grand Central Commuter Station',
        desc: 'Build the grand central transit pavilion, connecting millions of daily commuters to your estates.',
        cashCost: 35_000_000,
        durationMs: 5 * 60 * 60 * 1000, // 5 hours
        goods: [
          { goodId: 'steel', qty: 550 },
          { goodId: 'microchips', qty: 280 },
          { goodId: 'pharmaceuticals', qty: 100 },
        ],
      },
    ],
  },

  clean_energy_supergrid: {
    id: 'clean_energy_supergrid',
    name: 'Clean-Tech Fusion Supergrid',
    authority: 'Municipal Energy Commission',
    desc: 'Replace legacy energy grids with compact fusion reactors and intelligent load balancing.',
    glyph: 'gear',
    material: 'green',
    perkSummary: '-20% property maintenance & 15% chance for factories to proc double output.',
    buffs: {
      propertyMaintenanceDiscountPct: 0.20,
      factoryDoubleProcChance: 0.15,
    },
    stages: [
      {
        stageNumber: 1,
        name: 'High-Voltage Subsea Distribution',
        desc: 'Lay armored subsea power conduits and high-capacity battery grid substations.',
        cashCost: 10_000_000,
        durationMs: 2 * 60 * 60 * 1000, // 2 hours
        goods: [
          { goodId: 'steel', qty: 350 },
          { goodId: 'microchips', qty: 200 },
        ],
      },
      {
        stageNumber: 2,
        name: 'Distributed Inverter Sub-Stations',
        desc: 'Equip municipal power nodes with intelligent load-dispatch microcontrollers.',
        cashCost: 22_000_000,
        durationMs: 3.5 * 60 * 60 * 1000, // 3.5 hours
        goods: [
          { goodId: 'microchips', qty: 450 },
          { goodId: 'refined_fuel', qty: 200 },
        ],
      },
      {
        stageNumber: 3,
        name: 'Tokamak Magnetic Confinement Core',
        desc: 'Commission a pilot fusion core, supplying endless clean electricity to city enterprises.',
        cashCost: 45_000_000,
        durationMs: 6 * 60 * 60 * 1000, // 6 hours
        goods: [
          { goodId: 'steel', qty: 500 },
          { goodId: 'microchips', qty: 450 },
          { goodId: 'munitions', qty: 250 },
        ],
      },
    ],
  },

  orbital_launch_complex: {
    id: 'orbital_launch_complex',
    name: 'Orbital Aerospace Launch Complex',
    authority: 'National Aerospace Administration',
    desc: 'The pinnacle of private industry: an equatorial rocket launch complex and satellite constellation.',
    glyph: 'terminal',
    material: 'purple',
    perkSummary: '+30% local arsenal supply output & -15% corporate takeover share requirement.',
    buffs: {
      defensePayoutMultiplier: 1.30,
      takeoverReqDiscountPct: 0.15,
    },
    stages: [
      {
        stageNumber: 1,
        name: 'Cryogenic Launch Pad & Trench',
        desc: 'Construct acoustic flame trench deflectors and cryogenic fuel tank reserves.',
        cashCost: 20_000_000,
        durationMs: 3 * 60 * 60 * 1000, // 3 hours
        goods: [
          { goodId: 'steel', qty: 500 },
          { goodId: 'refined_fuel', qty: 400 },
        ],
      },
      {
        stageNumber: 2,
        name: 'Payload Cleanroom & Integration',
        desc: 'Erect ultra-clean ISO-class payload integration hangars for deep-space payloads.',
        cashCost: 45_000_000,
        durationMs: 5 * 60 * 60 * 1000, // 5 hours
        goods: [
          { goodId: 'microchips', qty: 550 },
          { goodId: 'pharmaceuticals', qty: 250 },
          { goodId: 'steel', qty: 400 },
        ],
      },
      {
        stageNumber: 3,
        name: 'Defense Star-Link Constellation',
        desc: 'Deploy low-earth orbit military telemetry satellites to dominate global defense contracts.',
        cashCost: 85_000_000,
        durationMs: 8 * 60 * 60 * 1000, // 8 hours
        goods: [
          { goodId: 'microchips', qty: 700 },
          { goodId: 'munitions', qty: 450 },
          { goodId: 'refined_fuel', qty: 400 },
        ],
      },
    ],
  },
};

export const MEGA_PROJECTS_LIST = Object.values(MEGA_PROJECTS_CATALOG);
