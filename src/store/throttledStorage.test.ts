import AsyncStorage from '@react-native-async-storage/async-storage';
import { throttledStorage } from './throttledStorage';

describe('throttledStorage', () => {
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
});
