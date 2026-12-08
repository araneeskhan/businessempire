import React from 'react';
import { Pressable, StyleSheet, View, ScrollView } from 'react-native';
import { GameModal as Modal } from "./GameModal";
import { useAuthStore } from '../store/authStore';
import { Screen3D, IconBtn3D, Icon3D, Value, ValueSm, Caption, Label, Surface3D, Slot3D } from './ui3d';
import { Icons } from '../theme/icons';
import { useGameStore } from '../store/gameStore';
import { UsersRound, CalendarDays, Map, Flag, ChevronRight, ChevronLeft, PackageOpen } from 'lucide-react-native';
import { t, useLanguage } from '../i18n';
import { useSkinTheme } from '../theme/skinTheme';
import type { MaterialName } from '../theme/skin';

export function DashboardDrawer({ visible, onClose, onEvents, onOperations, onControl, onWorld, onCommunity, onLeaderboard, onProfile, onSettings, onReport }: {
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
  onInventory?: () => void;
  /** The Empire report (Home's old dashboard of cards). */
  onReport?: () => void;
}) {
  const user = useAuthStore(s => s.user);
  const theme = useSkinTheme();
  const language = useLanguage();
  const empire = useGameStore(s => s.empireNamee);
  const hasEvent = useGameStore(s => !!s.activeCeoEvent);
  const go = (action: () => void) => { onClose(); action(); };
  const Arrow = language.rtl ? ChevronLeft : ChevronRight;
  const ink = theme.name === 'light' ? '#456577' : '#C9E0EA';
  const row = (label: string, subtitle: string | undefined, icon: React.ReactNode, material: MaterialName, action: () => void, badge = false) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={t(label)} accessibilityHint={subtitle ? t(subtitle) : undefined}
      onPress={() => go(action)} style={({ pressed }) => [styles.row, pressed && { opacity: 0.65 }]}>
      <Slot3D material={material} size={38} icon={icon} />
      <View style={styles.rowCopy}><ValueSm localize size={14}>{label}</ValueSm>
        {subtitle && <Caption localize size={11}>{subtitle}</Caption>}</View>
      {badge && <View accessibilityLabel={t('Decision pending')} style={styles.dot} />}
      <Arrow size={16} color={ink} />
    </Pressable>
  );
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.drawer}>
        <Screen3D edges={['top', 'bottom']}>
          <View style={styles.header}>
            <View style={styles.title}>
              <Caption localize size={10}>My Empire</Caption>
              <Value size={19} numberOfLines={2}>{empire || t('Explore')}</Value>
              <Caption localize size={11}>{user ? 'Your empire, connected' : 'Guest empire'}</Caption>
            </View>
            <IconBtn3D icon={<Icons.close size={17} color="#FFFFFF" />} material="steel" size={44} accessibilityLabel="Close menu" onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={styles.items} style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            <Label localize size={10}>PLAY</Label>
            {onReport&&row('Empire report', 'Income, goals, rivals & world news', <CalendarDays size={19} color="#FFFFFF" />, 'gold', onReport)}
            {row('World', 'Islands, match days, venues & estates', <Map size={19} color="#FFFFFF" />, 'teal', onWorld)}
            {row('Regional Command', 'Territory, supply lines & rival organizations', <Flag size={19} color="#FFFFFF" />, 'red', onControl)}
            {row('Events', hasEvent ? 'Decision pending' : 'No pending decisions', <CalendarDays size={19} color="#FFFFFF" />, 'blue', onEvents, hasEvent)}
            {row('Empire Operations', 'Tenants, freight & negotiations', <UsersRound size={19} color="#FFFFFF" />, 'green', onOperations)}
            <Label localize size={10} style={styles.group}>COMMUNITY</Label>
            {row('Players, friends & chats', undefined, <UsersRound size={19} color="#FFFFFF" />, 'teal', onCommunity)}
            {row('Leaderboard', undefined, <Icon3D name="trophy" size={19} flat />, 'gold', onLeaderboard)}
          </ScrollView>
          <Surface3D material={theme.well} radius={0} depth={0} grow={false} contentStyle={styles.account}>
            <Label localize size={10}>ACCOUNT</Label>
            {row('Profile', undefined, <Icon3D name="user" size={19} flat />, 'blue', onProfile)}
            {row('Settings', undefined, <Icon3D name="gear" size={19} flat />, 'steel', onSettings)}
          </Surface3D>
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
  items: { paddingHorizontal: 16, paddingTop: 22, paddingBottom: 14, gap: 4 },
  group: { marginTop: 16, marginBottom: 4 },
  account: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 8 },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#E9584E' },
  foot: { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 6 },
});
