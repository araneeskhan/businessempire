import React from 'react';
import { Pressable, StyleSheet, View, ScrollView } from 'react-native';
import { GameModal as Modal } from "./GameModal";
import { useAuthStore } from '../store/authStore';
import { Screen3D, Btn3D, IconBtn3D, Icon3D, Value, Caption, Label } from './ui3d';
import { Icons } from '../theme/icons';
import { useGameStore } from '../store/gameStore';
import { UsersRound, CalendarDays, Map, Flag } from 'lucide-react-native';

export function DashboardDrawer({ visible, onClose, onEvents, onOperations, onControl, onWorld, onCommunity, onLeaderboard, onProfile, onSettings }: {
  visible: boolean;
  onClose: () => void;
  onEvents: () => void;
  onOperations: () => void;
  onControl: () => void;
  onWorld: () => void;
  onCommunity: () => void;
  onLeaderboard: () => void;
  onProfile: () => void;
  onSettings: () => void;
}) {
  const user = useAuthStore(s => s.user);
  const hasEvent = useGameStore(s => !!s.activeCeoEvent);
  const go = (action: () => void) => { onClose(); action(); };
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.drawer}>
        <Screen3D edges={['top', 'bottom']}>
          <View style={styles.header}>
            <View style={styles.title}>
              <Value localize size={20}>Explore</Value>
              <Caption localize size={11}>{user ? 'Your empire, connected' : 'Guest empire'}</Caption>
            </View>
            <IconBtn3D icon={<Icons.close size={17} color="#FFFFFF" />} material="steel" size={34} accessibilityLabel="Close menu" onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={styles.items} style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            <Label localize size={10}>PLAY</Label>
            <Btn3D label="Regional Command" sublabel="Territory, supply lines & rival organizations" icon={<Flag size={17} color="#FFFFFF" />} material="red" fullWidth onPress={() => go(onControl)} />
            <Btn3D label="World" sublabel="Islands, match days, venues & estates" icon={<Map size={17} color="#FFFFFF" />} material="teal" fullWidth onPress={() => go(onWorld)} />
            <Btn3D label="Events" sublabel={hasEvent ? 'Decision pending' : 'No pending decisions'} icon={<CalendarDays size={17} color="#FFFFFF" />} material="blue" fullWidth onPress={() => go(onEvents)} />
            <Btn3D label="Empire Operations" sublabel="Tenants, freight & negotiations" icon={<UsersRound size={17} color="#FFFFFF" />} material="green" fullWidth onPress={() => go(onOperations)} />
            <Label localize size={10}>COMMUNITY</Label>
            <Btn3D label="Players, friends & chats" icon={<UsersRound size={17} color="#FFFFFF" />} material="teal" fullWidth onPress={() => go(onCommunity)} />
            <Btn3D label="Leaderboard" icon={<Icon3D name="trophy" size={17} flat />} material="gold" fullWidth onPress={() => go(onLeaderboard)} />
            <Label localize size={10} style={styles.group}>ACCOUNT</Label>
            <Btn3D label="Profile" icon={<Icon3D name="user" size={17} flat />} material="blue" fullWidth onPress={() => go(onProfile)} />
            <Btn3D label="Settings" icon={<Icon3D name="gear" size={17} flat />} material="steel" fullWidth onPress={() => go(onSettings)} />
          </ScrollView>
          {!user && <Caption localize size={11} style={styles.foot}>Sign in from Profile to add friends and message players.</Caption>}
        </Screen3D>
        </View>
        <Pressable style={styles.backdrop} accessibilityRole="button" accessibilityLabel="Close menu" onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(9,16,21,0.6)' },
  drawer: { width: '84%', maxWidth: 340, flexShrink: 0 },
  backdrop: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, gap: 8 },
  title: { flex: 1 },
  items: { paddingHorizontal: 14, paddingTop: 24, gap: 10 },
  group: { marginTop: 18 },
  foot: { marginTop: 'auto', paddingHorizontal: 16, paddingBottom: 18 },
});
