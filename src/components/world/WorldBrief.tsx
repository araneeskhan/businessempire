import React, { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Map, Swords } from 'lucide-react-native';
import { useAuthStore } from '../../store/authStore';
import { useWorldInbox } from '../../store/worldStore';
import { armyReportGroup, reportIsUnread } from '../../data/armyReports';
import { Btn3D, Caption, ValueSm, useInk } from '../ui3d';
import type { ArmyCommandTab } from '../../lib/armyNavigation';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { translateLabel, useLanguage } from '../../i18n';

export const WorldBrief = memo(function WorldBrief({ onOpen, onOpenArmy, compact = false }: {
  onOpen: () => void; onOpenArmy?: (tab: ArmyCommandTab) => void; compact?: boolean;
}) {
  const language = useLanguage();
  const userId = useAuthStore(s => s.user?.id);
  const snapshot = useWorldInbox(s => s.userId === userId ? s.snapshot : null);
  const unreadBattle = useWorldInbox(s => s.userId === userId ? s.snapshot?.reports.filter(r => armyReportGroup(r) === 'battle' && reportIsUnread(r,s.readThrough,s.activityReadThrough)).length ?? 0 : 0);
  const unreadActivity = useWorldInbox(s => s.userId === userId ? s.snapshot?.reports.filter(r => armyReportGroup(r) === 'activity' && reportIsUnread(r,s.readThrough,s.activityReadThrough)).length ?? 0 : 0);
  const ink = useInk();
  const account = snapshot?.account;
  const unread = unreadBattle + unreadActivity;
  const incoming = snapshot?.incoming.length ?? 0;
  const armyAction = onOpenArmy && (incoming > 0 || unread > 0);
  return <View style={styles.root}>
    {!compact && <View style={styles.heading}><Map size={18} color={ink.good} /><ValueSm localize size={15}>Shared World</ValueSm>
      {incoming > 0 && <Swords size={16} color={ink.bad} />}</View>}
    <Btn3D label={armyAction ? incoming ? `${incoming} incoming missions` : `${unread} new army reports` : 'Open World'}
      sublabel={account ? `World ${account.world_id} / Estate ${account.x}:${account.y}` : userId ? 'Establish a protected estate' : 'Explore your estate / Sign in for multiplayer'}
      icon={incoming ? <Swords size={17} color="#FFFFFF" /> : <Map size={17} color="#FFFFFF" />}
      material={incoming ? 'red' : 'teal'} size="sm" fullWidth onPress={() => armyAction ? onOpenArmy(incoming ? 'forces' : unreadBattle ? 'reports' : 'activity') : onOpen()} />
    {!!account && !compact && <Caption size={11}><LocalizedMessage message="{{v1}} military power / {{v2}} raid wins / {{v3}} permanent troop losses"
      values={{ v1: (account.power ?? 0).toLocaleString(language.code), v2: account.wins, v3: account.troops_lost ?? 0 }} /></Caption>}
    {!!account && !compact && <Caption size={10}><LocalizedMessage message="Last synced {{v1}} / {{v2}}"
      values={{ v1: new Date(snapshot!.server_now).toLocaleTimeString(language.code), v2: translateLabel(account.raids ? 'Contested estate' : 'Raids off') }} /></Caption>}
  </View>;
});
const styles = StyleSheet.create({ root: { gap: 8 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 8 } });
