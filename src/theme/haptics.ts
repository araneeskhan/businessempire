/**
 * Haptics wrapper — all haptic calls go through this module.
 * Components import from here; never import expo-haptics directly.
 *
 * When hapticsEnabled is false in the game store, all calls are no-ops.
 *
 * Mapping:
 *   tap()     → Light impact  (button press, chip select)
 *   medium()  → Medium impact (manager hire, upgrade buy)
 *   success() → Success notification (goal claim, achievement, purchase OK)
 *   warning() → Warning notification (heat spike, loan due)
 *   error()   → Error notification  (can't afford, bust, failed action)
 *   heavy()   → Heavy impact (prestige, major milestone)
 */
import * as ExpoHaptics from 'expo-haptics';

// Lazy import avoids a circular dep (gameStore → haptics → gameStore).
// Called at trigger time, not at module load.
function isEnabled(): boolean {
  try {
    // Dynamic require so this module can be loaded before the store is ready.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { useGameStore } = require('../store/gameStore');
    return useGameStore.getState().hapticsEnabled !== false;
  } catch {
    return true;
  }
}

function safe(fn: () => Promise<void>) {
  return () => {
    if (!isEnabled()) return;
    fn().catch(() => {});
  };
}

export const haptics = {
  tap:     safe(() => ExpoHaptics.impactAsync(ExpoHaptics.ImpactFeedbackStyle.Light)),
  medium:  safe(() => ExpoHaptics.impactAsync(ExpoHaptics.ImpactFeedbackStyle.Medium)),
  heavy:   safe(() => ExpoHaptics.impactAsync(ExpoHaptics.ImpactFeedbackStyle.Heavy)),
  success: safe(() => ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Success)),
  warning: safe(() => ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Warning)),
  error:   safe(() => ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Error)),
} as const;
