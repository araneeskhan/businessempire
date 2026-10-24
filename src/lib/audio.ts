import { createAudioPlayer, AudioPlayer, setIsAudioActiveAsync, setAudioModeAsync } from 'expo-audio';
import { useGameStore } from '../store/gameStore';

export type SfxKey = 'success' | 'fail' | 'notification';

const BG_MUSIC    = require('../music/background_music.mp3');
const SFX_ASSETS: Record<SfxKey, any> = {
  success:      require('../music/success_task.wav'),
  fail:         require('../music/fail_task.wav'),
  notification: require('../music/notification_alert.mp3'),
};

let bgSound: AudioPlayer | null = null;
let loading = false;
const effects = new Map<AudioPlayer, () => void>();

export async function initAudio() {
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: 'duckOthers',
    });
    await setIsAudioActiveAsync(true);
  } catch {}
}

export async function playMusic() {
  if (!useGameStore.getState().musicEnabled) return;
  loading = true;
  try {
    if (bgSound) { bgSound.play(); return; }
    bgSound = createAudioPlayer(BG_MUSIC);
    bgSound.loop = true;
    bgSound.volume = 0.4;
    bgSound.play();
  } catch {
    try { bgSound?.release(); } catch { /* Already released by the native player. */ }
    bgSound = null;
  } finally {
    loading = false;
  }
}

export async function stopMusic() {
  for (const cleanup of [...effects.values()]) cleanup();
  const s = bgSound;
  bgSound = null;
  if (!s) return;
  try { s.pause(); } catch { /* The native session may already be inactive. */ }
  try { s.release(); } catch { /* Already released. */ }
}

export async function setMusicActive(enabled: boolean) {
  if (enabled) {
    await playMusic();
  } else {
    await stopMusic();
  }
}

export async function playSfx(key: SfxKey) {
  if (!useGameStore.getState().sfxEnabled || effects.size >= 4) return;
  let cleanup: (() => void) | undefined;
  try {
    const player = createAudioPlayer(SFX_ASSETS[key]);
    let released = false;
    let subscription: ReturnType<AudioPlayer['addListener']> | undefined;
    const timer = setTimeout(() => cleanup?.(), 15_000);
    cleanup = () => {
      if (released) return;
      released = true; clearTimeout(timer); effects.delete(player);
      try { subscription?.remove(); } catch { /* Native teardown can precede this callback. */ }
      try { player.release(); } catch { /* Always attempt release, even if listener removal fails. */ }
    };
    effects.set(player, cleanup);
    player.volume = 0.85;
    player.play();
    
    subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) {
        cleanup?.();
      }
    });
  } catch { cleanup?.(); }
}

export const pauseMusic = stopMusic;
