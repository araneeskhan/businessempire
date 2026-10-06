import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { WorldSnapshot } from '../data/world';

interface WorldInbox { userId: string | null; snapshot: WorldSnapshot | null; readThrough: string; serverOffset: number; }
export const useWorldInbox = create<WorldInbox>(() => ({ userId: null, snapshot: null, readThrough: '', serverOffset: 0 }));
const storageKey = (userId: string) => `world-reports-read:${userId}`;

export async function loadWorldInbox(userId: string) {
  if (useWorldInbox.getState().userId !== userId) useWorldInbox.setState({ userId, snapshot: null, readThrough: '', serverOffset: 0 });
  const mark = await AsyncStorage.getItem(storageKey(userId)).catch(() => null);
  if (useWorldInbox.getState().userId === userId && mark && Number.isFinite(Date.parse(mark))) {
    useWorldInbox.setState(state => ({ readThrough: Date.parse(state.readThrough) > Date.parse(mark) ? state.readThrough : mark }));
  }
}
export function publishWorldInbox(userId: string, snapshot: WorldSnapshot) {
  const current = useWorldInbox.getState(), time = Date.parse(snapshot.server_now);
  if (current.userId !== userId || !Number.isFinite(time)
    || time < (Date.parse(current.snapshot?.server_now ?? '') || 0)) return;
  useWorldInbox.setState({ snapshot, serverOffset: time - Date.now() });
}
export function readWorldReports(userId: string, through: string) {
  if (useWorldInbox.getState().userId !== userId || !Number.isFinite(Date.parse(through))) return;
  const current = useWorldInbox.getState().readThrough;
  if (Date.parse(through) <= (Date.parse(current) || 0)) return;
  useWorldInbox.setState({ readThrough: through });
  void AsyncStorage.setItem(storageKey(userId), through).catch(() => {});
}
export function worldUnreadCount(userId: string | undefined): number {
  const inbox = useWorldInbox.getState();
  if (!userId || inbox.userId !== userId) return 0;
  const mark = Date.parse(inbox.readThrough) || 0;
  return inbox.snapshot?.reports.filter(r => Date.parse(r.created_at) > mark).length ?? 0;
}
