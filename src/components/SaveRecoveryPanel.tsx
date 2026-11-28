import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useAuthStore } from '../store/authStore';
import { supabase } from '../lib/supabase';
import { readSaveBackups, restoreSavedCopy, type SaveBackup } from '../hooks/useCloudSync';
import { Btn3D, Caption, ValueSm } from './ui3d';
import { useToast } from './ui';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { t } from '../i18n';


interface Recovery { revision: number; created_at: string; save_data: Record<string, unknown>; }
interface RecoverySelection { label: string; save: Record<string, unknown>; }
export function SaveRecoveryPanel() {
  const userId = useAuthStore(s => s.user?.id), [history, setHistory] = useState<Recovery[] | null>(null);
  const [deviceBackups, setDeviceBackups] = useState<SaveBackup[] | null>(null);
  const [busy, setBusy] = useState(false), [selected, setSelected] = useState<RecoverySelection | null>(null), toast = useToast();
  useEffect(() => { setHistory(null); setDeviceBackups(null); setSelected(null); setBusy(false); }, [userId]);
  if (!userId) return null;
  const list = async () => {
    if (busy) return; setBusy(true);
    try { const { data, error } = await supabase.rpc('game_save_history'); if (error) throw error;
      if (useAuthStore.getState().user?.id === userId) setHistory(data as Recovery[]);
    } catch { toast.show({ variant: 'warning', title: 'Recovery history unavailable', subtitle: 'Install the save revision migration and reconnect' }); }
    finally { if (useAuthStore.getState().user?.id === userId) setBusy(false); }
  };
  const listDevice = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const backups = await readSaveBackups(userId);
      if (useAuthStore.getState().user?.id === userId) setDeviceBackups(backups);
    } catch {
      if (useAuthStore.getState().user?.id === userId) toast.show({ variant: 'warning', title: 'Recovery history unavailable' });
    } finally {
      if (useAuthStore.getState().user?.id === userId) setBusy(false);
    }
  };
  const restore = async () => {
    if (!selected || busy) return;
    const snapshot = selected.save;
    setBusy(true);
    try {
      const result = await restoreSavedCopy(userId, snapshot);
      if (useAuthStore.getState().user?.id !== userId) return;
      if (result !== 'unavailable') setSelected(null);
      toast.show(result === 'saved' ? { variant: 'success', title: 'Previous progress restored' }
        : result === 'local' ? { variant: 'warning', title: 'Restored locally; cloud save needs attention' }
          : { variant: 'warning', title: 'Restore unavailable', subtitle: 'Reconnect and retry' });
    } finally {
      if (useAuthStore.getState().user?.id === userId) setBusy(false);
    }
  };
  return <View style={{ gap: 10, paddingVertical: 12 }}><ValueSm localize>Save recovery</ValueSm>
    <Btn3D label="Previous cloud versions" material="steel" size="sm" disabled={busy} onPress={() => { void list(); }} />
    <Btn3D label="Device backups" material="steel" size="sm" disabled={busy} onPress={() => { void listDevice(); }} />
    {deviceBackups?.length === 0 && <Caption localize>No recovery copies on this device.</Caption>}
    {deviceBackups?.flatMap((backup, index) => (['local', 'cloud'] as const).map(source => {
      const save = backup[source];
      if (save.saveOwnerId != null && save.saveOwnerId !== userId) return null;
      const label = t(source === 'local' ? 'This device' : 'Cloud copy');
      return <Btn3D key={`${index}-${source}`} label={label} sublabel={new Date(backup.at).toLocaleString()}
        material="blue" size="sm" disabled={busy} onPress={() => setSelected({ label, save })} />;
    }))}
    {history?.length === 0 && <Caption localize>No earlier cloud versions yet.</Caption>}
    {history?.map(version => <Btn3D key={version.revision} label={`Revision ${version.revision}`} sublabel={new Date(version.created_at).toLocaleString()} material="blue" size="sm" disabled={busy} onPress={() => setSelected({ label: `Revision ${version.revision}`, save: version.save_data })} />)}
    {selected && <View style={{ gap: 10 }}>
      <ValueSm localize><GameLocalizedMessage message="Restore {{v1}}?" values={{v1: selected.label}} /></ValueSm>
      <Caption localize>Your local progress will be backed up. Military and Community server records stay unchanged.</Caption>
      <Btn3D label="Restore selected version" material="gold" size="sm" disabled={busy} onPress={() => { void restore(); }} />
      <Btn3D label="Cancel" material="steel" size="sm" disabled={busy} onPress={() => setSelected(null)} />
    </View>}
  </View>;
}
