import { Platform, TurboModuleRegistry } from 'react-native';

const mockOrder: string[] = [];
const mockConsent = jest.fn(async () => { mockOrder.push('consent'); });
const mockOptOut = jest.fn(async () => { mockOrder.push('optout'); });
const mockMetadata = jest.fn(async (key: string) => { mockOrder.push(key); });
const mockInit = jest.fn(async (_request: any, listener: any) => { mockOrder.push('init'); listener.onInitSuccess({}); });
const mockLaunch = jest.fn(async () => {});
let mockTestSuite = false;
jest.mock('./levelPlayConfig', () => ({ levelPlayConfig: () => ({ appKey: '28a344a05', testSuite: mockTestSuite }) }));
jest.mock('unity-levelplay-mediation', () => ({
  LevelPlayPrivacySettings: { setGDPRConsent: mockConsent, setCCPA: mockOptOut },
  LevelPlay: { init: mockInit, setMetaData: mockMetadata, launchTestSuite: mockLaunch },
  LevelPlayInitRequest: { builder: (appKey: string) => ({ build: () => ({ appKey }) }) },
}));
let api: typeof import('./adsSdk');
const originalOS = Platform.OS;
beforeEach(() => {
  Platform.OS = 'android'; mockOrder.length = 0; mockTestSuite = false; jest.clearAllMocks();
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue({} as any);
  jest.isolateModules(() => { api = require('./adsSdk'); });
});
afterEach(() => { Platform.OS = originalOS; jest.restoreAllMocks(); });
it('shares initialization and sets restrictive privacy flags before SDK init', async () => {
  const first = api.initializeAdsSdk(), second = api.initializeAdsSdk();
  expect(first).toBe(second); await first;
  expect(mockOrder).toEqual(['consent', 'optout', 'UnityAds_coppa', 'init']);
  expect(mockConsent).toHaveBeenCalledWith(false);
  expect(mockOptOut).toHaveBeenCalledWith(true);
  expect(mockMetadata).toHaveBeenCalledWith('UnityAds_coppa', ['true']);
  expect(mockInit).toHaveBeenCalledTimes(1);
  expect(mockInit.mock.calls[0][0]).toEqual({ appKey: '28a344a05' });
});
it('waits for the SDK init callback, not just the bridge promise', async () => {
  let callback: any, ready = false;
  mockInit.mockImplementationOnce(async (_, listener) => { callback = listener; });
  const promise = api.initializeAdsSdk().then(() => { ready = true; });
  for (let i = 0; i < 12; i++) await Promise.resolve();
  expect(ready).toBe(false); callback.onInitSuccess({}); await promise; expect(ready).toBe(true);
});
it('permits retry after an explicit initialization failure', async () => {
  mockInit.mockImplementationOnce(async (_, listener) => { listener.onInitFailed({}); });
  await expect(api.initializeAdsSdk()).rejects.toThrow('initialization failed');
  await expect(api.initializeAdsSdk()).resolves.toBeUndefined();
  expect(mockInit).toHaveBeenCalledTimes(2);
});
it('does not initialize an absent module and disallows production diagnostics', async () => {
  jest.mocked(TurboModuleRegistry.get).mockReturnValue(null);
  expect(api.loadAdsSdk()).toBeNull();
  await expect(api.initializeAdsSdk()).rejects.toThrow('not available');
  await expect(api.openAdTestSuite()).rejects.toThrow('disabled');
  expect(mockInit).not.toHaveBeenCalled();
});
it('only enables and launches the diagnostic suite when configured', async () => {
  mockTestSuite = true; await api.openAdTestSuite();
  expect(mockMetadata).toHaveBeenCalledWith('is_test_suite', ['enable']);
  expect(mockOrder.indexOf('is_test_suite')).toBeLessThan(mockOrder.indexOf('init'));
  expect(mockLaunch).toHaveBeenCalledTimes(1);
});
