import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';
import type { PersistStorage } from 'zustand/middleware';

const THROTTLE_MS = 5_000;
const isTestEnv = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';

export class ThrottledStorage {
  private pending = new Map<string, string | (() => string)>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private lastWriteAt = new Map<string, number>();
  private inFlight = new Map<string, Promise<void>>();

  constructor(private immediate = isTestEnv) {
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
      const value = this.pending.get(name)!;
      return typeof value === 'function' ? value() : value;
    }
    return AsyncStorage.getItem(name);
  }

  async setItem(name: string, value: string): Promise<void> {
    return this.queueItem(name, value);
  }

  async setLazyItem(name: string, value: () => string): Promise<void> {
    return this.queueItem(name, value);
  }

  private async queueItem(name: string, value: string | (() => string)): Promise<void> {
    this.pending.set(name, value);

    if (this.immediate) {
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
    const pending = this.pending.get(key);
    if (pending === undefined) return;
    const value = typeof pending === 'function' ? pending() : pending;
    const write = AsyncStorage.setItem(key, value);
    this.inFlight.set(key, write);
    try {
      await write;
      if (this.pending.get(key) === pending) this.pending.delete(key);
      this.lastWriteAt.set(key, Date.now());
    } finally {
      this.inFlight.delete(key);
    }
  }
}

export const throttledStorage = new ThrottledStorage();

// Coalesce state snapshots BEFORE serialization, not just before disk I/O.
export const throttledJSONStorage: PersistStorage<unknown> = {
  async getItem(name) {
    const value = await throttledStorage.getItem(name);
    if (value === null) return null;
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)
      || !parsed.state || typeof parsed.state !== 'object' || Array.isArray(parsed.state)) {
      throw new Error('Saved progress is unreadable. The original copy has been kept.');
    }
    return parsed;
  },
  setItem(name, value) {
    return throttledStorage.setLazyItem(name, () => JSON.stringify(value))
      .catch(error => console.warn('[ThrottledStorage] Save pending; disk write failed:', error));
  },
  removeItem: name => throttledStorage.removeItem(name),
};
