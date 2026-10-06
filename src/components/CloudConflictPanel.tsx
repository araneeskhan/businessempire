import React, { useState } from 'react';
import { View } from 'react-native';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { toNumberSafe } from '../lib/num';
import { fmt } from '../theme/tokens';
import { useSyncStore, resolveCloudConflict } from '../hooks/useCloudSync';
import { Btn3D, Caption, ValueSm } from './ui3d';
import { useToast } from './ui';

export function CloudConflictPanel() {
  const conflict = useSyncStore(s => s.conflict), [busy, setBusy] = useState(false), toast = useToast();
  const userId = useAuthStore(s => s.user?.id);
  const money = useGameStore(s => s.money);
  const properties = useGameStore(s => s.ownedProperties);
  if (!conflict || conflict.userId !== userId) return null;
  const choose = async (source: 'local' | 'cloud') => {
    if (busy) return; setBusy(true);
    try { const ok = await resolveCloudConflict(source); toast.show({ variant: ok ? 'success' : 'warning', title: ok ? 'Save choice applied' : 'Could not apply save choice' }); }
    finally { setBusy(false); }
  };
  return <View style={{ gap: 10, paddingVertical: 12 }}><ValueSm ink="warn">Another save needs your decision</ValueSm>
    <Caption>Cloud revision {conflict.revision}, saved {new Date(conflict.updatedAt).toLocaleString()}. Both copies are retained before replacement.</Caption>
    <Caption>This device: {fmt(toNumberSafe(money))} cash / {Object.values(properties).reduce((sum, p) => sum + p.count, 0)} properties</Caption>
    <Caption>Cloud copy: {fmt(toNumberSafe(conflict.save.money))} cash / Prestige {Number(conflict.save.prestigeCount) || 0}</Caption>
    <Btn3D label="Continue this device" material="teal" size="sm" disabled={busy} onPress={() => { void choose('local'); }} />
    <Btn3D label="Load cloud progress" material="blue" size="sm" disabled={busy} onPress={() => { void choose('cloud'); }} />
  </View>;
}
