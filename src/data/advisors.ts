/**
 * The glyphs this catalogue is allowed to name — a local literal union rather
 * than importing `GlyphName`, so the data layer never points at a component
 * (same shape as `AvatarGlyph`).
 */
export type AdvisorGlyph =
  | 'crown' | 'ledger' | 'trending' | 'terminal' | 'shield'
  | 'contract' | 'brain' | 'research' | 'legal' | 'truck';

/**
 * ⚠️ `glyph`, not `emoji` — see the note on `GoalDef` in `data/goals.ts` for the
 * `createImageGameIcon` defect that removed the old field: a bitmap fitted at 2.4×
 * the requested size inside an unclipped box, ignoring the `color` prop, with
 * unmapped emoji collapsing onto one shared fallback.
 *
 * Per-ITEM, because the advisor list is one scrolling column of ten people and
 * the mark names the DISCIPLINE their `title` already states. No two may share a
 * glyph.
 */
export interface AdvisorDef {
  id: string;
  name: string;
  title: string;
  glyph: AdvisorGlyph;
  cost: number;
  monthlySalary: number;      // deducted every 60s from money
  bonus: string;              // human-readable effect
  // Effect fields (applied cumulatively when hired)
  incomeMult?: number;        // multiplier on all property income
  costDiscount?: number;      // fraction reduction on property buy cost (0.15 = 15% off)
  upgradeDiscount?: number;   // fraction reduction on upgrade costs
  eventShield?: number;       // fraction reduction on negative event severity (0-1)
  researchDiscount?: number;  // fraction reduction on research costs
  subIncomeMult?: number;     // multiplier on sub-business income
  stockReturnBoost?: number;  // extra % on stock gains
  fleetIncomeMult?: number;   // multiplier on all fleet / transport income
  fleetCostDiscount?: number; // fraction reduction on fleet buy + upgrade costs
}

export const ADVISOR_CATALOG: AdvisorDef[] = [
  {
    id: 'ceo',
    name: 'Alexandra Chen',
    title: 'Chief Executive Officer',
    glyph: 'crown',
    cost: 500_000,
    monthlySalary: 10_000,
    bonus: '+3% income from all properties',
    incomeMult: 1.03,
  },
  {
    id: 'cfo',
    name: 'Marcus Webb',
    title: 'Chief Financial Officer',
    glyph: 'ledger',
    cost: 2_000_000,
    monthlySalary: 30_000,
    bonus: '-6% upgrade costs · -4% property buy costs',
    upgradeDiscount: 0.06,
    costDiscount: 0.04,
  },
  {
    id: 'cmo',
    name: 'Priya Sharma',
    title: 'Chief Marketing Officer',
    glyph: 'trending',
    cost: 1_000_000,
    monthlySalary: 20_000,
    bonus: '+8% sub-business income',
    subIncomeMult: 1.08,
  },
  {
    id: 'cto',
    name: 'Dr. Ivan Kozlov',
    title: 'Chief Technology Officer',
    glyph: 'terminal',
    cost: 5_000_000,
    monthlySalary: 60_000,
    bonus: '-10% research costs · +3% all income',
    researchDiscount: 0.10,
    incomeMult: 1.03,
  },
  {
    id: 'risk',
    name: 'Sofia Mendes',
    title: 'Chief Risk Officer',
    glyph: 'shield',
    cost: 3_000_000,
    monthlySalary: 40_000,
    bonus: 'Negative market events reduced by 18%',
    eventShield: 0.18,
  },
  {
    id: 'acquisitions',
    name: 'James Hartley',
    title: 'Head of Acquisitions',
    glyph: 'contract',
    cost: 10_000_000,
    monthlySalary: 120_000,
    bonus: '-6% property buy costs · +4% all income',
    costDiscount: 0.06,
    incomeMult: 1.04,
  },
  {
    id: 'economist',
    name: 'Dr. Yuki Tanaka',
    title: 'Chief Economist',
    glyph: 'brain',
    cost: 25_000_000,
    monthlySalary: 250_000,
    bonus: '+5% income at all times · negative market events reduced by 8%',
    incomeMult: 1.05,
    eventShield: 0.08,
  },
  {
    id: 'cdo',
    name: 'Amara Osei',
    title: 'Chief Data Officer',
    glyph: 'research',
    cost: 100_000_000,
    monthlySalary: 800_000,
    bonus: '+12% all income · +10% stock returns',
    incomeMult: 1.12,
    stockReturnBoost: 0.10,
  },
  {
    id: 'clo',
    name: 'Diego Reyes',
    title: 'Chief Logistics Officer',
    glyph: 'legal',
    cost: 8_000_000,
    monthlySalary: 90_000,
    bonus: '+12% fleet income · -6% fleet buy & upgrade costs',
    fleetIncomeMult: 1.12,
    fleetCostDiscount: 0.06,
  },
  {
    id: 'vp_transport',
    name: 'Mei Lin Zhou',
    title: 'VP of Transportation',
    glyph: 'truck',
    cost: 40_000_000,
    monthlySalary: 350_000,
    bonus: '+18% fleet income · +3% all income',
    fleetIncomeMult: 1.18,
    incomeMult: 1.03,
  },
];
