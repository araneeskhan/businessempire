/**
 * The World map's bottom dock (Dragons-of-Atlantis layout):
 *
 *   [ March ] [ Train ] [ Research ] [ Reports ]      ← quick command buttons
 *   ┌ 💬 Name: latest message …              12:04 ┐  ← chat strip, tap = Chat
 *   └ 💬 Name: previous message …            12:03 ┘
 *
 * The strip reads the shared World feed (lib/chatFeeds) at the normal poll and
 * never joins Realtime itself — the chat window does that while it is open.
 */
import React, { memo, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MessageSquareText } from 'lucide-react-native';
import { Badge3D, Caption, Icon3D, IconBtn3D } from '../ui3d';
import type { GlyphName } from '../ui3d/Icon3D';
import { t } from '../../i18n';
import { useGameStore } from '../../store/gameStore';
import { useChatFeed, useChatFeeds, worldLines } from '../../lib/chatFeeds';
import { chatTime } from './chatShared';

export interface DockAction { key: string; label: string; glyph: GlyphName; material: 'red' | 'teal' | 'blue' | 'gold' | 'purple'; badge?: number; onPress: () => void }

/** Height the dock takes before it has been measured, so map controls start above it. */
export const MAP_DOCK_HEIGHT = 128;

export const MapChatDock = memo(function MapChatDock({ enabled, actions, onOpenChat, onHeight }: {
  enabled: boolean; actions: DockAction[]; onOpenChat: () => void;
  /** Reports the dock's real height (large text and the chat strip change it). */
  onHeight?: (height: number) => void;
}) {
  return <View pointerEvents="box-none" style={s.dock} testID="map-chat-dock"
    onLayout={onHeight ? e => onHeight(Math.ceil(e.nativeEvent.layout.height)) : undefined}>
    <View pointerEvents="box-none" style={s.actions}>
      {actions.map(a => <View key={a.key} style={s.action}>
        <IconBtn3D size={46} shape="circle" material={a.material} accessibilityLabel={a.label} onPress={a.onPress}
          icon={<Icon3D name={a.glyph} size={24} material="paper" />} />
        {!!a.badge && <Badge3D value={a.badge} size={18} style={s.badge} />}
        <View pointerEvents="none" style={s.actionLabel}><Caption localize size={10} color="#FFF4DA" numberOfLines={1} style={s.labelText}>{a.label}</Caption></View>
      </View>)}
    </View>
    <ChatStrip enabled={enabled} onOpen={onOpenChat} />
  </View>;
});

const ChatStrip = memo(function ChatStrip({ enabled, onOpen }: { enabled: boolean; onOpen: () => void }) {
  useChatFeed('world', enabled);
  const world = useChatFeeds(s => s.world);
  const members = useChatFeeds(s => s.members);
  const alliance = useChatFeeds(s => s.alliance);
  const error = useChatFeeds(s => s.worldError);
  const muted = useGameStore(s => s.chatMutedCodes);
  const latest = useMemo(() => worldLines({ world, members, alliance }, muted ?? []).slice(-2),
    [world, members, alliance, muted]);
  return <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={t('Open chat')} testID="map-chat-strip"
    style={({ pressed }) => [s.strip, pressed && s.pressed]}>
    <View style={s.chatIcon}><MessageSquareText size={18} color="#F3D27A" /></View>
    <View style={s.lines}>
      {latest.length ? latest.map(line => <View key={line.key} style={s.line}>
        <Text numberOfLines={1} style={s.lineText}>
          <Text style={[s.sender, { color: line.mine ? '#86EFAC' : '#F7C66B' }]}>{`${line.mine ? t('You') : line.sender}${line.badge ? ` [${line.badge}]` : ''}: `}</Text>
          <Text style={s.body}>{line.body}</Text>
        </Text>
        <Caption size={9} color="#B9C4C8">{chatTime(line.at)}</Caption>
      </View>) : <Caption localize size={11} color="#D7DDE0" numberOfLines={1}>{error ? 'Chat is reconnecting…' : 'Tap to open chat · Global · Alliance · Private'}</Caption>}
    </View>
  </Pressable>;
});

const s = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingBottom: 8, gap: 6 },
  actions: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end', paddingHorizontal: 4 },
  action: { alignItems: 'center', width: 70 },
  actionLabel: { marginTop: -6, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 8, backgroundColor: 'rgba(16,24,30,0.86)',
    borderWidth: 1, borderColor: '#B38A3F', maxWidth: 76 },
  labelText: { fontWeight: '800' },
  badge: { position: 'absolute', top: -4, right: 8 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 12, backgroundColor: 'rgba(14,22,28,0.88)', borderWidth: 1, borderColor: 'rgba(212,170,92,0.75)' },
  pressed: { backgroundColor: 'rgba(30,44,54,0.94)' },
  chatIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(179,138,63,0.25)' },
  lines: { flex: 1, minWidth: 0, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lineText: { flex: 1, minWidth: 0, fontSize: 12, fontFamily: 'Nunito_700Bold' },
  sender: { fontFamily: 'Nunito_800ExtraBold' },
  body: { color: '#F3EEE2' },
});
