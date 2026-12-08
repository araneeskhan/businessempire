/**
 * The chat window (Dragons-of-Atlantis style): three rooms in one sheet —
 * Global (everyone on your World map) · Alliance · Private.
 *
 * Every line shows the sender's shield, name, alliance tag / role and time.
 * Tapping a shield or a name opens the player card (Add friend · Message ·
 * Block). Private keeps a thread list; tapping a thread — or "Message" on a
 * player card — opens that conversation inside the same window.
 *
 * Feeds come from lib/chatFeeds (shared with the map strip and the Alliance
 * tab). Only this window joins the live Realtime topics (`nudge`), and only
 * for the room on screen.
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, X } from 'lucide-react-native';
import { GameModal } from '../GameModal';
import { ToastPortal } from '../ui/Toast';
import { useToast } from '../ui';
import { Badge3D, Btn3D, Caption, IconBtn3D, Label, SurfaceProvider, T3D, Tabs3D, ValueSm, Well } from '../ui3d';
import { ChatComposer } from '../world/ChatParts';
import { t, translateLabel, useLanguage } from '../../i18n';
import { useGameStore } from '../../store/gameStore';
import { useWorldInbox } from '../../store/worldStore';
import { CHAT_MAX_LENGTH, chatDraftIssue } from '../../data/worldChat';
import { ALLIANCE_CHAT_MAX_LENGTH, allianceLines, allianceTag, sendChat, useChatFeed, useChatFeeds, worldLines, type ChatLine, type ChatRoom } from '../../lib/chatFeeds';
import { listSocialThreads, markSocialRead, readSocialMessages, sendSocialMessage, type SocialMessage, type SocialThread } from '../../lib/comms';
import { ChatShield, TagPill, chatTime } from './chatShared';
import { PlayerActionDialog, type ChatPlayer } from './PlayerActionDialog';

export type ChatTab = 'world' | 'alliance' | 'private';
interface Conversation { code: string; name: string; threadId?: string }
const PRIVATE_POLL_MS = 6_000;
const PRIVATE_MAX_LENGTH = 500;

export function ChatWindow({ visible, onClose, initialTab = 'world', initialContact, onViewEstate, onFindAlliance }: {
  visible: boolean; onClose: () => void; initialTab?: ChatTab; initialContact?: Conversation | null;
  onViewEstate?: (code: string) => void; onFindAlliance?: () => void;
}) {
  const [tab, setTab] = useState<ChatTab>(initialTab);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [player, setPlayer] = useState<ChatPlayer | null>(null);
  const [threads, setThreads] = useState<SocialThread[]>([]);
  useEffect(() => {
    if (!visible) return;
    setTab(initialContact ? 'private' : initialTab);
    setConversation(initialContact ?? null);
  }, [visible, initialTab, initialContact]);

  const unreadPrivate = threads.reduce((n, th) => n + (th.blocked ? 0 : th.unread_count), 0);
  const openConversation = useCallback((p: { code: string; name: string }) => {
    const thread = threads.find(th => th.player_code === p.code);
    setConversation({ code: p.code, name: p.name, threadId: thread?.thread_id });
    setTab('private');
  }, [threads]);

  const back = () => {
    if (player) setPlayer(null);
    else if (tab === 'private' && conversation) setConversation(null);
    else onClose();
  };

  return <GameModal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={back}>
    <SurfaceProvider material="steel">
      <SafeAreaView style={s.root} edges={['top', 'bottom', 'left', 'right']}>
        <View style={s.header}>
          <View style={s.headerTitle}>
            <T3D localize variant="heading" size={20} color="#FFF2D6">Chat</T3D>
          </View>
          <IconBtn3D size={40} shape="circle" material="red" accessibilityLabel="Close chat" icon={<X size={18} color="#FFFFFF" />} onPress={onClose} />
        </View>
        <View style={s.tabs}>
          <Tabs3D active={tab} material="gold" onChange={key => { setTab(key as ChatTab); if (key !== 'private') setConversation(null); }}
            tabs={[{ key: 'world', label: 'Global', glyph: 'globe' }, { key: 'alliance', label: 'Alliance', glyph: 'shield' },
              { key: 'private', label: 'Private', glyph: 'mail', badge: unreadPrivate || undefined }]} />
        </View>
        {visible && (tab === 'world' || tab === 'alliance')
          ? <RoomView key={tab} room={tab} onPlayer={setPlayer} onFindAlliance={onFindAlliance ? () => { onClose(); onFindAlliance(); } : undefined} />
          : visible && conversation
            ? <ConversationView key={conversation.code} conversation={conversation} onBack={() => setConversation(null)}
              onPlayer={setPlayer} onThreads={setThreads} />
            : visible && <ThreadList threads={threads} onThreads={setThreads} onOpen={th => setConversation({ code: th.player_code, name: th.username, threadId: th.thread_id })} />}
        {/* Threads are also read while another room is open, so the Private badge stays honest. */}
        {visible && tab !== 'private' && <ThreadPoller onThreads={setThreads} />}
      </SafeAreaView>
      <PlayerActionDialog player={player} onClose={() => setPlayer(null)} onMessage={openConversation}
        onViewEstate={onViewEstate ? code => { onClose(); onViewEstate(code); } : undefined} />
    </SurfaceProvider>
    <ToastPortal />
  </GameModal>;
}

/** World or Alliance room: the shared feed, one line per message, a composer. */
function RoomView({ room, onPlayer, onFindAlliance }: { room: ChatRoom; onPlayer: (p: ChatPlayer) => void; onFindAlliance?: () => void }) {
  const toast = useToast();
  const muted = useGameStore(s => s.chatMutedCodes);
  const myCode = useWorldInbox(s => s.snapshot?.account?.player_code);
  const feed = useChatFeeds();
  const live = useChatFeed(room, true, true);
  // The Alliance room also needs the member list to tag World lines.
  useChatFeed('alliance', room === 'world' && !feed.allianceLoaded);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  const lines = useMemo(() => room === 'world' ? worldLines(feed, muted ?? []) : allianceLines(feed, myCode, muted ?? []),
    [room, feed, muted, myCode]);
  const data = useMemo(() => [...lines].reverse(), [lines]);
  const error = room === 'world' ? feed.worldError : feed.allianceError;
  const noAlliance = room === 'alliance' && feed.allianceLoaded && !feed.alliance;
  const max = room === 'world' ? CHAT_MAX_LENGTH : ALLIANCE_CHAT_MAX_LENGTH;

  const send = async () => {
    const body = draft.trim();
    if (!body || body.length > max || sending.current || (room === 'world' && chatDraftIssue(body))) return;
    sending.current = true; setBusy(true);
    try {
      await sendChat(room, body);
      setDraft(current => current.trim() === body ? '' : current);
    } catch (e) { toast.show({ variant: 'warning', title: translateLabel('Message not sent'), subtitle: e instanceof Error ? e.message : undefined }); }
    finally { sending.current = false; setBusy(false); }
  };

  if (noAlliance) return <View style={s.emptyRoom}>
    <Well contentStyle={s.emptyPad}>
      <Label localize size={12} align="center">Alliance chat</Label>
      <Caption localize align="center">Join an alliance to talk with its members.</Caption>
      {onFindAlliance && <Btn3D label="Find an alliance" size="sm" material="teal" fullWidth onPress={onFindAlliance} />}
    </Well>
  </View>;

  return <View style={s.flex}>
    <View style={s.roomBar}>
      <Caption size={10} numberOfLines={1} style={s.flex}>
        {room === 'world' ? t('Everyone on your World map') : feed.alliance ? `${feed.alliance.name} · [${allianceTag(feed.alliance.name)}]` : ''}
      </Caption>
      {live && <View style={s.liveDot} />}
      {live && <Caption localize size={10} ink="good">Live</Caption>}
    </View>
    {!!error && <Caption size={11} ink="warn" style={s.notice}>{translateLabel(error)}</Caption>}
    <FlatList inverted data={data} keyExtractor={l => l.key} style={s.flex} contentContainerStyle={s.list}
      keyboardShouldPersistTaps="handled" initialNumToRender={20} windowSize={7}
      renderItem={({ item }) => <ChatRow line={item} onPlayer={line => onPlayer({
        code: line.senderCode!, name: line.sender, badge: line.badge, message: { room, id: line.id } })} />}
      ListEmptyComponent={!error ? <View style={s.invertedEmpty}><Caption localize align="center">No messages yet.</Caption></View> : null} />
    <View style={s.composer}>
      <ChatComposer value={draft} onChangeText={setDraft} placeholder={t('Input text here')} maxLength={max} sending={busy}
        onSend={() => { void send(); }} accessibilityLabel={room === 'world' ? t('World chat message') : t('Alliance message')} />
    </View>
  </View>;
}

/** One chat line: shield · name · tag · time, body underneath. */
export const ChatRow = memo(function ChatRow({ line, onPlayer, compact }: { line: ChatLine; onPlayer?: (line: ChatLine) => void; compact?: boolean }) {
  const canOpen = !line.mine && !!line.senderCode && !!onPlayer;
  const open = canOpen ? () => onPlayer!(line) : undefined;
  return <View style={[s.row, line.mine && s.rowMine, compact && s.rowCompact]}>
    <Pressable disabled={!open} onPress={open} accessibilityRole={open ? 'button' : undefined}
      accessibilityLabel={open ? t('Open {{v1}}', { v1: line.sender }) : undefined} hitSlop={6}>
      <ChatShield name={line.mine ? t('You') : line.sender} seed={line.senderCode ?? line.sender} size={compact ? 24 : 32} />
    </Pressable>
    <View style={s.flex}>
      <View style={s.rowHead}>
        <Pressable disabled={!open} onPress={open} style={s.nameHit} hitSlop={4}>
          <ValueSm size={compact ? 12 : 13} ink={line.mine ? 'good' : 'warn'} numberOfLines={1}>{line.mine ? t('You') : line.sender}</ValueSm>
        </Pressable>
        {!!line.badge && <TagPill label={line.badge} tone={/^[A-Z0-9]{1,4}$/.test(line.badge) ? 'ally' : 'role'} />}
        <View style={s.flex} />
        <Caption size={9}>{chatTime(line.at)}</Caption>
      </View>
      <Caption size={compact ? 12 : 13} ink="primary" numberOfLines={compact ? 1 : undefined}>{line.body}</Caption>
    </View>
  </View>;
});

function ThreadPoller({ onThreads }: { onThreads: (rows: SocialThread[]) => void }) {
  useThreads(onThreads, 30_000);
  return null;
}
function useThreads(onThreads: (rows: SocialThread[]) => void, everyMs: number) {
  const [error, setError] = useState('');
  const latest = useRef(onThreads); latest.current = onThreads;
  const read = useCallback(async () => {
    try { latest.current(await listSocialThreads()); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Connection unavailable'); }
  }, []);
  useEffect(() => {
    void read();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void read(); }, everyMs);
    return () => clearInterval(timer);
  }, [read, everyMs]);
  return { error, read };
}

function ThreadList({ threads, onThreads, onOpen }: { threads: SocialThread[]; onThreads: (rows: SocialThread[]) => void; onOpen: (th: SocialThread) => void }) {
  const { error } = useThreads(onThreads, 15_000);
  const shown = threads.filter(th => !th.blocked);
  return <FlatList data={shown} keyExtractor={th => th.thread_id} style={s.flex} contentContainerStyle={s.list}
    ListHeaderComponent={<>
      <Caption localize size={10} style={s.notice}>Tap a player's name in Global or Alliance chat, then Message, to start a private chat.</Caption>
      {!!error && <Caption size={11} ink="warn" style={s.notice}>{translateLabel(error)}</Caption>}
    </>}
    renderItem={({ item }) => <Pressable onPress={() => onOpen(item)} accessibilityRole="button" style={({ pressed }) => [s.thread, pressed && s.pressed]}>
      <ChatShield name={item.username} seed={item.player_code} size={36} />
      <View style={s.flex}>
        <View style={s.rowHead}>
          <ValueSm size={14} numberOfLines={1} style={s.flex}>{item.username}</ValueSm>
          <Caption size={9}>{chatTime(item.last_at)}</Caption>
        </View>
        <Caption size={12} numberOfLines={1} ink={item.unread_count ? 'primary' : 'muted'}>
          {item.last_kind === 'challenge' ? t('Friendly challenge') : item.last_body}
        </Caption>
      </View>
      {item.unread_count > 0 && <Badge3D value={item.unread_count} />}
    </Pressable>}
    ListEmptyComponent={<Well contentStyle={s.emptyPad}><Caption localize align="center">No private messages yet.</Caption></Well>} />;
}

function ConversationView({ conversation, onBack, onPlayer, onThreads }: {
  conversation: Conversation; onBack: () => void; onPlayer: (p: ChatPlayer) => void; onThreads: (rows: SocialThread[]) => void;
}) {
  const toast = useToast(), language = useLanguage();
  const [threadId, setThreadId] = useState(conversation.threadId);
  const [messages, setMessages] = useState<SocialMessage[]>([]);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false), reading = useRef(false);

  const read = useCallback(async (id: string | undefined) => {
    if (!id || reading.current) return;
    reading.current = true;
    try {
      const rows = await readSocialMessages(id);
      setMessages(rows); setError('');
      void markSocialRead(id).catch(() => {});
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open this conversation.'); }
    finally { reading.current = false; }
  }, []);
  useEffect(() => {
    void read(threadId);
    const timer = setInterval(() => { if (AppState.currentState === 'active') void read(threadId); }, PRIVATE_POLL_MS);
    return () => clearInterval(timer);
  }, [threadId, read]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending.current) return;
    sending.current = true; setBusy(true);
    try {
      await sendSocialMessage(conversation.code, 'text', body);
      setDraft(current => current.trim() === body ? '' : current);
      const rows = await listSocialThreads();
      onThreads(rows);
      const id = threadId ?? rows.find(th => th.player_code === conversation.code)?.thread_id;
      if (id && id !== threadId) setThreadId(id);
      else await read(id);
    } catch (e) { toast.show({ variant: 'warning', title: translateLabel('Message not sent'), subtitle: e instanceof Error ? e.message : undefined }); }
    finally { sending.current = false; setBusy(false); }
  };

  const lines: ChatLine[] = useMemo(() => [...messages].reverse().map(m => ({
    key: m.message_id, id: 0, body: m.kind === 'challenge' ? t('Friendly challenge') : m.body, at: m.sent_at,
    sender: m.mine ? t('You') : conversation.name, senderCode: m.mine ? null : conversation.code, mine: m.mine,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- labels follow the language
  })), [messages, conversation.name, conversation.code, language.code]);

  return <View style={s.flex}>
    <View style={s.convHead}>
      <IconBtn3D size={36} shape="circle" material="steel" accessibilityLabel="Back to private chats" onPress={onBack}
        icon={<ArrowLeft size={16} color="#FFF2D6" style={language.rtl ? { transform: [{ scaleX: -1 }] } : undefined} />} />
      <Pressable style={s.convName} onPress={() => onPlayer({ code: conversation.code, name: conversation.name })} accessibilityRole="button">
        <ChatShield name={conversation.name} seed={conversation.code} size={28} />
        <ValueSm size={15} numberOfLines={1} style={s.flex}>{conversation.name}</ValueSm>
      </Pressable>
    </View>
    {!!error && <Caption size={11} ink="warn" style={s.notice}>{translateLabel(error)}</Caption>}
    <FlatList inverted data={lines} keyExtractor={l => l.key} style={s.flex} contentContainerStyle={s.list}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => <ChatRow line={item} onPlayer={() => onPlayer({ code: conversation.code, name: conversation.name })} />}
      ListEmptyComponent={<View style={s.invertedEmpty}><Caption localize align="center">Say hello. Messages here are private.</Caption></View>} />
    <View style={s.composer}>
      <ChatComposer value={draft} onChangeText={setDraft} placeholder={t('Input text here')} maxLength={PRIVATE_MAX_LENGTH} sending={busy}
        onSend={() => { void send(); }} accessibilityLabel={t('Private message')} />
    </View>
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#142028' },
  flex: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 8, gap: 10,
    backgroundColor: '#1E2E38', borderBottomWidth: 2, borderColor: '#B38A3F' },
  headerTitle: { flex: 1, alignItems: 'center', paddingStart: 40 },
  tabs: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 4 },
  roomBar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 4 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ADE80' },
  notice: { paddingHorizontal: 14, paddingVertical: 4 },
  list: { paddingHorizontal: 10, paddingVertical: 6, flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.10)' },
  rowMine: { backgroundColor: 'rgba(74,222,128,0.06)', borderRadius: 8 },
  rowCompact: { paddingVertical: 3, borderBottomWidth: 0, gap: 7 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  nameHit: { flexShrink: 1, minWidth: 0 },
  composer: { paddingHorizontal: 10, paddingBottom: 8, paddingTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' },
  emptyRoom: { flex: 1, padding: 16, justifyContent: 'center' },
  emptyPad: { padding: 16, gap: 10 },
  invertedEmpty: { transform: [{ scaleY: -1 }], padding: 24 },
  thread: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.10)' },
  pressed: { backgroundColor: 'rgba(255,255,255,0.06)' },
  convHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 6 },
  convName: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
});
