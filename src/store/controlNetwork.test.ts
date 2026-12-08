import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { emptyComposition, compositionTotal } from '../data/combat';
import { CONTROL_SITES, CONTROL_RIVALS, CONVOY_ROUTES, advanceControlSite, controlBenefits,
  convoyRisk, newControlRival, normalizeControlNetwork, validControlForce, siteStockAt, rivalMoveDelay } from '../data/controlNetwork';
import { PROPERTY_CATALOG } from '../data/properties';
import { newDistrictState } from '../data/livingDistricts';
import { ensureStateShape, migrateSave, SAVE_VERSION } from './saveMigration';
import { SAVE_KEYS, extractGameSave } from './saveSchema';
import { buildNotifSnapshot } from './notificationSelector';
import { buildNotifications } from '../data/notifications';
import { armyPower } from './derived';

const initial = useGameStore.getInitialState(), T0 = Date.UTC(2026, 9, 2);
const state = () => useGameStore.getState();
const garrison = { ...emptyComposition(), infantry: 10 };
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(T0);
  useGameStore.setState({ ...initial, money: D(100_000_000), totalEarned: D(100_000_000), influence: 500,
    supplies: 2000, barracksLevel: 6, hospitalLevel: 6, lastSupplyTick: T0, lastArmyRaidCheck: T0,
    gameStartTime: T0, troops: { infantry: 200, ranged: 100, raider: 50, guard: 100, heavy: 50, air: 30, spy: 10 },
    ownedFleets: { taxi: { count: 1, level: 0, hasDriver: false } }, activeRoutes: ['city_loop'],
    ownedProperties: Object.fromEntries(PROPERTY_CATALOG.filter(p => ['apartment', 'office', 'hotel', 'airport'].includes(p.id))
      .map(p => [p.id, { id: p.id, count: 1, upgradeLevel: 0, upgradeCost: 10000, nextCost: 10000, hasManager: false, condition: 100 }])),
    armyCampaignWins: Object.fromEntries(CONTROL_SITES.map(s => [s.campaignId, 1])),
    livingDistricts: Object.fromEntries(CONTROL_SITES.map(s => [s.districtId, newDistrictState()])),
  }, true);
});
function secure() { expect(state().claimControlSite('civic_quarter', garrison).ok).toBe(true); }
function convoy(escort = emptyComposition()) {
  const result = state().dispatchControlConvoy('civic_quarter', 'taxi', 25, 'direct', escort);
  expect(result.ok).toBe(true);
  return state().controlConvoys[0];
}

describe('territorial control', () => {
  it('rejects malformed forces without changing money or troops', () => {
    for (const force of [{ ...garrison, infantry: -1 }, { ...garrison, infantry: 0.5 }, { ...garrison, spy: 1 }, {}]) {
      expect(validControlForce(force)).toBe(false);
      expect(state().claimControlSite('civic_quarter', force as never).ok).toBe(false);
    }
    expect(state().troops.infantry).toBe(200);
    expect(state().money.toNumber()).toBe(100_000_000);
  });
  it('requires both the campaign clear and a property foothold', () => {
    useGameStore.setState({ armyCampaignWins: {} });
    expect(state().claimControlSite('civic_quarter', garrison).ok).toBe(false);
    useGameStore.setState({ armyCampaignWins: { campaign_checkpoint: 1 }, ownedProperties: {} });
    expect(state().claimControlSite('civic_quarter', garrison).ok).toBe(false);
    expect(state().influence).toBe(500);
  });
  it('reserves real troops, preserves total army power and charges once', () => {
    const power = state().armyPower(), selected = { ...garrison };
    expect(state().claimControlSite('civic_quarter', selected).ok).toBe(true);
    selected.infantry = 0;
    expect(state().troops.infantry).toBe(190);
    expect(state().controlSites.civic_quarter!.garrison.infantry).toBe(10);
    expect(state().armyPower()).toBe(power);
    expect(state().influence).toBe(490);
    const money = state().money.toNumber(), supplies = state().supplies;
    expect(state().claimControlSite('civic_quarter', garrison).ok).toBe(false);
    expect(state().money.toNumber()).toBe(money);
    expect(state().supplies).toBe(supplies);
  });
  it('suspends bonuses when the stock is exhausted, without deleting assets or troops', () => {
    secure();
    const site = state().controlSites.civic_quarter!;
    expect(controlBenefits(state().controlSites, T0).supply).toBe(1.08);
    expect(controlBenefits(state().controlSites, T0 + 6 * 60_000).supply).toBe(1);
    expect(siteStockAt(site, T0 + 6 * 60_000)).toBe(0);
    jest.setSystemTime(T0 + 6 * 60_000); state().tickControlNetwork();
    expect(state().controlSites.civic_quarter!.garrison.infantry).toBe(10);
    expect(state().ownedProperties.apartment.count).toBe(1);
    expect(state().controlReports.some(r => r.title.includes('stock depleted'))).toBe(true);
  });
  it('funds support through the real district and recalls the assigned force once', () => {
    secure();
    expect(state().investControlSupport('civic_quarter').ok).toBe(true);
    expect(state().livingDistricts.civic_quarter!.morale).toBe(70);
    expect(state().controlSites.civic_quarter!.support).toBe(75);
    expect(state().releaseControlSite('civic_quarter').ok).toBe(true);
    expect(state().troops.infantry).toBe(200);
    expect(state().releaseControlSite('civic_quarter').ok).toBe(false);
    expect(state().troops.infantry).toBe(200);
  });
  it('clears a pending rival demand when its territory is relinquished', () => {
    secure();
    jest.setSystemTime(T0 + 10 * 60_000); state().tickControlNetwork();
    expect(state().controlRivals.harbor_union.pressure).not.toBeNull();
    expect(state().releaseControlSite('civic_quarter').ok).toBe(true);
    expect(state().controlRivals.harbor_union.pressure).toBeNull();
    expect(buildNotifications(buildNotifSnapshot(state())).find(n => n.id === 'control_pressure')).toBeUndefined();
  });
  it('applies bounded medical and training benefits only while operational', () => {
    const baselineTraining = state().trainSpeedMult(), baselineHealing = state().healSpeedMult();
    const site = { districtId: 'leisure_coast' as const, stock: 100, support: 65,
      garrison: { ...emptyComposition(), infantry: 40 }, claimedAt: T0, settledAt: T0 };
    useGameStore.setState({ controlSites: { leisure_coast: site, innovation_belt: { ...site, districtId: 'innovation_belt' } } });
    expect(state().trainSpeedMult()).toBeCloseTo(baselineTraining * 0.92);
    expect(state().healSpeedMult()).toBeCloseTo(baselineHealing * 0.92);
    useGameStore.setState({ controlSites: { leisure_coast: { ...site, support: 40 } } });
    expect(state().healSpeedMult()).toBe(baselineHealing);
  });
  it('settles supply exhaustion consistently across multiple windows', () => {
    secure(); const site = state().controlSites.civic_quarter!, district = newDistrictState();
    const once = advanceControlSite(site, district, T0 + 10 * 60_000);
    const split = advanceControlSite(advanceControlSite(site, district, T0 + 3 * 60_000), district, T0 + 10 * 60_000);
    expect(split.stock).toBeCloseTo(once.stock);
    expect(split.support).toBeCloseTo(once.support);
  });
  it('applies the depot bonus only before stock depletion during an Army catch-up', () => {
    secure(); const baseProduction = state().suppliesPerSec() / 1.08;
    useGameStore.setState({ supplies: 0, troops: { ...emptyComposition(), spy: 0 } });
    jest.setSystemTime(T0 + 10 * 60_000);
    state().tickArmy();
    expect(state().supplies).toBeCloseTo(baseProduction * (300 * 1.08 + 300), 4);
  });
});

describe('supply lines', () => {
  it('keeps escort power locked to its dispatch-time modifiers', () => {
    secure(); const job = convoy({ ...emptyComposition(), guard: 10 });
    const dispatched = state();
    const escortPower = armyPower(dispatched) - armyPower({ ...dispatched, controlConvoys: [] });
    useGameStore.setState({ heroAttackBonus: () => 2, heroDefenseBonus: () => 2 });
    const upgraded = state();
    expect(armyPower(upgraded) - armyPower({ ...upgraded, controlConvoys: [] })).toBe(escortPower);
    expect(state().controlConvoys[0].mods).toEqual(job.mods);
  });
  it('charges cargo, prepaid rations and fuel; reserves troops and commercial fleet capacity', () => {
    secure();
    const before = state(), income = before.transportIncomePerSec();
    const escort = { ...emptyComposition(), guard: 10 }, job = convoy(escort);
    expect(state().supplies).toBeLessThan(before.supplies - 25);
    expect(state().fuelReserve).toBe(before.fuelReserve - job.fuel);
    expect(state().troops.guard).toBe(90);
    expect(state().transportIncomePerSec()).toBeLessThan(income);
    expect(state().dispatchControlConvoy('civic_quarter', 'taxi', 25, 'direct', emptyComposition()).ok).toBe(false);
    expect(state().dispatchDelivery('steel', 5, 'taxi', false)).toEqual({ ok: false, reason: 'No dispatch slot available for this fleet' });
  });
  it('enforces active routes, finite cargo, depot capacity and actual fuel', () => {
    secure();
    expect(state().dispatchControlConvoy('civic_quarter', 'taxi', NaN, 'direct', emptyComposition()).ok).toBe(false);
    expect(state().dispatchControlConvoy('civic_quarter', 'taxi', 1.5, 'direct', emptyComposition()).ok).toBe(false);
    useGameStore.setState({ activeRoutes: [] });
    expect(state().dispatchControlConvoy('civic_quarter', 'taxi', 25, 'direct', emptyComposition()).ok).toBe(false);
    useGameStore.setState({ activeRoutes: ['city_loop'], fuelReserve: 0 });
    expect(state().dispatchControlConvoy('civic_quarter', 'taxi', 25, 'direct', emptyComposition()).ok).toBe(false);
    useGameStore.setState({ fuelReserve: 10000, controlSites: { civic_quarter: { ...state().controlSites.civic_quarter!, stock: 190 } } });
    expect(state().dispatchControlConvoy('civic_quarter', 'taxi', 25, 'direct', emptyComposition()).ok).toBe(false);
  });
  it('delivers once and returns surviving escorts exactly once', () => {
    secure(); const job = convoy({ ...emptyComposition(), guard: 10 });
    useGameStore.setState({ controlConvoys: [{ ...job, ambushed: false }] });
    jest.setSystemTime(job.arrivesAt); state().tickControlNetwork();
    expect(state().controlConvoys).toHaveLength(0);
    expect(state().troops.guard).toBe(100);
    expect(state().controlSites.civic_quarter!.stock).toBeCloseTo(30 - 2 * 6 + 25);
    const stock = state().controlSites.civic_quarter!.stock, reports = state().controlReports.length;
    state().tickControlNetwork();
    expect(state().controlSites.civic_quarter!.stock).toBe(stock);
    expect(state().controlReports).toHaveLength(reports);
  });
  it('routes cargo home if the site was recalled while the convoy was in flight', () => {
    secure(); const job = convoy();
    useGameStore.setState({ controlConvoys: [{ ...job, ambushed: false }] });
    state().releaseControlSite('civic_quarter');
    jest.setSystemTime(job.arrivesAt); state().tickArmy();
    const suppliesAfterUpkeep = state().supplies;
    state().tickControlNetwork();
    expect(state().controlSites.civic_quarter).toBeUndefined();
    expect(state().controlReports[0].detail).toContain('returned home');
    expect(state().supplies).toBe(Math.min(state().suppliesCap(), suppliesAfterUpkeep + 25));
  });
  it('limits unescorted interception to partial cargo loss without deleting property', () => {
    secure(); const job = convoy();
    useGameStore.setState({ controlConvoys: [{ ...job, ambushed: true }] });
    jest.setSystemTime(job.arrivesAt); state().tickControlNetwork();
    expect(state().controlReports[0].detail).toContain('16/25');
    expect(state().ownedProperties.apartment.count).toBe(1);
  });
  it('uses the shared battle engine, hospital beds and operation reports for intercepted escorts', () => {
    secure(); const job = convoy({ ...emptyComposition(), infantry: 1 });
    useGameStore.setState({ controlConvoys: [{ ...job, ambushed: true }] });
    jest.setSystemTime(job.arrivesAt); state().tickControlNetwork();
    const battle = state().battleReports[0];
    expect(battle.id).toBe(`${job.id}-battle`);
    expect(battle.briefing!.ownMods).toEqual(job.mods);
    expect(state().troopsLostTotal).toBe(compositionTotal(battle.ownLosses));
    expect(state().totalBattlesLost).toBe(1);
    expect(compositionTotal(state().hospital)).toBe(battle.wounded);
    expect(state().troops.infantry + compositionTotal(state().controlSites.civic_quarter!.garrison) + battle.wounded).toBeLessThanOrEqual(200);
  });
  it('processes a pressure deadline before a later convoy delivery during offline catch-up', () => {
    secure(); const job = convoy();
    useGameStore.setState({ controlConvoys: [{ ...job, ambushed: false }],
      controlRivals: { ...state().controlRivals, harbor_union: { ...state().controlRivals.harbor_union,
        pressure: { districtId: 'civic_quarter', openedAt: T0, deadlineAt: T0 + 60_000 } } } });
    jest.setSystemTime(T0 + 180_000); state().tickControlNetwork();
    expect(state().controlSites.civic_quarter!.stock).toBeCloseTo(19);
    expect(state().controlReports.some(r => r.title.includes('unanswered'))).toBe(true);
  });
});

describe('persistent rival organizations', () => {
  it('telegraphs pressure without immediately charging the player', () => {
    secure(); const count = state().ownedProperties.apartment.count;
    jest.setSystemTime(T0 + 10 * 60_000); state().tickControlNetwork();
    const p = state().controlRivals.harbor_union.pressure!;
    expect(p.deadlineAt).toBe(Date.now() + 5 * 60_000);
    expect(state().ownedProperties.apartment.count).toBe(count);
    expect(buildNotifications(buildNotifSnapshot(state())).find(n => n.id === 'control_pressure')?.intent).toBe('openControlRivals');
  });
  it('negotiates a paid truce once and remembers the agreement', () => {
    secure(); jest.setSystemTime(T0 + 10 * 60_000); state().tickControlNetwork();
    const before = state().influence;
    expect(state().respondControlRival('harbor_union', 'negotiate').ok).toBe(true);
    expect(state().influence).toBe(before - 15);
    expect(state().controlRivals.harbor_union.truceUntil).toBe(Date.now() + 15 * 60_000);
    expect(state().controlRivals.harbor_union.memory[0]).toContain('truce');
    expect(state().respondControlRival('harbor_union', 'negotiate').ok).toBe(false);
    jest.setSystemTime(T0 + 21 * 60_000); state().tickControlNetwork();
    expect(state().controlRivals.harbor_union.pressure).toBeNull();
  });
  it('reserves and returns one Operative; old offline dossiers do not become fresh again', () => {
    expect(state().scoutControlRival('harbor_union').ok).toBe(true);
    expect(state().troops.spy).toBe(9);
    expect(state().scoutControlRival('iron_compact').ok).toBe(false);
    jest.setSystemTime(T0 + 20 * 60_000); state().tickControlNetwork();
    expect(state().troops.spy).toBe(10);
    expect(state().controlRivals.harbor_union.intelUntil).toBe(T0 + 16 * 60_000);
    state().tickControlNetwork(); expect(state().troops.spy).toBe(10);
  });
  it('makes route choice, hostility, respect, intelligence and truces mechanically meaningful', () => {
    const rival = newControlRival();
    expect(CONVOY_ROUTES.express.seconds).toBeLessThan(CONVOY_ROUTES.protected.seconds);
    expect(convoyRisk('express', rival, T0, 0)).toBeGreaterThan(convoyRisk('protected', rival, T0, 0));
    expect(convoyRisk('direct', { ...rival, intelUntil: T0 + 1000 }, T0, 0)).toBeLessThan(convoyRisk('direct', rival, T0, 0));
    expect(convoyRisk('direct', { ...rival, truceUntil: T0 + 1000 }, T0, 0)).toBeLessThan(convoyRisk('direct', rival, T0, 0));
    expect(rivalMoveDelay({ ...rival, respect: 100 })).toBeGreaterThan(rivalMoveDelay({ ...rival, respect: 0 }));
  });
});

describe('persistence and bounded work', () => {
  it('migrates old saves without inheriting a different empire and shares local/cloud keys', () => {
    const old = migrateSave({ saveVersion: 33 }, 33) as Record<string, unknown>;
    expect(old.saveVersion).toBe(SAVE_VERSION);
    expect(old.controlSites).toEqual({});
    expect(Object.keys(old.controlRivals as object)).toHaveLength(CONTROL_RIVALS.length);
    for (const key of ['controlSites', 'controlConvoys', 'controlRivals', 'controlIntel', 'controlReports', 'controlSeq']) {
      expect(SAVE_KEYS).toContain(key); expect(extractGameSave(state())).toHaveProperty(key);
    }
  });
  it('rejects malformed sites, unknown convoy routes and invalid saved modifiers', () => {
    secure(); const job = convoy();
    const save = extractGameSave(state()) as Record<string, unknown>;
    const cleaned = normalizeControlNetwork({ ...save,
      controlSites: { civic_quarter: { ...state().controlSites.civic_quarter!, stock: Infinity } },
      controlConvoys: [{ ...job, route: '__proto__' }, { ...job, mods: { ...job.mods, attackMult: Infinity } }] });
    expect(cleaned.controlSites).toEqual({}); expect(cleaned.controlConvoys).toEqual([]);
    const repaired = ensureStateShape<Record<string, unknown>>({ ...save, controlRivals: null });
    expect(Object.keys(repaired.controlRivals as object)).toHaveLength(3);
  });
  it('avoids writes on idle five-second checks and rejects backward clocks', () => {
    secure(); state().tickControlNetwork(T0, true);
    const before = state();
    state().tickControlNetwork(T0 + 5000);
    expect(state()).toBe(before);
    state().tickControlNetwork(T0 - 1000, true);
    expect(state()).toBe(before);
  });
  it('clears reserved assets at prestige while retaining the history', () => {
    secure(); convoy(); state().scoutControlRival('harbor_union');
    useGameStore.setState({ money: D(2_000_000_000_000) });
    state().prestige();
    expect(state().controlSites).toEqual({}); expect(state().controlConvoys).toEqual([]);
    expect(state().controlIntel).toBeNull(); expect(state().troops.infantry).toBe(0);
    expect(state().controlReports.length).toBeGreaterThan(0);
  });
});

describe('districts held by the one online army', () => {
  it('claims with the World army: needs World wins and army size, keeps home troops, and is active', () => {
    useGameStore.setState({ armyCampaignWins: {}, worldArmy: { troops: 5, wins: 0, power: 100, at: 1 } } as never);
    expect(state().claimControlSite('civic_quarter', emptyComposition()).ok).toBe(false);
    useGameStore.setState({ worldArmy: { troops: 50, wins: 0, power: 100, at: 1 } } as never);
    expect(state().claimControlSite('civic_quarter', emptyComposition()).ok).toBe(false);
    useGameStore.setState({ worldArmy: { troops: 50, wins: 1, power: 100, at: 1 } } as never);
    const before = { ...state().troops };
    expect(state().claimControlSite('civic_quarter', emptyComposition()).ok).toBe(true);
    const site = state().controlSites.civic_quarter!;
    expect(site.worldBacked).toBe(true);
    expect(compositionTotal(site.garrison)).toBe(0);
    expect(state().troops).toEqual(before);
    expect(controlBenefits(state().controlSites, Date.now()).supply).toBe(1.08);
    // The second site asks for two World wins.
    expect(state().claimControlSite('financial_hub', emptyComposition()).ok).toBe(false);
  });
  it('keeps the worldBacked flag through save normalization', () => {
    useGameStore.setState({ armyCampaignWins: {}, worldArmy: { troops: 50, wins: 1, power: 100, at: 1 } } as never);
    state().claimControlSite('civic_quarter', emptyComposition());
    const out = normalizeControlNetwork({ controlSites: state().controlSites }) as { controlSites: Record<string, { worldBacked?: boolean }> };
    expect(out.controlSites.civic_quarter.worldBacked).toBe(true);
  });
});
