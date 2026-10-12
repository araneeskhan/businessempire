import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { RESEARCH_CATALOG } from '../data/research';
import { researchBenefits, researchProjectQuote, researchMultiplier, researchStrength } from '../data/researchProgress';
import { propertyCostDiscount, propertyUpgradeDiscount } from './slices/propertiesSlice';
import { fleetCostDiscount } from '../data/fleetWork';
import { invalidateDerivedCaches, incomePerSecondOf, transportIncomePerSecOf } from './derived';
const initial = useGameStore.getInitialState(), NOW = Date.UTC(2026, 9, 12, 12);
const state = () => useGameStore.getState();
const def = (id: string) => RESEARCH_CATALOG.find(r => r.id === id)!;
beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(NOW);
  useGameStore.setState({ ...initial, money: D(1e12), getDomesticIndustryBuffs: () => ({ techResearchDiscount: 0 } as any) }, true);
  invalidateDerivedCaches();
});
afterEach(() => { jest.useRealTimers(); useGameStore.setState(initial, true); invalidateDerivedCaches(); });
it('retains half the learned effect after boost expiry without stacking duplicates', () => {
  expect(researchStrength(NOW + 1000)).toBe(1); expect(researchStrength(NOW)).toBe(0.5);
  expect(researchMultiplier(1.1, NOW - 1)).toBeCloseTo(1.05);
  useGameStore.setState({ activeResearch: { id: 'accounting', completesAt: NOW } }); state().checkResearchComplete();
  expect(state().completedResearch).toEqual(['accounting']); state().checkResearchComplete();
  expect(state().completedResearch).toEqual(['accounting']);
});
it('uses the same quote for charges and project deadlines; refreshes cost 20% and take 25% of base', () => {
  const first = researchProjectQuote(def('accounting'), state());
  const cash = state().money; expect(state().startResearch('accounting')).toBe(true);
  expect(cash.subtract(state().money).toNumber()).toBe(first.cost);
  expect(state().activeResearch?.completesAt).toBe(NOW + first.durationMs);
  state().cancelResearch(); useGameStore.setState({ completedResearch: ['accounting'] });
  const refresh = researchProjectQuote(def('accounting'), state());
  expect(refresh.cost).toBe(first.cost * 0.2); expect(refresh.durationMs).toBe(first.durationMs * 0.25);
  const before = state().money; state().startResearch('accounting');
  expect(before.subtract(state().money).toNumber()).toBe(refresh.cost);
  expect(state().activeResearch?.completesAt).toBe(NOW + refresh.durationMs);
});
it('does not use property-buy discounts as R&D discounts or bypass prerequisites', () => {
  useGameStore.setState({ completedResearch: ['market_research'], activeBoosts: { market_research: NOW + 100000 } });
  expect(researchProjectQuote(def('accounting'), state()).cost).toBe(def('accounting').cost);
  expect(state().startResearch('singularity')).toBe(false);
});
it('retains property, upgrade and fleet discounts after boost expiry', () => {
  useGameStore.setState({ economicPhase: 'expansion', completedResearch: ['market_research', 'lean_ops', 'autonomous_fleet'] });
  expect(propertyCostDiscount(state())).toBeCloseTo(0.04);
  expect(propertyUpgradeDiscount(state())).toBeCloseTo(0.04);
  expect(fleetCostDiscount([], ['autonomous_fleet'], {})).toBeCloseTo(0.05);
});
it('keeps permanent property and fleet income while a refresh returns their full benefit', () => {
  useGameStore.setState({ ownedProperties: { apartment: { id: 'apartment', count: 1, upgradeLevel: 0, hasManager: false, nextCost: 100, upgradeCost: 100 } },
    ownedFleets: { taxi: { count: 1, level: 0, hasDriver: false } } });
  const base = incomePerSecondOf({ ...state(), transportIncomePerSec: () => 0 }).toNumber();
  const fleet = transportIncomePerSecOf(state());
  useGameStore.setState({ completedResearch: ['accounting', 'fleet_telematics'] });
  expect(incomePerSecondOf({ ...state(), transportIncomePerSec: () => 0 }).toNumber()).toBeCloseTo(base * 1.015);
  expect(transportIncomePerSecOf(state())).toBeCloseTo(fleet * 1.025);
  useGameStore.setState({ activeBoosts: { accounting: NOW + 1000, fleet_telematics: NOW + 1000 } });
  expect(incomePerSecondOf({ ...state(), transportIncomePerSec: () => 0 }).toNumber()).toBeCloseTo(base * 1.03);
  expect(transportIncomePerSecOf(state())).toBeCloseTo(fleet * 1.05);
});
it('describes retained numeric benefits directly from the actual research definition', () => {
  expect(researchBenefits(def('accounting'))).toBe('+1.5% income');
  expect(researchBenefits(def('market_research'))).toBe('-4% property costs');
});
