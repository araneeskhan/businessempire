import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { invalidateDerivedCaches } from './derived';
import { CITY_CAMPAIGN, CITY_PLANS, cityPlanQuote, cityPlanTargets, freshCityLife, normalizeCityLife, citySupplyLines, cityStoryQuote } from '../data/cityLife';
import { newDistrictState } from '../data/livingDistricts';
import { migrateSave, ensureStateShape, SAVE_VERSION } from './saveMigration';
import { extractGameSave } from './saveSchema';
import { makeRivalPlan } from '../data/rivalStrategies';
import { planLivingCity } from '../components/city/livingCityLayout';

const NOW = Date.UTC(2026, 9, 13, 12), initial = useGameStore.getInitialState(), state = () => useGameStore.getState();
const property = (id = 'apartment', condition = 100) => ({ id, count: 1, upgradeLevel: 0, hasManager: false, condition, carePolicy: 'reactive' as const, upgradeCost: 100, nextCost: 100 });
beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(NOW);
  useGameStore.setState({ ...initial, money: D(1e9), ownedProperties: { apartment: property() }, cityLife: freshCityLife(),
    warehouseStock: { steel: 1000, refined_fuel: 1000, microchips: 1000 }, livingDistricts: { civic_quarter: newDistrictState() } }, true);
  invalidateDerivedCaches();
});
afterEach(() => { useGameStore.setState(initial, true); jest.useRealTimers(); invalidateDerivedCaches(); });
it('migrates old saves without changing balances, inventory or ownership', () => {
  const save = extractGameSave(state()); delete save.cityLife;
  const migrated = ensureStateShape(migrateSave(save, 42));
  expect(migrated.saveVersion).toBe(SAVE_VERSION);
  expect(migrated.cityLife).toEqual(freshCityLife());
  expect(migrated.money).toEqual(save.money); expect(migrated.ownedProperties).toEqual(save.ownedProperties);
  expect(migrated.warehouseStock).toEqual(save.warehouseStock);
});
it('customizes only owned districts and rejects invalid names or architecture', () => {
  expect(state().customizeCityDistrict('civic_quarter', 'Harbor Commons', 'glass').ok).toBe(true);
  expect(state().cityLife.districts.civic_quarter).toMatchObject({ name: 'Harbor Commons', style: 'glass' });
  expect(state().customizeCityDistrict('financial_hub', 'Empty', 'garden').ok).toBe(false);
  expect(state().customizeCityDistrict('civic_quarter', 'x'.repeat(33), 'glass').ok).toBe(false);
  expect(state().customizeCityDistrict('civic_quarter', 'bad\u0000name', 'glass').ok).toBe(false);
  expect(state().customizeCityDistrict('civic_quarter', 'Good', 'invalid' as any).ok).toBe(false);
});
it('commits real cash and goods once, then completes the masterplan exactly once', () => {
  const quote = cityPlanQuote(state().cityLife, state().ownedProperties, 'civic_quarter', 'community'), before = state().money;
  expect(state().commissionCityPlan('civic_quarter', 'community').ok).toBe(true);
  expect(state().money.toNumber()).toBeCloseTo(before.toNumber() - quote.cost);
  expect(state().warehouseStock.steel).toBe(1000 - quote.qty);
  expect(cityPlanTargets(state().cityLife, 'civic_quarter')).toEqual({});
  expect(state().commissionCityPlan('civic_quarter', 'community').ok).toBe(false);
  state().tickCityLife(NOW + quote.durationMs - 1); expect(state().cityLife.districts.civic_quarter?.plan).toBeNull();
  state().tickCityLife(NOW + quote.durationMs); expect(cityPlanTargets(state().cityLife, 'civic_quarter')).toEqual(CITY_PLANS.community.target);
  const life = state().cityLife; state().tickCityLife(NOW + quote.durationMs + 1); expect(state().cityLife).toBe(life);
});
it('rejects unaffordable plans, missing goods and unknown actions without partial spending', () => {
  useGameStore.setState({ money: D(0) });
  expect(state().commissionCityPlan('civic_quarter', 'community').ok).toBe(false);
  useGameStore.setState({ money: D(100_000), warehouseStock: {} });
  expect(state().commissionCityPlan('civic_quarter', 'community').ok).toBe(false);
  expect(state().commissionCityPlan('civic_quarter', '__proto__' as any).ok).toBe(false);
  expect(state().money.toNumber()).toBe(100_000); expect(state().cityLife.headlines).toEqual([]);
});
it('requires research for expansion and caps masterplan development at three', () => {
  expect(state().commissionCityPlan('civic_quarter', 'community').ok).toBe(true);
  jest.setSystemTime(NOW + 180_000); state().tickCityLife();
  expect(state().commissionCityPlan('civic_quarter', 'community').ok).toBe(false);
  useGameStore.setState({ completedResearch: ['accounting'] });
  expect(state().commissionCityPlan('civic_quarter', 'community').ok).toBe(true);
  jest.setSystemTime(NOW + 180_000 + 360_000); state().tickCityLife();
  expect(state().commissionCityPlan('civic_quarter', 'community').ok).toBe(true);
  jest.setSystemTime(NOW + 180_000 + 360_000 + 540_000); state().tickCityLife();
  expect(state().cityLife.districts.civic_quarter?.level).toBe(3);
  expect(state().commissionCityPlan('civic_quarter', 'community').ok).toBe(false);
});
it('replaces rather than stacks a district identity', () => {
  state().commissionCityPlan('civic_quarter', 'community'); jest.setSystemTime(NOW + 180_000); state().tickCityLife();
  expect(state().commissionCityPlan('civic_quarter', 'logistics').ok).toBe(true);
  expect(cityPlanTargets(state().cityLife, 'civic_quarter')).toEqual(CITY_PLANS.community.target);
  jest.setSystemTime(NOW + 420_000); state().tickCityLife();
  expect(cityPlanTargets(state().cityLife, 'civic_quarter')).toEqual(CITY_PLANS.logistics.target);
  expect(state().cityLife.districts.civic_quarter?.level).toBe(1);
});
it('does not grant a completed project to a district sold while construction ran', () => {
  state().commissionCityPlan('civic_quarter', 'community'); useGameStore.setState({ ownedProperties: {} });
  state().tickCityLife(NOW + 180_000);
  expect(state().cityLife.districts.civic_quarter?.planning).toBeNull();
  expect(state().cityLife.districts.civic_quarter?.plan).toBeNull();
  expect(state().cityLife.headlines[0].title).toBe('District construction archived');
});
it('records decisions, trust and conditions and refuses duplicate or cross-district story choices', () => {
  expect(state().chooseCityStory('civic_quarter', 0, 'apprentices').ok).toBe(true);
  expect(state().cityLife.contacts.ivo.trust).toBe(62); expect(state().livingDistricts.civic_quarter?.morale).toBe(73);
  const money = state().money;
  expect(state().chooseCityStory('civic_quarter', 0, 'apprentices').ok).toBe(false);
  expect(state().chooseCityStory('civic_quarter', 1, 'shared').ok).toBe(false);
  jest.setSystemTime(NOW + 120_000);
  expect(state().chooseCityStory('financial_hub', 1, 'shared').ok).toBe(false);
  expect(state().money.eq(money)).toBe(true);
  expect(state().chooseCityStory('civic_quarter', 1, 'shared').ok).toBe(true);
  expect(state().warehouseStock.refined_fuel).toBe(992); expect(state().deliveryReputation).toBe(initial.deliveryReputation + 3);
});
it('offers a no-cash branch and produces one lasting landmark after the complete campaign', () => {
  useGameStore.setState({ money: D(0) });
  expect(state().chooseCityStory('civic_quarter', 0, 'lease').ok).toBe(true);
  expect(state().money.toNumber()).toBe(0); expect(state().cityLife.contacts.ivo.trust).toBe(44);
  useGameStore.setState({ money: D(1e9) });
  for (let i = 1; i < CITY_CAMPAIGN.length; i++) {
    jest.setSystemTime(NOW + i * 120_000);
    expect(state().chooseCityStory('civic_quarter', i, CITY_CAMPAIGN[i].choices[0].id).ok).toBe(true);
  }
  expect(state().cityLife.legacy).toHaveLength(1); expect(state().cityLife.legacy[0].title).toBe('Founders Commons');
  expect(state().chooseCityStory('civic_quarter', 8, 'people').ok).toBe(false);
  expect(state().cityLife.contacts.ivo.memories).toHaveLength(3);
});
it('repairs only committed property types, reduces rival pressure and enforces recovery cooldown', () => {
  useGameStore.setState({ ownedProperties: { apartment: property('apartment', 20) }, livingDistricts: { civic_quarter: { ...newDistrictState(), morale: 25 } },
    rivalStrategy: { ...state().rivalStrategy, pressure: { civic_quarter: 15 } } });
  expect(state().startCityRecovery('civic_quarter').ok).toBe(true);
  expect(state().startCityRecovery('civic_quarter').ok).toBe(false);
  useGameStore.setState({ ownedProperties: { ...state().ownedProperties, mall: property('mall', 10) } });
  state().tickCityLife(NOW + 180_000);
  expect(state().ownedProperties.apartment.condition).toBe(40); expect(state().ownedProperties.mall.condition).toBe(10);
  expect(state().livingDistricts.civic_quarter?.morale).toBe(33); expect(state().rivalStrategy.pressure.civic_quarter).toBe(9);
  state().tickCityLife(NOW + 180_001); expect(state().ownedProperties.apartment.condition).toBe(40);
  expect(state().startCityRecovery('civic_quarter').ok).toBe(false);
  expect(state().warehouseStock.steel).toBe(996);
});
it('rejects recovery for healthy or unowned districts and never clears legal debt', () => {
  useGameStore.setState({ legalDebt: 5000 });
  expect(state().startCityRecovery('civic_quarter').ok).toBe(false);
  expect(state().startCityRecovery('innovation_belt').ok).toBe(false); expect(state().legalDebt).toBe(5000);
});
it('keeps district plans bounded and changes the next rival strategy', () => {
  expect(makeRivalPlan(0, 'civic_quarter', 10, 0, NOW, undefined, 'logistics').kind).toBe('contracts');
  expect(makeRivalPlan(0, 'civic_quarter', 10, 0, NOW, undefined, 'community').kind).toBe('tenants');
  expect(makeRivalPlan(0, 'civic_quarter', 10, 0, NOW, 'service', 'community').kind).toBe('contracts');
});
it('makes character trust change later capital terms without ever discounting beyond fifteen percent', () => {
  const choice = CITY_CAMPAIGN[0].choices[0], base = cityStoryQuote(state().ownedProperties, 'civic_quarter', choice, 50);
  const trusted = cityStoryQuote(state().ownedProperties, 'civic_quarter', choice, 100);
  expect(trusted.discount).toBe(0.15); expect(trusted.cost).toBeLessThan(base.cost);
  expect(cityStoryQuote(state().ownedProperties, 'civic_quarter', choice, 30).cost).toBeGreaterThan(base.cost);
  expect(cityStoryQuote(state().ownedProperties, 'civic_quarter', CITY_CAMPAIGN[0].choices[2], 10).cost).toBe(0);
});
it('uses a built masterplan as a real specialization defense but never as supply evidence', () => {
  const life = freshCityLife(); life.districts.civic_quarter = { name: '', style: 'garden', plan: 'culture', level: 1, planning: null, recovery: null, nextRecoveryAt: 0 };
  useGameStore.setState({ cityLife: life, tick: () => {}, rivalStrategy: { ...state().rivalStrategy,
    sequence: 1, plan: { ...makeRivalPlan(0, 'civic_quarter', 10, 0, NOW), kind: 'tenants', id: 1 } } });
  expect(state().respondRivalStrategy(1, 'specialize').ok).toBe(true);
  useGameStore.setState({ rivalStrategy: { ...state().rivalStrategy, sequence: 2, plan: { ...makeRivalPlan(1, 'civic_quarter', 10, 0, NOW), kind: 'contracts', id: 2 } } });
  expect(state().respondRivalStrategy(2, 'specialize').ok).toBe(false);
});
it('normalizes malformed jobs and keeps valid campaign memory through a save round trip', () => {
  state().chooseCityStory('civic_quarter', 0, 'apprentices'); state().commissionCityPlan('civic_quarter', 'community');
  const saved = JSON.parse(JSON.stringify(extractGameSave(state())));
  expect(ensureStateShape(saved).cityLife).toEqual(state().cityLife);
  expect(normalizeCityLife({ districts: { civic_quarter: { level: 99, plan: 'fake', style: 'bad', planning: { startedAt: NOW, dueAt: NOW + 1e9, cost: -1 } } },
    campaign: { district: 'civic_quarter', chapter: 9, choices: ['invalid'] }, contacts: { ivo: { trust: Infinity } } }).campaign.chapter).toBe(0);
  expect(normalizeCityLife(null)).toEqual(freshCityLife());
});
it('shows supply constraints truthfully and never invents a fleet connection', () => {
  const facilities = { foundry: { level: 1, active: true, route: 'domestic' } };
  expect(citySupplyLines(facilities, { iron_ore: 2 }, 1, 1, 150)[0]).toMatchObject({ producing: true, connected: true });
  expect(citySupplyLines(facilities, { steel: 150, iron_ore: 2 }, 1, 1, 150)[0].status).toBe('STORAGE BLOCKED');
  expect(citySupplyLines(facilities, { steel: 20 }, 0, 100, 150)[0].connected).toBe(false);
  expect(citySupplyLines(facilities, { steel: 20 }, 1, 0, 150)[0].connected).toBe(false);
});
it('lays out large empires deterministically within a fixed scene budget', () => {
  const owned = Object.fromEntries(['apartment', 'mall', 'office', 'skyscraper', 'hotel', 'casino', 'airport', 'oil_empire'].map(id => [id, { ...property(id), count: 1e6, upgradeLevel: 99 }]));
  const layout = planLivingCity(owned);
  expect(planLivingCity(owned)).toEqual(layout);
  expect(layout.reduce((sum, district) => sum + district.lots.length, 0)).toBeLessThanOrEqual(24);
  for (const district of layout) for (const lot of district.lots) {
    expect(lot.x - lot.w / 2).toBeGreaterThan(0); expect(lot.x + lot.w / 2).toBeLessThan(380);
    expect(lot.baseY - lot.h).toBeGreaterThan(0); expect(lot.baseY).toBeLessThan(255);
  }
});
