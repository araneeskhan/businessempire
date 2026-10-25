export interface FrontBusiness {
  id: string;
  name: string;
  emoji: string;
  description: string;
  flavour: string;
  tier: number;           // 0–3
  baseCost: number;
  upgradeCostMult: number;  // multiplier per level
  maxLevel: number;
  taxShieldPerHour: number;    // per level — hourly empire income sheltered from government tax
  earnedIncomePerDay: number;  // per level — actual cash the front generates
  launderCapPerDay: number;    // per level — dirty money that can pass through daily
  trustOnBuy: number;          // one-time trust boost when first purchased
  heatDecayBonus: number;      // additional heat decay per minute while owned (all levels)
  requiresTrust: number;       // minimum govTrust to purchase
}

export const FRONT_CATALOG: FrontBusiness[] = [
  {
    id: 'laundromat',
    name: 'Laundromat',
    emoji: '🧺',
    description: 'A coin-operated laundromat. Unremarkable, unglamorous, perfect.',
    flavour: '"Cash business. Machines break down. Inspector never asks questions."',
    tier: 0,
    baseCost: 8_000,
    upgradeCostMult: 2.2,
    maxLevel: 5,
    taxShieldPerHour: 500,
    earnedIncomePerDay: 4_000,
    launderCapPerDay:     20_000,
    trustOnBuy: 3,
    heatDecayBonus: 0.2,
    requiresTrust: 0,
  },
  {
    id: 'car_wash',
    name: 'Car Wash',
    emoji: '🚗',
    description: 'High volume, all cash. A classic.',
    flavour: '"$20 a car. 200 cars a day. Nobody counts that close."',
    tier: 0,
    baseCost: 35_000,
    upgradeCostMult: 2.4,
    maxLevel: 5,
    taxShieldPerHour: 2_000,
    earnedIncomePerDay: 15_000,
    launderCapPerDay:     80_000,
    trustOnBuy: 5,
    heatDecayBonus: 0.5,
    requiresTrust: 0,
  },
  {
    id: 'corner_store',
    name: 'Corner Store',
    emoji: '🏪',
    description: 'A convenience store in a busy district. Foot traffic is your cover.',
    flavour: '"Sells lottery tickets, cigarettes, and plausible deniability."',
    tier: 1,
    baseCost: 150_000,
    upgradeCostMult: 2.6,
    maxLevel: 5,
    taxShieldPerHour: 8_000,
    earnedIncomePerDay: 55_000,
    launderCapPerDay:     300_000,
    trustOnBuy: 7,
    heatDecayBonus: 1.0,
    requiresTrust: 10,
  },
  {
    id: 'restaurant',
    name: 'Restaurant',
    emoji: '🍽️',
    description: 'Upscale dining. Expensive, high-margin, and the books look immaculate.',
    flavour: '"Every city has a restaurant that prints money for someone. This one prints it for you."',
    tier: 1,
    baseCost: 750_000,
    upgradeCostMult: 2.8,
    maxLevel: 5,
    taxShieldPerHour: 40_000,
    earnedIncomePerDay: 280_000,
    launderCapPerDay:     1_500_000,
    trustOnBuy: 10,
    heatDecayBonus: 2.0,
    requiresTrust: 20,
  },
  {
    id: 'nightclub',
    name: 'Nightclub',
    emoji: '🎵',
    description: 'Cover charges, bottle service, and zero paper trail on busy nights.',
    flavour: '"The DJ costs $5K a night. The cash at the door covers it three times over."',
    tier: 2,
    baseCost: 5_000_000,
    upgradeCostMult: 3.0,
    maxLevel: 5,
    taxShieldPerHour: 200_000,
    earnedIncomePerDay: 1_700_000,
    launderCapPerDay:     9_000_000,
    trustOnBuy: 12,
    heatDecayBonus: 3.5,
    requiresTrust: 35,
  },
  {
    id: 'import_export',
    name: 'Import / Export Co.',
    emoji: '🚢',
    description: 'International trade. Complex invoicing. Auditors never understand it.',
    flavour: '"We import goods from 12 countries. None of those countries know it."',
    tier: 2,
    baseCost: 30_000_000,
    upgradeCostMult: 3.2,
    maxLevel: 5,
    taxShieldPerHour: 2_000_000,
    earnedIncomePerDay: 10_000_000,
    launderCapPerDay:     60_000_000,
    trustOnBuy: 15,
    heatDecayBonus: 6.0,
    requiresTrust: 50,
  },
  {
    id: 'property_group',
    name: 'Property Group',
    emoji: '🏢',
    description: 'A registered holding company for real estate. Institutional, credible.',
    flavour: '"They own buildings. They pay taxes on the buildings. Everything above board."',
    tier: 3,
    baseCost: 200_000_000,
    upgradeCostMult: 3.5,
    maxLevel: 5,
    taxShieldPerHour: 15_000_000,
    earnedIncomePerDay: 70_000_000,
    launderCapPerDay:     400_000_000,
    trustOnBuy: 20,
    heatDecayBonus: 10.0,
    requiresTrust: 65,
  },
];

export type CreditRating = 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'B' | 'CCC';

export function getCreditRating(trust: number): CreditRating {
  if (trust >= 90) return 'AAA';
  if (trust >= 75) return 'AA';
  if (trust >= 55) return 'A';
  if (trust >= 35) return 'BBB';
  if (trust >= 20) return 'BB';
  if (trust >= 8)  return 'B';
  return 'CCC';
}

export function getLoanRateModifier(rating: CreditRating): number {
  // Multiplier on interest rate — <1 = discount, >1 = surcharge
  const mods: Record<CreditRating, number> = {
    AAA: 0.75, AA: 0.85, A: 0.92, BBB: 1.0, BB: 1.15, B: 1.30, CCC: 1.50,
  };
  return mods[rating];
}

export function getTaxRate(trust: number): number {
  if (trust >= 60) return 0.07;   // Green — reward for compliance
  if (trust >= 30) return 0.10;   // Neutral — standard rate
  return 0.14;                     // Red — surcharge for evaders
}

export function getVaultInterestRate(trust: number): number {
  // Daily interest rate on legal vault
  if (trust >= 60) return 0.018;  // 1.8%/day
  if (trust >= 30) return 0.010;  // 1.0%/day
  return 0;                        // 0% — earns nothing (still openable, see below)
}

/**
 * Below this, the vault cannot be opened at all — deposits and withdrawals are
 * both refused (`depositToVault`/`withdrawFromVault` in legalTaxSlice).
 *
 * This is a SEPARATE threshold from earning 0% interest, which starts at trust
 * 30. Between 15 and 29 the vault still works, it just pays nothing. The Legal
 * screen used to print "0% (frozen)" across the whole 0–29 band and
 * "Vault inaccessible" in its tier table, both of which told a player at trust
 * 20 their money was locked away when they could withdraw it at any time.
 */
export const VAULT_ACCESS_MIN_TRUST = 15;

// Breakpoints (60/30) match getTaxRate/getVaultInterestRate exactly — these
// three functions describe the SAME three trust bands and must never disagree,
// or the UI ends up telling the player two different things about their own
// account (a real bug this fixed: the old 70/40/15 breakpoints here meant a
// player could be "MONITORED" by tax rate but "FLAGGED" by status label at the
// same trust value, rendered as contradictory colours on the same screen).
export const TRUST_STATUS = [
  { min: 60, label: 'COMPLIANT', color: '#10B981', bg: 'rgba(16,185,129,0.12)' },
  { min: 30, label: 'MONITORED', color: '#F59E0B', bg: 'rgba(245,158,11,0.12)' },
  { min: 0,  label: 'FLAGGED',   color: '#EF4444', bg: 'rgba(239,68,68,0.12)'  },
] as const;

/**
 * Deliberately NOT part of the searchable TRUST_STATUS array above. It used to
 * be array entry [3] with `min: 0`, which meant `.find(s => trust >= s.min)`
 * could return it for ANY low trust score — so an account sitting at, say,
 * trust 10 with `auditActive: false` displayed "UNDER AUDIT" as if a real
 * audit were underway. Keeping it out of the array makes that state reachable
 * ONLY through the explicit `auditActive` check below.
 */
const UNDER_AUDIT_STATUS = { min: 0, label: 'UNDER AUDIT', color: '#EF4444', bg: 'rgba(239,68,68,0.20)' } as const;

export function getTrustStatus(trust: number, auditActive: boolean) {
  if (auditActive) return UNDER_AUDIT_STATUS;
  return TRUST_STATUS.find(s => trust >= s.min) ?? TRUST_STATUS[TRUST_STATUS.length - 1];
}
