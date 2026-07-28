export type RiskLevel = 'low' | 'medium' | 'high' | 'extreme';
export type ContrabandCategory = 'smokes' | 'alcohol' | 'fuel' | 'counterfeit' | 'pharma' | 'weapons' | 'narcotics';

export interface ContrabandDef {
  id: string;
  name: string;
  emoji: string;
  category: ContrabandCategory;
  description: string;
  unit: string;           // "crates", "barrels", etc.
  basePrice: number;
  volatility: number;     // 0–1 price swing magnitude
  riskLevel: RiskLevel;
  heatPerUnit: number;    // heat added when buying 1 unit
  credPerSale: number;    // street cred gained per unit sold
  minCred: number;        // street cred required to access
  color: string;
}

export const CONTRABAND_CATALOG: ContrabandDef[] = [
  {
    id: 'cigarettes',
    name: 'Cigarette Crates',
    emoji: '🚬',
    category: 'smokes',
    description: 'Untaxed smokes smuggled across borders. Low risk, steady demand.',
    unit: 'crates',
    basePrice: 80,
    volatility: 0.06,
    riskLevel: 'low',
    heatPerUnit: 0.4,
    credPerSale: 0.2,
    minCred: 0,
    color: '#F59E0B',
  },
  {
    id: 'alcohol',
    name: 'Black Label Spirits',
    emoji: '🥃',
    category: 'alcohol',
    description: 'Premium liquor bypassing import duties. Popular with clubs.',
    unit: 'cases',
    basePrice: 250,
    volatility: 0.09,
    riskLevel: 'low',
    heatPerUnit: 0.8,
    credPerSale: 0.4,
    minCred: 5,
    color: '#D97706',
  },
  {
    id: 'fuel',
    name: 'Stolen Fuel',
    emoji: '⛽',
    category: 'fuel',
    description: 'Siphoned industrial fuel. High demand from factories and transport.',
    unit: 'barrels',
    basePrice: 400,
    volatility: 0.14,
    riskLevel: 'medium',
    heatPerUnit: 1.5,
    credPerSale: 0.8,
    minCred: 15,
    color: '#EF4444',
  },
  {
    id: 'counterfeit',
    name: 'Counterfeit Cash',
    emoji: '💵',
    category: 'counterfeit',
    description: 'Near-perfect fakes. Risky to move but the margins are obscene.',
    unit: 'bundles',
    basePrice: 600,
    volatility: 0.12,
    riskLevel: 'medium',
    heatPerUnit: 3,
    credPerSale: 1.5,
    minCred: 25,
    color: '#10B981',
  },
  {
    id: 'pharma',
    name: 'Black Market Meds',
    emoji: '💊',
    category: 'pharma',
    description: 'Unregulated pharmaceuticals. Hospitals and dealers both buy.',
    unit: 'units',
    basePrice: 1_200,
    volatility: 0.18,
    riskLevel: 'high',
    heatPerUnit: 5,
    credPerSale: 2.5,
    minCred: 40,
    color: '#8B5CF6',
  },
  {
    id: 'weapons',
    name: 'Weapons Cache',
    emoji: '🔫',
    category: 'weapons',
    description: 'Military-grade hardware. Extremely dangerous, extremely profitable.',
    unit: 'caches',
    basePrice: 5_000,
    volatility: 0.22,
    riskLevel: 'high',
    heatPerUnit: 10,
    credPerSale: 6,
    minCred: 60,
    color: '#DC2626',
  },
  {
    id: 'narcotics',
    name: 'Narcotics Shipment',
    emoji: '💎',
    category: 'narcotics',
    description: 'Premium product. One shipment can change your life — or end it.',
    unit: 'shipments',
    basePrice: 25_000,
    volatility: 0.30,
    riskLevel: 'extreme',
    heatPerUnit: 20,
    credPerSale: 15,
    minCred: 80,
    color: '#7C3AED',
  },
];

export const RISK_COLOR: Record<RiskLevel, string> = {
  low:     '#10B981',
  medium:  '#F59E0B',
  high:    '#EF4444',
  extreme: '#7C3AED',
};

export function nextContrabandPrice(current: number, base: number, vol: number): number {
  const drift  = (Math.random() - 0.5) * 2 * vol;
  const revert = 0.04 * ((base - current) / base);
  const raw    = current * (1 + drift + revert);
  return Math.min(Math.max(base * 0.2, raw), base * 4);
}
