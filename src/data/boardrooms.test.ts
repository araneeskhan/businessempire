import { boardroomMarketEffect } from './boardrooms';

describe('boardroom policy market effects', () => {
  it('trades dividends for growth and stability', () => {
    const growth = boardroomMarketEffect('growth');
    const income = boardroomMarketEffect('income');
    expect(growth.drift).toBeGreaterThan(income.drift);
    expect(growth.volatilityMult).toBeLessThan(income.volatilityMult);
  });

  it('makes cash extraction riskier for share value', () => {
    const aggressive = boardroomMarketEffect('aggressive');
    expect(aggressive.drift).toBeLessThan(0);
    expect(aggressive.volatilityMult).toBeGreaterThan(1);
  });
});
