import { useGameStore } from '../store/gameStore';

/** Returns true when the user has enabled Reduced Motion in Settings. */
export function useReducedMotion(): boolean {
  return useGameStore(s => s.reducedMotion);
}
