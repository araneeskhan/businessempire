/**
 * How much the 3D scenes (town, property and industry districts) animate.
 *
 * ⚠️ The town used to redraw ~30 times a second for as long as the Dashboard
 * was open, to move cars, people, water and a boat. On a phone expo-gl draws
 * on the JS thread, so every frame competed with game logic and taps — the
 * main cause of lag on budget phones (measured in the Nov 2026 audit: the
 * screen was busy 7.9 s of every 8 s while idle, React only ~1.4 commits/s).
 *
 * Scenes now draw ON DEMAND (camera moves, purchases, highlights) and run
 * ambient life only:
 *   high     → always, ~30 fps (the old behaviour)
 *   balanced → for AMBIENT_AWAKE_MS after the scene opens or is touched, ~15 fps
 *   low      → never; the scene is a still picture between interactions
 * Reduce motion forces `low`.
 */
export type GraphicsQuality = 'high' | 'balanced' | 'low';
export const GRAPHICS_QUALITIES: readonly GraphicsQuality[] = ['high', 'balanced', 'low'];
export const DEFAULT_GRAPHICS: GraphicsQuality = 'balanced';
export const AMBIENT_AWAKE_MS = 12_000;

const FRAME_MS: Record<GraphicsQuality, number | null> = { high: 33, balanced: 66, low: null };

export function sanitizeGraphics(value: unknown): GraphicsQuality {
  return typeof value === 'string' && (GRAPHICS_QUALITIES as readonly string[]).includes(value)
    ? value as GraphicsQuality : DEFAULT_GRAPHICS;
}

export function effectiveGraphics(quality: unknown, reducedMotion: boolean): GraphicsQuality {
  return reducedMotion ? 'low' : sanitizeGraphics(quality);
}

/** Minimum gap between ambient frames, or null when ambient life is off. */
export function ambientFrameMs(quality: GraphicsQuality): number | null { return FRAME_MS[quality]; }

/** Should ambient animation still be running `now`, given the last wake-up? */
export function ambientActive(quality: GraphicsQuality, wokeAt: number, now: number): boolean {
  if (quality === 'high') return true;
  if (quality === 'low') return false;
  return now - wokeAt < AMBIENT_AWAKE_MS;
}
