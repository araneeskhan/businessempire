import * as fs from 'fs';
import * as path from 'path';
import { CHAT_LIVE_POLL_MS, CHAT_POLL_MS, allianceChatTopic, chatPollMs, worldChatTopic, CHAT_KEEP, CHAT_MAX_LENGTH, chatDraftIssue, lastChatId, mergeChat, visibleChat, type WorldChatMessage } from './worldChat';

const sql = fs.readFileSync(path.join(__dirname, '../../supabase/world_chat.sql'), 'utf8');
const live = fs.readFileSync(path.join(__dirname, '../../supabase/world_chat_live.sql'), 'utf8');
const msg = (id: number, code: string | null = 'A', mine = false): WorldChatMessage =>
  ({ id, body: `m${id}`, created_at: '', sender: code ?? 'x', sender_code: code, mine });

describe('world chat client helpers', () => {
  it('max length matches the SQL check', () => {
    expect(sql).toContain(`char_length(body) between 1 and ${CHAT_MAX_LENGTH}`);
    expect(sql).toContain(`char_length(msg) > ${CHAT_MAX_LENGTH}`);
  });
  it('merges incremental reads without duplicates, in id order, keeping the newest', () => {
    const a = mergeChat([msg(1), msg(2)], [msg(2), msg(3)]);
    expect(a.map(m => m.id)).toEqual([1, 2, 3]);
    expect(lastChatId(a)).toBe(3);
    expect(lastChatId([])).toBe(0);
    const many = mergeChat([], Array.from({ length: CHAT_KEEP + 10 }, (_, i) => msg(i + 1)));
    expect(many).toHaveLength(CHAT_KEEP);
    expect(many[0].id).toBe(11);
  });
  it('mute hides a player locally but never your own messages', () => {
    const list = [msg(1, 'A'), msg(2, 'B'), msg(3, 'A', true), msg(4, null)];
    expect(visibleChat(list, ['A']).map(m => m.id)).toEqual([2, 3, 4]);
    expect(visibleChat(list, [])).toHaveLength(4);
  });
  it('checks the draft like the server', () => {
    expect(chatDraftIssue('   ')).toBe('empty');
    expect(chatDraftIssue('x'.repeat(CHAT_MAX_LENGTH + 1))).toBe('long');
    expect(chatDraftIssue(' hi ')).toBeNull();
  });
  it('live topics match the Realtime SQL, and polling slows only while live', () => {
    expect(worldChatTopic(7)).toBe('world_chat:7');
    expect(allianceChatTopic('abc')).toBe('alliance_chat:abc');
    expect(live).toContain("'world_chat:' || (to_jsonb(new)->>'world_id')");
    expect(live).toContain("'alliance_chat:' || (to_jsonb(new)->>'alliance_id')");
    expect(live).toContain("(select 'world_chat:' || a.world_id");
    expect(live).toContain("(select 'alliance_chat:' || m.alliance_id");
    expect(chatPollMs(false)).toBe(CHAT_POLL_MS);
    expect(chatPollMs(true)).toBe(CHAT_LIVE_POLL_MS);
  });
});
