import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadWorldInbox, publishWorldInbox, readWorldReports, useWorldInbox, worldUnreadCount } from './worldStore';
import type { WorldSnapshot } from '../data/world';

const T0 = Date.UTC(2026, 9, 2, 12);
const iso = (seconds = 0) => new Date(T0 + seconds * 1000).toISOString();
const snapshot = (seconds = 0): WorldSnapshot => ({ server_now: iso(seconds), account: null,
  jobs: [], incoming: [], journal: [], military_version: 2,
  reports: [1, 2].map(n => ({ id: `r${n}`, job_id: `j${n}`, kind: 'train', created_at: iso(n), title: 'Trained', detail: 'Ready', outcome: 'complete', loot: 0 })),
});

beforeEach(async () => {
  jest.useFakeTimers(); jest.setSystemTime(T0);
  await AsyncStorage.clear(); jest.clearAllMocks();
  useWorldInbox.setState({ userId: null, snapshot: null, readThrough: '', serverOffset: 0 });
});
afterEach(() => jest.useRealTimers());

describe('shared verified Army snapshot', () => {
  it('keeps the roster and read marker when another same-owner screen mounts', async () => {
    await loadWorldInbox('alice');
    const latest = snapshot(10); publishWorldInbox('alice', latest); readWorldReports('alice', iso(1));
    await loadWorldInbox('alice');
    expect(useWorldInbox.getState().snapshot).toBe(latest);
    expect(useWorldInbox.getState().readThrough).toBe(iso(1));
    expect(worldUnreadCount('alice')).toBe(1);
    expect(useWorldInbox.getState().serverOffset).toBe(10000);
  });
  it('ignores an older response from a second entry point', async () => {
    await loadWorldInbox('alice');
    const latest = snapshot(20); publishWorldInbox('alice', latest);
    publishWorldInbox('alice', snapshot(10));
    expect(useWorldInbox.getState().snapshot).toBe(latest);
    expect(useWorldInbox.getState().serverOffset).toBe(20000);
  });
  it('clears the roster on account switching and rejects late old-owner writes', async () => {
    await loadWorldInbox('alice'); publishWorldInbox('alice', snapshot());
    await loadWorldInbox('bob'); publishWorldInbox('alice', snapshot(20)); readWorldReports('alice', iso(20));
    expect(useWorldInbox.getState()).toEqual({ userId: 'bob', snapshot: null, readThrough: '', serverOffset: 0 });
    expect(worldUnreadCount('alice')).toBe(0); expect(worldUnreadCount(undefined)).toBe(0);
  });
  it('never regresses a report marker when persisted data finishes loading late', async () => {
    useWorldInbox.setState({ userId: 'alice' });
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(iso(1));
    const loading = loadWorldInbox('alice'); readWorldReports('alice', iso(2));
    await loading; readWorldReports('alice', iso(1));
    expect(useWorldInbox.getState().readThrough).toBe(iso(2));
  });
  it('does not leak a late persisted marker across accounts', async () => {
    let resolve!: (value: string) => void;
    (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => new Promise<string>(r => { resolve = r; }));
    const loading = loadWorldInbox('alice');
    await loadWorldInbox('bob'); resolve(iso(10)); await loading;
    expect(useWorldInbox.getState().userId).toBe('bob');
    expect(useWorldInbox.getState().readThrough).toBe('');
  });
  it('rejects malformed server times and report markers', async () => {
    await loadWorldInbox('alice');
    publishWorldInbox('alice', { ...snapshot(), server_now: 'invalid' }); readWorldReports('alice', 'invalid');
    expect(useWorldInbox.getState().snapshot).toBeNull();
    expect(useWorldInbox.getState().readThrough).toBe('');
  });
});
