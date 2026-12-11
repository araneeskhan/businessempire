import { CITY_PLOT_COUNT, layoutCity, planFits } from './cityPlan';

// Map area = screen minus status bar and tab bar; HUD heights measured from the
// header + balances (top) and function bar + task card (bottom).
const PHONES = [
  { w: 360, h: 546 }, { w: 393, h: 760 }, { w: 412, h: 830 }, { w: 800, h: 1180 },
  { w: 360, h: 620 },
];
const HUDS = [{ top: 112, bottom: 122, left: 76 }, { top: 150, bottom: 150, left: 76 }];

describe('layoutCity', () => {
  for (const { w, h } of PHONES) for (const ins of HUDS) {
    it(`fits with no overlaps at ${w}×${h}, HUD ${ins.top}/${ins.bottom}`, () => {
      const plan = layoutCity(w, h, ins);
      expect(plan.fits).toBe(true);
      expect(plan.spots).toHaveLength(CITY_PLOT_COUNT);
      expect(planFits(plan, w, h, ins, true)).toBe(true);
      // Tap targets never fall below a readable size.
      expect(plan.size).toBeGreaterThanOrEqual(34);
    });
  }

  it('prefers the ring on a roomy screen and falls back to the grid on a short one', () => {
    expect(layoutCity(412, 830, HUDS[0]).mode).toBe('ring');
    expect(layoutCity(360, 546, HUDS[1]).mode).toBe('grid');
  });

  it('still returns a drawable plan in a very short window', () => {
    const plan = layoutCity(360, 440, HUDS[1]);
    expect(plan.spots).toHaveLength(CITY_PLOT_COUNT);
    expect(plan.size).toBeGreaterThanOrEqual(34);
  });

  it('is deterministic', () => {
    expect(layoutCity(393, 760, HUDS[0])).toEqual(layoutCity(393, 760, HUDS[0]));
  });

  it('keeps the builder chip above the map area', () => {
    const plan = layoutCity(393, 760, HUDS[0]);
    expect(plan.badge.y).toBeLessThan(plan.corners.tl.y - plan.mark / 2);
  });
});
