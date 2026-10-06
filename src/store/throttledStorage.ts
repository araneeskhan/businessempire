import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';

const THROTTLE_MS = 5_000;
const isTestEnv = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';

class ThrottledStorage {
  private pending = new Map<string, string>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private lastWriteAt = new Map<string, number>();
  private inFlight = new Map<string, Promise<void>>();

  constructor() {
    if (!isTestEnv && typeof AppState !== 'undefined' && AppState.addEventListener) {
      AppState.addEventListener('change', (status: AppStateStatus) => {
        if (status !== 'active') {
          this.flush().catch(err => console.warn('[ThrottledStorage] Background save failed:', err));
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
        this.flushKey(name).catch(err => console.warn(`[ThrottledStorage] Failed to save ${name}:`, err));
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
    const inFlight = this.inFlight.get(name);
    if (inFlight) await inFlight.catch(() => {});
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
    const inFlight = this.inFlight.get(key);
    if (inFlight) {
      await inFlight;
      return this.flushKey(key);
    }
    const value = this.pending.get(key);
    if (value === undefined) return;
    const write = AsyncStorage.setItem(key, value);
    this.inFlight.set(key, write);
    try {
      await write;
      if (this.pending.get(key) === value) this.pending.delete(key);
      this.lastWriteAt.set(key, Date.now());
    } finally {
      this.inFlight.delete(key);
    }
  }
}

export const throttledStorage = new ThrottledStorage();
