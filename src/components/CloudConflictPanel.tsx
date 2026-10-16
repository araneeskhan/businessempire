import React, { useState } from 'react';
import { View } from 'react-native';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { toNumberSafe } from '../lib/num';
import { fmt } from '../theme/tokens';
import { useSyncStore, resolveCloudConflict } from '../hooks/useCloudSync';
import { Btn3D, Caption, ValueSm } from './ui3d';
import { useToast } from './ui';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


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
  return <View style={{ gap: 10, paddingVertical: 12 }}><ValueSm localize ink="warn">Another save needs your decision</ValueSm>
    <Caption localize><GameLocalizedMessage message={"Cloud revision {{v1}}, saved {{v2}}. Both copies are retained before replacement."} values={{v1: (conflict.revision), v2: (new Date(conflict.updatedAt).toLocaleString())}} /></Caption>
    <Caption localize><GameLocalizedMessage message={"This device: {{v1}} cash / {{v2}} properties"} values={{v1: (fmt(toNumberSafe(money))), v2: (Object.values(properties).reduce((sum, p) => sum + p.count, 0))}} /></Caption>
    <Caption localize><GameLocalizedMessage message={"Cloud copy: {{v1}} cash / Prestige {{v2}}"} values={{v1: (fmt(toNumberSafe(conflict.save.money))), v2: (Number(conflict.save.prestigeCount) || 0)}} /></Caption>
    <Btn3D label="Continue this device" material="teal" size="sm" disabled={busy} onPress={() => { void choose('local'); }} />
    <Btn3D label="Load cloud progress" material="blue" size="sm" disabled={busy} onPress={() => { void choose('cloud'); }} />
  </View>;
}
