import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, KeyboardAvoidingView, Platform } from 'react-native';
import { GameModal as Modal } from "./GameModal";
import { useScreenNow } from '../context/ClockContext';
import { useAuthStore } from '../store/authStore';
import { usePlayerName } from '../hooks/usePlayerProfile';
import { useSkinThemeName } from '../theme/skinTheme';
import { useToast } from './ui';
import { ToastPortal } from './ui/Toast';
import { AvatarCircle } from './ProfileModal';
import { Header3D, Panel, Well, Btn3D, IconBtn3D, Tabs3D, Input3D, Caption, Label, Value, ValueSm } from './ui3d';
import {SearchField3D} from './ui3d/SearchField3D';
import {DistrictScreen} from './town/DistrictScreen';
import {X} from 'lucide-react-native';
import { Icons } from '../theme/icons';
import {
  blockSocialPlayer, listSocialFriends, listSocialPlayers, listSocialThreads,
  markSocialRead, mySocialCode, readSocialMessages, removeSocialFriend,
  reportSocialMessage, requestSocialFriend, respondSocialFriend, sendSocialMessage, unblockSocialPlayer,
  type SocialDirectoryPlayer, type SocialMessage, type SocialThread,
} from '../lib/comms';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



type Section = 'players' | 'friends' | 'chats';
type Contact = SocialDirectoryPlayer & { thread_id?: string };
const PAGE_SIZE = 30;

function CommunityPolling({ onPoll }: { onPoll: () => void }) {
  const now = useScreenNow(15_000);
  useEffect(onPoll, [now, onPoll]);
  return null;
}

function asContact(thread: SocialThread, friends: SocialDirectoryPlayer[]): Contact {
  const friend = friends.find(p => p.player_code === thread.player_code);
  return {
    player_code: thread.player_code, username: thread.username,
    empire_name: friend?.empire_name ?? thread.username,
    avatar_id: friend?.avatar_id ?? 'don', joined_at: friend?.joined_at ?? '',
    relationship: friend?.relationship ?? 'none', thread_id: thread.thread_id,
  };
}

export function CommsModal({ visible, onClose, initialQuery = '', initialContactCode = '', onOpenProfile, onOpenWorld }: {
  visible: boolean; onClose: () => void; initialQuery?: string; initialContactCode?: string; onOpenProfile?: () => void;
  onOpenWorld?: (code: string) => void;
}) {
  const user = useAuthStore(s => s.user);
  const playerName = usePlayerName();
  const dark = useSkinThemeName() === 'dark';
  const toast = useToast();
  const [section, setSection] = useState<Section>('players');
  const [code, setCode] = useState('');
  const [query, setQuery] = useState(initialQuery);
  const [searchTerm, setSearchTerm] = useState(initialQuery.trim());
  const [players, setPlayers] = useState<SocialDirectoryPlayer[]>([]);
  const [friends, setFriends] = useState<SocialDirectoryPlayer[]>([]);
  const [threads, setThreads] = useState<SocialThread[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [contact, setContact] = useState<Contact | null>(null);
  const [showChat, setShowChat] = useState(false);
  const [messages, setMessages] = useState<SocialMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const messageRequestId = useRef(0);
  const polling = useRef(false);
  const sending = useRef(false);
  const editing = useRef(false);
  const sessionId = useRef(0);
  const contactRef = useRef(contact);
  contactRef.current = contact;

  const refreshLists = useCallback(async () => {
    const session = sessionId.current;
    const [friendRows, threadRows] = await Promise.all([listSocialFriends(), listSocialThreads()]);
    if (session !== sessionId.current) return friendRows;
    setFriends(friendRows);
    setThreads(threadRows);
    setContact(current => current ? {
      ...current,
      relationship: friendRows.find(p => p.player_code === current.player_code)?.relationship ?? 'none',
    } : current);
    return friendRows;
  }, []);

  const loadPlayers = useCallback(async (term: string, offset = 0) => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const rows = await listSocialPlayers(term, offset, PAGE_SIZE);
      if (id !== requestId.current) return;
      setPlayers(previous => offset === 0 ? rows : [...previous, ...rows]);
      setHasMore(rows.length === PAGE_SIZE);
      setSearchTerm(term);
    } catch (e) {
      if (id === requestId.current) setError(e instanceof Error ? e.message : 'Player directory is unavailable.');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  const refreshMessages = useCallback(async (threadId: string) => {
    const id = ++messageRequestId.current;
    const rows = await readSocialMessages(threadId);
    if (id !== messageRequestId.current) return;
    setMessages([...rows].reverse());
    await markSocialRead(threadId);
    if (id !== messageRequestId.current) return;
    setThreads(previous => previous.map(t => t.thread_id === threadId ? { ...t, unread_count: 0 } : t));
  }, []);
  const userId = user?.id;
  useEffect(() => {
    if (!visible || !userId) return;
    let live = true;
    sessionId.current++;
    const id = ++requestId.current;
    const term = initialQuery.trim();
    setQuery(initialQuery);
    sending.current = false;
    editing.current = false;
    setBusy(false);
    setMessages([]);
    setDraft('');
    setError('');
    setSection('players');
    setContact(null);
    setShowChat(false);
    setLoading(true);
    Promise.all([mySocialCode(), listSocialFriends(), listSocialThreads(), listSocialPlayers(term)]).then(
      ([ownCode, friendRows, threadRows, playerRows]) => {
        if (!live) return;
        setCode(ownCode);
        setFriends(friendRows);
        setThreads(threadRows);
        if (id === requestId.current) {
          setPlayers(playerRows);
          setHasMore(playerRows.length === PAGE_SIZE);
          setSearchTerm(term);
        }
        setError('');
        if (initialContactCode) {
          const player = playerRows.find(p => p.player_code === initialContactCode) ?? friendRows.find(p => p.player_code === initialContactCode);
          if (player) {
            const thread = threadRows.find(t => t.player_code === player.player_code);
            setContact({ ...player, thread_id: thread?.thread_id });
            setSection('chats'); setShowChat(true);
            if (thread) void refreshMessages(thread.thread_id).catch(() => { if (live) setError('Could not open this conversation.'); });
          }
        }
      },
      e => { if (live) setError(e instanceof Error ? e.message : 'Community is unavailable.'); },
    ).finally(() => { if (live && id === requestId.current) setLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { live = false; sessionId.current++; requestId.current++; messageRequestId.current++; };
  }, [visible, userId, initialQuery, initialContactCode, refreshMessages]);

  const poll = useCallback(() => {
    if (polling.current) return;
    polling.current = true;
    const session = sessionId.current;
    const reads: Promise<unknown>[] = [refreshLists()];
    if (showChat && contact?.thread_id) reads.push(refreshMessages(contact.thread_id));
    Promise.all(reads).catch(() => {
      if (sessionId.current === session) setError('Chat refresh failed. Your draft is preserved.');
    }).finally(() => { polling.current = false; });
  }, [showChat, contact?.thread_id, refreshLists, refreshMessages]);

  const openChat = async (player: Contact) => {
    messageRequestId.current++;
    if (contactRef.current?.player_code !== player.player_code) setDraft('');
    setContact(player);
    setShowChat(true);
    setSection('chats');
    setMessages([]);
    const thread = threads.find(t => t.player_code === player.player_code);
    if (!thread) return;
    setContact({ ...player, thread_id: thread.thread_id });
    try { await refreshMessages(thread.thread_id); }
    catch { setError('Could not open this conversation.'); }
  };

  const changeFriendship = async (player: Contact, action: 'request' | 'accept' | 'decline' | 'remove') => {
    if (busy || editing.current || sending.current) return;
    const session = sessionId.current;
    editing.current = true;
    setBusy(true);
    let updatedOnServer = false;
    try {
      if (action === 'request') await requestSocialFriend(player.player_code);
      else if (action === 'accept' || action === 'decline') await respondSocialFriend(player.player_code, action === 'accept');
      else await removeSocialFriend(player.player_code);
      updatedOnServer = true;
      if (session !== sessionId.current) return;
      const friendRows = await refreshLists();
      if (session !== sessionId.current) return;
      await loadPlayers(searchTerm);
      if (session !== sessionId.current) return;
      const updated = friendRows.find(p => p.player_code === player.player_code);
      setContact(current => current?.player_code === player.player_code
        ? { ...current, relationship: updated?.relationship ?? 'none' } : current);
      toast.show({ variant: 'success', title: action === 'request' ? 'Friend request sent'
        : action === 'accept' ? 'Friend added' : action === 'decline' ? 'Request declined' : 'Friend removed' });
    } catch (e) {
      if (session === sessionId.current) toast.show(updatedOnServer
        ? { variant: 'warning', title: 'Friendship updated', subtitle: 'Could not refresh Community.' }
        : { variant: 'error', title: 'Could not update friends', subtitle: e instanceof Error ? e.message : 'Try again shortly' });
    } finally { if (session === sessionId.current) { editing.current = false; setBusy(false); } }
  };

  const send = async (kind: 'text' | 'challenge') => {
    if (!contact || contact.relationship !== 'accepted' || busy || sending.current || editing.current) return;
    const body = kind === 'challenge'
      ? 'I challenge your empire to a friendly match. Reply to arrange the terms.'
      : draft.trim();
    if (!body || body.length > 500) return;
    const session = sessionId.current;
    const recipient = contact.player_code;
    const sentDraft = draft;
    sending.current = true;
    setBusy(true);
    try {
      const threadId = await sendSocialMessage(recipient, kind, body);
      if (session !== sessionId.current) return;
      if (kind === 'text' && contactRef.current?.player_code === recipient) {
        setDraft(current => current === sentDraft ? '' : current);
      }
      setContact(current => current?.player_code === recipient ? { ...current, thread_id: threadId } : current);
      const reads = await Promise.allSettled([
        contactRef.current?.player_code === recipient ? refreshMessages(threadId) : Promise.resolve(), refreshLists(),
      ]);
      if (session === sessionId.current && reads.some(result => result.status === 'rejected')) {
        toast.show({ variant: 'warning', title: 'Message sent', subtitle: 'Could not refresh chat. Try re-opening the conversation.' });
      }
    } catch (e) {
      if (session === sessionId.current) toast.show({ variant: 'error', title: 'Message not sent', subtitle: e instanceof Error ? e.message : 'Try again shortly' });
    } finally {
      if (session === sessionId.current) { sending.current = false; setBusy(false); }
    }
  };

  const block = async () => {
    if (!contact || busy) return;
    setBusy(true);
    try {
      await blockSocialPlayer(contact.player_code);
      setContact(null);
      setShowChat(false);
      setMessages([]);
      await Promise.all([refreshLists(), loadPlayers(searchTerm)]);
      toast.show({ variant: 'info', title: 'Player blocked' });
    } catch { toast.show({ variant: 'error', title: 'Could not block player' }); }
    finally { setBusy(false); }
  };

  const unblock = async () => {
    if (!contact || busy) return;
    setBusy(true);
    try {
      await unblockSocialPlayer(contact.player_code);
      await Promise.all([refreshLists(), loadPlayers(searchTerm)]);
      toast.show({ variant: 'success', title: 'Player unblocked', subtitle: 'Send a new friend request to reconnect' });
    } catch { toast.show({ variant: 'error', title: 'Could not unblock player' }); }
    finally { setBusy(false); }
  };

  const openSection = (next: Section) => {
    setSection(next);
    setDraft('');
    setContact(null);
    setShowChat(false);
    messageRequestId.current++;
    setError('');
    if (next === 'friends' || next === 'chats') refreshLists().catch(() => setError('Could not refresh Community.'));
  };

  const renderPlayer = (player: SocialDirectoryPlayer) => (
    <Pressable key={player.player_code} onPress={() => { setContact(player); setShowChat(false); }} accessibilityRole="button" accessibilityLabel={`View ${player.username}`}>
      <Well contentStyle={styles.playerRow}>
        <AvatarCircle avatarId={player.avatar_id} size={42} />
        <View style={styles.flex}>
          <ValueSm size={14} numberOfLines={1}>{player.username}</ValueSm>
          <Caption size={10} numberOfLines={1}>{player.empire_name} · {player.player_code}</Caption>
        </View>
        {player.relationship !== 'none' && <Label localize size={9} ink={player.relationship === 'accepted' ? 'good' : 'muted'}>
          {player.relationship === 'accepted' ? 'FRIEND' : player.relationship === 'incoming' ? 'REQUEST' : 'PENDING'}
        </Label>}
      </Well>
    </Pressable>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <DistrictScreen district="Portfolio" title="Community" hideHeader compact>
        {visible && user && section === 'chats' && <CommunityPolling onPoll={poll} />}
        <Header3D title="Community" actions={<IconBtn3D icon={<X size={18} color="#FFFFFF"/>} material="steel" shape="circle" size={40} accessibilityLabel="Close Community" onPress={onClose}/>}/>
        <Caption localize size={12} style={{paddingHorizontal:16,paddingBottom:12}}>{user ? <GameLocalizedMessage message={"{{v1}} · ID {{v2}}"} values={{v1:playerName,v2:code||'loading'}}/> : 'Cloud account required'}</Caption>

        {!user ? (
          <View style={styles.guest}>
            <Panel title="Play together" headerTone="teal" padding={16}>
              <Value localize size={15}>Sign in to meet players</Value>
              <Caption localize size={12} style={styles.guestCopy}>Friends, player IDs and chats belong to a cloud account. Your guest empire remains local until you choose to connect it.</Caption>
              {!!onOpenProfile && <Btn3D label="Open profile" material="teal" fullWidth style={styles.guestAction} onPress={() => { onClose(); onOpenProfile(); }} />}
            </Panel>
          </View>
        ) : (
          <>
            <Tabs3D tabs={[
              { key: 'players', label: 'Players' },
              { key: 'friends', label: 'Friends', badge: friends.filter(p => p.relationship === 'incoming').length || undefined },
              { key: 'chats', label: 'Chats', badge: threads.reduce((sum, t) => sum + t.unread_count, 0) || undefined },
            ]} active={section} onChange={key => openSection(key as Section)} style={styles.tabs} material="teal" />
            <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {!!error && <Panel padding={10}><Caption size={11} ink="bad">{error}</Caption><Btn3D label="Retry" size="sm" material="blue" onPress={() => { mySocialCode().then(setCode).catch(() => {}); refreshLists().catch(() => {}); loadPlayers(searchTerm); }} /></Panel>}

              {contact && !showChat && (
                <Panel title="Player profile" headerTone="blue" padding={14}>
                  <Btn3D label="Back" size="sm" material="steel" onPress={() => setContact(null)} />
                  <View style={styles.identity}>
                    <AvatarCircle avatarId={contact.avatar_id} size={58} />
                    <View style={styles.flex}>
                      <Value size={17} numberOfLines={1}>{contact.username}</Value>
                      <Caption size={11} numberOfLines={1}>{contact.empire_name}</Caption>
                      <Label localize size={10}><GameLocalizedMessage2 message={"ID {{v1}}"} values={{v1: (contact.player_code)}} /></Label>
                    </View>
                  </View>
                  {!!contact.joined_at && <Caption localize size={11} style={styles.meta}><GameLocalizedMessage2 message={"Joined {{v1}}"} values={{v1: (new Date(contact.joined_at).toLocaleDateString())}} /></Caption>}
                  <View style={styles.profileActions}>
                    {onOpenWorld && <Btn3D label="Visit estate" material="teal" size="sm" fullWidth onPress={() => { onClose(); onOpenWorld(contact.player_code); }} />}
                    {contact.relationship === 'none' && <Btn3D label="Add friend" material="green" size="sm" fullWidth disabled={busy} onPress={() => changeFriendship(contact, 'request')} />}
                    {contact.relationship === 'outgoing' && <Btn3D label="Cancel request" material="steel" size="sm" fullWidth disabled={busy} onPress={() => changeFriendship(contact, 'remove')} />}
                    {contact.relationship === 'incoming' && <>
                      <Btn3D label="Accept request" material="green" size="sm" fullWidth disabled={busy} onPress={() => changeFriendship(contact, 'accept')} />
                      <Btn3D label="Decline" material="steel" size="sm" fullWidth disabled={busy} onPress={() => changeFriendship(contact, 'decline')} />
                    </>}
                    {contact.relationship === 'accepted' && <>
                      <Btn3D label="Open chat" material="teal" size="sm" fullWidth onPress={() => openChat(contact)} />
                      <Btn3D label="Remove friend" material="steel" size="sm" fullWidth disabled={busy} onPress={() => changeFriendship(contact, 'remove')} />
                    </>}
                    <Btn3D label="Block player" material="red" size="sm" fullWidth disabled={busy} onPress={block} />
                  </View>
                </Panel>
              )}

              {section === 'players' && !contact && <>
                <View style={styles.searchRow}>
                    <SearchField3D value={query} onChangeText={setQuery} onSubmitEditing={() => loadPlayers(query.trim())}
                      placeholder="Search name or player ID" autoCapitalize="none" autoCorrect={false}
                      maxLength={40} accessibilityLabel="Search players" style={styles.flex} loading={loading}/>
                  <Btn3D label="Search" material="blue" size="sm" onPress={() => loadPlayers(query.trim())} />
                </View>
                <View style={styles.sectionHead}><Label localize size={10}>{searchTerm ? 'SEARCH RESULTS' : 'ALL PLAYERS'}</Label><Caption localize size={10}><GameLocalizedMessage2 message={"{{v1}} shown"} values={{v1: (players.length)}} /></Caption></View>
                {players.map(renderPlayer)}
                {!loading && !error && players.length === 0 && <EmptyState title="No players found" detail={searchTerm ? 'Try part of a username or a player ID.' : 'No other cloud players are available yet.'} />}
                {hasMore && <Btn3D label={loading ? 'Loading' : 'Load more'} size="sm" material="blue" disabled={loading} onPress={() => loadPlayers(searchTerm, players.length)} />}
              </>}

              {section === 'friends' && !contact && <>
                <Label localize size={10}>YOUR NETWORK</Label>
                {!error && friends.length === 0 && <EmptyState title="No friends yet" detail="Find a player in the directory and send a request." />}
                {friends.map(renderPlayer)}
              </>}

              {section === 'chats' && (showChat && contact ? <>
                <View style={styles.chatHeader}>
                  <Btn3D label="Chats" material="steel" size="sm" onPress={() => { messageRequestId.current++; setShowChat(false); setContact(null); setMessages([]); }} />
                  <View style={styles.flex}><ValueSm size={15} numberOfLines={1}>{contact.username}</ValueSm><Caption localize size={10}><GameLocalizedMessage2 message={"ID {{v1}}"} values={{v1: (contact.player_code)}} /></Caption></View>
                </View>
                {onOpenWorld && <Btn3D label="Visit estate" material="teal" size="sm" onPress={() => { onClose(); onOpenWorld(contact.player_code); }} />}
                {contact.relationship !== 'accepted' && <View style={styles.profileActions}>
                  <Caption localize size={11}>Messaging opens after the friendship is accepted.</Caption>
                  {contact.relationship === 'none' && <Btn3D label="Add friend" material="green" size="sm" disabled={busy} onPress={() => changeFriendship(contact, 'request')} />}
                  {contact.relationship === 'incoming' && <Btn3D label="Accept friend request" material="green" size="sm" disabled={busy} onPress={() => changeFriendship(contact, 'accept')} />}
                  {contact.relationship === 'outgoing' && <Caption localize size={11}>Friend request pending</Caption>}
                </View>}
                <Btn3D label={threads.find(t => t.player_code === contact.player_code)?.blocked ? 'Unblock player' : 'Block player'} material="steel" size="sm" disabled={busy}
                  onPress={threads.find(t => t.player_code === contact.player_code)?.blocked ? unblock : block} />
                <View style={styles.messages}>
                  {messages.length === 0 && <EmptyState title="No messages yet" detail="Say hello to start the conversation." />}
                  {messages.map(message => <View key={message.message_id} style={[styles.bubble, { alignSelf: message.mine ? 'flex-end' : 'flex-start', backgroundColor: message.mine
                    ? dark ? '#17463C' : '#D9F2E9' : dark ? '#263746' : '#EAF0F3' }]}>
                    {message.kind === 'challenge' && <Label localize size={9} ink="warn">CHALLENGE</Label>}
                    <Caption size={12}>{message.body}</Caption>
                    <View style={styles.messageFoot}>
                      <Caption size={9}>{new Date(message.sent_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Caption>
                      {!message.mine && <Pressable accessibilityRole="button" accessibilityLabel="Report message" onPress={async () => {
                        try { await reportSocialMessage(message.message_id, 'abuse'); toast.show({ variant: 'info', title: 'Report submitted' }); }
                        catch { toast.show({ variant: 'error', title: 'Could not report message' }); }
                      }}><Label localize size={9}>REPORT</Label></Pressable>}
                    </View>
                  </View>)}
                </View>
                {contact.relationship !== 'accepted' && <Caption localize size={11}>Add this player as a friend to send messages.</Caption>}
              </> : <>
                <Label localize size={10}>CONVERSATIONS</Label>
                {!error && threads.length === 0 && <EmptyState title="No chats yet" detail="Add a friend, then open a conversation from their profile." />}
                {threads.map(thread => <Pressable key={thread.thread_id} accessibilityRole="button" accessibilityLabel={`Open chat with ${thread.username}`} onPress={() => openChat(asContact(thread, friends))}>
                  <Well contentStyle={styles.playerRow}>
                    <View style={styles.flex}><ValueSm size={14} numberOfLines={1}>{thread.username}</ValueSm><Caption size={11} numberOfLines={1}>{thread.last_kind === 'challenge' ? 'Challenge: ' : ''}{thread.last_body}</Caption></View>
                    {thread.unread_count > 0 && <ValueSm size={12} ink="good">{thread.unread_count}</ValueSm>}
                  </Well>
                </Pressable>)}
              </>)}

              {loading && section === 'players' && <Caption localize size={11} align="center">Loading players...</Caption>}
            </ScrollView>
            {showChat && contact?.relationship === 'accepted' && <View style={styles.composer}>
              <Well contentStyle={styles.composeWell}><Input3D value={draft} onChangeText={setDraft} placeholder="Write a message" multiline maxLength={500} style={styles.composeInput} accessibilityLabel="Write a message" /></Well>
              <View style={styles.composeActions}>
                <Btn3D label="Challenge" material="orange" size="sm" style={styles.flex} disabled={busy} onPress={() => send('challenge')} />
                <Btn3D label="Send" material="teal" size="sm" style={styles.flex} disabled={busy || !draft.trim()} onPress={() => send('text')} />
              </View>
              <Caption size={9} align="right">{draft.length}/500</Caption>
            </View>}
            </KeyboardAvoidingView>
          </>
        )}
      </DistrictScreen>
      <ToastPortal />
    </Modal>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <Well contentStyle={styles.empty}><ValueSm localize size={13}>{title}</ValueSm><Caption localize size={11} align="center">{detail}</Caption></Well>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 },
  flex: { flex: 1, minWidth: 0 },
  tabs: { width: '94%', maxWidth: 720, alignSelf: 'center', marginBottom: 8 },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 740, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 4, paddingBottom: 32, gap: 12 },
  guest: { padding: 16 },
  guestCopy: { marginTop: 8 },
  guestAction: { marginTop: 14 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchWell: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 10 },
  searchInput: { fontSize: 13, minHeight: 38 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingHorizontal: 10, paddingVertical: 8 },
  empty: { minHeight: 80, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 12 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  meta: { marginTop: 8 },
  profileActions: { marginTop: 12, gap: 8 },
  chatHeader: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  messages: { gap: 8, minHeight: 160, paddingVertical: 8 },
  bubble: { maxWidth: '88%', borderRadius: 6, padding: 10, gap: 4 },
  messageFoot: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  composeWell: { paddingHorizontal: 10, paddingVertical: 7 },
  composeInput: { minHeight: 48, maxHeight: 100, fontSize: 13 },
  composeActions: { flexDirection: 'row', gap: 8 },
  composer: { width: '100%', maxWidth: 740, alignSelf: 'center', paddingHorizontal: 12, paddingBottom: 8, gap: 7 },
});
