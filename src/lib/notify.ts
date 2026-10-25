/**
 * notify.ts — local notification scheduling for Business Empire
 *
 * All notifications are scheduled on AppState → background and cancelled on foreground.
 * No remote push infrastructure — everything is computed client-side at schedule time.
 *
 * Notification IDs (used for cancel/replace):
 *   'offline-cap'        — offline earnings are about to cap
 *   'energy-full'        — crime energy will be fully regenerated
 *   'research-done'      — active research will complete
 *   'daily-bonus'        — daily bonus is available (next midnight + 1 min buffer)
 *   'operation-<opId>'   — a running Operation (up to 3 concurrent) will resolve
 *   'auction-ending'     — the active auction will end
 *   'contract-<id>'      — a contract's deadline is approaching (up to 3 concurrent)
 *   'demand-event-ending'— the active transport demand event is about to expire
 *   'army-march-return'  — the army returns from a raid
 *   'army-training-<i>'  — a troop batch finishes training
 *   'army-heal-<i>'      — a batch of wounded returns to duty
 *   'army-spy-<target>'  — operatives return from a mission
 *   'army-research-done' — a military research project completes
 *
 * Gating rules:
 *   - All notifications: notificationsEnabled === true in gameStore
 *   - energy-full: only when crime is unlocked (player level ≥ 10, xp ≥ 4500)
 *   - research-done: only when activeResearch !== null
 *   - operation-*: only for entries in activeOperations
 *   - auction-ending: only when activeAuction !== null
 *   - contract-*: only for entries in activeContracts; this is a DEADLINE, not
 *     a guaranteed reward — the contract may or may not have hit its target
 *   - demand-event-ending: only when activeDemandEvent !== null
 *   - army-*: only for a live march / queued training / healing / spy mission
 *   - Notification is skipped if the trigger time is in the past or < 60 s away
 *     (no point waking the user for something that already happened)
 */

import * as Notifications from './localNotifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Linking } from 'react-native';
import { useGameStore, getPlayerLevel } from '../store/gameStore';
import { TROOP_BY_ID } from '../data/troops';

// ─── Platform support ────────────────────────────────────────────────────────

/**
 * expo-notifications ships no web implementation for scheduling: every
 * schedule/cancel call throws `UnavailabilityError` there rather than no-oping.
 *
 * That matters because the app's only scheduling trigger is AppState →
 * background (App.tsx), which fires on web every time the tab loses focus — so
 * on web this threw an UNHANDLED promise rejection on essentially every tab
 * switch. Harmless to gameplay, but it filled the console with red and buried
 * real errors underneath it, which is how a genuine bug goes unnoticed.
 *
 * Guarded at every entry point rather than at the call sites, so a future
 * caller can't reintroduce it by forgetting the check.
 */
// Android is the only shipping target; the check exists to exclude web.
const NOTIFICATIONS_AVAILABLE = Platform.OS === 'android';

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
  if (!NOTIFICATIONS_AVAILABLE) return false;
  try {
    // Android 13 needs a channel before requesting notification permission.
    await ensureAndroidChannel();
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return true;
    if (canAskAgain === false) {
      await Linking.openSettings().catch(() => {});
      return false;
    }
    return (await Notifications.requestPermissionsAsync()).status === 'granted';
  } catch (error) {
    console.warn('[Notifications] Permission unavailable:', error);
    return false;
  }
}

const PERMISSION_PROMPT_KEY = 'game-notification-permission-requested-v1';
let initialization: Promise<void> | null = null;

/** Ask once after startup dialogs; never override an existing in-game opt-out. */
export function initializeGameNotifications(): Promise<void> {
  if (!NOTIFICATIONS_AVAILABLE || !useGameStore.getState().notificationsEnabled) return Promise.resolve();
  if (initialization) return initialization;
  initialization = (async () => {
    try {
      await ensureAndroidChannel();
      const permission = await Notifications.getPermissionsAsync();
      if (permission.status !== 'undetermined' || permission.canAskAgain === false) return;
      if (await AsyncStorage.getItem(PERMISSION_PROMPT_KEY)) return;
      if (!useGameStore.getState().notificationsEnabled) return;
      await AsyncStorage.setItem(PERMISSION_PROMPT_KEY, 'true');
      await Notifications.requestPermissionsAsync();
    } catch (error) {
      console.warn('[Notifications] Initialization unavailable:', error);
    }
  })().finally(() => { initialization = null; });
  return initialization;
}

// ─── Core schedule/cancel helpers ────────────────────────────────────────────

const MIN_LEAD_MS = 60_000;   // don't schedule anything firing < 1 min from now

async function scheduleAt(
  id: string,
  title: string,
  body: string,
  fireAtMs: number,
): Promise<void> {
  if (!NOTIFICATIONS_AVAILABLE) return;
  const leadMs = fireAtMs - Date.now();
  if (!Number.isFinite(fireAtMs) || leadMs < MIN_LEAD_MS) return;
  if (!useGameStore.getState().notificationsEnabled) return;

  // Cancel any existing notification with the same id before re-scheduling
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});

  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title,
      body,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(fireAtMs),
      channelId: CHANNEL_ID,
    },
  });
}

export async function cancelNotification(id: string) {
  if (!NOTIFICATIONS_AVAILABLE) return;
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

export async function cancelAllGameNotifications() {
  if (!NOTIFICATIONS_AVAILABLE) return;
  const gs = useGameStore.getState();
  await Promise.all([
    cancelNotification('offline-cap'),
    cancelNotification('energy-full'),
    cancelNotification('research-done'),
    cancelNotification('daily-bonus'),
    cancelNotification('auction-ending'),
    cancelNotification('demand-event-ending'),
    cancelNotification('army-march-return'),
    cancelNotification('army-research-done'),
    ...gs.activeOperations.map(op => cancelNotification(`operation-${op.id}`)),
    ...gs.activeContracts.map(ac => cancelNotification(`contract-${ac.id}`)),
    ...gs.trainingQueue.map((_, i) => cancelNotification(`army-training-${i}`)),
    ...gs.activeHealing.map((_, i) => cancelNotification(`army-heal-${i}`)),
    ...gs.spyMissions.map(m => cancelNotification(`army-spy-${m.targetId}`)),
  ]);
}

// ─── Schedule all on background ──────────────────────────────────────────────

/**
 * Call this when AppState changes to 'background' or 'inactive'.
 * Reads current game state and schedules reminders for eligible active systems.
 */
export async function scheduleAllNotifications(): Promise<void> {
  if (!NOTIFICATIONS_AVAILABLE) return;
  const gs = useGameStore.getState();
  if (!gs.notificationsEnabled) return;

  await ensureAndroidChannel();
  if ((await Notifications.getPermissionsAsync()).status !== 'granted') return;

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

  // 5. Operations resolving ─────────────────────────────────────────────────
  // Up to 3 concurrent (regionsOperationsSlice.ts gates activeOperations.length >= 3),
  // each with its own completesAt — one notification per running op.
  for (const op of gs.activeOperations) {
    await scheduleAt(
      `operation-${op.id}`,
      'Operation resolving',
      'One of your special operations is about to conclude. Check HQ for the outcome.',
      op.completesAt,
    );
  }

  // 6. Auction ending ───────────────────────────────────────────────────────
  if (gs.activeAuction) {
    await scheduleAt(
      'auction-ending',
      'Auction ending soon',
      `Bidding on ${gs.activeAuction.name} is about to close — get your bid in.`,
      gs.activeAuction.endsAt,
    );
  }

  // 7. Contract deadlines ───────────────────────────────────────────────────
  // ActiveContract has no stored completion timestamp — only acceptedAt. The
  // deadline is derived from the catalog's durationMs. This is a DEADLINE
  // reminder, not a "you won" notification — the contract's progress metric
  // may or may not have reached its target by then.
  for (const ac of gs.activeContracts) {
    await scheduleAt(
      `contract-${ac.id}`,
      'Contract deadline approaching',
      `${ac.title} for ${ac.clientName} is about to expire — check your progress in Finance.`,
      ac.acceptedAt + ac.durationMs,
    );
  }

  // 8. Transport demand event ending ────────────────────────────────────────
  if (gs.activeDemandEvent) {
    await scheduleAt(
      'demand-event-ending',
      'Demand event ending soon',
      'A transport demand surge is about to expire — cash in while it lasts.',
      gs.activeDemandEvent.expiresAt,
    );
  }

  // 9. Army marching home ───────────────────────────────────────────────────
  if (gs.activeMarch) {
    await scheduleAt(
      'army-march-return',
      'Your army is returning',
      `The force sent against ${gs.activeMarch.targetName} is on its way back with the spoils.`,
      gs.activeMarch.returnsAt,
    );
  }

  // 10. Troop training finished ─────────────────────────────────────────────
  // One per batch, keyed by index — the queue is short and stable while the
  // app is backgrounded, and scheduleAt cancels-then-replaces by id.
  for (let i = 0; i < gs.trainingQueue.length; i++) {
    const batch = gs.trainingQueue[i];
    const def = TROOP_BY_ID[batch.classId];
    await scheduleAt(
      `army-training-${i}`,
      'Troops ready',
      `${batch.count.toLocaleString()}× ${def?.name ?? 'recruits'} have finished training.`,
      batch.completesAt,
    );
  }

  // 11. Wounded back on duty ────────────────────────────────────────────────
  for (let i = 0; i < gs.activeHealing.length; i++) {
    const batch = gs.activeHealing[i];
    const def = TROOP_BY_ID[batch.classId];
    await scheduleAt(
      `army-heal-${i}`,
      'Troops recovered',
      `${batch.count.toLocaleString()}× ${def?.name ?? 'wounded'} are fit for duty again.`,
      batch.readyAt,
    );
  }

  // 12. Military research finished ─────────────────────────────────────────
  if (gs.activeMilitaryResearch) {
    await scheduleAt(
      'army-research-done',
      'Military research complete',
      'Your latest doctrine is ready — the whole army benefits from it.',
      gs.activeMilitaryResearch.completesAt,
    );
  }

  // 13. Operatives returning ────────────────────────────────────────────────
  for (const mission of gs.spyMissions) {
    await scheduleAt(
      `army-spy-${mission.targetId}`,
      'Operatives returning',
      `Your team is coming back from ${mission.targetName} with what they found.`,
      mission.returnsAt,
    );
  }
}
