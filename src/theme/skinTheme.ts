/**
 * skinTheme — which skin theme ('dark' | 'light') the app is wearing.
 *
 * Deliberately NOT in gameStore: this is presentation, not game state, and
 * putting it there would bump the save version and sync a UI preference to the
 * cloud. A module-level store read through `useSyncExternalStore` also means no
 * Provider is required, so components rendered outside the navigator tree
 * (modals, toasts, the tab bar) all stay in sync for free.
 */

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { themes, type SkinTheme } from './skin';

export type SkinThemeName = 'dark' | 'light';

const STORAGE_KEY = 'skin_theme';

let current: SkinThemeName = 'light';
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach(l => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSkinThemeName(): SkinThemeName {
  return current;
}

export function setSkinTheme(name: SkinThemeName) {
  if (name === current) return;
  current = name;
  emit();
  AsyncStorage.setItem(STORAGE_KEY, name).catch(() => {});
}

export function toggleSkinTheme() {
  setSkinTheme(current === 'dark' ? 'light' : 'dark');
}

/** Call once at startup. Safe to await or fire-and-forget. */
export async function hydrateSkinTheme() {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      current = saved;
      emit();
    }
  } catch {
    // Non-fatal — fall back to the default.
  }
}

export function useSkinThemeName(): SkinThemeName {
  return useSyncExternalStore(subscribe, getSkinThemeName, getSkinThemeName);
}

export function useSkinTheme(): SkinTheme {
  return themes[useSkinThemeName()];
}

// DEV-ONLY theme handle, like __GAME_STORE__: lets a debugger or a browser
// session flip light/dark without the removed header toggle. Stripped from release builds.
if (typeof __DEV__ !== 'undefined' && __DEV__) {
  (globalThis as unknown as Record<string, unknown>).__SKIN_THEME__ = setSkinTheme;
}
