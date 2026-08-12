export interface AdvisorDef {
  id: string;
  name: string;
  title: string;
  emoji: string;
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
    emoji: '👩‍💼',
    cost: 500_000,
    monthlySalary: 10_000,
    bonus: '+5% income from all properties',
    incomeMult: 1.05,
  },
  {
    id: 'cfo',
    name: 'Marcus Webb',
    title: 'Chief Financial Officer',
    emoji: '🧮',
    cost: 2_000_000,
    monthlySalary: 30_000,
    bonus: '-8% upgrade costs · -6% property buy costs',
    upgradeDiscount: 0.08,
    costDiscount: 0.06,
  },
  {
    id: 'cmo',
    name: 'Priya Sharma',
    title: 'Chief Marketing Officer',
    emoji: '📣',
    cost: 1_000_000,
    monthlySalary: 20_000,
    bonus: '+12% sub-business income',
    subIncomeMult: 1.12,
  },
  {
    id: 'cto',
    name: 'Dr. Ivan Kozlov',
    title: 'Chief Technology Officer',
    emoji: '🔬',
    cost: 5_000_000,
    monthlySalary: 60_000,
    bonus: '-15% research costs · +4% all income',
    researchDiscount: 0.15,
    incomeMult: 1.04,
  },
  {
    id: 'risk',
    name: 'Sofia Mendes',
    title: 'Chief Risk Officer',
    emoji: '🛡️',
    cost: 3_000_000,
    monthlySalary: 40_000,
    bonus: 'Negative market events reduced by 25%',
    eventShield: 0.25,
  },
  {
    id: 'acquisitions',
    name: 'James Hartley',
    title: 'Head of Acquisitions',
    emoji: '🤝',
    cost: 10_000_000,
    monthlySalary: 120_000,
    bonus: '-10% property buy costs · +6% all income',
    costDiscount: 0.10,
    incomeMult: 1.06,
  },
  {
    id: 'economist',
    name: 'Dr. Yuki Tanaka',
    title: 'Chief Economist',
    emoji: '📈',
    cost: 25_000_000,
    monthlySalary: 250_000,
    bonus: '+8% income at all times · negative market events reduced by 12%',
    incomeMult: 1.08,
    eventShield: 0.12,
  },
  {
    id: 'cdo',
    name: 'Amara Osei',
    title: 'Chief Data Officer',
    emoji: '🧠',
    cost: 100_000_000,
    monthlySalary: 800_000,
    bonus: '+30% all income · +15% stock returns',
    incomeMult: 1.30,
    stockReturnBoost: 0.15,
  },
  {
    id: 'clo',
    name: 'Diego Reyes',
    title: 'Chief Logistics Officer',
    emoji: '🚛',
    cost: 8_000_000,
    monthlySalary: 90_000,
    bonus: '+20% fleet income · -10% fleet buy & upgrade costs',
    fleetIncomeMult: 1.20,
    fleetCostDiscount: 0.10,
  },
  {
    id: 'vp_transport',
    name: 'Mei Lin Zhou',
    title: 'VP of Transportation',
    emoji: '✈️',
    cost: 40_000_000,
    monthlySalary: 350_000,
    bonus: '+35% fleet income · +5% all income',
    fleetIncomeMult: 1.35,
    incomeMult: 1.05,
  },
];
