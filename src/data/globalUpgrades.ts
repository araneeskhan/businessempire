export interface GlobalUpgradeDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  multiplier: number;
}

export const GLOBAL_UPGRADES: GlobalUpgradeDef[] = [
  { id: 'better_contracts',   name: 'Better Contracts',     description: '+3% all income',   cost: 5_000,         multiplier: 1.03 },
  { id: 'efficient_ops',      name: 'Efficient Operations', description: '+5% all income',   cost: 75_000,        multiplier: 1.05 },
  { id: 'advanced_analytics', name: 'Advanced Analytics',   description: '+7% all income',   cost: 1_000_000,     multiplier: 1.07 },
  { id: 'ai_management',      name: 'AI Management',        description: '+9% all income',   cost: 15_000_000,    multiplier: 1.09 },
  { id: 'monopoly_power',     name: 'Monopoly Power',       description: '+12% all income',  cost: 250_000_000,   multiplier: 1.12 },
  { id: 'quantum_finance',    name: 'Quantum Finance',      description: '+15% all income',  cost: 5_000_000_000, multiplier: 1.15 },
];
