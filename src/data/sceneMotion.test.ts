import { AMBIENT_AWAKE_MS, ambientActive, ambientFrameMs, effectiveGraphics, sanitizeGraphics } from './sceneMotion';

describe('3D scene motion budget', () => {
  it('balanced animates only for a short window after a wake-up', () => {
    expect(ambientActive('balanced', 0, AMBIENT_AWAKE_MS - 1)).toBe(true);
    expect(ambientActive('balanced', 0, AMBIENT_AWAKE_MS)).toBe(false);
  });
  it('high always animates, low never does', () => {
    expect(ambientActive('high', 0, 1e12)).toBe(true);
    expect(ambientActive('low', 0, 0)).toBe(false);
    expect(ambientFrameMs('low')).toBeNull();
    expect(ambientFrameMs('balanced')!).toBeGreaterThan(ambientFrameMs('high')!);
  });
  it('reduce motion forces low, and junk falls back to balanced', () => {
    expect(effectiveGraphics('high', true)).toBe('low');
    expect(sanitizeGraphics('ultra')).toBe('balanced');
    expect(sanitizeGraphics(undefined)).toBe('balanced');
  });
});
