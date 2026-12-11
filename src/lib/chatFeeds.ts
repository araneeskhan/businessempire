/**
 * One shared copy of the World and Alliance chat feeds.
 *
 * The map's chat strip, the chat window and the Alliance tab can all be on
 * screen at once (the window is a modal over the map). Each used to read on its
 * own timer; now they read through this store, so every surface shows the same
 * list and overlapping refreshes collapse into one request (`refreshing` guard,
 * with one follow-up read if a refresh was asked for mid-flight).
 *
 * Nothing here polls by itself — `useChatFeed` runs the timer only while a
 * caller is mounted, enabled and the app is active.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { readWorldChat, reportWorldChat, sendWorldChat } from './worldChat';
import { commandWorldOperations, readWorldOperations, type AllianceSnapshot } from './worldOperations';
import { blockSocialPlayer } from './comms';
import { worldRequestId } from './world';
import { useChatNudge } from '../hooks/useChatNudge';
import { allianceChatTopic, chatPollMs, lastChatId, mergeChat, worldChatTopic, type ChatReportReason, type WorldChatMessage } from '../data/worldChat';
import { userMessage } from './userMessage';

export type ChatRoom = 'world' | 'alliance';
export const ALLIANCE_CHAT_MAX_LENGTH = 500;   // mirrors WorldOperations' composer

/** One message as every chat surface draws it, whichever room it came from. */
export interface ChatLine {
  key: string; id: number; body: string; at: string;
  sender: string; senderCode: string | null; mine: boolean;
  /** Alliance tag (World chat, when the sender is in your alliance) or role (Alliance chat). */
  badge?: string;
}

interface AllianceInfo { id: string; name: string; role: string }
interface ChatFeeds {
  world: WorldChatMessage[]; worldId: number | null; worldError: string;
  alliance: AllianceInfo | null; allianceMessages: AllianceSnapshot['messages']; members: AllianceSnapshot['members'];
  allianceError: string; allianceLoaded: boolean;
}
export const useChatFeeds = create<ChatFeeds>(() => ({
  world: [], worldId: null, worldError: '',
  alliance: null, allianceMessages: [], members: [], allianceError: '', allianceLoaded: false,
}));

const guards: Record<ChatRoom, { busy: boolean; again: boolean }> = {
  world: { busy: false, again: false }, alliance: { busy: false, again: false },
};
const errorText = (e: unknown) => userMessage(e, 'Connection unavailable');

async function guarded(room: ChatRoom, read: () => Promise<void>) {
  const g = guards[room];
  if (g.busy) { g.again = true; return; }
  g.busy = true;
  try { do { g.again = false; await read(); } while (g.again); }
  finally { g.busy = false; }
}

export const refreshWorldChat = () => guarded('world', async () => {
  try {
    const feed = await readWorldChat(lastChatId(useChatFeeds.getState().world));
    useChatFeeds.setState(s => ({
      world: mergeChat(s.world, feed.messages ?? []),
      worldId: typeof feed.world_id === 'number' ? feed.world_id : s.worldId, worldError: '',
    }));
  } catch (e) { useChatFeeds.setState({ worldError: errorText(e) }); }
});

export const refreshAllianceChat = () => guarded('alliance', async () => {
  try {
    const snap = await readWorldOperations();
    useChatFeeds.setState({
      alliance: snap.alliance, allianceMessages: snap.messages ?? [], members: snap.members ?? [],
      allianceError: '', allianceLoaded: true,
    });
  } catch (e) { useChatFeeds.setState({ allianceError: errorText(e), allianceLoaded: true }); }
});

/** Clears every feed (sign-out / account switch). */
export function resetChatFeeds() {
  useChatFeeds.setState({ world: [], worldId: null, worldError: '', alliance: null, allianceMessages: [], members: [], allianceError: '', allianceLoaded: false });
}

// A retry of the same text reuses its request id, so the server never posts it twice.
const pending: Record<ChatRoom, { body: string; id: string } | null> = { world: null, alliance: null };
function requestFor(room: ChatRoom, body: string) {
  const current = pending[room];
  if (!current || current.body !== body) pending[room] = { body, id: worldRequestId() };
  return pending[room]!.id;
}

export async function sendChat(room: ChatRoom, body: string) {
  const id = requestFor(room, body);
  if (room === 'world') await sendWorldChat(body, id);
  else await commandWorldOperations('message', { body }, id);
  pending[room] = null;
  await (room === 'world' ? refreshWorldChat() : refreshAllianceChat());
}

/** Reports a message. Returns true when the server hid it (World chat only says so). */
export async function reportChat(room: ChatRoom, id: number, reason: ChatReportReason): Promise<boolean> {
  if (room === 'world') {
    const r = await reportWorldChat(id, reason);
    if (r.hidden) useChatFeeds.setState(s => ({ world: s.world.filter(m => m.id !== id) }));
    return !!r.hidden;
  }
  await commandWorldOperations('report', { message_id: id, reason }, worldRequestId());
  return false;
}

/** Two-way server block; drops the player's lines from both feeds at once. */
export async function blockChatPlayer(code: string) {
  await blockSocialPlayer(code);
  useChatFeeds.setState(s => ({
    world: s.world.filter(m => m.sender_code !== code),
    allianceMessages: s.allianceMessages.filter(m => m.sender_code !== code),
  }));
}

const ROLE_LABEL: Record<string, string> = { leader: 'Leader', officer: 'Officer', member: 'Member' };
export const roleName = (role: string) => ROLE_LABEL[role] ?? role;

/** A short tag for an alliance name, like DoA's "[FRWD]" pill. */
export function allianceTag(name: string): string {
  // Plain separators only: Hermes builds differ on Unicode property escapes.
  const words = name.split(/[\s_\-.,'"!?()[\]]+/).filter(Boolean);
  if (!words.length) return '';
  const tag = words.length === 1 ? words[0].slice(0, 4) : words.map(w => w[0]).join('').slice(0, 4);
  return tag.toUpperCase();
}

export function worldLines(feed: Pick<ChatFeeds, 'world' | 'members' | 'alliance'>, muted: readonly string[]): ChatLine[] {
  const tag = feed.alliance ? allianceTag(feed.alliance.name) : '';
  const allies = new Set(feed.members.map(m => m.code));
  return feed.world.filter(m => !m.sender_code || !muted.includes(m.sender_code)).map(m => ({
    key: `w${m.id}`, id: m.id, body: m.body, at: m.created_at, sender: m.sender, senderCode: m.sender_code, mine: !!m.mine,
    badge: tag && m.sender_code && allies.has(m.sender_code) ? tag : undefined,
  }));
}

export function allianceLines(feed: Pick<ChatFeeds, 'allianceMessages' | 'members'>, myCode: string | undefined, muted: readonly string[]): ChatLine[] {
  const roles = new Map(feed.members.map(m => [m.code, m.role]));
  return feed.allianceMessages.filter(m => !m.sender_code || !muted.includes(m.sender_code)).map(m => ({
    key: `a${m.id}`, id: m.id, body: m.body, at: m.created_at, sender: m.sender ?? 'Former member', senderCode: m.sender_code,
    mine: !!myCode && m.sender_code === myCode,
    badge: m.sender_code && roles.get(m.sender_code) && roles.get(m.sender_code) !== 'member' ? roleName(roles.get(m.sender_code)!) : undefined,
  }));
}

/**
 * Keeps a feed fresh while `enabled`: reads at once, then on a timer (fast
 * without a live channel, a slow safety net with one). `nudge` joins the room's
 * private Realtime topic — only ONE mounted caller per room should pass it.
 */
export function useChatFeed(room: ChatRoom, enabled: boolean, nudge = false): boolean {
  const worldId = useChatFeeds(s => s.worldId);
  const allianceId = useChatFeeds(s => s.alliance?.id ?? null);
  const topic = !nudge ? null : room === 'world' ? (worldId === null ? null : worldChatTopic(worldId)) : (allianceId ? allianceChatTopic(allianceId) : null);
  const refresh = room === 'world' ? refreshWorldChat : refreshAllianceChat;
  const live = useChatNudge(topic, enabled, () => { void refresh(); });
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, chatPollMs(live));
    return () => clearInterval(timer);
  }, [enabled, live, refresh]);
  return live;
}
