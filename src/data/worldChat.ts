/**
 * Phase D, step 1 — World chat. Pure helpers for the client side of
 * supabase/world_chat.sql; the server is the authority on every rule.
 *
 *  · `mergeChat` folds an incremental read (`after_id`) into the list: dedupes
 *    by id, keeps id order, keeps the newest `CHAT_KEEP`. Reading only what is
 *    new is what keeps a 4-second refresh cheap.
 *  · `visibleChat` hides players this device has MUTED (a soft, local hide).
 *    BLOCK is the hard, two-way version and is enforced by the server.
 */
export interface WorldChatMessage {
  id: number; body: string; created_at: string; sender: string; sender_code: string | null; mine: boolean;
}

export const CHAT_MAX_LENGTH = 200;   // mirrors the SQL check and the send guard
export const CHAT_KEEP = 100;
export const CHAT_POLL_MS = 4_000;
/** While a live Realtime channel is open the poll is only a safety net. */
export const CHAT_LIVE_POLL_MS = 30_000;
/** How often an open room re-reads: quickly without a live channel, rarely with one. */
export const chatPollMs = (live: boolean) => (live ? CHAT_LIVE_POLL_MS : CHAT_POLL_MS);
/** Private Realtime topics; must match supabase/world_chat_live.sql exactly. */
export const worldChatTopic = (worldId: number) => `world_chat:${worldId}`;
export const allianceChatTopic = (allianceId: string) => `alliance_chat:${allianceId}`;
export const CHAT_REPORT_REASONS = ['spam', 'abuse'] as const;
export type ChatReportReason = typeof CHAT_REPORT_REASONS[number];

export function mergeChat(existing: readonly WorldChatMessage[], incoming: readonly WorldChatMessage[]): WorldChatMessage[] {
  if (!incoming.length) return existing as WorldChatMessage[];
  const byId = new Map<number, WorldChatMessage>();
  for (const m of existing) byId.set(m.id, m);
  for (const m of incoming) if (Number.isFinite(m.id)) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.id - b.id).slice(-CHAT_KEEP);
}

export function lastChatId(list: readonly WorldChatMessage[]): number {
  return list.length ? list[list.length - 1].id : 0;
}

export function visibleChat(list: readonly WorldChatMessage[], muted: readonly string[]): WorldChatMessage[] {
  if (!muted.length) return list as WorldChatMessage[];
  const set = new Set(muted);
  return list.filter(m => m.mine || !m.sender_code || !set.has(m.sender_code));
}

/** Why the draft cannot be sent yet, or null. The server re-checks all of it. */
export function chatDraftIssue(draft: string): 'empty' | 'long' | null {
  const t = draft.trim();
  if (!t) return 'empty';
  if (t.length > CHAT_MAX_LENGTH) return 'long';
  return null;
}
