const mockSettings = { musicEnabled: true, sfxEnabled: true };
jest.mock('../store/gameStore', () => ({ useGameStore: { getState: () => mockSettings } }));
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(),
  setAudioModeAsync: jest.fn(),
  setIsAudioActiveAsync: jest.fn(),
}));

import { createAudioPlayer } from 'expo-audio';
import * as audio from './audio';

const create = createAudioPlayer as jest.Mock;
function player() {
  let status: ((value: { didJustFinish: boolean }) => void) | undefined;
  const remove = jest.fn();
  return {
    loop: false, volume: 1,
    play: jest.fn(), pause: jest.fn(), release: jest.fn(), remove,
    addListener: jest.fn((_name: string, callback: typeof status) => {
      status = callback;
      return { remove };
    }),
    finish: () => status?.({ didJustFinish: true }),
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  create.mockReset();
  mockSettings.musicEnabled = true;
  mockSettings.sfxEnabled = true;
});
afterEach(async () => {
  await audio.stopMusic();
  jest.clearAllTimers();
  jest.useRealTimers();
});

it('bounds native sound players and releases stalled playback', async () => {
  const players = Array.from({ length: 5 }, player);
  players.forEach(p => create.mockReturnValueOnce(p));
  for (let i = 0; i < 10; i++) await audio.playSfx('notification');
  expect(create).toHaveBeenCalledTimes(4);
  jest.advanceTimersByTime(15_000);
  expect(players.slice(0, 4).every(p => p.release.mock.calls.length === 1)).toBe(true);
  await audio.playSfx('success');
  expect(create).toHaveBeenCalledTimes(5);
});

it('releases after completion even when listener cleanup throws', async () => {
  const sound = player();
  sound.remove.mockImplementation(() => { throw new Error('native listener already gone'); });
  create.mockReturnValue(sound);
  await audio.playSfx('success');
  sound.finish(); sound.finish();
  expect(sound.release).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

it('contains playback failures and releases their player', async () => {
  const sound = player();
  sound.play.mockImplementation(() => { throw new Error('audio unavailable'); });
  create.mockReturnValue(sound);
  await expect(audio.playSfx('fail')).resolves.toBeUndefined();
  expect(sound.release).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

it('cleans effects and music when backgrounded, including failed pause', async () => {
  const music = player(), effect = player();
  music.pause.mockImplementation(() => { throw new Error('session inactive'); });
  create.mockReturnValueOnce(music).mockReturnValueOnce(effect);
  await audio.playMusic(); await audio.playSfx('success');
  await expect(audio.pauseMusic()).resolves.toBeUndefined();
  expect(music.release).toHaveBeenCalledTimes(1);
  expect(effect.release).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

it('does not allocate native audio when muted', async () => {
  mockSettings.musicEnabled = false; mockSettings.sfxEnabled = false;
  await audio.playMusic(); await audio.playSfx('notification');
  expect(create).not.toHaveBeenCalled();
});
