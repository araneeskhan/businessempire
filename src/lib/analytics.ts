// Consent-aware, bounded gameplay telemetry. No chat, names, IDs or financial balances are sent.
import { AppState } from 'react-native';

// NOTE: `gameStore` is deliberately NOT imported at module scope. Doing so
// closes the cycle gameStore → propertiesSlice → analytics → gameStore, and
// Metro resolves a cycle by handing whichever module loads second a partially
// initialised copy of the other — so `useGameStore` could be `undefined` here
// at import time depending on entry order. Consent is only ever read while
// firing an event, long after both modules are live, so a lazy require inside
// the function is both correct and enough to break the cycle.
type GameStoreModule = typeof import('../store/gameStore');

// Fired once per cold start regardless of provider
let _appOpenFired = false;

function isConsentGiven(): boolean {
  try {
    const { useGameStore } = require('../store/gameStore') as GameStoreModule;
    const state = useGameStore.getState();
    return state._hasHydrated && state.analyticsConsent !== false;
  } catch {
    return false;
  }
}

interface AnalyticsEvent { event: string; bucket: string; }
const events: AnalyticsEvent[] = [];
const allowed = new Set(['app_open', 'onboarding_complete', 'first_property_bought', 'first_prestige', 'level_up',
  'crime_tab_unlocked', 'purchase_attempt_failed', 'session_end', 'lease_signed', 'delivery_dispatched', 'story_resolved']);
const permitted = new Set(['families','startups','retail','corporate','road','rail','sea','air','supplier','tenant','smuggling','litigation']);
let queuedOwner: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let initialized = false;
let sending = false;
function signedInPlayer() {
  const { useAuthStore } = require('../store/authStore') as typeof import('../store/authStore');
  return useAuthStore.getState().user?.id ?? null;
}
function scheduleFlush() {
  if (!timer) timer = setTimeout(() => { timer = null; void flushAnalytics(); }, 20_000);
}
async function flushAnalytics() {
  if (sending || !events.length) return;
  if (!isConsentGiven()) { events.length = 0; return; }
  if (!queuedOwner || signedInPlayer() !== queuedOwner) { events.length = 0; queuedOwner = null; return; }
  const { supabase } = require('./supabase') as typeof import('./supabase');
  const batch = events.splice(0, 20);
  sending = true;
  try { await supabase.rpc('record_gameplay_events', { batch }); }
  catch { /* Telemetry must never block gameplay or retry indefinitely. */ }
  finally { sending = false; if (events.length && AppState.currentState === 'active') scheduleFlush(); }
}
export function initAnalytics() {
  if (initialized) return;
  initialized = true;
  AppState.addEventListener('change', state => { if (state !== 'active') void flushAnalytics(); });
  const { useAuthStore } = require('../store/authStore') as typeof import('../store/authStore');
  const { useGameStore } = require('../store/gameStore') as GameStoreModule;
  useAuthStore.subscribe((state, previous) => {
    if (state.user?.id !== previous.user?.id) { events.length = 0; queuedOwner = null; trackAppOpen(); }
  });
  useGameStore.subscribe((state, previous) => { if (state._hasHydrated && !previous._hasHydrated) trackAppOpen(); });
}

/** Fire a single analytics event. Fire-and-forget — never throws. */
export function track(
  event: string,
  props?: Record<string, unknown>,
): void {
  try {
    if (!isConsentGiven() || !allowed.has(event)) return;
    const owner = signedInPlayer();
    if (!owner) return;
    if (queuedOwner !== owner) { events.length = 0; queuedOwner = owner; }
    const candidate = props?.segment ?? props?.category ?? props?.kind;
    const bucket = typeof candidate === 'string' && permitted.has(candidate) ? candidate : 'general';
    if (events.length < 40) events.push({ event, bucket });
    scheduleFlush();
  } catch {
    // Never crash the game over an analytics call
  }
}

/** Convenience: fire app_open exactly once per cold start. */
export function trackAppOpen() {
  if (_appOpenFired) return;
  if (!isConsentGiven() || !signedInPlayer()) return;
  _appOpenFired = true;
  track('app_open');
}
