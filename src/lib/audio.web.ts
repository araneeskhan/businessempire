import { Asset } from 'expo-asset';
import { useGameStore } from '../store/gameStore';

export type SfxKey = 'success' | 'fail' | 'notification';
const BG_MUSIC = require('../music/background_music.mp3');
const SFX_ASSETS: Record<SfxKey, number> = {
  success: require('../music/success_task.wav'),
  fail: require('../music/fail_task.wav'),
  notification: require('../music/notification_alert.mp3'),
};
let background: HTMLAudioElement | null = null;
let musicRequested = false;
let unlocked = false;
let listening = false;
const effects = new Set<HTMLAudioElement>();

function canPlay() {
  return unlocked || typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive === true;
}
function removeUnlockListeners() {
  if (!listening || typeof document === 'undefined') return;
  document.removeEventListener('pointerdown', unlock, true);
  document.removeEventListener('keydown', unlock, true);
  listening = false;
}
function unlock() {
  unlocked = true;
  removeUnlockListeners();
  if (musicRequested) void playMusic();
}
function waitForInteraction() {
  if (listening || canPlay() || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('keydown', unlock, true);
}
function release(player: HTMLAudioElement) {
  try { player.pause(); player.removeAttribute('src'); player.load(); } catch { /* Detached media is already stopped. */ }
}

export async function initAudio() { waitForInteraction(); }

export async function playMusic() {
  musicRequested = useGameStore.getState().musicEnabled;
  if (!musicRequested || typeof Audio === 'undefined') return;
  if (!canPlay()) { waitForInteraction(); return; }
  let player: HTMLAudioElement | null = null;
  try {
    if (!background) {
      background = new Audio(Asset.fromModule(BG_MUSIC).uri);
      background.loop = true;
      background.volume = 0.4;
    }
    player = background;
    // expo-audio's web play() discards this promise. Await it here so autoplay
    // restrictions and unsupported media never become unhandled rejections.
    await player.play();
  } catch {
    if (player) release(player);
    if (background === player) background = null;
  }
}
export async function stopMusic() {
  musicRequested = false;
  removeUnlockListeners();
  const player = background;
  background = null;
  if (player) release(player);
}
export const pauseMusic = stopMusic;
export async function setMusicActive(enabled: boolean) {
  if (enabled) await playMusic();
  else await stopMusic();
}

export async function playSfx(key: SfxKey) {
  if (!useGameStore.getState().sfxEnabled || typeof Audio === 'undefined' || !canPlay() || effects.size >= 4) return;
  let player: HTMLAudioElement | null = null;
  let cleanup: (() => void) | undefined;
  try {
    player = new Audio(Asset.fromModule(SFX_ASSETS[key]).uri);
    const current = player;
    effects.add(current);
    const timer = setTimeout(() => cleanup?.(), 15_000);
    cleanup = () => {
      clearTimeout(timer);
      current.removeEventListener('ended', cleanup!);
      current.removeEventListener('error', cleanup!);
      effects.delete(current);
      release(current);
    };
    current.addEventListener('ended', cleanup);
    current.addEventListener('error', cleanup);
    current.volume = 0.85;
    await current.play();
  } catch {
    if (cleanup) cleanup();
    else if (player) release(player);
  }
}
