import { useGameStore } from '../store/gameStore';
import { effectiveGraphics, type GraphicsQuality } from '../data/sceneMotion';

/** The 3D motion budget to hand a scene: the player's setting, or 'low' under Reduce motion. */
export function useGraphicsQuality(): GraphicsQuality {
  return useGameStore(s => effectiveGraphics(s.graphicsQuality, s.reducedMotion));
}
