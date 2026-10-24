import { worldTerrain, terrainPower, reserveIssue, intelligenceBounds } from './worldTactics';
import { attackMultiplier, combatEstimate, defenseMultiplier, missionQuote, upgradeImpact } from './worldMilitary';
import { battleDebrief, intelFreshness } from './battleDebrief';
import { emptyWorldArmy, type WorldAccount, type WorldEstate, type WorldReport } from './world';

const infantry = { ...emptyWorldArmy(), infantry: 10 };
const account = { troops: infantry, defense_reserve: { ...emptyWorldArmy(), infantry: 5 }, weapons_level: 0, logistics_level: 0, x: 0, y: 0 } as WorldAccount;
const intel: WorldReport = { id: 'intel', job_id: 'job', kind: 'spy', created_at: new Date(60000).toISOString(), captured_at: new Date(0).toISOString(),
  expires_at: new Date(600000).toISOString(), title: '', detail: '', outcome: 'success', loot: 0,
  enemy_army_min: { ...emptyWorldArmy(), infantry: 8 }, enemy_army_max: { ...emptyWorldArmy(), infantry: 12 } };
it('derives repeatable public terrain and unit-specific power', () => {
  expect(worldTerrain(0, 0)).toBe('plains'); expect(worldTerrain(8, 0)).toBe('urban'); expect(worldTerrain(0, 8)).toBe('highlands');
  expect(terrainPower(infantry, 'urban')).toBeCloseTo(46);
  expect(terrainPower({ ...emptyWorldArmy(), armor: 10 }, 'highlands')).toBeCloseTo(88);
  expect(terrainPower({ ...infantry, spy: 200 }, 'plains')).toBe(40);
});
it('protects absolute reserves even over repeated dispatches', () => {
  expect(reserveIssue(account, { ...infantry, infantry: 5 })).toBeNull();
  expect(reserveIssue({ ...account, troops: { ...infantry, infantry: 5 } }, { ...infantry, infantry: 1 })).not.toBeNull();
  expect(reserveIssue({ ...account, troops: { ...infantry, infantry: 2 } }, emptyWorldArmy())).toBeNull();
});
it('prices terrain supply requirements and combat power consistently', () => {
  const q = missionQuote(account, { x: 8, y: 0 } as WorldEstate, infantry, 'raid', 'balanced');
  expect(q.terrain).toBe('urban'); expect(q.power).toBe(46);
  expect(q.supplies).toBe(Math.ceil((Math.ceil(10 / 3) + Math.ceil(q.seconds / 30)) * 1.1));
  const result = combatEstimate(infantry, infantry, 1, 1, 'urban');
  expect(result.attackPower).toBe(46); expect(result.defensePower).toBe(51); expect(result.advantage).toBe(false);
});
it('widens intelligence with age without revealing an exact private roster', () => {
  expect(intelligenceBounds(intel, 0)).toMatchObject({ low: { infantry: 8 }, high: { infantry: 12 } });
  expect(intelligenceBounds(intel, 300000)).toMatchObject({ low: { infantry: 6 }, high: { infantry: 14 } });
  expect(intelligenceBounds(intel, 600000)).toBeNull();
  expect(intelFreshness(intel, 120000).age).toBe(120);
  expect(intel.enemy_army).toBeUndefined();
});
it('reads legacy intel and explains defender perspective and terrain', () => {
  expect(intelligenceBounds({ ...intel, enemy_army_min: undefined, enemy_army_max: undefined, enemy_army: infantry }, 0)?.low).toEqual(infantry);
  const report = { ...intel, kind: 'raid', outcome: 'victory', perspective: 'defender', terrain: 'urban',
    attack_power: 100, defense_power: 120, attack_counter: 15, defense_counter: 2 } as WorldReport;
  const result = battleDebrief(report)!;
  expect(result.summary).toContain('defender'); expect(result.factors.join(' ')).toContain('Urban district');
  expect(result.advice).toContain('Enemy counters');
  expect(battleDebrief({ ...report, attack_power: 120 })!.summary).toContain('Rounded powers were level');
});
it('quotes current and next facility benefits without giving walls an attack bonus', () => {
  const base = { ...account, barracks_level: 1, hospital_level: 1, fort_level: 1,
    armor_level: 0, defense_posture: 'balanced' } as WorldAccount;
  expect(upgradeImpact(base, 'barracks')).toEqual({ label: 'Roster capacity', current: '1000', next: '1250' });
  expect(upgradeImpact(base, 'hospital')).toEqual({ label: 'Hospital beds', current: '200', next: '300' });
  expect(upgradeImpact(base, 'fort')).toEqual({ label: 'Home defense modifier', current: 'x1.08', next: 'x1.16' });
  expect(attackMultiplier({ ...base, fort_level: 5 }, 'balanced')).toBe(attackMultiplier(base, 'balanced'));
  expect(defenseMultiplier({ ...base, fort_level: 5 })).toBeGreaterThan(defenseMultiplier(base));
  expect(upgradeImpact(base, 'weapons')).toEqual({ label: 'Attack modifier', current: 'x1.00', next: 'x1.06' });
  expect(upgradeImpact(base, 'logistics')).toEqual({ label: 'Travel multiplier', current: 'x1.00', next: 'x0.96' });
  const capped = upgradeImpact({ ...base, barracks_level: 5 }, 'barracks');
  expect(capped.next).toBe(capped.current);
});
