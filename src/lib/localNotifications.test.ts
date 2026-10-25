import * as Notifications from './localNotifications';

// Fail if a local-reminder import ever evaluates the remote push entry points.
jest.mock('expo-notifications', () => { throw new Error('Local reminders loaded the push-enabled barrel'); });
jest.mock('expo-notifications/build/DevicePushTokenAutoRegistration.fx', () => { throw new Error('Local reminders started remote registration'); });
jest.mock('expo-notifications/build/TokenEmitter', () => { throw new Error('Local reminders loaded push token listeners'); });

it('loads the real local-only API without importing or starting remote push', () => {
  for (const name of ['setNotificationChannelAsync','scheduleNotificationAsync','cancelScheduledNotificationAsync','getPermissionsAsync','requestPermissionsAsync'] as const) {
    expect(typeof Notifications[name]).toBe('function');
  }
  expect(Notifications.AndroidImportance.DEFAULT).toBe(5);
  expect(Notifications.SchedulableTriggerInputTypes.DATE).toBe('date');
});
