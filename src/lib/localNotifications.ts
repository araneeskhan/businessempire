/**
 * Local reminders only. With the pinned Expo SDK 54 notifications package,
 * importing its root also starts DevicePushTokenAutoRegistration, which logs
 * an Android Expo Go error even when the game never requests a push token.
 * Keep these imports isolated and verify them when upgrading Expo.
 */
export { default as setNotificationChannelAsync } from 'expo-notifications/build/setNotificationChannelAsync';
export { default as scheduleNotificationAsync } from 'expo-notifications/build/scheduleNotificationAsync';
export { default as cancelScheduledNotificationAsync } from 'expo-notifications/build/cancelScheduledNotificationAsync';
export { getPermissionsAsync, requestPermissionsAsync } from 'expo-notifications/build/NotificationPermissions';
export { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';
export { SchedulableTriggerInputTypes } from 'expo-notifications/build/Notifications.types';
