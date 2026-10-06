import type { GlyphName, MaterialName } from '../components/ui3d';

export type DividendPolicy = 'growth' | 'income' | 'aggressive';

export function boardroomTakeoverShares(baseShares: number, cloutDiscount = 0, projectDiscount = 0): number {
  const discount = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(0.8, value)) : 0;
  return Math.max(1, Math.floor(baseShares * (1 - discount(cloutDiscount)) * (1 - discount(projectDiscount))));
}

export function boardroomMarketEffect(policy: DividendPolicy): { drift: number; volatilityMult: number } {
  if (policy === 'growth') return { drift: 0.004, volatilityMult: 0.9 };
  if (policy === 'aggressive') return { drift: -0.003, volatilityMult: 1.4 };
  return { drift: 0, volatilityMult: 1 };
}

export interface BoardroomDef {
  stockId: string;
  totalShares: number;
  takeoverReqShares: number; // 51% of totalShares
  perkKey: string;
  perkTitle: string;
  perkDesc: string;
  glyph: GlyphName;
  material: MaterialName;
}

export const BOARDROOM_CATALOG: Record<string, BoardroomDef> = {
  BIZX: {
    stockId: 'BIZX',
    totalShares: 100_000,
    takeoverReqShares: 51_000,
    perkKey: 'bizx_exec_discount',
    perkTitle: 'Executive Synergy',
    perkDesc: '-10% Property manager hiring costs',
    glyph: 'legal',
    material: 'green',
  },
  REAI: {
    stockId: 'REAI',
    totalShares: 75_000,
    takeoverReqShares: 38_250,
    perkKey: 'reai_development_grant',
    perkTitle: 'Zoning Fast-Track',
    perkDesc: '-5% Real estate property upgrade costs',
    glyph: 'property',
    material: 'blue',
  },
  FINX: {
    stockId: 'FINX',
    totalShares: 60_000,
    takeoverReqShares: 30_600,
    perkKey: 'finx_vault_yield',
    perkTitle: 'Prime Custody Yield',
    perkDesc: '+0.5% Annualized legal vault interest rate',
    glyph: 'money',
    material: 'gold',
  },
  LUXE: {
    stockId: 'LUXE',
    totalShares: 50_000,
    takeoverReqShares: 25_500,
    perkKey: 'luxe_reputation_aura',
    perkTitle: 'Prestige Endorsement',
    perkDesc: '+5% Reputation earned from all achievements and milestones',
    glyph: 'gem',
    material: 'pink',
  },
  MEGA: {
    stockId: 'MEGA',
    totalShares: 40_000,
    takeoverReqShares: 20_400,
    perkKey: 'mega_logistics_hub',
    perkTitle: 'Bulk Warehousing',
    perkDesc: '+25% Warehouse capacity for industrial manufacturing',
    glyph: 'gear',
    material: 'orange',
  },
  TECH: {
    stockId: 'TECH',
    totalShares: 30_000,
    takeoverReqShares: 15_300,
    perkKey: 'tech_quantum_compute',
    perkTitle: 'R&D Acceleration',
    perkDesc: '-12% Research and technology development duration',
    glyph: 'terminal',
    material: 'blue',
  },
  GOLD: {
    stockId: 'GOLD',
    totalShares: 45_000,
    takeoverReqShares: 22_950,
    perkKey: 'gold_bullion_reserve',
    perkTitle: 'Sovereign Bullion Reserve',
    perkDesc: 'Unlocks a free Gold Coin claim every 48 hours',
    glyph: 'coins',
    material: 'gold',
  },
  SKYH: {
    stockId: 'SKYH',
    totalShares: 35_000,
    takeoverReqShares: 17_850,
    perkKey: 'skyh_aviation_fuel',
    perkTitle: 'Aero Fleet Fuel Subsidy',
    perkDesc: '-20% Route maintenance and fuel costs for air transportation',
    glyph: 'plane',
    material: 'teal',
  },
  STRS: {
    stockId: 'STRS',
    totalShares: 20_000,
    takeoverReqShares: 10_200,
    perkKey: 'strs_satellite_recon',
    perkTitle: 'Orbital Reconnaissance',
    perkDesc: '+10% Military espionage scout accuracy against rival bases',
    glyph: 'star',
    material: 'purple',
  },
  XBIT: {
    stockId: 'XBIT',
    totalShares: 150_000,
    takeoverReqShares: 76_500,
    perkKey: 'xbit_crypto_mixer',
    perkTitle: 'Decentralized Washing',
    perkDesc: '+15% Daily laundering capacity through front businesses',
    glyph: 'mask',
    material: 'orange',
  },
};

export const DIVIDEND_POLICIES: Record<DividendPolicy, { label: string; ratePerHour: number; desc: string }> = {
  growth: {
    label: 'Capital Growth',
    ratePerHour: 0.001, // 0.1% per hour
    desc: 'Lower cash payouts. Adds upward price pressure and steadier trading.',
  },
  income: {
    label: 'Balanced Dividends',
    ratePerHour: 0.0035, // 0.35% per hour
    desc: 'Balanced cash payouts with no change to share price behavior.',
  },
  aggressive: {
    label: 'Aggressive Cash Drain',
    ratePerHour: 0.006, // 0.6% per hour
    desc: 'Higher cash payouts. Adds downward price pressure and sharper swings.',
  },
};
