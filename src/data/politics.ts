import type { GlyphName, MaterialName } from '../components/ui3d';

export interface LegislativeBillDef {
  id: string;
  title: string;
  desc: string;
  durationMs: number;
  glyph: GlyphName;
  material: MaterialName;
  taxCutPct?: number;                // e.g. 0.15 = 15% lower tax bill
  defensePayoutMultiplier?: number;  // e.g. state weapon procurement subsidies
  suspicionReductionPct?: number;    // e.g. 0.25 = 25% lower suspicion accumulation
  transportRouteDiscount?: number;   // e.g. 0.20 = 20% lower route activation/fleet costs
}

export interface CandidateDef {
  id: string;
  name: string;
  title: string;
  party: string;
  platform: string;
  glyph: GlyphName;
  material: MaterialName;
  promisedBillId: string;
}

export const LEGISLATIVE_BILLS: Record<string, LegislativeBillDef> = {
  tax_deregulation_act: {
    id: 'tax_deregulation_act',
    title: 'Capital Stimulus & Tax Relief Act',
    desc: 'Reduces all federal corporate tax bills by 15% across all property brackets.',
    durationMs: 2 * 60 * 60 * 1000, // 2 hours
    glyph: 'money',
    material: 'gold',
    taxCutPct: 0.15,
  },
  defense_procurement_pact: {
    id: 'defense_procurement_pact',
    title: 'Defense Readiness Procurement Bill',
    desc: 'Government contracts purchase surplus Army Munitions, yielding +$12 per military supply unit in background cash grants.',
    durationMs: 2 * 60 * 60 * 1000,
    glyph: 'crosshair',
    material: 'red',
    defensePayoutMultiplier: 1.25,
  },
  free_enterprise_charter: {
    id: 'free_enterprise_charter',
    title: 'National Trade & Route Subsidy',
    desc: 'Provides a 20% federal subsidy on fleet acquisition and transportation route maintenance.',
    durationMs: 2 * 60 * 60 * 1000,
    glyph: 'plane',
    material: 'blue',
    transportRouteDiscount: 0.20,
  },
  civil_liberties_amendment: {
    id: 'civil_liberties_amendment',
    title: 'Financial Privacy Protection Order',
    desc: 'Restricts federal financial oversight, reducing suspicion buildup from front businesses by 30%.',
    durationMs: 2 * 60 * 60 * 1000,
    glyph: 'shield',
    material: 'purple',
    suspicionReductionPct: 0.30,
  },
};

export const CANDIDATE_PAIRS: [CandidateDef, CandidateDef][] = [
  [
    {
      id: 'marcus_vance',
      name: 'Marcus Vance',
      title: 'Senator',
      party: 'Pro-Enterprise Coalition',
      platform: 'Tax cuts, private market incentives, and deregulation of major industrial conglomerates.',
      glyph: 'trophy',
      material: 'gold',
      promisedBillId: 'tax_deregulation_act',
    },
    {
      id: 'evelyn_cross',
      name: 'Evelyn Cross',
      title: 'Councilor',
      party: 'National Defense Bloc',
      platform: 'Increased military readiness spending, infrastructure expansion, and defense manufacturing subsidies.',
      glyph: 'shield',
      material: 'red',
      promisedBillId: 'defense_procurement_pact',
    },
  ],
  [
    {
      id: 'victor_sterling',
      name: 'Victor Sterling',
      title: 'Governor',
      party: 'Commerce Federation',
      platform: 'Federal logistics funding, global trade expansion, and transportation route grants.',
      glyph: 'plane',
      material: 'blue',
      promisedBillId: 'free_enterprise_charter',
    },
    {
      id: 'helena_reyes',
      name: 'Helena Reyes',
      title: 'Comptroller',
      party: 'Civil Oversight Union',
      platform: 'Private business protections, reduced intrusive investigations, and commercial privacy guarantees.',
      glyph: 'key',
      material: 'purple',
      promisedBillId: 'civil_liberties_amendment',
    },
  ],
];

export const CAMPAIGN_DONATION_TIERS = [
  { tier: 1, amount: 100_000, pollingBonus: 15, label: '$100K Political PAC' },
  { tier: 2, amount: 1_000_000, pollingBonus: 35, label: '$1M Super-PAC Fund' },
  { tier: 3, amount: 5_000_000, pollingBonus: 60, label: '$5M National Lobby' },
];

export const ELECTION_CYCLE_MS = 2 * 60 * 60 * 1000; // 2 hours per election

export type PoliticalFaction = 'reform' | 'establishment';

export interface PacWaiverDef {
  id: string;
  title: string;
  desc: string;
  faction: PoliticalFaction | 'neutral';
  unlockCost: number;
  upkeepCap: number; // Political Capital drained per hour
}

export const PAC_WAIVERS: PacWaiverDef[] = [
  { id: 'sec_shield', title: 'SEC Shield', desc: 'Protects from market manipulation audits.', faction: 'establishment', unlockCost: 5_000_000, upkeepCap: 50 },
  { id: 'audit_exemption', title: 'Audit Exemption', desc: 'Bypasses standard financial reviews.', faction: 'establishment', unlockCost: 8_000_000, upkeepCap: 75 },
  { id: 'green_subsidy', title: 'Green Tech Subsidy', desc: 'Lowers energy maintenance costs.', faction: 'reform', unlockCost: 3_000_000, upkeepCap: 40 },
  { id: 'labor_waiver', title: 'Labor Regulation Waiver', desc: 'Reduces wage overhead.', faction: 'neutral', unlockCost: 1_000_000, upkeepCap: 20 },
];

export const EXPOSURE_TICK_RATE = 10; // Exposure points gained per hour if both SEC Shield & Audit Exemption are active
export const SCANDAL_COOLDOWN_MS = 2 * 60 * 60 * 1000;
