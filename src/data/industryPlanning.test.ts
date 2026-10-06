import { INDUSTRY_FACILITIES } from './industry';
import { facilityStatus, industryRestockPlan, industryRouteBenefit } from './industryPlanning';
it('aggregates shared input demand and excludes paused lines', () => {
  const plan = industryRestockPlan({ foundry: { level: 2, active: true, route: 'export' }, arsenal: { level: 1, active: true, route: 'military' },
    refinery: { level: 1, active: false, route: 'export' } }, { iron_ore: 9 }, 5);
  expect(plan).toEqual({ orders: [{ material: 'iron_ore', qty: 26 }], units: 26, cost: 2600 });
});
it('does not order already supplied inputs or accept unbounded plans', () => {
  const facilities = { foundry: { level: 1, active: true, route: 'export' as const } };
  expect(industryRestockPlan(facilities, { iron_ore: 20 }, 5).units).toBe(0);
  expect(industryRestockPlan(facilities, {}, 11).units).toBe(0);
});
it('accounts for consumed inputs before checking output storage', () => {
  const foundry = INDUSTRY_FACILITIES[0], facility = { level: 1, active: true, route: 'domestic' as const };
  expect(facilityStatus(foundry, facility, { iron_ore: 2 }, 150, 150)).toBe('running');
  expect(facilityStatus(foundry, facility, { iron_ore: 2 }, 150, 151)).toBe('storage');
  expect(facilityStatus(foundry, { ...facility, route: 'export' }, { iron_ore: 2 }, 150, 151)).toBe('running');
  expect(facilityStatus(foundry, facility, { iron_ore: 1 }, 150, 20)).toBe('inputs');
});
it('never labels retained steel as direct army supplies', () => {
  expect(industryRouteBenefit(INDUSTRY_FACILITIES[0], 'military')).toContain('retained');
  expect(industryRouteBenefit(INDUSTRY_FACILITIES.find(f => f.id === 'arsenal')!, 'military')).toContain('Not World Army');
});
