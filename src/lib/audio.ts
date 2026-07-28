import { Audio } from 'expo-av';
import { useGameStore } from '../store/gameStore';

export type SfxKey = 'success' | 'fail' | 'notification';

const BG_MUSIC    = require('../music/background_music.mp3');
const SFX_ASSETS: Record<SfxKey, any> = {
  success:      require('../music/success_task.wav'),
  fail:         require('../music/fail_task.wav'),
  notification: require('../music/notification_alert.mp3'),
};

// ─── State ────────────────────────────────────────────────────────────────────

let bgSound: Audio.Sound | null = null;
let loading = false; // prevents concurrent loads

// ─── Init ─────────────────────────────────────────────────────────────────────

export async function initAudio() {
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS:    true,
      staysActiveInBackground: false,
      shouldDuckAndroid:       true,
    });
  } catch {}
}

// ─── Music ────────────────────────────────────────────────────────────────────

export async function playMusic() {
  // Check intent before we do any async work
  if (!useGameStore.getState().musicEnabled) return;
  if (loading) return; // already loading, let it finish
  if (bgSound) {
    // already loaded — just resume
    try { await bgSound.setStatusAsync({ shouldPlay: true }); } catch {}
    return;
  }
  loading = true;
  try {
    const { sound } = await Audio.Sound.createAsync(
      BG_MUSIC,
      { isLooping: true, volume: 0.4, shouldPlay: false },
    );
    // Re-check after the async load — user may have toggled off while we were loading
    if (!useGameStore.getState().musicEnabled) {
      await sound.unloadAsync().catch(() => {});
      return;
    }
    bgSound = sound;
    await bgSound.setStatusAsync({ shouldPlay: true });
  } catch {
    bgSound = null;
  } finally {
    loading = false;
  }
}

export async function stopMusic() {
  const s = bgSound;
  bgSound = null; // clear ref first so any concurrent playMusic() check bails
  if (!s) return;
  try {
    await s.setStatusAsync({ shouldPlay: false });
    await s.unloadAsync();
  } catch {}
}

/** Wired to the Settings music toggle. */
export async function setMusicActive(enabled: boolean) {
  if (enabled) {
    await playMusic();
  } else {
    await stopMusic(); // fully unload — cannot silently fail like pauseAsync
  }
}

// ─── SFX ──────────────────────────────────────────────────────────────────────

export async function playSfx(key: SfxKey) {
  if (!useGameStore.getState().sfxEnabled) return;
  try {
    const { sound } = await Audio.Sound.createAsync(
      SFX_ASSETS[key],
      { shouldPlay: true, volume: 0.85 },
    );
    sound.setOnPlaybackStatusUpdate(status => {
      if (status.isLoaded && status.didJustFinish) {
        sound.unloadAsync().catch(() => {});
      }
    });
  } catch {}
}

// pauseMusic alias (used by AppState background handler in App.tsx)
export const pauseMusic = stopMusic;
