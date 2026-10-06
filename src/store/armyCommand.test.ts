import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { emptyComposition, compositionTotal, NO_MODS, resolveBattle, rngForBattle } from '../data/combat';
import { ATTACK_STANCES, attackStanceMods, formatArmyModifier } from '../data/armyDoctrine';
import { buildNotifications } from '../data/notifications';
import { WARLORD_BY_ID, campaignLock } from '../data/warlords';
import { HERO_CATALOG, HERO_BONUS_CAP, heroAttackBonus, heroDefenseBonus, heroVeterancy } from '../data/heroes';
import { rosterContributions } from '../data/heroRoster';
import { treatmentCost, hospitalAt } from '../data/facilities';
import { migrateSave, ensureStateShape, SAVE_VERSION } from './saveMigration';
import { SAVE_KEYS } from './saveSchema';

const initial = useGameStore.getInitialState();
const T0 = Date.UTC(2026, 0, 1);
const state = () => useGameStore.getState();
const force = { infantry: 500, ranged: 200, raider: 100, guard: 100, heavy: 30, air: 20 };

beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(T0);
  useGameStore.setState({ ...initial, money: D(100_000_000), totalEarned: D(100_000_000), supplies: 5000,
    barracksLevel: 6, hospitalLevel: 6, lastSupplyTick: T0, lastArmyRaidCheck: T0,
    gameStartTime: T0, troops: { infantry: 2000, ranged: 1000, raider: 500, guard: 500, heavy: 200, air: 100, spy: 80 },
    totalBattlesWon: 0, totalBattlesLost: 0, totalLooted: 0, troopsLostTotal: 0 }, true);
});

describe('command doctrines and snapshots', () => {
  it('shows stance penalties instead of hiding multipliers below one', () => {
    expect(formatArmyModifier(0.9)).toBe('-10%');
    expect(formatArmyModifier(1.2)).toBe('+20%');
    expect(formatArmyModifier(1)).toBe('0%');
  });
  it('applies attack stance and locks the army, enemy and commanders at dispatch', () => {
    useGameStore.setState({ activeHeroIds: ['twotime'], ownedHeroes: { twotime: { level: 1, star: 0 } } });
    const selected = { ...force };
    const expected = attackStanceMods(state().ownSideMods(false), 'assault');
    expect(state().launchAttack('scrapyard_kings', 'npc', selected, undefined, 'assault')).toBe(true);
    const march = state().activeMarch!;
    selected.infantry = 0;
    expect(march.army.infantry).toBe(force.infantry);
    expect(march.attackMods).toEqual(expected);
    expect(march.commanders).toEqual(['twotime']);
    expect(march.enemyMods).toEqual(NO_MODS);
    useGameStore.setState({ activeHeroIds: ['whisper'] });
    jest.setSystemTime(march.returnsAt);
    state().tickArmy();
    expect(state().heroXp.twotime).toBeGreaterThan(0);
    expect(state().heroXp.whisper).toBeUndefined();
    expect(state().battleReports[0].briefing?.ownMods).toEqual(expected);
    expect(state().battleReports[0].briefing?.stance).toBe('assault');
  });

  it('makes cautious travel longer and keeps posture away from attacking forces', () => {
    expect(state().setArmyDefensePosture('fortified')).toBe(true);
    expect(state().ownSideMods(false).defenseMult).toBe(1);
    expect(state().ownSideMods(true).defenseMult).toBeCloseTo(1.2);
    expect(state().launchAttack('scrapyard_kings', 'npc', force, undefined, 'cautious')).toBe(true);
    expect(state().activeMarch!.returnsAt - T0).toBe(60_000 * ATTACK_STANCES.cautious.travel);
    expect(state().setArmyDefensePosture('invalid' as never)).toBe(false);
  });

  it('accumulates XP for simultaneous victories instead of overwriting the first', () => {
    useGameStore.setState({ activeHeroIds: ['twotime'], ownedHeroes: { twotime: { level: 1, star: 0 } } });
    state().launchAttack('scrapyard_kings', 'npc', force);
    state().launchAttack('red_harbor', 'npc', force);
    const marches = [state().activeMarch!, ...state().additionalMarches];
    const expectedXp = marches.reduce((sum, march) => {
      const result = resolveBattle(march.army, march.attackMods!, march.enemyArmy!, march.enemyMods!,
        rngForBattle(`atk:${march.targetId}:${march.returnsAt}`));
      expect(result.outcome).toBe('attacker_win');
      return sum + Math.floor(10 + result.marginOfVictory * 50);
    }, 0);
    jest.setSystemTime(T0 + 60_000);
    state().tickArmy();
    expect(state().heroXp.twotime).toBe(expectedXp);
  });
});

describe('campaign progression and intelligence', () => {
  it('enforces chapter prerequisites and records first clears exactly once', () => {
    expect(campaignLock(WARLORD_BY_ID.campaign_overpass, 6, {})).toBe('Clear the previous chapter');
    expect(state().launchAttack('campaign_overpass', 'npc', force)).toBe(false);
    expect(state().launchAttack('campaign_checkpoint', 'npc', force)).toBe(true);
    jest.setSystemTime(state().activeMarch!.returnsAt);
    state().tickArmy();
    expect(state().armyCampaignWins.campaign_checkpoint).toBe(1);
    expect(state().battleReports[0].briefing?.firstClear).toBe(true);
    state().tickArmy();
    expect(state().armyCampaignWins.campaign_checkpoint).toBe(1);
    useGameStore.setState({ supplies: 5000, troops: { ...state().troops, ...force } });
    expect(state().launchAttack('campaign_overpass', 'npc', force)).toBe(true);
  });

  it('requires live intel for late chapters and snapshots enemy fortification', () => {
    useGameStore.setState({ armyCampaignWins: { campaign_skyline: 1 } });
    expect(state().launchAttack('campaign_citadel', 'npc', force)).toBe(false);
    useGameStore.setState({ intelDossiers: { campaign_citadel: { tier: 1, targetName: 'Citadel', expiresAt: T0 + 1000 } } });
    expect(state().launchAttack('campaign_citadel', 'npc', force)).toBe(true);
    expect(state().activeMarch!.enemyMods?.defenseMult).toBe(1.2);
  });

  it('locks tradecraft at launch and does not refresh old intel on offline return', () => {
    useGameStore.setState({ influence: 1000 });
    expect(state().launchSpyMission('scrapyard_kings', 10, 'npc')).toBe(true);
    const mission = state().spyMissions[0];
    expect(mission.tradecraft).toBe(0);
    useGameStore.setState({ militaryResearchLevels: { spy_tradecraft: 20 } });
    jest.setSystemTime(mission.returnsAt + 40 * 60_000);
    state().tickArmy();
    const dossier = state().intelDossiers.scrapyard_kings;
    expect(dossier).toBeDefined();
    expect(dossier.expiresAt).toBe(mission.returnsAt + 30 * 60_000);
    expect(dossier.expiresAt).toBeLessThan(Date.now());
  });
});

describe('medical and timed orders', () => {
  it('queues all patients atomically and pays exactly once', () => {
    const hospital = { ...emptyComposition(), infantry: 12, heavy: 3 };
    useGameStore.setState({ hospital });
    const costA = treatmentCost('infantry', 12), costB = treatmentCost('heavy', 3);
    const beforeMoney = state().money.toNumber(), beforeSupplies = state().supplies;
    expect(state().healAllWounded()).toBe(true);
    expect(state().hospital).toEqual(emptyComposition());
    expect(state().activeHealing).toHaveLength(2);
    expect(state().money.toNumber()).toBe(beforeMoney - costA.money - costB.money);
    expect(state().supplies).toBe(beforeSupplies - costA.supplies - costB.supplies);
    expect(state().healAllWounded()).toBe(false);
    expect(state().activeHealing.every(batch => batch.startedAt === T0)).toBe(true);
  });

  it('leaves the ward untouched when a complete treatment order is unaffordable', () => {
    const hospital = { ...emptyComposition(), infantry: 20, air: 5 };
    useGameStore.setState({ hospital, supplies: 0 });
    expect(state().healAllWounded()).toBe(false);
    expect(state().hospital).toEqual(hospital);
    expect(state().activeHealing).toEqual([]);
    for (const invalid of [NaN, Infinity, -1, 1.5]) {
      expect(state().healTroops('infantry', invalid)).toBe(false);
      expect(state().dismissTroops('infantry', invalid)).toBe(false);
    }
  });

  it('reserves occupied treatment beds when a defeated march returns', () => {
    useGameStore.setState({ hospitalLevel: 1, activeHealing: [{ classId: 'guard', count: hospitalAt(1).bedCapacity, readyAt: T0 + 600_000 }],
      activeMarch: { targetId: 'blackspire', targetName: 'Blackspire', targetKind: 'npc', army: { ...emptyComposition(), infantry: 200 },
        returnsAt: T0, lootPool: 0, enemyArmy: WARLORD_BY_ID.blackspire.army, attackMods: NO_MODS } });
    state().tickArmy();
    expect(compositionTotal(state().hospital)).toBe(0);
    expect(state().battleReports[0].wounded).toBe(0);
    expect(state().battleReports[0].bledOut).toBeGreaterThan(0);
  });

  it('charges new recruits upkeep after their graduation, not before it', () => {
    useGameStore.setState({ ownedProperties: {}, ownedFleets: {}, troops: { ...emptyComposition(), spy: 0 }, supplies: 1000,
      trainingQueue: [{ classId: 'infantry', count: 100, startedAt: T0, completesAt: T0 + 30_000 }] });
    jest.setSystemTime(T0 + 60_000);
    state().tickArmy();
    expect(state().troops.infantry).toBe(100);
    expect(state().supplies).toBeCloseTo(975, 3);
  });

  it('includes new reports in offline summaries when history is already full', () => {
    state().launchAttack('scrapyard_kings', 'npc', force);
    const stub = { id: 'old', kind: 'attack', t: T0 - 1, read: true, targetName: 'Old', victory: true,
      amount: 0, ownLosses: emptyComposition(), enemyLosses: emptyComposition(), ownSurvivors: emptyComposition(),
      enemySurvivors: emptyComposition(), wounded: 0, summary: '', events: [] } as const;
    useGameStore.setState({ battleReports: Array.from({ length: 30 }, (_, i) => ({ ...stub, events: [], id: `old-${i}` })) });
    jest.setSystemTime(T0 + 120_000);
    state().processOfflineArmy(120);
    expect(state().battleReports).toHaveLength(30);
    expect(state().offlineArmyReport?.marchesResolved).toBe(1);
  });
});

describe('bounded progression and save contracts', () => {
  it('routes medical capacity and commander opportunities to their Army sections', () => {
    const notifications = buildNotifications({ now: T0, hospitalBedCapacity: 8,
      hospitalOccupiedBeds: 8, commanderOpportunities: 1 });
    expect(notifications.find(row => row.id === 'hospital_full')).toMatchObject({ tab: 'Army', focus: 'hospital', severity: 'warn' });
    expect(notifications.find(row => row.id === 'commanders_ready')).toMatchObject({ tab: 'Army', focus: 'heroes' });
  });
  it('keeps veterancy bounded and roster attribution equal to the applied bonuses', () => {
    const ids = HERO_CATALOG.slice(0, 3).map(hero => hero.id);
    const owned = Object.fromEntries(ids.map(id => [id, { level: 20, star: 4 }]));
    const xp = Object.fromEntries(ids.map(id => [id, 10_000_000]));
    expect(heroVeterancy(Infinity)).toBe(0);
    expect(heroVeterancy(10_000_000)).toBe(0.25);
    const contributions = rosterContributions(ids, owned, xp);
    expect(heroAttackBonus(ids, owned, xp)).toBeLessThanOrEqual(HERO_BONUS_CAP);
    expect(contributions.reduce((sum, hero) => sum + hero.attack, 0)).toBeCloseTo(heroAttackBonus(ids, owned, xp));
    expect(contributions.reduce((sum, hero) => sum + hero.defense, 0)).toBeCloseTo(heroDefenseBonus(ids, owned, xp));
    expect(state().recruitDraw('invalid' as never, 1, false)).toBe(false);
    expect(state().recruitDraw('standard', Infinity, false)).toBe(false);
  });

  it('migrates v32 and preserves valid v33 campaign progress across hydration', () => {
    const migrated = migrateSave({ saveVersion: 32 }, 32);
    expect(migrated.saveVersion).toBe(SAVE_VERSION);
    expect(migrated.armyDefensePosture).toBe('balanced');
    expect(migrated.armyCampaignWins).toEqual({});
    const hydrated = ensureStateShape({ armyDefensePosture: 'invalid', armyCampaignWins: {
      campaign_checkpoint: 2, campaign_overpass: NaN, unknown: 100,
    } });
    expect(hydrated.armyDefensePosture).toBe('balanced');
    expect(hydrated.armyCampaignWins).toEqual({ campaign_checkpoint: 2 });
    expect(SAVE_KEYS).toContain('armyDefensePosture');
    expect(SAVE_KEYS).toContain('armyCampaignWins');
  });

  it('bounds and copies saved formations without accepting malformed counts', () => {
    state().saveArmyPreset('Invalid', { ...force, heavy: NaN });
    expect(state().armyPresets.Invalid).toBeUndefined();
    const selected = { ...force };
    state().saveArmyPreset('  Assault  ', selected);
    selected.infantry = 0;
    expect(state().armyPresets.Assault.infantry).toBe(force.infantry);
    for (let i = 0; i < 20; i++) state().saveArmyPreset(`Force ${i}`, force);
    expect(Object.keys(state().armyPresets)).toHaveLength(12);
  });
});
