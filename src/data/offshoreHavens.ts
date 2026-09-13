import type { GlyphName, MaterialName } from '../components/ui3d';

export type HavenId = 'panama' | 'caymans' | 'zurich' | 'monaco';

export interface OffshoreHavenDef {
  id: HavenId;
  name: string;
  country: string;
  entityType: string;
  desc: string;
  licenseFee: number;
  hourlyRetainer: number;
  secrecyScore: number;         // Percentage 0-100
  maxRoutingPct: number;        // Fraction 0.0 to 1.0 (e.g. 0.15 = 15%)
  vaultCap: number;             // Maximum cash allowed in this haven's vault
  hourlyVaultYieldPct: number;  // Hourly compound interest rate (e.g. 0.0025 = 0.25%/hr)
  glyph: GlyphName;
  material: MaterialName;
  flag: string;
  perkTitle: string;
  perkDesc: string;
  taxRateDiscountPct?: number;           // e.g. 0.10 = flat 10% cut to corporate tax rate
  irsAuditImmunity?: boolean;            // Immune to domestic IRS audit account freezes
  domesticGarnishmentImmunity?: boolean; // Protects transport & business yields from garnishment
  interpolRiskReductionPct?: number;     // e.g. 0.30 = 30% lower global suspicion growth
}

export const COUNSEL_RETAINER_COST = 1_500_000;      // Emergency international defense counsel fee
export const NOMINEE_DIRECTORS_COST = 750_000;       // Restructure shell ownership with nominee directors
export const INVESTIGATION_DURATION_MS = 20 * 60 * 1000; // 20 minutes inquest duration
export const BASE_SUSPICION_THRESHOLD = 100;

export const OFFSHORE_HAVENS_CATALOG: Record<HavenId, OffshoreHavenDef> = {
  panama: {
    id: 'panama',
    name: 'Panama City',
    country: 'Republic of Panama',
    entityType: 'Private Interest Foundation (PIF)',
    desc: 'Bypasses standard probate and asset reporting through discretionary foundation statutes established under Law 25.',
    licenseFee: 2_500_000,
    hourlyRetainer: 3_500,
    secrecyScore: 60,
    maxRoutingPct: 0.15,
    vaultCap: 25_000_000,
    hourlyVaultYieldPct: 0.0015, // 0.15% per hour
    glyph: 'property',
    material: 'blue',
    flag: '🇵🇦',
    perkTitle: 'Maritime & Transit Protection',
    perkDesc: 'Protects commercial logistics revenues from municipal attachment. Low setup overhead.',
  },
  caymans: {
    id: 'caymans',
    name: 'George Town',
    country: 'Cayman Islands (UK)',
    entityType: 'Exempted Segregated Portfolio (SPC)',
    desc: 'Isolates distinct corporate balance sheets into segregated cells with statutory zero corporate tax liability.',
    licenseFee: 7_500_000,
    hourlyRetainer: 8_500,
    secrecyScore: 80,
    maxRoutingPct: 0.30,
    vaultCap: 75_000_000,
    hourlyVaultYieldPct: 0.0025, // 0.25% per hour
    glyph: 'globe',
    material: 'teal',
    flag: '🇰🇾',
    perkTitle: '10% Corporate Tax Slash',
    perkDesc: 'Applies an additional statutory 10% deduction directly to your effective federal tax rate.',
    taxRateDiscountPct: 0.10,
  },
  zurich: {
    id: 'zurich',
    name: 'Zurich',
    country: 'Swiss Confederation',
    entityType: 'Numbered Banking Trust',
    desc: 'Fortified institutional vaults protected under Swiss Federal Banking Secrecy Article 47 and civil banking discretion.',
    licenseFee: 20_000_000,
    hourlyRetainer: 25_000,
    secrecyScore: 95,
    maxRoutingPct: 0.45,
    vaultCap: 250_000_000,
    hourlyVaultYieldPct: 0.0040, // 0.40% per hour
    glyph: 'locked',
    material: 'gold',
    flag: '🇨🇭',
    perkTitle: 'IRS Freeze Immunity',
    perkDesc: 'Swiss deposits and interest yields remain 100% accessible even during domestic IRS audits or freezes.',
    irsAuditImmunity: true,
  },
  monaco: {
    id: 'monaco',
    name: 'Monte Carlo',
    country: 'Principality of Monaco',
    entityType: 'Hereditary Family Office (S.A.M.)',
    desc: 'Bespoke sovereign wealth administration shielded under sovereign princely decree with zero withholding taxes.',
    licenseFee: 50_000_000,
    hourlyRetainer: 60_000,
    secrecyScore: 99,
    maxRoutingPct: 0.60,
    vaultCap: 1_000_000_000, // $1 Billion
    hourlyVaultYieldPct: 0.0050, // 0.50% per hour
    glyph: 'crown',
    material: 'purple',
    flag: '🇲🇨',
    perkTitle: 'Sovereign Garnishment Immunity',
    perkDesc: 'Complete shield from civil garnishments and garnishment orders. Decreases global suspicion generation by 30%.',
    domesticGarnishmentImmunity: true,
    interpolRiskReductionPct: 0.30,
  },
};

export const OFFSHORE_HAVENS_LIST: OffshoreHavenDef[] = Object.values(OFFSHORE_HAVENS_CATALOG);

export const BASE_REPATRIATION_FEE_PCT = 0.25;     // 25% wire fee
export const DISCRETION_BONUS_DISCOUNT_PCT = 0.15; // 15% discount for 2+ havens
export const RECOVERY_PHASE_FEE_PCT = 0.05;        // Flat 5% fee during Recovery phase (Repatriation window)

// Treaty logic
export const TREATY_CYCLE_MS = 14 * 24 * 60 * 60 * 1000; // 14-day cycle
export const TREATY_EXPOSED_MS = 2 * 24 * 60 * 60 * 1000; // 2 days exposed per cycle

export function getHavenTreatyStatus(havenId: HavenId, now = Date.now()) {
  const ids = Object.keys(OFFSHORE_HAVENS_CATALOG) as HavenId[];
  const index = ids.indexOf(havenId);
  const offset = index * (TREATY_CYCLE_MS / ids.length);
  const timeInCycle = (now + offset) % TREATY_CYCLE_MS;
  const isExposed = timeInCycle < TREATY_EXPOSED_MS;
  const timeRemaining = isExposed ? (TREATY_EXPOSED_MS - timeInCycle) : (TREATY_CYCLE_MS - timeInCycle);
  return { isExposed, timeRemaining, timeInCycle };
}
