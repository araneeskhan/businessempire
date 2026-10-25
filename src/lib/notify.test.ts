import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from './localNotifications';
import { Linking } from 'react-native';
import { initializeGameNotifications, requestNotificationPermission, scheduleAllNotifications } from './notify';

jest.mock('react-native', () => ({ Platform: { OS: 'android' }, Linking: { openSettings: jest.fn() } }));
jest.mock('./localNotifications', () => ({
  AndroidImportance: { DEFAULT: 5 }, SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationChannelAsync: jest.fn(), getPermissionsAsync: jest.fn(), requestPermissionsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(), scheduleNotificationAsync: jest.fn(),
}));
const mockState: any = {};
jest.mock('../store/gameStore', () => ({ useGameStore: { getState: () => mockState }, getPlayerLevel: () => 1 }));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  Object.assign(mockState, { notificationsEnabled: true, lastTickTime: Date.now(), activeResearch: null,
    activeOperations: [], activeAuction: null, activeContracts: [], activeDemandEvent: null,
    activeMarch: null, trainingQueue: [], activeHealing: [], activeMilitaryResearch: null, spyMissions: [] });
  (Notifications.setNotificationChannelAsync as jest.Mock).mockResolvedValue(null);
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'undetermined', canAskAgain: true });
  (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
  (Notifications.cancelScheduledNotificationAsync as jest.Mock).mockResolvedValue(null);
  (Notifications.scheduleNotificationAsync as jest.Mock).mockResolvedValue('scheduled');
  (Linking.openSettings as jest.Mock).mockResolvedValue(undefined);
});

it('creates the Android channel before asking once, deduplicating concurrent initialization', async () => {
  await Promise.all([initializeGameNotifications(), initializeGameNotifications()]);
  await initializeGameNotifications();
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect((Notifications.setNotificationChannelAsync as jest.Mock).mock.invocationCallOrder[0])
    .toBeLessThan((Notifications.requestPermissionsAsync as jest.Mock).mock.invocationCallOrder[0]);
});
it('preserves existing notification opt-outs', async () => {
  mockState.notificationsEnabled = false;
  await initializeGameNotifications();
  expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
});
it.each(['granted', 'denied'])('does not automatically re-prompt a %s permission', async status => {
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status, canAskAgain: true });
  await initializeGameNotifications();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(Linking.openSettings).not.toHaveBeenCalled();
});
it('does not prompt if its one-time marker cannot be saved', async () => {
  const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
  (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk unavailable'));
  await expect(initializeGameNotifications()).resolves.toBeUndefined();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  warning.mockRestore();
});
it('lets an explicit Settings action request permission again when Android allows it', async () => {
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'denied', canAskAgain: true });
  await expect(requestNotificationPermission()).resolves.toBe(true);
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(Linking.openSettings).not.toHaveBeenCalled();
});
it('opens OS Settings only for an explicit request that cannot be prompted again', async () => {
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'denied', canAskAgain: false });
  await expect(requestNotificationPermission()).resolves.toBe(false);
  expect(Linking.openSettings).toHaveBeenCalledTimes(1);
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
});
it('contains native permission errors', async () => {
  const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
  (Notifications.getPermissionsAsync as jest.Mock).mockRejectedValueOnce(new Error('native unavailable'));
  await expect(requestNotificationPermission()).resolves.toBe(false);
  warning.mockRestore();
});
it('never schedules reminders without Android permission', async () => {
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'denied' });
  await scheduleAllNotifications();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});
it('schedules valid reminders on the game channel in the date trigger', async () => {
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
  mockState.activeResearch = { completesAt: NaN };
  await scheduleAllNotifications();
  const calls = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls.map(([notification]) => notification);
  expect(calls.length).toBeGreaterThan(0);
  expect(calls.some(notification => notification.identifier === 'research-done')).toBe(false);
  for (const notification of calls) {
    expect(notification.trigger.channelId).toBe('business-empire');
    expect(Number.isFinite(notification.trigger.date.getTime())).toBe(true);
    expect(notification.content.channelId).toBeUndefined();
  }
});
