export interface LoanTierDef {
  id: string;
  name: string;
  description: string;
  emoji: string;
  netWorthRatio: number;   // fraction of net worth you can borrow
  interestRate: number;    // e.g. 0.25 = 25% interest
  color: string;
}

export interface ActiveLoan {
  id: string;
  tierId: string;
  principal: number;
  totalDue: number;        // principal * (1 + interestRate) — fixed at borrow time
  takenAt: number;
}

export const LOAN_TIERS: LoanTierDef[] = [
  {
    id: 'quick',
    name: 'Quick Cash',
    description: 'Fast injection, high interest',
    emoji: '💳',
    netWorthRatio: 0.10,
    interestRate: 0.30,
    color: '#4CAF50',
  },
  {
    id: 'standard',
    name: 'Business Loan',
    description: 'Balanced terms for growth',
    emoji: '🏦',
    netWorthRatio: 0.25,
    interestRate: 0.20,
    color: '#2196F3',
  },
  {
    id: 'premium',
    name: 'Investment Capital',
    description: 'Maximum funds, best rate',
    emoji: '💎',
    netWorthRatio: 0.50,
    interestRate: 0.12,
    color: '#9C27B0',
  },
];
