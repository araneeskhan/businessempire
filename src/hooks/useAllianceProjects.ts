import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { create } from 'zustand';
import { useAuthStore } from '../store/authStore';
import { readAllianceProjects, type AllianceProjectsSnapshot } from '../lib/allianceProjects';
import { userMessage } from '../lib/userMessage';

const inbox = create<{ owner: string | null; data: AllianceProjectsSnapshot | null; offset: number }>(() => ({ owner: null, data: null, offset: 0 }));
export function useAllianceProjects(enabled = true) {
  const owner = useAuthStore(s => s.user?.id), focused = useIsFocused();
  const data = inbox(s => s.owner === owner ? s.data : null);
  const offset = inbox(s => s.owner === owner ? s.offset : 0);
  const [error, setError] = useState(''), [loading, setLoading] = useState(false);
  const generation = useRef(0), reading = useRef(false), unavailable = useRef(false);
  const refresh = useCallback(async () => {
    if (!owner || !enabled || reading.current) return;
    const ticket = generation.current; reading.current = true; setLoading(true);
    try {
      const result = await readAllianceProjects();
      if (ticket !== generation.current || useAuthStore.getState().user?.id !== owner) return;
      const current = inbox.getState();
      if (current.owner !== owner || Date.parse(result.server_now) >= Date.parse(current.data?.server_now ?? '') || !current.data)
        inbox.setState({ owner, data: result, offset: Date.parse(result.server_now) - Date.now() });
      unavailable.current = false; setError('');
    } catch (e) {
      if (ticket === generation.current) { const message = userMessage(e, 'Connection unavailable'); setError(message); unavailable.current = message.includes('not been installed'); }
    } finally { if (ticket === generation.current) { reading.current = false; setLoading(false); } }
  }, [owner, enabled]);
  useEffect(() => {
    generation.current++; reading.current = false; unavailable.current = false; setError(''); setLoading(false);
    if (inbox.getState().owner !== owner) inbox.setState({ owner: owner ?? null, data: null, offset: 0 });
    if (!owner || !focused || !enabled) return;
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === 'active' && !unavailable.current) void refresh(); }, 30_000);
    const subscription = AppState.addEventListener('change', value => { if (value === 'active' && !unavailable.current) void refresh(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { generation.current++; clearInterval(timer); subscription.remove(); };
  }, [owner, focused, enabled, refresh]);
  return { data, error, loading, refresh, offset };
}
