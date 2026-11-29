import { suggestedRaidArmy, generalUpgrade, planMissionGeneral } from './worldGenerals';
import { emptyWorldArmy, worldArmyCount, type WorldAccount, type WorldSnapshot } from './world';
import { attackMultiplier, combatEstimate, missionQuote, trainingQuote } from './worldMilitary';
import { miningQuote, miningRules, expeditionSilver, ARMY_ITEMS } from './armyExpedition';
const account={world_id:1,x:0,y:0,credits:20000,supplies:500,logistics_level:0,barracks_level:1,weapons_level:0,army_expansion_version:2,
  troops:{infantry:300,armor:100,artillery:100,spy:5},defense_reserve:{infantry:80,armor:10,artillery:0,spy:3}} as WorldAccount;
it('suggests a balanced capped formation without spending defensive reserves or operatives',()=>{
  const army=suggestedRaidArmy(account);expect(worldArmyCount(army)).toBe(250);expect(army.spy).toBe(0);
  expect(army.infantry).toBeLessThanOrEqual(220);expect(army.armor).toBeLessThanOrEqual(90);expect(army.artillery).toBeGreaterThan(0);
  const scarce={...account,troops:{infantry:80,armor:10,artillery:12,spy:5}};
  expect(suggestedRaidArmy(scarce)).toEqual({infantry:0,armor:0,artillery:12,spy:0});
});
it('fills unused balanced shares while honoring a preferred formation role',()=>{
  const armor=suggestedRaidArmy(account,'armor');expect(armor.armor).toBe(90);expect(worldArmyCount(armor)).toBe(250);
  const artillery=suggestedRaidArmy(account,'artillery');expect(artillery.artillery).toBe(100);expect(worldArmyCount(artillery)).toBe(250);
  const infantry=suggestedRaidArmy(account,'infantry');expect(infantry.infantry).toBe(220);expect(worldArmyCount(infantry)).toBe(250);
  for (const formation of [armor,artillery,infantry]) {
    expect(formation.spy).toBe(0);
    expect(formation.infantry).toBeLessThanOrEqual(220);
    expect(formation.armor).toBeLessThanOrEqual(90);
  }
  expect(worldArmyCount(suggestedRaidArmy({...account,troops:{infantry:80,armor:10,artillery:0,spy:3}}))).toBe(0);
});
it('quotes captured command bonuses without changing supplies, costs or legacy healing',()=>{
  const general={...account,command_march_factor:.95,command_attack_multiplier:1.04,command_training_factor:.95};
  const target={x:20,y:0} as Parameters<typeof missionQuote>[1],army=suggestedRaidArmy(account);
  const base=missionQuote(account,target,army,'raid','balanced'),boost=missionQuote(general,target,army,'raid','balanced');
  expect(boost.seconds).toBe(Math.ceil(base.seconds*.95));expect(boost.supplies).toBe(base.supplies);expect(boost.credits).toBe(base.credits);
  expect(attackMultiplier(general,'balanced')).toBe(1.04);
  expect(trainingQuote(general,'infantry',500).seconds).toBe(190);
  expect(trainingQuote(general,'infantry',500).credits).toBe(7500);
});
it('matches each expedition power gate and pathfinder reward ranges',()=>{
  expect(miningRules(3,'camp').power).toBe(1080);expect(miningRules(2,'ruins').minSilver).toBe(2000);
  const site={id:'convoy',world_id:1,x:20.5,y:24.5,level:1,busy_until:null,site_type:'convoy' as const};
  const quote=miningQuote({...account,command_loot_multiplier:1.05},site,{infantry:30,armor:0,artillery:0,spy:0});
  expect(quote.ready).toBe(true);expect(quote.minSilver).toBe(2100);expect(quote.maxSilver).toBe(4200);
  expect(ARMY_ITEMS.speed_1m.seconds).toBe(60);expect(ARMY_ITEMS.speed_15m.seconds).toBe(900);expect(generalUpgrade(2)).toEqual({silver:10000,seals:4,xp:200});
  expect(expeditionSilver(6000,1.15)).toBe(6900);
});

it('keeps the mission general independent from a busy home commander', () => {
  const player = { ...account, campaign_version: 2, command_attack_multiplier: 1.04 * 1.05 };
  const snapshot = { generals: { ranks: { vanguard: 1, pathfinder: 2 }, active: 'vanguard', xp: {}, change_at: null },
    jobs: [{ general_id: 'vanguard' }] } as WorldSnapshot;
  expect(planMissionGeneral(player, snapshot, undefined).selected).toBeNull();
  expect(planMissionGeneral(player, snapshot, 'vanguard').issue).toMatch(/leading/);
  const pathfinder = planMissionGeneral(player, snapshot, 'pathfinder');
  expect(pathfinder.account.command_attack_multiplier).toBeCloseTo(1.05);
  expect(pathfinder.account.command_march_factor).toBe(.9);
  expect(pathfinder.account.command_loot_multiplier).toBe(1.1);
});

it('uses the independent campaign stats and counter values for the new combat units', () => {
  const attack = { ...emptyWorldArmy(), raider: 10 };
  const target = { ...emptyWorldArmy(), warden: 10 };
  expect(combatEstimate(attack, target, 1, 1, 'plains', true)).toMatchObject({
    attackPower: 74, defensePower: 130, advantage: false,
  });
  expect(missionQuote(account, {x:20,y:0} as Parameters<typeof missionQuote>[1], { ...attack, warden: 6 }, 'raid', 'balanced').credits).toBe(85);
});

describe('one commander cast', () => {
  it('every World general is a home hero: same name, same portrait, no hero twice', () => {
    const { WORLD_GENERALS, GENERAL_HERO, generalForHero } = jest.requireActual('./worldGenerals');
    const { HERO_BY_ID } = jest.requireActual('./heroes');
    const heroes = Object.values(GENERAL_HERO) as string[];
    expect(new Set(heroes).size).toBe(heroes.length);
    for (const [id, g] of Object.entries(WORLD_GENERALS) as [string, { hero: string; name: string; portrait: string }][]) {
      expect(HERO_BY_ID[g.hero]).toBeDefined();
      expect(g.name).toBe(HERO_BY_ID[g.hero].name);
      expect(g.portrait).toBe(g.hero);
      expect(generalForHero(g.hero)).toBe(id);
    }
    expect(generalForHero('colossus')).toBeNull();
  });
});
