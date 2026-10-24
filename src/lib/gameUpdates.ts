import AsyncStorage from '@react-native-async-storage/async-storage';
import { playUpdates } from './playUpdates';
import { INSTALL_STATUS as STATUS, type PlayUpdateAdapter, type PlayUpdateInfo } from './playUpdateTypes';
import { throttledStorage } from '../store/throttledStorage';

export const UPDATE_REMINDER_KEY = 'empire-update-reminder-v1';
const REMIND_AFTER_MS = 24 * 60 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const CHECK_TIMEOUT_MS = 10_000;
type UpdatePhase = 'idle' | 'available' | 'downloading' | 'ready';
export interface UpdateState { phase: UpdatePhase; offer: PlayUpdateInfo | null; busy: boolean; error: 'start' | 'save' | null }
interface Dependencies {
  adapter: PlayUpdateAdapter | null;
  storage: Pick<typeof AsyncStorage, 'getItem' | 'setItem'>;
  flush: () => Promise<void>;
  now: () => number;
}

export function createGameUpdates({ adapter, storage, flush, now }: Dependencies) {
  let state: UpdateState = { phase: 'idle', offer: null, busy: false, error: null };
  const listeners = new Set<() => void>();
  let lastCheck = -Infinity, checking: { generation: number; promise: Promise<void> } | null = null, generation = 0;
  let snooze: { version: number; until: number } | null = null;
  let loaded: Promise<void> | null = null, reminderRevision = 0, unsubscribe: (() => void) | null = null;
  const publish = (patch: Partial<UpdateState>) => { state = { ...state, ...patch }; listeners.forEach(listener => listener()); };
  async function loadSnooze() {
    if (loaded) return loaded;
    const revision = reminderRevision;
    loaded = (async () => {
      try {
        const raw = await storage.getItem(UPDATE_REMINDER_KEY), value = raw ? JSON.parse(raw) : null;
        if (revision === reminderRevision && Number.isSafeInteger(value?.version) && value.version > 0 && Number.isFinite(value?.until))
          snooze = { version: value.version, until: Math.min(value.until, now() + REMIND_AFTER_MS) };
      } catch { /* Optional preferences must never block the game. */ }
    })();
    return loaded;
  }
  async function check(force = false): Promise<void> {
    if (!adapter || state.busy) return;
    if (checking?.generation === generation) return checking.promise;
    if (!force && now() - lastCheck < CHECK_INTERVAL_MS && state.phase !== 'downloading') return;
    lastCheck = now(); const request = generation;
    const promise = (async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const result = await Promise.race([
          Promise.all([adapter.check(), loadSnooze()]).then(([result]) => result),
          new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), CHECK_TIMEOUT_MS); }),
        ]);
        if (request !== generation || !result) return;
        const newer = Number.isSafeInteger(result.availableVersionCode) && Number.isSafeInteger(result.installedVersionCode)
          && result.installedVersionCode > 0 && result.availableVersionCode > result.installedVersionCode;
        if (!newer) { publish({ phase: 'idle', offer: null, error: null }); return; }
        const downloading = [STATUS.pending, STATUS.downloading, STATUS.installing].includes(result.installStatus as 1 | 2 | 3);
        const ready = result.installStatus === STATUS.downloaded;
        if (!result.available && !ready && !downloading) { publish({ phase: 'idle', offer: null }); return; }
        const suppressed = snooze?.version === result.availableVersionCode && snooze.until > now();
        publish({ offer: result, error: null, phase: downloading ? 'downloading' : suppressed ? 'idle' : ready ? 'ready' : 'available' });
      } catch { /* Offline, non-Play installs and unavailable services are normal. */ }
      finally { if (timer) clearTimeout(timer); }
    })().finally(() => { if (checking?.promise === promise) checking = null; });
    checking = { generation: request, promise };
    return promise;
  }
  async function dismiss() {
    const offer = state.offer;
    generation++;
    reminderRevision++;
    publish({ phase: 'idle', busy: false, error: null });
    if (!offer) return;
    snooze = { version: offer.availableVersionCode, until: now() + REMIND_AFTER_MS };
    try { await storage.setItem(UPDATE_REMINDER_KEY, JSON.stringify(snooze)); } catch { /* Session snooze remains active. */ }
  }
  async function accept() {
    if (!adapter || !state.offer || state.busy || !['available', 'ready'].includes(state.phase)) return;
    const ready = state.phase === 'ready', flexible = state.offer.flexibleAllowed;
    const request = generation;
    publish({ busy: true, error: null });
    if (ready) {
      try { await flush(); }
      catch { if (request === generation) publish({ busy: false, error: 'save' }); return; }
    }
    if (request !== generation) return;
    try {
      if (ready) await adapter.complete();
      else if (!flexible) { await adapter.openStore(); await dismiss(); }
      else {
        const result = await adapter.start();
        if (request !== generation) return;
        if (result === 'cancelled') await dismiss();
        else if (result === 'unavailable') publish({ phase: 'idle', offer: null });
        else publish({ phase: result === 'ready' || state.phase === 'ready' ? 'ready' : 'downloading' });
      }
    } catch { if (request === generation) publish({ error: 'start' }); }
    finally { if (request === generation) publish({ busy: false }); }
  }
  function start() {
    if (!adapter) return () => {};
    generation++;
    publish({ phase: 'idle', offer: null, busy: false, error: null });
    let stopped = false;
    try {
      unsubscribe?.();
      unsubscribe = adapter.subscribe(event => {
        if (stopped || !state.offer) return;
        if (event.installStatus === STATUS.downloaded) {
          const suppressed = snooze?.version === state.offer.availableVersionCode && snooze.until > now();
          publish({ phase: suppressed ? 'idle' : 'ready', error: null });
        }
        else if (event.installStatus === STATUS.failed || event.installStatus === STATUS.cancelled) void dismiss();
        else if (event.installStatus === STATUS.installed) publish({ phase: 'idle', offer: null });
      });
    } catch { /* Missing native event support must not prevent gameplay. */ }
    void check(true);
    return () => { stopped = true; generation++; unsubscribe?.(); unsubscribe = null; };
  }
  return { getSnapshot: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    start, check, dismiss, accept };
}

export const gameUpdates = createGameUpdates({ adapter: playUpdates, storage: AsyncStorage, flush: () => throttledStorage.flush(), now: Date.now });
