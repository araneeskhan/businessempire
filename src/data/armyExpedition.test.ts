import { armyJobsWithExpeditions, canRecallExpedition, miningArmy, miningQuote, nearbyExpeditions, miningRules, miningJob, expeditionMapProgress, expeditionSuccessChance } from './armyExpedition';
import { affordableTroopCount, trainingQuote, troopCapacity, trainingSlots, trainingBatchLimit } from './worldMilitary';
import { armyRoster } from './armyRoster';
import type { WorldAccount } from './world';
import { worldArmyMarchSpeed } from './world';
const account={world_id:1,x:0,y:0,credits:20000,supplies:500,barracks_level:1,hospital_level:1,logistics_level:0,weapons_level:0,armor_level:0,
  troops:{infantry:100,armor:0,artillery:0,spy:0},wounded:{infantry:0,armor:0,artillery:0,spy:0},defense_reserve:{infantry:80,armor:0,artillery:0,spy:0}} as WorldAccount;
const mine={id:'mine',world_id:1,x:6.5,y:6.5,level:1,busy_until:null};
it('sets recruitment and treatment maxima to what the player can actually afford',()=>{
  const modern={...account,army_expansion_version:7,credits:97};
  for (const unit of ['infantry','armor','artillery','spy'] as const) for (const heal of [false,true]) {
    const max=affordableTroopCount(modern,unit,heal);
    expect(trainingQuote(modern,unit,max,heal).credits).toBeLessThanOrEqual(modern.credits);
    expect(trainingQuote(modern,unit,max+1,heal).credits).toBeGreaterThan(modern.credits);
  }
  expect(affordableTroopCount({...account,credits:39},'infantry')).toBe(1);
});
it('counts expedition troops as deployed and reserves roster capacity until server settlement',()=>{
  const timestamp='2026-01-01T00:00:00.000Z';
  const mission={id:'expedition',mine_id:'mine',level:1,army:{infantry:20,armor:0,artillery:0,spy:0},started_at:timestamp,arrives_at:timestamp,gathers_at:timestamp,returns_at:timestamp,from_x:0,from_y:0,to_x:1,to_y:1};
  const jobs=armyJobsWithExpeditions([], [mission], Date.parse(timestamp)+10000);
  const roster=armyRoster(account,jobs);
  expect(roster.marching).toBe(20);
  expect(roster.capacityUsed).toBe(120);
  expect(armyJobsWithExpeditions(jobs,[mission],Date.now())).toHaveLength(1);
});
it('chooses a minimal mining formation while respecting home reserves',()=>{
  const army=miningArmy(account,80);expect(army.infantry).toBe(20);expect(miningQuote(account,mine,army).ready).toBe(true);
  expect(miningQuote(account,mine,{...army,infantry:21}).ready).toBe(false);
  expect(miningQuote(account,{...mine,world_id:2},army).ready).toBe(false);
  expect(miningQuote(account,mine,{...army,infantry:NaN}).ready).toBe(false);
});
it('can build around a preferred troop type without consuming reserves or exceeding march limits',()=>{
  const mixed={...account,troops:{infantry:900,armor:30,artillery:100,spy:0},defense_reserve:{infantry:50,armor:20,artillery:0,spy:0}};
  expect(miningArmy(mixed,110,'armor')).toEqual({infantry:0,armor:10,artillery:0,spy:0});
  expect(miningArmy(mixed,80,'artillery')).toEqual({infantry:0,armor:0,artillery:10,spy:0});
  const limited=miningArmy(mixed,100000,'infantry');
  expect(limited.infantry).toBe(500);
  expect(limited.armor).toBe(0);
});
it('moves an expedition through all three phases without waiting for a new snapshot',()=>{
  const start=Date.UTC(2026,9,27), stamp=(offset:number)=>new Date(start+offset).toISOString();
  const mission={id:'job',mine_id:'mine',level:1,army:{infantry:20,armor:0,artillery:0,spy:0},from_x:0,from_y:0,to_x:6,to_y:6,
    started_at:stamp(0),arrives_at:stamp(60000),gathers_at:stamp(120000),returns_at:stamp(180000)};
  const job=miningJob(mission,start);
  expect(expeditionMapProgress(job,start-1000)).toBe(0);
  expect(expeditionMapProgress(job,start+30000)).toBe(.5);
  expect(expeditionMapProgress(job,start+90000)).toBe(1);
  expect(expeditionMapProgress(job,start+150000)).toBe(.5);
  expect(expeditionMapProgress(job,start+190000)).toBe(0);
  expect(expeditionMapProgress({...job,arrives_at:'bad'},start)).toBeNull();
});
it('replaces a stale outbound view with a recalled expedition returning from its actual position', () => {
  const start = Date.UTC(2026, 9, 27), stamp = (offset: number) => new Date(start + offset).toISOString();
  const mission = { id:'job',mine_id:'mine',level:1,army:{infantry:20,armor:0,artillery:0,spy:0},from_x:0,from_y:0,to_x:6,to_y:6,
    started_at:stamp(0),arrives_at:stamp(60_000),gathers_at:stamp(120_000),returns_at:stamp(180_000) };
  const outbound = miningJob(mission,start);
  expect(canRecallExpedition(outbound, start+15_000)).toBe(true);
  expect(canRecallExpedition(outbound, start+60_000)).toBe(false);
  const [returned] = armyJobsWithExpeditions([outbound], [{ ...mission,
    arrives_at:stamp(15_000),gathers_at:stamp(15_000),recalled_at:stamp(15_000),recall_progress:.25,returns_at:stamp(30_000),
  }], start+15_000);
  expect(returned).toMatchObject({ status:'returning', mining_phase:'Returning after recall' });
  expect(canRecallExpedition(returned,start+15_000)).toBe(false);
  expect(expeditionMapProgress(returned,start+15_000)).toBe(.25);
  expect(expeditionMapProgress(returned,start+22_500)).toBe(.125);
  expect(expeditionMapProgress(returned,start+30_000)).toBe(0);
});
it('uses level-based reward ranges and exposes a clear power gate',()=>{
  expect(miningRules(1)).toMatchObject({minSilver:4000,maxSilver:6000,power:80});
  expect(miningRules(5)).toMatchObject({minSilver:20000,maxSilver:30000,power:2000});
  expect(miningRules(NaN)).toEqual(miningRules(1));
  expect(miningQuote(account,{...mine,level:5},miningArmy(account,2000)).ready).toBe(false);
});
it('allows a weaker expedition only when the server supports it, without bypassing supply or reserve checks',()=>{
  const weak = {infantry:1,armor:0,artillery:0,spy:0};
  expect(miningQuote(account,mine,weak)).toMatchObject({belowRecommendedPower:true,ready:false});
  const updated = {...account,army_expansion_version:3};
  expect(miningQuote(updated,mine,weak)).toMatchObject({belowRecommendedPower:true,ready:true});
  expect(miningQuote({...updated,supplies:0},mine,weak).ready).toBe(false);
  expect(miningQuote({...updated,defense_reserve:{infantry:100,armor:0,artillery:0,spy:0}},mine,weak).ready).toBe(false);
});
it('quotes the same bounded success probability as the server',()=>{
  expect(expeditionSuccessChance(0,100)).toBe(.05);
  expect(expeditionSuccessChance(40,100)).toBe(.4);
  expect(expeditionSuccessChance(99,100)).toBe(.95);
  expect(expeditionSuccessChance(100,100)).toBe(1);
  expect(miningQuote({...account,army_expansion_version:4},mine,{infantry:10,armor:0,artillery:0,spy:0}))
    .toMatchObject({successChance:.5,ready:true});
});
it('quotes slower mixed marches only on the updated server',()=>{
  const mixed={infantry:1,armor:1,artillery:0,spy:0};
  expect(worldArmyMarchSpeed(mixed)).toBe(80);
  expect(worldArmyMarchSpeed({infantry:0,armor:0,artillery:0,spy:1})).toBe(140);
  expect(worldArmyMarchSpeed({infantry:0,armor:0,artillery:0,spy:0})).toBe(100);
  const updated={...account,army_expansion_version:5,troops:{...account.troops,armor:1}};
  const legacy=miningQuote({...updated,army_expansion_version:4},mine,mixed);
  const result=miningQuote(updated,mine,mixed);
  expect(result.travelSeconds).toBe(Math.ceil(legacy.travelSeconds*1.25));
});
it('quotes the campaign cargo cap, escort speed and carrier availability', () => {
  const player = { ...account, campaign_version: 2, army_expansion_version: 7, logistics_roster: { cargo_carrier: 1 } };
  const army = { infantry: 20, armor: 0, artillery: 0, spy: 0 };
  const foot = miningQuote(player, mine, army);
  const escort = miningQuote(player, mine, army, { cargo_carrier: 1 });
  expect(foot).toMatchObject({ capacity: 3800, minSilver: 3800, maxSilver: 3800 });
  expect(escort).toMatchObject({ capacity: 9800, minSilver: 4000, maxSilver: 6000, ready: true });
  expect(escort.travelSeconds).toBe(Math.ceil(foot.travelSeconds / .7));
  expect(miningQuote(player, mine, army, { cargo_carrier: 2 }).ready).toBe(false);
});
it('preserves legacy training quotes and uses the server cohort rules only when enabled',()=>{
  expect(trainingQuote(account,'infantry',100)).toMatchObject({credits:2000,seconds:400});
  const upgraded={...account,army_expansion_version:1};
  expect(trainingQuote(upgraded,'infantry',500)).toMatchObject({credits:7500,seconds:200});
  expect(trainingBatchLimit(upgraded)).toBe(500);expect(troopCapacity(upgraded)).toBe(3000);expect(trainingSlots(upgraded)).toBe(3);
  expect(trainingBatchLimit(account)).toBe(100);expect(troopCapacity(account)).toBe(1000);
});
it('keeps marching troops in the living roster through each mining phase without granting loot',()=>{
  const start=Date.UTC(2026,9,27), mission={id:'job',mine_id:'mine',level:1,army:{infantry:20,armor:0,artillery:0,spy:0},from_x:0,from_y:0,to_x:6.5,to_y:6.5,
    started_at:new Date(start).toISOString(),arrives_at:new Date(start+60000).toISOString(),gathers_at:new Date(start+120000).toISOString(),returns_at:new Date(start+180000).toISOString()};
  for(const [elapsed,phase]of [[0,'Marching to mine'],[61000,'Mining silver'],[121000,'Returning from site']] as const){
    const job=miningJob(mission,start+elapsed);expect(job.mining_phase).toBe(phase);expect(job.loot_credits).toBeUndefined();
    const roster=armyRoster(account,[job]);expect(roster.marching).toBe(20);expect(roster.living).toBe(120);
  }
});
import { expeditionLosses } from './armyExpedition';

test('expedition losses explain wounded and lost per unit and tolerate old receipts', () => {
  expect(expeditionLosses({ casualties: null, wounded: null })).toEqual([]);
  expect(expeditionLosses({
    casualties: { infantry: 8, armor: 2, artillery: 0, spy: 0 },
    wounded: { infantry: 5, armor: 8, artillery: 0, spy: 0 },
  })).toEqual([{ unit: 'infantry', wounded: 5, lost: 3 }, { unit: 'armor', wounded: 2, lost: 0 }]);
});

it('lists available resources before occupied sites and uses distance within each group', () => {
  const mine = { id: 'near', world_id: 1, x: 5, y: 5, level: 1, busy_until: null };
  const now = Date.UTC(2026, 9, 27);
  const sites = [
    { ...mine, id: 'busy', level: 4, x: 4, busy_until: new Date(now + 1).toISOString() },
    { ...mine, id: 'far', x: 10 },
    mine,
  ];
  const ordered = nearbyExpeditions(sites, { x: 4, y: 5 }, now);
  expect(ordered.map(row => row.site.id)).toEqual(['near', 'far', 'busy']);
  expect(ordered[0].kind).toBe('mine');
  expect(nearbyExpeditions(sites, { x: 4, y: 5 }, now + 1)[0].site.id).toBe('busy');
});
