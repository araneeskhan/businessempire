import { skylinePath } from './DistrictBackdrop';

describe('district skyline', () => {
  it('is deterministic per district and differs between districts', () => {
    expect(skylinePath('Crime:near', 390, 200, 70, 30)).toBe(skylinePath('Crime:near', 390, 200, 70, 30));
    expect(skylinePath('Crime:near', 390, 200, 70, 30)).not.toBe(skylinePath('Army:near', 390, 200, 70, 30));
  });
  it('is one closed shape that stays on the baseline and inside the height', () => {
    const d = skylinePath('HQ:far', 390, 170, 100, 22);
    expect(d.startsWith('M0 170')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    const ys = [...d.matchAll(/-?\d+(\.\d+)? (-?\d+(\.\d+)?)/g)].map(m => Number(m[2]));
    expect(Math.max(...ys)).toBeLessThanOrEqual(170);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
  });
});
