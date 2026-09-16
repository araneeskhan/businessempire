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
  if (bgSound) {
    bgSound.play();
    return;
  }
  loading = true;
  try {
    bgSound = createAudioPlayer(BG_MUSIC);
    bgSound.loop = true;
    bgSound.volume = 0.4;
    bgSound.play();
  } catch {
    bgSound = null;
  } finally {
    loading = false;
  }
}

export async function stopMusic() {
  const s = bgSound;
  bgSound = null;
  if (!s) return;
  try {
    s.pause();
    s.release();
  } catch {}
}

export async function setMusicActive(enabled: boolean) {
  if (enabled) {
    await playMusic();
  } else {
    await stopMusic();
  }
}

export async function playSfx(key: SfxKey) {
  if (!useGameStore.getState().sfxEnabled) return;
  try {
    const player = createAudioPlayer(SFX_ASSETS[key]);
    player.volume = 0.85;
    player.play();
    
    player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) {
        player.release();
      }
    });
  } catch {}
}

export const pauseMusic = stopMusic;
