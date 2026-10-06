import React, { memo, useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Crosshair, Flag, HeartPulse, Map, Shield, Swords, Wallet } from 'lucide-react-native';
import { Btn3D, Caption, Label, Value, ValueSm, useInk } from '../ui3d';
import { useAuthStore } from '../../store/authStore';
import { useWorldInbox } from '../../store/worldStore';
import { worldArmyCount } from '../../data/world';
import { normalizeWorldSnapshot, WORLD_MILITARY_VERSION } from '../../data/worldMilitary';
import { militaryNumber, type WarRoomSection } from './WorldWarRoom';

export type WorldDestination = WarRoomSection | 'map' | 'reports';
export const WorldMilitaryBrief = memo(function WorldMilitaryBrief({ onOpen, onProfile }: {
  onOpen: (destination: WorldDestination) => void; onProfile: () => void;
}) {
  const userId = useAuthStore(s => s.user?.id);
  const cached = useWorldInbox(s => s.userId === userId ? s.snapshot : null);
  const snapshot = useMemo(() => cached ? normalizeWorldSnapshot(cached) : null, [cached]);
  const account = snapshot?.account;
  const ink = useInk();
  // This is a cached briefing. Countdown rows are reserved for the live World session.
  const activeJobs = snapshot?.jobs.length ?? 0;
  const incoming = snapshot?.incoming.length ?? 0;
  return <ScrollView contentContainerStyle={s.content}>
    <View style={s.row}><Shield size={28} color={ink.good} /><View style={s.flex}>
      <Label size={9}>VERIFIED MULTIPLAYER</Label><Value size={22}>War Room</Value>
      <Caption size={11}>{account ? `${account.player_code} / WORLD ${account.world_id}` : 'Establish your online command'}</Caption>
    </View></View>
    {account ? <>
      <View style={s.metrics}>
        <Stat label="TOTAL POWER" value={account.power} /><Stat label="READY TROOPS" value={worldArmyCount(account.troops)} />
        <Stat label="WAR CHEST" value={account.credits} /><Stat label="IN RECOVERY" value={worldArmyCount(account.wounded) + (snapshot?.jobs.filter(j => j.kind === 'heal').reduce((n, j) => n + worldArmyCount(j.army), 0) ?? 0)} />
      </View>
      <Caption size={11} ink={incoming ? 'warn' : 'soft'}>{incoming ? `${incoming} incoming operations / Reinforce your home garrison` : `${activeJobs} active operations / ${account.raids ? 'Contested estate' : 'Raids off'}`}</Caption>
      <View style={s.actions}>
        <Btn3D label="Training" sublabel={`Barracks L${account.barracks_level}`} icon={<Flag size={17} color="#FFFFFF" />} material="blue" size="sm" fullWidth onPress={() => onOpen('training')} />
        <Btn3D label="Development" sublabel={`Weapons L${account.weapons_level} / Armor L${account.armor_level}`} icon={<Crosshair size={17} color="#FFFFFF" />} material="gold" size="sm" fullWidth onPress={() => onOpen('development')} />
        <Btn3D label="Hospital" sublabel={`${account.troops_lost} permanent losses / Hospital L${account.hospital_level}`} icon={<HeartPulse size={17} color="#FFFFFF" />} material="teal" size="sm" fullWidth onPress={() => onOpen('medical')} />
      </View>
      <View style={s.row}>
        <Btn3D label="Command" icon={<Shield size={15} color="#FFFFFF" />} material="steel" size="sm" style={s.flex} onPress={() => onOpen('command')} />
        <Btn3D label="Treasury" icon={<Wallet size={15} color="#FFFFFF" />} material="gold" size="sm" style={s.flex} onPress={() => onOpen('treasury')} />
      </View>
      <Caption size={10}>Last synced {new Date(snapshot!.server_now).toLocaleString()} / Open Command for live military state.</Caption>
      {snapshot?.military_version !== WORLD_MILITARY_VERSION && <Caption size={11} ink="warn">Military server update pending.</Caption>}
    </> : <>
      <Caption size={12}>{userId ? 'Start with a protected estate, a starter roster and a separate military treasury.' : 'Sign in for a persistent player ID, verified troops and real player battles.'}</Caption>
      <Btn3D label={userId ? 'Establish command' : 'Sign in'} material="blue" size="sm" fullWidth onPress={userId ? () => onOpen('command') : onProfile} />
    </>}
    <View style={s.row}>
      <Btn3D label="World map" icon={<Map size={16} color="#FFFFFF" />} material="teal" size="sm" style={s.flex} onPress={() => onOpen('map')} />
      <Btn3D label="Reports" icon={<Swords size={16} color="#FFFFFF" />} material="red" size="sm" style={s.flex} onPress={() => onOpen('reports')} />
    </View>
    <Caption size={10}>Your online military uses server-owned credits and troops. Local campaigns and business assets remain separate.</Caption>
  </ScrollView>;
});
function Stat({ label, value }: { label: string; value: number }) {
  return <View style={s.stat}><Label size={8}>{label}</Label><ValueSm size={19}>{militaryNumber(value)}</ValueSm></View>;
}
const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 }, content: { padding: 16, paddingBottom: 30, gap: 14 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingVertical: 8 }, stat: { width: '45%', minWidth: 110, gap: 4 }, actions: { gap: 10, paddingVertical: 6 },
});
