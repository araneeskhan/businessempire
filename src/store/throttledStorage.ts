import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';

const THROTTLE_MS = 5_000;
const isTestEnv = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';

class ThrottledStorage {
  private pending = new Map<string, string>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private lastWriteAt = new Map<string, number>();

  constructor() {
    if (!isTestEnv && typeof AppState !== 'undefined' && AppState.addEventListener) {
      AppState.addEventListener('change', (status: AppStateStatus) => {
        if (status !== 'active') {
          this.flush();
        }
      });
    }
  }

  async getItem(name: string): Promise<string | null> {
    if (this.pending.has(name)) {
      return this.pending.get(name)!;
    }
    return AsyncStorage.getItem(name);
  }

  async setItem(name: string, value: string): Promise<void> {
    this.pending.set(name, value);

    if (isTestEnv) {
      await this.flushKey(name);
      return;
    }

    const now = Date.now();
    const last = this.lastWriteAt.get(name) ?? 0;
    const elapsed = now - last;

    if (elapsed >= THROTTLE_MS) {
      const activeTimer = this.timers.get(name);
      if (activeTimer) {
        clearTimeout(activeTimer);
        this.timers.delete(name);
      }
      await this.flushKey(name);
    } else if (!this.timers.has(name)) {
      const delay = Math.max(50, THROTTLE_MS - elapsed);
      const timer = setTimeout(() => {
        this.timers.delete(name);
        this.flushKey(name);
      }, delay);
      this.timers.set(name, timer);
    }
  }

  async removeItem(name: string): Promise<void> {
    this.pending.delete(name);
    const activeTimer = this.timers.get(name);
    if (activeTimer) {
      clearTimeout(activeTimer);
      this.timers.delete(name);
    }
    return AsyncStorage.removeItem(name);
  }

  async flush(): Promise<void> {
    const keys = Array.from(this.pending.keys());
    for (const key of keys) {
      const activeTimer = this.timers.get(key);
      if (activeTimer) {
        clearTimeout(activeTimer);
        this.timers.delete(key);
      }
      await this.flushKey(key);
    }
  }

  private async flushKey(key: string): Promise<void> {
    const value = this.pending.get(key);
    if (value === undefined) return;
    this.pending.delete(key);
    this.lastWriteAt.set(key, Date.now());
    try {
      await AsyncStorage.setItem(key, value);
    } catch (err) {
      // Swallowed safely; AsyncStorage errors shouldn't crash the loop
      console.warn(`[ThrottledStorage] Failed to save ${key}:`, err);
    }
  }
}

export const throttledStorage = new ThrottledStorage();
