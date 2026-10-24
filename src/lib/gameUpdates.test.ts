import { createGameUpdates, UPDATE_REMINDER_KEY } from './gameUpdates';
import { INSTALL_STATUS as STATUS, type PlayUpdateEvent, type PlayUpdateInfo } from './playUpdateTypes';

const info = (patch: Partial<PlayUpdateInfo> = {}): PlayUpdateInfo => ({ installedVersionCode: 11, availableVersionCode: 12,
  available: true, flexibleAllowed: true, installStatus: 0, ...patch });
function setup() {
  let time = 1_000_000, callback: ((event: PlayUpdateEvent) => void) | null = null;
  const disk = new Map<string, string>(), remove = jest.fn();
  const adapter = { check: jest.fn(async () => info()), start: jest.fn(async (): Promise<'accepted' | 'cancelled'> => 'accepted'),
    complete: jest.fn(async () => {}), openStore: jest.fn(async () => {}),
    subscribe: jest.fn((listener: (event: PlayUpdateEvent) => void) => { callback = listener; return remove; }) };
  const storage = { getItem: jest.fn(async (key: string) => disk.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { disk.set(key, value); }) };
  const flush = jest.fn(async () => {}), deps = { adapter, storage, flush, now: () => time };
  return { updates: createGameUpdates(deps), deps, adapter, storage, disk, flush, remove,
    advance: (ms: number) => { time += ms; }, emit: (installStatus: number) => callback?.({ installStatus, bytesDownloaded: 0, totalBytes: 0 }) };
}
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

it('does nothing on unsupported web/older binaries', async () => {
  const env = setup(), updates = createGameUpdates({ ...env.deps, adapter: null });
  const stop = updates.start(); await updates.check(); await updates.accept(); stop();
  expect(updates.getSnapshot().phase).toBe('idle');
  expect(env.storage.getItem).not.toHaveBeenCalled();
});
it.each([
  { installedVersionCode: 12 }, { installedVersionCode: 13 }, { available: false },
  { availableVersionCode: NaN }, { availableVersionCode: Infinity }, { installedVersionCode: 0 },
])('does not prompt updated/ineligible players or accept invalid version codes: %s', async patch => {
  const env = setup(); env.adapter.check.mockResolvedValue(info(patch));
  await env.updates.check(); expect(env.updates.getSnapshot().phase).toBe('idle');
});
it('uses Play version codes, not a guessed semantic version or global latest release', async () => {
  const env = setup(); await env.updates.check();
  expect(env.updates.getSnapshot()).toMatchObject({ phase: 'available', offer: { availableVersionCode: 12 } });
  expect(env.storage.setItem).not.toHaveBeenCalled();
});
it('deduplicates checks and throttles repeated foreground checks', async () => {
  const env = setup(); await Promise.all([env.updates.check(), env.updates.check()]);
  expect(env.adapter.check).toHaveBeenCalledTimes(1);
  await env.updates.check(); expect(env.adapter.check).toHaveBeenCalledTimes(1);
  env.advance(6 * 3600_000); await env.updates.check(); expect(env.adapter.check).toHaveBeenCalledTimes(2);
});
it('persists Later for one day, survives restart, and does not hide a different newer release', async () => {
  const env = setup(); await env.updates.check(); await env.updates.dismiss();
  expect([...env.disk.keys()]).toEqual([UPDATE_REMINDER_KEY]);
  const restarted = createGameUpdates(env.deps); await restarted.check();
  expect(restarted.getSnapshot().phase).toBe('idle');
  env.adapter.check.mockResolvedValue(info({ availableVersionCode: 13 }));
  await restarted.check(true); expect(restarted.getSnapshot().phase).toBe('available');
  env.adapter.check.mockResolvedValue(info()); env.advance(24 * 3600_000);
  await restarted.check(true); expect(restarted.getSnapshot().phase).toBe('available');
});
it('ignores broken reminder preferences and contains offline check errors', async () => {
  const env = setup(); env.disk.set(UPDATE_REMINDER_KEY, 'invalid JSON');
  env.adapter.check.mockRejectedValueOnce(new Error('offline'));
  await expect(env.updates.check()).resolves.toBeUndefined();
  expect(env.updates.getSnapshot().phase).toBe('idle');
  await env.updates.check(true); expect(env.updates.getSnapshot().phase).toBe('available');
});
it('times out a stalled Play check without blocking the game or leaking a timer', async () => {
  jest.useFakeTimers(); const env = setup(); env.adapter.check.mockImplementation(() => new Promise(() => {}));
  const check = env.updates.check(); await jest.advanceTimersByTimeAsync(10_000); await check;
  expect(env.updates.getSnapshot()).toMatchObject({ phase: 'idle', busy: false });
  expect(jest.getTimerCount()).toBe(0);
});
it('starts a flexible download only after acceptance and waits for confirmation before restarting', async () => {
  const env = setup(), stop = env.updates.start(); await env.updates.check();
  expect(env.adapter.start).not.toHaveBeenCalled();
  await env.updates.accept(); expect(env.updates.getSnapshot().phase).toBe('downloading');
  env.emit(STATUS.downloaded); expect(env.updates.getSnapshot().phase).toBe('ready');
  expect(env.adapter.complete).not.toHaveBeenCalled();
  const order: string[] = [];
  env.flush.mockImplementation(async () => { order.push('save'); });
  env.adapter.complete.mockImplementation(async () => { order.push('restart'); });
  await env.updates.accept(); expect(order).toEqual(['save', 'restart']); stop();
});
it('does not restart when the device save cannot flush', async () => {
  const env = setup(); env.adapter.check.mockResolvedValue(info({ available: false, installStatus: STATUS.downloaded }));
  await env.updates.check(); expect(env.updates.getSnapshot().phase).toBe('ready');
  env.flush.mockRejectedValueOnce(new Error('storage full')); await env.updates.accept();
  expect(env.updates.getSnapshot()).toMatchObject({ phase: 'ready', busy: false, error: 'save' });
  expect(env.adapter.complete).not.toHaveBeenCalled();
  await env.updates.accept(); expect(env.adapter.complete).toHaveBeenCalledTimes(1);
});
it('respects cancellation of the Google consent dialog', async () => {
  const env = setup(); env.adapter.start.mockResolvedValue('cancelled');
  await env.updates.check(); await env.updates.accept();
  expect(env.updates.getSnapshot().phase).toBe('idle');
  expect(env.disk.has(UPDATE_REMINDER_KEY)).toBe(true);
});
it('shows an action failure without locking the player out, and can open Play if flexible updates are not allowed', async () => {
  const env = setup(); await env.updates.check(); env.adapter.start.mockRejectedValueOnce(new Error('Play busy'));
  await env.updates.accept(); expect(env.updates.getSnapshot()).toMatchObject({ phase: 'available', busy: false, error: 'start' });
  env.adapter.check.mockResolvedValue(info({ flexibleAllowed: false })); await env.updates.check(true);
  await env.updates.accept(); expect(env.adapter.openStore).toHaveBeenCalledTimes(1);
  expect(env.updates.getSnapshot().phase).toBe('idle');
});
it('recovers a downloaded update after process restart but does not repeat a dismissed ready prompt', async () => {
  const env = setup(); env.adapter.check.mockResolvedValue(info({ installStatus: STATUS.downloaded }));
  const stop = env.updates.start(); await env.updates.check(); await env.updates.dismiss();
  env.emit(STATUS.downloaded); expect(env.updates.getSnapshot().phase).toBe('idle'); stop();
  expect(env.remove).toHaveBeenCalledTimes(1);
});
it('rejects late checks after unmount and allows the next mount to check immediately', async () => {
  const env = setup(); let finish!: (value: PlayUpdateInfo) => void;
  env.adapter.check.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const stop = env.updates.start(), old = env.updates.check(); stop();
  const nextStop = env.updates.start(); await env.updates.check();
  env.adapter.check.mockResolvedValue(info({ installedVersionCode: 12 })); await env.updates.check(true);
  finish(info()); await old;
  expect(env.updates.getSnapshot().phase).toBe('idle'); nextStop();
});
