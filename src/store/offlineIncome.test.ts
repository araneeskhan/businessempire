import { calcOfflineIncome } from './gameStore';
import { PROPERTY_CATALOG, getMaintenanceRate } from '../data/properties';

describe('offline property income', () => {
  it.each(['apartment', 'airport', 'tech_megacorp'])('uses the live upgrade and manager baseline for %s', id => {
    const def = PROPERTY_CATALOG.find(p => p.id === id)!;
    const upgradeBase = id === 'tech_megacorp' ? 1.01 : id === 'airport' ? 1.02 : 1.04;
    const income = calcOfflineIncome({
      [id]: { id, count: 1, upgradeLevel: 3, hasManager: true, upgradeCost: 0, nextCost: 0 },
    }, {}, [], 1, 1);
    const expected = def.baseIncome * Math.pow(upgradeBase, 3) * 1.25
      * (1 - getMaintenanceRate(def.tier, 1));
    expect(income).toBeCloseTo(expected, 6);
  });
});
