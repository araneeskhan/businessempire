import React, { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Map, Swords } from 'lucide-react-native';
import { useAuthStore } from '../../store/authStore';
import { useWorldInbox } from '../../store/worldStore';
import { Btn3D, Caption, ValueSm, useInk } from '../ui3d';
import type { ArmyCommandTab } from '../../lib/armyNavigation';

export const WorldBrief = memo(function WorldBrief({ onOpen, onOpenArmy, compact = false }: {
  onOpen: () => void; onOpenArmy?: (tab: ArmyCommandTab) => void; compact?: boolean;
}) {
  const userId = useAuthStore(s => s.user?.id);
  const snapshot = useWorldInbox(s => s.userId === userId ? s.snapshot : null);
  const readThrough = useWorldInbox(s => s.userId === userId ? s.readThrough : '');
  const ink = useInk();
  const account = snapshot?.account;
  const unread = snapshot?.reports.filter(r => Date.parse(r.created_at) > (Date.parse(readThrough) || 0)).length ?? 0;
  const incoming = snapshot?.incoming.length ?? 0;
  const armyAction = onOpenArmy && (incoming > 0 || unread > 0);
  return <View style={styles.root}>
    {!compact && <View style={styles.heading}><Map size={18} color={ink.good} /><ValueSm size={15}>Shared World</ValueSm>
      {incoming > 0 && <Swords size={16} color={ink.bad} />}</View>}
    <Btn3D label={armyAction ? incoming ? `${incoming} incoming missions` : `${unread} new army reports` : 'Open World'}
      sublabel={account ? `World ${account.world_id} / Estate ${account.x}:${account.y}` : userId ? 'Establish a protected estate' : 'Explore your estate / Sign in for multiplayer'}
      icon={incoming ? <Swords size={17} color="#FFFFFF" /> : <Map size={17} color="#FFFFFF" />}
      material={incoming ? 'red' : 'teal'} size="sm" fullWidth onPress={() => armyAction ? onOpenArmy(incoming ? 'forces' : 'reports') : onOpen()} />
    {!!account && !compact && <Caption size={11}>{(account.power ?? 0).toLocaleString()} military power / {account.wins} raid wins / {account.troops_lost ?? 0} permanent troop losses</Caption>}
    {!!account && !compact && <Caption size={10}>Last synced {new Date(snapshot!.server_now).toLocaleTimeString()}{account.raids ? ' / Contested estate' : ' / Raids off'}</Caption>}
  </View>;
});
const styles = StyleSheet.create({ root: { gap: 8 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 8 } });
