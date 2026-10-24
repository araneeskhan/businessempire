import React from 'react';
import { View } from 'react-native';
import { useAuthStore } from '../store/authStore';
import { useSyncStore } from '../hooks/useCloudSync';
import { Btn3D, Caption, ValueSm } from './ui3d';


export function CloudConflictPanel() {
  const conflict = useSyncStore(s => s.conflict);
  const userId = useAuthStore(s => s.user?.id);
  if (!conflict || conflict.userId !== userId) return null;
  return <View style={{ gap: 10, paddingVertical: 12 }}><ValueSm localize ink="warn">Another save needs your decision</ValueSm>
    <Caption localize>Automatic cloud saving is paused until you choose.</Caption>
    <Btn3D label="Compare saves" material="blue" size="sm" onPress={() => useSyncStore.setState({ choiceOpen: true })} />
  </View>;
}
