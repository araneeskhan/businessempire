/**
 * Global 1s clock.
 *
 * ── Why this is no longer a Context ──────────────────────────────────────────
 * It used to be `createContext<number>` with a `setState` every second. Every
 * consumer therefore re-rendered every second — and seven screens called it at
 * their top level, so all seven full screens re-rendered once a second whether
 * or not they were the visible tab. That, plus the O(n) store selectors those
 * renders triggered, was what made taps feel delayed.
 *
 * Now it's an external store read through `useSyncExternalStore`:
 *
 *   · The timer only runs while something is actually subscribed.
 *   · `resolutionMs` quantises the snapshot, so a consumer that only needs
 *     minute precision re-renders once a minute, not 60 times.
 *   · `useScreenNow()` unsubscribes entirely while its screen is unfocused, so
 *     background tabs cost nothing.
 *
 * Rule of thumb: call `useNow()` in the SMALLEST component that displays the
 * changing value — a countdown label — never at the top of a screen.
 */
import React, { createContext, useCallback, useContext, useSyncExternalStore } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { AppState } from 'react-native';

let currentNow = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let appSubscription: ReturnType<typeof AppState.addEventListener> | null = null;
const foreground = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
function syncTimer() {
  if (!foreground() || !listeners.size) {
    if (timer) clearInterval(timer);
    timer = null;
  } else if (!timer) { tick(); timer = setInterval(tick, 1_000); }
}

function tick() {
  currentNow = Date.now();
  listeners.forEach(l => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  currentNow = Date.now();
  if (!appSubscription) appSubscription = AppState.addEventListener('change', syncTimer);
  syncTimer();

  return () => {
    listeners.delete(listener);
    // Nothing is watching the clock — stop burning a timer.
    if (listeners.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      appSubscription?.remove(); appSubscription = null;
    }
  };
}

const NOOP_UNSUB = () => {};
export const ClockActivityContext = createContext(true);

/** Pauses descendant screen clocks while a retained sub-tab is hidden. */
export function ClockActivityProvider({ active, children }: { active: boolean; children: React.ReactNode }) {
  return <ClockActivityContext.Provider value={active}>{children}</ClockActivityContext.Provider>;
}

function noopSubscribe(): () => void {
  return NOOP_UNSUB;
}

/**
 * Quantising the snapshot is what makes `resolutionMs` work — useSyncExternalStore
 * skips the re-render when the returned value is unchanged.
 */
function bucket(resolutionMs: number): number {
  if (!Number.isFinite(resolutionMs) || resolutionMs <= 0) resolutionMs = 1000;
  return Math.floor(currentNow / resolutionMs) * resolutionMs;
}

/**
 * Current timestamp, updated every `resolutionMs` (default 1s).
 * Pass a larger value for anything coarser than a second.
 */
export function useNow(resolutionMs: number = 1_000, active = true): number {
  const sub = useCallback((listener: () => void) => active ? subscribe(listener) : noopSubscribe(), [active]);
  const getSnapshot = useCallback(() => bucket(resolutionMs), [resolutionMs]);
  return useSyncExternalStore(sub, getSnapshot, getSnapshot);
}

/**
 * Like `useNow`, but stops subscribing while the containing screen is not
 * focused — a background tab then costs nothing. Only valid inside a navigator.
 */
export function useScreenNow(resolutionMs: number = 1_000, enabled = true): number {
  const isFocused = useIsFocused();
  const isActive = useContext(ClockActivityContext);
  const on = enabled && isFocused && isActive;
  const sub = useCallback(
    (listener: () => void) => (on ? subscribe(listener) : noopSubscribe()),
    [on],
  );
  const getSnapshot = useCallback(() => bucket(resolutionMs), [resolutionMs]);
  return useSyncExternalStore(sub, getSnapshot, getSnapshot);
}

/**
 * Kept so the provider stack in App.tsx is unchanged. The clock is a module
 * store now, so this owns no state and never re-renders its children.
 */
export function ClockProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
