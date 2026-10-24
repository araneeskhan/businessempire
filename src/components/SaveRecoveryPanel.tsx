import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthStore } from '../store/authStore';
import { supabase } from '../lib/supabase';
import { getFreshGameState, useGameStore } from '../store/gameStore';
import { extractGameSave } from '../store/saveSchema';
import { normalizeSaveFields, migrateSave } from '../store/saveMigration';
import { pullSave, pushSave } from '../hooks/useCloudSync';
import { Btn3D, Caption, ValueSm } from './ui3d';
import { useToast } from './ui';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { settleOfflineEarnings } from '../hooks/useOfflineEarnings';


interface Recovery { revision: number; created_at: string; save_data: Record<string, unknown>; }
export function SaveRecoveryPanel() {
  const userId = useAuthStore(s => s.user?.id), [history, setHistory] = useState<Recovery[] | null>(null);
  const [busy, setBusy] = useState(false), [selected, setSelected] = useState<Recovery | null>(null), toast = useToast();
  useEffect(() => { setHistory(null); setSelected(null); setBusy(false); }, [userId]);
  if (!userId) return null;
  const list = async () => {
    if (busy) return; setBusy(true);
    try { const { data, error } = await supabase.rpc('game_save_history'); if (error) throw error;
      if (useAuthStore.getState().user?.id === userId) setHistory(data as Recovery[]);
    } catch { toast.show({ variant: 'warning', title: 'Recovery history unavailable', subtitle: 'Install the save revision migration and reconnect' }); }
    finally { if (useAuthStore.getState().user?.id === userId) setBusy(false); }
  };
  const restore = async () => {
    if (!selected || busy) return; const snapshot = selected; setSelected(null); setBusy(true);
    try {
      const status = await pullSave(userId);
      if (status !== 'kept_local' || useAuthStore.getState().user?.id !== userId) throw new Error('Resolve the current cloud conflict before restoring');
      await AsyncStorage.setItem('empire-manual-recovery:' + userId, JSON.stringify(extractGameSave(useGameStore.getState())));
      if (useAuthStore.getState().user?.id !== userId) return;
      const migrated = migrateSave(snapshot.save_data, Number(snapshot.save_data.saveVersion) || 0);
      migrated.saveOwnerId = userId;
      const baseline = { ...useGameStore.getState(), ...extractGameSave(getFreshGameState()) } as unknown as Record<string, unknown>;
      useGameStore.setState(normalizeSaveFields(migrated, baseline) as any, true);
      settleOfflineEarnings();
      const saved = await pushSave(userId);
      toast.show({ variant: saved ? 'success' : 'warning', title: saved ? 'Previous progress restored' : 'Restored locally; cloud save needs attention' });
    } catch (e) { toast.show({ variant: 'warning', title: 'Restore unavailable', subtitle: e instanceof Error ? e.message : 'Reconnect and retry' }); }
    finally { if (useAuthStore.getState().user?.id === userId) setBusy(false); }
  };
  return <View style={{ gap: 10, paddingVertical: 12 }}><ValueSm localize>Save recovery</ValueSm>
    <Btn3D label="Previous cloud versions" material="steel" size="sm" disabled={busy} onPress={() => { void list(); }} />
    {history?.length === 0 && <Caption localize>No earlier cloud versions yet.</Caption>}
    {history?.map(version => <Btn3D key={version.revision} label={`Revision ${version.revision}`} sublabel={new Date(version.created_at).toLocaleString()} material="blue" size="sm" disabled={busy} onPress={() => setSelected(version)} />)}
    {selected && <View style={{ gap: 10 }}>
      <ValueSm localize><GameLocalizedMessage message={"Restore revision {{v1}}?"} values={{v1: (selected.revision)}} /></ValueSm>
      <Caption localize>Your local progress will be backed up. Military and Community server records stay unchanged.</Caption>
      <Btn3D label="Restore selected version" material="gold" size="sm" disabled={busy} onPress={() => { void restore(); }} />
      <Btn3D label="Cancel" material="steel" size="sm" disabled={busy} onPress={() => setSelected(null)} />
    </View>}
  </View>;
}
