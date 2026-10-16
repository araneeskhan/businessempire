const mockSettings = { musicEnabled: true, sfxEnabled: true };
jest.mock('../store/gameStore', () => ({ useGameStore: { getState: () => mockSettings } }));
jest.mock('expo-asset', () => ({ Asset: { fromModule: () => ({ uri: 'asset://game-audio' }) } }));

let api: typeof import('./audio.web');
let rejectPlayback = false;
const instances: FakeAudio[] = [];
const gestures = new Map<string, () => void>();
class FakeAudio {
  loop = false;
  volume = 1;
  events = new Map<string, () => void>();
  constructor(public src: string) { instances.push(this); }
  play = jest.fn(() => rejectPlayback ? Promise.reject(new Error('Autoplay blocked')) : Promise.resolve());
  pause = jest.fn();
  load = jest.fn();
  removeAttribute = jest.fn();
  addEventListener = (name: string, listener: () => void) => { this.events.set(name, listener); };
  removeEventListener = (name: string) => { this.events.delete(name); };
}
const globals = ['Audio', 'document', 'navigator'] as const;
let original: (PropertyDescriptor | undefined)[];
beforeEach(() => {
  jest.resetModules(); jest.useFakeTimers();
  rejectPlayback = false; instances.length = 0; gestures.clear();
  mockSettings.musicEnabled = true; mockSettings.sfxEnabled = true;
  original = globals.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  const replacements = [FakeAudio, {
    addEventListener: (name: string, listener: () => void) => gestures.set(name, listener),
    removeEventListener: (name: string) => gestures.delete(name),
  }, { userActivation: { hasBeenActive: false } }];
  globals.forEach((key, i) => Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: replacements[i] }));
  api = require('./audio.web');
});
afterEach(async () => {
  await api.stopMusic();
  for (const audio of instances) audio.events.get('ended')?.();
  jest.clearAllTimers(); jest.useRealTimers();
  globals.forEach((key, i) => {
    if (original[i]) Object.defineProperty(globalThis, key, original[i]!);
    else Reflect.deleteProperty(globalThis, key);
  });
});
it('waits for a real user gesture before requesting music playback', async () => {
  await api.initAudio(); await api.playMusic(); await api.playMusic();
  expect(instances).toHaveLength(0);
  expect(gestures.size).toBe(2);
  gestures.get('pointerdown')?.(); await Promise.resolve();
  expect(instances).toHaveLength(1); expect(instances[0].play).toHaveBeenCalledTimes(1);
  expect(instances[0].loop).toBe(true); expect(gestures.size).toBe(0);
});
it('contains rejected autoplay promises and releases failed media', async () => {
  await api.initAudio(); gestures.get('keydown')?.(); rejectPlayback = true;
  await expect(api.playMusic()).resolves.toBeUndefined();
  expect(instances[0].pause).toHaveBeenCalledTimes(1);
  expect(instances[0].removeAttribute).toHaveBeenCalledWith('src');
});
it('does not start delayed music after the app has paused or music was disabled', async () => {
  await api.initAudio(); await api.playMusic(); await api.pauseMusic();
  expect(gestures.size).toBe(0); expect(instances).toHaveLength(0);
  mockSettings.musicEnabled = false; await api.setMusicActive(true);
  expect(instances).toHaveLength(0);
});
it('skips sound effects until user activation and respects the mute preference', async () => {
  await api.playSfx('success'); expect(instances).toHaveLength(0);
  await api.initAudio(); gestures.get('pointerdown')?.();
  mockSettings.sfxEnabled = false; await api.playSfx('success');
  expect(instances).toHaveLength(0);
});
it('releases sound effects after playback, on error and on rejected play promises', async () => {
  await api.initAudio(); gestures.get('pointerdown')?.();
  await api.playSfx('success'); instances[0].events.get('ended')?.();
  expect(instances[0].pause).toHaveBeenCalledTimes(1); expect(instances[0].events.size).toBe(0);
  await api.playSfx('notification'); instances[1].events.get('error')?.();
  expect(instances[1].pause).toHaveBeenCalledTimes(1);
  rejectPlayback = true; await expect(api.playSfx('fail')).resolves.toBeUndefined();
  expect(instances[2].pause).toHaveBeenCalledTimes(1);
});
it('bounds simultaneous sounds and cleans up stalled media', async () => {
  await api.initAudio(); gestures.get('pointerdown')?.();
  for (let i = 0; i < 10; i++) await api.playSfx('notification');
  expect(instances).toHaveLength(4);
  jest.advanceTimersByTime(15_000);
  expect(instances.every(audio => audio.pause.mock.calls.length === 1)).toBe(true);
  await api.playSfx('success'); expect(instances).toHaveLength(5);
});
