import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThrottledStorage, throttledJSONStorage, throttledStorage } from './throttledStorage';

describe('throttledStorage', () => {
  it('preserves invalid disk data and rejects it instead of replacing it with a fresh save', async () => {
    for (const value of ['broken json', 'null', '42', '{"state":null}', '{"state":[]}']) {
      await AsyncStorage.setItem('invalid-envelope', value);
      await expect(throttledJSONStorage.getItem('invalid-envelope')).rejects.toBeDefined();
      expect(await AsyncStorage.getItem('invalid-envelope')).toBe(value);
    }
    await AsyncStorage.removeItem('invalid-envelope');
  });
  afterEach(() => jest.restoreAllMocks());

  it('keeps a failed write pending and retries it on flush', async () => {
    const key = 'storage-retry-test';
    const write = jest.spyOn(AsyncStorage, 'setItem');
    write.mockRejectedValueOnce(new Error('disk unavailable'));

    await expect(throttledStorage.setItem(key, 'new-save')).rejects.toThrow('disk unavailable');
    expect(await throttledStorage.getItem(key)).toBe('new-save');

    await throttledStorage.flush();
    expect(await AsyncStorage.getItem(key)).toBe('new-save');
    await throttledStorage.removeItem(key);
  });

  it('serializes only the latest snapshot inside a write window', async () => {
    jest.useFakeTimers();
    try {
      const storage = new ThrottledStorage(false), serialize = jest.fn();
      await storage.setLazyItem('lazy-save', () => { serialize(); return 'first'; });
      for (let i = 0; i < 100; i++) {
        await storage.setLazyItem('lazy-save', () => { serialize(); return String(i); });
      }
      expect(serialize).toHaveBeenCalledTimes(1);
      await storage.flush();
      expect(serialize).toHaveBeenCalledTimes(2);
      expect(await AsyncStorage.getItem('lazy-save')).toBe('99');
      await storage.removeItem('lazy-save');
    } finally { jest.useRealTimers(); }
  });

  it('removal cancels a pending lazy snapshot', async () => {
    jest.useFakeTimers();
    try {
      const storage = new ThrottledStorage(false), serialize = jest.fn(() => 'stale');
      await storage.setItem('removed-save', 'initial');
      await storage.setLazyItem('removed-save', serialize);
      await storage.removeItem('removed-save');
      await jest.advanceTimersByTimeAsync(10_000);
      expect(serialize).not.toHaveBeenCalled();
      expect(await AsyncStorage.getItem('removed-save')).toBeNull();
    } finally { jest.useRealTimers(); }
  });
});
