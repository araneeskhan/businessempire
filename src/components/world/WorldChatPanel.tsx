/**
 * World chat (Phase D step 1) — one room for everyone on your World map.
 * Server: supabase/world_chat.sql (rate limits, blocks, reports). Client
 * helpers: data/worldChat.ts.
 *
 * Reads only what is new (`after_id`). A private Realtime channel
 * (hooks/useChatNudge, supabase/world_chat_live.sql) triggers a read the moment
 * a message lands; polling runs underneath — every CHAT_POLL_MS without a live
 * channel, every CHAT_LIVE_POLL_MS with one — only while this panel is on
 * screen, the screen is focused and the app is active. Each message offers Mute (hide on this account only), Block
 * (two-way, server-side, also stops direct messages) and Report.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Btn3D, Caption, Well } from '../ui3d';
import { ChatBubble, ChatComposer } from './ChatParts';
import { useToast } from '../ui';
import { t, translateLabel } from '../../i18n';
import { useGameStore } from '../../store/gameStore';
import { blockSocialPlayer } from '../../lib/comms';
import { worldRequestId } from '../../lib/world';
import { readWorldChat, reportWorldChat, sendWorldChat } from '../../lib/worldChat';
import { useChatNudge } from '../../hooks/useChatNudge';
import { CHAT_MAX_LENGTH, chatPollMs, worldChatTopic, chatDraftIssue, lastChatId, mergeChat, visibleChat, type ChatReportReason, type WorldChatMessage } from '../../data/worldChat';
import { userMessage } from '../../lib/userMessage';

export function WorldChatPanel() {
  const toast = useToast(), focused = useIsFocused();
  const muted = useGameStore(s => s.chatMutedCodes);
  const toggleMute = useGameStore(s => s.toggleChatMute);
  const [list, setList] = useState<WorldChatMessage[]>([]);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [worldId, setWorldId] = useState<number | null>(null);
  const listRef = useRef(list); listRef.current = list;
  const reading = useRef(false), readAgain = useRef(false), sending = useRef(false);
  const pending = useRef<{ body: string; id: string } | null>(null);

  const refresh = useCallback(async () => {
    // A nudge that lands mid-read must not be dropped: read once more afterwards.
    if (reading.current) { readAgain.current = true; return; }
    reading.current = true;
    try {
      do {
        readAgain.current = false;
        try {
          const feed = await readWorldChat(lastChatId(listRef.current));
          listRef.current = mergeChat(listRef.current, feed.messages ?? []);
          setList(listRef.current);
          if (typeof feed.world_id === 'number') setWorldId(feed.world_id);
          setError('');
        } catch (e) { setError(userMessage(e, 'Connection unavailable')); }
      } while (readAgain.current);
    } finally { reading.current = false; }
  }, []);

  const live = useChatNudge(worldId === null ? null : worldChatTopic(worldId), focused, () => { void refresh(); });

  useEffect(() => {
    if (!focused) return;
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, chatPollMs(live));
    return () => clearInterval(timer);
  }, [focused, refresh, live]);

  const send = async () => {
    const body = draft.trim();
    if (chatDraftIssue(body) || sending.current) return;
    // A retry of the same text reuses its request id, so the server never posts twice.
    if (!pending.current || pending.current.body !== body) pending.current = { body, id: worldRequestId() };
    sending.current = true; setBusy(true);
    try {
      await sendWorldChat(body, pending.current.id);
      pending.current = null;
      setDraft(current => current.trim() === body ? '' : current);
      await refresh();
    } catch (e) { toast.show({ variant: 'warning', title: translateLabel('Message not sent'), subtitle: userMessage(e, '') || undefined }); }
    finally { sending.current = false; setBusy(false); }
  };

  const report = async (m: WorldChatMessage, reason: ChatReportReason) => {
    try {
      const r = await reportWorldChat(m.id, reason);
      toast.show({ variant: 'success', title: translateLabel('Report submitted') });
      if (r.hidden) setList(current => current.filter(x => x.id !== m.id));
    } catch (e) { toast.show({ variant: 'warning', title: translateLabel('Could not report'), subtitle: userMessage(e, '') || undefined }); }
    setOpen(null);
  };

  const block = async (m: WorldChatMessage) => {
    if (!m.sender_code) return;
    try {
      await blockSocialPlayer(m.sender_code);
      setList(current => current.filter(x => x.sender_code !== m.sender_code));
      toast.show({ variant: 'success', title: translateLabel('Player blocked') });
    } catch { toast.show({ variant: 'warning', title: translateLabel('Could not block player') }); }
    setOpen(null);
  };

  const shown = visibleChat(list, muted ?? []);
  return <View style={s.wrap}>
    <Caption localize size={11}>Everyone on your World map can read this room. Be kind; reports from three players hide a message.</Caption>
    {live && <Caption localize size={10} ink="good">Live: new messages appear as they are sent.</Caption>}
    {!!error && <Caption ink="warn">{translateLabel(error)}</Caption>}
    {!shown.length && !error && <Well contentStyle={s.empty}><Caption localize align="center">No messages yet.</Caption></Well>}
    {shown.map(m => {
      const canAct = !m.mine && !!m.sender_code;
      return <ChatBubble key={m.id} sender={m.sender} body={m.body} at={m.created_at} mine={!!m.mine} open={open === m.id}
        onPress={canAct ? () => setOpen(open === m.id ? null : m.id) : undefined}
        actions={canAct ? <>
          <Btn3D label={muted?.includes(m.sender_code!) ? 'Unmute' : 'Mute'} size="xs" material="slate" onPress={() => { toggleMute(m.sender_code!); setOpen(null); }} />
          <Btn3D label="Block" size="xs" material="slate" onPress={() => { void block(m); }} />
          <Btn3D label="Report spam" size="xs" material="red" onPress={() => { void report(m, 'spam'); }} />
          <Btn3D label="Report abuse" size="xs" material="red" onPress={() => { void report(m, 'abuse'); }} />
        </> : undefined} />;
    })}
    <ChatComposer value={draft} onChangeText={setDraft} placeholder={t('Message the World')} maxLength={CHAT_MAX_LENGTH}
      sending={busy} onSend={() => { void send(); }} accessibilityLabel={t('World chat message')} />
  </View>;
}

const s = StyleSheet.create({
  wrap: { gap: 10, paddingVertical: 8 },
  empty: { padding: 12 },
});
