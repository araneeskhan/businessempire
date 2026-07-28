/**
 * notify.ts — local notification scheduling for Business Empire
 *
 * All notifications are scheduled on AppState → background and cancelled on foreground.
 * No remote push infrastructure — everything is computed client-side at schedule time.
 *
 * Notification IDs (used for cancel/replace):
 *   'offline-cap'    — offline earnings are about to cap
 *   'energy-full'    — crime energy will be fully regenerated
 *   'research-done'  — active research will complete
 *   'daily-bonus'    — daily bonus is available (next midnight + 1 min buffer)
 *
 * Gating rules:
 *   - All notifications: notificationsEnabled === true in gameStore
 *   - energy-full: only when crime is unlocked (player level ≥ 10, xp ≥ 4500)
 *   - research-done: only when activeResearch !== null
 *   - Notification is skipped if the trigger time is in the past or < 60 s away
 *     (no point waking the user for something that already happened)
 */

import * as Notifications from 'expo-notifications';
import { Platform, Linking } from 'react-native';
import { useGameStore, getPlayerLevel } from '../store/gameStore';

// ─── Android channel ─────────────────────────────────────────────────────────

const CHANNEL_ID = 'business-empire';

export async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name:       'Business Empire',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 200],
    lightColor: '#7C3AED',
  });
}

// ─── Permission ───────────────────────────────────────────────────────────────

/**
 * Request notification permission. Call this at a natural moment (after
 * first prestige, or in Settings when the user enables the toggle).
 * Returns true if permission was granted.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  if (existing === 'denied') {
    // System-level denied — can't prompt again, send user to OS settings.
    await Linking.openSettings().catch(() => {});
    return false;
  }
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

// ─── Core schedule/cancel helpers ────────────────────────────────────────────

const MIN_LEAD_MS = 60_000;   // don't schedule anything firing < 1 min from now

async function scheduleAt(
  id: string,
  title: string,
  body: string,
  fireAtMs: number,
): Promise<void> {
  const leadMs = fireAtMs - Date.now();
  if (leadMs < MIN_LEAD_MS) return;   // already past or too close

  // Cancel any existing notification with the same id before re-scheduling
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});

  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title,
      body,
      sound: true,
      ...(Platform.OS === 'android' && { channelId: CHANNEL_ID }),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(fireAtMs),
    },
  });
}

export async function cancelNotification(id: string) {
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

export async function cancelAllGameNotifications() {
  await Promise.all([
    cancelNotification('offline-cap'),
    cancelNotification('energy-full'),
    cancelNotification('research-done'),
    cancelNotification('daily-bonus'),
  ]);
}

// ─── Schedule all on background ──────────────────────────────────────────────

/**
 * Call this when AppState changes to 'background' or 'inactive'.
 * Reads current game state and schedules up to 4 local notifications.
 */
export async function scheduleAllNotifications(): Promise<void> {
  const gs = useGameStore.getState();
  if (!gs.notificationsEnabled) return;

  await ensureAndroidChannel();

  const now = Date.now();

  // 1. Offline earnings cap ─────────────────────────────────────────────────
  // MAX_OFFLINE_SECONDS from useOfflineEarnings.ts = 1 hour
  const MAX_OFFLINE_MS = 1 * 3600 * 1000;
  const offlineCapAt   = gs.lastTickTime + MAX_OFFLINE_MS;
  await scheduleAt(
    'offline-cap',
    'Offline earnings capping soon',
    'Your businesses are running at full capacity — collect your income!',
    offlineCapAt,
  );

  // 2. Crime energy full ────────────────────────────────────────────────────
  // Only schedule when crime tab is unlocked (player level ≥ 10 = xp ≥ 4500)
  const playerLevel = getPlayerLevel(gs.xp);
  if (playerLevel >= 10) {
    const missing   = gs.crimeMaxEnergy - gs.crimeEnergy;
    if (missing > 0) {
      // Energy regen: 1 point per ONLINE_TICK_MS (1.5 minutes)
      const REGEN_MS_PER_POINT = 1.5 * 60_000;
      const energyFullAt       = now + missing * REGEN_MS_PER_POINT;
      await scheduleAt(
        'energy-full',
        'Crime energy fully restored',
        'Your crew is ready. Run your next crime operation.',
        energyFullAt,
      );
    }
  }

  // 3. Research complete ────────────────────────────────────────────────────
  if (gs.activeResearch) {
    await scheduleAt(
      'research-done',
      'Research complete',
      'Your scientists finished their work. Check HQ to collect the upgrade.',
      gs.activeResearch.completesAt,
    );
  }

  // 4. Daily bonus ──────────────────────────────────────────────────────────
  // Fire at the next local midnight + 1 min (so the clock has ticked over)
  const tomorrow        = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 1, 0, 0);   // 00:01 local time
  await scheduleAt(
    'daily-bonus',
    'Daily bonus ready',
    'Claim your daily reward and keep your streak alive!',
    tomorrow.getTime(),
  );
}
