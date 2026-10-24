import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useAuthStore } from '../store/authStore';
import { useScreenNow } from '../context/ClockContext';
import { readCommerce, commerceQueue } from '../lib/commerce';
import { worldRequestId } from '../lib/world';
import type { CommerceRequest } from '../lib/commerceQueue';
import type { CommerceAction, CommerceGood, CommerceSnapshot } from '../data/commerce';

export function useCommerce(good: CommerceGood | null, page: number) {
  const owner = useAuthStore(s => s.user?.id), focused = useIsFocused(), clock = useScreenNow(30_000);
  const [state, setState] = useState<{ owner?: string; data: CommerceSnapshot | null; offset: number }>({ data: null, offset: 0 });
  const [error, setError] = useState(''), [loading, setLoading] = useState(false), [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [pending, setPending] = useState<CommerceRequest | null>(null);
  const generation = useRef(0), reading = useRef(false), sending = useRef(false), unavailable = useRef(false);
  const refresh = useCallback(async () => {
    if (!owner || !focused || reading.current || unavailable.current) return;
    const ticket = generation.current; reading.current = true; setLoading(true);
    try {
      const data = await readCommerce(good, page * 30);
      if (ticket !== generation.current || useAuthStore.getState().user?.id !== owner) return;
      setState({ owner, data, offset: Date.parse(data.server_now) - Date.now() }); setError('');
    } catch (e) {
      if (ticket === generation.current) {
        const message = e instanceof Error ? e.message : 'Exchange unavailable';
        setError(message.startsWith('World connection timed out') ? 'Exchange refresh timed out. Refresh to update the displayed balances.' : message);
        unavailable.current = message.includes('not been installed');
      }
    } finally { if (ticket === generation.current) { reading.current = false; setLoading(false); } }
  }, [owner, focused, good, page]);
  useEffect(() => {
    generation.current++; reading.current = false; sending.current = false; unavailable.current = false;
    setLoading(false); setBusy(false); setError(''); setReceipt(''); setPending(null); setState({ owner, data: null, offset: 0 });
    const ticket = generation.current;
    if (owner) void commerceQueue.pending(owner).then(r => { if (ticket === generation.current) setPending(r); })
      .catch(e => { if (ticket === generation.current) setError(e instanceof Error ? e.message : 'Pending operation unavailable'); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { generation.current++; };
  }, [owner, good, page]);
  useEffect(() => { if (AppState.currentState === 'active') void refresh(); }, [refresh, clock]);
  useEffect(() => { const sub = AppState.addEventListener('change', v => { if (v === 'active') void refresh(); }); return () => sub.remove(); }, [refresh]);
  const command = async (action?: CommerceAction, payload: Record<string, unknown> = {}) => {
    if (!owner || sending.current) return;
    const ticket = generation.current; sending.current = true; setBusy(true); setReceipt('');
    try {
      await commerceQueue.execute(owner, action ? { action, id: worldRequestId(), payload: { ...payload, owner_id: owner, requested_at: new Date(Date.now() + state.offset).toISOString() } } : undefined);
      if (ticket === generation.current && useAuthStore.getState().user?.id === owner) {
        const labels: Record<CommerceAction, string> = { produce: 'Production commissioned', post: 'Offer posted', buy: 'Purchase confirmed',
          cancel: 'Offer withdrawn', acquire: 'Company acquisition confirmed', collect: 'Output collected', fulfil: 'Delivery confirmed' };
        const confirmedAction = action ?? pending?.action;
        setReceipt(confirmedAction ? labels[confirmedAction] : 'Operation confirmed'); setError(''); await refresh();
      }
    } catch (e) { if (ticket === generation.current) setError(e instanceof Error ? e.message : 'Operation not confirmed'); }
    finally {
      if (ticket === generation.current) {
        try { const r = await commerceQueue.pending(owner); if (ticket === generation.current) setPending(r); }
        catch (e) { if (ticket === generation.current) setError(e instanceof Error ? e.message : 'Operation not confirmed'); }
        if (ticket === generation.current) { sending.current = false; setBusy(false); }
      }
    }
  };
  return { owner, data: state.owner === owner ? state.data : null, offset: state.offset, error, receipt, loading, busy, pending, command,
    refresh: () => { unavailable.current = false; return refresh(); } };
}
