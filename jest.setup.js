// AsyncStorage is a native module with no implementation under Node, so any
// suite importing gameStore (which wires zustand's persist middleware to it)
// would fail at import time. The package ships an in-memory mock for exactly
// this case.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

// expo-haptics and expo-notifications reach for native bindings from store
// actions (purchases, notification scheduling). Tests drive those actions, so
// they need to be no-ops rather than throw.
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    release: jest.fn(),
    addListener: jest.fn(),
  })),
  setIsAudioActiveAsync: jest.fn(),
  setAudioModeAsync: jest.fn(),
}));
