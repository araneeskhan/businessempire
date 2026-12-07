import { backdropTrees } from './TownBackdrop';

describe('TownBackdrop trees', () => {
  it('is deterministic for a size (never reshuffles between renders)', () => {
    expect(backdropTrees(390, 640)).toEqual(backdropTrees(390, 640));
  });
  it('keeps the river and the main road clear and stays on screen', () => {
    const w = 390, h = 640;
    const trees = backdropTrees(w, h);
    expect(trees.length).toBeGreaterThan(10);
    for (const t of trees) {
      expect(t.x).toBeGreaterThanOrEqual(0); expect(t.x).toBeLessThanOrEqual(w);
      expect(Math.abs(t.x - w * (0.78 - (t.y / h) * 0.22))).toBeGreaterThanOrEqual(w * 0.12);
      expect(Math.abs(t.y - h * 0.56)).toBeGreaterThanOrEqual(h * 0.035);
    }
  });
});
