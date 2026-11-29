import { ARMY_ROSTER, homeClassForWorld, worldUnitForHome } from './rosterIdentity';
import { TROOP_CATALOG, TROOP_BY_ID } from './troops';
import { WORLD_ALL_UNITS, WORLD_UNIT_RULES } from './world';

describe('one roster', () => {
  it('lists every home class exactly once', () => {
    expect(ARMY_ROSTER.map(r => r.home).sort()).toEqual(TROOP_CATALOG.map(d => d.id).sort());
  });
  it('maps every World unit to exactly one home class', () => {
    for (const unit of WORLD_ALL_UNITS) expect(ARMY_ROSTER.filter(r => r.world === unit)).toHaveLength(1);
  });
  it('shows a World unit under the same name as its home class', () => {
    for (const unit of WORLD_ALL_UNITS) expect(WORLD_UNIT_RULES[unit].name).toBe(TROOP_BY_ID[homeClassForWorld(unit)].name);
  });
  it('round-trips', () => {
    for (const unit of WORLD_ALL_UNITS) expect(worldUnitForHome(homeClassForWorld(unit))).toBe(unit);
  });
});
