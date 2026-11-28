import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { WorldSnapshot } from '../data/world';
import { reportIsUnread, type ArmyReportGroup } from '../data/armyReports';

interface WorldInbox { userId: string | null; snapshot: WorldSnapshot | null; readThrough: string; activityReadThrough: string; serverOffset: number; }
export const useWorldInbox = create<WorldInbox>(() => ({ userId: null, snapshot: null, readThrough: '', activityReadThrough: '', serverOffset: 0 }));
const storageKey = (userId: string) => `world-reports-read:${userId}`;
const pendingWrites = new Map<string, Promise<void>>();

// AsyncStorage completion order is not guaranteed. Serialize writes per user so
// an older marker can never overwrite a newer one after a quick sequence of reads.
function saveMarkers(userId: string, battle: string, activity: string): Promise<void> {
  const previous = pendingWrites.get(userId) ?? Promise.resolve();
  const next = previous.then(() => AsyncStorage.setItem(storageKey(userId), JSON.stringify({ battle, activity }))).catch(() => {});
  pendingWrites.set(userId, next);
  void next.then(() => { if (pendingWrites.get(userId) === next) pendingWrites.delete(userId); });
  return next;
}

export async function loadWorldInbox(userId: string) {
  if (useWorldInbox.getState().userId !== userId) useWorldInbox.setState({ userId, snapshot: null, readThrough: '', activityReadThrough: '', serverOffset: 0 });
  await pendingWrites.get(userId);
  const mark = await AsyncStorage.getItem(storageKey(userId)).catch(() => null);
  if (useWorldInbox.getState().userId === userId && mark) {
    // Older releases saved a single timestamp. Preserve its read history in both archives.
    let saved: { battle?: string; activity?: string } = {};
    if (Number.isFinite(Date.parse(mark))) saved = { battle: mark, activity: mark };
    else { try { const parsed: unknown = JSON.parse(mark); if (parsed && typeof parsed === 'object') saved = parsed; } catch {} }
    const latest = (current: string, value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
      && Date.parse(value) > (Date.parse(current) || 0) ? value : current;
    useWorldInbox.setState(state => ({ readThrough: latest(state.readThrough, saved.battle), activityReadThrough: latest(state.activityReadThrough, saved.activity) }));
    const merged = useWorldInbox.getState();
    // A read can finish before storage hydration. Save the merged pair so a restart cannot undo it.
    await saveMarkers(userId, merged.readThrough, merged.activityReadThrough);
  }
}
export function publishWorldInbox(userId: string, snapshot: WorldSnapshot) {
  const current = useWorldInbox.getState(), time = Date.parse(snapshot.server_now);
  if (current.userId !== userId || !Number.isFinite(time)
    || time < (Date.parse(current.snapshot?.server_now ?? '') || 0)) return;
  useWorldInbox.setState({ snapshot, serverOffset: time - Date.now() });
}
export function readWorldReports(userId: string, through: string, group: ArmyReportGroup | 'all' = 'all') {
  if (useWorldInbox.getState().userId !== userId || !Number.isFinite(Date.parse(through))) return;
  const current = useWorldInbox.getState(), time = Date.parse(through);
  const readThrough = group !== 'activity' && time > (Date.parse(current.readThrough) || 0) ? through : current.readThrough;
  const activityReadThrough = group !== 'battle' && time > (Date.parse(current.activityReadThrough) || 0) ? through : current.activityReadThrough;
  if (readThrough === current.readThrough && activityReadThrough === current.activityReadThrough) return;
  useWorldInbox.setState({ readThrough, activityReadThrough });
  void saveMarkers(userId, readThrough, activityReadThrough);
}
export function worldUnreadCount(userId: string | undefined): number {
  const inbox = useWorldInbox.getState();
  if (!userId || inbox.userId !== userId) return 0;
  return inbox.snapshot?.reports.filter(r => reportIsUnread(r, inbox.readThrough, inbox.activityReadThrough)).length ?? 0;
}
